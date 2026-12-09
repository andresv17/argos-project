/**
 * 018 (H-S4-02, decision de Neo iter 132): scrypt N=2^15 (Constitucion) y re-hash al iniciar sesion de los hashes con N menor.
 * Un hash antiguo N=16384 sigue verificando; tras un login correcto se guarda con N=32768; un login fallido no lo toca.
 *
 * @implements INV-AUTH-003, REQ-SEC18-003
 */
import { afterEach, describe, expect, it } from 'vitest';
import { LoginUseCase } from '../../src/application/use-cases/auth-use-cases.ts';
import { ScryptPasswordHasherAdapter } from '../../src/infrastructure/adapters/scrypt-password-hasher.adapter.ts';
import { createScryptApi, type ScryptApi } from './exploits/security-harness.ts';

let api: ScryptApi | undefined;
afterEach(() => {
  api = undefined;
});

describe('H-S4-02: rehash-on-login a N=32768', () => {
  it('un hash N=16384 verifica, y tras un login correcto queda guardado con N=32768 (el fallido no lo cambia)', async () => {
    api = await createScryptApi();
    const password = 'Sofia2026x!';
    await api.call('POST', '/api/auth/register', { birthDate: '1990-05-20', email: 'u1@ejemplo.test', adultDeclaration: true, termsAccepted: true, username: 'sofia', password, confirmPassword: password, displayName: 'Sofía' });
    await api.activate('sofia');
    const legacy = await new ScryptPasswordHasherAdapter({ N: 16384, r: 8, p: 1 }).hash(password);
    const storedHash = async (): Promise<string> => api!.deps.uow.runInTransaction(async (repositories) => (await repositories.users.findByUsername('sofia'))!.passwordHash!);
    await api.deps.uow.runInTransaction(async (repositories) => {
      const user = (await repositories.users.findByUsername('sofia'))!;
      await repositories.users.update({ ...user, passwordHash: legacy });
    });
    const login = new LoginUseCase({ ...api.deps, hasher: new ScryptPasswordHasherAdapter() });

    await expect(login.execute({ username: 'sofia', password: 'Equivocada2026!' })).rejects.toMatchObject({ code: 'ERR-AUTH-INVALID-CREDENTIALS' });
    expect((await storedHash()).startsWith('scrypt$16384$')).toBe(true);

    await login.execute({ username: 'sofia', password });
    const upgraded = await storedHash();
    expect(upgraded.startsWith('scrypt$32768$8$1$')).toBe(true);
    expect(upgraded).not.toBe(legacy);
    await login.execute({ username: 'sofia', password }); // sigue entrando con el hash nuevo
    expect((await storedHash())).toBe(upgraded); // y ya no se regenera
  });
});
