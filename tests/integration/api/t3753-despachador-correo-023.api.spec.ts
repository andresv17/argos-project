import { afterEach, describe, expect, it } from 'vitest';
import { emitNotifications, asMembers } from '../../../src/application/use-cases/notification-emitter.ts';
import { purgeNotificationEmailDispatch } from '../../../src/application/use-cases/maintenance-use-cases.ts';
import type { EmergencyServices } from '../../../src/application/use-cases/use-case-support.ts';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { ARGOS, canonicalState } from '../../fixtures/application-harness.ts';
import { SequentialEntropy } from '../../fixtures/emergency-012.ts';
import { createApi, type Api } from './api-harness.ts';

/**
 * T3753 por HTTP sobre SQLite (023, Bloque F, R3, [GH:#76]; notification-email-preferences 0.1.0 y email-transactional 0.1.1 APPROVED): el despachador se suscribe al emisor de 016 y entrega por EmailSenderPort el correo
 * minimo de QR_CONTACT_LEFT (sin nombre, medio ni nota del lector); tema apagado, correo sin verificar, modo de envio, supresion, deduplicacion unica, fallo sin reintento, rollback y purga de 45 dias.
 * REQ-INV23-019, REQ-INV23-020, INV-023-011, INV-023-013, EDGE-023-026.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const NC = { contract: false } as const;
const NOW = '2026-11-26T15:00:00.000Z';
const PET = ARGOS.id;
const NOTICE = '0.1.0';
const config: EmergencyServices = { phoneHmacKey: 'phone-hmac-key-A-0123456789abcdef0123456789', publicBaseUrl: 'https://argos.example', noticeVersion: NOTICE, noticeEffectiveAt: '2026-11-01T00:00:00.000Z', entropy: new SequentialEntropy() };
const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 60));
const dispatchRows = (a: Api): number => a.db.prepare('SELECT COUNT(*) FROM notification_email_dispatch').pluck().get() as number;
const setParam = (a: Api, key: string, value: string): void => {
  a.db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at) VALUES (?, ?, 'prueba', '2026-11-20T00:00:00.000Z') ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, value);
};

async function boot(options: { verified?: boolean; suppression?: (address: string) => boolean; unsubscribe?: boolean } = {}): Promise<{ a: Api; sender: MemoryEmailSender; token: string; andres: string }> {
  const sender = new MemoryEmailSender();
  const a = await createApi(canonicalState(), {
    emergency: { ...config, entropy: new SequentialEntropy() },
    email: {
      sender,
      publicBaseUrl: 'https://tipi.pet',
      ...(options.suppression === undefined ? {} : { suppression: { isSuppressed: async (address: string) => options.suppression!(address) } }),
      ...(options.unsubscribe === true ? { unsubscribe: { linkFor: (userId: string, topic: string) => ({ pageUrl: `https://tipi.pet/baja-correo#token=${topic}.${userId}`, oneClickUrl: `https://tipi.pet/api/email/unsubscribe?token=${topic}.${userId}` }) } } : {}),
    },
  });
  api = a;
  a.clock.setClock(NOW.slice(0, 10), NOW);
  const verified = options.verified !== false;
  a.db.prepare(`UPDATE users SET email = 'andres@ejemplo.com', email_verified_at = ${verified ? "'2026-11-01T00:00:00.000Z'" : 'NULL'} WHERE username = 'andres'`).run();
  const andres = await a.login('andres');
  await a.call('PUT', '/api/account/phone', { cookie: andres, body: { phone: '+573001112233' }, ...NC });
  await a.call('PUT', `/api/pets/${PET}/emergency-card/phone-consent`, { cookie: andres, body: { visible: true, noticeVersion: NOTICE }, ...NC });
  await a.call('PUT', `/api/pets/${PET}/critical-allergies`, { cookie: andres, body: { criticalAllergies: ['Penicilina'] }, ...NC });
  const issued = await a.call('POST', `/api/pets/${PET}/emergency-card/activate`, { cookie: andres, body: { consentAccepted: true, noticeVersion: NOTICE }, ...NC });
  return { a, sender, token: (issued.json as { token: string }).token, andres };
}
const leave = (a: Api, token: string, body: unknown = { displayName: 'Zoraida Unica', contact: 'zoraida.unica@example.com', note: 'nota-secreta-del-lector' }) =>
  a.call('POST', `/api/emergency/${token}/finder-contact`, { cookie: null, csrf: false, body, ip: '203.0.113.9', ...NC });
const userId = (a: Api): string => a.db.prepare("SELECT id FROM users WHERE username = 'andres'").pluck().get() as string;

describe('T3753 QR_CONTACT_LEFT por defecto [REQ-INV23-019, REQ-INV23-020, INV-023-011]', () => {
  it('un contacto del lector envia UN correo minimo al correo verificado del titular: con mascota y enlace a la ficha, sin nombre, medio, nota, IP ni token', async () => {
    const { a, sender, token } = await boot();
    expect((await leave(a, token)).status).toBe(202);
    await flush();
    const mails = sender.sent.filter((m) => m.to === 'andres@ejemplo.com');
    expect(mails).toHaveLength(1);
    const mail = mails[0]!;
    expect(mail.subject).toBe('Alguien dejó un mensaje sobre tu mascota en Tipi');
    expect(mail.text).toContain('Alguien dejó un mensaje sobre tu mascota Argos. Míralo en Tipi.');
    expect(mail.text).toContain(`https://tipi.pet/?pet=${PET}`);
    const everything = `${mail.subject}${mail.text}${mail.html}`;
    expect(everything).not.toMatch(/zoraida|nota-secreta|example\.com|203\.0\.113|microchip/i);
    expect(everything).not.toContain(token);
    expect(sender.sent.every((m) => m.to === 'andres@ejemplo.com')).toBe(true); // los demas titulares no tienen correo verificado
    expect(dispatchRows(a)).toBe(1);
    expect(a.db.prepare("SELECT COUNT(*) FROM notifications WHERE type = 'QR_CONTACT_LEFT'").pluck().get()).toBeGreaterThanOrEqual(1); // la notificacion in-app no cambia
  });

  it('con el pie de baja conectado (R4) el correo lleva «Apagar este tipo de correos» con ese enlace', async () => {
    const { a, sender, token } = await boot({ unsubscribe: true });
    await leave(a, token);
    await flush();
    expect(sender.sent[0]!.text).toContain(`Apagar este tipo de correos: https://tipi.pet/baja-correo#token=QR_CONTACT_LEFT.${userId(a)}`);
  });
});

describe('T3753 condiciones de envio [REQ-INV23-019, EDGE-023-026]', () => {
  it('tema apagado: no sale nada ni se reserva; al volver a encenderlo el siguiente contacto si sale', async () => {
    const { a, sender, token, andres } = await boot();
    await a.call('PUT', '/api/notifications/email-preferences', { cookie: andres, body: { topics: { QR_CONTACT_LEFT: false } }, ...NC });
    await leave(a, token);
    await flush();
    expect([sender.sent.length, dispatchRows(a)]).toEqual([0, 0]);
    await a.call('PUT', '/api/notifications/email-preferences', { cookie: andres, body: { topics: { QR_CONTACT_LEFT: true } }, ...NC });
    await leave(a, token, { displayName: 'Otro', contact: '3001234567' });
    await flush();
    expect(sender.sent).toHaveLength(1);
  });

  it('correo sin verificar o sin correo principal: no sale nada (aunque el tema este activo) y el PUT se acepta', async () => {
    const { a, sender, token } = await boot({ verified: false });
    await leave(a, token);
    await flush();
    expect([sender.sent.length, dispatchRows(a)]).toEqual([0, 0]);
    a.db.prepare("UPDATE users SET email = NULL WHERE username = 'andres'").run();
    await leave(a, token, { displayName: 'Otro', contact: '3001234567' });
    await flush();
    expect(sender.sent).toHaveLength(0);
  });

  it('modo de envio: CRITICAL_ONLY y PAUSED (o email.sending_paused) no dejan salir una notificacion; ALL si', async () => {
    const { a, sender } = await boot();
    setParam(a, 'email.sending_mode', 'CRITICAL_ONLY');
    await emit(a, 'QR_CONTACT_LEFT', 'm-1');
    await flush();
    setParam(a, 'email.sending_mode', 'PAUSED');
    await emit(a, 'QR_CONTACT_LEFT', 'm-2');
    await flush();
    setParam(a, 'email.sending_mode', 'ALL');
    setParam(a, 'email.sending_paused', 'true');
    await emit(a, 'QR_CONTACT_LEFT', 'm-3');
    await flush();
    expect([sender.sent.length, dispatchRows(a)]).toEqual([0, 0]);
    setParam(a, 'email.sending_paused', 'false');
    await emit(a, 'QR_CONTACT_LEFT', 'm-4');
    await flush();
    expect(sender.sent).toHaveLength(1);
  });

  it('direccion suprimida (puerto): no sale nada ni se reserva', async () => {
    const { a, sender, token } = await boot({ suppression: (address) => address === 'andres@ejemplo.com' });
    await leave(a, token);
    await flush();
    expect([sender.sent.length, dispatchRows(a)]).toEqual([0, 0]);
  });

  it('con la categoria in-app HEALTH_QR apagada el correo de QR_CONTACT_LEFT SI sale (canal independiente, H-R3-01)', async () => {
    const { a, sender, token, andres } = await boot();
    await a.call('PUT', '/api/notifications/preferences', { cookie: andres, body: { caregiver: true, activity: true, healthQr: false }, ...NC });
    await leave(a, token);
    await flush();
    expect(sender.sent).toHaveLength(1);
    expect(a.db.prepare("SELECT COUNT(*) FROM notifications WHERE type = 'QR_CONTACT_LEFT' AND recipient_user_id = ?").pluck().get(userId(a))).toBe(0);
  });
});

/** Emision directa en una UoW de la composicion (la misma ruta que usan los casos de uso de 016). */
async function emit(a: Api, type: 'QR_SCANNED' | 'VACCINE_DUE_SOON' | 'OWNER_REQUEST_PENDING' | 'QR_CONTACT_LEFT', dedupeKey: string, options: { fail?: boolean } = {}): Promise<void> {
  const run = a.deps.uow.runInTransaction(async (repositories) => {
    await emitNotifications(a.deps, repositories, {
      type,
      now: NOW,
      actorUserId: null,
      recipients: asMembers([userId(a)]),
      target: { kind: 'PET_QR', ref: PET },
      petId: PET,
      sourceId: null,
      dedupeKey,
      params: { petName: 'Argos', occurredAt: NOW },
    });
    if (options.fail === true) throw new Error('rollback');
  });
  if (options.fail === true) await run.catch(() => undefined);
  else await run;
}

describe('T3753 deduplicacion, fallo y rollback [REQ-INV23-019, INV-023-013]', () => {
  it('la misma clave se envia UNA sola vez aunque se emita dos veces o el barrido repita; otra clave si sale', async () => {
    const { a, sender } = await boot();
    await emit(a, 'QR_CONTACT_LEFT', 'k-1');
    await emit(a, 'QR_CONTACT_LEFT', 'k-1');
    await flush();
    expect(sender.sent).toHaveLength(1);
    await emit(a, 'QR_CONTACT_LEFT', 'k-2');
    await flush();
    expect(sender.sent).toHaveLength(2);
    expect(dispatchRows(a)).toBe(2);
  });

  it('un fallo del proveedor no reintenta: la fila queda reservada y la repeticion no vuelve a enviar', async () => {
    const { a, sender } = await boot();
    sender.failNext = true;
    await emit(a, 'QR_CONTACT_LEFT', 'k-fail');
    await flush();
    expect(sender.sent).toHaveLength(0);
    expect(dispatchRows(a)).toBe(1);
    await emit(a, 'QR_CONTACT_LEFT', 'k-fail');
    await flush();
    expect(sender.sent).toHaveLength(0);
  });

  it('si la UoW revierte no sale ningun correo y no se reserva nada', async () => {
    const { a, sender } = await boot();
    await emit(a, 'QR_CONTACT_LEFT', 'k-rollback', { fail: true });
    await flush();
    expect([sender.sent.length, dispatchRows(a)]).toEqual([0, 0]);
  });

  it('QR_SCANNED sale solo con su tema encendido; un tipo del mapa sin plantilla en R3 (VACCINE_DUE_SOON) y uno solo-in-app (OWNER_REQUEST_PENDING) no envian ni reservan', async () => {
    const { a, sender, andres } = await boot();
    await emit(a, 'QR_SCANNED', 's-0');
    await flush();
    expect(sender.sent).toHaveLength(0); // tema QR_SCANNED apagado por defecto
    await a.call('PUT', '/api/notifications/email-preferences', { cookie: andres, body: { topics: { QR_SCANNED: true, HEALTH_REMINDERS: true } }, ...NC });
    await emit(a, 'QR_SCANNED', 's-1');
    await emit(a, 'VACCINE_DUE_SOON', 'v-1');
    await emit(a, 'OWNER_REQUEST_PENDING', 'o-1');
    await flush();
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]!.text).toContain('Alguien escaneó el QR de tu mascota Argos el 26 de noviembre de 2026, 10:00 (hora de Colombia)');
    expect(dispatchRows(a)).toBe(1);
  });
});

describe('T3753 purga de la reserva a 45 dias [INV-023-013]', () => {
  it('borra las filas con sent_at de mas de 45 dias y conserva las demas', async () => {
    const { a } = await boot();
    const user = userId(a);
    const insert = a.db.prepare('INSERT INTO notification_email_dispatch (user_id, dedupe_key, sent_at) VALUES (?, ?, ?)');
    insert.run(user, 'viejo', '2026-10-01T00:00:00.000Z'); // 56 dias antes de NOW
    insert.run(user, 'limite', '2026-10-12T15:00:00.000Z'); // 45 dias exactos
    insert.run(user, 'reciente', '2026-11-20T00:00:00.000Z');
    expect(await purgeNotificationEmailDispatch(a.deps)).toBe(2);
    expect(a.db.prepare('SELECT dedupe_key FROM notification_email_dispatch').pluck().all()).toEqual(['reciente']);
  });
});
