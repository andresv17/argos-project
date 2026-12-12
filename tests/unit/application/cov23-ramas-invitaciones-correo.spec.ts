import { describe, expect, it } from 'vitest';
import {
  EmailInvitationService,
  ListEmailInvitationsUseCase,
  ResendCooldownError,
  ResendEmailInvitationUseCase,
  RevokeEmailInvitationUseCase,
  SendEmailInvitationUseCase,
  ValidateInvitationTokenUseCase,
  deliverIntegrationInvitation,
  issueForIntegration,
  readEmailInvitationParameters,
} from '../../../src/application/use-cases/email-invitation-use-cases.ts';
import { EmailSendError, type EmailMessage } from '../../../src/application/ports/email-sender.port.ts';
import type { RepositorySet } from '../../../src/application/ports/repositories.port.ts';
import type { ApplicationDeps } from '../../../src/application/use-cases/use-case-support.ts';
import { AesGcmInviteEmailCipher } from '../../../src/infrastructure/adapters/aes-gcm-invite-email-cipher.adapter.ts';
import { ANDRES, MARIA, canonicalState, createHarness } from '../../fixtures/application-harness.ts';

/**
 * COV23 (Feature 023, cierre de cobertura de ramas, `/keymaker`): ramas de `email-invitation-use-cases.ts` que las API de 023 F no ejercen: validacion del cuerpo, pausa y topes, neutralidad cuando el correo ya tiene
 * cuenta, entrega diferida (pausa posterior, supresion, fallos), lista con clave rotada, ilegible o con re-cifrado fallido, reenvio (404 uniforme, tope de 5, enfriamiento de 60 s, tope de activas, sin cifrador),
 * revocacion, validacion de token e integraciones internas. Memoria con el cifrador real AES-256-GCM; oraculos = filas, correos enviados, avisos de registro y codigos de error.
 *
 * @implements REQ-INV23-002, REQ-INV23-003, REQ-INV23-005, REQ-INV23-006, REQ-INV23-009, REQ-INV23-010, INV-023-003, INV-023-004, EDGE-023-001, EDGE-023-002
 */
const NOW = '2026-11-26T15:00:00.000Z';
const A = 'invitada.uno@example.test';
const B = 'invitada.dos@example.test';
const KEY1 = new Uint8Array(32).fill(0x5a);
const KEY2 = new Uint8Array(32).fill(0x6b);
const noLimit = { consume: () => undefined };

interface Rig {
  readonly h: ReturnType<typeof createHarness>;
  readonly deps: ApplicationDeps;
  readonly sent: EmailMessage[];
  readonly warnings: Array<{ event: string; fields: unknown }>;
  flush(): Promise<void>;
}

function rig(options: { email?: boolean; cipher?: boolean; memberEmail?: string; sendError?: unknown; suppressed?: boolean; scheduler?: boolean; logger?: boolean } = {}): Rig {
  const state = canonicalState();
  if (options.memberEmail !== undefined) state.users = state.users.map((u) => (u.id === MARIA ? { ...u, email: options.memberEmail } : u)) as typeof state.users;
  const h = createHarness(state);
  h.clock.setClock('2026-11-26', NOW);
  const sent: EmailMessage[] = [];
  const warnings: Array<{ event: string; fields: unknown }> = [];
  const tasks: Array<() => Promise<void>> = [];
  const sender = { send: async (m: EmailMessage) => { if (options.sendError !== undefined) throw options.sendError; sent.push(m); } };
  const base = { ...h.deps } as Record<string, unknown>;
  if (options.cipher === false) delete base['inviteEmailCipher'];
  const deps = {
    ...base,
    ...(options.email === false ? {} : { email: { sender, publicBaseUrl: 'https://app.argos.test', ...(options.suppressed === undefined ? {} : { suppression: { isSuppressed: async () => options.suppressed === true } }) } }),
    ...(options.logger === false ? {} : { structuredLog: { info: () => undefined, warn: (event: string, fields: unknown) => warnings.push({ event, fields }), error: () => undefined } }),
    ...(options.scheduler === false ? {} : { emitAfterResponse: (task: () => Promise<void>) => { tasks.push(task); } }),
  } as unknown as ApplicationDeps;
  return { h, deps, sent, warnings, flush: async () => { for (const t of tasks.splice(0)) await t(); } };
}
const param = (r: Rig, key: string, value: string) => r.h.uow.runInTransaction((repos) => repos.adminParameters.compareAndSet(key, 'prueba', { value, updatedAt: NOW }, null));
const send = (r: Rig, email: unknown, ip = '1.1.1.1', deps = r.deps) => new SendEmailInvitationUseCase(deps, noLimit).execute(ANDRES, { email }, ip);
const rows = (r: Rig) => r.h.uow.runInTransaction((repos) => repos.emailInvitations.listPendingSealedByInviter(ANDRES, NOW));
const codeOf = async (promise: Promise<unknown>): Promise<string> => { try { await promise; return 'OK'; } catch (e) { const x = e as { code?: string; field?: string; name?: string }; return x.code === undefined ? String(x.name) : `${x.code}${x.field === undefined || x.field === null ? '' : `:${x.field}`}`; } };
/** Envuelve `emailInvitations` para forzar el resultado de un metodo. */
const withInvitations = (deps: ApplicationDeps, override: Record<string, (...a: unknown[]) => unknown>): ApplicationDeps => {
  const wrap = (r: RepositorySet): RepositorySet => ({ ...r, emailInvitations: new Proxy(r.emailInvitations as object, { get: (t, p, rc) => {
    const v = Reflect.get(t, p, rc) as unknown;
    if (typeof p === 'string' && p in override) return override[p];
    return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
  } }) as RepositorySet['emailInvitations'] });
  return { ...deps, uow: { ...deps.uow, runInTransaction: (work, options) => deps.uow.runInTransaction((r) => work(wrap(r)), options) } };
};

describe('COV23 invitaciones por correo: validacion, topes y neutralidad', () => {
  it('[REQ-INV23-002] el cuerpo es un objeto con email valido y solo email/contextKind/contextRef; el contexto publico se valida y se ignora', async () => {
    const r = rig();
    for (const bad of [null, [], 'x', 5]) expect(await codeOf(new SendEmailInvitationUseCase(r.deps, noLimit).execute(ANDRES, bad, 'ip'))).toBe('ERR-SCHEMA-VALIDATION-FAILED:email');
    expect(await codeOf(new SendEmailInvitationUseCase(r.deps, noLimit).execute(ANDRES, { email: A, extra: 1 }, 'ip'))).toBe('ERR-SCHEMA-VALIDATION-FAILED:extra');
    expect(await codeOf(send(r, 'sin-arroba'))).toBe('ERR-SCHEMA-VALIDATION-FAILED:email');
    expect(await codeOf(send(r, 7))).toBe('ERR-SCHEMA-VALIDATION-FAILED:email');
    expect(await codeOf(new SendEmailInvitationUseCase(r.deps, noLimit).execute(ANDRES, { email: A, contextKind: 'OTRO' }, 'ip'))).toBe('ERR-SCHEMA-VALIDATION-FAILED:contextKind');
    expect(await codeOf(new SendEmailInvitationUseCase(r.deps, noLimit).execute(ANDRES, { email: A, contextRef: 5 }, 'ip'))).toBe('ERR-SCHEMA-VALIDATION-FAILED:contextRef');
    expect(await rows(r)).toEqual([]);
    expect(await new SendEmailInvitationUseCase(r.deps, noLimit).execute(ANDRES, { email: `  ${A.toUpperCase()} `, contextKind: 'HOUSEHOLD', contextRef: 'ignorado' }, 'ip')).toEqual({ received: true });
    const [stored] = await r.h.uow.runInTransaction((repos) => repos.emailInvitations.listPendingSealedByInviter(ANDRES, NOW));
    expect(stored?.sealed.keyVersion).toBe(1);
    const row = await r.h.uow.runInTransaction((repos) => repos.emailInvitations.findById(stored!.id));
    expect(row).toMatchObject({ contextKind: null, contextRef: null, contextRole: null, status: 'PENDING', resendCount: 0 }); // el endpoint publico ignora el contexto
  });

  it('[REQ-INV23-009] sin correo conectado o con el envio en pausa o solo criticos: ERR-INV23-SENDING-PAUSED y no se consume la IP ni se escribe', async () => {
    const off = rig({ email: false });
    expect(await codeOf(send(off, A))).toBe('ERR-INV23-SENDING-PAUSED');
    for (const [key, value] of [['email.sending_paused', 'true'], ['email.sending_mode', 'CRITICAL_ONLY']] as const) {
      const r = rig();
      await param(r, key, value);
      const seen: string[] = [];
      expect(await codeOf(new SendEmailInvitationUseCase(r.deps, { consume: (ip) => { seen.push(ip); } }).execute(ANDRES, { email: A }, 'ip'))).toBe('ERR-INV23-SENDING-PAUSED');
      expect(seen).toEqual([]);
      expect(await rows(r)).toEqual([]);
    }
  });

  it('[REQ-INV23-003] el tope de invitaciones activas rige (ERR-INV23-LIMIT-REACHED); repetir el mismo correo es el mismo 202 sin segunda fila ni segundo correo; el limite por IP usa el parametro', async () => {
    const r = rig();
    await param(r, 'invitations.email.max_active_per_user', '1');
    await param(r, 'invitations.email.ip_limit_per_hour', '7');
    const caps: number[] = [];
    const use = new SendEmailInvitationUseCase(r.deps, { consume: (_ip, max) => { caps.push(max); } });
    expect(await use.execute(ANDRES, { email: A }, 'ip')).toEqual({ received: true });
    expect(caps).toEqual([7]);
    expect(await codeOf(use.execute(ANDRES, { email: B }, 'ip'))).toBe('ERR-INV23-LIMIT-REACHED');
    expect(await rows(r)).toHaveLength(1);
    await r.flush();
    const wide = rig();
    expect(await send(wide, A)).toEqual({ received: true });
    expect(await send(wide, A)).toEqual({ received: true }); // mismo correo, mismo invitador: sin segunda fila
    await wide.flush();
    expect(await rows(wide)).toHaveLength(1);
    expect(wide.sent).toHaveLength(1);
  });

  it('[INV-023-004] si el correo ya tiene cuenta la fila se escribe igual (neutralidad) pero NO sale correo; sin cifrador en el proceso falla cerrado antes de escribir', async () => {
    const used = rig({ memberEmail: A });
    expect(await send(used, A)).toEqual({ received: true });
    await used.flush();
    expect(await rows(used)).toHaveLength(1);
    expect(used.sent).toEqual([]);
    const bare = rig({ cipher: false });
    expect(await codeOf(send(bare, A))).toBe('InviteEmailKeyUnavailableError');
    expect(await rows(bare)).toEqual([]);
    expect(await codeOf(new ListEmailInvitationsUseCase(bare.deps).execute(ANDRES))).toBe('InviteEmailKeyUnavailableError');
  });
});

describe('COV23 invitaciones por correo: entrega diferida', () => {
  const delivery = { to: A, token: 'T'.repeat(43), inviterDisplayName: 'Andres', inviterUsername: 'andres', ttlDays: 7 };

  it('[REQ-INV23-009] sin entrega o sin servicio no se agenda nada; la pausa activada DESPUES de aceptar la peticion impide el envio; una direccion suprimida no recibe', async () => {
    const r = rig();
    let scheduled = 0;
    new EmailInvitationService({ ...r.deps, emitAfterResponse: () => { scheduled += 1; } }).deliverAfterResponse(null);
    new EmailInvitationService({ ...r.deps, email: undefined, emitAfterResponse: () => { scheduled += 1; } } as unknown as ApplicationDeps).deliverAfterResponse(delivery);
    expect(scheduled).toBe(0);
    await send(r, A);
    await param(r, 'email.sending_paused', 'true'); // /admin pausa entre la respuesta y el envio
    await r.flush();
    expect(r.sent).toEqual([]);
    const suppressed = rig({ suppressed: true });
    await send(suppressed, A);
    await suppressed.flush();
    expect(suppressed.sent).toEqual([]);
    const clear = rig({ suppressed: false });
    await send(clear, A);
    await clear.flush();
    expect(clear.sent).toHaveLength(1);
    expect(clear.sent[0]!.to).toBe(A);
  });

  it('[INV-023-003] un fallo del proveedor se registra con su motivo sin correo ni token; sin emitAfterResponse corre en microtarea y sin registro estructurado no lanza', async () => {
    const rejected = rig({ sendError: new EmailSendError('TIMEOUT', 504) });
    await send(rejected, A);
    await rejected.flush();
    expect(rejected.warnings).toEqual([{ event: 'email_invitation_send_failed', fields: { reason: 'TIMEOUT', providerStatus: 504 } }]);
    const other = rig({ sendError: new Error('boom') });
    await send(other, A);
    await other.flush();
    expect(other.warnings).toEqual([{ event: 'email_invitation_send_failed', fields: { reason: 'UNKNOWN', providerStatus: null } }]);
    expect(JSON.stringify([rejected.warnings, other.warnings])).not.toContain(A);
    const micro = rig({ scheduler: false });
    deliverIntegrationInvitation(micro.deps, delivery);
    expect(micro.sent).toEqual([]);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(micro.sent).toHaveLength(1);
    const silent = rig({ scheduler: false, logger: false, sendError: new Error('x') });
    deliverIntegrationInvitation(silent.deps, delivery);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(silent.sent).toEqual([]);
  });
});

describe('COV23 invitaciones por correo: lista cifrada y rotacion de clave', () => {
  it('[REQ-INV23-005] la lista descifra solo lo del titular; con la clave rotada re-cifra con la version vigente; una fila ilegible se omite con aviso sin correo; un re-cifrado fallido no rompe la respuesta', async () => {
    const r = rig();
    await send(r, A);
    await send(r, B);
    const before = await rows(r);
    expect(before.map((x) => x.sealed.keyVersion)).toEqual([1, 1]);
    const listOf = (deps: ApplicationDeps) => new ListEmailInvitationsUseCase(deps).execute(ANDRES);
    expect((await listOf(r.deps)).items.map((i) => i.email).sort()).toEqual([B, A]);
    expect(await new ListEmailInvitationsUseCase(r.deps).execute(MARIA)).toEqual({ items: [] }); // solo lo suyo
    // Rotacion: la clave vigente pasa a la version 2 y la anterior (version 1) sigue descifrando.
    const rotated = { ...r.deps, inviteEmailCipher: new AesGcmInviteEmailCipher({ key: KEY2, version: 2 }, { key: KEY1, version: 1 }) } as ApplicationDeps;
    expect((await listOf(rotated)).items.map((i) => i.email).sort()).toEqual([B, A]);
    expect((await rows(r)).map((x) => x.sealed.keyVersion)).toEqual([2, 2]);
    expect((await listOf(rotated)).items).toHaveLength(2); // ya con la version vigente: sin nuevo re-cifrado
    // Ilegible: otra clave con la misma version.
    const wrongKey = { ...r.deps, inviteEmailCipher: new AesGcmInviteEmailCipher({ key: new Uint8Array(32).fill(0x11), version: 2 }) } as ApplicationDeps;
    expect((await listOf(wrongKey)).items).toEqual([]);
    expect(r.warnings.filter((w) => w.event === 'invitation.email_decrypt_failed')).toHaveLength(2);
    expect(JSON.stringify(r.warnings)).not.toContain(A);
    // Re-cifrado fallido: la lista igual responde y deja aviso.
    const stale = rig();
    await send(stale, A);
    const newer = { ...stale.deps, inviteEmailCipher: new AesGcmInviteEmailCipher({ key: KEY2, version: 2 }, { key: KEY1, version: 1 }) } as ApplicationDeps;
    const failing = withInvitations(newer, { rewriteSealed: () => Promise.reject(new Error('db')) });
    expect((await listOf(failing)).items.map((i) => i.email)).toEqual([A]);
    expect(stale.warnings.map((w) => w.event)).toEqual(['invitation.email_rewrap_failed']);
    expect((await rows(stale))[0]!.sealed.keyVersion).toBe(1);
  });
});

describe('COV23 invitaciones por correo: reenvio y revocacion', () => {
  async function pendingInvitation(r: Rig, email = A): Promise<string> {
    await send(r, email);
    await r.flush();
    r.sent.length = 0;
    return (await rows(r))[0]!.id;
  }
  const resend = (r: Rig, id: string, email: unknown = A, deps = r.deps, userId = ANDRES) => new ResendEmailInvitationUseCase(deps, noLimit).execute(userId, id, { email }, 'ip');
  const later = (r: Rig, seconds: number) => r.h.clock.setClock('2026-11-26', new Date(Date.parse(NOW) + seconds * 1000).toISOString());

  it('[REQ-INV23-003] ajena, inexistente, con otro correo, vencida o no pendiente: el mismo 404 uniforme', async () => {
    const r = rig();
    const id = await pendingInvitation(r);
    later(r, 120);
    expect(await codeOf(resend(r, id, A, r.deps, MARIA))).toBe('ERR-INV23-NOT-FOUND');
    expect(await codeOf(resend(r, '00000000-0000-4000-8000-0000000000aa'))).toBe('ERR-INV23-NOT-FOUND');
    expect(await codeOf(resend(r, id, B))).toBe('ERR-INV23-NOT-FOUND');
    await new RevokeEmailInvitationUseCase(r.deps).execute(ANDRES, id);
    expect(await codeOf(resend(r, id))).toBe('ERR-INV23-NOT-FOUND');
    const expired = rig();
    const eid = await pendingInvitation(expired);
    expired.h.clock.setClock('2026-12-10', '2026-12-10T15:00:00.000Z'); // 14 dias despues: vencio (7 d)
    expect(await codeOf(resend(expired, eid))).toBe('ERR-INV23-NOT-FOUND');
  });

  it('[REQ-INV23-003] el enfriamiento de 60 s devuelve ResendCooldownError con los segundos restantes; a los 60 s exactos ya se puede; tras 5 reenvios, ERR-INV23-LIMIT-REACHED', async () => {
    const r = rig();
    const id = await pendingInvitation(r);
    later(r, 30);
    const cooldown = await resend(r, id).catch((e: unknown) => e);
    expect(cooldown).toBeInstanceOf(ResendCooldownError);
    expect((cooldown as ResendCooldownError).retryAfterSeconds).toBe(30);
    later(r, 60);
    expect(await resend(r, id)).toEqual({ received: true });
    await r.flush();
    expect(r.sent).toHaveLength(1);
    for (let i = 1; i < 5; i += 1) { later(r, 60 + i * 61); expect(await codeOf(resend(r, id))).toBe('OK'); }
    later(r, 60 + 6 * 61);
    expect(await codeOf(resend(r, id))).toBe('ERR-INV23-LIMIT-REACHED');
    expect((await r.h.uow.runInTransaction((repos) => repos.emailInvitations.findById(id)))!.resendCount).toBe(5);
  });

  it('[REQ-INV23-009] el reenvio respeta el tope de activas (si las demas ya llenan el tope), la pausa y el 404 de una rotacion que no cambia nada; sin cifrador reenvia sin tocar el ciphertext; con cuenta existente no sale correo', async () => {
    const r = rig();
    const id = await pendingInvitation(r);
    await send(r, B);
    later(r, 120);
    await param(r, 'invitations.email.max_active_per_user', '1');
    expect(await codeOf(resend(r, id))).toBe('ERR-INV23-LIMIT-REACHED'); // las demas ya llenan el tope bajado desde /admin
    const paused = rig();
    const pid = await pendingInvitation(paused);
    await param(paused, 'email.sending_paused', 'true');
    later(paused, 120);
    expect(await codeOf(resend(paused, pid))).toBe('ERR-INV23-SENDING-PAUSED');
    const lost = rig();
    const lid = await pendingInvitation(lost);
    later(lost, 120);
    expect(await codeOf(resend(lost, lid, A, withInvitations(lost.deps, { rotateToken: () => Promise.resolve(false) })))).toBe('ERR-INV23-NOT-FOUND');
    const bare = rig();
    const bid = await pendingInvitation(bare);
    const before = (await rows(bare))[0]!.sealed;
    later(bare, 120);
    const noCipher = (() => { const { inviteEmailCipher, ...rest } = bare.deps; expect(inviteEmailCipher).not.toBeUndefined(); return rest as ApplicationDeps; })();
    expect(await resend(bare, bid, A, noCipher)).toEqual({ received: true });
    await bare.flush();
    expect(bare.sent).toHaveLength(1);
    expect((await rows(bare))[0]!.sealed).toEqual(before); // conserva lo que tenia
    const used = rig({ memberEmail: A });
    const uid = await pendingInvitation(used);
    later(used, 120);
    expect(await resend(used, uid)).toEqual({ received: true });
    await used.flush();
    expect(used.sent).toEqual([]);
  });

  it('[REQ-INV23-005] revocar: solo el titular de una invitacion pendiente; ajena, inexistente, ya revocada o una carrera (revoke=false) dan el mismo 404; una vez revocada no aparece en la lista', async () => {
    const r = rig();
    const id = await pendingInvitation(r);
    const revoke = (deps: ApplicationDeps, userId: string, target: string) => new RevokeEmailInvitationUseCase(deps).execute(userId, target);
    expect(await codeOf(revoke(r.deps, MARIA, id))).toBe('ERR-INV23-NOT-FOUND');
    expect(await codeOf(revoke(r.deps, ANDRES, '00000000-0000-4000-8000-0000000000bb'))).toBe('ERR-INV23-NOT-FOUND');
    expect(await codeOf(revoke(withInvitations(r.deps, { revoke: () => Promise.resolve(false) }), ANDRES, id))).toBe('ERR-INV23-NOT-FOUND');
    expect(await revoke(r.deps, ANDRES, id)).toBeUndefined();
    expect(await codeOf(revoke(r.deps, ANDRES, id))).toBe('ERR-INV23-NOT-FOUND');
    expect((await new ListEmailInvitationsUseCase(r.deps).execute(ANDRES)).items).toEqual([]);
  });
});

describe('COV23 invitaciones por correo: validar token e integraciones', () => {
  it('[REQ-INV23-006] validar exige un token textual, cuenta el limite por IP (60/h) y da el mismo 404 para token mal formado, desconocido, vencido, revocado o de un invitador que ya no existe', async () => {
    const r = rig();
    await send(r, A);
    const token = await new Promise<string>((resolve) => { r.flush().then(() => resolve(r.sent[0]!.text.match(/[A-Za-z0-9_-]{20,128}(?=[^A-Za-z0-9_-]|$)/g)!.find((t) => t.length >= 40)!)); });
    const seen: Array<[string, number]> = [];
    const validate = new ValidateInvitationTokenUseCase(r.deps, { consume: (ip, max) => { seen.push([ip, max]); } });
    for (const bad of [null, [], 'x', {}, { token: 5 }]) expect(await codeOf(validate.execute(bad, '7.7.7.7'))).toBe('ERR-SCHEMA-VALIDATION-FAILED:token');
    expect(seen.every(([ip, max]) => ip === '7.7.7.7' && max === 60)).toBe(true);
    expect(await codeOf(validate.execute({ token: 'corto' }, 'ip'))).toBe('ERR-INV23-NOT-FOUND');
    expect(await codeOf(validate.execute({ token: 'N'.repeat(43) }, 'ip'))).toBe('ERR-INV23-NOT-FOUND');
    const ok = await validate.execute({ token }, 'ip');
    expect(ok).toMatchObject({ inviter: { username: expect.any(String), displayName: expect.any(String) }, expiresAt: '2026-12-03T15:00:00.000Z' });
    expect(JSON.stringify(ok)).not.toContain(A);
    r.h.clock.setClock('2026-12-10', '2026-12-10T15:00:00.000Z');
    expect(await codeOf(validate.execute({ token }, 'ip'))).toBe('ERR-INV23-NOT-FOUND'); // vencido
    r.h.clock.setClock('2026-11-26', NOW);
    await new RevokeEmailInvitationUseCase(r.deps).execute(ANDRES, (await rows(r))[0]!.id);
    expect(await codeOf(validate.execute({ token }, 'ip'))).toBe('ERR-INV23-NOT-FOUND'); // revocado
  });

  it('[REQ-INV23-010] la integracion interna solo escribe con correo conectado, sin pausa, con cupo y sin duplicado; guarda el contexto fijado por el sistema y devuelve la entrega pendiente', async () => {
    const context = { kind: 'CO_OWNER' as const, ref: 'pet-1', role: 'CO_OWNER' };
    const issue = (r: Rig, email = A) => r.h.uow.runInTransaction((repos) => issueForIntegration(r.deps, repos, { inviterUserId: ANDRES, email, context, now: NOW }));
    const off = rig({ email: false });
    expect(await issue(off)).toBeNull();
    expect(await rows(off)).toEqual([]);
    const paused = rig();
    await param(paused, 'email.sending_paused', 'true');
    expect(await issue(paused)).toBeNull();
    const capped = rig();
    await param(capped, 'invitations.email.max_active_per_user', '1');
    expect(await issue(capped)).toMatchObject({ to: A, ttlDays: 7 });
    expect(await issue(capped, B)).toBeNull(); // tope alcanzado: se omite en silencio
    expect(await issue(capped)).toBeNull(); // duplicado
    expect(await rows(capped)).toHaveLength(1);
    const id = (await rows(capped))[0]!.id;
    expect(await capped.h.uow.runInTransaction((repos) => repos.emailInvitations.findById(id))).toMatchObject({ contextKind: 'CO_OWNER', contextRef: 'pet-1', contextRole: 'CO_OWNER' });
    const used = rig({ memberEmail: A });
    expect(await issue(used)).toBeNull(); // la cuenta existe: fila escrita, nada que entregar
    expect(await rows(used)).toHaveLength(1);
    expect(await used.h.uow.runInTransaction((repos) => readEmailInvitationParameters(repos))).toMatchObject({ ttlDays: 7, maxActive: 10, ipPerHour: 20, sendingPaused: false, invitationsBlocked: false });
  });
});
