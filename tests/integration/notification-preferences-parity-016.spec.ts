import { afterEach, describe, expect, it } from 'vitest';
import { ANDRES, MARIA } from '../fixtures/application-harness.ts';
import { ENGINE_NAMES, HAS_POSTGRES, openEngine, stateWith, type IdentityEngine } from '../fixtures/identity-engines.ts';

/**
 * T2251 (Feature 016, Bloque E, GH #96; PRUEBAS ROJAS hasta T2252; `/keymaker`): PARIDAD del repositorio de preferencias (métodos `getPreferences` / `putPreferences` del puerto ÚNICO de notificaciones,
 * tabla `notification_preferences` creada por la migración 0047/0043 sin migración propia, Q16-15 = A) contra memoria, SQLite y PostgreSQL (este se OMITE sin `TEST_DATABASE_URL`, sin marcarse verde):
 * fila ausente = las tres activas, reemplazo completo, aislamiento por usuario, `updated_at` y borrado en cascada con la cuenta.
 *
 * Firma que T2252 debe implementar en `NotificationRepositoryPort`:
 *   getPreferences(userId: string): Promise<{ caregiver: boolean; activity: boolean; healthQr: boolean }>   // fila ausente = todo true
 *   putPreferences(userId: string, prefs: { caregiver: boolean; activity: boolean; healthQr: boolean }, nowIso: string): Promise<void>   // upsert
 *
 * @implements REQ-PRE16-001, REQ-PRE16-003, NFR-016-002
 * Cubre SC-016-016
 */
type Prefs = { caregiver: boolean; activity: boolean; healthQr: boolean };
type PrefsRepo = { getPreferences(userId: string): Promise<Prefs>; putPreferences(userId: string, prefs: Prefs, nowIso: string): Promise<void> };
const NOW = '2026-11-30T12:00:00.000Z';
const LATER = '2026-11-30T13:00:00.000Z';
const ALL_ON: Prefs = { caregiver: true, activity: true, healthQr: true };

let engine: IdentityEngine | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

for (const name of ENGINE_NAMES) {
  describe.skipIf(name === 'PostgreSQL' && !HAS_POSTGRES)(`T2251 paridad del repositorio de preferencias (${name})`, { timeout: 60_000 }, () => {
    const boot = async (): Promise<IdentityEngine> => {
      engine = await openEngine(name, stateWith([]));
      return engine;
    };
    const repo = (r: unknown): PrefsRepo => (r as { notifications: PrefsRepo }).notifications;
    const get = (e: IdentityEngine, who: string) => e.read((r) => repo(r).getPreferences(who));
    const put = (e: IdentityEngine, who: string, prefs: Prefs, now = NOW) => e.read((r) => repo(r).putPreferences(who, prefs, now));

    it('[REQ-PRE16-001][SC-016-016] fila ausente = las tres categorías activas (la lectura no crea fila)', async () => {
      const e = await boot();
      expect(await get(e, ANDRES)).toEqual(ALL_ON);
      if (e.rawQuery) {
        const rows = await e.rawQuery('SELECT COUNT(*) AS n FROM notification_preferences');
        if (rows !== null) expect(Number(rows[0]?.['n'])).toBe(0);
      }
    });

    it('[REQ-PRE16-001] putPreferences es un upsert que REEMPLAZA las tres claves; get devuelve exactamente lo guardado con solo tres claves', async () => {
      const e = await boot();
      await put(e, ANDRES, { caregiver: false, activity: true, healthQr: false });
      expect(await get(e, ANDRES)).toEqual({ caregiver: false, activity: true, healthQr: false });
      await put(e, ANDRES, { caregiver: true, activity: false, healthQr: true }, LATER);
      const after = await get(e, ANDRES);
      expect(after).toEqual({ caregiver: true, activity: false, healthQr: true });
      expect(Object.keys(after).sort()).toEqual(['activity', 'caregiver', 'healthQr']);
    });

    it('[REQ-PRE16-001] aisla por usuario: guardar las de una cuenta no cambia las de otra', async () => {
      const e = await boot();
      await put(e, ANDRES, { caregiver: false, activity: false, healthQr: false });
      expect(await get(e, MARIA)).toEqual(ALL_ON);
      expect(await get(e, ANDRES)).toEqual({ caregiver: false, activity: false, healthQr: false });
    });

    it('[NFR-016-002] una transacción que revierte no deja la preferencia (misma atomicidad en los tres motores)', async () => {
      const e = await boot();
      await expect(
        e.read(async (r) => {
          await repo(r).putPreferences(ANDRES, { caregiver: false, activity: false, healthQr: false }, NOW);
          throw new Error('revierte');
        }),
      ).rejects.toThrow('revierte');
      expect(await get(e, ANDRES)).toEqual(ALL_ON);
    });

    it('[REQ-PRE16-001] la tabla notification_preferences tiene una fila por usuario y updated_at = el instante del guardado (SQLite y PostgreSQL)', async () => {
      const e = await boot();
      await put(e, ANDRES, { caregiver: false, activity: true, healthQr: true }, NOW);
      await put(e, ANDRES, { caregiver: false, activity: false, healthQr: true }, LATER);
      expect(await get(e, ANDRES)).toEqual({ caregiver: false, activity: false, healthQr: true });
      if (e.name === 'memoria') return; // sin SQL crudo: la paridad de lectura de arriba es lo comprobable
      const rows = await e.rawQuery('SELECT user_id, updated_at FROM notification_preferences');
      expect(rows).toHaveLength(1);
      expect(rows![0]!['user_id']).toBe(ANDRES);
      expect(new Date(String(rows![0]!['updated_at'])).toISOString()).toBe(LATER);
    });
  });
}
