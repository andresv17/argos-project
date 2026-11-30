/**
 * T2057 (015, Bloque E, `[GH:#90]`): SPA del titular, panel «Enlaces temporales». Cliente HTTP con `fetch` simulado, textos y fechas en hora de Bogotá y vistas puras con `renderToStaticMarkup`
 * (sin jsdom, como T1656/T2041); el recorrido real a 320/1024/1280 es T2061. Textos literales del acta /sati 3370ae2 y de las decisiones D1A..D6A de Neo.
 * REQ-ENL15-001, REQ-ENL15-004, REQ-ENL15-005, REQ-ENL15-008, INV-ENL15-010, NFR-015-004, MAG-E-01, MAG-E-05..07.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CareApiError, type CareRoutineView } from '../../../src/presentation/web/care-api.ts';
import { careLinkProblemMessage, createCareLinkApi, type CareLinkOptInView, type CareLinkView } from '../../../src/presentation/web/care-link-api.ts';
import * as v from '../../../src/presentation/web/care-link-view.ts';
import { bogotaMoment, conflictText } from '../../../src/presentation/web/care-view.ts';
import { CareLinkList, CreateLinkForm, CreatedLink, OptInFieldset } from '../../../src/presentation/web/components/CareLinksPanel.tsx';

const PET = '44444444-4444-4444-8444-444444444401';
const LINK = '66666666-6666-4666-8666-666666666601';
const read = (path: string): string => readFileSync(path, 'utf8');
interface Call { readonly url: string; readonly init: RequestInit }
function fakeFetch(status: number, body: unknown, calls: Call[] = []): typeof fetch {
  return (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' } });
  }) as unknown as typeof fetch;
}
const link = (over: Partial<CareLinkView> = {}): CareLinkView => ({ id: LINK, petId: PET, label: 'María — fin de semana', state: 'ACTIVE', createdAt: '2026-11-29T15:35:00.000Z', expiresAt: '2026-12-02T15:00:00.000Z', revokedAt: null, ...over });
const routine = (n: number, over: Partial<CareRoutineView> = {}): CareRoutineView => ({
  id: `55555555-5555-4555-8555-${String(n).padStart(12, '0')}`, seriesId: `55555555-5555-4555-8555-${String(n).padStart(12, '0')}`, kind: 'MEDICATION', title: `Pastilla ${n}`, instructions: 'Con comida', doseAmount: 5, doseUnit: 'MG',
  timesOfDay: ['08:00', '20:00'], daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startDate: '2026-01-01', endDate: null, ongoing: true, active: true, effectiveTo: null, version: 1, ...over,
});
const opt = (r: CareRoutineView, over: Partial<CareLinkOptInView> = {}): CareLinkOptInView => ({ routineId: r.id, enabled: false, enabledAt: null, eligible: false, ineligibleReason: 'NOT_OPTED_IN', ...over });
const noop = (): void => undefined;

describe('T2057 cliente HTTP de enlaces temporales (REQ-ENL15-001, REQ-ENL15-005, MAG-E-01)', () => {
  it('usa las rutas del OpenAPI 0.4.0 con CSRF y los cuerpos cerrados; la lista es un arreglo y revocar es 204', async () => {
    const calls: Call[] = [];
    const created = { link: link(), token: 'x'.repeat(43), path: `/c/#${'x'.repeat(43)}` };
    const api = createCareLinkApi(fakeFetch(201, created, calls));
    expect((await api.create(PET, { label: 'María', ttlHours: 72 })).path).toBe(created.path);
    const lists = createCareLinkApi(fakeFetch(200, [link()], calls));
    expect(await lists.list(PET)).toHaveLength(1);
    await createCareLinkApi(fakeFetch(204, null, calls)).revoke(PET, LINK);
    await createCareLinkApi(fakeFetch(200, [], calls)).listOptIns(PET);
    await createCareLinkApi(fakeFetch(200, {}, calls)).setOptIn(PET, 'r1', true);
    expect(calls.map((c) => `${c.init.method} ${c.url}`)).toEqual([
      `POST /api/pets/${PET}/care-links`,
      `GET /api/pets/${PET}/care-links`,
      `DELETE /api/pets/${PET}/care-links/${LINK}`,
      `GET /api/pets/${PET}/care-links/routine-optins`,
      `PUT /api/pets/${PET}/care-links/routine-optins/r1`,
    ]);
    expect(calls[0]?.init.body).toBe('{"label":"María","ttlHours":72}');
    expect(calls[4]?.init.body).toBe('{"enabled":true}');
    for (const c of calls) expect(new Headers(c.init.headers).get('x-argos-request')).toBe('1');
  });

  it('mapea los códigos a texto sin datos del servidor: tope, permiso, nombre, 429, red', async () => {
    const limit = await createCareLinkApi(fakeFetch(409, { code: 'ERR-ENL15-LINK-LIMIT' })).create(PET, { label: 'a', ttlHours: 72 }).catch((e: unknown) => e);
    expect(limit).toBeInstanceOf(CareApiError);
    expect(careLinkProblemMessage(limit, 'create')).toBe('Esta mascota ya tiene el máximo de enlaces temporales activos. Revoca alguno antes de crear otro.');
    expect(careLinkProblemMessage(new CareApiError('ERR-ACC-FORBIDDEN', 403), 'create')).toBe('No tienes permiso para crear enlaces de esta mascota.');
    expect(careLinkProblemMessage(new CareApiError('ERR-PET-NOT-FOUND', 404), 'create')).toBe('No tienes permiso para crear enlaces de esta mascota.');
    expect(careLinkProblemMessage(new CareApiError('ERR-SCHEMA-VALIDATION-FAILED', 422), 'create')).toBe(v.CARE_LINK_NAME_ERROR);
    expect(careLinkProblemMessage(new CareApiError('ERR-RATE-LIMITED', 429), 'create')).toBe('Creaste muchos enlaces seguidos. Espera un momento y vuelve a intentarlo.');
    expect(careLinkProblemMessage(new CareApiError('ERR-INTERNAL-UNEXPECTED', 0), 'create')).toBe('No pudimos crear el enlace. Vuelve a intentarlo.');
    expect(careLinkProblemMessage(null, 'list')).toBe('No pudimos cargar los enlaces.');
    expect(careLinkProblemMessage(null, 'optin')).toBe('No pudimos cambiar esta rutina. Actualizamos la lista.');
  });
});

describe('T2057 vigencia y fechas en hora de Bogotá (MAG-E-05, NFR-015-004)', () => {
  const now = Date.parse('2026-11-29T10:00:00-05:00');
  it('72 h es el defecto y «Vence el {día} {dd mmm} a las {HH:MM}» se calcula en Bogotá', () => {
    expect(v.CARE_LINK_DEFAULT_TTL).toBe(72);
    expect(v.CARE_LINK_TTL_OPTIONS.map((o) => o.hours)).toEqual([24, 48, 72, 168]);
    expect(v.expiryPreviewText(now, 72)).toBe('Vence el miércoles 2 dic a las 10:00 (hora de Bogotá).');
    expect(v.expiryPreviewText(now, 24)).toBe('Vence el lunes 30 nov a las 10:00 (hora de Bogotá).');
    expect(v.expiryPreviewText(now, 168)).toBe('Vence el domingo 6 dic a las 10:00 (hora de Bogotá).');
  });
  it('cruza el día civil de Bogotá (UTC-5 fijo): las 23:30 locales son las 04:30 UTC del día siguiente', () => {
    expect(bogotaMoment(Date.parse('2026-12-01T04:30:00.000Z'))).toEqual({ weekday: 'lunes', day: 30, month: 'nov', time: '23:30' });
    expect(v.expiryText('2026-12-02T15:00:00.000Z')).toBe('Vence el miércoles 2 dic a las 10:00 (hora de Bogotá).');
  });
  it('la fila de la lista dice cuándo se creó y cuándo vence, venció o se revocó', () => {
    expect(v.careLinkRowText(link())).toEqual({ created: 'Creado el 29 nov a las 10:35', end: 'Vence el miércoles 2 dic a las 10:00' });
    expect(v.careLinkRowText(link({ state: 'EXPIRED' })).end).toBe('Venció el 2 dic a las 10:00');
    expect(v.careLinkRowText(link({ state: 'REVOKED', revokedAt: '2026-11-30T13:05:00.000Z' })).end).toBe('Revocado el 30 nov a las 08:05');
  });
});

describe('T2057 nombre del enlace (1..60, sin control ni bidi)', () => {
  it('limpia control, bidi y ancho cero y recorta; vacío o de más de 60 no es válido', () => {
    expect(v.cleanLinkLabel('  Mar‮ía​ — fin  ')).toBe('María — fin');
    expect(v.isValidLinkLabel(v.cleanLinkLabel('​ \u0007'))).toBe(false);
    expect(v.isValidLinkLabel('a'.repeat(60))).toBe(true);
    expect(v.isValidLinkLabel('a'.repeat(61))).toBe(false);
  });
});

describe('T2057 diálogo de creación (REQ-ENL15-001, MAG-E-05..07, D6A)', () => {
  const form = (over: Partial<Parameters<typeof CreateLinkForm>[0]> = {}): string =>
    renderToStaticMarkup(h(CreateLinkForm, { petName: 'Luna', name: '', ttl: 72, nowMs: Date.parse('2026-11-29T10:00:00-05:00'), nameError: null, formError: null, busy: false, onName: noop, onTtl: noop, onSubmit: noop, onCancel: noop, ...over }));
  it('nombre con tope 60 y ayuda, 4 vigencias con 72 h marcada, «Vence el…» viva y los cuatro avisos sin casilla de aceptación', () => {
    const html = form();
    expect(html).toContain('Nombre de quien lo usará');
    expect(html).toMatch(/maxLength="60"|maxlength="60"/i);
    expect(html).toContain('Lo verás en el historial como «Nombre (enlace temporal)». Ej.: María — fin de semana.');
    for (const label of ['24 horas', '48 horas', '72 horas (recomendado)', '7 días (máximo)']) expect(html).toContain(label);
    expect(html.match(/checked=""/g)).toHaveLength(1);
    expect(html).toMatch(/id="care-link-ttl-72"[^>]*checked=""|checked=""[^>]*id="care-link-ttl-72"/);
    expect(html).toContain('Vence el miércoles 2 dic a las 10:00 (hora de Bogotá).');
    expect(html).toContain('Quien tenga el enlace verá el título y las instrucciones de las rutinas, incluido el nombre de los medicamentos.');
    expect(html).toContain('Revisa las instrucciones de tus rutinas: no incluyas diagnósticos ni datos clínicos.');
    expect(html).toContain('El enlace no muestra las alergias críticas de Luna. Si la persona debe conocerlas, díselas aparte.');
    expect(html).toContain('Cualquiera que tenga el enlace puede usarlo hasta que venza o lo revoques. No lo publiques.');
    expect(html).not.toMatch(/type="checkbox"/);
    expect(html).toContain('Crear enlace');
    expect(html).toContain('Cancelar');
  });
  it('el aviso de alergias dice «díselas aparte» y no propone escribirlas en las instrucciones (D6A)', () => {
    const lines = v.careLinkBeforeLines('Luna').join(' ');
    expect(lines).toContain('díselas aparte');
    expect(lines.toLowerCase()).not.toMatch(/escrib|instrucciones de una rutina/);
  });
  it('objetivos de 48 px: botones, campo y radios; errores con aria-invalid y rol de alerta; creando bloquea el envío', () => {
    const html = form({ nameError: v.CARE_LINK_NAME_ERROR, busy: true });
    expect(html).toContain('min-h-12');
    expect(html).toMatch(/aria-invalid="true"/);
    expect(html).toContain('Escribe un nombre de 1 a 60 caracteres.');
    expect(html).toContain('Creando enlace…');
    expect(html).toMatch(/disabled=""/);
    expect(html).toMatch(/<form[^>]*aria-labelledby="care-link-form-title"/);
    expect(read('src/presentation/web/components/CareLinksPanel.tsx')).toMatch(/role="dialog" aria-modal="true" aria-labelledby=\{labelId\}/);
  });
});

describe('T2057 resultado de la creación: token una sola vez (INV-ENL15-010)', () => {
  const created = (over: Partial<Parameters<typeof CreatedLink>[0]> = {}): string =>
    renderToStaticMarkup(h(CreatedLink, { label: 'María', petName: 'Luna', url: 'https://argos.test/c/#TOKEN', expiresAt: '2026-12-02T15:00:00.000Z', copyMessage: null, confirmClose: false, onCopy: noop, onDone: noop, onCloseAnyway: noop, onBack: noop, ...over }));
  it('muestra el enlace en un área de solo lectura con «Copiar enlace», «Listo» y el aviso de una sola vez', () => {
    const html = created();
    expect(html).toContain('Enlace creado para María');
    expect(html).toContain('Este enlace se muestra una sola vez. Cópialo y compártelo ahora. Si lo pierdes, revoca este enlace y crea otro.');
    expect(html).toMatch(/<textarea[^>]*readOnly=""|<textarea[^>]*readonly=""/i);
    expect(html).toContain('https://argos.test/c/#TOKEN');
    expect(html).toContain('Copiar enlace');
    expect(html).toContain('Listo');
    expect(html).toContain('Vence el miércoles 2 dic a las 10:00 (hora de Bogotá).');
    expect(html).toContain('Quien lo abra podrá ver las rutinas de hoy de Luna y marcarlas como hechas.');
    expect(html).not.toContain('Aún no copiaste el enlace');
  });
  it('cerrar sin copiar pide confirmación en línea; el resultado de copiar va en la región de estado', () => {
    const html = created({ confirmClose: true });
    expect(html).toContain('Aún no copiaste el enlace y no se podrá volver a ver. ¿Cerrar de todos modos?');
    expect(html).toContain('Cerrar sin copiar');
    expect(html).toContain('Volver');
    expect(created({ copyMessage: v.CARE_LINK_COPIED })).toMatch(/role="status"[^>]*><p[^>]*>Enlace copiado\./);
    expect(v.closeNeedsConfirmation(false)).toBe(true);
    expect(v.closeNeedsConfirmation(true)).toBe(false);
  });
  it('[INV-ENL15-010] el token no toca ningún almacén ni la URL: ni localStorage, sessionStorage, IndexedDB, cookie ni history', () => {
    for (const file of ['src/presentation/web/components/CareLinksPanel.tsx', 'src/presentation/web/care-link-api.ts', 'src/presentation/web/care-link-view.ts']) {
      expect(read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie|history\.(push|replace)State|useSearchParams/);
    }
    expect(v.absoluteLinkUrl('https://argos.test', `/c/#${'a'.repeat(43)}`)).toBe(`https://argos.test/c/#${'a'.repeat(43)}`);
  });
});

describe('T2057 lista y revocación en 1 clic (REQ-ENL15-005, REQ-ENL15-008, D4A)', () => {
  const list = (links: readonly CareLinkView[]): string => renderToStaticMarkup(h(CareLinkList, { links, busy: false, onRevoke: noop }));
  it('activos con «Revocar» (nombre accesible con el nombre del enlace), vencidos y revocados sin botón; sin token ni URL', () => {
    const html = list([link(), link({ id: 'a2', label: 'Pedro', state: 'EXPIRED' }), link({ id: 'a3', label: 'Ana', state: 'REVOKED', revokedAt: '2026-11-30T13:05:00.000Z' })]);
    expect(html).toContain('Activos');
    expect(html).toContain('Vencidos y revocados · últimos 30 días');
    expect(html).toContain('aria-label="Revocar enlace de María — fin de semana"');
    expect(html.match(/>Revocar</g)).toHaveLength(1);
    expect(html).toContain('Activo');
    expect(html).toContain('Vencido');
    expect(html).toContain('Revocado');
    expect(html).not.toMatch(/token|\/c\/#|https?:\/\//i);
    expect(html).not.toMatch(/role="alertdialog"|role="dialog"/);
  });
  it('sin activos dice «No hay enlaces temporales activos.»; el grupo histórico se pliega con más de 3 filas', () => {
    expect(list([])).toContain('No hay enlaces temporales activos.');
    expect(list([])).not.toContain('Vencidos y revocados');
    const many = [1, 2, 3, 4].map((n) => link({ id: `h${n}`, state: 'EXPIRED' }));
    expect(list(many)).toMatch(/<details[\s\S]*<summary[^>]*>Vencidos y revocados · últimos 30 días/);
    expect(list(many.slice(0, 3))).not.toContain('<details');
  });
  it('contador «n de 3 enlaces activos» y aviso con el tope', () => {
    expect(v.careLinkCounter(2)).toBe('2 de 3 enlaces activos');
    expect(v.careLinkCounter(3)).toBe('3 de 3 enlaces activos. Revoca uno para crear otro.');
    expect(v.careLinkRevoked('Ana')).toBe('Enlace de Ana revocado. Ya no funciona.');
  });
  it('revocar no abre diálogo ni confirmación (D4A): el código de la sección llama a revoke directo', () => {
    const source = read('src/presentation/web/components/CareLinksPanel.tsx');
    expect(source).toMatch(/onRevoke=\{\(l\) => void revoke\(l\)\}/);
    expect(source).not.toMatch(/confirmRevoke|Confirmar la revocación/);
  });
});

describe('T2057 opt-in por rutina de medicación (D2A, D3A, MAG-E-01)', () => {
  const fieldset = (over: Partial<Parameters<typeof OptInFieldset>[0]> = {}): string => renderToStaticMarkup(h(OptInFieldset, { routines: [], optIns: [], confirming: null, busy: false, onToggle: noop, onConfirm: noop, onCancel: noop, ...over }));
  it('un solo fieldset con la leyenda del acta, el texto fijo y la casilla apagada por defecto', () => {
    const r = routine(1);
    const html = fieldset({ routines: [r], optIns: [opt(r, { eligible: true, ineligibleReason: null })] });
    expect(html.match(/<fieldset/g)).toHaveLength(1);
    expect(html).toContain('Medicación visible en enlaces temporales');
    expect(html).toContain('Por defecto, la medicación no aparece en los enlaces. Activa solo las rutinas que quieras que alguien pueda ver y marcar.');
    expect(html).toContain('No actives insulina ni dosis que dependan de una medición, medicación controlada, ni tratamientos agudos o postoperatorios.');
    expect(html).toContain('Pastilla 1 · 5 mg · 08:00, 20:00');
    expect(html).toContain('No visible en enlaces');
    expect(html).not.toMatch(/type="checkbox"[^>]*checked=""/);
    expect(html).not.toMatch(/disabled=""/);
  });
  it('sin opt-in cargado la casilla queda bloqueada (no se asume elegibilidad); sin medicación activa dice «No tienes rutinas de medicación activas.»', () => {
    expect(fieldset({ routines: [routine(1)], optIns: null })).toMatch(/disabled=""/);
    expect(fieldset({ routines: [routine(2, { kind: 'MEAL' }), routine(3, { active: false })] })).toContain('No tienes rutinas de medicación activas.');
  });
  it.each([
    ['RECENT_VERSION', 'No disponible en enlaces: cambió hace menos de 14 días.'],
    ['FUTURE_EFFECTIVE', 'No disponible en enlaces: empieza más adelante.'],
    ['DOSE_ABOVE_THRESHOLD', 'No disponible en enlaces: la dosis supera el límite que permite un enlace.'],
    ['EXPIRED', 'No disponible en enlaces: la rutina ya terminó.'],
  ] as const)('no elegible (%s): casilla disabled y motivo visible, no tooltip', (reason, text) => {
    const r = routine(1);
    const html = fieldset({ routines: [r], optIns: [opt(r, { ineligibleReason: reason })] });
    expect(html).toMatch(/type="checkbox"[^>]*disabled=""|disabled=""[^>]*type="checkbox"/);
    expect(html).toContain(text);
    expect(html).not.toContain('title=');
  });
  it('NOT_OPTED_IN no es motivo que mostrar: la casilla de una rutina elegible apagada está habilitada', () => {
    expect(v.optInReasonText('NOT_OPTED_IN')).toBeNull();
    expect(v.optInReasonText(null)).toBeNull();
    expect(v.optInDisabled({ enabled: false, ineligibleReason: 'NOT_OPTED_IN' })).toBe(false);
    expect(v.optInDisabled({ enabled: false, ineligibleReason: 'DOSE_ABOVE_THRESHOLD' })).toBe(true);
    // una ya activa siempre se puede apagar, aunque haya dejado de ser elegible
    expect(v.optInDisabled({ enabled: true, ineligibleReason: 'EXPIRED' })).toBe(false);
  });
  it('rutina activa: casilla marcada y «Visible en enlaces desde el {dd mmm}»', () => {
    const r = routine(1);
    const html = fieldset({ routines: [r], optIns: [opt(r, { enabled: true, enabledAt: '2026-11-29T15:00:00.000Z', eligible: true, ineligibleReason: null })] });
    expect(html).toMatch(/checked=""/);
    expect(html).toContain('Visible en enlaces desde el 29 nov');
  });
  it('confirmación en línea al activar: muestra las instrucciones actuales, «Permitir en enlaces» y «Cancelar»; no es modal', () => {
    const r = routine(1, { instructions: 'Dar con comida' });
    const html = fieldset({ routines: [r], optIns: [opt(r, { eligible: true, ineligibleReason: null })], confirming: r.id });
    expect(html).toContain('Mostrar «Pastilla 1» en enlaces temporales');
    expect(html).toContain('Quien tenga un enlace verá el nombre del medicamento, la dosis y las instrucciones, y podrá marcar la toma como hecha.');
    expect(html).toContain('Instrucciones actuales: «Dar con comida»');
    expect(html).toContain('Revisa que las instrucciones no incluyan diagnósticos ni datos clínicos.');
    expect(html).toContain('Permitir en enlaces');
    expect(html).toContain('Cancelar');
    expect(html).toMatch(/role="group"/);
    expect(html).not.toContain('aria-modal');
    expect(v.optInInstructions('')).toBe('Esta rutina no tiene instrucciones.');
  });
  it('el foco entra en «Cancelar» y en «Volver» desde un efecto tras el render, no antes de que existan', () => {
    const source = read('src/presentation/web/components/CareLinksPanel.tsx');
    expect(source).toMatch(/useEffect\(\(\) => \{\s*if \(confirming !== null\) focusId\(`\$\{optInBoxId\(confirming\)\}-cancel`\);\s*\}, \[confirming\]\)/);
    expect(source).toMatch(/useEffect\(\(\) => \{\s*if \(confirmingClose\) focusId\('care-link-back'\);\s*\}, \[confirmingClose\]\)/);
    expect(source).not.toMatch(/setConfirming\(r\.id\);\s*focusId/);
    expect(source).not.toMatch(/confirmClose: true \}\);\s*focusId/);
  });
  it('avisos de éxito y de nueva versión literales del acta', () => {
    expect(v.optInEnabledNotice('Pastilla')).toBe('«Pastilla» ya se muestra en enlaces temporales.');
    expect(v.optInDisabledNotice('Pastilla')).toBe('«Pastilla» ya no se muestra en enlaces temporales.');
    expect(v.OPTIN_FAILED).toBe('No pudimos cambiar esta rutina. Actualizamos la lista.');
    expect(v.optInVersionedNotice('Pastilla')).toBe('Cambiaste «Pastilla»: ya no se muestra en enlaces temporales. Vuelve a activarla en «Enlaces temporales» si la necesitas.');
  });
  it('insignia de solo lectura en la lista de rutinas, solo para medicación, con «Cambiar» que lleva a la casilla', () => {
    expect(v.optInBadge(false)).toBe('En enlaces temporales: No');
    expect(v.optInBadge(true)).toBe('En enlaces temporales: Sí');
    const source = read('src/presentation/web/components/CarePanel.tsx');
    expect(source).toMatch(/r\.kind !== 'MEDICATION' \|\| optIns === null \? null/);
    expect(source).toMatch(/onClick=\{\(\) => focusOptIn\(r\.id\)\}/);
    expect(source).toMatch(/<CareLinksSection\b/);
    expect(source).toMatch(/useMemo\(\(\) => createCareLinkApi\(\), \[\]\)/);
  });
});

describe('T2057 vencidas y trazas (D5A, REQ-ENL15-004)', () => {
  it('OVERDUE de comida, paseo y otra tarea conserva «Marcar como hecha»; el de medicación no (MAG-E-09)', () => {
    expect(v.markableFromLink('MEAL', 'OVERDUE')).toBe(true);
    expect(v.markableFromLink('WALK', 'OVERDUE')).toBe(true);
    expect(v.markableFromLink('OTHER', 'OVERDUE')).toBe(true);
    expect(v.markableFromLink('MEDICATION', 'OVERDUE')).toBe(false);
    expect(v.markableFromLink('MEDICATION', 'PENDING')).toBe(true);
    expect(v.markableFromLink('MEAL', 'DONE')).toBe(false);
  });
  it('«Nombre (enlace temporal)» se presenta tal como lo entrega el servidor, en el conflicto de doble toma', () => {
    const text = conflictText({ performedByDisplayName: 'María (enlace temporal)', performedAt: '2026-11-26T13:30:00.000Z', status: 'DONE' });
    expect(text).toBe('Ya la registró María (enlace temporal) a las 08:30 (hora de Bogotá) como hecha. Revisa el registro antes de darla de nuevo.');
  });
  it('el panel solo existe para titulares (canManageRoutines) y sigue a las rutinas', () => {
    const source = read('src/presentation/web/components/CarePanel.tsx');
    expect(source.indexOf('<CareLinksSection')).toBeGreaterThan(source.indexOf('{access.canManageRoutines ? ('));
    expect(source.indexOf('<CareLinksSection')).toBeGreaterThan(source.indexOf('<RoutinesSection'));
    expect(source).not.toMatch(/=\s*create[A-Za-z0-9]*Api\s*\(/);
  });
});
