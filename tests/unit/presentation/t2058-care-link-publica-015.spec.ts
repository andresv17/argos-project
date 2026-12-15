/**
 * T2058 (015, Bloque E, `[GH:#90]`): SPA pública `/c/#token`. Cliente HTTP con `fetch` simulado, custodia del token solo en memoria (M-2 de /trinity), pantalla uniforme del 404 (D1A), reglas de
 * marcar y deshacer (D5A, MAG-E-03, MAG-E-09), copys del acta /sati 3370ae2 y vistas puras con `renderToStaticMarkup` (sin jsdom, como T2057); el recorrido real a 320/1024/1280 es T2061.
 * REQ-ENL15-002, REQ-ENL15-003, REQ-ENL15-007, INV-ENL15-001, INV-ENL15-009, INV-ENL15-010, EDGE-015-045, EDGE-015-048, NFR-015-004, MAG-E-03, MAG-E-09.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CareLinkPublicError, createCareLinkPublicApi, type CareLinkPublicView } from '../../../src/presentation/web/care-link-public-api.ts';
import * as v from '../../../src/presentation/web/care-link-public-view.ts';
import { captureLinkToken, forgetLinkToken, MAX_TOKEN_CHARS } from '../../../src/presentation/web/care-link-token.ts';
import { CARE_LOG_MEDICATION_RETENTION_DAYS as MIRROR_MED_DAYS, CARE_LOG_OTHER_RETENTION_DAYS as MIRROR_OTHER_DAYS, CARE_UNDO_MINUTES, bogotaDaysAhead } from '../../../src/presentation/web/care-view.ts';
import { MAX_ROUTINES_PER_PET as MIRROR_ROUTINES, MAX_ROUTINE_ROWS_PER_PET as MIRROR_ROWS } from '../../../src/presentation/web/care-limits.ts';
import { PublicReady, StatusScreen, UndoMedicationDialog } from '../../../src/presentation/web/components/CareLinkPublic.tsx';
import { CareLinkPage } from '../../../src/presentation/web/pages/CareLinkPage.tsx';
import { CARE_LOG_MEDICATION_RETENTION_DAYS, CARE_LOG_OTHER_RETENTION_DAYS, CARE_LOG_UNDO_MINUTES, MAX_ROUTINES_PER_PET, MAX_ROUTINE_ROWS_PER_PET } from '../../../src/domain/platform/feature-012-limits.ts';

const TOKEN = 'Zq3-_kT9Lw0aB5nVx7YcD2eFhJ4mP6rS8uWgXiA1oQy';
const R_MED = '55555555-5555-4555-8555-000000000001';
const R_MEAL = '55555555-5555-4555-8555-000000000002';
const R_WALK = '55555555-5555-4555-8555-000000000003';
const ENTRY = '77777777-7777-4777-8777-777777777701';
const NOW = Date.parse('2026-11-29T10:00:00-05:00');
const read = (path: string): string => readFileSync(path, 'utf8');
interface Call { readonly url: string; readonly init: RequestInit }
function fakeFetch(status: number, body: unknown, calls: Call[] = [], headers: Record<string, string> = {}): typeof fetch {
  return (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json', ...headers } });
  }) as unknown as typeof fetch;
}
const routine = (id: string, kind: 'MEDICATION' | 'MEAL' | 'WALK', title: string, over: object = {}): CareLinkPublicView['routines'][number] =>
  ({ routineId: id, seriesId: id, title, kind, dose: kind === 'MEDICATION' ? 5 : null, unit: kind === 'MEDICATION' ? 'MG' : null, times: ['08:00'], instructions: 'Con comida', ...over }) as CareLinkPublicView['routines'][number];
const occ = (routineId: string, time: string, status: 'PENDING' | 'DONE' | 'OVERDUE', over: object = {}): CareLinkPublicView['today'][number] =>
  ({ routineId, seriesId: routineId, date: '2026-11-29', time, status, loggedBy: null, loggedAt: null, entryId: null, canRevert: false, ...over }) as CareLinkPublicView['today'][number];
const view = (over: Partial<CareLinkPublicView> = {}): CareLinkPublicView => ({
  petName: 'Luna',
  label: 'María — fin de semana',
  expiresAt: '2026-12-01T20:00:00-05:00',
  routines: [routine(R_MED, 'MEDICATION', 'Pastilla'), routine(R_MEAL, 'MEAL', 'Cena'), routine(R_WALK, 'WALK', 'Paseo')],
  today: [occ(R_MED, '08:00', 'PENDING'), occ(R_MEAL, '18:00', 'OVERDUE'), occ(R_WALK, '17:00', 'PENDING')],
  next: null,
  ...over,
});
const ready = (over: Partial<Parameters<typeof PublicReady>[0]> & { v?: CareLinkPublicView } = {}): string => {
  const vw = over.v ?? view();
  return renderToStaticMarkup(h(PublicReady, { view: vw, cards: v.publicCards(vw), nowMs: NOW, busyKey: null, cardErrors: {}, notice: null, onMark: () => undefined, onUndo: () => undefined, ...over }));
};

afterEach(() => {
  forgetLinkToken();
  vi.unstubAllGlobals();
});

const LOGO_LINK = /<a href="\/" referrerPolicy="no-referrer"[^>]*>[\s\S]*?<\/a>/;

describe('T2058 cliente público (REQ-ENL15-002, REQ-ENL15-003, INV-ENL15-005, INV-ENL15-010)', () => {
  it('[INV-ENL15-005] usa POST con credentials omit, sin referente ni caché, CSRF y el token SOLO en el cuerpo', async () => {
    const calls: Call[] = [];
    const entry = { entryId: ENTRY, loggedBy: 'María', loggedAt: '2026-11-29T13:00:00.000Z', canRevertUntil: '2026-11-29T13:10:00.000Z' };
    expect(await createCareLinkPublicApi(fakeFetch(200, view(), calls)).open(TOKEN)).toMatchObject({ petName: 'Luna' });
    expect((await createCareLinkPublicApi(fakeFetch(201, entry, calls)).log(TOKEN, { routineId: R_MEAL, date: '2026-11-29', time: '18:00' })).entryId).toBe(ENTRY);
    await createCareLinkPublicApi(fakeFetch(204, null, calls)).revert(TOKEN, ENTRY, true);
    await createCareLinkPublicApi(fakeFetch(204, null, calls)).revert(TOKEN, ENTRY, false);
    expect(calls.map((c) => `${c.init.method} ${c.url}`)).toEqual(['POST /api/care-links/open', 'POST /api/care-links/log', 'POST /api/care-links/log/revert', 'POST /api/care-links/log/revert']);
    for (const c of calls) {
      expect(c.url).not.toContain(TOKEN);
      expect(c.init.credentials).toBe('omit');
      expect(c.init.cache).toBe('no-store');
      expect(c.init.referrerPolicy).toBe('no-referrer');
      const headers = new Headers(c.init.headers);
      expect(headers.get('x-argos-request')).toBe('1');
      expect(headers.get('authorization')).toBeNull();
      expect(headers.get('cookie')).toBeNull();
      expect(JSON.parse(String(c.init.body)).token).toBe(TOKEN);
    }
    expect(JSON.parse(String(calls[1]?.init.body))).toEqual({ token: TOKEN, routineId: R_MEAL, date: '2026-11-29', time: '18:00' });
    expect(JSON.parse(String(calls[2]?.init.body))).toEqual({ token: TOKEN, entryId: ENTRY, confirmNotGiven: true });
    expect(JSON.parse(String(calls[3]?.init.body))).toEqual({ token: TOKEN, entryId: ENTRY });
  });

  it('traduce el fallo a un error con estado, código, hora del registro ajeno y Retry-After; la red cae a estado 0', async () => {
    const e404 = await createCareLinkPublicApi(fakeFetch(404, { code: 'ERR-ENL15-LINK-NOT-FOUND' })).open(TOKEN).catch((e: unknown) => e);
    expect(e404).toBeInstanceOf(CareLinkPublicError);
    expect([(e404 as CareLinkPublicError).status, (e404 as CareLinkPublicError).code]).toEqual([404, 'ERR-ENL15-LINK-NOT-FOUND']);
    const e409 = (await createCareLinkPublicApi(fakeFetch(409, { code: 'ERR-CAR12-ALREADY-LOGGED', existing: { performedByDisplayName: 'Otra persona del hogar', performedAt: '2026-11-29T13:05:00.000Z', status: 'DONE' } }))
      .log(TOKEN, { routineId: R_MEAL, date: '2026-11-29', time: '18:00' }).catch((e: unknown) => e)) as CareLinkPublicError;
    expect([e409.status, e409.existingAt]).toEqual([409, '2026-11-29T13:05:00.000Z']);
    const e429 = (await createCareLinkPublicApi(fakeFetch(429, { code: 'ERR-RATE-LIMITED' }, [], { 'retry-after': '12' })).open(TOKEN).catch((e: unknown) => e)) as CareLinkPublicError;
    expect([e429.status, e429.retryAfterSeconds]).toEqual([429, 12]);
    const net = (await createCareLinkPublicApi((() => Promise.reject(new TypeError('red'))) as unknown as typeof fetch).open(TOKEN).catch((e: unknown) => e)) as CareLinkPublicError;
    expect(net.status).toBe(0);
  });
});

describe('T2058 el token vive solo en memoria (M-2 de /trinity, INV-ENL15-010)', () => {
  it('lo lee del fragmento, limpia el hash con UN replaceState a /c/ y no toca ningún almacén ni pushState', async () => {
    const store = { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn(), key: vi.fn() };
    const idb = { open: vi.fn(), deleteDatabase: vi.fn() };
    vi.stubGlobal('localStorage', store);
    vi.stubGlobal('sessionStorage', { ...store, setItem: vi.fn(), getItem: vi.fn() });
    vi.stubGlobal('indexedDB', idb);
    const replaceState = vi.fn();
    const pushState = vi.fn();
    const token = captureLinkToken({ pathname: '/c/', search: '', hash: `#${TOKEN}` }, { replaceState });
    expect(token).toBe(TOKEN);
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/c/');
    expect(JSON.stringify(replaceState.mock.calls)).not.toContain(TOKEN);
    // doble montaje (StrictMode): el hash ya está limpio y el token sigue en memoria
    expect(captureLinkToken({ pathname: '/c/', search: '', hash: '' }, { replaceState })).toBe(TOKEN);
    expect(replaceState).toHaveBeenCalledTimes(1);
    // el flujo completo contra el cliente no escribe en ningún almacén
    const api = createCareLinkPublicApi(fakeFetch(200, view()));
    await api.open(token ?? '');
    renderToStaticMarkup(h(CareLinkPage, { api, location: { pathname: '/c/', search: '', hash: '' }, history: { replaceState } }));
    for (const spy of [store.getItem, store.setItem, store.removeItem, store.clear, store.key, idb.open, idb.deleteDatabase]) expect(spy).not.toHaveBeenCalled();
    expect(pushState).not.toHaveBeenCalled();
  });

  it('sin fragmento y sin token retenido es «Falta el enlace» (no consulta al servidor); con fragmento la página pinta «Abriendo» y no repite el token en el HTML', () => {
    const calls: Call[] = [];
    const api = createCareLinkPublicApi(fakeFetch(200, view(), calls));
    const replaceState = vi.fn();
    const missing = renderToStaticMarkup(h(CareLinkPage, { api, location: { pathname: '/c/', search: '', hash: '' }, history: { replaceState } }));
    expect(missing).toContain('Falta el enlace');
    expect(missing).toContain('Abre de nuevo el enlace que te compartieron. Si recargaste la página, hay que abrirlo otra vez desde el mensaje donde lo recibiste.');
    expect(replaceState).not.toHaveBeenCalled();
    forgetLinkToken();
    const opening = renderToStaticMarkup(h(CareLinkPage, { api, location: { pathname: '/c/', search: '', hash: `#${TOKEN}` }, history: { replaceState } }));
    expect(opening).toContain('Abriendo el enlace…');
    expect(opening).not.toContain(TOKEN);
    expect(calls).toHaveLength(0);
    forgetLinkToken();
    const huge = renderToStaticMarkup(h(CareLinkPage, { api, location: { pathname: '/c/', search: '', hash: `#${'a'.repeat(MAX_TOKEN_CHARS + 1)}` }, history: { replaceState } }));
    expect(huge).toContain('Este enlace ya no está activo');
  });

  it('el cleanup de la página llama forgetLinkToken para no retener el token tras desmontar', () => {
    const src = readFileSync(new URL('../../../src/presentation/web/pages/CareLinkPage.tsx', import.meta.url), 'utf8');
    expect(src).toMatch(/useEffect\(\(\) => \(\) => forgetLinkToken\(\), \[\]\)/);
  });

  it('el código nuevo no menciona ningún almacén del navegador, innerHTML ni cookies ni enlaces salientes', () => {
    const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const f of ['care-link-public-api.ts', 'care-link-token.ts', 'care-link-public-view.ts', 'pages/CareLinkPage.tsx', 'components/CareLinkPublic.tsx']) {
      const src = strip(read(`src/presentation/web/${f}`));
      expect(src, f).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie|innerHTML|dangerouslySetInnerHTML|pushState|<a[\s>]|href=/);
    }
  });
});

describe('T2058 pantalla uniforme del 404 (D1A, INV-ENL15-001) y estados de página', () => {
  const screen = (kind: Parameters<typeof StatusScreen>[0]['kind'], extra: object = {}): string => renderToStaticMarkup(h(StatusScreen, { kind, ...extra }));
  it('«Este enlace ya no está activo» con el texto literal del catálogo, sin reintento ni motivo, y es EXACTAMENTE la misma para cualquier 404', () => {
    const html = screen('INACTIVE');
    expect(html).toContain('Este enlace ya no está activo');
    expect(html).toContain('Este enlace no existe, venció o fue revocado. Pide uno nuevo a la persona que cuida de la mascota.');
    expect(html).not.toContain('Reintentar');
    expect(html).not.toMatch(/Luna|María|caducó|revocado por|fallec/);
    expect(screen('INACTIVE')).toBe(html);
    expect(screen('INACTIVE', { lostWork: true })).toContain('Lo último que intentaste no se guardó.');
    expect(html).toMatch(/<main/);
    expect(html).toMatch(/<h1[^>]*tabindex="-1"/);
  });
  it('429 en la apertura: «Demasiadas consultas» con aviso y «Reintentar» aria-disabled hasta cumplir Retry-After', () => {
    const waiting = screen('RATE_LIMITED', { retryReady: false, onRetry: () => undefined });
    expect(waiting).toContain('Demasiadas consultas');
    expect(waiting).toContain('Hay muchas consultas en este momento. Espera unos segundos y vuelve a intentarlo.');
    expect(waiting).toContain('role="alert"');
    expect(waiting).toMatch(/aria-disabled="true"/);
    expect(screen('RATE_LIMITED', { retryReady: true, onRetry: () => undefined })).toMatch(/aria-disabled="false"/);
  });
  it('red o 5xx: alerta con el texto del acta y botón Reintentar de 48 px', () => {
    const html = screen('ERROR', { onRetry: () => undefined });
    expect(html).toContain('No pudimos conectar. Revisa tu conexión y vuelve a intentarlo.');
    expect(html).toContain('Reintentar');
    expect(html).toContain('min-h-12');
  });
  it('«Abriendo el enlace…» con estado vivo', () => {
    const html = screen('OPENING');
    expect(html).toContain('Abriendo el enlace…');
    expect(html).toContain('Abriendo el enlace.');
    expect(html).toContain('role="status"');
  });
});

describe('T2058 vista válida (acta §1.1, D6A)', () => {
  it('nombre de la mascota, etiqueta y vencimiento en Bogotá, alcance sin alergias ni historial, «Hoy» y pie con la nota de rutinas ocultas', () => {
    const html = ready();
    expect(html).toContain('Cuidado de Luna');
    expect(html).toContain('Enlace de María — fin de semana. Vence el martes 1 dic a las 20:00.');
    expect(html).toContain('Aquí ves las rutinas de hoy y puedes marcarlas como hechas. No muestra alergias ni historial médico.');
    expect(html).toContain('Hoy, 29 nov');
    expect(html).toContain('Si recargas esta página, vuelve a abrir el enlace que te compartieron.');
    expect(html).toContain('Algunas rutinas pueden no aparecer en este enlace. Si falta algo, pregunta a quien te lo compartió.');
    expect(html).toMatch(/<header/);
    expect(html).toMatch(/<main/);
    expect(html).toMatch(/<footer/);
    expect(html).toContain('lang="es"');
    // 024 (T4091, REQ-NAV24-001): el único enlace permitido es el logo de Tipi hacia `/` sin Referer.
    expect(html.replace(LOGO_LINK, '')).not.toMatch(/<a[\s>]|href=|<nav/);
    expect(html).toMatch(LOGO_LINK);
    expect(html).not.toMatch(/alergia crítica|microchip|vacuna/i);
  });
  it('ordena las tarjetas por hora y descarta una ocurrencia cuya rutina no llegó (no se sabe si es medicación)', () => {
    const cards = v.publicCards(view({ today: [occ(R_WALK, '17:00', 'PENDING'), occ(R_MED, '08:00', 'PENDING'), occ('99999999-9999-4999-8999-999999999999', '09:00', 'PENDING')] }));
    expect(cards.map((c) => c.time)).toEqual(['08:00', '17:00']);
    expect(cards[0]).toMatchObject({ title: 'Pastilla', dose: '5 mg', kind: 'MEDICATION' });
  });
  it('sin nada hoy muestra la próxima en días civiles de Bogotá; sin rutinas, el texto propio', () => {
    const next = { routineId: R_MEAL, title: 'Cena', date: '2026-11-30', time: '18:00' };
    const html = ready({ v: view({ today: [], next }) });
    expect(html).toContain('No hay rutinas para hoy.');
    expect(html).toContain('Próxima: Cena · mañana, 30 nov, a las 18:00');
    expect(v.publicNextText({ ...next, date: '2026-11-29' }, NOW)).toContain('hoy, 29 nov');
    expect(v.publicNextText({ ...next, date: '2026-12-02' }, NOW)).toContain('miércoles 2 dic');
    expect(bogotaDaysAhead('2026-11-30', Date.parse('2026-11-30T03:00:00Z'))).toBe(1); // 22:00 del 29 en Bogotá
    expect(ready({ v: view({ routines: [], today: [], next: null }) })).toContain('Esta mascota no tiene rutinas de cuidado para mostrar en este enlace.');
  });
  it('escapa el texto del enlace: una etiqueta o instrucción con HTML no crea elementos', () => {
    const html = ready({ v: view({ label: '<img src=x onerror=alert(1)>', petName: '<b>Luna</b>', routines: [routine(R_MEAL, 'MEAL', '<script>x</script>', { instructions: '<a href="http://x">hola</a>' })], today: [occ(R_MEAL, '18:00', 'PENDING')] }) });
    expect(html.replace(LOGO_LINK, '')).not.toMatch(/<img|<script|<b>|<a /);
    expect(html).toContain('&lt;script&gt;');
  });
});

describe('T2058 marcar como hecha (D5A, MAG-E-09, REQ-CAR12-003)', () => {
  it('PENDING conserva el botón de 48 px con nombre accesible que empieza por el texto visible; la medicación lleva la advertencia de doble toma enlazada', () => {
    const html = ready();
    expect(html).toContain('aria-label="Marcar como hecha: Pastilla, 08:00"');
    expect(html).toContain('Registrar la toma no la impide: verifica en el registro antes de darla.');
    expect(html).toMatch(/aria-describedby="pub-warn-/);
    expect(html).toContain('min-h-12');
    expect(html).toContain('Estado: Pendiente');
  });
  it('OVERDUE de comida/paseo conserva el botón con la insignia «Atrasada» (D5A); OVERDUE de medicación NO tiene botón y dice «Consulta al titular antes de dar esta toma» (MAG-E-09)', () => {
    const meal = ready();
    expect(meal).toContain('Estado: Atrasada');
    expect(meal).toContain('aria-label="Marcar como hecha: Cena, 18:00"');
    const med = ready({ v: view({ today: [occ(R_MED, '08:00', 'OVERDUE')] }) });
    expect(med).toContain('Estado: Atrasada');
    expect(med).toContain('Consulta al titular antes de dar esta toma');
    expect(med).not.toContain('Marcar como hecha');
    expect(v.cardCanMark(v.publicCards(view({ today: [occ(R_MED, '08:00', 'OVERDUE')] }))[0]!)).toBe(false);
    expect(v.cardCanMark(v.publicCards(view({ today: [occ(R_WALK, '17:00', 'OVERDUE')] }))[0]!)).toBe(true);
  });
  it('DONE propio dice «Hecha por {label} a las {HH:MM}» con «Deshacer» si canRevert; DONE de otro dice «Marcada por otra persona del hogar» sin botones', () => {
    const own = ready({ v: view({ today: [occ(R_MEAL, '18:00', 'DONE', { loggedBy: 'María — fin de semana', loggedAt: '2026-11-29T23:05:00.000Z', entryId: ENTRY, canRevert: true })] }) });
    expect(own).toContain('Hecha por María — fin de semana a las 18:05');
    expect(own).toContain('aria-label="Deshacer: Cena, 18:00"');
    expect(own).not.toContain('Marcar como hecha');
    const other = ready({ v: view({ today: [occ(R_MEAL, '18:00', 'DONE', { loggedBy: 'Otra persona del hogar', loggedAt: '2026-11-29T23:05:00.000Z', entryId: null, canRevert: false })] }) });
    expect(other).toContain('Marcada por otra persona del hogar a las 18:05');
    expect(other).not.toContain('Deshacer');
    expect(other).not.toContain('Marcar como hecha');
    const expired = ready({ v: view({ today: [occ(R_MEAL, '18:00', 'DONE', { loggedBy: 'María — fin de semana', loggedAt: '2026-11-29T23:05:00.000Z', entryId: ENTRY, canRevert: false })] }) });
    expect(expired).not.toContain('Deshacer');
  });
  it('mensajes de acción: marcada con la hora límite del servidor, conflicto de doble toma («Otra persona del hogar»), rutina cambiada, fuera de ventana y 429', () => {
    expect(v.markedNotice('Cena', '2026-11-29T23:05:00.000Z', '2026-11-29T23:15:00.000Z')).toBe('Cena marcada como hecha a las 18:05. Puedes deshacerla hasta las 18:15.');
    expect(v.conflictNotice('2026-11-29T23:05:00.000Z')).toBe('Otra persona del hogar ya marcó esta toma a las 18:05. Revisa antes de darla.');
    expect(v.conflictNotice(null)).toBe('Otra persona del hogar ya marcó esta toma. Revisa antes de darla.');
    expect(v.ROUTINE_STALE).toBe('Esta rutina cambió y ya no se puede marcar desde este enlace. Actualizamos la lista.');
    expect(v.OUT_OF_WINDOW_MARK).toBe('No se puede marcar esta toma desde el enlace. Consulta al titular.');
    expect(v.ACTION_RATE_LIMITED).toBe('Hiciste muchos cambios seguidos. Espera un momento y vuelve a intentarlo.');
    expect(ready({ cardErrors: { [v.publicCards(view())[0]!.key]: v.conflictNotice(null) } })).toContain('role="alert"');
  });
});

describe('T2058 deshacer (MAG-E-03, ventana derivada)', () => {
  it('el alertdialog de medicación lleva la casilla literal, «Deshacer registro» aria-disabled hasta marcar, «Cancelar» con foco inicial y el cuerpo del acta', () => {
    const html = renderToStaticMarkup(h(UndoMedicationDialog, { checked: false, error: null, busy: false, onChecked: () => undefined, onConfirm: () => undefined, onCancel: () => undefined }));
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('¿Seguro que NO diste esta toma?');
    expect(html).toContain('Si la toma ya se dio y la deshaces, otra persona podría darla de nuevo. Quien administra la mascota verá la hora del registro y la hora en que la deshiciste.');
    expect(html).toContain('Confirmo que NO di esta toma');
    expect(html).toMatch(/type="checkbox"/);
    expect(html).toMatch(/aria-disabled="true"[^>]*>Deshacer registro/);
    expect(html).toContain('id="pub-undo-cancel"');
    expect(html).toContain('aria-labelledby="pub-undo-title"');
    expect(html).toContain('aria-describedby="pub-undo-body"');
    const checked = renderToStaticMarkup(h(UndoMedicationDialog, { checked: true, error: null, busy: false, onChecked: () => undefined, onConfirm: () => undefined, onCancel: () => undefined }));
    expect(checked).toMatch(/aria-disabled="false"[^>]*>Deshacer registro/);
    const err = renderToStaticMarkup(h(UndoMedicationDialog, { checked: false, error: v.UNDO_CHECK_ERROR, busy: false, onChecked: () => undefined, onConfirm: () => undefined, onCancel: () => undefined }));
    expect(err).toContain('Marca la casilla para continuar.');
    expect(err).toContain('aria-invalid="true"');
  });
  it('la ventana de «ya pasaron N minutos» sale de la constante espejo de CARE_LOG_UNDO_MINUTES, no de un texto fijo', () => {
    expect(CARE_UNDO_MINUTES).toBe(CARE_LOG_UNDO_MINUTES);
    expect(v.OUT_OF_WINDOW_UNDO).toBe(`Ya pasaron ${CARE_LOG_UNDO_MINUTES} minutos, así que no se puede deshacer desde aquí. Avisa a quien te dio el enlace.`);
    expect(read('src/presentation/web/care-link-public-view.ts')).toMatch(/OUT_OF_WINDOW_UNDO = `Ya pasaron \$\{CARE_UNDO_MINUTES\}/);
  });
  it('«Deshecho» deja la toma pendiente', () => {
    expect(v.revertedNotice('Cena')).toBe('Registro deshecho. Cena vuelve a estar pendiente.');
  });
});

describe('T2058 arquitectura: presentation-architecture sin importar dominio (preexistente del Bloque D)', () => {
  it('care-view.ts toma los topes del espejo de presentación y el espejo coincide con el dominio', () => {
    expect(read('src/presentation/web/care-view.ts')).not.toMatch(/domain\//);
    expect([MIRROR_ROUTINES, MIRROR_ROWS]).toEqual([MAX_ROUTINES_PER_PET, MAX_ROUTINE_ROWS_PER_PET]);
  });
  it('el aviso de retención del historial (017, T2382) usa un espejo anclado a las retenciones del dominio (365 / 1095 días)', () => {
    expect([MIRROR_OTHER_DAYS, MIRROR_MED_DAYS]).toEqual([CARE_LOG_OTHER_RETENTION_DAYS, CARE_LOG_MEDICATION_RETENTION_DAYS]);
  });
  it('la ruta /c/ está fuera de la sesión: no pasa por SessionProvider', () => {
    const app = read('src/presentation/web/App.tsx');
    expect(app.indexOf('path="/c/*"')).toBeGreaterThan(-1);
    expect(app.indexOf('path="/c/*"')).toBeLessThan(app.indexOf('<SessionProvider'));
  });
});
