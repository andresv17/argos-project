import { describe, expect, it } from 'vitest';
import { DeactivateUserUseCase } from '../../../src/application/use-cases/admin-user-deactivation-use-case.ts';

/**
 * T4205 (024, cobertura de ramas, `/keymaker`): ramas de la guarda de autobaja y última SUPER_ADMIN de la baja administrativa (REQ-USR24-003, H-2/H-3) con repositorios mínimos; sin cambiar la lógica.
 *
 * @implements REQ-USR24-003
 */
type Repos = Record<string, any>;
const NOW = '2026-12-14T12:00:00.000Z';
const ACTOR = { adminId: 'adm-1', role: 'SUPER_ADMIN' } as any;
const account = (over: Record<string, unknown> = {}): any => ({ id: 'u1', username: 'ana', email: 'ana@example.test', ...over });
const delegate = (over: Record<string, unknown> = {}): any => ({ adminId: 'd1', email: 'otra@example.test', status: 'ACTIVE', role: 'SUPER_ADMIN', providerSubject: null, ...over });
const repos = (over: Repos = {}, delegates: unknown[] = []): Repos => ({
  authIdentities: { listByUser: async () => [], findByEmail: async () => null },
  adminIdentities: { findById: async () => null, findBySubject: async () => null },
  adminDelegates: { lockForGuard: async () => undefined, countRows: async () => delegates.length, list: async () => delegates, replace: async () => true },
  adminSessions: { deleteByAdminId: async () => undefined },
  ...over,
});
const guard = (r: Repos, acc: any = account(), admin: { allowedEmails: string[] } | undefined = undefined) => {
  const useCase = new DeactivateUserUseCase({ admin, clock: { nowIsoTimestamp: () => NOW } } as any) as any;
  return useCase.assertNotSelfNorLastSuperAdmin(r, ACTOR, acc).then(() => 'ok', (error: { code?: string }) => error.code);
};

describe('T4205 guarda de baja administrativa: ramas', () => {
  it('identidad sin correo y correo local de otra cuenta no se agregan; sin raíz configurada pasa', async () => {
    const r = repos({ authIdentities: { listByUser: async () => [{ provider: 'GOOGLE', providerSubject: 's1' }], findByEmail: async () => ({ userId: 'otra' }) } });
    expect(await guard(r)).toBe('ok');
    expect(await guard(repos(), account({ email: null }))).toBe('ok');
    expect(await guard(repos(), account({ email: '' }))).toBe('ok');
  });

  it('identidad de administrador ajena a la persona actora suma su correo; la propia es autobaja', async () => {
    const identities = { listByUser: async () => [{ provider: 'GOOGLE', providerSubject: 's1', email: 'ana@example.test' }] };
    expect(await guard(repos({ authIdentities: { ...identities, findByEmail: async () => null }, adminIdentities: { findById: async () => ({ adminId: 'adm-1', email: 'yo@example.test' }), findBySubject: async () => ({ adminId: 'adm-9', email: 'ana@example.test' }) } }))).toBe('ok');
    expect(await guard(repos({ authIdentities: { ...identities, findByEmail: async () => null }, adminIdentities: { findById: async () => ({ adminId: 'adm-1', email: 'yo@example.test' }), findBySubject: async () => ({ adminId: 'adm-1', email: 'yo@example.test' }) } }))).toBe('ERR-USR24-LAST-SUPER-ADMIN');
    expect(await guard(repos({ adminIdentities: { findById: async () => ({ adminId: 'adm-1', email: 'ANA@example.test' }), findBySubject: async () => null } }))).toBe('ERR-USR24-LAST-SUPER-ADMIN');
  });

  it('la última SUPER_ADMIN se rechaza; con otra efectiva se permite y se retira su fila de delegado', async () => {
    const root = { allowedEmails: ['ana@example.test'] };
    expect(await guard(repos(), account(), root)).toBe('ERR-USR24-LAST-SUPER-ADMIN');
    const mine = delegate({ adminId: 'd-ana', email: 'ana@example.test' });
    expect(await guard(repos({}, [mine, delegate()]), account(), { allowedEmails: [] })).toBe('ok');
    expect(await guard(repos({}, [mine, delegate()]), account(), root)).toBe('ok');
  });

  it('delegados no vigentes, raíz, ajenos o con carrera perdida', async () => {
    const root = { allowedEmails: ['raiz@example.test'] };
    const others = [delegate({ adminId: 'x1', status: 'DISABLED' }), delegate({ adminId: 'x2', email: 'raiz@example.test' }), delegate({ adminId: 'x3' }), delegate({ adminId: 'x4', email: 'ana@example.test', status: 'INVITED' })];
    expect(await guard(repos({}, others), account(), root)).toBe('ok');
    const lost = repos({}, others);
    lost.adminDelegates.replace = async () => false;
    expect(await guard(lost, account(), root)).toBe('ERR-USR24-LAST-SUPER-ADMIN');
    const bySubject = delegate({ adminId: 'x5', email: 'z@example.test', providerSubject: 's1' });
    expect(await guard(repos({ authIdentities: { listByUser: async () => [{ provider: 'GOOGLE', providerSubject: 's1' }], findByEmail: async () => null } }, [bySubject, delegate()]), account(), root)).toBe('ok');
  });

  it('el cuerpo con confirmUsername que no es texto o es demasiado largo se rechaza', async () => {
    const useCase = new DeactivateUserUseCase({ clock: { nowIsoTimestamp: () => NOW } } as any);
    const code = (confirmUsername: unknown) => useCase.execute(ACTOR, '00000000-0000-4000-8000-000000000001', { confirm: true, confirmUsername, reason: 'x' }).then(() => 'ok', (error: { code?: string }) => error.code);
    expect(await code(5)).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(await code('a'.repeat(31))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
  });
});
