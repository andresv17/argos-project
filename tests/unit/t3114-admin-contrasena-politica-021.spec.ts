import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateTemporaryPassword, isValidAdminUsername, normalizeAdminUsername, parseAdminCredentialStatus, TEMPORARY_PASSWORD_LENGTH } from '../../src/domain/admin/admin-credential.ts';
import { isPasswordCompliant } from '../../src/domain/auth/password-policy.ts';
import { SequentialEntropy } from '../fixtures/google-fixtures.ts';
import { CryptoOneTimeTokenEntropyAdapter } from '../../src/infrastructure/adapters/crypto-one-time-token-entropy.adapter.ts';

/**
 * T3114 (021, Bloque O; INV-021-009, INV-021-010): el modulo de administracion IMPORTA hash, politica, bloqueo y limite por IP del portal sin declarar constantes propias; la temporal sale de la
 * entropia inyectada (CSPRNG en produccion), cumple la politica vigente y no usa `Math.random` ni `node:crypto` en el dominio.
 *
 * @implements INV-021-009, INV-021-010, REQ-ADM21-010
 */
const read = (path: string): string => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

describe('T3114 el acceso con contrasena del administrador reutiliza lo del portal de usuarios (INV-021-010)', () => {
  const useCases = read('src/application/use-cases/admin-credential-use-cases.ts');
  const routes = read('src/infrastructure/http/routes/admin-credential.routes.ts');
  const domain = read('src/domain/admin/admin-credential.ts');

  it('importa la politica, el bloqueo y el error generico de los modulos del portal y usa el hasher inyectado', () => {
    expect(useCases).toMatch(/from '\.\.\/\.\.\/domain\/auth\/password-policy\.ts'/);
    expect(useCases).toMatch(/from '\.\.\/\.\.\/domain\/auth\/auth-policies\.ts'/);
    expect(useCases).toMatch(/assertNotLockedOut/);
    expect(useCases).toMatch(/evaluateLoginAttempt/);
    expect(useCases).toMatch(/invalidCredentialsError/);
    expect(useCases).toMatch(/this\.deps\.hasher\.hash\(/);
    expect(useCases).toMatch(/this\.deps\.hasher\.verify\(/);
    expect(useCases).toMatch(/this\.deps\.dummyPasswordHash/); // verificacion ficticia anti-enumeracion
    expect(routes).toMatch(/from '\.\.\/login-rate-limit\.ts'/); // mismo limitador por IP del portal (LOGIN_IP_LIMIT)
  });

  it('no declara constantes propias de hash, politica, bloqueo ni limite por IP, ni toca node:crypto ni el reloj/azar del sistema', () => {
    for (const text of [useCases, routes, domain]) {
      expect(text).not.toMatch(/\b(?:const|let)\s+(?:MAX_FAILED_ATTEMPTS|LOCKOUT_WINDOW_MINUTES|LOGIN_IP_LIMIT|PASSWORD_MIN_LENGTH|PASSWORD_MAX_LENGTH|SCRYPT\w*|HASH_N|COST)\b/);
      expect(text).not.toMatch(/node:crypto|scrypt\b|createHash|Math\.random|Date\.now|new Date\(/);
      expect(text).not.toMatch(/process\.env/);
    }
    expect(domain).not.toMatch(/\bPASSWORD_MIN_LENGTH\s*=/);
  });

  it('la contrasena no se registra ni se audita: ninguna llamada de log/auditoria recibe contrasenas', () => {
    expect(useCases).not.toMatch(/console\.|\.log\(|structuredLog/);
    for (const match of useCases.matchAll(/adminAudit\.insert\(\{[^}]*\}\)/g)) expect(match[0]).not.toMatch(/password|Password/i);
    expect(useCases).not.toMatch(/metadata\s*:/);
  });
});

describe('T3114 contrasena temporal (INV-021-009)', () => {
  it('cumple SIEMPRE la politica vigente, tiene la longitud fija y no repite entre llamadas (entropia secuencial de prueba y CSPRNG real)', () => {
    const seen = new Set<string>();
    for (const entropy of [new SequentialEntropy(), new CryptoOneTimeTokenEntropyAdapter()]) {
      for (let i = 0; i < 200; i += 1) {
        const password = generateTemporaryPassword(entropy);
        expect(password).toHaveLength(TEMPORARY_PASSWORD_LENGTH);
        expect(isPasswordCompliant(password)).toBe(true);
        expect(password).not.toMatch(/[01OIl\s]/); // sin caracteres ambiguos ni espacios
        seen.add(password);
      }
    }
    expect(seen.size).toBeGreaterThan(390);
  });

  it('el usuario de administrador: 3..64 de [A-Za-z0-9._-], sin espacios ni @; normalizacion en minusculas y estado cerrado', () => {
    for (const ok of ['abc', 'Ana.Admin', 'a_b-c.9', 'x'.repeat(64)]) expect(isValidAdminUsername(ok)).toBe(true);
    for (const bad of ['ab', 'x'.repeat(65), 'con espacio', 'a@b.co', '', ' ana', 'ñandú', 7, null, undefined]) expect(isValidAdminUsername(bad)).toBe(false);
    expect(normalizeAdminUsername('  Ana.ADMIN ')).toBe('ana.admin');
    expect(parseAdminCredentialStatus('ACTIVE')).toBe('ACTIVE');
    expect(parseAdminCredentialStatus('active')).toBeNull();
    expect(parseAdminCredentialStatus('BORRADO')).toBeNull();
  });
});
