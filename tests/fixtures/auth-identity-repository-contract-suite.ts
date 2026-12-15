import { afterEach, describe, expect, it } from 'vitest';
import type { UserAccount } from '../../src/application/ports/repositories.port.ts';
import type { AuthIdentityRecord, OAuthFlowStateRecord } from '../../src/application/ports/auth-identity.port.ts';
import type { ContractSuiteOptions, UnitOfWorkFactory } from './repository-contract-suite.ts';
import { fixtures } from './application-harness.ts';
import { hashOneTimeToken } from '../../src/domain/auth/one-time-token.ts';

/**
 * Suite de contratos de los repositorios del acceso con Google (T1117; Feature 008, [GH:#16]; REQ-SSO8-001, REQ-SSO8-003, REQ-SSO8-004, REQ-VIN8-003, EDGE-008-023,
 * EDGE-008-036, H-8-04): `authIdentities`, `oauthFlows` y las operaciones de correo verificado de `users`. La ejecutan memoria, SQLite y PostgreSQL.
 * Cada prueba parte de una unidad de trabajo vacía.
 */
const account = (user: object, over: Partial<UserAccount> = {}): UserAccount => ({ ...user, email: null, preferredLanguage: 'es', timezone: 'America/Bogota', passwordHash: 'h-x', ...over }) as UserAccount;
const ANDRES = account(fixtures.users[0], { email: 'andres@example.test' });
const MARIA = account(fixtures.users[1], { email: 'ANDRES@example.test' });
const OTRO = account({ id: 'a0000000-0000-4000-8000-0000000000f3', username: 'otro', displayName: 'Otro', createdAt: '2026-11-01T00:00:00.000Z' }, { email: 'otro@example.test' });
const NOW = '2026-11-21T12:00:00.000Z';
const LATER = '2026-11-21T12:15:00.000Z';
const identity = (sub: string, userId: string): AuthIdentityRecord => ({ provider: 'GOOGLE', providerSubject: sub, userId, createdAt: NOW });
/** SHA-256 hex de 64 caracteres (la forma de `sessions.token_hash`). */
const ORIGIN_HASH = hashOneTimeToken('sesion-de-origen');
const hash = (n: string) => hashOneTimeToken(n.repeat(43));
const authorization = (n: string, over: Partial<OAuthFlowStateRecord> = {}): OAuthFlowStateRecord => ({
  tokenHash: hash(n), phase: 'AUTHORIZATION', intent: 'LOGIN', state: `state-${n}`, nonce: `nonce-${n}`, codeVerifier: `verifier-${n}`, userId: null,
  originSessionHash: null, pendingSubject: null, pendingEmail: null, createdAt: NOW, expiresAt: LATER, consumedAt: null, ...over,
});

async function rejects(promise: Promise<unknown>): Promise<boolean> {
  try {
    await promise;
  } catch {
    return true;
  }
  return false;
}

export function defineAuthIdentityRepositoryContractSuite(adapterName: string, createUnitOfWork: UnitOfWorkFactory, options: ContractSuiteOptions = {}): void {
  describe(`suite de contratos del acceso con Google (${adapterName})`, () => {
    if (options.dispose) afterEach(async () => options.dispose!());

    const prepare = async () => {
      const uow = await createUnitOfWork();
      await uow.runInTransaction(async (r) => {
        await r.users.insert(ANDRES);
        await r.users.insert({ ...MARIA, email: 'maria@example.test' });
        await r.users.insert(OTRO);
      });
      return uow;
    };

    it('[REQ-SSO8-001] insertIfAbsent inserta la identidad y la devuelve por (provider, sub) y por usuario; un sub desconocido da null', async () => {
      const uow = await prepare();
      const result = await uow.runInTransaction(async (r) => {
        const inserted = await r.authIdentities.insertIfAbsent(identity('sub-1', ANDRES.id));
        return [inserted, await r.authIdentities.findBySubject('GOOGLE', 'sub-1'), await r.authIdentities.findBySubject('GOOGLE', 'sub-2'), await r.authIdentities.listByUser(ANDRES.id), await r.authIdentities.listByUser(MARIA.id)];
      });
      expect(result).toEqual([true, identity('sub-1', ANDRES.id), null, [identity('sub-1', ANDRES.id)], []]);
    });

    it('[REQ-SSO8-001, EDGE-008-002] insertIfAbsent es atómico sobre (provider, sub): el segundo intento devuelve false y la identidad sigue siendo de la primera cuenta', async () => {
      const uow = await prepare();
      const result = await uow.runInTransaction(async (r) => {
        const first = await r.authIdentities.insertIfAbsent(identity('sub-1', ANDRES.id));
        const second = await r.authIdentities.insertIfAbsent(identity('sub-1', MARIA.id));
        return [first, second, await r.authIdentities.findBySubject('GOOGLE', 'sub-1')];
      });
      expect(result).toEqual([true, false, identity('sub-1', ANDRES.id)]);
    });

    it('[REQ-SSO8-001] una identidad de un usuario inexistente se rechaza (clave foránea)', async () => {
      const uow = await prepare();
      expect(await rejects(uow.runInTransaction((r) => r.authIdentities.insertIfAbsent(identity('sub-1', 'a0000000-0000-4000-8000-0000000000aa'))))).toBe(true);
    });

    it('[H-8-04] borrar la cuenta elimina sus identidades y sus estados del flujo, y countReferences los cuenta', async () => {
      const uow = await prepare();
      const before = await uow.runInTransaction(async (r) => {
        await r.authIdentities.insertIfAbsent(identity('sub-1', ANDRES.id));
        await r.oauthFlows.insert(authorization('a', { intent: 'LINK', userId: ANDRES.id, originSessionHash: ORIGIN_HASH }));
        await r.oauthFlows.insert(authorization('b'));
        return r.users.countReferences(ANDRES.id);
      });
      const baseline = await uow.runInTransaction((r) => r.users.countReferences(MARIA.id));
      expect([before, baseline]).toEqual([3, 1]);
      const after = await uow.runInTransaction(async (r) => {
        await r.users.delete(ANDRES.id);
        return [await r.users.countReferences(ANDRES.id), await r.authIdentities.findBySubject('GOOGLE', 'sub-1'), await r.oauthFlows.findByTokenHash(hash('a')), await r.oauthFlows.findByTokenHash(hash('b'))];
      });
      expect(after[0]).toBe(0);
      expect(after[1]).toBeNull();
      expect(after[2]).toBeNull();
      expect(after[3]).toEqual(authorization('b'));
    });

    it('[REQ-SSO8-004] el estado del flujo se guarda y se lee tal cual en las dos fases (AUTHORIZATION con PKCE, USERNAME con la identidad pendiente)', async () => {
      const uow = await prepare();
      const username = authorization('u', { phase: 'USERNAME', state: null, nonce: null, codeVerifier: null, pendingSubject: 'sub-9', pendingEmail: 'nuevo@example.test' });
      const link = authorization('l', { intent: 'LINK', userId: MARIA.id, originSessionHash: ORIGIN_HASH });
      const found = await uow.runInTransaction(async (r) => {
        await r.oauthFlows.insert(authorization('a'));
        await r.oauthFlows.insert(username);
        await r.oauthFlows.insert(link);
        return [await r.oauthFlows.findByTokenHash(hash('a')), await r.oauthFlows.findByTokenHash(hash('u')), await r.oauthFlows.findByTokenHash(hash('l')), await r.oauthFlows.findByTokenHash(hash('z'))];
      });
      expect(found).toEqual([authorization('a'), username, link, null]);
    });

    it('[REQ-SSO8-004] un identificador repetido o una fila con forma incoherente se rechazan', async () => {
      const uow = await prepare();
      await uow.runInTransaction((r) => r.oauthFlows.insert(authorization('a')));
      expect(await rejects(uow.runInTransaction((r) => r.oauthFlows.insert(authorization('a', { state: 'otro' }))))).toBe(true);
      expect(await rejects(uow.runInTransaction((r) => r.oauthFlows.insert(authorization('b', { state: null }))))).toBe(true);
      expect(await rejects(uow.runInTransaction((r) => r.oauthFlows.insert(authorization('c', { intent: 'LINK' }))))).toBe(true);
      // [REQ-VIN8-004] [INV-VIN8-005] LINK sin hash de la sesión de origen, hash en LOGIN o hash de longitud distinta de 64: la BD (y la memoria) los rechazan.
      expect(await rejects(uow.runInTransaction((r) => r.oauthFlows.insert(authorization('d', { intent: 'LINK', userId: ANDRES.id }))))).toBe(true);
      expect(await rejects(uow.runInTransaction((r) => r.oauthFlows.insert(authorization('e', { originSessionHash: ORIGIN_HASH }))))).toBe(true);
      expect(await rejects(uow.runInTransaction((r) => r.oauthFlows.insert(authorization('f', { intent: 'LINK', userId: ANDRES.id, originSessionHash: 'corto' }))))).toBe(true);
    });

    it('[REQ-SSO8-004, SC-008-005] consume es un compare-and-set: el primero gana, el segundo (state reutilizado) recibe null y la fila queda marcada', async () => {
      const uow = await prepare();
      const result = await uow.runInTransaction(async (r) => {
        await r.oauthFlows.insert(authorization('a'));
        const first = await r.oauthFlows.consume(hash('a'), '2026-11-21T12:05:00.000Z', 'AUTHORIZATION');
        const second = await r.oauthFlows.consume(hash('a'), '2026-11-21T12:06:00.000Z', 'AUTHORIZATION');
        return [first, second, await r.oauthFlows.findByTokenHash(hash('a'))];
      });
      const consumed = authorization('a', { consumedAt: '2026-11-21T12:05:00.000Z' });
      expect(result).toEqual([consumed, null, consumed]);
    });

    it('[REQ-SSO8-004, EDGE-008-007] consume no usa una fila vencida (exactamente en expires_at ya no vale), de otra fase o inexistente, y no la marca', async () => {
      const uow = await prepare();
      const result = await uow.runInTransaction(async (r) => {
        await r.oauthFlows.insert(authorization('a'));
        const last = await r.oauthFlows.consume(hash('a'), '2026-11-21T12:14:59.999Z', 'USERNAME');
        const wrongPhase = await r.oauthFlows.findByTokenHash(hash('a'));
        const atExpiry = await r.oauthFlows.consume(hash('a'), LATER, 'AUTHORIZATION');
        const missing = await r.oauthFlows.consume(hash('z'), NOW, 'AUTHORIZATION');
        return [last, wrongPhase, atExpiry, missing, await r.oauthFlows.consume(hash('a'), '2026-11-21T12:14:59.999Z', 'AUTHORIZATION')];
      });
      expect(result).toEqual([null, authorization('a'), null, null, authorization('a', { consumedAt: '2026-11-21T12:14:59.999Z' })]);
    });

    it('[REQ-SSO8-004] purgeExpired borra solo las filas con expires_at <= ahora y devuelve el conteo', async () => {
      const uow = await prepare();
      const result = await uow.runInTransaction(async (r) => {
        await r.oauthFlows.insert(authorization('a', { createdAt: '2026-11-21T11:00:00.000Z', expiresAt: '2026-11-21T11:15:00.000Z' }));
        await r.oauthFlows.insert(authorization('b', { createdAt: '2026-11-21T11:50:00.000Z', expiresAt: NOW }));
        await r.oauthFlows.insert(authorization('c'));
        const purged = await r.oauthFlows.purgeExpired(NOW);
        return [purged, await r.oauthFlows.findByTokenHash(hash('a')), await r.oauthFlows.findByTokenHash(hash('b')), await r.oauthFlows.findByTokenHash(hash('c'))];
      });
      expect(result).toEqual([2, null, null, authorization('c')]);
    });

    it('[REQ-SSO8-003, EDGE-008-036] una cuenta sin correo verificado no trae emailVerifiedAt; insertar con emailVerifiedAt lo conserva y update no lo toca', async () => {
      const uow = await prepare();
      const result = await uow.runInTransaction(async (r) => {
        const legacy = await r.users.findById(ANDRES.id);
        const born = account({ id: 'a0000000-0000-4000-8000-0000000000f4', username: 'nacida', displayName: 'Nacida', createdAt: NOW }, { email: 'nacida@example.test', emailVerifiedAt: NOW });
        await r.users.insert(born);
        await r.users.update({ ...born, timezone: 'America/Lima' });
        return [legacy, await r.users.findById(born.id)];
      });
      expect(result[0]).toEqual(ANDRES);
      expect((result[0] as UserAccount).emailVerifiedAt).toBeUndefined();
      expect(result[1]).toMatchObject({ emailVerifiedAt: NOW, timezone: 'America/Lima', email: 'nacida@example.test' });
    });

    it('[REQ-VIN8-003] findVerifiedByEmail devuelve solo al titular verificado (sin distinguir mayúsculas); un correo verificado tiene un solo titular', async () => {
      const uow = await prepare();
      const verified = account({ id: 'a0000000-0000-4000-8000-0000000000f5', username: 'google', displayName: 'Google', createdAt: NOW }, { email: 'Titular@Example.test', emailVerifiedAt: NOW });
      const result = await uow.runInTransaction(async (r) => {
        await r.users.insert(verified);
        return [await r.users.findVerifiedByEmail('titular@example.test'), await r.users.findVerifiedByEmail('andres@example.test'), await r.users.findVerifiedByEmail('nadie@example.test')];
      });
      expect(result[0]).toMatchObject({ id: verified.id, emailVerifiedAt: NOW });
      expect(result[1]).toBeNull();
      expect(result[2]).toBeNull();
      const clash = account({ id: 'a0000000-0000-4000-8000-0000000000f6', username: 'clon', displayName: 'Clon', createdAt: NOW }, { email: 'titular@example.test', emailVerifiedAt: NOW });
      expect(await rejects(uow.runInTransaction((r) => r.users.insert(clash)))).toBe(true);
    });

    it('[REQ-AUT23-009, INV-023-010] isEmailInUse mira users.email Y auth_identities.email de OTRA cuenta (sin distinguir mayúsculas); el mismo correo en las dos columnas de la misma cuenta es válido', async () => {
      const uow = await prepare();
      await uow.runInTransaction(async (r) => {
        await r.users.update({ ...ANDRES, email: 'Local@Example.test' });
        expect(await r.authIdentities.insertIfAbsent({ provider: 'GOOGLE', providerSubject: 'sub-correo', userId: OTRO.id, createdAt: NOW, email: 'Goog@Example.test' })).toBe(true);
      });
      const result = await uow.runInTransaction(async (r) => [
        await r.users.isEmailInUse('local@example.test', null),
        await r.users.isEmailInUse('LOCAL@example.test', ANDRES.id),
        await r.users.isEmailInUse('local@example.test', OTRO.id),
        await r.users.isEmailInUse('goog@example.test', null),
        await r.users.isEmailInUse('goog@example.test', OTRO.id),
        await r.users.isEmailInUse('goog@example.test', ANDRES.id),
        await r.users.isEmailInUse('libre@example.test', null),
        (await r.authIdentities.findByEmail('GOOG@example.test'))?.userId,
        await r.authIdentities.findByEmail('libre@example.test'),
      ]);
      expect(result).toEqual([true, false, true, true, false, true, false, OTRO.id, null]);
    });

    it('[REQ-AUT23-009, REQ-AUT23-011, EDGE-023-020] el correo es único por columna (users y auth_identities) y markEmailVerified / setPrimaryEmailSource solo tocan su columna', async () => {
      const uow = await prepare();
      await uow.runInTransaction((r) => r.users.update({ ...ANDRES, email: 'uno@example.test' }));
      expect(await rejects(uow.runInTransaction((r) => r.users.update({ ...OTRO, email: 'UNO@example.test' })))).toBe(true);
      await uow.runInTransaction((r) => r.authIdentities.insertIfAbsent({ provider: 'GOOGLE', providerSubject: 'sub-a', userId: ANDRES.id, createdAt: NOW, email: 'g1@example.test' }));
      expect(await rejects(uow.runInTransaction((r) => r.authIdentities.insertIfAbsent({ provider: 'GOOGLE', providerSubject: 'sub-b', userId: OTRO.id, createdAt: NOW, email: 'G1@example.test' })))).toBe(true);
      await uow.runInTransaction(async (r) => {
        await r.users.markEmailVerified(ANDRES.id, NOW);
        await r.users.setPrimaryEmailSource(ANDRES.id, 'GOOGLE');
        // update NUNCA los modifica
        await r.users.update({ ...ANDRES, email: 'uno@example.test', displayName: 'Otro nombre' });
      });
      const after = await uow.runInTransaction((r) => r.users.findById(ANDRES.id));
      expect(after).toMatchObject({ email: 'uno@example.test', emailVerifiedAt: NOW, primaryEmailSource: 'GOOGLE', displayName: 'Otro nombre' });
      await uow.runInTransaction((r) => r.users.setPrimaryEmailSource(ANDRES.id, 'LOCAL'));
      expect((await uow.runInTransaction((r) => r.users.findById(ANDRES.id)))?.primaryEmailSource).toBeUndefined();
    });
    it('[REQ-AUT23-014, INV-023-001] setBirthDate fija y borra la fecha (paridad), update nunca la toca y falla si el usuario no existe', async () => {
      const uow = await prepare();
      await uow.runInTransaction((r) => r.users.setBirthDate(ANDRES.id, '1990-05-20'));
      expect((await uow.runInTransaction((r) => r.users.findById(ANDRES.id)))?.birthDate).toBe('1990-05-20');
      await uow.runInTransaction((r) => r.users.update({ ...ANDRES, displayName: 'Otro nombre' }));
      expect((await uow.runInTransaction((r) => r.users.findById(ANDRES.id)))).toMatchObject({ birthDate: '1990-05-20', displayName: 'Otro nombre' });
      await uow.runInTransaction((r) => r.users.setBirthDate(ANDRES.id, null));
      expect((await uow.runInTransaction((r) => r.users.findById(ANDRES.id)))?.birthDate).toBeUndefined();
      expect(await rejects(uow.runInTransaction((r) => r.users.setBirthDate('no-existe', '1990-05-20')))).toBe(true);
    });
    it('[BAJA-3 T3805, D23-19] clearEmailVerification limpia email_verified_at (paridad) y falla si el usuario no existe', async () => {
      const uow = await prepare();
      await uow.runInTransaction(async (r) => {
        await r.users.update({ ...ANDRES, email: 'verif@example.test' });
        await r.users.markEmailVerified(ANDRES.id, NOW);
      });
      expect((await uow.runInTransaction((r) => r.users.findById(ANDRES.id)))?.emailVerifiedAt).toBe(NOW);
      await uow.runInTransaction((r) => r.users.clearEmailVerification(ANDRES.id));
      expect((await uow.runInTransaction((r) => r.users.findById(ANDRES.id)))?.emailVerifiedAt).toBeUndefined();
      expect(await rejects(uow.runInTransaction((r) => r.users.clearEmailVerification('no-existe')))).toBe(true);
    });
    it('[REQ-DEL9-001, INV-DEL9-001] intención DELETE: la fila exige usuario y sesión de origen; una fila DELETE sin ellos o con pending_email se rechaza', async () => {
      const uow = await prepare();
      const del = (n: string, over: Partial<OAuthFlowStateRecord> = {}) => authorization(n, { intent: 'DELETE', userId: ANDRES.id, originSessionHash: ORIGIN_HASH, ...over });
      await uow.runInTransaction((r) => r.oauthFlows.insert(del('d')));
      expect(await uow.runInTransaction((r) => r.oauthFlows.findByTokenHash(hash('d')))).toEqual(del('d'));
      expect(await rejects(uow.runInTransaction((r) => r.oauthFlows.insert(del('e', { userId: null }))))).toBe(true);
      expect(await rejects(uow.runInTransaction((r) => r.oauthFlows.insert(del('f', { originSessionHash: null }))))).toBe(true);
      expect(await rejects(uow.runInTransaction((r) => r.oauthFlows.insert(del('g', { pendingEmail: 'x@example.test' }))))).toBe(true);
    });

    it('[REQ-DEL9-001, INV-DEL9-001] prueba de titularidad: solo una fila DELETE ya consumida se marca; sin marca no hay prueba; el consumo es de un solo uso y respeta el vencimiento', async () => {
      const uow = await prepare();
      const del = authorization('d', { intent: 'DELETE', userId: ANDRES.id, originSessionHash: ORIGIN_HASH });
      await uow.runInTransaction((r) => r.oauthFlows.insert(del));
      const midway = '2026-11-21T12:05:00.000Z';
      const result = await uow.runInTransaction(async (r) => {
        const beforeConsume = await r.oauthFlows.markDeletionProof(del.tokenHash, 'sub-1');
        await r.oauthFlows.consume(del.tokenHash, NOW, 'AUTHORIZATION');
        const unmarked = await r.oauthFlows.findDeletionProof(ANDRES.id, ORIGIN_HASH, midway);
        const unmarkedConsume = await r.oauthFlows.consumeDeletionProof(del.tokenHash, midway);
        const marked = await r.oauthFlows.markDeletionProof(del.tokenHash, 'sub-1');
        const markedAgain = await r.oauthFlows.markDeletionProof(del.tokenHash, 'sub-2');
        const found = await r.oauthFlows.findDeletionProof(ANDRES.id, ORIGIN_HASH, midway);
        const otherUser = await r.oauthFlows.findDeletionProof(MARIA.id, ORIGIN_HASH, midway);
        const otherSession = await r.oauthFlows.findDeletionProof(ANDRES.id, hashOneTimeToken('otra-sesion'), midway);
        const expired = await r.oauthFlows.findDeletionProof(ANDRES.id, ORIGIN_HASH, LATER);
        const expiredConsume = await r.oauthFlows.consumeDeletionProof(del.tokenHash, LATER);
        return { beforeConsume, unmarked, unmarkedConsume, marked, markedAgain, found, otherUser, otherSession, expired, expiredConsume };
      });
      expect(result.beforeConsume).toBe(false);
      expect(result.unmarked).toBeNull();
      expect(result.unmarkedConsume).toBe(false);
      expect([result.marked, result.markedAgain]).toEqual([true, false]);
      expect(result.found).toMatchObject({ tokenHash: del.tokenHash, intent: 'DELETE', userId: ANDRES.id, originSessionHash: ORIGIN_HASH, pendingSubject: 'sub-1', consumedAt: NOW });
      expect([result.otherUser, result.otherSession, result.expired, result.expiredConsume]).toEqual([null, null, null, false]);
      const consumed = await uow.runInTransaction(async (r) => [await r.oauthFlows.consumeDeletionProof(del.tokenHash, midway), await r.oauthFlows.consumeDeletionProof(del.tokenHash, midway), await r.oauthFlows.findDeletionProof(ANDRES.id, ORIGIN_HASH, midway)]);
      expect(consumed).toEqual([true, false, null]);
    });

    it('[REQ-DEL9-001, INV-DEL9-001] el consumo de la prueba se revierte con la transacción (un rechazo posterior no la gasta)', async () => {
      const uow = await prepare();
      const del = authorization('d', { intent: 'DELETE', userId: ANDRES.id, originSessionHash: ORIGIN_HASH });
      await uow.runInTransaction(async (r) => {
        await r.oauthFlows.insert(del);
        await r.oauthFlows.consume(del.tokenHash, NOW, 'AUTHORIZATION');
        await r.oauthFlows.markDeletionProof(del.tokenHash, 'sub-1');
      });
      expect(await rejects(uow.runInTransaction(async (r) => {
        expect(await r.oauthFlows.consumeDeletionProof(del.tokenHash, '2026-11-21T12:05:00.000Z')).toBe(true);
        throw new Error('rechazo posterior');
      }))).toBe(true);
      expect(await uow.runInTransaction((r) => r.oauthFlows.findDeletionProof(ANDRES.id, ORIGIN_HASH, '2026-11-21T12:05:00.000Z'))).toMatchObject({ tokenHash: del.tokenHash, pendingSubject: 'sub-1' });
    });

    it('[REQ-CRD24-003, T3975] deleteByUserAndProvider quita solo las identidades de GOOGLE de ESE usuario y devuelve cuantas borro; sin identidades devuelve 0', async () => {
      const uow = await prepare();
      const result = await uow.runInTransaction(async (r) => {
        await r.authIdentities.insertIfAbsent(identity('sub-1', ANDRES.id));
        await r.authIdentities.insertIfAbsent(identity('sub-2', MARIA.id));
        const removed = await r.authIdentities.deleteByUserAndProvider(ANDRES.id, 'GOOGLE');
        const again = await r.authIdentities.deleteByUserAndProvider(ANDRES.id, 'GOOGLE');
        return [removed, again, await r.authIdentities.listByUser(ANDRES.id), await r.authIdentities.listByUser(MARIA.id)];
      });
      expect(result).toEqual([1, 0, [], [identity('sub-2', MARIA.id)]]);
    });

    it('[REQ-CRD24-002, T24-01] la prueba CREATE_PASSWORD es de su propia intencion: una prueba DELETE no se ve, marca ni consume como CREATE_PASSWORD (ni al reves) y el consumo es de un solo uso', async () => {
      const uow = await prepare();
      const create = authorization('c', { intent: 'CREATE_PASSWORD', userId: ANDRES.id, originSessionHash: ORIGIN_HASH });
      const del = authorization('d', { intent: 'DELETE', userId: ANDRES.id, originSessionHash: ORIGIN_HASH });
      const midway = '2026-11-21T12:05:00.000Z';
      const result = await uow.runInTransaction(async (r) => {
        await r.oauthFlows.insert(create);
        await r.oauthFlows.insert(del);
        await r.oauthFlows.consume(create.tokenHash, NOW, 'AUTHORIZATION');
        await r.oauthFlows.consume(del.tokenHash, NOW, 'AUTHORIZATION');
        const wrongMark = await r.oauthFlows.markDeletionProof(create.tokenHash, 'sub-1', 'DELETE');
        const marked = await r.oauthFlows.markDeletionProof(create.tokenHash, 'sub-1', 'CREATE_PASSWORD');
        const asDelete = await r.oauthFlows.findDeletionProof(ANDRES.id, ORIGIN_HASH, midway);
        const asCreate = await r.oauthFlows.findDeletionProof(ANDRES.id, ORIGIN_HASH, midway, 'CREATE_PASSWORD');
        const wrongConsume = await r.oauthFlows.consumeDeletionProof(create.tokenHash, midway, 'DELETE');
        const consumed = await r.oauthFlows.consumeDeletionProof(create.tokenHash, midway, 'CREATE_PASSWORD');
        const twice = await r.oauthFlows.consumeDeletionProof(create.tokenHash, midway, 'CREATE_PASSWORD');
        return { wrongMark, marked, asDelete, asCreate, wrongConsume, consumed, twice };
      });
      expect([result.wrongMark, result.marked, result.asDelete, result.wrongConsume, result.consumed, result.twice]).toEqual([false, true, null, false, true, false]);
      expect(result.asCreate).toMatchObject({ tokenHash: create.tokenHash, intent: 'CREATE_PASSWORD', pendingSubject: 'sub-1' });
    });

    it('[EDGE-024-031, T3975] deleteProofsByUser borra las pruebas DELETE y CREATE_PASSWORD de ese usuario (marcadas o en curso) y deja las de otros usuarios y las intenciones LOGIN/LINK', async () => {
      const uow = await prepare();
      const mine = [authorization('a', { intent: 'DELETE', userId: ANDRES.id, originSessionHash: ORIGIN_HASH }), authorization('b', { intent: 'CREATE_PASSWORD', userId: ANDRES.id, originSessionHash: ORIGIN_HASH })];
      const keep = [authorization('c', { intent: 'CREATE_PASSWORD', userId: MARIA.id, originSessionHash: ORIGIN_HASH }), authorization('d', { intent: 'LINK', userId: ANDRES.id, originSessionHash: ORIGIN_HASH }), authorization('e')];
      const result = await uow.runInTransaction(async (r) => {
        for (const flow of [...mine, ...keep]) await r.oauthFlows.insert(flow);
        const removed = await r.oauthFlows.deleteProofsByUser(ANDRES.id);
        return [removed, ...(await Promise.all([...mine, ...keep].map((flow) => r.oauthFlows.findByTokenHash(flow.tokenHash))))];
      });
      expect(result[0]).toBe(2);
      expect(result.slice(1).map((flow) => flow !== null)).toEqual([false, false, true, true, true]);
    });

    it('[EDGE-024-029, T24-01] setFirstPasswordHash solo cambia la cuenta con el centinela (1 fila): la segunda vez, una cuenta con contrasena o un usuario inexistente devuelven false y no sobrescriben', async () => {
      const uow = await prepare();
      const result = await uow.runInTransaction(async (r) => {
        await r.users.insert({ ...account({ id: 'a0000000-0000-4000-8000-0000000000f4', username: 'sin.clave', displayName: 'Sin clave', createdAt: '2026-11-01T00:00:00.000Z' }, { email: 'sin@example.test', passwordHash: '!no-password!' }) });
        const first = await r.users.setFirstPasswordHash('a0000000-0000-4000-8000-0000000000f4', 'hash-nuevo');
        const second = await r.users.setFirstPasswordHash('a0000000-0000-4000-8000-0000000000f4', 'hash-otro');
        const withPassword = await r.users.setFirstPasswordHash(ANDRES.id, 'hash-ajeno');
        const missing = await r.users.setFirstPasswordHash('a0000000-0000-4000-8000-0000000000ff', 'x');
        return [first, second, withPassword, missing, (await r.users.findById('a0000000-0000-4000-8000-0000000000f4'))?.passwordHash, (await r.users.findById(ANDRES.id))?.passwordHash];
      });
      expect(result).toEqual([true, false, false, false, 'hash-nuevo', 'h-x']);
    });
  });
}
