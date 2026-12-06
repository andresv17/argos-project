/**
 * 021 (cobertura de ramas reales): validación de cuerpos y rechazos de los casos de uso de credenciales de administrador (crear, entrar, cambiar contraseña, crear la del raíz, cambiar estado) y del
 * parser del perfil propio (`parseAdminProfileUpdate`). Todo rechazo sale ANTES de escribir: ni credencial, ni sesión, ni auditoría nueva.
 * @implements REQ-ADM21-010, REQ-ADM21-011, REQ-ADM21-014, REQ-ADM21-003, EDGE-021-027, EDGE-021-029, EDGE-021-036
 */
import { describe, expect, it } from 'vitest';
import {
  ChangeAdminPasswordUseCase,
  CreatePasswordAdminUseCase,
  CreateRootCredentialUseCase,
  PasswordLoginAdminUseCase,
  SetPasswordAdminStatusUseCase,
} from '../../src/application/use-cases/admin-credential-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { parseAdminProfileUpdate } from '../../src/domain/admin/admin-profile.ts';
import { NO_PASSWORD_SENTINEL } from '../../src/domain/auth/password-sentinel.ts';
import { FixedClockAdapter } from '../../src/infrastructure/adapters/fixed-clock.adapter.ts';
import { InMemoryUnitOfWork } from '../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { ADMIN_EMAIL, ADMIN_SUB, adminKit } from '../fixtures/admin-fixtures.ts';
import { canonicalState, createDeps } from '../fixtures/application-harness.ts';
import { SpyPasswordHasher } from '../fixtures/test-doubles.ts';

const T0 = '2026-12-05T12:00:00.000Z';
const ROOT_ID = '70000000-0000-4000-8000-000000003203';
const OTHER_ID = '70000000-0000-4000-8000-000000003204';

function setup(withAdmin = true) {
  const kit = adminKit([ADMIN_EMAIL]);
  const clock = new FixedClockAdapter();
  clock.setClock(T0.slice(0, 10), T0);
  const uow = new InMemoryUnitOfWork(canonicalState());
  const base = createDeps(uow, clock, new SpyPasswordHasher());
  const deps: ApplicationDeps = withAdmin ? { ...base, admin: kit.admin } : base;
  const run = <T>(work: (r: Parameters<Parameters<typeof uow.runInTransaction>[0]>[0]) => Promise<T>): Promise<T> => uow.runInTransaction(work);
  const anchorRoot = () => run((r) => r.adminIdentities.insertIfAbsent({ adminId: ROOT_ID, provider: 'GOOGLE', providerSubject: ADMIN_SUB, email: ADMIN_EMAIL, createdAt: T0 }));
  const credential = (over: object) =>
    run((r) =>
      r.adminCredentials.insertIfAbsent({ adminId: OTHER_ID, username: 'operador3203', usernameLower: 'operador3203', passwordHash: 'huella', mustChangePassword: false, passwordChangedAt: null, role: 'OPERATOR', status: 'ACTIVE', personId: 'p', createdByAdminId: ROOT_ID, createdAt: T0, updatedAt: T0, ...over } as never),
    );
  const credentials = () => run((r) => r.adminCredentials.list(50));
  return { deps, run, anchorRoot, credential, credentials };
}

const schemaError = (field: string) => ({ code: 'ERR-SCHEMA-VALIDATION-FAILED', field });

describe('CreatePasswordAdminUseCase: cuerpo y actor', () => {
  it('rechaza cuerpo no objeto, propiedad extra, mode distinto de PASSWORD, usuario inválido y rol inválido sin crear nada', async () => {
    const { deps, anchorRoot, credentials } = setup();
    await anchorRoot();
    const create = (body: unknown) => new CreatePasswordAdminUseCase(deps).execute({ actorAdminId: ROOT_ID, body });
    await expect(create(null)).rejects.toMatchObject(schemaError('body'));
    await expect(create([])).rejects.toMatchObject(schemaError('body'));
    await expect(create({ mode: 'PASSWORD', username: 'abc', role: 'SUPPORT', extra: 1 })).rejects.toMatchObject(schemaError('body'));
    await expect(create({ mode: 'GOOGLE', username: 'abc', role: 'SUPPORT' })).rejects.toMatchObject(schemaError('mode'));
    await expect(create({ mode: 'PASSWORD', username: 'a', role: 'SUPPORT' })).rejects.toMatchObject(schemaError('username'));
    await expect(create({ mode: 'PASSWORD', username: 'abc', role: 'REY' })).rejects.toMatchObject(schemaError('role'));
    expect(await credentials()).toEqual([]);
  });
  it('un actor que no es SUPER_ADMIN (o no existe) recibe ERR-ADM11-ROLE-NOT-AUTHORIZED y no se crea la cuenta', async () => {
    const { deps, credentials } = setup();
    await expect(new CreatePasswordAdminUseCase(deps).execute({ actorAdminId: OTHER_ID, body: { mode: 'PASSWORD', username: 'nuevo3203', role: 'SUPPORT' } })).rejects.toMatchObject({ code: 'ERR-ADM11-ROLE-NOT-AUTHORIZED' });
    expect(await credentials()).toEqual([]);
  });
  it('sin configuración de administración (deps.admin ausente) lanza ERR-INTERNAL-UNEXPECTED', async () => {
    const { deps } = setup(false);
    await expect(new CreatePasswordAdminUseCase(deps).execute({ actorAdminId: ROOT_ID, body: {} })).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED' });
  });
  it('un usuario ya tomado (sin distinguir mayúsculas) responde ERR-AUTH-USERNAME-TAKEN y deja una sola cuenta', async () => {
    const { deps, anchorRoot, credential, credentials } = setup();
    await anchorRoot();
    await credential({});
    await expect(new CreatePasswordAdminUseCase(deps).execute({ actorAdminId: ROOT_ID, body: { mode: 'PASSWORD', username: 'Operador3203', role: 'SUPPORT' } })).rejects.toMatchObject({ code: 'ERR-AUTH-USERNAME-TAKEN' });
    expect((await credentials()).map((c) => c.username)).toEqual(['operador3203']);
  });
});

describe('PasswordLoginAdminUseCase: cuerpo', () => {
  it('rechaza cuerpo no objeto, propiedad extra, usuario vacío o de más de 254 y contraseña vacía o de más de 128', async () => {
    const { deps } = setup();
    const login = (body: unknown) => new PasswordLoginAdminUseCase(deps).execute(body);
    await expect(login('texto')).rejects.toMatchObject(schemaError('body'));
    await expect(login({ username: 'abc', password: 'x', otro: 1 })).rejects.toMatchObject(schemaError('body'));
    await expect(login({ username: '', password: 'x' })).rejects.toMatchObject(schemaError('username'));
    await expect(login({ username: 'a'.repeat(255), password: 'x' })).rejects.toMatchObject(schemaError('username'));
    await expect(login({ username: 'abc', password: '' })).rejects.toMatchObject(schemaError('password'));
    await expect(login({ username: 'abc', password: 'p'.repeat(129) })).rejects.toMatchObject(schemaError('password'));
    await expect(login({ username: 'abc' })).rejects.toMatchObject(schemaError('password'));
  });
});

describe('ChangeAdminPasswordUseCase: cuerpo y cuenta', () => {
  const change = (deps: ApplicationDeps, body: unknown) => new ChangeAdminPasswordUseCase(deps).execute({ adminId: OTHER_ID, sessionToken: 'tok', body });
  it('rechaza cuerpo no objeto, propiedad extra y contraseña actual vacía o demasiado larga', async () => {
    const { deps } = setup();
    await expect(change(deps, 7)).rejects.toMatchObject(schemaError('body'));
    await expect(change(deps, { currentPassword: 'a', newPassword: 'b', x: 1 })).rejects.toMatchObject(schemaError('body'));
    await expect(change(deps, { currentPassword: '', newPassword: 'Abcdefgh123!' })).rejects.toMatchObject(schemaError('currentPassword'));
    await expect(change(deps, { currentPassword: 'c'.repeat(129), newPassword: 'Abcdefgh123!' })).rejects.toMatchObject(schemaError('currentPassword'));
  });
  it('la nueva contraseña igual a la actual se rechaza como débil en el campo newPassword', async () => {
    const { deps } = setup();
    await expect(change(deps, { currentPassword: 'ClaveNueva2026!x', newPassword: 'ClaveNueva2026!x' })).rejects.toMatchObject({ code: 'ERR-AUTH-WEAK-PASSWORD', field: 'newPassword' });
  });
  it('un administrador sin credencial con contraseña recibe ERR-ADM11-ROLE-NOT-AUTHORIZED', async () => {
    const { deps } = setup();
    await expect(change(deps, { currentPassword: 'ClaveActual2026!x', newPassword: 'ClaveNueva2026!x' })).rejects.toMatchObject({ code: 'ERR-ADM11-ROLE-NOT-AUTHORIZED' });
  });
});

describe('CreateRootCredentialUseCase: cuerpo', () => {
  it('rechaza cuerpo no objeto y propiedad extra antes de tocar la base', async () => {
    const { deps, credentials } = setup();
    const create = (body: unknown) => new CreateRootCredentialUseCase(deps).execute({ adminId: ROOT_ID, origin: 'GOOGLE', body });
    await expect(create(null)).rejects.toMatchObject(schemaError('body'));
    await expect(create({ username: 'raiz3203', role: 'SUPER_ADMIN' })).rejects.toMatchObject(schemaError('body'));
    expect(await credentials()).toEqual([]);
  });
  it('quien no es raíz con sesión de Google no crea la credencial raíz', async () => {
    const { deps, anchorRoot, credentials } = setup();
    await anchorRoot();
    await expect(new CreateRootCredentialUseCase(deps).execute({ adminId: ROOT_ID, origin: 'PASSWORD', body: { username: 'raiz3203' } })).rejects.toMatchObject({ code: 'ERR-ADM11-ROLE-NOT-AUTHORIZED' });
    await expect(new CreateRootCredentialUseCase(deps).execute({ adminId: OTHER_ID, origin: 'GOOGLE', body: { username: 'raiz3203' } })).rejects.toMatchObject({ code: 'ERR-ADM11-ROLE-NOT-AUTHORIZED' });
    expect(await credentials()).toEqual([]);
  });
});

describe('SetPasswordAdminStatusUseCase: bordes', () => {
  it('cuenta inexistente: null (sigue el delegado de Google); a sí mismo: SELF-MODIFICATION; anonimizada: INVALID-TRANSITION; mismo estado: INVALID-TRANSITION', async () => {
    const { deps, anchorRoot, credential, run } = setup();
    await anchorRoot();
    const set = (adminId: string, to: 'ACTIVE' | 'DISABLED') => new SetPasswordAdminStatusUseCase(deps).execute({ actorAdminId: ROOT_ID, adminId, to });
    expect(await set(OTHER_ID, 'DISABLED')).toBeNull();
    await credential({ adminId: ROOT_ID, username: 'raiz3203', usernameLower: 'raiz3203', role: 'SUPER_ADMIN' });
    await expect(set(ROOT_ID, 'DISABLED')).rejects.toMatchObject({ code: 'ERR-ADM11-SELF-MODIFICATION-FORBIDDEN' });
    await credential({});
    await expect(set(OTHER_ID, 'ACTIVE')).rejects.toMatchObject({ code: 'ERR-ADM11-INVALID-TRANSITION' });
    await run((r) => r.adminCredentials.replacePassword(OTHER_ID, 'huella', { passwordHash: NO_PASSWORD_SENTINEL, mustChangePassword: false, passwordChangedAt: T0, updatedAt: T0 }));
    await expect(set(OTHER_ID, 'ACTIVE')).rejects.toMatchObject({ code: 'ERR-ADM11-INVALID-TRANSITION' });
    expect((await run((r) => r.adminCredentials.findByAdminId(OTHER_ID)))!.status).toBe('ACTIVE');
  });
});

describe('parseAdminProfileUpdate: rechazos', () => {
  const field = (body: unknown) => () => parseAdminProfileUpdate(body);
  const prefs = { language: 'es', timeZone: null, notifyPendingRegistrations: true, notifyOpenDisputes: false };
  it('cuerpo no objeto, vacío o con propiedad extra', () => {
    expect(field(null)).toThrow(expect.objectContaining(schemaError('body')));
    expect(field({})).toThrow(expect.objectContaining(schemaError('body')));
    expect(field({ displayName: 'Ana', otro: 1 })).toThrow(expect.objectContaining(schemaError('body')));
  });
  it('displayName que no es texto, vacío tras recortar, demasiado largo o con símbolos < >', () => {
    expect(field({ displayName: 5 })).toThrow(expect.objectContaining(schemaError('displayName')));
    expect(field({ displayName: '   ' })).toThrow(expect.objectContaining(schemaError('displayName')));
    expect(field({ displayName: 'x'.repeat(61) })).toThrow(expect.objectContaining(schemaError('displayName')));
    expect(field({ displayName: '<b>Ana</b>' })).toThrow(expect.objectContaining(schemaError('displayName')));
  });
  it('displayName null borra y un nombre válido se recorta', () => {
    expect(parseAdminProfileUpdate({ displayName: null })).toEqual({ displayName: null });
    expect(parseAdminProfileUpdate({ displayName: '  Ana Gómez  ' })).toEqual({ displayName: 'Ana Gómez' });
  });
  it('preferences: no objeto, propiedad extra, incompleto, idioma, zona y booleanos inválidos', () => {
    expect(field({ preferences: 'x' })).toThrow(expect.objectContaining(schemaError('preferences')));
    expect(field({ preferences: { ...prefs, extra: 1 } })).toThrow(expect.objectContaining(schemaError('preferences')));
    expect(field({ preferences: { language: 'es' } })).toThrow(expect.objectContaining({ code: 'ERR-SCHEMA-VALIDATION-FAILED' }));
    expect(field({ preferences: { ...prefs, language: 'en' } })).toThrow(expect.objectContaining(schemaError('language')));
    expect(field({ preferences: { ...prefs, timeZone: 'Marte/Olimpo' } })).toThrow(expect.objectContaining(schemaError('timeZone')));
    expect(field({ preferences: { ...prefs, notifyPendingRegistrations: 'si' } })).toThrow(expect.objectContaining(schemaError('notifyPendingRegistrations')));
    expect(field({ preferences: { ...prefs, notifyOpenDisputes: 1 } })).toThrow(expect.objectContaining(schemaError('notifyOpenDisputes')));
  });
  it('preferences válidas con zona IANA se devuelven tal cual', () => {
    expect(parseAdminProfileUpdate({ preferences: { ...prefs, timeZone: 'America/Bogota' } })).toEqual({ preferences: { language: 'es', timeZone: 'America/Bogota', notifyPendingRegistrations: true, notifyOpenDisputes: false } });
  });
});
