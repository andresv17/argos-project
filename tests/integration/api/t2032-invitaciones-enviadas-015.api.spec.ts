import { afterEach, describe, expect, it } from 'vitest';
import { createApi, problemOf, type Api, type ApiResponse } from './api-harness.ts';
import { ARGOS_ID, KIRA_ID, LUNA_ID, H1 } from './api-fixtures.ts';
import { stateWith } from '../../fixtures/identity-engines.ts';
import { CARLOS, LUCIA, cases, codeOf, unshare } from '../../fixtures/co-ownership-012.ts';
import {
  ANA_LOWER,
  ANA_MIXED,
  PENDING_ANA,
  PENDING_SUG,
  SUGGESTED,
  allUnresolved,
  insertUnresolved,
  sentListErrors,
  suggestionListErrors,
  type SentRow,
} from '../../fixtures/invitations-sent-015.ts';

/**
 * T2032 (015, Bloque C, GH #88) pruebas ROJAS de las rutas de invitaciones enviadas y del autocompletado de co-propiedad por HTTP sobre SQLite (T2033/T2034 las vuelven verdes).
 * Cubren los ítems (2), (3), (6), (8), (9), (10), (11), (13), (14), (18) y (20) de T2032. El ítem (17) queda fuera de esta tanda (espera C10 de Neo).
 * Las llamadas llevan `contract: false`: el arnés OpenAPI de 002/004 no conoce el documento `invitations.openapi.yaml` (0.3.0 DRAFT); la forma se valida con su esquema.
 * Cada caso lleva un control positivo (la ruta del titular responde 200) para que un 404 de «ruta inexistente» NO pueda pasar por el 404 uniforme esperado.
 *
 * @implements REQ-INV15-001, REQ-INV15-002, REQ-INV15-003, REQ-INV15-004, INV-INV15-001, INV-INV15-002, EDGE-015-056..059; SC-015-008..012
 */
let api: Api;
afterEach(async () => api?.close());

const NC = { contract: false } as const;
const DAY = 86_400_000;
const NOW0 = '2026-11-05T12:00:00.000Z';
const at = (ms: number): string => new Date(Date.parse(NOW0) + ms).toISOString();
const setNow = (iso: string): void => api.clock.setClock(iso.slice(0, 10), iso);

const sentUrl = (petId: string): string => `/api/pets/${petId}/co-owner-invitations/sent`;
const sent = (cookie: string | null, petId: string = ARGOS_ID) => api.call('GET', sentUrl(petId), { ...(cookie === null ? {} : { cookie }), ...NC });
const rowsOf = (r: ApiResponse): SentRow[] => r.json as SentRow[];
const invite = (cookie: string, username: string, petId: string = ARGOS_ID) => api.call('POST', `/api/pets/${petId}/co-owners`, { cookie, body: { username }, ...NC });
const search = (cookie: string | null, q: string, petId: string = ARGOS_ID) =>
  api.call('GET', `/api/pets/${petId}/co-owner-invitees?q=${encodeURIComponent(q)}`, { ...(cookie === null ? {} : { cookie }), ...NC });
const cancel = (cookie: string | null, id: string, petId: string = ARGOS_ID, csrf = true) =>
  api.call('DELETE', `${sentUrl(petId)}/${id}`, { ...(cookie === null ? {} : { cookie }), csrf, ...NC });
const noStore = (r: ApiResponse): string => String(r.headers['cache-control'] ?? '');

const make = async (extra = [...SUGGESTED, PENDING_SUG, PENDING_ANA]) => {
  api = await createApi(stateWith(extra));
  setNow(NOW0);
  return { andres: await api.login('andres'), maria: await api.login('maria.v'), carlos: await api.login('carlos_88'), lucia: await api.login('lucia.r') };
};

describe('T2032 (2) lista saliente de co-propiedad: titulares, IDOR y 404 uniforme', () => {
  it('[REQ-INV15-001][SC-015-008] el titular lee su lista (200, array válido contra SentInvitationList 0.3.0, private no-store) y no aparece estado de cuenta', async () => {
    const { andres } = await make();
    expect([(await invite(andres, 'zz.nadie')).status, (await invite(andres, 'ana.pendiente')).status, (await invite(andres, 'lucia.r')).status]).toEqual([202, 202, 202]);
    const list = await sent(andres);
    expect([list.status, sentListErrors(list.json), noStore(list)]).toEqual([200, [], 'private, no-store']);
    expect(rowsOf(list).map((r) => [r.status, r.canCancel, r.ownerNotice])).toEqual(Array(3).fill(['INVITED', true, null]));
    expect(list.text).not.toMatch(/PENDING|REJECTED|accountStatus|userId|c0000000/);
  });

  it('[INV-INV15-002][EDGE-015-056] no titular, co-propietario INVITED, co-propietario EXPIRED, miembro del hogar y mascota inexistente reciben el MISMO 404 ERR-PET-NOT-FOUND; el titular, 200', async () => {
    const { andres, maria, lucia } = await make();
    await invite(andres, 'lucia.r');
    expect((await sent(andres)).status).toBe(200); // control positivo
    const invitedCoOwner = problemOf(await sent(lucia)); // INVITED todavía no es titular
    const member = problemOf(await sent(maria)); // miembro ACTIVE del hogar con la mascota asignada, sin potestad
    const stranger = problemOf(await sent(await api.login('carlos_88')));
    const missing = problemOf(await sent(andres, '99999999-9999-4999-8999-999999999999'));
    setNow(at(8 * DAY)); // la invitación de lucia vence (sin tocarla): EXPIRED derivado
    const expiredCoOwner = problemOf(await sent(await api.login('lucia.r'))); // la sesión de antes caducó con el salto de reloj: se vuelve a entrar
    const uniform = { status: 404, code: 'ERR-PET-NOT-FOUND' };
    expect([invitedCoOwner, member, stranger, missing, expiredCoOwner]).toEqual(Array(5).fill(uniform));
  });

  it('[INV-INV15-002] una invitacionId de OTRA mascota (misma o distinta persona) o de otro hogar da 404 uniforme al cancelar y la fila ajena no cambia', async () => {
    const { andres, maria } = await make();
    await invite(andres, 'zz.nadie');
    await invite(maria, 'zz.nadie.maria', LUNA_ID);
    const mine = rowsOf(await sent(andres))[0]!;
    const hers = rowsOf(await sent(maria, LUNA_ID))[0]!;
    expect([mine.status, hers.status]).toEqual(['INVITED', 'INVITED']); // control positivo
    const wrongPet = await cancel(andres, mine.id, KIRA_ID); // misma titular, otra mascota suya
    const foreign = await cancel(andres, hers.id, ARGOS_ID); // id de otra persona y mascota
    const foreignOnItsPet = await cancel(andres, hers.id, LUNA_ID); // la mascota ajena
    const unknown = await cancel(andres, '88888888-8888-4888-8888-888888888888', ARGOS_ID);
    expect([wrongPet, foreign, foreignOnItsPet, unknown].map(problemOf)).toEqual(Array(4).fill({ status: 404, code: 'ERR-PET-NOT-FOUND' }));
    expect(rowsOf(await sent(andres))[0]!.status).toBe('INVITED');
    expect(rowsOf(await sent(maria, LUNA_ID))[0]!.status).toBe('INVITED');
    expect((await cancel(andres, mine.id)).status).toBe(204); // el titular legítimo sí
  });

  it('[REQ-INV15-001] 401 sin sesión en la lista y en el autocompletado', async () => {
    const { andres } = await make();
    expect((await sent(andres)).status).toBe(200);
    expect([(await sent(null)).status, (await search(null, 'sug')).status]).toEqual([401, 401]);
  });
});

describe('T2032 (2, 3) autocompletado de co-propiedad: titulares, ocho sugerencias, solo ACTIVE, sin estado, 429 y cupo propio', () => {
  it('[REQ-INV15-004][SC-015-009] un titular recibe hasta 8 (de 10), solo ACTIVE, en orden y con forma {username} válida contra PetInviteeSuggestionList; sin coincidencias es [] 200', async () => {
    const { andres } = await make();
    const r = await search(andres, 'sug.');
    const names = (r.json as Array<{ username: string }>).map((x) => x.username);
    expect([r.status, noStore(r), suggestionListErrors(r.json), names]).toEqual([200, 'private, no-store', [], SUGGESTED.slice(0, 8).map((u) => u.username)]);
    expect(r.text).not.toMatch(/pendiente|PENDING|REJECTED|example\.test/);
    const none = await search(andres, 'zzz');
    expect([none.status, none.json]).toEqual([200, []]);
  });

  it('[INV-INV15-002] no titular, miembro del hogar y co-propietario INVITED reciben 404 uniforme, no 403; el titular, 200 (control positivo)', async () => {
    const { andres, maria, lucia } = await make();
    await invite(andres, 'lucia.r');
    expect((await search(andres, 'sug')).status).toBe(200);
    const outcomes = [await search(maria, 'sug'), await search(lucia, 'sug'), await search(await api.login('carlos_88'), 'sug')].map(problemOf);
    expect(outcomes).toEqual(Array(3).fill({ status: 404, code: 'ERR-PET-NOT-FOUND' }));
  });

  it('[EDGE-015-012] [REQ-INV15-004][INV-INV15-002] H-C1: excluye solo al principal y a los co-propietarios ACTIVE; una cuenta INVITED sigue sugerida y la forma de la respuesta no cambia', async () => {
    const { andres, lucia } = await make();
    await invite(andres, 'sug.01'); // INVITED: ya no se excluye
    await invite(andres, 'lucia.r');
    const coOwnerId = (await api.deps.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS_ID))).find((x) => x.userId === LUCIA)!.id;
    const before = ((await search(andres, 'luc')).json as Array<{ username: string }>).map((x) => x.username);
    expect((await api.call('POST', `/api/co-owner-invitations/${coOwnerId}/accept`, { cookie: lucia, ...NC })).status).toBe(200);
    const after = ((await search(andres, 'luc')).json as Array<{ username: string }>).map((x) => x.username);
    expect([before.includes('lucia.r'), after.includes('lucia.r')]).toEqual([true, false]); // INVITED visible, ACTIVE excluida
    const names = ((await search(andres, 'sug.')).json as Array<{ username: string }>).map((x) => x.username);
    expect(names).toContain('sug.01');
    expect(names).toHaveLength(8);
    expect((await search(andres, 'andr')).json).toEqual([]); // el principal no se sugiere a sí mismo
  });

  it('[REQ-INV15-004][EDGE-015-055] el 31.º intento del minuto da 429 ERR-RATE-LIMITED con Retry-After numérico y cuerpo sin estado de cuenta ni contador', async () => {
    const { andres } = await make();
    const statuses: number[] = [];
    for (let i = 0; i < 30; i += 1) statuses.push((await search(andres, 'sug')).status);
    const limited = await search(andres, 'sug');
    expect(statuses.every((s) => s === 200)).toBe(true);
    expect(problemOf(limited)).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    expect(limited.text).not.toMatch(/diario|daily|IP|usuario|PENDING|REJECTED/i);
  });

  it('[REQ-INV15-004][SC-015-010] el autocompletado no consume el cupo de 5 invitaciones por día: tras 25 consultas siguen entrando 5 invitaciones y la 6.ª da 429; sin eventos CO_OWNER_INVITE por buscar', async () => {
    const { andres } = await make();
    for (let i = 0; i < 25; i += 1) {
      if (i > 0 && i % 25 === 0) setNow(at(i * 1000));
      expect((await search(andres, 'sug')).status).toBe(200);
    }
    const eventsAfterSearch = (api.db.prepare("SELECT COUNT(*) AS n FROM rate_limit_events WHERE scope = 'CO_OWNER_INVITE'").get() as { n: number }).n;
    const targets = ['zz.uno', 'zz.dos', 'zz.tres', 'zz.cuatro', 'zz.cinco'];
    const statuses: number[] = [];
    for (const target of targets) statuses.push((await invite(andres, target)).status);
    expect([eventsAfterSearch, statuses, (await invite(andres, 'zz.seis')).status]).toEqual([0, Array(5).fill(202), 429]);
  });
});

describe('T2032 (6) EDGE-015-056 fila uniforme: la lista y la cancelación no son un oráculo de existencia', () => {
  it('[INV-INV15-001][EDGE-015-056] destino inexistente, no elegible (PENDING) y real dejan filas indistinguibles salvo id y username tecleado', async () => {
    const { andres } = await make();
    for (const target of ['zz.nadie', 'ana.pendiente', 'lucia.r']) expect((await invite(andres, target)).status).toBe(202);
    const rows = rowsOf(await sent(andres));
    expect(rows).toHaveLength(3);
    const shape = (r: SentRow) => ({ keys: Object.keys(r).sort(), status: r.status, canCancel: r.canCancel, ownerNotice: r.ownerNotice, sentAt: r.sentAt, spanMs: Date.parse(r.expiresAt) - Date.parse(r.sentAt) });
    expect(rows.map(shape)).toEqual(Array(3).fill(shape(rows[0]!)));
    expect(rows.map((r) => r.username).sort()).toEqual(['ana.pendiente', 'lucia.r', 'zz.nadie']);
    expect(new Set(rows.map((r) => r.id)).size).toBe(3);
  });

  it('[INV-INV15-001][EDGE-015-056] cancelar una fila real y una no resuelta responde el mismo 204 sin cuerpo y deja ambas CANCELLED con canCancel false; repetir es 204 idempotente', async () => {
    const { andres } = await make();
    await invite(andres, 'zz.nadie');
    await invite(andres, 'lucia.r');
    const rows = rowsOf(await sent(andres));
    const results = [];
    for (const row of rows) results.push(await cancel(andres, row.id));
    expect(results.map((r) => [r.status, r.text, noStore(r)])).toEqual(Array(2).fill([204, '', 'private, no-store']));
    const after = rowsOf(await sent(andres));
    expect(after.map((r) => [r.status, r.canCancel])).toEqual(Array(2).fill(['CANCELLED', false]));
    expect((await cancel(andres, rows[0]!.id)).status).toBe(204);
    expect(await codeOf(cases(api.deps).accept(LUCIA, (await api.deps.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS_ID)))[0]!.id))).toBe('ERR-PET-NOT-FOUND'); // la cancelada real ya no se acepta
  });

  it('[INV-INV15-001] el orden es el mismo para ambos tipos: INVITED primero y por fecha de envío descendente', async () => {
    const { andres } = await make();
    await invite(andres, 'carlos_88');
    setNow(at(60_000));
    await invite(andres, 'zz.nadie');
    setNow(at(120_000));
    await invite(andres, 'lucia.r');
    expect(rowsOf(await sent(andres)).map((r) => r.username)).toEqual(['lucia.r', 'zz.nadie', 'carlos_88']);
  });
});

describe('T2032 (8, 9, 10) EDGE-015-057/058/059 aceptar, id interno y expiración perezosa', () => {
  it('[EDGE-015-057] aceptar recomprueba la elegibilidad ACTUAL: si la cuenta dejó de ser ACTIVE tras invitar, aceptar da 404 uniforme y no crea la co-propiedad', async () => {
    await make();
    const andres = await api.login('andres');
    expect((await invite(andres, 'lucia.r')).status).toBe(202);
    expect(rowsOf(await sent(andres))).toHaveLength(1); // control positivo (la fila existe y la ruta responde)
    const coOwnerId = (await api.deps.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS_ID)))[0]!.id;
    api.db.prepare("UPDATE users SET account_status = 'REJECTED', decided_at = ? WHERE id = ?").run(NOW0, LUCIA);
    expect(await codeOf(cases(api.deps).accept(LUCIA, coOwnerId))).toBe('ERR-PET-NOT-FOUND');
    expect((await api.deps.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS_ID)))[0]!.status).not.toBe('ACTIVE');
  });

  it('[EDGE-015-058] la fila real se vincula por el id interno: tras eliminar la cuenta destinataria se lista «CANCELLED», y un username reutilizado no hereda la invitación', async () => {
    const { andres } = await make();
    await invite(andres, 'lucia.r');
    expect(rowsOf(await sent(andres))[0]!.status).toBe('INVITED');
    await unshare(api.deps);
    expect(await codeOf(cases(api.deps).erase(LUCIA))).toBe('OK');
    const after = rowsOf(await sent(andres));
    expect([after.length, after[0]?.status, after[0]?.canCancel]).toEqual([1, 'CANCELLED', false]);
    // Verificación pedida por T2032 (9): ¿se liberan los username al eliminar? Se registra el hecho: reinsertar el mismo username debe ser posible o no.
    const reused = await api.deps.uow.runInTransaction(async (r) => {
      const found = await r.users.findByUsername('lucia.r');
      return found === null ? 'LIBRE' : 'OCUPADO';
    });
    expect(reused).toBe('LIBRE');
    const inherited = await api.deps.uow.runInTransaction((r) => r.coOwners.listByUser(LUCIA));
    expect(inherited.filter((x) => x.userId !== null)).toEqual([]);
  });

  it('[EDGE-015-011] [EDGE-015-059] una invitación vencida y nunca tocada se lista EXPIRED con canCancel false y aceptarla aplica la misma expiración (404 uniforme)', async () => {
    const { andres } = await make();
    await invite(andres, 'lucia.r');
    const coOwnerId = (await api.deps.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS_ID)))[0]!.id;
    expect(rowsOf(await sent(andres))[0]!.status).toBe('INVITED'); // control positivo
    setNow(at(8 * DAY)); // las sesiones de antes caducan con el salto de reloj: se vuelve a entrar
    const accepted = await api.call('POST', `/api/co-owner-invitations/${coOwnerId}/accept`, { cookie: await api.login('lucia.r'), ...NC });
    expect(problemOf(accepted)).toEqual({ status: 404, code: 'ERR-PET-NOT-FOUND' });
    expect(rowsOf(await sent(await api.login('andres'))).map((r) => [r.status, r.canCancel])).toEqual([['EXPIRED', false]]);
  });
});

describe('T2032 (11, 13, 14) visibilidad N2 = A, caja y enmascarado en servidor', () => {
  async function threeOwners() {
    const sessions = await make([...SUGGESTED, ANA_LOWER]);
    await invite(sessions.andres, 'carlos_88');
    await invite(sessions.andres, 'zz.nadie');
    await invite(sessions.andres, 'lucia.r');
    const coOwnerId = (await api.deps.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS_ID))).find((x) => x.userId === LUCIA)!.id;
    expect((await api.call('POST', `/api/co-owner-invitations/${coOwnerId}/accept`, { cookie: sessions.lucia, ...NC })).status).toBe(200);
    return sessions;
  }

  it('[REQ-INV15-002][SC-015-011][C1] el invitador ve el username tecleado (ownerNotice null); otro co-propietario ACTIVE recibe username null y SENT_BY_OTHER_OWNER, y el cuerpo crudo no contiene el texto tecleado ni el username real', async () => {
    const { andres, lucia } = await threeOwners();
    const mine = await sent(andres);
    const theirs = await sent(lucia);
    expect([mine.status, theirs.status, sentListErrors(mine.json), sentListErrors(theirs.json)]).toEqual([200, 200, [], []]);
    expect(rowsOf(mine).map((r) => [r.username, r.ownerNotice]).sort()).toEqual([['carlos_88', null], ['zz.nadie', null]]);
    expect(rowsOf(theirs).map((r) => [r.username, r.ownerNotice])).toEqual(Array(2).fill([null, 'SENT_BY_OTHER_OWNER']));
    expect(theirs.text).not.toMatch(/carlos_88|zz\.nadie|nadie/);
    expect(theirs.text).not.toContain(CARLOS);
  });

  it('[REQ-INV15-002][C1] el propietario principal que NO envió la invitación recibe «enviada por otro titular» también en fila no resuelta y no lee el texto ajeno', async () => {
    const { andres } = await threeOwners();
    await insertUnresolved(api.deps, { id: '77777777-7777-4777-8777-777777777701', petId: ARGOS_ID, inviterUserId: LUCIA, usernameTyped: 'tecleado.por.lucia', createdAt: NOW0, expiresAt: at(7 * DAY), cancelledAt: null });
    const view = await sent(andres);
    const foreign = rowsOf(view).find((r) => r.id === '77777777-7777-4777-8777-777777777701');
    expect([foreign?.username, foreign?.ownerNotice]).toEqual([null, 'SENT_BY_OTHER_OWNER']);
    expect(view.text).not.toContain('tecleado.por.lucia');
    expect(sentListErrors(view.json)).toEqual([]);
  });

  it('[REQ-INV15-002][C4][A-2] el invitador escribe «Ana_Lopez»: cuenta en minúsculas, cuenta con mayúsculas y destino sin cuenta entregan username idéntico en minúsculas, mismas fechas y mismo TTL', async () => {
    const shapes: Array<Pick<SentRow, 'username' | 'status' | 'sentAt' | 'expiresAt' | 'canCancel' | 'ownerNotice'>> = [];
    for (const extra of [[ANA_LOWER], [ANA_MIXED], []]) {
      await api?.close();
      api = await createApi(stateWith(extra));
      setNow(NOW0);
      const andres = await api.login('andres');
      expect((await invite(andres, 'Ana_Lopez')).status).toBe(202);
      const [row] = rowsOf(await sent(andres));
      shapes.push({ username: row?.username ?? 'FALTA', status: row?.status ?? 'INVITED', sentAt: row?.sentAt ?? '', expiresAt: row?.expiresAt ?? '', canCancel: row?.canCancel ?? false, ownerNotice: row?.ownerNotice ?? null });
    }
    expect(shapes[0]!.username).toBe('ana_lopez');
    expect(shapes).toEqual(Array(3).fill(shapes[0]));
    expect(Date.parse(shapes[0]!.expiresAt) - Date.parse(shapes[0]!.sentAt)).toBe(7 * DAY);
  });

  it('[REQ-INV15-002][C1][T-C1] el enmascarado ocurre en el servidor ANTES de serializar: ninguna fila viaja con username y ownerNotice a la vez, y toda la lista valida contra el esquema', async () => {
    const { andres, lucia } = await threeOwners();
    for (const view of [await sent(andres), await sent(lucia)]) {
      expect(sentListErrors(view.json)).toEqual([]);
      for (const row of rowsOf(view)) expect((row.username === null) !== (row.ownerNotice === null)).toBe(true);
    }
  });

  it('[REQ-INV15-002][C1] los titulares sin invitar no pueden obtener el texto por la ruta de cancelar: 204/404 sin eco del username', async () => {
    const { andres, lucia } = await threeOwners();
    const row = rowsOf(await sent(andres)).find((r) => r.username === 'zz.nadie')!;
    const attempt = await cancel(lucia, row.id);
    expect(attempt.text).not.toMatch(/zz\.nadie|carlos_88/);
  });
});

describe('T2032 (18) orden de comprobaciones 403 CSRF → 401 → 404 → 429 → 422 (C2) y sin 403 por potestad', () => {
  it('[C2] DELETE sin X-Argos-Request y sin sesión responde 403 (CSRF antes que 401); con cabecera y sin sesión, 401; con sesión y mascota ajena, 404', async () => {
    const { andres, maria } = await make();
    await invite(andres, 'zz.nadie');
    const row = rowsOf(await sent(andres))[0]!;
    const csrfFirst = await cancel(null, row.id, ARGOS_ID, false);
    expect([csrfFirst.status, (csrfFirst.json as { code?: string }).code]).toEqual([403, 'ERR-AUTH-CSRF-REJECTED']);
    expect((await cancel(null, row.id)).status).toBe(401);
    expect(problemOf(await cancel(maria, row.id))).toEqual({ status: 404, code: 'ERR-PET-NOT-FOUND' });
    expect((await cancel(andres, row.id, ARGOS_ID, false)).status).toBe(403); // con sesión pero sin cabecera: también 403, antes de leer nada
  });

  it('[C2] 404 antes que 422: un no titular con q de 2 caracteres recibe 404, no 422 ni 403; el titular con q de 2 caracteres recibe 422', async () => {
    const { andres, maria } = await make();
    expect((await search(andres, 'sug')).status).toBe(200); // control positivo
    expect(problemOf(await search(maria, 'su'))).toEqual({ status: 404, code: 'ERR-PET-NOT-FOUND' });
    expect(problemOf(await search(andres, 'su'))).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
  });

  it('[C2] 429 antes que 422: la consulta malformada gasta cupo y, con el cupo agotado, responde 429 y no 422', async () => {
    const { andres } = await make();
    for (let i = 0; i < 29; i += 1) expect((await search(andres, 'su')).status).toBe(422); // las malformadas gastan cupo
    expect((await search(andres, 'sug')).status).toBe(200); // 30.º intento
    expect(problemOf(await search(andres, 'su'))).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
  });

  it('[C2] no existe 403 por potestad en ninguna de las tres lecturas ni en cancelar con cabecera', async () => {
    const { andres, maria } = await make();
    await invite(andres, 'zz.nadie');
    const row = rowsOf(await sent(andres))[0]!;
    const outcomes = [await sent(maria), await search(maria, 'sug'), await cancel(maria, row.id), await api.call('GET', `/api/households/${H1}/invitations/sent`, { cookie: await api.login('carlos_88'), ...NC })];
    expect(outcomes.map((r) => r.status)).toEqual([404, 404, 404, 404]);
  });
});

describe('T2032 (2) lista saliente del Tipi: propietario y ADMIN, uniforme y sin ownerNotice', () => {
  it('[REQ-INV15-001] el propietario lista las invitaciones del hogar (username nunca null, ownerNotice null, válido contra el esquema); miembro sin potestad y ajeno reciben 404 ERR-HOUSE-NOT-FOUND', async () => {
    const { andres, maria } = await make();
    await api.call('POST', `/api/households/${H1}/invitations`, { cookie: andres, body: { username: 'lucia.r', roleOnJoin: 'READER' } });
    const list = await api.call('GET', `/api/households/${H1}/invitations/sent`, { cookie: andres, ...NC });
    expect([list.status, sentListErrors(list.json), noStore(list)]).toEqual([200, [], 'private, no-store']);
    const rows = rowsOf(list);
    expect(rows.map((r) => [r.username, r.ownerNotice, r.status])).toContainEqual(['lucia.r', null, 'INVITED']);
    expect(problemOf(await api.call('GET', `/api/households/${H1}/invitations/sent`, { cookie: maria, ...NC }))).toEqual({ status: 404, code: 'ERR-HOUSE-NOT-FOUND' });
    expect(problemOf(await api.call('GET', `/api/households/${H1}/invitations/sent`, { cookie: await api.login('lucia.r'), ...NC }))).toEqual({ status: 404, code: 'ERR-HOUSE-NOT-FOUND' });
    expect((await api.call('GET', `/api/households/${H1}/invitations/sent`, { ...NC })).status).toBe(401);
  });

  it('[REQ-INV15-001][EDGE-015-059] una invitación de Tipi vencida se lista EXPIRED con canCancel false (derivado, sin tocar la base)', async () => {
    const { andres } = await make();
    await api.call('POST', `/api/households/${H1}/invitations`, { cookie: andres, body: { username: 'lucia.r', roleOnJoin: 'READER' } });
    const before = rowsOf(await api.call('GET', `/api/households/${H1}/invitations/sent`, { cookie: andres, ...NC }));
    expect(before.map((r) => r.status)).toContain('INVITED');
    setNow(at(30 * DAY)); // la sesión de antes caducó con el salto de reloj: se vuelve a entrar
    const after = rowsOf(await api.call('GET', `/api/households/${H1}/invitations/sent`, { cookie: await api.login('andres'), ...NC }));
    expect(after.filter((r) => r.username === 'lucia.r').map((r) => [r.status, r.canCancel])).toEqual([['EXPIRED', false]]);
  });
});

describe('T2032 (20) exportación y borrado de cuenta del invitador (C7, M-4, M-5)', () => {
  it('[C7][M-4] la exportación de un titular no contiene el username_typed de terceros ni el username de filas ajenas', async () => {
    const { andres, lucia } = await make([...SUGGESTED, ANA_LOWER]);
    await invite(andres, 'zz.tercero.sin.cuenta');
    await invite(andres, 'lucia.r');
    expect((await allUnresolved(api.deps)).map((r) => r.usernameTyped)).toEqual(['zz.tercero.sin.cuenta']); // la fila no resuelta existe
    const accepted = (await api.deps.uow.runInTransaction((r) => r.coOwners.listByPet(ARGOS_ID))).find((x) => x.userId === LUCIA)!;
    await api.call('POST', `/api/co-owner-invitations/${accepted.id}/accept`, { cookie: lucia, ...NC });
    for (const cookie of [andres, lucia]) {
      const exported = await api.call('POST', '/api/backup/export', { cookie, contract: false });
      expect(exported.status).toBe(200);
      expect(exported.text).not.toMatch(/zz\.tercero|username_typed|usernameTyped/);
    }
  });

  it('[C7][B-3] tras borrar la cuenta del invitador no queda ninguna fila no resuelta suya y nadie lee su username_typed', async () => {
    const { lucia } = await make();
    await unshare(api.deps);
    const created = await api.call('POST', '/api/pets', { cookie: lucia, body: { name: 'Lía', species: 'CANINE', breed: 'Mestiza', birthDate: '2024-03-01', sex: 'FEMALE', avatarUrl: null }, ...NC });
    const petId = (created.json as { id?: string }).id ?? '';
    expect(created.status).toBe(201);
    await invite(lucia, 'zz.tercero.borrado', petId);
    expect((await allUnresolved(api.deps)).map((r) => r.usernameTyped)).toEqual(['zz.tercero.borrado']);
    expect(await codeOf(cases(api.deps).erase(LUCIA))).toBe('OK');
    expect(await allUnresolved(api.deps)).toEqual([]);
    expect(JSON.stringify(api.dump())).not.toContain('zz.tercero.borrado');
  });
});

