import { describe, expect, it } from 'vitest';
import { ERROR_CATALOG as SERVER_CATALOG } from '../../src/generated/v42/errors/error-codes.ts';
import { ApiProblem, catalogProblem, problemMessage, toProblem, unwrap } from '../../src/presentation/web/api.ts';
import { mediaProblemMessage } from '../../src/presentation/web/media-view.ts';
import { recordActionMessage } from '../../src/presentation/web/record-actions.ts';
import { sceneProblemMessage } from '../../src/presentation/web/scene-view.ts';
import { userAvatarProblemMessage } from '../../src/presentation/web/user-avatar-api.ts';

/**
 * T2314 (Feature 017, Bloque A, GH #119; PRUEBAS ROJAS hasta T2315; `/keymaker`): el error generico «Ocurrio un error inesperado. No se realizaron cambios parciales.» deja de aparecer por causas
 * PREVISIBLES (`REQ-BUG17-003`, `INV-BUG17-003`, `AD-17-02`, `NFR-017-002`, `SC-017-003`; trinity H-17-03 y H-17-09). Lado CLIENTE: el catalogo que el SERVIDOR emite hoy (`src/generated/v42`, 124 codigos: 004..017 + `ERR-SCENE-NO-PETS` de 020, T2709)
 * es el oraculo de `codigo servidor ⊆ traducible`; la SPA solo importa el catalogo 002 (41) y `toProblem` degrada a `ERR-INTERNAL-UNEXPECTED` los 77 restantes.
 * Sin PII ni claves reales (codigos, textos de catalogo y marcadores sinteticos).
 *
 * @implements REQ-BUG17-003, INV-BUG17-003, AD-17-02, NFR-017-002, SC-017-003
 */
const GENERIC = SERVER_CATALOG['ERR-INTERNAL-UNEXPECTED'].detailTemplate;
const PROMISE = 'No se realizaron cambios parciales';
const ALL_CODES = Object.keys(SERVER_CATALOG) as (keyof typeof SERVER_CATALOG)[];
/** Codigos con texto propio de interfaz ya cableado (no es el `detailTemplate`, pero tampoco el generico). */
const OWN_TEXT = new Set(['ERR-REC-CONFLICT', 'ERR-CHP12-MICROCHIP-REGISTERED', 'ERR-SCHEMA-VALIDATION-FAILED', 'ERR-INTERNAL-UNEXPECTED']);

/** Cuerpo `problem+json` tal como lo emite el servidor para un codigo del catalogo vigente (detalle libre marcado para detectar fugas). */
const serverBody = (code: string, detail: string = SERVER_CATALOG[code as keyof typeof SERVER_CATALOG].detailTemplate) => ({
  type: `urn:argos:error:${code}`,
  code,
  title: SERVER_CATALOG[code as keyof typeof SERVER_CATALOG].title,
  status: SERVER_CATALOG[code as keyof typeof SERVER_CATALOG].status,
  detail,
  instance: '/api/x',
});

/** Traduccion extremo a extremo de la SPA: respuesta de error del servidor -> `unwrap` -> texto para la persona. */
async function messageFromServer(status: number, body: unknown): Promise<string> {
  try {
    await unwrap(Promise.resolve({ error: body, response: new Response(null, { status }) }));
  } catch (error) {
    if (error instanceof ApiProblem) return problemMessage(error.problem);
    throw error;
  }
  throw new Error('se esperaba un error');
}

const notGeneric = (text: string): boolean => text !== GENERIC && !text.includes(PROMISE) && text.trim().length > 0;

describe('[INV-BUG17-003] exhaustividad: codigo servidor ⊆ traducible (traductor de api.ts)', () => {
  it('[INV-BUG17-003] cada codigo del catalogo vigente (v42) produce un mensaje no generico; solo ERR-INTERNAL-UNEXPECTED conserva el generico', async () => {
    const generic: string[] = [];
    for (const code of ALL_CODES) {
      const text = await messageFromServer(SERVER_CATALOG[code].status, serverBody(code));
      if (code === 'ERR-INTERNAL-UNEXPECTED') continue;
      if (!notGeneric(text)) generic.push(code);
    }
    expect(generic.length, `codigos que la SPA degrada al generico (${generic.length}): ${generic.join(', ')}`).toBe(0);
  });

  it('el texto sale del catalogo vigente (detailTemplate) y nunca del `detail` libre del servidor (H-17-09)', async () => {
    const MARK = 'DETALLE-LIBRE-DEL-SERVIDOR-t2314';
    const wrong: string[] = [];
    for (const code of ALL_CODES) {
      if (OWN_TEXT.has(code)) continue;
      const text = await messageFromServer(SERVER_CATALOG[code].status, serverBody(code, MARK));
      if (text !== SERVER_CATALOG[code].detailTemplate) wrong.push(code);
      expect(text, `${code} muestra el detalle libre del servidor`).not.toContain(MARK);
    }
    expect(wrong.length, `codigos cuyo texto no es el del catalogo (${wrong.length}): ${wrong.join(', ')}`).toBe(0);
  });

  it('toProblem conserva el codigo recibido de todo el catalogo vigente (no lo reescribe a ERR-INTERNAL-UNEXPECTED)', () => {
    const rewritten = ALL_CODES.filter((code) => code !== 'ERR-INTERNAL-UNEXPECTED' && toProblem(serverBody(code)).code !== code);
    expect(rewritten.length, `codigos reescritos (${rewritten.length}): ${rewritten.join(', ')}`).toBe(0);
  });
});

describe('[REQ-BUG17-003] causas raiz previsibles: 409 y 412 mal traducidos', () => {
  const conflictCodes = ALL_CODES.filter((code) => [409, 412].includes(SERVER_CATALOG[code].status));

  it('hay 409/412 emitidos por el servidor fuera del catalogo 002 (la auditoria no es vacia)', () => {
    expect(conflictCodes.length).toBeGreaterThan(30);
  });

  it('todo 409/412 del servidor llega con su mensaje accionable del catalogo, no con el generico', async () => {
    const generic: string[] = [];
    for (const code of conflictCodes) {
      const text = await messageFromServer(SERVER_CATALOG[code].status, serverBody(code));
      if (!notGeneric(text)) generic.push(`${SERVER_CATALOG[code].status} ${code}`);
    }
    expect(generic.length, `409/412 degradados (${generic.length}): ${generic.join(', ')}`).toBe(0);
  });

  it.each([
    ['ERR-OWN12-STALE', 409],
    ['ERR-CAR12-ALREADY-LOGGED', 409],
    ['ERR-NOT16-NOT-FOUND', 404],
    ['ERR-ADM11-PRECONDITION-FAILED', 412],
    ['ERR-SCENE-QUOTA-EXCEEDED', 409],
  ] as const)('%s (%i): el mensaje es el del catalogo', async (code, status) => {
    if (!(code in SERVER_CATALOG)) return; // codigo ausente del catalogo vigente: no aplica
    expect(await messageFromServer(status, serverBody(code))).toBe(SERVER_CATALOG[code].detailTemplate);
  });
});

describe('[REQ-BUG17-003] respuestas sin `code`, red, 502/504 y cuerpo no problem+json (AD-17-02)', () => {
  it.each([
    [411, { type: 'about:blank', title: 'Length Required', status: 411, instance: '/api/chip-disputes' }],
    [403, { type: 'about:blank', title: 'Forbidden', status: 403, instance: '/api/admin' }],
    [404, { type: 'about:blank', title: 'Not Found', status: 404, instance: '/api/admin' }],
    [400, { error: 'Bad Request', code: 'FST_ERR_BAD_URL', message: 'x', statusCode: 400 }],
  ] as const)('4xx %i sin `code` del catalogo: texto propio de interfaz, no el generico que promete «sin cambios parciales»', async (status, body) => {
    const text = await messageFromServer(status, body);
    expect(text).not.toBe(GENERIC);
    expect(text).not.toContain(PROMISE);
  });

  it.each([502, 503, 504])('%i con cuerpo que no es problem+json (HTML del balanceador): texto propio que no promete «sin cambios parciales»', async (status) => {
    const text = await messageFromServer(status, '<html><body>Bad Gateway</body></html>');
    expect(text).not.toBe(GENERIC);
    expect(text).not.toContain(PROMISE);
    expect(text.trim().length).toBeGreaterThan(0);
  });

  it('fallo de red (la peticion lanza): texto propio que no promete «sin cambios parciales» (puede haberse aplicado)', async () => {
    const error = await unwrap(Promise.reject(new TypeError('Failed to fetch'))).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiProblem);
    const text = problemMessage((error as ApiProblem).problem);
    expect(text).not.toBe(GENERIC);
    expect(text).not.toContain(PROMISE);
  });

  it('record-actions: un error que no es ApiProblem (red) no afirma «sin cambios parciales»', () => {
    const text = recordActionMessage(new TypeError('Failed to fetch'));
    expect(text).not.toBe(GENERIC);
    expect(text).not.toContain(PROMISE);
  });

  it('record-actions: un 409 de la 012/016 recibido por unwrap muestra su texto del catalogo (misma causa que api.ts)', async () => {
    const error = await unwrap(Promise.resolve({ error: serverBody('ERR-OWN12-STALE'), response: new Response(null, { status: 409 }) })).catch((e: unknown) => e);
    expect(recordActionMessage(error)).toBe(SERVER_CATALOG['ERR-OWN12-STALE'].detailTemplate);
  });
});

describe('[REQ-BUG17-003] el 5xx real del servidor conserva el generico (control verde)', () => {
  it('500 problem+json con ERR-INTERNAL-UNEXPECTED muestra el texto del catalogo', async () => {
    expect(await messageFromServer(500, serverBody('ERR-INTERNAL-UNEXPECTED'))).toBe(GENERIC);
  });

  it('catalogProblem(ERR-INTERNAL-UNEXPECTED) es el del catalogo vigente', () => {
    expect(catalogProblem('ERR-INTERNAL-UNEXPECTED').detail).toBe(GENERIC);
  });
});

describe('[INV-BUG17-003] los demas traductores de la SPA (AD-17-02: traductor unico) no degradan al generico', () => {
  const REAL = ALL_CODES.filter((code) => code !== 'ERR-INTERNAL-UNEXPECTED');
  const AVATAR_FALLBACK = 'No pudimos completar la acción con tu foto. Intenta de nuevo.';

  it('scene-view.sceneProblemMessage: ningun codigo del catalogo vigente cae al generico', () => {
    const bad = REAL.filter((code) => !notGeneric(sceneProblemMessage(code)));
    expect(bad.length, `degradados en scene-view (${bad.length}): ${bad.slice(0, 12).join(', ')}…`).toBe(0);
  });

  it('media-view.mediaProblemMessage: ningun codigo del catalogo vigente cae al generico', () => {
    const bad = REAL.filter((code) => !notGeneric(mediaProblemMessage(code)));
    expect(bad.length, `degradados en media-view (${bad.length}): ${bad.slice(0, 12).join(', ')}…`).toBe(0);
  });

  it('user-avatar-api.userAvatarProblemMessage: ningun codigo del catalogo vigente cae al texto por defecto', () => {
    const bad = REAL.filter((code) => userAvatarProblemMessage(code) === AVATAR_FALLBACK || !notGeneric(userAvatarProblemMessage(code)));
    expect(bad.length, `degradados en user-avatar-api (${bad.length}): ${bad.slice(0, 12).join(', ')}…`).toBe(0);
  });

  it('los textos propios existentes se conservan (controles verdes)', () => {
    expect(sceneProblemMessage('ERR-SCENE-QUOTA-EXCEEDED')).toBe('Agotaste tus generaciones del período. Se renuevan cuando termine. Conservamos tu última imagen.');
    expect(mediaProblemMessage('ERR-MEDIA-QUOTA-EXCEEDED')).toBe('Se alcanzó el límite de almacenamiento de archivos de tus mascotas.');
    expect(userAvatarProblemMessage('ERR-MEDIA-TOO-LARGE')).toContain('512 KB');
  });
});
