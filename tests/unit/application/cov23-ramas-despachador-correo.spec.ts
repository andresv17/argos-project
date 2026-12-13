import { describe, expect, it } from 'vitest';
import { collectEmailCandidate, deliverNotificationEmails, withNotificationEmail, type EmailCandidate } from '../../../src/application/use-cases/notification-email-dispatch.ts';
import { EmailSendError, type EmailMessage } from '../../../src/application/ports/email-sender.port.ts';
import type { RepositorySet } from '../../../src/application/ports/repositories.port.ts';
import type { ApplicationDeps } from '../../../src/application/use-cases/use-case-support.ts';
import { ANDRES, ARGOS, MARIA, canonicalState, createHarness } from '../../fixtures/application-harness.ts';

/**
 * COV23 (Feature 023, cierre de cobertura de ramas, `/keymaker`): ramas del despachador de correo de notificaciones (`notification-email-dispatch.ts`) que las API de R3/R4/R5 no ejercen:
 * cada compuerta de entrega (tema, cuenta, correo verificado, modo de envio, enlace de cuidado, supresion, enlace de baja), la deduplicacion (clave de 016 y ventana por dia civil), el fallo del
 * proveedor, el modo sin `emitAfterResponse` y el decorador de la unidad de trabajo (confirma = entrega, revierte = nada). Memoria; oraculos = correos realmente enviados y reservas persistidas.
 *
 * @implements REQ-INV23-019, REQ-INV23-020, INV-023-011, INV-023-013, EDGE-023-026, EDGE-023-029, SC-023-014
 */
const NOW = '2026-11-26T15:00:00.000Z';
const BASE = 'https://app.argos.test';
const ADDRESS = 'ana.torres@example.test';
const LINKS = { pageUrl: `${BASE}/baja-correo#token=t`, oneClickUrl: `${BASE}/api/email/unsubscribe?token=t` };

interface Rig {
  readonly deps: ApplicationDeps;
  readonly sent: EmailMessage[];
  readonly warnings: Array<{ event: string; fields: unknown }>;
  readonly h: ReturnType<typeof createHarness>;
  /** Corre las tareas que el despachador entrego a `emitAfterResponse`. */
  flush(): Promise<void>;
}

function rig(options: { accountStatus?: string; verified?: boolean; withAddress?: boolean; email?: Record<string, unknown> | null; sendError?: unknown; scheduler?: boolean } = {}): Rig {
  const state = canonicalState();
  state.users = state.users.map((u) => (u.id === ANDRES && options.withAddress !== false ? { ...u, email: ADDRESS, ...(options.accountStatus === undefined ? {} : { accountStatus: options.accountStatus }), ...(options.verified === false ? {} : { emailVerifiedAt: '2026-01-01T00:00:00.000Z' }) } : u)) as typeof state.users;
  const h = createHarness(state);
  h.clock.setClock('2026-11-26', NOW);
  const sent: EmailMessage[] = [];
  const warnings: Array<{ event: string; fields: unknown }> = [];
  const tasks: Array<() => Promise<void>> = [];
  const sender = { send: async (m: EmailMessage) => { if (options.sendError !== undefined) throw options.sendError; sent.push(m); } };
  const email = options.email === null ? undefined : { sender, publicBaseUrl: BASE, unsubscribe: { linkFor: () => LINKS }, ...options.email };
  const deps = {
    ...h.deps,
    ...(email === undefined ? {} : { email }),
    structuredLog: { info: () => undefined, warn: (event: string, fields: unknown) => warnings.push({ event, fields }), error: () => undefined },
    ...(options.scheduler === false ? {} : { emitAfterResponse: (task: () => Promise<void>) => { tasks.push(task); } }),
  } as unknown as ApplicationDeps;
  return { deps, sent, warnings, h, flush: async () => { for (const t of tasks.splice(0)) await t(); } };
}

const candidate = (over: Partial<EmailCandidate> = {}): EmailCandidate => ({ userId: ANDRES, type: 'QR_CONTACT_LEFT', dedupeKey: 'k1', petId: ARGOS.id, petName: 'Argos', occurredAt: NOW, ...over });
async function deliver(r: Rig, ...candidates: EmailCandidate[]): Promise<void> {
  deliverNotificationEmails(r.deps, candidates);
  await r.flush();
}
const enableTopic = (r: Rig, topic: string, on = true) => r.h.uow.runInTransaction((repos) => repos.notificationEmail.upsert(ANDRES, { [topic]: on }, NOW));
const setParam = (r: Rig, key: string, value: string) => r.h.uow.runInTransaction((repos) => repos.adminParameters.compareAndSet(key, 'prueba', { value, updatedAt: NOW }, null));

describe('COV23 despachador de correo: compuertas de entrega', () => {
  it('[REQ-INV23-019] con todo en regla (tema por defecto encendido, cuenta ACTIVE, correo verificado, modo ALL) sale UN correo NOTIFICATION con cabeceras de baja y sin el correo en otro lado', async () => {
    const r = rig();
    await deliver(r, candidate());
    expect(r.sent).toHaveLength(1);
    expect(r.sent[0]).toMatchObject({ to: ADDRESS, category: 'NOTIFICATION', headers: expect.objectContaining({ 'List-Unsubscribe': expect.stringContaining(LINKS.oneClickUrl) }) });
    expect(r.sent[0]!.text).toContain('Argos');
    expect(r.warnings).toEqual([]);
  });

  it('[INV-023-013] un tipo sin tema de correo no se anota ni se envia; sin servicio de correo o sin candidatos no se agenda nada', async () => {
    const r = rig();
    const repos = {} as unknown as RepositorySet;
    collectEmailCandidate(repos, candidate({ type: 'PET_NOT_A_TOPIC' }));
    await deliver(r, candidate({ type: 'PET_NOT_A_TOPIC' }));
    expect(r.sent).toEqual([]);
    let scheduled = 0;
    deliverNotificationEmails({ ...r.deps, emitAfterResponse: () => { scheduled += 1; } }, []);
    deliverNotificationEmails({ ...r.deps, email: undefined, emitAfterResponse: () => { scheduled += 1; } } as unknown as ApplicationDeps, [candidate()]);
    expect(scheduled).toBe(0);
    const bare = rig({ email: null });
    await deliver(bare, candidate());
    expect(bare.sent).toEqual([]);
  });

  it('[EDGE-023-026] tema apagado (recargado al entregar), cuenta inexistente o suspendida, sin correo o sin verificar: no sale nada ni se reserva', async () => {
    const off = rig();
    await enableTopic(off, 'QR_CONTACT_LEFT', false);
    await deliver(off, candidate());
    expect(off.sent).toEqual([]);
    const ghost = rig();
    await deliver(ghost, candidate({ userId: '00000000-0000-4000-8000-0000000000ff' }));
    expect(ghost.sent).toEqual([]);
    const suspended = rig({ accountStatus: 'SUSPENDED' });
    await deliver(suspended, candidate());
    expect(suspended.sent).toEqual([]);
    const noMail = rig({ withAddress: false });
    await deliver(noMail, candidate());
    expect(noMail.sent).toEqual([]);
    const unverified = rig({ verified: false });
    await deliver(unverified, candidate());
    expect(unverified.sent).toEqual([]);
    for (const r of [off, ghost, suspended, noMail, unverified]) expect(await r.h.uow.runInTransaction((repos) => repos.notificationEmail.reserveDispatch(ANDRES, 'k1', NOW))).toBe(true); // nada quedo reservado
  });

  it('[REQ-INV23-020] en CRITICAL_ONLY y en PAUSED una NOTIFICATION no sale; en ALL si', async () => {
    for (const [key, value] of [['email.sending_mode', 'CRITICAL_ONLY'], ['email.sending_paused', 'true']] as const) {
      const r = rig();
      await setParam(r, key, value);
      await deliver(r, candidate());
      expect(r.sent).toEqual([]);
    }
    const all = rig();
    await setParam(all, 'email.sending_mode', 'ALL');
    await deliver(all, candidate());
    expect(all.sent).toHaveLength(1);
  });

  it('[EDGE-023-029] CARE_LINK_EXPIRING solo sale si el enlace sigue vivo al entregar: sin id, sin mascota, inexistente, revocado o vencido no se avisa', async () => {
    const link = (over: Record<string, unknown> = {}) => ({ id: '77777777-7777-4777-8777-000000000001', petId: ARGOS.id, tokenHash: 'a'.repeat(64), label: 'Paseador', createdByUserId: ANDRES, createdAt: '2026-11-25T00:00:00.000Z', expiresAt: '2026-11-27T00:00:00.000Z', revokedAt: null, revokedByUserId: null, revokeReason: null, version: 1, ...over });
    const attempt = async (care: Partial<EmailCandidate>, row: Record<string, unknown> | null): Promise<number> => {
      const r = rig();
      await enableTopic(r, 'CAREGIVER');
      if (row !== null) await r.h.uow.runInTransaction((repos) => repos.careLinks.insert(link(row) as never));
      await deliver(r, candidate({ type: 'CARE_LINK_EXPIRING', careLinkId: link().id, ...care }));
      return r.sent.length;
    };
    expect(await attempt({ careLinkId: null }, {})).toBe(0);
    expect(await attempt({ careLinkId: undefined } as unknown as Partial<EmailCandidate>, {})).toBe(0);
    expect(await attempt({ petId: null }, {})).toBe(0);
    expect(await attempt({}, null)).toBe(0); // enlace inexistente
    expect(await attempt({}, { revokedAt: '2026-11-26T12:00:00.000Z' })).toBe(0);
    expect(await attempt({}, { expiresAt: '2026-11-26T14:00:00.000Z' })).toBe(0); // ya vencido
    expect(await attempt({}, {})).toBe(1); // vigente: sale
  });

  it('[INV-023-013] una direccion suprimida (rebote duro o queja) no recibe correo y no consume la reserva', async () => {
    const asked: Array<[string, string | undefined]> = [];
    const r = rig({ email: { suppression: { isSuppressed: async (address: string, scope?: 'MARKETING' | 'ALL') => (asked.push([address, scope]), true) } } });
    await deliver(r, candidate());
    expect(r.sent).toEqual([]);
    expect(asked).toEqual([[ADDRESS, 'MARKETING']]);
    expect(await r.h.uow.runInTransaction((repos) => repos.notificationEmail.reserveDispatch(ANDRES, 'k1', NOW))).toBe(true);
    const clean = rig({ email: { suppression: { isSuppressed: async () => false } } });
    await deliver(clean, candidate());
    expect(clean.sent).toHaveLength(1);
  });

  it('[REQ-INV23-019] sin enlace de baja el correo sale con el pie de Mi cuenta, salvo con requireUnsubscribe: sin puerto, con puerto que no da enlace o con URL no https no sale ni reserva', async () => {
    const plain = rig({ email: { unsubscribe: undefined } });
    await deliver(plain, candidate());
    expect(plain.sent).toHaveLength(1);
    expect(plain.sent[0]!.headers).toBeUndefined();
    const strictNone = rig({ email: { unsubscribe: undefined, requireUnsubscribe: true } });
    await deliver(strictNone, candidate());
    const strictNull = rig({ email: { unsubscribe: { linkFor: () => null }, requireUnsubscribe: true } });
    await deliver(strictNull, candidate());
    const strictHttp = rig({ email: { unsubscribe: { linkFor: () => ({ pageUrl: 'http://x/baja', oneClickUrl: 'http://x/api/email/unsubscribe?token=t' }) }, requireUnsubscribe: true } });
    await deliver(strictHttp, candidate());
    for (const r of [strictNone, strictNull, strictHttp]) {
      expect(r.sent).toEqual([]);
      expect(await r.h.uow.runInTransaction((repos) => repos.notificationEmail.reserveDispatch(ANDRES, 'k1', NOW))).toBe(true);
    }
    const strictOk = rig({ email: { requireUnsubscribe: true } });
    await deliver(strictOk, candidate());
    expect(strictOk.sent).toHaveLength(1);
  });
});

describe('COV23 despachador de correo: campos, deduplicacion y fallos', () => {
  it('[REQ-INV23-025] los campos de la plantilla salen solo de lo que el candidato trae: sin nombre de mascota o sin fecha la plantilla falla cerrado ANTES de reservar y se registra sin correo', async () => {
    await (async () => {
      const r = rig();
      await enableTopic(r, 'HEALTH_REMINDERS');
      await deliver(r, candidate({ type: 'VACCINE_DUE_SOON', petName: null }));
      await deliver(r, candidate({ type: 'VACCINE_DUE_SOON', dedupeKey: 'k2', occurredAt: null }));
      await deliver(r, candidate({ type: 'VACCINE_DUE_SOON', dedupeKey: 'k3', petId: null }));
      expect(r.sent).toEqual([]);
      expect(r.warnings.map((w) => w.event)).toEqual(['notification_email_failed', 'notification_email_failed', 'notification_email_failed']);
      expect(r.warnings.every((w) => (w.fields as { reason: string }).reason === 'UNKNOWN')).toBe(true);
      expect(JSON.stringify(r.warnings)).not.toContain(ADDRESS);
      expect(await r.h.uow.runInTransaction((repos) => repos.notificationEmail.reserveDispatch(ANDRES, 'k2', NOW))).toBe(true);
    })();
    const invite = rig();
    await enableTopic(invite, 'ACTION_REQUIRED');
    await deliver(invite, candidate({ type: 'CO_OWNER_INVITE_RECEIVED', petId: null, petName: null, occurredAt: null }));
    expect(invite.sent).toHaveLength(1);
    expect(invite.sent[0]!.text).toContain(`${BASE}/`);
  });

  it('[EDGE-023-029] la misma clave de 016 no repite el correo y, en los recordatorios, dos objetos del mismo dia civil de Bogota para la misma mascota tampoco', async () => {
    const r = rig();
    await enableTopic(r, 'HEALTH_REMINDERS');
    await deliver(r, candidate({ type: 'VACCINE_DUE_SOON', dedupeKey: 'a', occurredAt: '2026-12-01T05:30:00.000Z' }));
    await deliver(r, candidate({ type: 'VACCINE_DUE_SOON', dedupeKey: 'a', occurredAt: '2026-12-01T05:30:00.000Z' })); // misma clave
    await deliver(r, candidate({ type: 'VACCINE_DUE_SOON', dedupeKey: 'b', occurredAt: '2026-12-02T04:00:00.000Z' })); // mismo dia civil (01 dic 23:00 en Bogota)
    expect(r.sent).toHaveLength(1);
    await deliver(r, candidate({ type: 'VACCINE_DUE_SOON', dedupeKey: 'c', occurredAt: '2026-12-03T15:00:00.000Z' })); // otro dia
    await deliver(r, candidate({ type: 'VACCINE_DUE_SOON', dedupeKey: 'd', petId: MARIA, occurredAt: '2026-12-01T05:30:00.000Z' })); // otra mascota
    expect(r.sent).toHaveLength(3);
  });

  it('[SC-023-014] un fallo del proveedor se registra con su motivo (sin correo) y no frena a los demas candidatos; un error ajeno se registra como UNKNOWN', async () => {
    const rejected = rig({ sendError: new EmailSendError('PROVIDER_REJECTED', 422) });
    await deliver(rejected, candidate(), candidate({ dedupeKey: 'k2' }));
    expect(rejected.warnings).toEqual([
      { event: 'notification_email_failed', fields: { type: 'QR_CONTACT_LEFT', reason: 'PROVIDER_REJECTED' } },
      { event: 'notification_email_failed', fields: { type: 'QR_CONTACT_LEFT', reason: 'PROVIDER_REJECTED' } },
    ]);
    const other = rig({ sendError: new Error('socket hang up') });
    await deliver(other, candidate());
    expect(other.warnings).toEqual([{ event: 'notification_email_failed', fields: { type: 'QR_CONTACT_LEFT', reason: 'UNKNOWN' } }]);
    expect(JSON.stringify(other.warnings)).not.toContain(ADDRESS);
  });

  it('[REQ-INV23-019] sin emitAfterResponse la entrega corre en una microtarea; sin registro estructurado un fallo no lanza', async () => {
    const r = rig({ scheduler: false });
    deliverNotificationEmails(r.deps, [candidate()]);
    expect(r.sent).toEqual([]); // diferido: no bloquea la respuesta
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(r.sent).toHaveLength(1);
    const noLog = rig({ scheduler: false, sendError: new EmailSendError('NETWORK') });
    const { structuredLog, ...bare } = noLog.deps;
    expect(typeof structuredLog?.warn).toBe('function'); // el arnes lo traia: se quita para ejercer la rama sin registro
    deliverNotificationEmails(bare as ApplicationDeps, [candidate()]);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(noLog.sent).toEqual([]);
  });
});

describe('COV23 despachador de correo: decorador de la unidad de trabajo', () => {
  it('[INV-023-011] una transaccion confirmada entrega los candidatos anotados; una que lanza no entrega nada; un reintento descarta los del intento fallido', async () => {
    const r = rig();
    const uow = withNotificationEmail(r.h.uow, () => r.deps);
    await uow.runInTransaction(async (repos) => { collectEmailCandidate(repos, candidate()); return 1; });
    await r.flush();
    expect(r.sent).toHaveLength(1);
    await expect(uow.runInTransaction(async (repos) => { collectEmailCandidate(repos, candidate({ dedupeKey: 'boom' })); throw new Error('rollback'); })).rejects.toThrow('rollback');
    await r.flush();
    expect(r.sent).toHaveLength(1);
    await uow.runInTransaction(async () => 'sin candidatos');
    await r.flush();
    expect(r.sent).toHaveLength(1);
    let attempts = 0;
    await uow.runInTransaction(async (repos) => { attempts += 1; if (attempts === 1) collectEmailCandidate(repos, candidate({ dedupeKey: 'intento-1' })); return attempts; });
    await r.flush();
    expect(r.sent).toHaveLength(2);
  });

  it('[INV-023-011] el decorador conserva las operaciones opcionales de la unidad interior (lectura, checkpoint, purga) y no inventa las ausentes', () => {
    const calls: string[] = [];
    const inner = {
      runInTransaction: async (work: (r: RepositorySet) => Promise<unknown>) => work({} as RepositorySet),
      runReadOnly: async (work: (r: RepositorySet) => Promise<unknown>) => (calls.push('read'), work({} as RepositorySet)),
      checkpointAfterCommit: async () => { calls.push('checkpoint'); },
      purgeExpired: async () => { calls.push('purge'); return 0; },
    } as unknown as Parameters<typeof withNotificationEmail>[0];
    const full = withNotificationEmail(inner, () => ({}) as ApplicationDeps);
    expect(Object.keys(full).sort()).toEqual(['checkpointAfterCommit', 'purgeExpired', 'runInTransaction', 'runReadOnly']);
    void full.runReadOnly!(async () => 1);
    void full.checkpointAfterCommit!();
    void full.purgeExpired!(null as never);
    expect(calls).toEqual(['read', 'checkpoint', 'purge']);
    const minimal = withNotificationEmail({ runInTransaction: async (work: (r: RepositorySet) => Promise<unknown>) => work({} as RepositorySet) } as unknown as Parameters<typeof withNotificationEmail>[0], () => ({}) as ApplicationDeps);
    expect(Object.keys(minimal)).toEqual(['runInTransaction']);
  });
});
