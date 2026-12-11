import { afterEach, describe, expect, it } from 'vitest';
import { purgeFinderContacts, runMaintenance } from '../../src/application/use-cases/maintenance-use-cases.ts';
import { QR_CONTACT_RETENTION_DAYS } from '../../src/domain/emergency/finder-contact.ts';
import { ARGOS } from '../fixtures/application-harness.ts';
import { createApi, type Api } from './api/api-harness.ts';

/**
 * T3655 (Feature 023, Bloque G, [GH:#141]): purga diaria de `pet_finder_contacts` a los 45 dias y anulacion de `limit_key` pasadas 2 h, cableada al barrido de mantenimiento (patron `purgeOwnershipData`).
 *
 * @implements REQ-QRC23-004, D23-14
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const NOW = '2026-12-20T12:00:00.000Z';
const at = (offsetMs: number): string => new Date(Date.parse(NOW) + offsetMs).toISOString();
const DAY = 86_400_000;
const HOUR = 3_600_000;

function seed(a: Api, id: string, createdOffsetMs: number, limitKey: string | null): void {
  const created = at(createdOffsetMs);
  a.db
    .prepare('INSERT INTO pet_finder_contacts (id, pet_id, display_name, contact, note, created_at, expires_at, read_at, limit_key) VALUES (?, ?, ?, ?, NULL, ?, ?, NULL, ?)')
    .run(id, ARGOS.id, 'Lector', '3001234567', created, new Date(Date.parse(created) + QR_CONTACT_RETENTION_DAYS * DAY).toISOString(), limitKey);
}
const ids = (a: Api): string[] => a.db.prepare('SELECT id FROM pet_finder_contacts ORDER BY id').pluck().all() as string[];
const keys = (a: Api): Array<string | null> => a.db.prepare('SELECT limit_key FROM pet_finder_contacts ORDER BY id').pluck().all() as Array<string | null>;

describe('T3655 purga de los contactos del lector del QR [REQ-QRC23-004]', () => {
  it('borra lo vencido a los 45 dias (el borde exacto ya vence) y conserva lo vigente; es idempotente', async () => {
    api = await createApi();
    api.clock.setClock(NOW.slice(0, 10), NOW);
    seed(api, 'a-vencido-hace-1-dia', -(QR_CONTACT_RETENTION_DAYS + 1) * DAY, null);
    seed(api, 'b-vence-ahora', -QR_CONTACT_RETENTION_DAYS * DAY, null);
    seed(api, 'c-vence-en-1-s', -QR_CONTACT_RETENTION_DAYS * DAY + 1000, null);
    seed(api, 'd-reciente', -HOUR, null);
    expect(await purgeFinderContacts(api.deps)).toEqual({ contactsPurged: 2, limitKeysCleared: 0 });
    expect(ids(api)).toEqual(['c-vence-en-1-s', 'd-reciente']);
    expect(await purgeFinderContacts(api.deps)).toEqual({ contactsPurged: 0, limitKeysCleared: 0 });
  });

  it('anula limit_key en las filas de mas de 2 h (la huella de la IP no vive 45 dias) y respeta las recientes', async () => {
    api = await createApi();
    api.clock.setClock(NOW.slice(0, 10), NOW);
    seed(api, 'a-3h', -3 * HOUR, 'a'.repeat(64));
    seed(api, 'b-1h', -HOUR, 'b'.repeat(64));
    seed(api, 'c-sin-clave', -5 * DAY, null);
    expect((await purgeFinderContacts(api.deps)).limitKeysCleared).toBe(1);
    expect(keys(api)).toEqual([null, 'b'.repeat(64), null]);
  });

  it('el barrido diario de mantenimiento la ejecuta: un registro vencido desaparece tras runMaintenance', async () => {
    api = await createApi();
    api.clock.setClock(NOW.slice(0, 10), NOW);
    seed(api, 'a-vencido', -(QR_CONTACT_RETENTION_DAYS + 2) * DAY, null);
    seed(api, 'b-vigente', -2 * DAY, null);
    await runMaintenance(api.deps);
    expect(ids(api)).toEqual(['b-vigente']);
  });

  it('procesa mas de un lote (200) y no lanza ante un fallo: el siguiente barrido reanuda', async () => {
    api = await createApi();
    api.clock.setClock(NOW.slice(0, 10), NOW);
    for (let n = 0; n < 230; n += 1) seed(api, `x-${String(n).padStart(3, '0')}`, -(QR_CONTACT_RETENTION_DAYS + 3) * DAY, null);
    expect((await purgeFinderContacts(api.deps)).contactsPurged).toBe(230);
    expect(ids(api)).toEqual([]);
    api.db.exec('DROP TABLE pet_finder_contacts');
    await expect(purgeFinderContacts(api.deps)).resolves.toEqual({ contactsPurged: 0, limitKeysCleared: 0 });
  });

  it('B-1: un fallo al purgar los contadores diarios no salta la purga de los contactos de 45 dias', async () => {
    api = await createApi();
    api.clock.setClock(NOW.slice(0, 10), NOW);
    seed(api, 'a-vencido', -(QR_CONTACT_RETENTION_DAYS + 1) * DAY, null);
    api.db.exec('DROP TABLE pet_finder_contact_daily');
    expect((await purgeFinderContacts(api.deps)).contactsPurged).toBe(1);
    expect(ids(api)).toEqual([]);
  });
});
