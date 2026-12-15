import { describe, expect, it } from 'vitest';
import { CreateLocalPasswordUseCase, StartCreatePasswordReauthUseCase, UnlinkGoogleUseCase } from '../../../src/application/use-cases/account-credentials-use-cases.ts';
import { NO_PASSWORD_SENTINEL } from '../../../src/domain/auth/password-sentinel.ts';

/**
 * T4205 (024, cobertura de ramas, `/keymaker`): ramas de rechazo de las credenciales de cuenta (REQ-CRD24-002, REQ-CRD24-003, INV-024-005) con repositorios mínimos en memoria; sin cambiar la lógica.
 *
 * @implements REQ-CRD24-002, REQ-CRD24-003, INV-024-005
 */
const NOW = '2026-12-14T12:00:00.000Z';
type Repos = Record<string, any>;
const live = { userId: 'u1', createdAt: NOW, lastActivityAt: NOW, revokedAt: null };
const depsWith = (repos: Repos, extra: Record<string, unknown> = {}): any => ({
  clock: { nowIsoTimestamp: () => NOW },
  google: {},
  hasher: { hash: async () => 'h', verify: async () => true },
  uow: { runInTransaction: async (work: (r: Repos) => unknown) => work(repos) },
  ...extra,
});
const codeOf = async (promise: Promise<unknown>): Promise<unknown> => promise.then(() => 'ok', (error: { code?: string }) => error.code);

describe('T4205 StartCreatePasswordReauth: rechazos', () => {
  it('cuenta ausente = no autenticado; sin Google vinculado = reautenticación requerida', async () => {
    expect(await codeOf(new StartCreatePasswordReauthUseCase(depsWith({ users: { findById: async () => null } })).execute('u1', 't'))).toBe('ERR-AUTH-UNAUTHENTICATED');
    const repos = { users: { findById: async () => ({ passwordHash: NO_PASSWORD_SENTINEL }) }, authIdentities: { listByUser: async () => [] } };
    expect(await codeOf(new StartCreatePasswordReauthUseCase(depsWith(repos)).execute('u1', 't'))).toBe('ERR-CRD24-REAUTH-REQUIRED');
  });
});

describe('T4205 CreateLocalPassword: rechazos', () => {
  const account = { id: 'u1', passwordHash: NO_PASSWORD_SENTINEL };
  const base = (over: Repos = {}): Repos => ({
    users: { findById: async () => account },
    sessions: { findByToken: async () => live },
    oauthFlows: { findDeletionProof: async () => ({ pendingSubject: 'sub-1', tokenHash: 'x' }), consumeDeletionProof: async () => true },
    authIdentities: { listByUser: async () => [{ providerSubject: 'sub-1' }] },
    ...over,
  });
  const run = (repos: Repos, token: string | null = 't', input: unknown = { newPassword: 'Clave-Segura-2026!' }) => codeOf(new CreateLocalPasswordUseCase(depsWith(repos)).execute('u1', token, input));

  it('cuerpo que no es objeto, sin sesión y cuenta o sesión no vigentes', async () => {
    expect(await run(base(), 't', 'texto')).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(await run(base(), null)).toBe('ERR-AUTH-UNAUTHENTICATED');
    expect(await run(base({ users: { findById: async () => null } }))).toBe('ERR-AUTH-UNAUTHENTICATED');
    expect(await run(base({ sessions: { findByToken: async () => null } }))).toBe('ERR-AUTH-UNAUTHENTICATED');
    expect(await run(base({ sessions: { findByToken: async () => ({ ...live, userId: 'otro' }) } }))).toBe('ERR-AUTH-UNAUTHENTICATED');
    expect(await run(base({ sessions: { findByToken: async () => ({ ...live, revokedAt: NOW }) } }))).toBe('ERR-AUTH-UNAUTHENTICATED');
  });

  it('la carrera perdida del centinela = 409 sin sobrescribir', async () => {
    expect(await run(base({ users: { findById: async () => account, setFirstPasswordHash: async () => false } }))).toBe('ERR-CRD24-PASSWORD-ALREADY-SET');
  });

  it('prueba ausente, sin sujeto, de otro sujeto o ya consumida = el mismo 403', async () => {
    const reauth = 'ERR-CRD24-REAUTH-REQUIRED';
    expect(await run(base({ oauthFlows: { findDeletionProof: async () => null } }))).toBe(reauth);
    expect(await run(base({ oauthFlows: { findDeletionProof: async () => ({ pendingSubject: null }) } }))).toBe(reauth);
    expect(await run(base({ authIdentities: { listByUser: async () => [{ providerSubject: 'otro' }] } }))).toBe(reauth);
    expect(await run(base({ oauthFlows: { findDeletionProof: async () => ({ pendingSubject: 'sub-1', tokenHash: 'x' }), consumeDeletionProof: async () => false } }))).toBe(reauth);
  });
});

describe('T4205 UnlinkGoogle: rechazos', () => {
  const account = { id: 'u1', username: 'ana', passwordHash: 'hash-real', email: 'ana@example.test', emailVerifiedAt: NOW };
  const base = (over: Repos = {}): Repos => ({
    users: { findById: async () => account },
    sessions: { findByToken: async () => live },
    loginAttempts: { listFailures: async () => [], replaceFailures: async () => undefined },
    authIdentities: { listByUser: async () => [{ provider: 'GOOGLE' }] },
    ...over,
  });
  const run = (repos: Repos, token: string | null = 't', input: unknown = { currentPassword: 'x' }) => codeOf(new UnlinkGoogleUseCase(depsWith(repos)).execute('u1', token, input));

  it('cuerpo inválido, sin sesión, cuenta o sesión no vigentes', async () => {
    expect(await run(base(), 't', null)).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(await run(base(), null)).toBe('ERR-AUTH-UNAUTHENTICATED');
    expect(await run(base({ users: { findById: async () => null } }))).toBe('ERR-AUTH-UNAUTHENTICATED');
    expect(await run(base({ sessions: { findByToken: async () => null } }))).toBe('ERR-AUTH-UNAUTHENTICATED');
    expect(await run(base({ sessions: { findByToken: async () => ({ ...live, userId: 'otro' }) } }))).toBe('ERR-AUTH-UNAUTHENTICATED');
  });

  it('correo local ausente = ERR-CRD24-NO-LOCAL-EMAIL', async () => {
    expect(await run(base({ users: { findById: async () => ({ ...account, email: null }) } }))).toBe('ERR-CRD24-NO-LOCAL-EMAIL');
    const { email: _omitido, ...sinCorreo } = account;
    expect(await run(base({ users: { findById: async () => sinCorreo } }))).toBe('ERR-CRD24-NO-LOCAL-EMAIL');
  });
});
