import { describe, expect, it } from 'vitest';
import {
  EMAIL_VERIFICATION_TTL_HOURS_DEFAULT,
  ResendEmailVerificationUseCase,
  VerifyEmailUseCase,
  approvalBlockedByVerification,
  deliverEmailVerification,
  issueEmailVerification,
  readEmailVerificationParameters,
} from '../../../src/application/use-cases/email-verification-use-cases.ts';
import { hashInviteToken } from '../../../src/domain/invitations/email-invitation.ts';
import { EmailSendError, type EmailMessage } from '../../../src/application/ports/email-sender.port.ts';
import type { UserAccount } from '../../../src/application/ports/repositories.port.ts';
import type { ApplicationDeps } from '../../../src/application/use-cases/use-case-support.ts';
import { ANDRES, MARIA, PASSWORDS, USERS, canonicalState, createHarness } from '../../fixtures/application-harness.ts';

/**
 * COV23 (Feature 023, cierre de cobertura de ramas, `/keymaker`): ramas de `email-verification-use-cases.ts` que las API de T3810/T3812 no ejercen: parametros por fila (ttl y activacion), emision solo cuando
 * corresponde, entrega diferida (pausa, supresion, fallo del proveedor), verificacion con token mal formado, vencido, usado o de un correo que la cuenta cambio, reenvio sin enumeracion y regla de aprobacion.
 * Memoria; los oraculos son el correo realmente enviado, las filas de token y `emailVerifiedAt`.
 *
 * @implements REQ-AUT23-010, EDGE-023-021, INV-023-003, INV-023-004, SC-023-012
 */
const NOW = '2026-11-26T15:00:00.000Z';
const ADDRESS = 'ana.torres@example.test';
const ANDRES_USERNAME = USERS[0]!.username;

interface Rig {
  readonly h: ReturnType<typeof createHarness>;
  readonly deps: ApplicationDeps;
  readonly sent: EmailMessage[];
  readonly warnings: Array<{ event: string; fields: unknown }>;
  flush(): Promise<void>;
}

function rig(options: { required?: boolean; ttl?: string; email?: boolean; localEmail?: string | null; verified?: boolean; sendError?: unknown; suppressed?: boolean; scheduler?: boolean } = {}): Rig {
  const state = canonicalState();
  state.users = state.users.map((u) => (u.id === ANDRES ? { ...u, email: options.localEmail === undefined ? ADDRESS : options.localEmail, ...(options.verified === true ? { emailVerifiedAt: '2026-01-01T00:00:00.000Z' } : {}) } : u)) as typeof state.users;
  const h = createHarness(state);
  h.clock.setClock('2026-11-26', NOW);
  const sent: EmailMessage[] = [];
  const warnings: Array<{ event: string; fields: unknown }> = [];
  const tasks: Array<() => Promise<void>> = [];
  const sender = { send: async (m: EmailMessage) => { if (options.sendError !== undefined) throw options.sendError; sent.push(m); } };
  const deps = {
    ...h.deps,
    ...(options.email === false ? {} : { email: { sender, publicBaseUrl: 'https://app.argos.test', ...(options.suppressed === undefined ? {} : { suppression: { isSuppressed: async () => options.suppressed === true } }) } }),
    structuredLog: { info: () => undefined, warn: (event: string, fields: unknown) => warnings.push({ event, fields }), error: () => undefined },
    ...(options.scheduler === false ? {} : { emitAfterResponse: (task: () => Promise<void>) => { tasks.push(task); } }),
  } as unknown as ApplicationDeps;
  const r: Rig = { h, deps, sent, warnings, flush: async () => { for (const t of tasks.splice(0)) await t(); } };
  return r;
}
const param = (r: Rig, key: string, value: string) => r.h.uow.runInTransaction((repos) => repos.adminParameters.compareAndSet(key, 'prueba', { value, updatedAt: NOW }, null));
const required = (r: Rig) => param(r, 'email.verification_required', 'true');
const account = (r: Rig, id = ANDRES): Promise<UserAccount> => r.h.uow.runInTransaction(async (repos) => (await repos.users.findById(id))!);
const issue = (r: Rig) => r.h.uow.runInTransaction(async (repos) => issueEmailVerification(r.deps, repos, (await repos.users.findById(ANDRES))!, NOW));
const limiter = (seen: Array<[string, number]> = []) => ({ consume: (ip: string, max: number) => { seen.push([ip, max]); } });

describe('COV23 verificacion de correo: parametros y emision', () => {
  it('[REQ-AUT23-010] sin filas la verificacion esta apagada con vigencia de 24 h; con filas se leen en cada peticion y un ttl fuera de 1..168 o mal escrito vuelve al defecto', async () => {
    const r = rig();
    expect(await r.h.uow.runInTransaction((repos) => readEmailVerificationParameters(repos))).toEqual({ required: false, ttlHours: EMAIL_VERIFICATION_TTL_HOURS_DEFAULT });
    await required(r);
    await param(r, 'email.verification.ttl_hours', '48');
    expect(await r.h.uow.runInTransaction((repos) => readEmailVerificationParameters(repos))).toEqual({ required: true, ttlHours: 48 });
    for (const bad of ['0', '169', '12h', '-5', '1000', '']) {
      const other = rig();
      await param(other, 'email.verification.ttl_hours', bad);
      expect((await other.h.uow.runInTransaction((repos) => readEmailVerificationParameters(repos))).ttlHours).toBe(24);
    }
    const edge = rig();
    await param(edge, 'email.verification.ttl_hours', '168');
    expect((await edge.h.uow.runInTransaction((repos) => readEmailVerificationParameters(repos))).ttlHours).toBe(168);
  });

  it('[REQ-AUT23-010] solo se emite token con la verificacion exigida, correo conectado, correo local y sin verificar; el nuevo deja consumidos los anteriores y vence segun el ttl', async () => {
    const off = rig();
    expect(await issue(off)).toBeNull(); // apagada
    const noEmail = rig({ email: false });
    await required(noEmail);
    expect(await issue(noEmail)).toBeNull();
    const noLocal = rig({ localEmail: null });
    await required(noLocal);
    expect(await issue(noLocal)).toBeNull();
    const verified = rig({ verified: true });
    await required(verified);
    expect(await issue(verified)).toBeNull();
    const ok = rig();
    await required(ok);
    await param(ok, 'email.verification.ttl_hours', '2');
    const first = await issue(ok);
    expect(first).toMatchObject({ to: ADDRESS, ttlHours: 2 });
    expect(first!.token).toMatch(/^[A-Za-z0-9_-]{20,128}$/);
    const second = await issue(ok);
    expect(second!.token).not.toBe(first!.token);
    const verify = new VerifyEmailUseCase(ok.deps, limiter());
    expect(await verify.execute({ token: first!.token }, '1.1.1.1')).toBe(false); // consumido al emitir el segundo
    expect(await verify.execute({ token: second!.token }, '1.1.1.1')).toBe(true);
    expect((await account(ok)).emailVerifiedAt).toBe(NOW);
    expect(await issue(ok)).toBeNull(); // ya verificado
  });
});

describe('COV23 verificacion de correo: entrega diferida', () => {
  const pending = { to: ADDRESS, token: 'A'.repeat(43), ttlHours: 24 };

  it('[EDGE-023-021] sin pendiente o sin servicio de correo no se agenda nada; con ambos sale el correo con el enlace del token', async () => {
    const r = rig();
    let scheduled = 0;
    deliverEmailVerification({ ...r.deps, emitAfterResponse: () => { scheduled += 1; } }, null);
    deliverEmailVerification({ ...r.deps, email: undefined, emitAfterResponse: () => { scheduled += 1; } } as unknown as ApplicationDeps, pending);
    expect(scheduled).toBe(0);
    deliverEmailVerification(r.deps, pending);
    await r.flush();
    expect(r.sent).toHaveLength(1);
    expect(r.sent[0]!.to).toBe(ADDRESS);
    expect(r.sent[0]!.text).toContain(pending.token);
  });

  it('[INV-023-004] con el envio en pausa o la direccion suprimida no sale; una direccion no suprimida si; los fallos se registran sin correo ni token', async () => {
    const paused = rig();
    await param(paused, 'email.sending_paused', 'true');
    deliverEmailVerification(paused.deps, pending);
    await paused.flush();
    expect(paused.sent).toEqual([]);
    const suppressed = rig({ suppressed: true });
    deliverEmailVerification(suppressed.deps, pending);
    await suppressed.flush();
    expect(suppressed.sent).toEqual([]);
    const clear = rig({ suppressed: false });
    deliverEmailVerification(clear.deps, pending);
    await clear.flush();
    expect(clear.sent).toHaveLength(1);
    const rejected = rig({ sendError: new EmailSendError('PROVIDER_REJECTED', 429) });
    deliverEmailVerification(rejected.deps, pending);
    await rejected.flush();
    expect(rejected.warnings).toEqual([{ event: 'email_verification_send_failed', fields: { reason: 'PROVIDER_REJECTED', providerStatus: 429 } }]);
    const other = rig({ sendError: new Error('boom') });
    deliverEmailVerification(other.deps, pending);
    await other.flush();
    expect(other.warnings).toEqual([{ event: 'email_verification_send_failed', fields: { reason: 'UNKNOWN', providerStatus: null } }]);
    expect(JSON.stringify([rejected.warnings, other.warnings])).not.toContain(pending.token);
    expect(JSON.stringify([rejected.warnings, other.warnings])).not.toContain(ADDRESS);
  });

  it('[EDGE-023-021] sin emitAfterResponse la entrega corre en una microtarea y un fallo sin registro estructurado no lanza', async () => {
    const r = rig({ scheduler: false });
    deliverEmailVerification(r.deps, pending);
    expect(r.sent).toEqual([]);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(r.sent).toHaveLength(1);
    const failing = rig({ scheduler: false, sendError: new EmailSendError('NETWORK') });
    const { structuredLog, ...bare } = failing.deps;
    expect(typeof structuredLog?.warn).toBe('function'); // se quita para ejercer la rama sin registro
    deliverEmailVerification(bare as ApplicationDeps, pending);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(failing.sent).toEqual([]);
  });
});

describe('COV23 verificacion de correo: verificar y reenviar', () => {
  it('[REQ-AUT23-010] el cuerpo de verificar solo admite {token} textual de 1..256; cada intento cuenta contra el limite por IP (60/h)', async () => {
    const r = rig();
    const seen: Array<[string, number]> = [];
    const verify = new VerifyEmailUseCase(r.deps, limiter(seen));
    const code = async (input: unknown): Promise<string> => { try { return String(await verify.execute(input, '9.9.9.9')); } catch (e) { return `${(e as { code?: string }).code}:${(e as { field?: string }).field ?? ''}`; } };
    for (const bad of [null, 'x', [], 5, {}, { token: 5 }, { token: '' }, { token: 'a'.repeat(257) }, { token: 'a', extra: 1 }]) expect(await code(bad)).toBe('ERR-SCHEMA-VALIDATION-FAILED:token');
    expect(seen.every(([ip, max]) => ip === '9.9.9.9' && max === 60)).toBe(true);
    expect(seen).toHaveLength(9);
    expect(await code({ token: 'corto' })).toBe('false'); // forma invalida: 404 uniforme
    expect(await code({ token: 'A'.repeat(43) })).toBe('false'); // desconocido
  });

  it('[EDGE-023-021] un token vencido, usado o de un correo que la cuenta ya cambio no verifica (mismo resultado) y no marca la cuenta', async () => {
    const r = rig();
    await required(r);
    const verify = new VerifyEmailUseCase(r.deps, limiter());
    const expired = (await issue(r))!;
    r.h.clock.setClock('2026-11-28', '2026-11-28T15:00:00.000Z'); // 48 h despues: vencio (24 h)
    expect(await verify.execute({ token: expired.token }, 'ip')).toBe(false);
    r.h.clock.setClock('2026-11-26', NOW);
    const changed = (await issue(r))!;
    await r.h.uow.runInTransaction(async (repos) => { await repos.users.update({ ...(await repos.users.findById(ANDRES))!, email: 'otro.correo@example.test' } as never); });
    expect(await verify.execute({ token: changed.token }, 'ip')).toBe(false);
    expect((await account(r)).emailVerifiedAt).toBeUndefined();
    await r.h.uow.runInTransaction(async (repos) => { await repos.users.update({ ...(await repos.users.findById(ANDRES))!, email: ADDRESS } as never); });
    const fresh = (await issue(r))!;
    expect(await verify.execute({ token: fresh.token }, 'ip')).toBe(true);
    expect(await verify.execute({ token: fresh.token }, 'ip')).toBe(false); // un solo uso
    expect((await account(r)).emailVerifiedAt).toBe(NOW);
  });

  it('[EDGE-023-021] un token de una cuenta que ya no existe o que ya no tiene correo local no verifica', async () => {
    const r = rig();
    await required(r);
    const verify = new VerifyEmailUseCase(r.deps, limiter());
    const noMail = (await issue(r))!;
    await r.h.uow.runInTransaction(async (repos) => { await repos.users.update({ ...(await repos.users.findById(ANDRES))!, email: null } as never); });
    expect(await verify.execute({ token: noMail.token }, 'ip')).toBe(false);
    const gone = rig();
    const orphanToken = 'Z'.repeat(43);
    await gone.h.uow.runInTransaction(async (repos) => { await repos.emailVerifications.insert({ id: 'v-huerfana', userId: '00000000-0000-4000-8000-0000000000ee', emailHash: 'x', emailHashVersion: 1, tokenHash: hashInviteToken(orphanToken), createdAt: NOW, expiresAt: '2027-01-01T00:00:00.000Z', consumedAt: null }); });
    expect(await new VerifyEmailUseCase(gone.deps, limiter()).execute({ token: orphanToken }, 'ip')).toBe(false); // la cuenta ya no existe
  });

  it('[INV-023-004] reenviar valida el cuerpo, responde igual con credenciales validas o no, y solo emite token con contrasena correcta y verificacion exigida', async () => {
    const r = rig();
    await required(r);
    const seen: Array<[string, number]> = [];
    const resend = new ResendEmailVerificationUseCase(r.deps, limiter(seen));
    const outcome = async (input: unknown): Promise<string> => { try { await resend.execute(input, '8.8.8.8'); return 'OK'; } catch (e) { return `${(e as { code?: string }).code}:${(e as { field?: string }).field ?? ''}`; } };
    for (const bad of [null, [], 'x', { identifier: 5, password: 'p' }, { identifier: 'a', password: 5 }, { identifier: 'a'.repeat(255), password: 'p' }, { identifier: 'a', password: 'p', extra: 1 }]) expect(await outcome(bad)).toBe('ERR-SCHEMA-VALIDATION-FAILED:identifier');
    expect(seen.every(([ip, max]) => ip === '8.8.8.8' && max === 10)).toBe(true);
    // Credenciales invalidas o cuenta inexistente: mismo OK y NADA se envia.
    expect(await outcome({ identifier: ANDRES_USERNAME, password: 'incorrecta' })).toBe('OK');
    expect(await outcome({ identifier: 'nadie.existe', password: 'lo-que-sea' })).toBe('OK');
    await r.flush();
    expect(r.sent).toEqual([]);
    // Credenciales validas: se emite y se envia a la direccion de la cuenta.
    expect(await outcome({ identifier: ANDRES_USERNAME, password: PASSWORDS[ANDRES_USERNAME]! })).toBe('OK');
    await r.flush();
    expect(r.sent).toHaveLength(1);
    expect(r.sent[0]!.to).toBe(ADDRESS);
  });

  it('[INV-023-004] una cuenta sin contrasena local (solo Google) responde igual y no recibe correo', async () => {
    const r = rig();
    await required(r);
    await r.h.uow.runInTransaction(async (repos) => { await repos.users.update({ ...(await repos.users.findById(ANDRES))!, passwordHash: '!google-only' } as never); });
    await new ResendEmailVerificationUseCase(r.deps, limiter()).execute({ identifier: ANDRES_USERNAME, password: PASSWORDS[ANDRES_USERNAME]! }, 'ip');
    await r.flush();
    expect(r.sent).toEqual([]);
  });
});

describe('COV23 verificacion de correo: regla de aprobacion', () => {
  it('[REQ-AUT23-010] bloquea solo cuentas con correo local sin verificar bajo verificacion exigida: sin correo no, apagada no, verificada no, con token pendiente si, sin envio disponible si, con envio y sin token no', async () => {
    const blocked = (r: Rig, id = ANDRES) => r.h.uow.runInTransaction(async (repos) => approvalBlockedByVerification(r.deps, repos, (await repos.users.findById(id))!));
    const noMail = rig({ localEmail: null });
    await required(noMail);
    expect(await blocked(noMail)).toBe(false);
    const empty = rig({ localEmail: '' });
    await required(empty);
    expect(await blocked(empty)).toBe(false);
    const off = rig();
    expect(await blocked(off)).toBe(false);
    const verified = rig({ verified: true });
    await required(verified);
    expect(await blocked(verified)).toBe(false);
    const noSend = rig({ email: false });
    await required(noSend);
    expect(await blocked(noSend)).toBe(true); // falla cerrado: no habia como entregar el token
    const withSend = rig();
    await required(withSend);
    expect(await blocked(withSend)).toBe(false); // cuenta previa, sin token
    await issue(withSend);
    expect(await blocked(withSend)).toBe(true); // registrada con verificacion pendiente
    expect(await blocked(withSend, MARIA)).toBe(false); // MARIA no tiene correo
  });
});
