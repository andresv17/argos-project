import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { NotificationApiError as NotificationApiErrorType } from '../../../src/presentation/web/notifications-api.ts';
import type * as ComponentModule from '../../../src/presentation/web/components/NotificationPreferences.tsx';
import type * as ApiModule from '../../../src/presentation/web/notifications-api.ts';

/** Carga diferida: si T2254 aún no existe, CADA prueba falla por «módulo ausente» (rojo por la razón correcta) en lugar de romper la colección del archivo. */
const settled = await Promise.allSettled([
  import('../../../src/presentation/web/notifications-api.ts'),
  import('../../../src/presentation/web/components/NotificationPreferences.tsx'),
]);
function need<T>(index: 0 | 1, label: string): T {
  const r = settled[index]!;
  if (r.status === 'rejected') throw new Error(`ROJO T2254: falta el módulo ${label} (${String((r.reason as Error).message).split('\n')[0]})`);
  return r.value as T;
}
const apiMod = (): typeof ApiModule => need<typeof ApiModule>(0, 'src/presentation/web/notifications-api.ts');
const compMod = (): typeof ComponentModule => need<typeof ComponentModule>(1, 'src/presentation/web/components/NotificationPreferences.tsx');
type PreferencesApiLike = ComponentModule.PreferencesApiLike;
type NotificationApiError = NotificationApiErrorType;

/**
 * T2251 (Feature 016, Bloque E, GH #96; PRUEBAS ROJAS hasta T2254; `/keymaker`): interfaz de «Notificaciones» en Mi cuenta según el acta `sati-016-bloqueE-2026-11-30.md` (§2, §3, §4, §6) SIN jsdom
 * (patrón del repo: vista pura con `renderToStaticMarkup` + función de guardado pura con `fetch` inyectado). Nombres accesibles EXACTOS de las tres casillas, `aria-describedby`, «Siempre activa» sin
 * control `disabled`, `PUT` con las tres claves y SIN `actionRequired`, fallo de red que revierte con el mensaje exacto en `role="status"`, `429` con la segunda frase, `GET` fallido sin casillas.
 *
 * Contrato que T2254 debe cumplir (módulos nuevos):
 *  - `src/presentation/web/notifications-api.ts`: `createNotificationPreferencesApi(fetchImpl?)` -> `{ get(), put(update) }`; `NotificationApiError { code, status, retryAfterSeconds }`.
 *  - `src/presentation/web/components/NotificationPreferences.tsx`: `NotificationPreferencesView` (pura), `savePreferenceChange({ api, confirmed, key, next })`, `PREF_SAVE_ERROR`,
 *    `PREF_RATE_LIMITED_SUFFIX`, `PREF_LOAD_ERROR`; el contenedor `NotificationPreferences` usa `useMemo(() => apiProp ?? createNotificationPreferencesApi(), [apiProp])`.
 *
 * @implements REQ-PRE16-001, REQ-PRE16-002, REQ-PRE16-004, NFR-016-001, INV-NOT16-005
 * Cubre SC-016-016, SC-016-017
 */
type Prefs = { caregiver: boolean; activity: boolean; healthQr: boolean };
const ALL_ON: Prefs = { caregiver: true, activity: true, healthQr: true };
const NAMES = { caregiver: 'Modo cuidador', activity: 'Actividad de co-propietarios y de la Manada', healthQr: 'Salud y QR' } as const;
const KEYS = Object.keys(NAMES) as Array<keyof Prefs>;
const noop = (): void => undefined;
const read = (path: string): string => readFileSync(path, 'utf8');

type ViewProps = Parameters<typeof ComponentModule.NotificationPreferencesView>[0];
const view = (over: Partial<ViewProps> = {}): string =>
  renderToStaticMarkup(h(compMod().NotificationPreferencesView, { preferences: ALL_ON, loadFailed: false, saving: false, status: null, onToggle: noop, onRetry: noop, ...over } as ViewProps));

/** Etiqueta de apertura del primer elemento que cumple `pattern` y sus atributos. */
function attrsOf(markup: string, pattern: RegExp): Record<string, string> {
  const tag = markup.match(pattern)?.[0] ?? '';
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z-]+)(?:="([^"]*)")?/g)) out[m[1]!] = m[2] ?? '';
  return out;
}
const inputOf = (markup: string, key: string): Record<string, string> => attrsOf(markup, new RegExp(`<input[^>]*id="pref-${key}"[^>]*>`));

interface Call { readonly url: string; readonly init: RequestInit }
function fakeFetch(status: number, body: unknown, calls: Call[] = [], headers: Record<string, string> = {}): typeof fetch {
  return (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json', ...headers } });
  }) as unknown as typeof fetch;
}
const apiOver = (f: typeof fetch): PreferencesApiLike => apiMod().createNotificationPreferencesApi(f);

describe('T2251 (5) casillas con nombre accesible exacto, estado y descripción (REQ-PRE16-001, REQ-PRE16-004; acta §2, §3, §6)', () => {
  it('[REQ-PRE16-001] tres <input type="checkbox"> nativos con id pref-<clave>, un <label for> con el nombre EXACTO y aria-describedby a una descripción visible; sin role="switch"', () => {
    const markup = view();
    for (const key of KEYS) {
      const input = inputOf(markup, key);
      expect(input['type'], key).toBe('checkbox');
      expect(input['aria-describedby'], key).toBe(`pref-${key}-desc`);
      expect(markup, key).toMatch(new RegExp(`<label[^>]*for="pref-${key}"[^>]*>[\\s\\S]*?${NAMES[key].replace(/\//g, '\\/')}[\\s\\S]*?</label>`));
      expect(markup, key).toMatch(new RegExp(`<p[^>]*id="pref-${key}-desc"[^>]*>[^<]+</p>`));
    }
    expect(markup).not.toContain('role="switch"');
    expect((markup.match(/type="checkbox"/g) ?? []).length).toBe(3);
  });

  it('[REQ-PRE16-004] el estado lo da el atributo nativo checked: refleja cada valor y no inventa un valor por defecto', () => {
    const markup = view({ preferences: { caregiver: false, activity: true, healthQr: false } });
    expect(inputOf(markup, 'caregiver')).not.toHaveProperty('checked');
    expect(inputOf(markup, 'activity')).toHaveProperty('checked');
    expect(inputOf(markup, 'healthQr')).not.toHaveProperty('checked');
  });

  it('[H-16-12 d][INV-NOT16-001] las descripciones no llevan códigos internos (CARE_, QR_, RECORD_) ni datos personales; el nombre de la categoría no se repite en su descripción', () => {
    const markup = view();
    for (const key of KEYS) {
      const desc = markup.match(new RegExp(`id="pref-${key}-desc"[^>]*>([^<]+)</p>`))?.[1] ?? '';
      expect(desc.length, key).toBeGreaterThan(20);
      expect(desc, key).not.toMatch(/CARE_|QR_|RECORD_|ALBUM_|SCENE_|VACCINE_|microchip|@/);
      expect(desc, key).not.toContain(NAMES[key]);
    }
  });

  it('[H-16-07][NFR-016-001] cada fila interactiva es una <label> de al menos 48 px (min-h-12) y el controlado nunca lleva disabled (ni siquiera guardando); el <fieldset> marca aria-busy al guardar', () => {
    const idle = view();
    const busy = view({ saving: true });
    for (const markup of [idle, busy]) for (const key of KEYS) expect(inputOf(markup, key), key).not.toHaveProperty('disabled');
    expect((idle.match(/<label[^>]*class="[^"]*\bmin-h-12\b[^"]*"/g) ?? []).length).toBe(3);
    expect(idle).toMatch(/<fieldset[^>]*>\s*<legend[^>]*>Avisos que puedes elegir<\/legend>/);
    expect(attrsOf(busy, /<fieldset[^>]*>/)['aria-busy']).toBe('true');
    expect(attrsOf(idle, /<fieldset[^>]*>/)['aria-busy']).not.toBe('true');
  });

  it('[acta §2] sección #notificaciones con h2 «Notificaciones» (tabindex -1) y aria-labelledby; sin <form> ni botón «Guardar»', () => {
    const markup = view();
    expect(attrsOf(markup, /<section[^>]*>/)).toMatchObject({ id: 'notificaciones', 'aria-labelledby': 'notificaciones-title' });
    expect(attrsOf(markup, /<h2[^>]*>/)).toMatchObject({ id: 'notificaciones-title', tabindex: '-1' });
    expect(markup).toMatch(/<h2[^>]*>Notificaciones<\/h2>/);
    expect(markup).not.toContain('<form');
    expect(markup).not.toMatch(/>\s*Guardar\s*</);
  });
});

describe('T2251 (5) «Acción requerida»: «Siempre activa» sin control disabled (REQ-PRE16-002, INV-NOT16-005)', () => {
  it('[REQ-PRE16-002] es un role="group" con aria-labelledby y aria-describedby, texto visible «Siempre activa» y explicación; SIN input, button, disabled ni role="switch" dentro', () => {
    const markup = view();
    const group = attrsOf(markup, /<div[^>]*role="group"[^>]*>/);
    expect(group['aria-labelledby']).toBe('pref-action-title');
    expect(group['aria-describedby']).toBe('pref-action-desc');
    const block = markup.slice(markup.indexOf('role="group"'));
    expect(block).toMatch(/id="pref-action-title"[^>]*>Acción requerida</);
    expect(block).toContain('Siempre activa');
    expect(block).toMatch(/id="pref-action-desc"[^>]*>[^<]*No se pueden apagar/);
    expect(block).not.toMatch(/<input|<button|disabled|role="switch"|aria-checked/);
    expect(markup).not.toMatch(/\bdisabled\b/);
  });

  it('[REQ-PRE16-002] «Acción requerida» está siempre pintada, también cargando o con el GET fallido (su valor es constante)', () => {
    for (const markup of [view({ preferences: null }), view({ preferences: null, loadFailed: true })]) {
      expect(markup).toContain('Siempre activa');
      expect(markup).toContain('id="pref-action-title"');
    }
  });
});

describe('T2251 (5) carga, error de carga y región de estado (acta §3, §4.1)', () => {
  it('[acta §4.1] cargando: «Cargando tus ajustes…» y NINGUNA casilla (no se muestra «activo» sin saberlo); section aria-busy', () => {
    const markup = view({ preferences: null });
    expect(markup).toContain('Cargando tus ajustes…');
    expect(markup).not.toContain('type="checkbox"');
    expect(attrsOf(markup, /<section[^>]*>/)['aria-busy']).toBe('true');
  });

  it('[acta §4.1][H-16-12] GET fallido: role="alert" con el texto exacto, botón «Reintentar» y ninguna casilla', () => {
    const markup = view({ preferences: null, loadFailed: true });
    expect(compMod().PREF_LOAD_ERROR).toBe('No pudimos cargar tus ajustes de avisos. No cambió nada.');
    expect(markup).toMatch(/<[a-z]+[^>]*role="alert"[^>]*>(?:<svg[\s\S]*?<\/svg><div[^>]*><span[^>]*>[^<]*<\/span>)?[^<]*No pudimos cargar tus ajustes de avisos\. No cambió nada\./);
    expect(markup).toMatch(/<button[^>]*>Reintentar<\/button>/);
    expect(markup).not.toContain('type="checkbox"');
  });

  it('[REQ-PRE16-004][acta D5] un único <p role="status"> con id notificaciones-status, SIEMPRE montado (vacío al inicio) y con el mensaje cuando lo hay', () => {
    const empty = view();
    expect(empty).toMatch(/<p[^>]*id="notificaciones-status"[^>]*role="status"[^>]*><\/p>|<p[^>]*role="status"[^>]*id="notificaciones-status"[^>]*><\/p>/);
    expect((empty.match(/role="status"/g) ?? []).length).toBe(1);
    const withError = view({ status: { kind: 'error', text: compMod().PREF_SAVE_ERROR } });
    expect(withError).toMatch(/role="status"[^>]*>[^<]*No se pudo guardar\. Tu ajuste anterior sigue activo\.</);
    expect((withError.match(/role="status"/g) ?? []).length).toBe(1);
    const saved = view({ status: { kind: 'saved', text: 'Modo cuidador: guardado.' } });
    expect(saved).toMatch(/role="status"[^>]*>[^<]*Modo cuidador: guardado\./);
  });
});

describe('T2251 (5) guardado optimista con rollback (REQ-PRE16-004; acta §4.2)', () => {
  it('[REQ-PRE16-004] el mensaje de fallo es EXACTO y el de 429 añade «Espera un momento…»', () => {
    expect(compMod().PREF_SAVE_ERROR).toBe('No se pudo guardar. Tu ajuste anterior sigue activo.');
    expect(compMod().PREF_RATE_LIMITED_SUFFIX).toMatch(/^Espera un momento/);
  });

  it('[REQ-PRE16-001][acta §9.1] el PUT lleva SIEMPRE las tres claves con el estado completo, OMITE actionRequired, usa X-Argos-Request: 1 y Content-Type JSON', async () => {
    const calls: Call[] = [];
    const next: Prefs = { caregiver: false, activity: true, healthQr: true };
    const out = await compMod().savePreferenceChange({ api: apiOver(fakeFetch(200, { ...next, actionRequired: true }, calls)), confirmed: ALL_ON, key: 'caregiver', next: false });
    expect([calls[0]?.url, calls[0]?.init.method]).toEqual(['/api/notifications/preferences', 'PUT']);
    expect(new Headers(calls[0]?.init.headers).get('x-argos-request')).toBe('1');
    expect(new Headers(calls[0]?.init.headers).get('content-type')).toMatch(/application\/json/);
    const body = JSON.parse(String(calls[0]?.init.body)) as Record<string, unknown>;
    expect(body).toEqual(next);
    expect(Object.keys(body).sort()).toEqual(['activity', 'caregiver', 'healthQr']);
    expect(body).not.toHaveProperty('actionRequired');
    expect(out).toMatchObject({ ok: true, preferences: next });
    expect((out as { message: string }).message).toBe('Modo cuidador: guardado.');
  });

  it('[REQ-PRE16-004][SC-016-016] cada casilla se guarda con el nombre de su categoría en el mensaje de éxito', async () => {
    for (const key of KEYS) {
      const next = { ...ALL_ON, [key]: false };
      const out = await compMod().savePreferenceChange({ api: apiOver(fakeFetch(200, { ...next, actionRequired: true })), confirmed: ALL_ON, key, next: false });
      expect((out as { message: string }).message, key).toBe(`${NAMES[key]}: guardado.`);
    }
  });

  it('[EDGE-016-024][REQ-PRE16-004] fallo de red (fetch rechazado): REVIERTE al último estado confirmado y devuelve el mensaje exacto', async () => {
    const confirmed: Prefs = { caregiver: true, activity: false, healthQr: true };
    const failing = (async () => { throw new TypeError('network'); }) as unknown as typeof fetch;
    const out = await compMod().savePreferenceChange({ api: apiOver(failing), confirmed, key: 'caregiver', next: false });
    expect(out).toEqual({ ok: false, preferences: confirmed, message: 'No se pudo guardar. Tu ajuste anterior sigue activo.' });
  });

  it('[REQ-PRE16-004] 5xx y 422 también revierten con el mensaje exacto (sin repetir datos del servidor)', async () => {
    for (const status of [500, 503, 422]) {
      const out = await compMod().savePreferenceChange({ api: apiOver(fakeFetch(status, { code: 'ERR-INTERNAL-UNEXPECTED', detail: 'secreto-del-servidor' })), confirmed: ALL_ON, key: 'healthQr', next: false });
      expect(out, String(status)).toEqual({ ok: false, preferences: ALL_ON, message: compMod().PREF_SAVE_ERROR });
    }
  });

  it('[REQ-PRE16-004][acta §3] 429 revierte y el mensaje añade «Espera un momento…» tras la frase exacta', async () => {
    const out = await compMod().savePreferenceChange({ api: apiOver(fakeFetch(429, { code: 'ERR-RATE-LIMITED' }, [], { 'retry-after': '30' })), confirmed: ALL_ON, key: 'activity', next: false });
    expect(out.ok).toBe(false);
    expect(out.preferences).toEqual(ALL_ON);
    expect(out.message.startsWith('No se pudo guardar. Tu ajuste anterior sigue activo. Espera un momento')).toBe(true);
    expect(out.message).toBe(`${compMod().PREF_SAVE_ERROR} ${compMod().PREF_RATE_LIMITED_SUFFIX}`);
  });

  it('[REQ-PRE16-001] el cliente: GET sin cuerpo con X-Argos-Request; 429 llega como NotificationApiError con Retry-After; error de red = código interno', async () => {
    const calls: Call[] = [];
    const got = await apiMod().createNotificationPreferencesApi(fakeFetch(200, { ...ALL_ON, actionRequired: true }, calls)).get();
    expect(got).toMatchObject(ALL_ON);
    expect([calls[0]?.url, calls[0]?.init.method, calls[0]?.init.body]).toEqual(['/api/notifications/preferences', 'GET', undefined]);
    expect(new Headers(calls[0]?.init.headers).get('x-argos-request')).toBe('1');
    const limited = await apiMod().createNotificationPreferencesApi(fakeFetch(429, { code: 'ERR-RATE-LIMITED' }, [], { 'retry-after': '45' })).get().catch((e: unknown) => e);
    expect(limited).toBeInstanceOf(apiMod().NotificationApiError);
    expect([(limited as NotificationApiError).code, (limited as NotificationApiError).status, (limited as NotificationApiError).retryAfterSeconds]).toEqual(['ERR-RATE-LIMITED', 429, 45]);
    const network = await apiMod().createNotificationPreferencesApi((async () => { throw new Error('boom'); }) as unknown as typeof fetch).get().catch((e: unknown) => e);
    expect(network).toBeInstanceOf(apiMod().NotificationApiError);
  });
});

describe('T2251 (5) integración en Mi cuenta (acta D3, §2, §9.2)', () => {
  const page = read('src/presentation/web/pages/AccountPage.tsx');

  it('[acta D3, superada por 017 T2371] AccountPage monta <NotificationPreferences /> tras Teléfono (Datos → Preferencias); ya no se fija su orden respecto de Google (Seguridad); la lógica vive en components/NotificationPreferences.tsx', () => {
    const at = page.indexOf('<NotificationPreferences');
    expect(at, 'AccountPage debe usar <NotificationPreferences').toBeGreaterThan(0);
    expect(page.indexOf('AccountPhoneSection')).toBeLessThan(at);
    expect(page).toMatch(/NotificationPreferences[^;]*from '\.\.\/components\/NotificationPreferences\.tsx'/);
  });

  it('[acta §4.3] el ancla #notificaciones enfoca el h2 y hace scrollIntoView sin behavior smooth; sin listeners de focus/visibilitychange/pageshow (INV-AUTH2-002)', () => {
    expect(page).toContain('notificaciones-title');
    expect(page).toMatch(/#notificaciones|'#notificaciones'|"#notificaciones"/);
    expect(page).not.toMatch(/behavior:\s*'smooth'/);
    const component = read('src/presentation/web/components/NotificationPreferences.tsx');
    expect(component).not.toMatch(/addEventListener\(\s*['"](focus|visibilitychange|pageshow)/);
    expect(component).toMatch(/useMemo\(\s*\(\)\s*=>\s*apiProp\s*\?\?\s*createNotificationPreferencesApi\(\)/);
    expect(component).not.toMatch(/api\s*=\s*create\w+Api\(\)/);
  });
});
