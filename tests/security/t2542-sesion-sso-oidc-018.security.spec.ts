import { exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { assertPasswordCompliant } from '../../src/domain/auth/password-policy.ts';
import { CryptoSecureTokenAdapter } from '../../src/infrastructure/adapters/crypto-secure-token.adapter.ts';
import { DEFAULT_SCRYPT_PARAMETERS, ScryptPasswordHasherAdapter } from '../../src/infrastructure/adapters/scrypt-password-hasher.adapter.ts';
import { createGoogleOidcClient, GoogleOidcError } from '../../src/infrastructure/http/google-oidc-verify.ts';
import { createOidcVerifier } from '../../src/infrastructure/http/oidc-verify.ts';
import { PROD_SCENE, loadAppConfigActivated as loadAppConfig } from '../fixtures/scene-config-fixtures.ts';

/**
 * T2542 (018, Bloque B, B4; `/seraph` con `/trinity`; REQ-SEC18-003): sesion/SSO/OIDC (`iss`, `aud`, firma, expiracion, `alg`), hashing de contrasenas, entropia del token de sesion y
 * defaults de cookie. JWKS efimero y `fetch` inyectado (ninguna red ni credencial). La cobertura funcional de OIDC ya existe (`t1114-google-oidc-verify-008`, `oidc-verify`): aqui solo se
 * AGREGAN los casos de abuso que faltaban (token sin `exp`, confusion de algoritmo con la clave publica, `nbf` futuro, `aud` en arreglo ajeno, `kid` desconocido). Solo local.
 *
 * @implements REQ-SEC18-003, REQ-SEC-007, REQ-SSO8-001, INV-AUTH-003, INV-AUTH2-001
 */

const AUDIENCE = 'https://argos.test/internal/maintenance';
const ISSUER = 'https://accounts.google.com';
const KID = 'k1';
let privateKey: CryptoKey;
let publicJwk: JWK;
let jwks: { keys: JWK[] };

beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  privateKey = pair.privateKey;
  publicJwk = { ...(await exportJWK(pair.publicKey)), kid: KID, alg: 'RS256', use: 'sig' };
  jwks = { keys: [publicJwk] };
});

const base = (): SignJWT => new SignJWT({ email: 'sched@argos.example', email_verified: true }).setProtectedHeader({ alg: 'RS256', kid: KID }).setIssuer(ISSUER).setAudience(AUDIENCE).setSubject('sub-1').setIssuedAt();

describe('T2542 [REQ-SEC18-003] verificador OIDC de rutas internas (`/internal/maintenance`, `/internal/scene-worker`)', () => {
  const verify = () => createOidcVerifier({ audience: AUDIENCE, jwks });

  it('acepta un token valido (linea base de la bateria)', async () => {
    await expect(verify()(await base().setExpirationTime('5m').sign(privateKey))).resolves.toEqual({ email: 'sched@argos.example', sub: 'sub-1' });
  });

  it('rechaza: `alg: none`, HS256 firmado con la clave PUBLICA como secreto (confusion de algoritmo), `nbf` futuro, `aud` en arreglo sin la audiencia, `kid` desconocido y firma truncada', async () => {
    const good = await base().setExpirationTime('5m').sign(privateKey);
    const [h, p] = good.split('.') as [string, string];
    const none = `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${p}.`;
    const hs = await new SignJWT({ email: 'sched@argos.example', email_verified: true }).setProtectedHeader({ alg: 'HS256', kid: KID }).setIssuer(ISSUER).setAudience(AUDIENCE).setSubject('s').setExpirationTime('5m').sign(new TextEncoder().encode(JSON.stringify(publicJwk)));
    const future = await base().setNotBefore(Math.floor(Date.now() / 1000) + 3600).setExpirationTime('2h').sign(privateKey);
    const otherAud = await new SignJWT({ email: 'sched@argos.example', email_verified: true }).setProtectedHeader({ alg: 'RS256', kid: KID }).setIssuer(ISSUER).setAudience(['https://otro.test', 'https://tercero.test']).setSubject('s').setExpirationTime('5m').sign(privateKey);
    const unknownKid = await new SignJWT({ email: 'sched@argos.example', email_verified: true }).setProtectedHeader({ alg: 'RS256', kid: 'otra' }).setIssuer(ISSUER).setAudience(AUDIENCE).setSubject('s').setExpirationTime('5m').sign(privateKey);
    const truncated = `${h}.${p}.${good.split('.')[2]!.slice(0, 20)}`;
    const codes: Record<string, string | undefined> = {};
    for (const [label, token] of Object.entries({ none, hs256: hs, nbfFuturo: future, audAjena: otherAud, kidDesconocido: unknownKid, truncado: truncated })) {
      codes[label] = await verify()(token).then(() => 'ACEPTADO', (e: { code?: string }) => e.code);
    }
    expect(codes).toEqual({ none: 'ERR_JOSE_ALG_NOT_ALLOWED', hs256: 'ERR_JOSE_ALG_NOT_ALLOWED', nbfFuturo: 'ERR_JWT_CLAIM_VALIDATION_FAILED', audAjena: 'ERR_JWT_CLAIM_VALIDATION_FAILED', kidDesconocido: 'ERR_JWKS_NO_MATCHING_KEY', truncado: 'ERR_JWS_SIGNATURE_VERIFICATION_FAILED' });
  });

  // H-S4-01 (BAJA, CWE-613/CWE-345; OIDC Core 3.1.3.7 regla 9, RFC 7519 4.1.4): `createOidcVerifier` NO exige el claim `exp` (`requiredClaims` ausente, a diferencia de
  // `createGoogleOidcClient`): un token firmado y sin `exp` no caduca nunca. Google siempre lo emite, por eso es BAJA (defensa en profundidad), pero la politica declarada es fail-closed.
  it('[H-S4-01] rechaza un token firmado por el JWKS correcto que NO trae `exp` (un token sin caducidad no debe aceptarse)', async () => {
    const noExp = await base().sign(privateKey);
    const outcome = await createOidcVerifier({ audience: AUDIENCE, jwks })(noExp).then(() => 'ACEPTADO', (e: { code?: string }) => e.code);
    expect(outcome).toBe('ERR_JWT_CLAIM_VALIDATION_FAILED');
  });
});

describe('T2542 [REQ-SEC18-003] cliente OIDC de acceso con Google (008): abusos adicionales', () => {
  const CLIENT_ID = 'argos.apps.googleusercontent.com';
  const NONCE = 'N'.repeat(43);
  const client = (overrides: { sign: () => Promise<string> }) =>
    overrides.sign().then((idToken) =>
      createGoogleOidcClient({
        clientId: CLIENT_ID,
        clientSecret: 'secreto-de-prueba',
        redirectUri: 'https://argos.test/api/auth/google/callback',
        jwks,
        fetch: async () => new Response(JSON.stringify({ id_token: idToken }), { status: 200 }),
      }),
    );
  const claims = (extra: Record<string, unknown> = {}) => new SignJWT({ nonce: NONCE, email: 'p@example.test', email_verified: true, ...extra }).setProtectedHeader({ alg: 'RS256', kid: KID }).setIssuer(ISSUER).setAudience(CLIENT_ID).setSubject('sub-9').setIssuedAt();
  const run = async (sign: () => Promise<string>): Promise<unknown> => (await client({ sign })).complete({ code: 'c', codeVerifier: 'v'.repeat(43), nonce: NONCE });

  it('rechaza uniformemente: sin `exp`, `aud` ajena, `email_verified` como CADENA "true", nonce ausente, `nbf` futuro, HS256 con la clave publica como secreto; y acepta el valido', async () => {
    await expect(run(() => claims().setExpirationTime('5m').sign(privateKey))).resolves.toEqual({ sub: 'sub-9', email: 'p@example.test' });
    const cases: Record<string, () => Promise<string>> = {
      sinExp: () => claims().sign(privateKey),
      audAjena: () => new SignJWT({ nonce: NONCE, email: 'p@example.test', email_verified: true }).setProtectedHeader({ alg: 'RS256', kid: KID }).setIssuer(ISSUER).setAudience('otro-cliente').setSubject('s').setExpirationTime('5m').sign(privateKey),
      emailVerifiedCadena: () => claims({ email_verified: 'true' }).setExpirationTime('5m').sign(privateKey),
      sinNonce: () => claims({ nonce: undefined }).setExpirationTime('5m').sign(privateKey),
      nbfFuturo: () => claims().setNotBefore(Math.floor(Date.now() / 1000) + 3600).setExpirationTime('2h').sign(privateKey),
      hs256: () => new SignJWT({ nonce: NONCE, email: 'p@example.test', email_verified: true }).setProtectedHeader({ alg: 'HS256', kid: KID }).setIssuer(ISSUER).setAudience(CLIENT_ID).setSubject('s').setExpirationTime('5m').sign(new TextEncoder().encode(JSON.stringify(publicJwk))),
    };
    for (const [label, sign] of Object.entries(cases)) {
      const error = await run(sign).then(() => null, (e: unknown) => e);
      expect([label, error instanceof GoogleOidcError]).toEqual([label, true]);
      expect([label, (error as Error).message]).toEqual([label, 'El acceso con Google no pudo completarse.']);
    }
  });
});

describe('T2542 [REQ-SEC18-003] token de sesion y hashing de contrasenas', () => {
  it('el token de sesion real (`CryptoSecureTokenAdapter`) son 32 bytes CSPRNG en base64url (43 caracteres) y 2000 emisiones no repiten', () => {
    const adapter = new CryptoSecureTokenAdapter();
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i += 1) {
      const t = adapter.nextSessionToken();
      expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
      seen.add(t);
    }
    expect(seen.size).toBe(2000);
  });

  it('scrypt: sal aleatoria de 16 bytes por contrasena, formato versionado, verificacion correcta/incorrecta y un hash con N sobre el tope devuelve false sin lanzar (anti-DoS)', async () => {
    const hasher = new ScryptPasswordHasherAdapter();
    const a = await hasher.hash('Clave2026!segura');
    const b = await hasher.hash('Clave2026!segura');
    expect(a).not.toBe(b);
    expect(a).toMatch(/^scrypt\$32768\$8\$1\$/);
    expect(await hasher.verify('Clave2026!segura', a)).toBe(true);
    expect(await hasher.verify('Clave2026!segurb', a)).toBe(false);
    const huge = a.replace('scrypt$32768$8$1$', 'scrypt$1048576$8$1$');
    expect(await hasher.verify('Clave2026!segura', huge)).toBe(false);
  });

  // H-S4-02 (MEDIA, CWE-916, ASVS 4.0.3 V2.4.4 / OWASP Password Storage Cheat Sheet): scrypt con N=2^14, r=8, p=1 esta POR DEBAJO de los minimos de OWASP (N=2^17,r=8,p=1 o sus
  // equivalentes N=2^16/p=2, 2^15/p=3, 2^14/p=5, 2^13/p=10). Criterio verificable: N*p >= 2^17 con r >= 8. Remediar exige re-hash al iniciar sesion (los hashes viejos siguen verificando).
  // Decision de Neo (Nivel 2, iter 132): N=2^15 segun la Constitucion (NO 2^17); se fijan los parametros exactos y el re-hash de hashes antiguos.
  it('[H-S4-02] los parametros por defecto de scrypt son los de la Constitucion (N=32768, r=8, p=1) y los hashes N=16384 se marcan para re-hash', async () => {
    expect(DEFAULT_SCRYPT_PARAMETERS).toEqual({ N: 32768, r: 8, p: 1 });
    const hasher = new ScryptPasswordHasherAdapter();
    const old = await new ScryptPasswordHasherAdapter({ N: 16384, r: 8, p: 1 }).hash('Clave2026!segura');
    expect(old.startsWith('scrypt$16384$8$1$')).toBe(true);
    expect(await hasher.verify('Clave2026!segura', old)).toBe(true);
    expect([hasher.needsRehash(old), hasher.needsRehash(await hasher.hash('x')), hasher.needsRehash('!no-password!')]).toEqual([true, false, false]);
  });

  // H-S4-03 (BAJA, CWE-521, ASVS 4.0.3 V2.1.7): la politica solo exige composicion (10-128, mayuscula, digito, simbolo); NO consulta contrasenas comunes/filtradas. `Password123!` cumple
  // la composicion y esta en todas las listas de diccionario. (ASVS V2.1.9 desaconseja ademas las reglas de composicion: INFO, decision de producto.)
  it('[H-S4-03] rechaza contrasenas triviales de diccionario que cumplen la composicion (Password123!, Qwerty12345!, Welcome2026!)', () => {
    const outcomes = ['Password123!', 'Qwerty12345!', 'Welcome2026!'].map((weak) => {
      try {
        assertPasswordCompliant(weak);
        return `${weak}: ACEPTADA`;
      } catch (error) {
        return `${weak}: ${(error as { code?: string }).code}`;
      }
    });
    expect(outcomes).toEqual(['Password123!: ERR-AUTH-WEAK-PASSWORD', 'Qwerty12345!: ERR-AUTH-WEAK-PASSWORD', 'Welcome2026!: ERR-AUTH-WEAK-PASSWORD']);
  });
});

describe('T2542 [REQ-SEC18-003] defaults de cookie y de entorno', () => {
  const PROD = { NODE_ENV: 'production', ARGOS_ADMIN_EMAILS: 'admin.raiz@example.test', ARGOS_AUDIT_HMAC_SECRET: '1f'.repeat(32), ARGOS_MEDIA_DRIVER: 'gcs', ARGOS_MEDIA_BUCKET: 'argos-test-media', ARGOS_ORIGIN_VERIFY_SECRET: 'ab'.repeat(32), ...PROD_SCENE };

  it('con COOKIE_SECURE=true la configuracion de produccion arranca con cookieSecure=true', () => {
    expect(loadAppConfig({ ...PROD, COOKIE_SECURE: 'true' }).cookieSecure).toBe(true);
  });

  // H-S4-04 (MEDIA, CWE-614/CWE-1188, ASVS 4.0.3 V3.4.1): `COOKIE_SECURE` por defecto es 'false' y la configuracion de `NODE_ENV=production` lo ACEPTA. El despliegue actual lo fija en true
  // (deploy-argos.yml), pero un entorno que olvide la variable emitiria la cookie de sesion SIN `Secure` (fail-open). Debe ser fail-closed como el resto de secretos de produccion.
  it('[H-S4-04] NODE_ENV=production sin COOKIE_SECURE o con COOKIE_SECURE=false NO arranca (fail-closed); lo mismo en staging', () => {
    for (const env of ['production', 'staging']) {
      const withoutVar = () => loadAppConfig({ ...PROD, NODE_ENV: env, ...(env === 'staging' ? { ARGOS_DB_DRIVER: 'memory', ARGOS_SCENE_QUOTA_HMAC_SECRET: 'c3'.repeat(32) } : {}) });
      const explicitFalse = () => loadAppConfig({ ...PROD, NODE_ENV: env, COOKIE_SECURE: 'false', ...(env === 'staging' ? { ARGOS_DB_DRIVER: 'memory', ARGOS_SCENE_QUOTA_HMAC_SECRET: 'c3'.repeat(32) } : {}) });
      const outcome = (load: () => unknown): string => {
        try {
          load();
          return 'ARRANCA';
        } catch (error) {
          return (error as { variables?: string[] }).variables?.join(',') ?? 'otro-error';
        }
      };
      expect([env, outcome(withoutVar), outcome(explicitFalse)]).toEqual([env, 'COOKIE_SECURE', 'COOKIE_SECURE']);
    }
  });
});
