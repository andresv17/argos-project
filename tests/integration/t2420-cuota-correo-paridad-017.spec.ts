import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RepositorySet } from '../../src/application/ports/repositories.port.ts';
import { DeleteAccountUseCase } from '../../src/application/use-cases/account-use-cases.ts';
import { ExportBackupUseCase } from '../../src/application/use-cases/backup-use-cases.ts';
import { CONFIRMATION_PHRASE } from '../../src/domain/account/account-deletion-guards.ts';
import { userQuotaWindow } from '../../src/domain/scene/scene-limits.ts';
import type { MemoryState } from '../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { ANDRES, HOUSEHOLD } from '../fixtures/application-harness.ts';
import { ENGINE_NAMES, HAS_POSTGRES, account, idOf, openEngine, stateWith, type IdentityEngine } from '../fixtures/identity-engines.ts';
import { MAINTENANCE_MODULE, hexKey, keyInputOf, newKeyPort, quotaRepo, withQuotaKey } from '../fixtures/scene-email-quota-017.ts';
import { fn } from '../fixtures/scene-limits-a2-017.ts';

/**
 * T2420 (Feature 017, Bloque A2, GH #119; PRUEBAS ROJAS hasta T2421; `/keymaker`): PARIDAD de `scene_email_quota_usage` (AD-17-30, dictamen `/rama` 2026-12-01) ejecutada igual contra memoria,
 * SQLite (`0049`) y PostgreSQL (`0045`, se OMITE sin `TEST_DATABASE_URL`). (1) borrar y recrear el hogar conserva el consumo del mismo correo y ventana; (2) la clave es el HMAC de 64 hex, sin FK ni
 * cascada; (3) cuenta borrada y recreada con el mismo correo hereda el consumo y el mantenimiento purga las ventanas vencidas; (5) incremento atomico bajo concurrencia; (6) paridad y migracion
 * aditiva; (7) la tabla no sale en el respaldo exportable; criterios del acta: (a) CHECK de hex minusculas, (c) la fila `user:` se borra con la cuenta, (d) la `mail:` se conserva y la purga el
 * mantenimiento al vencer la ventana, (e) ni correo ni clave en auditoria, errores ni consola. Correos y secretos ficticios.
 *
 * @implements REQ-BUG17-008, REQ-BUG17-014, INV-BUG17-007, EDGE-017-020, EDGE-017-021
 * Cubre SC-017-022
 */
const NOW = '2026-12-02T15:00:00.000Z';
const TODAY = '2026-12-02';
const USER_MAIL = idOf(101);
const USER_NO_MAIL = idOf(102);
const EMAIL = 'ana.perez@example.test';
const win = (period: 'DAY' | 'WEEK' | 'MONTH', today: string): string => userQuotaWindow(period, today, -300).windowKey;
const CURRENT = { DAY: win('DAY', TODAY), WEEK: win('WEEK', TODAY), MONTH: win('MONTH', TODAY) };

let engine: IdentityEngine | null = null;
afterEach(async () => {
  vi.restoreAllMocks();
  await engine?.dispose();
  engine = null;
});

const baseState = (): MemoryState => stateWith([account(USER_MAIL, 'ana.perez', 'clave-ficticia-1', EMAIL), account(USER_NO_MAIL, 'sin.correo', 'clave-ficticia-2', null)]);

async function boot(name: (typeof ENGINE_NAMES)[number]): Promise<IdentityEngine> {
  engine = await openEngine(name, baseState());
  engine.clock.setClock(TODAY, NOW);
  return engine;
}
const read = <T>(e: IdentityEngine, work: (r: RepositorySet) => Promise<T>): Promise<T> => e.read(work);
const consume = (e: IdentityEngine, emailKey: string, windowKey: string, max: number): Promise<boolean> => read(e, (r) => quotaRepo(r).consume({ emailKey, windowKey, max, now: NOW }));
const used = (e: IdentityEngine, emailKey: string, windowKey: string): Promise<number> => read(e, (r) => quotaRepo(r).used(emailKey, windowKey));

async function deleteAccount(e: IdentityEngine, userId: string, password: string): Promise<void> {
  const deps = await withQuotaKey(e.deps);
  const session = `sesion-${userId}`;
  await e.uow.runInTransaction((r) => r.sessions.save(session, { userId, createdAt: NOW, lastActivityAt: NOW, revokedAt: null }));
  const issued = await e.uow.runInTransaction((r) => deps.backupTokens.issue(r, userId, NOW));
  await new DeleteAccountUseCase(deps).execute(userId, session, { confirmationPhrase: CONFIRMATION_PHRASE, password, backupConfirmationToken: issued.token });
}

for (const name of ENGINE_NAMES) {
  describe.skipIf(name === 'PostgreSQL' && !HAS_POSTGRES)(`T2420 paridad de scene_email_quota_usage (${name})`, { timeout: 60_000 }, () => {
    it('[REQ-BUG17-014][SC-017-022] used parte en 0; consume suma de uno en uno hasta el maximo y no lo supera; ventanas y claves son independientes', async () => {
      const e = await boot(name);
      const port = await newKeyPort();
      const a = port.derive(await keyInputOf({ userId: USER_MAIL, email: EMAIL }));
      const b = port.derive(await keyInputOf({ userId: USER_NO_MAIL, email: null }));
      expect(await used(e, a, CURRENT.MONTH)).toBe(0);
      expect([await consume(e, a, CURRENT.MONTH, 2), await consume(e, a, CURRENT.MONTH, 2), await consume(e, a, CURRENT.MONTH, 2)]).toEqual([true, true, false]);
      expect(await used(e, a, CURRENT.MONTH)).toBe(2);
      expect(await used(e, a, CURRENT.DAY)).toBe(0); // otra ventana
      expect(await used(e, b, CURRENT.MONTH)).toBe(0); // otra clave (INV-BUG17-007)
      expect(await consume(e, b, CURRENT.MONTH, 2)).toBe(true);
      expect(await used(e, a, CURRENT.MONTH)).toBe(2);
    });

    it('[EDGE-017-021] un correo cambiado en el perfil usa otra clave: el consumo del correo anterior no se transfiere', async () => {
      const e = await boot(name);
      const port = await newKeyPort();
      const before = port.derive(await keyInputOf({ userId: USER_MAIL, email: EMAIL }));
      const after = port.derive(await keyInputOf({ userId: USER_MAIL, email: 'ana.nueva@example.test' }));
      await consume(e, before, CURRENT.MONTH, 5);
      expect([await used(e, before, CURRENT.MONTH), await used(e, after, CURRENT.MONTH)]).toEqual([1, 0]);
    });

    it('[acta (5)] incremento atomico: 12 consumos concurrentes con maximo 5 dejan exactamente 5 aceptados y used = 5, nunca mas', async () => {
      const e = await boot(name);
      const key = hexKey(0xa7);
      const results = await Promise.all(Array.from({ length: 12 }, () => consume(e, key, CURRENT.MONTH, 5)));
      expect(results.filter(Boolean)).toHaveLength(5);
      expect(await used(e, key, CURRENT.MONTH)).toBe(5);
    });

    it('[acta (a)] el CHECK rechaza un correo en claro de 64 caracteres, mayusculas y longitudes distintas, por el repositorio y (SQLite/PostgreSQL) por SQL directo', async () => {
      const e = await boot(name);
      const plain64 = `${EMAIL}${'x'.repeat(64 - EMAIL.length)}`;
      for (const bad of [plain64, 'A'.repeat(64), 'a'.repeat(63), 'a'.repeat(65), `${'a'.repeat(63)}g`]) {
        await expect(consume(e, bad, CURRENT.MONTH, 5), bad).rejects.toThrow(/clave de cuota inv[aá]lida/i);
        if (e.name !== 'memoria') {
          const marks = e.name === 'SQLite' ? ['?', '?', '?', '?'] : ['$1', '$2', '$3', '$4'];
          await expect(e.rawQuery(`INSERT INTO scene_email_quota_usage (email_key, window_key, consumed_generations, updated_at) VALUES (${marks.join(', ')})`, [bad, CURRENT.MONTH, 1, NOW]), bad).rejects.toThrow(/check/i);
        }
      }
      expect(await used(e, hexKey(1), CURRENT.MONTH)).toBe(0);
    });

    it('[acta 1.5][criterio (e)] un rechazo del repositorio no incluye la clave ni el correo en su mensaje', async () => {
      const e = await boot(name);
      const plain64 = `${EMAIL}${'x'.repeat(64 - EMAIL.length)}`;
      expect(await consume(e, hexKey(9), CURRENT.MONTH, 5)).toBe(true); // el repositorio existe y acepta una clave valida
      const error = await consume(e, plain64, CURRENT.MONTH, 5).then(() => null, (reason: unknown) => reason as Error);
      expect(error).toBeInstanceOf(Error);
      expect(error!.message.includes(plain64) || error!.message.includes(EMAIL)).toBe(false);
    });

    it('[AD-17-30][SC-017-022] sin FK ni cascada: borrar la escena y el hogar (cascada de home_scenes/scene_attempts) NO toca la fila de cuota (EDGE-017-020)', async () => {
      const e = await boot(name);
      const key = hexKey(0xb1);
      await consume(e, key, CURRENT.MONTH, 5);
      if (e.name === 'memoria') {
        const state = (e.uow as unknown as { state: MemoryState }).state;
        state.households = state.households.filter((h) => h.id !== HOUSEHOLD.id);
        state.scenes = [];
        state.sceneAttempts = [];
      } else {
        const mark = e.name === 'SQLite' ? '?' : '$1';
        expect(await e.rawQuery(e.name === 'SQLite' ? "SELECT count(*) AS n FROM pragma_foreign_key_list('scene_email_quota_usage')" : "SELECT count(*)::int AS n FROM pg_constraint WHERE conrelid = 'scene_email_quota_usage'::regclass AND contype = 'f'")).toEqual([{ n: 0 }]);
        await e.rawQuery(`DELETE FROM households WHERE id = ${mark}`, [HOUSEHOLD.id]);
      }
      expect(await used(e, key, CURRENT.MONTH)).toBe(1);
    });

    it('[criterio (c)][dictamen 2.3] la fila user:<userId> (cuenta SIN correo) se borra con la cuenta (opcion B)', async () => {
      const e = await boot(name);
      const port = await newKeyPort();
      const own = port.derive(await keyInputOf({ userId: USER_NO_MAIL, email: null }));
      const other = port.derive(await keyInputOf({ userId: USER_MAIL, email: EMAIL }));
      await consume(e, own, CURRENT.MONTH, 5);
      await consume(e, own, CURRENT.DAY, 5);
      await consume(e, other, CURRENT.MONTH, 5);
      await deleteAccount(e, USER_NO_MAIL, 'clave-ficticia-2');
      expect([await used(e, own, CURRENT.MONTH), await used(e, own, CURRENT.DAY)]).toEqual([0, 0]);
      expect(await used(e, other, CURRENT.MONTH)).toBe(1); // las demas claves no se tocan
    });

    it('[criterio (d)][EDGE-017-021] la fila mail: se CONSERVA al borrar la cuenta; recrearla con el mismo correo en la misma ventana hereda el consumo (anti-abuso, opcion A)', async () => {
      const e = await boot(name);
      const port = await newKeyPort();
      const mail = port.derive(await keyInputOf({ userId: USER_MAIL, email: EMAIL }));
      await consume(e, mail, CURRENT.MONTH, 2);
      await consume(e, mail, CURRENT.MONTH, 2);
      await deleteAccount(e, USER_MAIL, 'clave-ficticia-1');
      expect(await used(e, mail, CURRENT.MONTH)).toBe(2);
      // La cuenta nueva con el mismo correo calcula la MISMA clave: ya agoto la cuota de la ventana.
      const recreated = port.derive(await keyInputOf({ userId: idOf(103), email: ` ${EMAIL.toUpperCase()} ` }));
      expect(recreated).toBe(mail);
      expect(await consume(e, recreated, CURRENT.MONTH, 2)).toBe(false);
    });

    it('[criterio (d)][dictamen 2.1] el mantenimiento purga las ventanas VENCIDAS de cualquier periodo y conserva las vigentes; devuelve solo el conteo', async () => {
      const e = await boot(name);
      const key = hexKey(0xc4);
      const expired = [win('MONTH', '2026-11-15'), win('DAY', '2026-12-01'), win('WEEK', '2026-11-25')];
      for (const windowKey of [...expired, CURRENT.MONTH, CURRENT.DAY, CURRENT.WEEK]) await consume(e, key, windowKey, 9);
      const purge = await fn<Promise<number>>(MAINTENANCE_MODULE, 'purgeSceneEmailQuota');
      expect(await (purge as unknown as (deps: unknown) => Promise<number>)(e.deps)).toBe(3);
      for (const windowKey of expired) expect(await used(e, key, windowKey), windowKey).toBe(0);
      for (const windowKey of [CURRENT.MONTH, CURRENT.DAY, CURRENT.WEEK]) expect(await used(e, key, windowKey), windowKey).toBe(1);
      expect(await (purge as unknown as (deps: unknown) => Promise<number>)(e.deps)).toBe(0); // idempotente
    });

    it('[criterio (d)] la rutina /internal/maintenance (runMaintenance) incluye esa purga', async () => {
      const e = await boot(name);
      const key = hexKey(0xc5);
      await consume(e, key, win('MONTH', '2026-10-10'), 9);
      await consume(e, key, CURRENT.MONTH, 9);
      const { runMaintenance } = (await import(/* @vite-ignore */ MAINTENANCE_MODULE)) as { runMaintenance: (deps: unknown) => Promise<unknown> };
      await runMaintenance(e.deps);
      expect([await used(e, key, win('MONTH', '2026-10-10')), await used(e, key, CURRENT.MONTH)]).toEqual([0, 1]);
    });

    it('[acta (7)][criterio (e)] la tabla no sale en el respaldo exportable y ni el correo ni la clave aparecen en la auditoria de la eliminacion de cuenta', async () => {
      const e = await boot(name);
      const port = await newKeyPort();
      const mail = port.derive(await keyInputOf({ userId: USER_MAIL, email: EMAIL }));
      await consume(e, mail, CURRENT.MONTH, 5);
      const exported = JSON.stringify(await new ExportBackupUseCase(e.deps).execute(ANDRES));
      for (const forbidden of [mail, 'scene_email_quota', 'emailKey', 'email_key']) expect(exported.includes(forbidden), forbidden).toBe(false);
      const logged: string[] = [];
      for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(' ')));
      await deleteAccount(e, USER_MAIL, 'clave-ficticia-1');
      const audit = e.name === 'memoria' ? JSON.stringify((e.uow as unknown as { snapshot(): MemoryState }).snapshot().auditLog) : JSON.stringify(await e.rawQuery('SELECT * FROM audit_log'));
      for (const haystack of [audit, logged.join('\n')]) {
        expect(haystack.includes(EMAIL)).toBe(false);
        expect(haystack.includes(mail)).toBe(false);
      }
    });
  });
}

describe('T2420 siembra scene.global_quota_max = 80 sin sobrescribir (AD-17-29; SQLite y PostgreSQL)', () => {
  for (const name of ['SQLite', 'PostgreSQL'] as const) {
    it.skipIf(name === 'PostgreSQL' && !HAS_POSTGRES)(`[AD-17-29] la migracion deja la fila en 80 y repetir su INSERT no pisa un valor editado (${name})`, async () => {
      const e = await boot(name);
      const mark = name === 'SQLite' ? '?' : '$1';
      expect(await e.rawQuery(`SELECT value FROM platform_parameters WHERE key = ${mark}`, ['scene.global_quota_max'])).toEqual([{ value: '80' }]);
      await e.rawQuery(`UPDATE platform_parameters SET value = '200' WHERE key = ${mark}`, ['scene.global_quota_max']);
      const file = name === 'SQLite' ? '0049_scene_email_quota_usage.sql' : '0045_scene_email_quota_usage.sql';
      const sql = readFileSync(`src/infrastructure/persistence/${name === 'SQLite' ? 'sqlite' : 'postgres'}/migrations/${file}`, 'utf8');
      const seed = /INSERT INTO platform_parameters[\s\S]*?;/.exec(sql)?.[0];
      expect(seed).toMatch(/^INSERT INTO platform_parameters/);
      await e.rawQuery(seed!);
      expect(await e.rawQuery(`SELECT value FROM platform_parameters WHERE key = ${mark}`, ['scene.global_quota_max'])).toEqual([{ value: '200' }]);
    });
  }
});
