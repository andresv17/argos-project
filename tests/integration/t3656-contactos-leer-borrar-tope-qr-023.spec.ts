import { afterEach, describe, expect, it } from 'vitest';
import { DeleteFinderContactUseCase, LeaveFinderContactUseCase, ListFinderContactsUseCase, MarkFinderContactReadUseCase } from '../../src/application/use-cases/finder-contact-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { QR_CONTACT_MAX_PER_PET_PER_DAY, platformDayOf, secondsUntilPlatformMidnight } from '../../src/domain/emergency/finder-contact.ts';
import { hashEmergencyToken } from '../../src/domain/emergency/token.ts';
import { ANDRES, ENGINE_FACTORIES, MARIA, NOW, PET, type Engine012 } from '../fixtures/co-ownership-012.ts';
import { NOTICE, emergencyCases, emergencyDeps } from '../fixtures/emergency-012.ts';

/**
 * T3656 (Feature 023, Bloque G, [GH:#141]; `emergency-finder-contact` 0.2.0): marcar leido, borrar y tope diario por mascota sobre memoria, SQLite y PostgreSQL (se omite sin `TEST_DATABASE_URL`).
 * El contador del dia es propio: borrar no devuelve cupo; el dia natural es el de America/Bogota; el barrido borra los contadores viejos.
 *
 * @implements REQ-QRC23-002, REQ-QRC23-005, INV-023-005, EDGE-023-008
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

const GOOD = { displayName: 'Marta', contact: '+57 300 123 4567' };
const key = (i: number): string => String(i % 16).repeat(64).slice(0, 64);

describe('T3656 dominio del dia natural de Bogota', () => {
  it('platformDayOf y secondsUntilPlatformMidnight usan UTC-5', () => {
    expect(platformDayOf('2026-11-27T04:59:59.000Z')).toBe('2026-11-26');
    expect(platformDayOf('2026-11-27T05:00:00.000Z')).toBe('2026-11-27');
    expect(secondsUntilPlatformMidnight('2026-11-26T15:00:00.000Z')).toBe(14 * 3600);
    expect(secondsUntilPlatformMidnight('2026-11-27T04:59:59.500Z')).toBe(1);
  });
});

for (const factory of ENGINE_FACTORIES) {
  describe.skipIf(!factory.enabled)(`T3656 leer, borrar y tope diario (${factory.name})`, { timeout: 120_000 }, () => {
    const boot = async () => {
      engine = await factory.make();
      engine.setNow(NOW);
      const deps: ApplicationDeps = emergencyDeps(engine);
      const use = emergencyCases(deps);
      await use.updatePhone(ANDRES, '+573001112233');
      await use.setConsent(ANDRES, PET, { visible: true, noticeVersion: NOTICE });
      await use.updateAllergies(ANDRES, PET, ['Penicilina']);
      const { token } = (await use.activate(ANDRES, PET)) as { token: string };
      const leave = new LeaveFinderContactUseCase(deps);
      const send = (limitKey: string) => leave.execute({ tokenHash: hashEmergencyToken(token), limitKey, body: GOOD });
      return { e: engine, deps, send, list: new ListFinderContactsUseCase(deps), read: new MarkFinderContactReadUseCase(deps), del: new DeleteFinderContactUseCase(deps) };
    };
    const code = async (promise: Promise<unknown>): Promise<string> => {
      try {
        await promise;
        return 'OK';
      } catch (error) {
        return (error as { code?: string }).code ?? 'ERROR';
      }
    };

    it('[REQ-QRC23-002] leer fija readAt una sola vez y lo ven todos los titulares; un no titular y un id ajeno dan 404 uniforme', async () => {
      const { send, list, read, e } = await boot();
      await send(key(0));
      const [{ id }] = (await list.execute(ANDRES, PET)).contacts as unknown as [{ id: string }];
      expect(await read.execute(ANDRES, PET, id)).toEqual({ id, readAt: NOW });
      e.setNow('2026-11-26T10:30:00.000Z');
      expect(await read.execute(ANDRES, PET, id)).toEqual({ id, readAt: NOW });
      expect((await list.execute(ANDRES, PET)).contacts[0]?.readAt).toBe(NOW);
      expect(await code(read.execute(MARIA, PET, id))).toBe('ERR-PET-NOT-FOUND');
      expect(await code(read.execute(ANDRES, PET, 'no-existe'))).toBe('ERR-PET-NOT-FOUND');
    });

    it('[REQ-QRC23-005] borrar es definitivo y un segundo borrado o el de un no titular dan 404', async () => {
      const { send, list, del } = await boot();
      await send(key(0));
      const [{ id }] = (await list.execute(ANDRES, PET)).contacts as unknown as [{ id: string }];
      expect(await code(del.execute(MARIA, PET, id))).toBe('ERR-PET-NOT-FOUND');
      expect(await code(del.execute(ANDRES, PET, id))).toBe('OK');
      expect((await list.execute(ANDRES, PET)).contacts).toEqual([]);
      expect(await code(del.execute(ANDRES, PET, id))).toBe('ERR-PET-NOT-FOUND');
    });

    it('[EDGE-023-008] tope de 10 por mascota y dia: el 11.o se rechaza con Retry-After a la medianoche de Bogota, borrar no devuelve cupo, el rechazo no cuenta, y el dia siguiente vuelve', async () => {
      const { send, list, del, e } = await boot();
      for (let i = 0; i < QR_CONTACT_MAX_PER_PET_PER_DAY; i += 1) expect((await send(key(i))).accepted).toBe(true);
      expect(await send(key(11))).toEqual({ accepted: false, retryAfterSeconds: secondsUntilPlatformMidnight(NOW) });
      const [{ id }] = (await list.execute(ANDRES, PET)).contacts as unknown as [{ id: string }];
      await del.execute(ANDRES, PET, id);
      expect((await send(key(12))).accepted).toBe(false); // borrar no devuelve cupo
      expect(await e.run((r) => r.finderContacts.acceptedOnDay(PET, platformDayOf(NOW)))).toBe(10);
      e.setNow('2026-11-27T05:00:00.000Z');
      expect((await send(key(13))).accepted).toBe(true);
    });

    it('[REQ-QRC23-004] el barrido borra los contadores de mas de 2 dias y deja los recientes', async () => {
      const { e } = await boot();
      await e.run(async (r) => {
        await r.finderContacts.bumpDay(PET, '2026-11-20');
        await r.finderContacts.bumpDay(PET, '2026-11-25');
        await r.finderContacts.bumpDay(PET, '2026-11-25');
      });
      expect(await e.run((r) => r.finderContacts.purgeDaysBefore('2026-11-24'))).toBe(1);
      expect(await e.run((r) => r.finderContacts.acceptedOnDay(PET, '2026-11-20'))).toBe(0);
      expect(await e.run((r) => r.finderContacts.acceptedOnDay(PET, '2026-11-25'))).toBe(2);
    });
  });
}
