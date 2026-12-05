import { describe, expect, it } from 'vitest';
import { adminIdentityRepository } from '../../src/infrastructure/persistence/sqlite/sqlite-admin-repositories.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase } from '../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { isValidPersonId } from '../../src/domain/admin/person-id.ts';
import { assertLocalSqliteTarget, backfillAdminPersonIds } from '../../scripts/backfill-admin-person-id.ts';

/**
 * T3092 [TEST] (GH:#139; decisión de Neo 2026-12-04): backfill SOLO LOCAL/seed del `person_id` de las identidades de administrador que existían antes de que
 * el alta lo generara. Idempotente: genera solo si falta (con el generador de dominio), no toca las que ya lo tienen y una segunda corrida no cambia nada.
 */
const T0 = '2026-12-04T12:00:00.000Z';
const KEEP = 'conservado-0123456789ab';
let n = 0;
const entropy = { nextEntropyBytes: (len: number) => new Uint8Array(len).fill((n += 1)) };

function setup() {
  const repo = adminIdentityRepository(openSqliteDatabase(IN_MEMORY_DATABASE));
  const add = (id: string, personId: string | null) =>
    repo.insertIfAbsent({ adminId: `00000000-0000-4000-8000-${id.padStart(12, '0')}`, provider: 'GOOGLE', providerSubject: `sub-${id}`, email: `a${id}@example.test`, createdAt: T0, personId });
  return { repo, add };
}

describe('t3092 backfill local de person_id de administrador [REQ-ADM15-002]', () => {
  it('la cuenta existente sin person_id obtiene uno valido', async () => {
    const { repo, add } = setup();
    await add('1', null);
    const result = await backfillAdminPersonIds(repo, entropy);
    expect(result).toEqual({ updated: 1, skipped: 0 });
    expect(isValidPersonId((await repo.listAll(10))[0]?.personId ?? null)).toBe(true);
  });

  it('una cuenta con person_id no cambia y las faltantes reciben valores distintos', async () => {
    const { repo, add } = setup();
    await add('1', KEEP);
    await add('2', null);
    await add('3', null);
    const result = await backfillAdminPersonIds(repo, entropy);
    expect(result).toEqual({ updated: 2, skipped: 1 });
    const all = await repo.listAll(10);
    expect(all.find((i) => i.email === 'a1@example.test')?.personId).toBe(KEEP);
    const ids = all.map((i) => i.personId);
    expect(new Set(ids).size).toBe(3);
  });

  it('ejecutarlo dos veces no cambia nada la segunda vez', async () => {
    const { repo, add } = setup();
    await add('1', null);
    await backfillAdminPersonIds(repo, entropy);
    const first = (await repo.listAll(10)).map((i) => i.personId);
    const again = await backfillAdminPersonIds(repo, entropy);
    expect(again).toEqual({ updated: 0, skipped: 1 });
    expect((await repo.listAll(10)).map((i) => i.personId)).toEqual(first);
  });

  it('se niega fuera de local: produccion, base remota o ruta que no es sqlite', () => {
    const verdict = (path: string, env: Record<string, string>): string | null => {
      try {
        assertLocalSqliteTarget(path, env);
        return null;
      } catch (error) {
        return error instanceof Error ? error.message : 'error';
      }
    };
    expect(verdict('data/argos.sqlite', {})).toBeNull();
    expect(verdict('data/argos.sqlite', { NODE_ENV: 'production' })).toContain('solo local/seed');
    expect(verdict('data/argos.sqlite', { DATABASE_URL: 'postgres://x' })).toContain('solo local/seed');
    expect(verdict('postgres://x/db', {})).toContain('archivo .sqlite local');
  });
});
