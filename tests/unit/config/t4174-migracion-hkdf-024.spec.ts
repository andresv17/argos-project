import { describe, expect, it } from 'vitest';
import { hashSuppressedAddress, signUnsubscribeToken, verifyUnsubscribeToken } from '../../../src/domain/email/unsubscribe-token.ts';
import { hashInviteEmail } from '../../../src/domain/invitations/email-invitation.ts';
import { phoneHmac } from '../../../src/domain/emergency/phone-hmac.ts';
import { matchesEmailHash, previousInviteKeyOf } from '../../../src/application/use-cases/invite-key.ts';
import { AesGcmInviteEmailCipher } from '../../../src/infrastructure/adapters/aes-gcm-invite-email-cipher.adapter.ts';
import { loadEmailListsConfig } from '../../../src/infrastructure/config/email-lists-config.ts';
import { loadEmergencyServices } from '../../../src/infrastructure/config/emergency-config.ts';
import { loadInviteEmailEncConfig } from '../../../src/infrastructure/config/invite-email-enc-config.ts';
import { loadInviteHmacConfig } from '../../../src/infrastructure/config/invite-hmac-config.ts';
import { LEGACY_SECRET_ENVS, MIGRATION_WINDOW_OPEN, assertLegacySecretsPresent, derivedKeyring, loadMasterKeyConfig, missingLegacySecrets } from '../../../src/infrastructure/config/master-key.ts';
import { RegistrationTicketCodec } from '../../../src/infrastructure/http/registration-ticket.ts';
import { afterEach } from 'vitest';
import type { EmailInvitationRecord, EmailInvitationRepositoryPort } from '../../../src/application/ports/email-invitation.port.ts';
import { addDaysIso, hashInviteToken } from '../../../src/domain/invitations/email-invitation.ts';
import { memoryEmailInvitationRepository } from '../../../src/infrastructure/persistence/memory/in-memory-email-invitation-repository.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase, type SqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { sqliteEmailInvitationRepository } from '../../../src/infrastructure/persistence/sqlite/sqlite-email-invitation-repository.ts';

/**
 * T4174 (024, Bloque O; `/keymaker`): migración gradual a claves derivadas por HKDF: la vigente es la derivada, el legado pasa a `_PREV` (doble verificación y búsqueda `IN (h_nueva, h_prev)`),
 * una dirección suprimida sigue suprimida (EDGE-024-018) y MEDIA-2: independencia por propósitos derivados distintos.
 *
 * @implements REQ-SEC24-002, EDGE-024-018, INV-024-006
 */
const MASTER = loadMasterKeyConfig({ emailConnected: false }, { NODE_ENV: 'production', ARGOS_MASTER_KEY: Buffer.alloc(32, 5).toString('base64url') });
const AUDIT = 'a'.repeat(64);
const LEGACY_UNSUB = 'u'.repeat(40);
const LEGACY_SUPP = 's'.repeat(40);
const LEGACY_INVITE = 'i'.repeat(40);
const LEGACY_ENC = 'e'.repeat(32).split('').map((c) => c.charCodeAt(0).toString(16)).join('');
const PROD = { NODE_ENV: 'production' } as const;

describe('T4174 baja y supresión: vigente derivada, legado en _PREV [MEDIA-2, EDGE-024-018]', () => {
  const env = { ...PROD, ARGOS_UNSUBSCRIBE_HMAC_SECRET: LEGACY_UNSUB, ARGOS_SUPPRESSION_HMAC_SECRET: LEGACY_SUPP };
  const lists = loadEmailListsConfig({ emailConnected: true, auditSecret: AUDIT, inviteSecret: 'x'.repeat(40), master: MASTER }, env);
  it('la vigente sale del maestro con propósitos distintos y versión etiquetada; el legado es la anterior [EDGE-024-018] [SC-024-013]', () => {
    expect(lists.unsubscribeKey.secret).toBe(derivedKeyring(MASTER, 'unsubscribe').current.hex);
    expect(lists.suppressionKey.secret).toBe(derivedKeyring(MASTER, 'suppression').current.hex);
    expect(lists.unsubscribeKey.secret).not.toBe(lists.suppressionKey.secret);
    expect(lists.unsubscribeKey.version).toBe(1001);
    expect(lists.previousUnsubscribeKey).toEqual({ secret: LEGACY_UNSUB, version: 1 });
    expect(lists.previousSuppressionKey).toEqual({ secret: LEGACY_SUPP, version: 1 });
  });
  it('un token de baja firmado con el legado sigue valiendo y los nuevos se firman con la derivada', () => {
    const old = signUnsubscribeToken({ secret: LEGACY_UNSUB, version: 1 }, 'user-1', 'NOVEDADES');
    expect(verifyUnsubscribeToken(lists.unsubscribeKey, old, lists.previousUnsubscribeKey)).toEqual({ userId: 'user-1', topic: 'NOVEDADES' });
    expect(verifyUnsubscribeToken(lists.unsubscribeKey, old, null)).toBeNull();
    const fresh = signUnsubscribeToken(lists.unsubscribeKey, 'user-1', 'NOVEDADES');
    expect(verifyUnsubscribeToken(lists.unsubscribeKey, fresh, lists.previousUnsubscribeKey)?.userId).toBe('user-1');
  });
  it('una dirección suprimida con la clave legada se encuentra con h_prev (sigue suprimida) y su hash difiere del vigente [REQ-SEC24-002]', () => {
    const address = 'rebote@ejemplo.com';
    const stored = hashSuppressedAddress({ secret: LEGACY_SUPP, version: 1 }, address);
    expect(hashSuppressedAddress(lists.suppressionKey, address)).not.toBe(stored);
    expect(hashSuppressedAddress(lists.previousSuppressionKey!, address)).toBe(stored);
  });
  it('en produccion el legado puede faltar (ya no hay _PREV) y fuera de produccion rige la constante de desarrollo como _PREV', () => {
    const none = loadEmailListsConfig({ emailConnected: true, auditSecret: AUDIT, inviteSecret: 'x'.repeat(40), master: MASTER }, PROD);
    expect(none.previousUnsubscribeKey).toBeNull();
    const dev = loadEmailListsConfig({ emailConnected: false, auditSecret: AUDIT, inviteSecret: 'x'.repeat(40), master: MASTER }, { NODE_ENV: 'development' });
    expect(dev.previousUnsubscribeKey?.secret).toContain('development-only-unsubscribe');
  });
  it('una version legada igual a la etiquetada vigente (1001) se rechaza para baja y supresion (BAJA-4)', () => {
    const base = { ...PROD, ARGOS_UNSUBSCRIBE_HMAC_SECRET: LEGACY_UNSUB, ARGOS_SUPPRESSION_HMAC_SECRET: LEGACY_SUPP };
    const opts = { emailConnected: true, auditSecret: AUDIT, inviteSecret: 'x'.repeat(40), master: MASTER } as const;
    expect(() => loadEmailListsConfig(opts, { ...base, ARGOS_UNSUBSCRIBE_HMAC_VERSION: '1001' })).toThrow(/ARGOS_UNSUBSCRIBE_HMAC_VERSION inválida: distinta de la versión derivada vigente/);
    expect(() => loadEmailListsConfig(opts, { ...base, ARGOS_SUPPRESSION_HMAC_VERSION: '1001' })).toThrow(/ARGOS_SUPPRESSION_HMAC_VERSION inválida: distinta de la versión derivada vigente/);
    expect(loadEmailListsConfig(opts, { ...base, ARGOS_UNSUBSCRIBE_HMAC_VERSION: '1002' }).previousUnsubscribeKey?.version).toBe(1002);
  });
  it('sin maestra rigen las reglas anteriores (secretos de entorno obligatorios y distintos)', () => {
    expect(() => loadEmailListsConfig({ emailConnected: true, auditSecret: AUDIT, inviteSecret: 'x'.repeat(40) }, PROD)).toThrow(/ausente/);
  });
});

describe('T4174 invitaciones: hash IN (h_nueva, h_prev) y retiro que conserva la versión previa', () => {
  const invite = loadInviteHmacConfig({ emailConnected: true, auditSecret: AUDIT, master: MASTER }, { ...PROD, ARGOS_INVITE_HMAC_SECRET: LEGACY_INVITE });
  const deps = { inviteHmac: invite };
  it('vigente derivada (versión 1001) y legado como previous; una fila firmada con cada una coincide y otra versión no', () => {
    expect(invite.secret).toBe(derivedKeyring(MASTER, 'invite').current.hex);
    expect(invite.version).toBe(1001);
    expect(previousInviteKeyOf(deps)).toEqual({ secret: LEGACY_INVITE, version: 1 });
    const email = 'lucia@ejemplo.com';
    expect(matchesEmailHash(deps, { emailHash: hashInviteEmail(email, invite.secret, 1001), emailHashVersion: 1001 }, email)).toBe(true);
    expect(matchesEmailHash(deps, { emailHash: hashInviteEmail(email, LEGACY_INVITE, 1), emailHashVersion: 1 }, email)).toBe(true);
    expect(matchesEmailHash(deps, { emailHash: hashInviteEmail(email, LEGACY_INVITE, 1), emailHashVersion: 1 }, 'otra@ejemplo.com')).toBe(false);
    expect(matchesEmailHash(deps, { emailHash: hashInviteEmail(email, LEGACY_INVITE, 7), emailHashVersion: 7 }, email)).toBe(false);
  });
  it('sin la clave previa una fila legada ya no coincide (el legado se retira solo tras la purga)', () => {
    const email = 'lucia@ejemplo.com';
    const withoutPrevious = { inviteHmac: { secret: invite.secret, version: invite.version } };
    expect(matchesEmailHash(withoutPrevious, { emailHash: hashInviteEmail(email, LEGACY_INVITE, 1), emailHashVersion: 1 }, email)).toBe(false);
  });
  const NOW = '2026-12-14T12:00:00.000Z';
  const row = (id: string, version: number): EmailInvitationRecord => ({ id, inviterUserId: 'user-1', emailHash: hashInviteEmail('lucia@ejemplo.com', LEGACY_INVITE, version), emailHashVersion: version, tokenHash: hashInviteToken(id), expiresAt: addDaysIso(NOW, 7), status: 'PENDING', contextKind: null, contextRef: null, contextRole: null, createdAt: NOW, lastSentAt: NOW, resendCount: 0, consumedAt: null, consumedByUserId: null });
  let db: SqliteDatabase | null = null;
  afterEach(() => {
    db?.close();
    db = null;
  });
  const engines: ReadonlyArray<readonly [string, () => EmailInvitationRepositoryPort]> = [
    ['memoria', () => memoryEmailInvitationRepository({})],
    ['sqlite', () => sqliteEmailInvitationRepository((db = openSqliteDatabase(IN_MEMORY_DATABASE)))],
  ];
  it.each(engines)('retireOtherKeyVersions con keepVersion conserva las PENDING de la version previa y retira las demas (%s)', async (_name, make) => {
    const repo = make();
    const sealed = { ciphertext: new Uint8Array(40).fill(9), keyVersion: 1 };
    for (const [id, version] of [['nueva', 1001], ['previa', 1], ['ajena', 7]] as const) await repo.insert(row(id, version), sealed);
    expect(await repo.retireOtherKeyVersions(1001, 1)).toBe(1);
    expect((await repo.findActiveByInviterAndEmail('user-1', hashInviteEmail('lucia@ejemplo.com', LEGACY_INVITE, 7), NOW))).toBeNull();
    expect((await repo.findActiveByInviterAndEmail('user-1', hashInviteEmail('lucia@ejemplo.com', LEGACY_INVITE, 1), NOW))?.id).toBe('previa');
    expect(await repo.retireOtherKeyVersions(1001)).toBe(1);
  });
});

describe('T4174 cifrado del correo pendiente: propósito propio y doble lectura por versión', () => {
  it('la vigente es la derivada `invite-email-enc` (≠ propósitos HMAC) y lo cifrado con el legado se abre y queda stale', () => {
    const legacy = loadInviteEmailEncConfig({ emailConnected: true, forbiddenSecrets: [] }, { ...PROD, ARGOS_INVITE_EMAIL_ENC_KEY: LEGACY_ENC });
    const migrated = loadInviteEmailEncConfig({ emailConnected: true, forbiddenSecrets: [], master: MASTER }, { ...PROD, ARGOS_INVITE_EMAIL_ENC_KEY: LEGACY_ENC });
    expect(migrated?.current.version).toBe(1001);
    expect(Buffer.from(migrated!.current.key).toString('hex')).toBe(derivedKeyring(MASTER, 'invite-email-enc').current.hex);
    for (const purpose of ['invite', 'unsubscribe', 'suppression', 'audit'] as const) expect(derivedKeyring(MASTER, purpose).current.hex).not.toBe(derivedKeyring(MASTER, 'invite-email-enc').current.hex);
    const context = { id: 'inv-1', inviterUserId: 'user-1' };
    const sealedOld = new AesGcmInviteEmailCipher(legacy!.current, null).seal('lucia@ejemplo.com', context);
    const cipher = new AesGcmInviteEmailCipher(migrated!.current, migrated!.previous);
    expect(cipher.open(sealedOld, context)).toEqual({ email: 'lucia@ejemplo.com', stale: true });
    const sealedNew = cipher.seal('lucia@ejemplo.com', context);
    expect(sealedNew.keyVersion).toBe(1001);
    expect(cipher.open(sealedNew, context)?.stale).toBe(false);
    expect(new AesGcmInviteEmailCipher(migrated!.current, null).open(sealedOld, context)).toBeNull();
  });
  it('en produccion con maestra la clave legada de cifrado puede faltar; con una legada de version colisionante se rechaza', () => {
    expect(loadInviteEmailEncConfig({ emailConnected: true, forbiddenSecrets: [], master: MASTER }, PROD)?.previous).toBeNull();
    expect(() => loadInviteEmailEncConfig({ emailConnected: true, forbiddenSecrets: [], master: MASTER }, { ...PROD, ARGOS_INVITE_EMAIL_ENC_KEY: LEGACY_ENC, ARGOS_INVITE_EMAIL_ENC_KEY_VERSION: '1001' })).toThrow(/distinta de la versión derivada/);
  });
});

describe('T4174 teléfono de la ficha QR: phone_hmac IN (h_nueva, h_prev)', () => {
  it('con maestra la vigente es la derivada `phone` y PHONE_HMAC_KEY pasa a previa; los hashes difieren', () => {
    const legacyKey = 'k'.repeat(40);
    const env = { PHONE_HMAC_KEY: legacyKey } as const;
    const services = loadEmergencyServices(env, 'https://tipi.pet', MASTER);
    expect(services?.phoneHmacKey).toBe(derivedKeyring(MASTER, 'phone').current.hex);
    expect(services?.phoneHmacKeyPrevious).toBe(legacyKey);
    expect(phoneHmac(services!.phoneHmacKey, '+573001112233')).not.toBe(phoneHmac(legacyKey, '+573001112233'));
    expect(loadEmergencyServices(env, 'https://tipi.pet')?.phoneHmacKeyPrevious).toBeUndefined();
  });
});

describe('T4174 ticket de registro: derivada del maestro y legada durante 14 días', () => {
  const nowMs = Date.UTC(2026, 11, 14);
  const derived = derivedKeyring(MASTER, 'registration-ticket').current.bytes;
  it('un ticket emitido con la clave legada (sin maestra) sigue valiendo con la nueva; el nuevo no vale con la sola legada', () => {
    const legacyCodec = new RegistrationTicketCodec(AUDIT);
    const migrated = new RegistrationTicketCodec(AUDIT, derived);
    const old = legacyCodec.issue('user-1', nowMs);
    expect(migrated.verify(old, nowMs + 1000)?.userId).toBe('user-1');
    const fresh = migrated.issue('user-2', nowMs);
    expect(migrated.verify(fresh, nowMs + 1000)?.userId).toBe('user-2');
    expect(legacyCodec.verify(fresh, nowMs + 1000)).toBeNull();
  });
  it('manipular, vencer o cambiar de maestra invalida el ticket', () => {
    const migrated = new RegistrationTicketCodec(AUDIT, derived);
    const ticket = migrated.issue('user-1', nowMs);
    expect(migrated.verify(`${ticket}x`, nowMs)).toBeNull();
    expect(migrated.verify(ticket.replace('user-1', 'user-2'), nowMs)).toBeNull();
    expect(migrated.verify(ticket, nowMs + 15 * 24 * 3600 * 1000)).toBeNull();
    expect(new RegistrationTicketCodec('b'.repeat(64), Buffer.alloc(32, 9)).verify(ticket, nowMs)).toBeNull();
  });
});

describe('T4174 MEDIA-1: con la ventana ABIERTA se exigen las legadas junto a la maestra en producción (hoy cerrada, orden de Neo 2026-12-15)', () => {
  const full: Record<string, string> = { NODE_ENV: 'production', ARGOS_MASTER_KEY: 'x'.repeat(43), ...Object.fromEntries(LEGACY_SECRET_ENVS.map((name) => [name, 'valor-secreto-legado-no-imprimir'])) };
  it('cubre auditoría/ticket, baja, supresión, invitaciones, teléfono y cifrado', () => {
    expect([...LEGACY_SECRET_ENVS].sort()).toEqual(['ARGOS_AUDIT_HMAC_SECRET', 'ARGOS_INVITE_EMAIL_ENC_KEY', 'ARGOS_INVITE_HMAC_SECRET', 'ARGOS_SUPPRESSION_HMAC_SECRET', 'ARGOS_UNSUBSCRIBE_HMAC_SECRET', 'PHONE_HMAC_KEY']);
  });
  it('con todas presentes arranca; faltando o vacía cualquiera, falla cerrada y registra el motivo solo con nombres', () => {
    const reports: string[] = [];
    expect(assertLegacySecretsPresent(full, (m) => reports.push(m), true)).toBeUndefined();
    expect(reports).toHaveLength(0);
    for (const name of LEGACY_SECRET_ENVS) {
      for (const value of [undefined, '']) {
        const env = { ...full, [name]: value };
        const logged: string[] = [];
        expect(() => assertLegacySecretsPresent(env, (m) => logged.push(m), true), name).toThrow(new RegExp(name));
        expect(missingLegacySecrets(env, true)).toEqual([name]);
        expect(logged).toHaveLength(1);
        expect(logged[0]).toContain(name);
        expect(logged[0]).not.toContain('valor-secreto-legado-no-imprimir');
      }
    }
    expect(missingLegacySecrets({ NODE_ENV: 'production', ARGOS_MASTER_KEY: 'x' }, true)).toHaveLength(LEGACY_SECRET_ENVS.length);
  });
  it('la ventana está CERRADA por defecto: producción arranca solo con ARGOS_MASTER_KEY, sin exigir secretos legados', () => {
    expect(MIGRATION_WINDOW_OPEN).toBe(false);
    expect(missingLegacySecrets({ NODE_ENV: 'production', ARGOS_MASTER_KEY: 'x' })).toEqual([]);
    expect(assertLegacySecretsPresent({ NODE_ENV: 'production', ARGOS_MASTER_KEY: 'x' }, () => undefined)).toBeUndefined();
  });
  it('fuera de producción o con la ventana cerrada no exige nada (desarrollo y pruebas intactos)', () => {
    expect(missingLegacySecrets({ NODE_ENV: 'development' })).toEqual([]);
    expect(missingLegacySecrets({ NODE_ENV: 'test' })).toEqual([]);
    expect(missingLegacySecrets({ NODE_ENV: 'production' }, false)).toEqual([]);
    expect(assertLegacySecretsPresent({ NODE_ENV: 'production' }, () => undefined, false)).toBeUndefined();
  });
});
