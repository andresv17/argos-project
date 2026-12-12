import { afterEach, describe, expect, it } from 'vitest';
import { asDirected, asMembers, emitNotifications } from '../../../src/application/use-cases/notification-emitter.ts';
import { runNotificationSweep } from '../../../src/application/use-cases/notification-sweep.ts';
import { careLinkNotificationRef } from '../../../src/application/use-cases/care-notifications.ts';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { ARGOS, canonicalState } from '../../fixtures/application-harness.ts';
import { createApi, type Api } from './api-harness.ts';

/**
 * T3767/T3769 por HTTP sobre SQLite (023, Bloque F, R5, [GH:#76]; email-transactional 0.1.3 APPROVED): los once tipos de 016 de §6 se entregan por el despachador de R3 con su plantilla generica, solo con el tema
 * encendido, cuenta ACTIVE y correo verificado; deduplicacion por (usuario, tipo, mascota u objeto, ventana); enlace de cuidador revocado no se avisa. REQ-INV23-025, REQ-INV23-026, REQ-INV23-027, INV-023-011, EDGE-023-026, EDGE-023-029.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const NC = { contract: false } as const;
const NOW = '2026-11-26T15:00:00.000Z';
const PET = ARGOS.id;
const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 300));
const dispatchKeys = (a: Api): string[] => a.db.prepare('SELECT dedupe_key FROM notification_email_dispatch ORDER BY dedupe_key').pluck().all() as string[];
const userId = (a: Api): string => a.db.prepare("SELECT id FROM users WHERE username = 'andres'").pluck().get() as string;

async function boot(options: { verified?: boolean; suppression?: (address: string, scope?: string) => boolean } = {}): Promise<{ a: Api; sender: MemoryEmailSender; andres: string }> {
  const sender = new MemoryEmailSender();
  const a = await createApi(canonicalState(), {
    email: { sender, publicBaseUrl: 'https://tipi.pet', ...(options.suppression === undefined ? {} : { suppression: { isSuppressed: async (address: string, scope?: 'MARKETING' | 'ALL') => options.suppression!(address, scope) } }) },
  });
  api = a;
  a.clock.setClock(NOW.slice(0, 10), NOW);
  a.db.prepare(`UPDATE users SET email = 'andres@ejemplo.com', email_verified_at = ${options.verified === false ? 'NULL' : "'2026-11-01T00:00:00.000Z'"} WHERE username = 'andres'`).run();
  return { a, sender, andres: await a.login('andres') };
}
const enable = (a: Api, cookie: string, topics: Record<string, boolean>) => a.call('PUT', '/api/notifications/email-preferences', { cookie, body: { topics }, ...NC });

interface Case {
  readonly type: string;
  readonly template: string;
  readonly directed?: boolean;
  readonly target: { kind: 'SOLICITUDES' | 'PET' | 'PET_RECORDS' | 'PET_CARE'; ref: string | null };
  readonly anchor?: 'co-propiedad' | 'tipi' | 'disputas';
  readonly params?: Record<string, string>;
  readonly topic: string;
  readonly body: RegExp;
}
const DUE = '2026-12-05T05:00:00.000Z';
const CASES: readonly Case[] = [
  { type: 'CO_OWNER_INVITE_RECEIVED', template: 'INVITE_EXISTING_USER', directed: true, target: { kind: 'SOLICITUDES', ref: 'co-propiedad' }, anchor: 'co-propiedad', topic: 'ACTION_REQUIRED', body: /invitación de co-propiedad/ },
  { type: 'HOUSEHOLD_INVITE_RECEIVED', template: 'INVITE_EXISTING_USER', directed: true, target: { kind: 'SOLICITUDES', ref: 'tipi' }, anchor: 'tipi', topic: 'ACTION_REQUIRED', body: /invitación a un Tipi/ },
  { type: 'CHIP_CLAIM_RECEIVED', template: 'CHIP_CLAIM_RECEIVED', target: { kind: 'SOLICITUDES', ref: 'disputas' }, params: { petName: 'Argos' }, topic: 'ACTION_REQUIRED', body: /solicitud pendiente sobre tu mascota Argos/ },
  { type: 'DISPUTE_OPENED', template: 'DISPUTE_OPENED', target: { kind: 'PET', ref: PET }, params: { petName: 'Argos' }, topic: 'ACTION_REQUIRED', body: /solicitud pendiente sobre tu mascota Argos/ },
  { type: 'DISPUTE_RESOLVED', template: 'DISPUTE_RESOLVED', target: { kind: 'PET', ref: PET }, params: { petName: 'Argos' }, topic: 'ACTION_REQUIRED', body: /novedad sobre una solicitud de tu mascota Argos/ },
  { type: 'VACCINE_DUE_SOON', template: 'VACCINE_DUE_SOON', target: { kind: 'PET_RECORDS', ref: PET }, params: { petName: 'Argos', occurredAt: DUE }, topic: 'HEALTH_REMINDERS', body: /5 de diciembre de 2026/ },
  { type: 'DEWORMING_DUE_SOON', template: 'DEWORMING_DUE_SOON', target: { kind: 'PET_RECORDS', ref: PET }, params: { petName: 'Argos', occurredAt: DUE }, topic: 'HEALTH_REMINDERS', body: /5 de diciembre de 2026/ },
  { type: 'CARE_ROUTINE_OVERDUE', template: 'CARE_ROUTINE_OVERDUE', target: { kind: 'PET_CARE', ref: PET }, params: { petName: 'Argos', occurredAt: NOW }, topic: 'CAREGIVER', body: /rutina de cuidado de Argos quedó pendiente/ },
];

/** Emision en una UoW de la composicion (la misma ruta de los casos de uso de 016). */
async function emit(
  a: Api,
  c: Case,
  dedupeKey: string,
  extra: { occurredAt?: string; careLinkId?: string; mutate?: (repositories: Parameters<Parameters<Api['deps']['uow']['runInTransaction']>[0]>[0]) => Promise<void>; fail?: boolean } = {},
): Promise<void> {
  const params = c.params === undefined ? undefined : { ...c.params, ...(extra.occurredAt === undefined || c.params['occurredAt'] === undefined ? {} : { occurredAt: extra.occurredAt }) };
  const run = a.deps.uow.runInTransaction(async (repositories) => {
    await emitNotifications(a.deps, repositories, {
      type: c.type as never,
      now: NOW,
      actorUserId: null,
      recipients: c.directed === true ? asDirected([userId(a)]) : asMembers([userId(a)]),
      ...(c.directed === true ? { directedAnchor: c.anchor! } : { target: c.target, petId: PET }),
      sourceId: c.type.startsWith('CARE_') || c.type.endsWith('_SOON') ? null : 'a1111111-1111-4111-8111-111111111111',
      dedupeKey,
      ...(params === undefined ? {} : { params }),
      ...(extra.careLinkId === undefined ? {} : { emailCareLinkId: extra.careLinkId }),
    });
    if (extra.mutate !== undefined) await extra.mutate(repositories);
    if (extra.fail === true) throw new Error('rollback');
  });
  if (extra.fail === true) await run.catch(() => undefined);
  else await run;
}

describe('T3767 los tipos de §6 por el despachador [REQ-INV23-025, REQ-INV23-026, REQ-INV23-027, INV-023-011]', () => {
  it('con el tema apagado (defecto) ninguno sale ni reserva; con el tema encendido sale UN correo generico por tipo, sin datos sensibles', async () => {
    const { a, sender, andres } = await boot();
    for (const c of CASES) await emit(a, c, `${c.type}:off`, { occurredAt: DUE });
    await flush();
    expect([sender.sent.length, dispatchKeys(a).length]).toEqual([0, 0]);
    await enable(a, andres, { ACTION_REQUIRED: true, HEALTH_REMINDERS: true, CAREGIVER: true });
    for (const c of CASES) await emit(a, c, `${c.type}:on`, { occurredAt: c.params?.['occurredAt'] ?? DUE });
    await flush();
    expect(sender.sent.map((m) => m.subject)).toHaveLength(CASES.length);
    for (const c of CASES) {
      const mail = sender.sent[CASES.indexOf(c)]!;
      expect(mail.to, c.type).toBe('andres@ejemplo.com');
      expect(mail.text, c.type).toMatch(c.body);
      expect(mail.text, c.type).toContain('Hola, andres.');
      expect(mail.category, c.type).toBe('NOTIFICATION');
      const everything = `${mail.subject}${mail.text}${mail.html}`;
      expect(everything, c.type).not.toMatch(/argos(?!\b)|microchip|chip|dosis|vacuna|contraparte|invit(ó|o) .* (a|por)|\?pet=.*token/i);
      expect(everything, c.type).not.toContain('a1111111-1111-4111-8111-111111111111'); // ni el id de origen
    }
    const links = sender.sent.map((m) => /https:\/\/tipi\.pet[^\s"<]*/.exec(m.text)![0]);
    expect(links.slice(0, 5)).toEqual(Array(5).fill('https://tipi.pet/solicitudes'));
    expect(links.slice(5)).toEqual(Array(3).fill(`https://tipi.pet/?pet=${PET}`));
    expect(dispatchKeys(a).length).toBeGreaterThanOrEqual(CASES.length);
  });

  it('el enlace de baja del tema llega al pie y a las cabeceras RFC 8058 (R4) de cada tipo nuevo', async () => {
    const sender = new MemoryEmailSender();
    const a = await createApi(canonicalState(), {
      email: {
        sender,
        publicBaseUrl: 'https://tipi.pet',
        unsubscribe: { linkFor: (id: string, topic: string) => ({ pageUrl: `https://tipi.pet/baja-correo#token=${topic}.${id}`, oneClickUrl: `https://tipi.pet/api/email/unsubscribe?token=${topic}.${id}` }) },
        requireUnsubscribe: true,
      },
    });
    api = a;
    a.clock.setClock(NOW.slice(0, 10), NOW);
    a.db.prepare("UPDATE users SET email = 'andres@ejemplo.com', email_verified_at = '2026-11-01T00:00:00.000Z' WHERE username = 'andres'").run();
    const andres = await a.login('andres');
    await enable(a, andres, { CAREGIVER: true });
    await emit(a, CASES[7]!, 'overdue-1');
    await flush();
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]!.text).toContain(`Apagar este tipo de correos: https://tipi.pet/baja-correo#token=CAREGIVER.${userId(a)}`);
    expect(sender.sent[0]!.headers?.['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
  });
});

describe('T3767 condiciones de envio de los tipos de R5 [EDGE-023-026, EDGE-023-029]', () => {
  it('EDGE-023-029: M-02: dos rutinas de la misma mascota vencidas el MISMO dia civil de Bogota a horas distintas envian un solo correo; otro dia envia otro', async () => {
    const { a, sender, andres } = await boot();
    await enable(a, andres, { CAREGIVER: true });
    const overdue = CASES.find((c) => c.type === 'CARE_ROUTINE_OVERDUE')!;
    await emit(a, overdue, 'CARE_ROUTINE_OVERDUE:r1:a', { occurredAt: '2026-11-25T13:00:00.000Z' }); // 08:00 en Bogota
    await emit(a, overdue, 'CARE_ROUTINE_OVERDUE:r2:b', { occurredAt: '2026-11-26T02:30:00.000Z' }); // 21:30 del 25 en Bogota: mismo dia civil
    await flush();
    expect(sender.sent).toHaveLength(1);
    await emit(a, overdue, 'CARE_ROUTINE_OVERDUE:r3:c', { occurredAt: '2026-11-26T13:00:00.000Z' }); // 26 en Bogota
    await flush();
    expect(sender.sent).toHaveLength(2);
    expect(dispatchKeys(a).filter((k) => k.startsWith('W:CARE_ROUTINE_OVERDUE:'))).toEqual([`W:CARE_ROUTINE_OVERDUE:${PET}:2026-11-25`, `W:CARE_ROUTINE_OVERDUE:${PET}:2026-11-26`]);
  });

  it('cuenta que no esta ACTIVE (en baja) o sin correo verificado: no sale nada ni se reserva', async () => {
    const { a, sender, andres } = await boot();
    await enable(a, andres, { HEALTH_REMINDERS: true });
    a.db.prepare("UPDATE users SET account_status = 'PENDING', decided_at = NULL WHERE username = 'andres'").run();
    await emit(a, CASES[5]!, 'v-baja');
    await flush();
    a.db.prepare("UPDATE users SET account_status = 'ACTIVE', email_verified_at = NULL WHERE username = 'andres'").run();
    await emit(a, CASES[5]!, 'v-sin-verificar');
    await flush();
    expect([sender.sent.length, dispatchKeys(a).length]).toEqual([0, 0]);
  });

  it('tema apagado EN VUELO (la preferencia cambia en la misma transaccion, antes de la entrega): no sale ni reserva', async () => {
    const { a, sender, andres } = await boot();
    await enable(a, andres, { ACTION_REQUIRED: true });
    await emit(a, CASES[2]!, 'chip-1', { mutate: async (r) => r.notificationEmail.upsert(userId(a), { ACTION_REQUIRED: false }, NOW) });
    await flush();
    expect([sender.sent.length, dispatchKeys(a).length]).toEqual([0, 0]);
  });

  it('si la UoW revierte no sale ningun correo de un tipo de R5 y no se reserva nada', async () => {
    const { a, sender, andres } = await boot();
    await enable(a, andres, { ACTION_REQUIRED: true });
    await emit(a, CASES[3]!, 'disp-rollback', { fail: true });
    await flush();
    expect([sender.sent.length, dispatchKeys(a).length]).toEqual([0, 0]);
  });

  it('rebote duro o queja (supresion con alcance MARKETING) bloquea tambien los tipos de R5', async () => {
    const scopes: Array<string | undefined> = [];
    const { a, sender, andres } = await boot({ suppression: (address, scope) => (scopes.push(scope), address === 'andres@ejemplo.com') });
    await enable(a, andres, { ACTION_REQUIRED: true });
    await emit(a, CASES[4]!, 'res-1');
    await flush();
    expect([sender.sent.length, dispatchKeys(a).length]).toEqual([0, 0]);
    expect(scopes).toEqual(['MARKETING']);
  });

  it('recordatorio duplicado: la misma clave sale una vez; otra clave del mismo tipo, mascota y vencimiento NO duplica; otro vencimiento si sale', async () => {
    const { a, sender, andres } = await boot();
    await enable(a, andres, { HEALTH_REMINDERS: true });
    const vaccine = CASES[5]!;
    await emit(a, vaccine, `VACCINE_DUE_SOON:r1:${DUE}:15`, { occurredAt: DUE });
    await emit(a, vaccine, `VACCINE_DUE_SOON:r1:${DUE}:15`, { occurredAt: DUE }); // el barrido diario repite
    await flush();
    expect(sender.sent).toHaveLength(1);
    await emit(a, vaccine, `VACCINE_DUE_SOON:r2:${DUE}:15`, { occurredAt: DUE }); // otro registro, mismo dia y mascota
    await flush();
    expect(sender.sent).toHaveLength(1);
    await emit(a, vaccine, 'VACCINE_DUE_SOON:r3:2026-12-09:15', { occurredAt: '2026-12-09T05:00:00.000Z' }); // otro vencimiento
    await flush();
    expect(sender.sent).toHaveLength(2);
    expect(sender.sent[1]!.text).toContain('9 de diciembre de 2026');
    await emit(a, CASES[6]!, `DEWORMING_DUE_SOON:r1:${DUE}:15`, { occurredAt: DUE }); // otro tipo el mismo dia: si sale
    await flush();
    expect(sender.sent).toHaveLength(3);
  });
});

describe('T3767 CARE_LINK_EXPIRING y el enlace revocado [EDGE-023-029]', () => {
  const insertLink = (a: Api, id: string, expiresAt: string, revokedAt: string | null = null): void => {
    a.db
      .prepare(`INSERT INTO care_links (id, pet_id, token_hash, label, created_by_user_id, created_at, expires_at, revoked_at, revoke_reason, version) VALUES (?, ?, ?, 'Paseador', ?, '2026-11-25T15:00:00.000Z', ?, ?, ${revokedAt === null ? 'NULL' : "'OWNER'"}, 1)`)
      .run(id, PET, id.replace(/-/g, '').padEnd(64, '0'), userId(a), expiresAt, revokedAt);
  };
  const expiring = { type: 'CARE_LINK_EXPIRING', template: 'CARE_LINK_EXPIRING', target: { kind: 'PET_CARE', ref: PET }, params: { petName: 'Argos', occurredAt: '2026-11-27T10:00:00.000Z' }, topic: 'CAREGIVER', body: /vence el 27 de noviembre de 2026, 05:00/ } satisfies Case;

  it('enlace vigente: sale con la fecha de vencimiento y sin id, etiqueta ni token; enlace revocado, vencido o inexistente entre la emision y la entrega: NO sale', async () => {
    const { a, sender, andres } = await boot();
    await enable(a, andres, { CAREGIVER: true });
    const live = 'b1111111-1111-4111-8111-111111111111';
    const revoked = 'b2222222-2222-4222-8222-222222222222';
    const expired = 'b3333333-3333-4333-8333-333333333333';
    insertLink(a, live, '2026-11-27T10:00:00.000Z');
    insertLink(a, revoked, '2026-11-27T10:00:00.000Z', '2026-11-26T14:00:00.000Z');
    insertLink(a, expired, '2026-11-26T14:59:00.000Z');
    await emit(a, expiring, 'CARE_LINK_EXPIRING:revoked', { careLinkId: revoked });
    await emit(a, expiring, 'CARE_LINK_EXPIRING:expired', { careLinkId: expired });
    await emit(a, expiring, 'CARE_LINK_EXPIRING:ghost', { careLinkId: 'b4444444-4444-4444-8444-444444444444' });
    await emit(a, expiring, 'CARE_LINK_EXPIRING:none'); // sin id del enlace no se puede comprobar: falla cerrado
    await flush();
    expect([sender.sent.length, dispatchKeys(a).length]).toEqual([0, 0]);
    await emit(a, expiring, 'CARE_LINK_EXPIRING:live', { careLinkId: live });
    await flush();
    expect(sender.sent).toHaveLength(1);
    const everything = `${sender.sent[0]!.subject}${sender.sent[0]!.text}${sender.sent[0]!.html}`;
    expect(sender.sent[0]!.text).toMatch(expiring.body);
    expect(everything).not.toMatch(/Paseador|b1111111|token/);
  });

  it('el barrido real avisa del enlace por vencer UNA vez aunque corra dos veces y no avisa del revocado', async () => {
    const { a, sender, andres } = await boot();
    await enable(a, andres, { CAREGIVER: true });
    insertLink(a, 'c1111111-1111-4111-8111-111111111111', '2026-11-27T10:00:00.000Z');
    insertLink(a, 'c2222222-2222-4222-8222-222222222222', '2026-11-27T11:00:00.000Z', '2026-11-26T14:00:00.000Z');
    await runNotificationSweep(a.deps);
    await flush();
    await runNotificationSweep(a.deps);
    await flush();
    const mails = sender.sent.filter((m) => m.subject.includes('enlace de cuidador'));
    expect(mails).toHaveLength(1);
    expect(dispatchKeys(a).filter((k) => k.startsWith('CARE_LINK_EXPIRING:'))).toEqual([`CARE_LINK_EXPIRING:${careLinkNotificationRef('c1111111-1111-4111-8111-111111111111')}`]);
  });
});
