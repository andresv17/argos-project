import { afterEach, describe, expect, it } from 'vitest';
import type { NotificationRecord } from '../../src/application/ports/notification.port.ts';
import { LeaveFinderContactUseCase, ListFinderContactsUseCase } from '../../src/application/use-cases/finder-contact-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { hashEmergencyToken } from '../../src/domain/emergency/token.ts';
import { ANDRES, ENGINE_FACTORIES, MARIA, PET, makeCoOwners, type Engine012 } from '../fixtures/co-ownership-012.ts';
import { NOTICE, emergencyCases, emergencyDeps } from '../fixtures/emergency-012.ts';

/**
 * T3654 (Feature 023, Bloque G, [GH:#141]): aviso `QR_CONTACT_LEFT` a propietario y co-propietarios (solo in-app, tras la respuesta, `dedupeKey` = id del contacto, sin coalescer, `params` solo `petName` y `occurredAt`)
 * y listado `GET /pets/{petId}/finder-contacts` para titulares. Memoria y SQLite (PostgreSQL se omite sin `TEST_DATABASE_URL`).
 *
 * @implements REQ-QRC23-002, INV-023-005, SC-023-007
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

const KEY = 'c'.repeat(64);
const SECRET_NAME = 'Zoraida Unica';
const SECRET_CONTACT = 'zoraida.unica@example.com';
const SECRET_NOTE = 'nota-secreta-del-lector';
const GOOD = { displayName: SECRET_NAME, contact: SECRET_CONTACT, note: SECRET_NOTE };
const notifications = (e: Engine012): Promise<NotificationRecord[]> => e.run((r) => r.notifications.listAll()).then((rows) => rows.filter((n) => n.type === 'QR_CONTACT_LEFT'));

for (const factory of ENGINE_FACTORIES) {
  describe.skipIf(!factory.enabled)(`T3654 aviso y listado del contacto del lector (${factory.name})`, { timeout: 120_000 }, () => {
    const boot = async () => {
      engine = await factory.make();
      await makeCoOwners(engine, [MARIA]);
      const deferred: Array<() => Promise<void>> = [];
      const logs: string[] = [];
      const base = { deps: { ...engine.deps, emitAfterResponse: (task: () => Promise<void>) => void deferred.push(task), structuredLog: { warn: (m: string, f?: unknown) => void logs.push(m + JSON.stringify(f ?? {})), info: () => undefined, error: (m: string) => void logs.push(m) } } as ApplicationDeps };
      const deps = emergencyDeps(base);
      const use = emergencyCases(deps);
      await use.updatePhone(ANDRES, '+573001112233');
      await use.setConsent(ANDRES, PET, { visible: true, noticeVersion: NOTICE });
      await use.updateAllergies(ANDRES, PET, ['Penicilina']);
      const { token } = (await use.activate(ANDRES, PET)) as { token: string };
      deferred.length = 0;
      const run = async (): Promise<void> => {
        for (const task of deferred.splice(0)) await task();
      };
      const send = (body: unknown = GOOD, limitKey = KEY) => new LeaveFinderContactUseCase(deps).execute({ tokenHash: hashEmergencyToken(token), limitKey, body });
      const list = (actor: string) => new ListFinderContactsUseCase(deps).execute(actor, PET);
      return { e: engine, deps, deferred, logs, run, send, list, use };
    };

    it('[REQ-QRC23-002][SC-023-007] un contacto avisa DESPUES de la respuesta a propietario y co-propietario, con dedupeKey = id del contacto y params solo petName y occurredAt', async () => {
      const { e, deferred, run, send } = await boot();
      const result = await send();
      if (!result.accepted) throw new Error('debia aceptarse');
      expect(deferred).toHaveLength(1);
      expect(await notifications(e)).toHaveLength(0); // aun no: es posterior a la respuesta
      await run();
      const rows = await notifications(e);
      expect(rows.map((n) => n.recipientUserId).sort()).toEqual([ANDRES, MARIA].sort());
      for (const row of rows) {
        expect(row).toMatchObject({ category: 'HEALTH_QR', targetKind: 'PET_QR', targetRef: PET, petId: PET, sourceId: null, actorUserId: null, dedupeKey: result.contactId, readAt: null });
        expect(Object.keys(row.params).sort()).toEqual(['occurredAt', 'petName']);
      }
    });

    it('[INV-023-005][REQ-QRC23-002] la notificacion no contiene nada del lector (nombre, medio, nota), ni IP, token o hash', async () => {
      const { e, run, send } = await boot();
      await send();
      await run();
      const dump = JSON.stringify(await notifications(e)).toLowerCase();
      expect(dump.length).toBeGreaterThan(10);
      for (const secret of [SECRET_NAME, SECRET_CONTACT, SECRET_NOTE, KEY]) expect(dump).not.toContain(secret.toLowerCase());
    });

    it('[REQ-QRC23-002] cada contacto avisa por separado (sin coalescer) y repetir la tarea del mismo contacto no duplica', async () => {
      const { e, deferred, run, send } = await boot();
      const first = await send();
      const second = await send({ ...GOOD, displayName: 'Otra persona' });
      expect(deferred).toHaveLength(2);
      const snapshot = [...deferred];
      await run();
      for (const task of snapshot) await task(); // misma emision otra vez: idempotente por (destinatario, dedupeKey)
      const rows = await notifications(e);
      expect(rows).toHaveLength(4);
      expect(new Set(rows.map((n) => n.dedupeKey)).size).toBe(2);
      expect([first, second].every((r) => r.accepted)).toBe(true);
    });

    it('[REQ-QRC23-002] un envio rechazado (429 o 422) no programa ninguna emision y ningun registro lleva datos del lector', async () => {
      const { deferred, logs, run, send } = await boot();
      for (let i = 0; i < 3; i += 1) await send();
      deferred.length = 0;
      expect(await send()).toMatchObject({ accepted: false }); // 4.o: 429
      await expect(send({ basura: 1 })).rejects.toBeInstanceOf(Error); // 422
      expect(deferred).toHaveLength(0);
      await run();
      expect(logs.join('\n')).not.toContain(SECRET_CONTACT);
      expect(logs.join('\n')).not.toContain(SECRET_NAME);
    });

    it('[REQ-QRC23-002][INV-023-005] el listado: propietario y co-propietario ven nombre, medio, nota y fecha del mas reciente al mas antiguo; un tercero no es titular', async () => {
      const { e, list, send } = await boot();
      e.setNow('2026-11-26T11:00:00.000Z');
      await send({ displayName: 'Primero', contact: '3001112233' });
      e.setNow('2026-11-26T12:00:00.000Z');
      await send({ displayName: 'Segundo', contact: '3004445566', note: 'Con nota' });
      for (const actor of [ANDRES, MARIA]) {
        const { contacts } = await list(actor);
        expect(contacts.map((c) => c.displayName)).toEqual(['Segundo', 'Primero']);
        expect(contacts[0]).toEqual({ id: expect.any(String), displayName: 'Segundo', contact: '3004445566', note: 'Con nota', createdAt: '2026-11-26T12:00:00.000Z', readAt: null });
        expect(contacts[1]!.note).toBeUndefined();
        expect(Object.keys(contacts[1]!).sort()).toEqual(['contact', 'createdAt', 'displayName', 'id', 'readAt']);
        expect(Object.keys(contacts[0]!).sort()).toEqual(['contact', 'createdAt', 'displayName', 'id', 'note', 'readAt']);
      }
      await expect(list('usuario-sin-relacion')).rejects.toMatchObject({ code: 'ERR-PET-NOT-FOUND' });
      e.setNow('2027-01-10T12:00:00.000Z'); // 45 dias despues del primero ya no sale
      expect((await list(ANDRES)).contacts.map((c) => c.displayName)).toEqual([]);
    });
  });
}
