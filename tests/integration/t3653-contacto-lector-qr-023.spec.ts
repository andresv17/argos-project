import { afterEach, describe, expect, it } from 'vitest';
import { LeaveFinderContactUseCase } from '../../src/application/use-cases/finder-contact-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { QR_CONTACT_MAX_PER_IP_TOKEN_PER_HOUR, QR_CONTACT_RETENTION_DAYS } from '../../src/domain/emergency/finder-contact.ts';
import { hashEmergencyToken } from '../../src/domain/emergency/token.ts';
import { ANDRES, ENGINE_FACTORIES, NOW, PET, type Engine012 } from '../fixtures/co-ownership-012.ts';
import { NOTICE, emergencyCases, emergencyDeps } from '../fixtures/emergency-012.ts';

/**
 * T3653 (Feature 023, Bloque G, [GH:#141]): caso de uso `LeaveFinderContactUseCase` y repositorio `pet_finder_contacts` sobre memoria, SQLite y PostgreSQL (se omite sin `TEST_DATABASE_URL`).
 * Orden 404 -> 422 -> 429; limitador de 3 envios aceptados por IP y token por hora (clave HMAC, ventana deslizante); rechazados sin rastro; con el QR apagado nunca 429.
 *
 * @implements REQ-QRC23-001, REQ-QRC23-003, REQ-QRC23-004, INV-023-005, EDGE-023-008, EDGE-023-009
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

const KEY_A = 'a'.repeat(64);
const KEY_B = 'b'.repeat(64);
const GOOD = { displayName: 'Marta', contact: '+57 300 123 4567', note: 'Lo encontre en el parque.' };
const HOUR = 3_600_000;
const iso = (offsetMs: number): string => new Date(Date.parse(NOW) + offsetMs).toISOString();

for (const factory of ENGINE_FACTORIES) {
  describe.skipIf(!factory.enabled)(`T3653 contacto del lector del QR (${factory.name})`, { timeout: 120_000 }, () => {
    const bootQr = async () => {
      engine = await factory.make();
      engine.setNow(NOW);
      const deps: ApplicationDeps = emergencyDeps(engine);
      const use = emergencyCases(deps);
      await use.updatePhone(ANDRES, '+573001112233');
      await use.setConsent(ANDRES, PET, { visible: true, noticeVersion: NOTICE });
      await use.updateAllergies(ANDRES, PET, ['Penicilina']);
      const { token } = (await use.activate(ANDRES, PET)) as { token: string };
      const leave = new LeaveFinderContactUseCase(deps);
      const send = (body: unknown, limitKey = KEY_A, tokenArg = token) => leave.execute({ tokenHash: hashEmergencyToken(tokenArg), limitKey, body });
      const rows = () => engine!.run((r) => r.finderContacts.listByPet(PET, '2000-01-01T00:00:00.000Z'));
      return { e: engine, use, token, send, rows };
    };
    const code = async (promise: Promise<unknown>): Promise<string> => {
      try {
        await promise;
        return 'OK';
      } catch (error) {
        return (error as { code?: string }).code ?? 'ERROR';
      }
    };

    it('[REQ-QRC23-001][REQ-QRC23-004] acepta, guarda la fila saneada con vencimiento a 45 dias y la clave HMAC, y el listado la devuelve', async () => {
      const { send, rows, e } = await bootQr();
      const result = await send({ ...GOOD, displayName: '  Marta  ' });
      expect(result).toMatchObject({ accepted: true, petId: PET, createdAt: NOW });
      const [row] = await rows();
      expect(row).toMatchObject({ petId: PET, displayName: 'Marta', contact: '+57 300 123 4567', note: 'Lo encontre en el parque.', createdAt: NOW, readAt: null, limitKey: KEY_A });
      expect(Date.parse(row!.expiresAt) - Date.parse(NOW)).toBe(QR_CONTACT_RETENTION_DAYS * 24 * HOUR);
      expect(await e.run((r) => r.finderContacts.listByPet(PET, iso(46 * 24 * HOUR)))).toEqual([]);
    });

    it('[REQ-QRC23-003][EDGE-023-009] el 4.o envio en una hora es 429 con Retry-After desde el mas antiguo de la ventana; otra clave no se ve afectada; la ventana desliza', async () => {
      const { send, rows, e } = await bootQr();
      for (let i = 0; i < QR_CONTACT_MAX_PER_IP_TOKEN_PER_HOUR; i += 1) {
        e.setNow(iso(i * 60_000));
        expect((await send(GOOD)).accepted).toBe(true);
      }
      e.setNow(iso(10 * 60_000));
      expect(await send(GOOD)).toEqual({ accepted: false, retryAfterSeconds: 50 * 60 });
      expect(await rows()).toHaveLength(3); // el rechazado no deja rastro ni suma
      expect((await send(GOOD, KEY_B)).accepted).toBe(true);
      e.setNow(iso(HOUR + 30_000)); // el primero (t0) ya salio de la ventana
      expect((await send(GOOD)).accepted).toBe(true);
      expect(await send(GOOD)).toMatchObject({ accepted: false });
    });

    it('[REQ-QRC23-003][EDGE-023-009] los envios rechazados por saneo (422) no cuentan para el limite', async () => {
      const { send, rows } = await bootQr();
      for (let i = 0; i < 5; i += 1) expect(await code(send({ ...GOOD, note: '<b>hola</b>' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
      for (let i = 0; i < 3; i += 1) expect((await send(GOOD)).accepted).toBe(true);
      expect(await rows()).toHaveLength(3);
    });

    it('[EDGE-023-009] el saneo rechaza HTML, enlaces, controles, campos extra y longitudes fuera de rango sin reflejar el valor', async () => {
      const { send } = await bootQr();
      const bad: unknown[] = [
        undefined, null, [], 'texto', {},
        { ...GOOD, displayName: '' }, { ...GOOD, displayName: 'x'.repeat(61) }, { ...GOOD, contact: 'ab' }, { ...GOOD, contact: '1'.repeat(81) }, { ...GOOD, note: 'n'.repeat(301) },
        { ...GOOD, extra: 1 }, { ...GOOD, displayName: 5 }, { ...GOOD, note: '<script>alert(1)</script>' }, { ...GOOD, note: 'visita https://malo.example' }, { ...GOOD, note: 'WWW.malo.example' },
        { ...GOOD, note: 'javascript:alert(1)' }, { ...GOOD, displayName: 'Ana\u0000' }, { ...GOOD, contact: 'mailto:a@b.co' }, { ...GOOD, displayName: 'a‮b' }, { ...GOOD, displayName: '   ' },
      ];
      for (const body of bad) {
        try {
          await send(body);
          expect.unreachable(JSON.stringify(body));
        } catch (error) {
          expect((error as { code?: string }).code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
          expect(JSON.stringify(error)).not.toContain('malo.example');
        }
      }
      expect((await send({ displayName: 'Ana', contact: 'ana@example.com' })).accepted).toBe(true); // nota ausente
      expect((await send({ ...GOOD, note: 'Linea 1\nLinea 2' })).accepted).toBe(true); // la nota admite saltos de linea
    });

    it('[REQ-QRC23-003][EDGE-023-008] token invalido o QR apagado = 404 uniforme (gana al 422 y NUNCA hay 429 con el QR apagado, aunque el cupo este agotado)', async () => {
      const { send, use, token, rows } = await bootQr();
      expect(await code(send(GOOD, KEY_A, 'x'.repeat(43)))).toBe('ERR-PET-NOT-FOUND');
      expect(await code(send({ basura: true }, KEY_A, 'x'.repeat(43)))).toBe('ERR-PET-NOT-FOUND'); // 404 antes que 422
      for (let i = 0; i < 3; i += 1) await send(GOOD);
      await use.deactivate(ANDRES, PET);
      expect(await code(send(GOOD))).toBe('ERR-PET-NOT-FOUND'); // cupo agotado + QR apagado: 404, no 429
      expect(await code(send({ basura: true }))).toBe('ERR-PET-NOT-FOUND');
      expect(await rows()).toHaveLength(3);
      expect(token).toHaveLength(43);
    });

    it('[EDGE-023-008][REQ-QRC23-003] envios concurrentes del mismo token y clave: exactamente 3 aceptados', async () => {
      const { send, rows } = await bootQr();
      const results = await Promise.allSettled(Array.from({ length: 6 }, () => send(GOOD)));
      const accepted = results.filter((r) => r.status === 'fulfilled' && r.value.accepted).length;
      expect(accepted).toBe(QR_CONTACT_MAX_PER_IP_TOKEN_PER_HOUR);
      expect(await rows()).toHaveLength(QR_CONTACT_MAX_PER_IP_TOKEN_PER_HOUR);
    });

    it('[INV-023-005] la vista publica de la ficha no cambia y el resultado del envio no lleva datos del dueno', async () => {
      const { send, use, token } = await bootQr();
      const before = JSON.stringify(await use.publicView(token));
      const result = await send(GOOD);
      expect(Object.keys(result).sort()).toEqual(['accepted', 'contactId', 'createdAt', 'petId']);
      expect(JSON.stringify(await use.publicView(token))).toBe(before);
    });

    it('[REQ-QRC23-004] el repositorio purga lo vencido por lotes y anula las claves del limitador pasada la ventana', async () => {
      const { send, rows, e } = await bootQr();
      await send(GOOD);
      e.setNow(iso(3 * HOUR));
      await send(GOOD, KEY_B);
      expect(await e.run((r) => r.finderContacts.clearLimitKeysBefore(iso(2 * HOUR)))).toBe(1);
      expect((await rows()).map((r) => r.limitKey).sort((a, b) => String(a).localeCompare(String(b)))).toEqual([KEY_B, null].sort((a, b) => String(a).localeCompare(String(b))));
      expect(await e.run((r) => r.finderContacts.purgeExpired(iso(44 * 24 * HOUR), 10))).toBe(0);
      expect(await e.run((r) => r.finderContacts.purgeExpired(iso(45 * 24 * HOUR), 1))).toBe(1); // lote de 1: solo el primero vencido
      expect(await e.run((r) => r.finderContacts.purgeExpired(iso(46 * 24 * HOUR), 10))).toBe(1);
      expect(await rows()).toEqual([]);
    });
  });
}
