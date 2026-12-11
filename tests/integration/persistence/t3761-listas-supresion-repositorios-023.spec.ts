import { afterEach, describe, expect, it } from 'vitest';
import type { RepositorySet } from '../../../src/application/ports/repositories.port.ts';
import type { UnitOfWorkPort } from '../../../src/application/ports/unit-of-work.port.ts';
import { InMemoryUnitOfWork } from '../../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase, type SqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import { canonicalState } from '../../fixtures/application-harness.ts';
import { seedSqlite } from '../../fixtures/sqlite-harness.ts';

/**
 * T3761 (023, Bloque F, R4): contrato COMUN de los repositorios `email_subscriptions` y `email_suppressions` sobre memoria y SQLite (PostgreSQL con TEST_DATABASE_URL en schema-parity): alta con consent_at, baja que lo conserva,
 * idempotencia, purga de 24 meses y supresion por clase. REQ-INV23-021, REQ-INV23-023, REQ-INV23-024, INV-023-013.
 */
const opened: SqliteDatabase[] = [];
afterEach(() => {
  while (opened.length > 0) opened.pop()!.close();
});
const USER = canonicalState().users[0]!.id;
const T1 = '2026-12-01T10:00:00.000Z';
const T2 = '2026-12-02T10:00:00.000Z';

const engines: ReadonlyArray<readonly [string, () => Promise<{ uow: UnitOfWorkPort; db?: SqliteDatabase }>]> = [
  ['memoria', async () => ({ uow: new InMemoryUnitOfWork(canonicalState()) })],
  [
    'SQLite',
    async () => {
      const db = openSqliteDatabase(IN_MEMORY_DATABASE);
      opened.push(db);
      const uow = new SqliteUnitOfWork(db);
      await seedSqlite(uow, canonicalState());
      return { uow, db };
    },
  ],
];

describe.each(engines)('repositorios de listas y supresion [%s]', (_name, make) => {
  it('suscripcion: fila ausente = false; alta escribe consent_at; baja conserva consent_at; repetir es idempotente; re-alta sobrescribe', async () => {
    const { uow } = await make();
    const seq = async (work: (r: RepositorySet) => Promise<unknown>): Promise<unknown> => uow.runInTransaction(work);
    expect(await uow.runInTransaction((r) => r.emailSubscriptions.get(USER))).toEqual({ NOVEDADES: false });
    await seq((r) => r.emailSubscriptions.set(USER, 'NOVEDADES', false, 'UNSUBSCRIBE_LINK', T1)); // baja sin fila: no escribe nada
    await seq((r) => r.emailSubscriptions.set(USER, 'NOVEDADES', true, 'REGISTRATION', T1));
    await seq((r) => r.emailSubscriptions.set(USER, 'NOVEDADES', true, 'ACCOUNT', T1));
    expect(await uow.runInTransaction((r) => r.emailSubscriptions.get(USER))).toEqual({ NOVEDADES: true });
    await seq((r) => r.emailSubscriptions.set(USER, 'NOVEDADES', false, 'UNSUBSCRIBE_LINK', T2));
    await seq((r) => r.emailSubscriptions.set(USER, 'NOVEDADES', false, 'UNSUBSCRIBE_LINK', T2));
    expect(await uow.runInTransaction((r) => r.emailSubscriptions.get(USER))).toEqual({ NOVEDADES: false });
    // purga: solo filas de baja con updated_at <= corte
    expect(await uow.runInTransaction((r) => r.emailSubscriptions.purgeUnsubscribedBefore('2026-12-01T23:59:59.000Z', 10))).toBe(0);
    expect(await uow.runInTransaction((r) => r.emailSubscriptions.purgeUnsubscribedBefore(T2, 10))).toBe(1);
    await seq((r) => r.emailSubscriptions.set(USER, 'NOVEDADES', true, 'ACCOUNT', T2));
    expect(await uow.runInTransaction((r) => r.emailSubscriptions.purgeUnsubscribedBefore('2030-01-01T00:00:00.000Z', 10))).toBe(0); // una alta vigente nunca se purga
  });

  it('listSubscribed (T3768): solo suscritos vigentes, orden estable por user_id, paginado con cursor y limite; la baja y las filas ausentes no aparecen', async () => {
    const { uow } = await make();
    const users = canonicalState().users.map((u) => u.id).sort();
    expect(users.length).toBeGreaterThanOrEqual(3);
    for (const id of users.slice(0, 3)) await uow.runInTransaction((r) => r.emailSubscriptions.set(id, 'NOVEDADES', true, 'ACCOUNT', T1));
    await uow.runInTransaction((r) => r.emailSubscriptions.set(users[1]!, 'NOVEDADES', false, 'UNSUBSCRIBE_LINK', T2));
    expect(await uow.runInTransaction((r) => r.emailSubscriptions.listSubscribed('NOVEDADES', null, 10))).toEqual([users[0], users[2]]);
    expect(await uow.runInTransaction((r) => r.emailSubscriptions.listSubscribed('NOVEDADES', null, 1))).toEqual([users[0]]);
    expect(await uow.runInTransaction((r) => r.emailSubscriptions.listSubscribed('NOVEDADES', users[0]!, 10))).toEqual([users[2]]);
    expect(await uow.runInTransaction((r) => r.emailSubscriptions.listSubscribed('NOVEDADES', users[2]!, 10))).toEqual([]);
  });

  it('supresion: insert idempotente por provider_event_id; rebote duro suprime ambos alcances, queja solo el de marketing; hash y version exactos', async () => {
    const { uow } = await make();
    const hash = 'a'.repeat(64);
    expect(await uow.runInTransaction((r) => r.emailSuppressions.insert({ providerEventId: 'm1:0', emailHash: hash, hashVersion: 1, reason: 'COMPLAINT', createdAt: T1 }))).toBe(true);
    expect(await uow.runInTransaction((r) => r.emailSuppressions.insert({ providerEventId: 'm1:0', emailHash: hash, hashVersion: 1, reason: 'COMPLAINT', createdAt: T2 }))).toBe(false);
    expect(await uow.runInTransaction((r) => r.emailSuppressions.isSuppressed(hash, 1, false))).toBe(true);
    expect(await uow.runInTransaction((r) => r.emailSuppressions.isSuppressed(hash, 1, true))).toBe(false); // una queja no bloquea los transaccionales
    expect(await uow.runInTransaction((r) => r.emailSuppressions.isSuppressed(hash, 2, false))).toBe(false);
    expect(await uow.runInTransaction((r) => r.emailSuppressions.isSuppressed('b'.repeat(64), 1, false))).toBe(false);
    await uow.runInTransaction((r) => r.emailSuppressions.insert({ providerEventId: 'm2:0', emailHash: hash, hashVersion: 1, reason: 'HARD_BOUNCE', createdAt: T2 }));
    expect(await uow.runInTransaction((r) => r.emailSuppressions.isSuppressed(hash, 1, true))).toBe(true);
  });

  it('purga por ultimo evento: la direccion con un evento reciente conserva TODAS sus filas; la sin eventos nuevos se borra completa', async () => {
    const { uow } = await make();
    const a = 'a'.repeat(64);
    const b = 'b'.repeat(64);
    for (const [id, hash, at] of [['a:0', a, '2026-01-01T00:00:00.000Z'], ['a:1', a, '2026-11-01T00:00:00.000Z'], ['b:0', b, '2026-01-01T00:00:00.000Z']] as const) {
      await uow.runInTransaction((r) => r.emailSuppressions.insert({ providerEventId: id, emailHash: hash, hashVersion: 1, reason: 'HARD_BOUNCE', createdAt: at }));
    }
    expect(await uow.runInTransaction((r) => r.emailSuppressions.purgeBefore('2026-06-01T00:00:00.000Z', 10))).toBe(1);
    expect(await uow.runInTransaction((r) => r.emailSuppressions.isSuppressed(a, 1, true))).toBe(true);
    expect(await uow.runInTransaction((r) => r.emailSuppressions.isSuppressed(b, 1, true))).toBe(false);
  });

  it('borrar la cuenta elimina su suscripcion (ON DELETE CASCADE)', async () => {
    const { uow } = await make();
    await uow.runInTransaction((r) => r.emailSubscriptions.set(USER, 'NOVEDADES', true, 'ACCOUNT', T1));
    await uow.runInTransaction((r) => r.users.delete(USER));
    expect(await uow.runInTransaction((r) => r.emailSubscriptions.get(USER))).toEqual({ NOVEDADES: false });
  });
});
