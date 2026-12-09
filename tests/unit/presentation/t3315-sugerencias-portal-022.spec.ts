/**
 * T3315 (022, Bloque F, #34): UI del portal de sugerencias. Sin jsdom: render estático de `SuggestionsView` y `ShellHeader`, cliente HTTP con `fetch` espía y textos puros. Cubre: botón entre «Respaldo» y
 * «Acerca de» solo con la función encendida, cabecera parametrizable, formulario con contador, límites con la caja inactiva y su razón, confirmación con el personaje, aviso `suggestions-1` con
 * consentimiento (rechazarlo no impide enviar), «Tus sugerencias», zona pública oculta sin grupos y TEXTO SIEMPRE COMO TEXTO (XSS: `<script>` e `<img onerror>`).
 *
 * @implements REQ-SUG22-001, REQ-SUG22-002, REQ-SUG22-003, REQ-SUG22-005, REQ-SUG22-007, REQ-SUG22-008, REQ-SUG22-010, REQ-SUG22-013, INV-022-003, INV-022-007
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { SuggestionsView, type SuggestionsViewProps } from '../../../src/presentation/web/components/SuggestionsScreen.tsx';
import { ShellHeader } from '../../../src/presentation/web/pages/AppShell.tsx';
import { SuggestionsApiError, createSuggestionsApi, type SuggestionsConfigData } from '../../../src/presentation/web/suggestions-api.ts';
import * as V from '../../../src/presentation/web/suggestions-view.ts';

const CONFIG: SuggestionsConfigData = { headerText: 'Uno de nuestros operadores tomará tu requerimiento (a cambio de pollito)', headerPhotoUrl: 'https://media.example/suggestions/header.jpg?sig=1', textMaxChars: 1000, dailyLimit: 2, dailyRemaining: 2, pendingCap: 5, pendingRemaining: 5, resetsAt: '2026-12-09T05:00:00.000Z', noticeVersion: 'ai-1' };
const noop = (): void => undefined;
const consent = (over: Partial<NonNullable<SuggestionsViewProps['consent']>> = {}): NonNullable<SuggestionsViewProps['consent']> => ({ granted: false, busy: false, error: null, noticeOutdated: false, onAccept: noop, ...over });
const base: SuggestionsViewProps = { idPrefix: 'sug', phase: 'READY', config: CONFIG, text: '', onText: noop, fieldError: null, failure: null, pending: false, sent: null, quota: { kind: 'OPEN' }, consent: consent({ granted: true }), mine: [], roadmap: [], onSubmit: noop, onRetry: noop, onAnother: noop, onReload: noop };
const render = (over: Partial<SuggestionsViewProps> = {}): string => renderToStaticMarkup(h(SuggestionsView, { ...base, ...over }));
const nav = (suggestionsEnabled: boolean): string => renderToStaticMarkup(h(MemoryRouter, {}, h(ShellHeader, { displayName: 'Ana', pendingRequests: 0, suggestionsEnabled, onLogout: noop })));

describe('T3315 botón de la barra [REQ-SUG22-001, REQ-SUG22-010]', () => {
  it('encendida: «Sugerencias» va ENTRE «Respaldo» y «Acerca de» y enlaza a /sugerencias', () => {
    const html = nav(true);
    const at = (s: string): number => html.indexOf(s);
    expect(at('Respaldo')).toBeGreaterThan(-1);
    expect(at('Respaldo')).toBeLessThan(at('Deja tu sugerencia'));
    expect(at('Deja tu sugerencia')).toBeLessThan(at('Acerca de'));
    expect(html).toContain('href="/sugerencias"');
  });
  it('apagada: la entrada NO existe (ni gris ni oculta con CSS)', () => {
    const html = nav(false);
    expect(html).not.toContain('Sugerencias');
    expect(html).not.toContain('/sugerencias');
    expect(html).toContain('Acerca de');
  });
  it('por defecto (sin consulta aún) la entrada no se pinta', () => {
    expect(renderToStaticMarkup(h(MemoryRouter, {}, h(ShellHeader, { displayName: 'Ana', pendingRequests: 0, onLogout: noop })))).not.toContain('Sugerencias');
  });
});

describe('T3315 pantalla vacía [REQ-SUG22-001, REQ-SUG22-002]', () => {
  const html = render();
  it('cabecera parametrizable (texto y foto con alt) y formulario con etiqueta, ayuda y contador 0 / 1000', () => {
    expect(html).toContain(CONFIG.headerText);
    expect(html).toContain('src="https://media.example/suggestions/header.jpg?sig=1"');
    expect(html).toContain('alt="Foto del equipo de Tipi"');
    expect(html).toContain('Nuestro equipo de trabajo');
    expect(html).toContain('Deja tu sugerencia');
    expect(html).toContain('Máximo 1000 caracteres.');
    expect(html).toContain('0 / 1000');
    expect(html).toContain('0 de 1000 caracteres');
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Enviar<\/button>/);
    expect(html).toContain('maxLength="1000"');
  });
  it('sin foto de cabecera subida se muestra la estática por defecto (orden de Neo 022); «Enviar» siempre activo con la caja libre; sin adjuntos', () => {
    const none = render({ config: { ...CONFIG, headerPhotoUrl: null } });
    expect(none).toContain('src="/suggestions/header.jpeg"');
    expect(html).not.toMatch(/<(button|textarea)[^>]*\sdisabled=""/);
    expect(html).not.toContain('type="file"');
  });
  it('error de vacío: role=alert, aria-invalid y descrito por el error', () => {
    const bad = render({ fieldError: V.SUGGESTION_EMPTY_ERROR });
    expect(bad).toContain('role="alert"');
    expect(bad).toContain('Escribe tu sugerencia antes de enviar.');
    expect(bad).toContain('aria-invalid="true"');
    expect(bad).toMatch(/aria-describedby="[^"]*sug-error/);
  });
  it('cerca del límite: aviso en texto «Te quedan N caracteres» desde 900 (no solo color)', () => {
    expect(render({ text: 'a'.repeat(962) })).toContain('Te quedan 38 caracteres');
    expect(render({ text: 'a'.repeat(899) })).not.toContain('Te quedan');
    expect(V.counterWarning(999, 1000)).toBe('Te quedan 1 carácter');
    expect(V.counterAnnouncement(900, 1000)).toBe('Te quedan 100 caracteres');
    expect(V.counterAnnouncement(901, 1000)).toBeNull();
    expect(V.counterAnnouncement(1000, 1000)).toBe('Te quedan 0 caracteres');
  });
  it('el texto escrito es un valor de la caja, nunca HTML', () => {
    const xss = render({ text: '<script>alert(1)</script><img src=x onerror=alert(1)>' });
    expect(xss).not.toContain('<script>');
    expect(xss).not.toMatch(/<img[^>]*onerror/);
    expect(xss).toContain('&lt;script&gt;');
  });
});

describe('T3315 límites [REQ-SUG22-008]', () => {
  it('diario: texto del inbox, caja y «Enviar» inactivos con su razón en texto', () => {
    const html = render({ quota: V.quotaState({ ...CONFIG, dailyRemaining: 0 }) });
    expect(html).toContain('¡Uf! Hoy ya enviaste 2 sugerencias y nuestros operadores se fueron a comerse su pollito. Vuelve mañana para enviarnos más ideas.');
    expect(html).toContain('La caja se activa de nuevo mañana.');
    expect(html).toMatch(/<textarea[^>]*\sdisabled=""/);
    expect(html).toMatch(/<button[^>]*\sdisabled=""[^>]*>Enviar<\/button>|<button[^>]*type="submit"[^>]*\sdisabled=""/);
  });
  it('pendientes: texto del inbox y razón; concordancia con 1', () => {
    const html = render({ quota: V.quotaState({ ...CONFIG, pendingRemaining: 0 }) });
    expect(html).toContain('Ya tienes 5 sugerencias en la bandeja de revisión de nuestros operadores. Apenas el equipo revise alguna, se te liberará espacio para enviar una nueva.');
    expect(html).toContain('Cuando se libere un cupo podrás escribir otra.');
    expect(V.dailyLimitText(1)).toContain('Hoy ya enviaste 1 sugerencia y');
    expect(V.pendingCapText(1)).toContain('Ya tienes 1 sugerencia en la bandeja');
  });
  it('muestra «{dailyLimit} sugerencias al día» leído del servidor (el borrado no devuelve el cupo)', () => {
    expect(render()).toContain('2 sugerencias al día');
    expect(render({ config: { ...CONFIG, dailyLimit: 5 } })).toContain('5 sugerencias al día');
    expect(V.dailyQuotaNote(1)).toBe('1 sugerencia al día');
  });
  it('el diario tiene prioridad sobre el de pendientes; abierto = ninguno', () => {
    expect(V.quotaState({ ...CONFIG, dailyRemaining: 0, pendingRemaining: 0 }).kind).toBe('DAILY');
    expect(V.quotaState(CONFIG).kind).toBe('OPEN');
  });
  it('errores del servidor se traducen sin códigos: 429 con su limit, 422 inválido, 404 apagado, el resto genérico con Reintentar', () => {
    const cfg = { dailyLimit: 2, pendingCap: 5 };
    expect(V.sendFailureView(new SuggestionsApiError('ERR-SUG-DAILY-LIMIT', 429, 3, '2026-12-09T05:00:00.000Z'), cfg)).toMatchObject({ kind: 'QUOTA', state: 'DAILY' });
    expect((V.sendFailureView(new SuggestionsApiError('ERR-SUG-DAILY-LIMIT', 429, 3), cfg) as { text: string }).text).toContain('enviaste 3 sugerencias');
    expect(V.sendFailureView(new SuggestionsApiError('ERR-SUG-PENDING-CAP', 429, 5), cfg)).toMatchObject({ kind: 'QUOTA', state: 'PENDING' });
    expect(V.sendFailureView(new SuggestionsApiError('ERR-SUG-INVALID', 422), cfg).kind).toBe('INVALID');
    expect(V.sendFailureView(new SuggestionsApiError('SUGGESTIONS-DISABLED', 404), cfg).kind).toBe('DISABLED');
    for (const e of [new SuggestionsApiError('ERR-X', 500), new Error('red'), 'x']) {
      const v = V.sendFailureView(e, cfg);
      expect(v).toMatchObject({ kind: 'GENERIC', retry: true });
      expect(JSON.stringify(v)).not.toMatch(/ERR-|500/);
    }
  });
  it('error genérico: role=alert con el texto aprobado y el botón «Reintentar»; el texto escrito se conserva', () => {
    const html = render({ text: 'Mi idea', failure: V.sendFailureView(new Error('x'), CONFIG) });
    expect(html).toContain('No pudimos enviar tu sugerencia. Tu texto sigue aquí; inténtalo de nuevo en un momento.');
    expect(html).toContain('Reintentar');
    expect(html).toContain('>Mi idea</textarea>');
  });
});

describe('T3315 confirmación con el personaje [REQ-SUG22-003, REQ-SUG22-013]', () => {
  const sent = { id: 'i', createdAt: 'c', operator: { name: 'Mara', photoUrl: 'https://media.example/suggestions/operators/m.jpg?sig=2', message: '¡Tienes suerte! Mara tomó tu requerimiento.' }, analysis: 'NOT_ANALYZED' as const, dailyRemaining: 1, pendingRemaining: 4 };
  it('reemplaza el formulario: nombre como h3 enfocable, mensaje, foto con alt, texto para lector y «Enviar otra sugerencia»; sin línea de clasificación', () => {
    const html = render({ sent });
    expect(html).toContain('<h3');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('Mara');
    expect(html).toContain('¡Tienes suerte! Mara tomó tu requerimiento.');
    expect(html).toContain('alt="Foto de Mara"');
    expect(html).toContain('Sugerencia enviada.');
    expect(html).toContain('Enviar otra sugerencia');
    expect(html).toMatch(/data-testid="operator-card"[^>]*>|<div class="mt-6 grid[^"]*bg-lime\/30[^"]*" data-testid="operator-card"/); // tarjeta propia con aire superior y acento Tipi
    expect(html).not.toContain('<form');
    expect(html).not.toContain('Clasificado como');
  });
  it('[#34] ANALYZED con categoría: «Clasificado como: …» como texto; NOT_ANALYZED o sin categoría no la muestra', () => {
    const html = render({ sent: { ...sent, analysis: 'ANALYZED' as const, category: 'Mejora UX/UI' } });
    expect(html).toContain('Clasificado como:');
    expect(html).toContain('Mejora UX/UI');
    expect(render({ sent: { ...sent, analysis: 'ANALYZED' as const, category: '<b>x</b>' } })).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(render({ sent: { ...sent, analysis: 'ANALYZED' as const } })).not.toContain('Clasificado como');
  });
  it('sin foto y sin estática por defecto (operador no inicial): sin <img> del personaje', () => {
    expect(render({ sent: { ...sent, operator: { ...sent.operator, name: 'Otro', photoUrl: null } }, config: { ...CONFIG, headerPhotoUrl: null } }).match(/<img/g)?.length).toBe(1); // solo la cabecera estática
  });
  it('XSS: nombre y mensaje del personaje salen escapados como texto', () => {
    const evil = render({ sent: { ...sent, operator: { name: '<script>alert(1)</script>', photoUrl: null, message: '<img src=x onerror=alert(1)>' } } });
    expect(evil).not.toContain('<script>');
    expect(evil).not.toMatch(/<img[^>]*onerror/);
    expect(evil).toContain('&lt;script&gt;');
    expect(evil).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });
});

describe('T3315 (E1) consentimiento unico de IA: Sugerencias no tiene aviso ni retiro propios [REQ-SUG22-005, REQ-SUG22-017, INV-022-015]', () => {
  it('version vigente ai-1 (aviso unificado) y, sin consentimiento, solo la razon de §3 + enlaces legales + «Activar funciones de IA» (sin aviso propio)', () => {
    expect(V.SUGGESTIONS_NOTICE_VERSION).toBe('ai-1');
    const html = render({ consent: consent({ granted: false }) });
    expect(html).toContain('Para enviar una sugerencia necesitas activar las funciones de IA. Tus sugerencias se clasifican y agrupan con inteligencia artificial para que el equipo las atienda mejor.');
    expect(html).toContain('Las sugerencias se clasifican y agrupan con inteligencia artificial, por eso necesitas activar las funciones de IA. Más detalle en los');
    expect(html).toContain('Activar funciones de IA');
    expect(html).toContain('href="/terminos"');
    expect(html).toContain('href="/privacidad"');
    expect(html).not.toContain('Antes de empezar: aviso de privacidad');
    expect(html).not.toContain('puedes enviarla igual');
    expect(html).not.toContain('No, enviar sin análisis con IA');
    expect(html).not.toContain('PENDIENTE');
  });
  it('[orden de Neo 022] sin consentimiento de IA: caja y «Enviar» DESHABILITADOS con la razon visible (el servidor es la autoridad: 403)', () => {
    const html = render({ consent: consent({ granted: false }) });
    expect(html).toMatch(/<textarea[^>]*\sdisabled=""/);
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*\sdisabled=""/);
    expect(html).toContain(V.SUGGESTION_CONSENT_FIRST);
    expect(V.SUGGESTION_CONSENT_FIRST).toMatch(/necesitas activar las funciones de IA/);
  });
  it('[orden de Neo 022] con consentimiento otorgado: caja y «Enviar» activos, sin bloque de consentimiento y SIN boton de retiro (vive en Mi perfil)', () => {
    const html = render({ consent: consent({ granted: true }) });
    expect(html).not.toMatch(/<textarea[^>]*\sdisabled=""/);
    expect(html).not.toMatch(/<button[^>]*type="submit"[^>]*\sdisabled=""/);
    expect(html).not.toContain(V.SUGGESTION_CONSENT_FIRST);
    expect(html).not.toContain('Retirar mi consentimiento');
    expect(html).not.toContain('Aviso de privacidad');
  });
  it('[orden de Neo 022] la tarjeta del operador no limita el mensaje con max-w-prose (aprovecha el ancho)', () => {
    const html = render({ sent: { id: 'i', createdAt: 'c', operator: { name: 'Mara', photoUrl: null, message: 'Mensaje largo del operador.' }, analysis: 'NOT_ANALYZED' as const, dailyRemaining: 1, pendingRemaining: 4 } });
    expect(html).toContain('data-testid="operator-card"');
    expect(html).not.toContain('max-w-prose');
  });
  it('aviso desactualizado pide recargar y no deja aceptar', () => {
    const o = render({ consent: consent({ noticeOutdated: true }) });
    expect(o).toContain('Recarga la página');
  });
  it('el error 403 ERR-SUG-AI-CONSENT-REQUIRED se traduce a la razon de §3 (sin codigos)', () => {
    const out = V.sendFailureView(new SuggestionsApiError('ERR-SUG-AI-CONSENT-REQUIRED', 403), { dailyLimit: 2, pendingCap: 5 });
    expect(out).toEqual({ kind: 'CONSENT', text: 'Para enviar una sugerencia necesitas activar las funciones de IA. Tus sugerencias se clasifican y agrupan con inteligencia artificial para que el equipo las atienda mejor.' });
  });
  it('«Mis sugerencias»: «Borrar» con confirmacion en linea (borrado propio, REQ-SUG22-018)', () => {
    const mine = [{ id: 'a1', text: 'mi texto', createdAt: 'c', status: 'Pending Review' as const }];
    const closed = render({ mine, deleting: { confirmId: null, busy: false, error: null, onAsk: noop, onCancel: noop, onConfirm: noop } });
    expect(closed).toContain('>Borrar<');
    const open = render({ mine, deleting: { confirmId: 'a1', busy: false, error: null, onAsk: noop, onCancel: noop, onConfirm: noop } });
    expect(open).toContain('¿Borrar esta sugerencia?');
    expect(open).toContain('Sí, borrar');
  });
});

describe('T3315 «Tus sugerencias» y zona pública [REQ-SUG22-007, REQ-SUG22-013, INV-022-003]', () => {
  it('zona pública oculta entera sin grupos; con grupos: título curado, categoría y etapa «Planeada»/«En curso»', () => {
    expect(render()).not.toContain('En esto estamos trabajando');
    const html = render({ roadmap: [{ publicTitle: 'Gráfica de peso más grande', category: 'Mejora UX/UI', status: 'In Progress' }, { publicTitle: 'Exportar en PDF', category: 'Nueva funcionalidad', status: 'Planned' }] });
    expect(html).toContain('En esto estamos trabajando');
    expect(html).toContain('Gráfica de peso más grande');
    expect(html).toContain('En curso');
    expect(html).toContain('Planeada');
    expect(html).not.toMatch(/In Progress|Planned/);
  });
  it('XSS: títulos públicos y mis sugerencias salen como texto', () => {
    const html = render({ roadmap: [{ publicTitle: '<img src=x onerror=alert(1)>', category: '<script>x</script>', status: 'Planned' }], mine: [{ id: '1', text: '<script>alert(1)</script>', createdAt: 'c', status: 'Pending Review' }] });
    expect(html).not.toContain('<script>');
    expect(html).not.toMatch(/<img[^>]*onerror/);
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('En revisión');
  });
  it('[REQ-SUG22-016] la descripción pública va bajo el título como TEXTO; sin descripción no hay línea; XSS escapado', () => {
    const html = render({ roadmap: [{ publicTitle: 'Con descripción', publicDescription: 'Mostraremos tu gráfica <img src=x onerror=alert(1)>', category: 'Otro', status: 'Planned' }, { publicTitle: 'Sin descripción', category: 'Otro', status: 'In Progress' }] });
    expect(html).toContain('data-testid="roadmap-description"');
    expect(html.match(/data-testid="roadmap-description"/g)).toHaveLength(1);
    expect(html.indexOf('Con descripción')).toBeLessThan(html.indexOf('data-testid="roadmap-description"'));
    expect(html).toContain('Mostraremos tu gráfica &lt;img src=x onerror=alert(1)&gt;');
    expect(html).not.toMatch(/<img[^>]*onerror/);
  });
  it('«Tus sugerencias» solo aparece si hay propias; el estado se rotula en español', () => {
    expect(render()).not.toContain('Tus sugerencias');
    expect(V.statusLabel('Planned')).toBe('Planeada');
    expect(V.statusLabel('In Progress')).toBe('En curso');
    expect(V.statusLabel('Desconocido')).toBe('En revisión');
  });
  it('el código de las vistas no usa innerHTML ni dangerouslySetInnerHTML ni almacenamiento del navegador', () => {
    for (const f of ['components/SuggestionsScreen.tsx', 'suggestions-view.ts', 'suggestions-api.ts', 'pages/SuggestionsPage.tsx']) {
      const text = readFileSync(new URL(`../../../src/presentation/web/${f}`, import.meta.url), 'utf8');
      expect(text, f).not.toMatch(/dangerouslySetInnerHTML|innerHTML|localStorage|sessionStorage|indexedDB|document\.cookie/);
    }
  });
});

describe('T3315 cargando y error de carga', () => {
  it('cargando: aria-busy; error: mensaje y «Reintentar» (sin códigos)', () => {
    expect(render({ phase: 'LOADING', config: null })).toContain('aria-busy="true"');
    const err = render({ phase: 'LOAD_ERROR', config: null });
    expect(err).toContain('No hemos podido cargar las sugerencias');
    expect(err).toContain('Reintentar');
  });
});

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' } });
const api = (response: Response): { a: ReturnType<typeof createSuggestionsApi>; spy: ReturnType<typeof vi.fn> } => {
  const spy = vi.fn(async () => response.clone());
  return { a: createSuggestionsApi(spy as unknown as typeof fetch), spy };
};
const call = (spy: ReturnType<typeof vi.fn>, n = 0): { url: string; method: string; headers: Record<string, string>; body?: string } => {
  const [url, init] = spy.mock.calls[n] as [string, RequestInit];
  return { url, method: String(init.method), headers: init.headers as Record<string, string>, ...(typeof init.body === 'string' ? { body: init.body } : {}) };
};

describe('T3315 cliente HTTP [INV-AUTH-007, REQ-SUG22-010]', () => {
  it('config, envío, consentimiento y retiro: rutas, X-Argos-Request y cuerpos cerrados', async () => {
    let r = api(json(CONFIG));
    expect(await r.a.config()).toEqual(CONFIG);
    expect(call(r.spy)).toMatchObject({ url: '/api/suggestions/config', method: 'GET', headers: { 'X-Argos-Request': '1' } });
    r = api(json({ id: 'i', createdAt: 'c', operator: { name: 'Mara', photoUrl: null, message: 'm' }, analysis: 'NOT_ANALYZED', dailyRemaining: 1, pendingRemaining: 4 }, 201));
    await r.a.send('hola');
    expect(call(r.spy)).toMatchObject({ url: '/api/suggestions', method: 'POST', body: JSON.stringify({ text: 'hola' }) });
    r = api(json({ purpose: 'SUGGESTIONS', noticeVersion: 'ai-1', granted: true, grantedAt: 't' }));
    expect((await r.a.grantConsent('ai-1')).granted).toBe(true);
    expect(call(r.spy)).toMatchObject({ url: '/api/suggestions/consent', method: 'POST', body: JSON.stringify({ noticeVersion: 'ai-1' }) });
    await r.a.getConsent();
    expect(call(r.spy, 1)).toMatchObject({ url: '/api/suggestions/consent', method: 'GET' });
    r = api(new Response(null, { status: 204 }));
    await r.a.deleteMine('a1');
    expect(call(r.spy)).toMatchObject({ url: '/api/suggestions/mine/a1', method: 'DELETE', headers: { 'X-Argos-Request': '1' } });
  });
  it('404 sin problema = función apagada (código propio); 429 conserva solo code, limit y resetsAt', async () => {
    await expect(api(new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } })).a.config()).rejects.toMatchObject({ code: 'SUGGESTIONS-DISABLED', status: 404 });
    const e = await api(json({ code: 'ERR-SUG-DAILY-LIMIT', detail: 'DETALLE-DEL-SERVIDOR', limit: 2, resetsAt: 'r' }, 429)).a.send('x').catch((x: unknown) => x);
    expect(e).toMatchObject({ code: 'ERR-SUG-DAILY-LIMIT', status: 429, limit: 2, resetsAt: 'r' });
    expect(JSON.stringify(e)).not.toContain('DETALLE-DEL-SERVIDOR');
  });
  it('respuesta mal formada = fallo cerrado; fallo de red = código inesperado status 0', async () => {
    await expect(api(json({ headerText: 1 })).a.config()).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED' });
    const failing = createSuggestionsApi((async () => Promise.reject(new Error('net'))) as unknown as typeof fetch);
    await expect(failing.config()).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED', status: 0 });
  });
  it('mine y roadmap: forma validada, primera página de 10', async () => {
    let r = api(json({ items: [{ id: '1', text: 't', createdAt: 'c', status: 'Planned' }], nextCursor: null }));
    expect(await r.a.mine()).toEqual([{ id: '1', text: 't', createdAt: 'c', status: 'Planned' }]);
    expect(call(r.spy).url).toBe('/api/suggestions/mine?limit=10');
    r = api(json({ items: [{ publicTitle: 't', category: 'Otro', status: 'Planned' }] }));
    expect(await r.a.roadmap()).toHaveLength(1);
    r = api(json({ items: [{ publicTitle: 't', publicDescription: 'd', category: 'Otro', status: 'Planned' }, { publicTitle: 'u', publicDescription: 5, category: 'Otro', status: 'Planned' }] }));
    expect(await r.a.roadmap()).toEqual([{ publicTitle: 't', publicDescription: 'd', category: 'Otro', status: 'Planned' }, { publicTitle: 'u', category: 'Otro', status: 'Planned' }]);
    await expect(api(json({ items: [{ publicTitle: 't', category: 'Otro', status: 'Done' }] })).a.roadmap()).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED' });
  });
});
