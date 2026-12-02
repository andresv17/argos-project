/**
 * T2371 (Feature 017, Bloque G, GH #128; PRUEBAS ROJAS hasta T2372; `/keymaker`): Mi perfil (`/cuenta`) en subsecciones.
 * Diseno vinculante: `claude/sati-017-T2370-2026-12-01.md` (grupos §1.1, tablist §1.2, paneles montados §1.3, URL §1.4, teclado §1.5, criterios G1..G8 §4)
 * con las decisiones por defecto D-G2 (Idioma y Zona horaria en Datos), D-G3 (lista vertical en movil, una sola semantica).
 * Sin jsdom: render estatico de `AccountPage` (marcado), API pura del modulo `use-url-tab-state.ts` (pantalla `account`, doble de `location`/`history`) y lectura de codigo fuente.
 * Contrato para T2372: `ACCOUNT_TABS`, `TabScreen` incluye `'account'` (solo `tab`, `sub` siempre null, autorizacion estatica), hash `#notificaciones` => `preferencias`
 * (con `replace` conservando el hash) salvo `?tab=` valido, que gana. G7/G8 (medidas y axe a 320/1024/1280) se cubren en e2e T2374 (acta §3).
 * J4 (T2464/T2469, Bloque J; REQ-PRF17-004..006, EDGE-017-030, SC-017-031): quedan 3 grupos; «Legal y acerca de» y `LegalSection` se retiran (D-G1 reemplazada por D-J6: Términos y Privacidad en el pie, «Acerca de» en la barra);
 * `?tab=legal` se normaliza a Datos con `replace` (valor fuera de la lista) y `?tab=legal#notificaciones` abre Preferencias conservando el hash.
 * Sin PII ni claves reales.
 *
 * @implements REQ-PRF17-001, REQ-PRF17-002, REQ-PRF17-003, REQ-TAB17-001, SC-017-009, NFR-017-004
 */
import { readdirSync, readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { nextFocusIndex } from '../../../src/presentation/web/view-model.ts';
import { AccountPage } from '../../../src/presentation/web/pages/AccountPage.tsx';
import { SessionContext, type SessionState, type UserSelfProfile } from '../../../src/presentation/web/session.tsx';

// ---------------------------------------------------------------------------
// Utilidades de render y de analisis del marcado
// ---------------------------------------------------------------------------
const noop = async (): Promise<void> => undefined;
const noopAuth = async (): Promise<null> => null;
const user = (authMethods: UserSelfProfile['authMethods']): UserSelfProfile =>
  ({ id: 'a0000000-0000-4000-8000-000000000001', username: 'ana', displayName: 'Ana', createdAt: '2026-11-01T00:00:00.000Z', email: 'ana@example.test', preferredLanguage: 'es', timezone: 'America/Bogota', ...(authMethods === undefined ? {} : { authMethods }) }) as UserSelfProfile;
const page = (profile: UserSelfProfile): string => {
  const state = { status: 'AUTHENTICATED', user: profile, idleExpiresAt: null, lastActivityAt: null, api: {} as never, setUser: () => undefined, dropSession: () => undefined, register: noopAuth, login: noopAuth, chooseGoogleUsername: noopAuth, logout: noop } as SessionState;
  return renderToStaticMarkup(h(MemoryRouter, null, h(SessionContext.Provider, { value: state }, h(AccountPage))));
};
const WITH_PASSWORD = page(user({ password: true, google: false }));
const GOOGLE_ONLY = page(user({ password: false, google: true }));
const BOTH = page(user({ password: true, google: true }));

const TABS = ['datos', 'seguridad', 'preferencias'] as const;
const LABELS: Record<(typeof TABS)[number], string> = {
  datos: 'Datos personales y contacto',
  seguridad: 'Seguridad y sesión',
  preferencias: 'Preferencias',
};

interface Tag { readonly raw: string; readonly start: number; readonly end: number }
const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`\\s${name}(?:="([^"]*)")?(?=[\\s>/])`).exec(tag);
  return m === null ? null : (m[1] ?? '');
};
const tagsWithRole = (markup: string, role: string): Tag[] =>
  [...markup.matchAll(new RegExp(`<[a-z0-9]+\\s[^>]*role="${role}"[^>]*>`, 'g'))].map((m) => ({ raw: m[0], start: m.index ?? 0, end: (m.index ?? 0) + m[0].length }));
const tabTag = (markup: string, value: string): string => tagsWithRole(markup, 'tab').find((t) => attr(t.raw, 'id') === `account-tab-${value}`)?.raw ?? '';
/** Contenido de un panel: desde su etiqueta hasta la siguiente etiqueta de panel (los paneles son hermanos). */
const panelOf = (markup: string, value: string): string => {
  const panels = tagsWithRole(markup, 'tabpanel');
  const at = panels.findIndex((t) => attr(t.raw, 'id') === `account-panel-${value}`);
  if (at < 0) return '';
  const next = panels[at + 1];
  return markup.slice(panels[at]?.end ?? 0, next === undefined ? undefined : next.start);
};
const panelTag = (markup: string, value: string): string => tagsWithRole(markup, 'tabpanel').find((t) => attr(t.raw, 'id') === `account-panel-${value}`)?.raw ?? '';

// ---------------------------------------------------------------------------
// Utilidades de la URL (API pura, doble de location/history)
// ---------------------------------------------------------------------------
interface TabState { readonly tab: string; readonly sub: string | null; readonly pending: boolean }
interface Allowance { readonly tabs: readonly string[]; readonly subs: readonly string[] }
interface LocationLike { readonly pathname: string; readonly search: string; readonly hash: string }
interface HistoryLike { pushState(data: unknown, unused: string, url: string): void; replaceState(data: unknown, unused: string, url: string): void }
interface Controller { current(): TabState; restore(): TabState; onPopState(): TabState; selectTab(tab: string): void; selectSub(sub: string): void; reset(): void; setAllowance(allow: Allowance | null): void }
interface UrlTabModule {
  ACCOUNT_TABS: readonly string[];
  parseTabState(search: string, screen: string, allow: Allowance | null): TabState & { readonly canonical: string | null };
  buildTabUrl(location: LocationLike, screen: string, state: { readonly tab: string; readonly sub: string | null }): string;
  createUrlTabController(options: { screen: string; env: { location: LocationLike; history: HistoryLike }; allowance: Allowance | null }): Controller;
}
const MODULE_PATH = '../../../src/presentation/web/use-url-tab-state.ts';
const load = async (): Promise<UrlTabModule> => (await import(/* @vite-ignore */ MODULE_PATH)) as UrlTabModule;

const BASE = 'http://argos.test';
interface Call { readonly kind: 'push' | 'replace'; readonly url: string }
function makeEnv(initial: string): { env: { location: LocationLike; history: HistoryLike }; calls: Call[]; url: () => string } {
  let current = new URL(initial, BASE);
  const calls: Call[] = [];
  const location: LocationLike = { get pathname() { return current.pathname; }, get search() { return current.search; }, get hash() { return current.hash; } };
  const history: HistoryLike = {
    pushState: (_d, _u, url) => { calls.push({ kind: 'push', url }); current = new URL(url, BASE); },
    replaceState: (_d, _u, url) => { calls.push({ kind: 'replace', url }); current = new URL(url, BASE); },
  };
  return { env: { location, history }, calls, url: () => current.pathname + current.search + current.hash };
}
const ALLOW: Allowance = { tabs: [...TABS], subs: [] };
const DEFAULT = { tab: 'datos', sub: null, pending: false };

// ---------------------------------------------------------------------------
// (1) Subsecciones diferenciadas, sin listado unico (G1, REQ-PRF17-001)
// ---------------------------------------------------------------------------
describe('T2371 (1) subsecciones diferenciadas (G1, REQ-PRF17-001)', () => {
  it('[REQ-PRF17-001] [G1] hay una tablist «Secciones del perfil» con exactamente 3 pestanas con las etiquetas de §2, en orden fijo', () => {
    const lists = tagsWithRole(WITH_PASSWORD, 'tablist');
    expect(lists).toHaveLength(1);
    expect(attr(lists[0]?.raw ?? '', 'aria-label')).toBe('Secciones del perfil');
    const tabs = tagsWithRole(WITH_PASSWORD, 'tab');
    expect(tabs).toHaveLength(3);
    expect(tabs.map((t) => attr(t.raw, 'id'))).toEqual(TABS.map((v) => `account-tab-${v}`));
    const text = WITH_PASSWORD.slice(lists[0]?.end ?? 0);
    let from = 0;
    for (const v of TABS) {
      const at = text.indexOf(LABELS[v], from);
      expect(at, `etiqueta «${LABELS[v]}»`).toBeGreaterThanOrEqual(0);
      from = at + LABELS[v].length;
    }
  });

  it('[G1] tres tabpanel; solo el de Datos (defecto) es visible; los demas llevan hidden', () => {
    const panels = tagsWithRole(WITH_PASSWORD, 'tabpanel');
    expect(panels.map((t) => attr(t.raw, 'id'))).toEqual(TABS.map((v) => `account-panel-${v}`));
    expect(panels.filter((t) => attr(t.raw, 'hidden') === null)).toHaveLength(1);
    expect(attr(panelTag(WITH_PASSWORD, 'datos'), 'hidden')).toBeNull();
    for (const v of ['seguridad', 'preferencias'] as const) expect(attr(panelTag(WITH_PASSWORD, v), 'hidden'), v).toBe('');
  });

  it('[G1] Datos contiene Foto, Datos de perfil (con Idioma y Zona horaria, D-G2) y Telefono; nada de las demas secciones', () => {
    const panel = panelOf(WITH_PASSWORD, 'datos');
    for (const id of ['avatar-title', 'profile-title', 'phone-title', 'profile-preferredLanguage', 'profile-timezone', 'profile-displayName']) expect(panel, id).toContain(`id="${id}"`);
    for (const id of ['notificaciones-title', 'password-title', 'danger-title', 'google-link-title', 'legal-title']) expect(panel, id).not.toContain(`id="${id}"`);
  });

  it('[G1] Seguridad (con contrasena) contiene Vincular Google, Cambiar contrasena y Zona de peligro', () => {
    const panel = panelOf(WITH_PASSWORD, 'seguridad');
    for (const id of ['google-link-title', 'password-title', 'danger-title']) expect(panel, id).toContain(`id="${id}"`);
    expect(panel.indexOf('id="danger-title"'), 'la Zona de peligro es el ultimo bloque del panel').toBeGreaterThan(panel.indexOf('id="password-title"'));
    for (const id of ['avatar-title', 'profile-title', 'phone-title', 'notificaciones-title', 'legal-title']) expect(panel, id).not.toContain(`id="${id}"`);
  });

  it('[G1] Seguridad con Google vinculado muestra el estado; sin contrasena ofrece el borrado con Google (delete-google-title)', () => {
    expect(panelOf(BOTH, 'seguridad')).toContain('id="google-linked-title"');
    expect(panelOf(BOTH, 'seguridad')).toContain('id="password-title"');
    const only = panelOf(GOOGLE_ONLY, 'seguridad');
    expect(only).toContain('id="google-linked-title"');
    expect(only).toContain('id="delete-google-title"');
    expect(only).not.toContain('id="password-title"');
    expect(only).not.toContain('id="danger-title"');
  });

  it('[G1] Preferencias contiene Notificaciones (ancla #notificaciones) y nada mas; Telefono sigue en Datos (reemplaza el orden de 016 D3)', () => {
    const panel = panelOf(WITH_PASSWORD, 'preferencias');
    expect(panel).toContain('id="notificaciones-title"');
    expect(panel).toContain('id="notificaciones"');
    for (const id of ['phone-title', 'profile-title', 'password-title', 'legal-title']) expect(panel, id).not.toContain(`id="${id}"`);
  });

  it('[REQ-PRF17-004][P2] no existe el panel ni la pestana «Legal y acerca de»: ni LegalSection, ni #legal-title, ni el enlace «Acerca de Tipi» en /cuenta', () => {
    expect(WITH_PASSWORD).not.toContain('Legal y acerca de');
    expect(WITH_PASSWORD).not.toContain('id="legal-title"');
    expect(WITH_PASSWORD).not.toContain('account-tab-legal');
    expect(WITH_PASSWORD).not.toContain('account-panel-legal');
    expect(WITH_PASSWORD).not.toContain('Acerca de Tipi');
    expect(accountSource()).not.toMatch(/LegalSection|LEGAL_LINKS|legal-title/);
  });

  it('[REQ-PRF17-004][P4][D-J6] los accesos legales no se pierden: Terminos y Privacidad siguen en el pie (LegalFooter) y «Acerca de» en la barra principal (AppShell)', () => {
    const footer = readFileSync('src/presentation/web/components/LegalFooter.tsx', 'utf8');
    expect(footer).toContain("'/terminos'");
    expect(footer).toContain("'/privacidad'");
    expect(readFileSync('src/presentation/web/pages/AppShell.tsx', 'utf8')).toMatch(/acerca-de/);
  });

  it('[G1] el listado ya no es unico: las 7 secciones se reparten en 3 paneles (ninguna fuera de un tabpanel)', () => {
    const firstPanel = tagsWithRole(WITH_PASSWORD, 'tabpanel')[0]?.start ?? -1;
    expect(firstPanel).toBeGreaterThan(0);
    for (const id of ['avatar-title', 'profile-title', 'phone-title', 'notificaciones-title', 'google-link-title', 'password-title', 'danger-title']) {
      expect(WITH_PASSWORD.indexOf(`id="${id}"`), id).toBeGreaterThan(firstPanel);
    }
  });
});

// ---------------------------------------------------------------------------
// (2) La subseccion activa vive en ?tab= (REQ-TAB17-001, G2, G3)
// ---------------------------------------------------------------------------
describe('T2371 (2) estado en la URL de Mi perfil (pantalla account; G2, G3, REQ-PRF17-002)', () => {
  it('[AD-17-08] el modulo exporta ACCOUNT_TABS con los 3 valores en orden y el defecto es datos', async () => {
    const mod = await load();
    expect(mod.ACCOUNT_TABS).toEqual([...TABS]);
    expect(mod.parseTabState('', 'account', ALLOW)).toEqual({ ...DEFAULT, canonical: null });
  });

  it('[G2] ?tab=<valor> selecciona el grupo tras recargar (restore) y es canonica; sub siempre null', async () => {
    const mod = await load();
    for (const v of ['seguridad', 'preferencias']) {
      const { env, calls } = makeEnv(`/cuenta?tab=${v}`);
      const c = mod.createUrlTabController({ screen: 'account', env, allowance: ALLOW });
      expect(c.current(), v).toEqual({ tab: v, sub: null, pending: false });
      expect(c.restore()).toEqual({ tab: v, sub: null, pending: false });
      expect(calls).toEqual([]);
    }
  });

  it('[G2][D-4] el defecto no escribe ?tab: ?tab=datos se normaliza a la URL limpia con replace', async () => {
    const mod = await load();
    expect(mod.parseTabState('?tab=datos', 'account', ALLOW)).toEqual({ ...DEFAULT, canonical: '' });
    const { env, calls, url } = makeEnv('/cuenta?tab=datos#notificaciones-x');
    mod.createUrlTabController({ screen: 'account', env, allowance: ALLOW }).restore();
    expect(calls).toEqual([{ kind: 'replace', url: '/cuenta#notificaciones-x' }]);
    expect(url()).toBe('/cuenta#notificaciones-x');
  });

  it('[G2][EDGE-017-001] valores invalidos o repetidos caen a datos con replace, sin diferencia observable', async () => {
    const mod = await load();
    const bad = ['legal', 'LEGAL', 'zzz', 'javascript:alert(1)', '%3Cscript%3E', '//evil', '../admin', '%00', 'SEGURIDAD', 'Seguridad', 'registro', 'a'.repeat(10_000)];
    for (const v of bad) {
      const parsed = mod.parseTabState(`?tab=${v}`, 'account', ALLOW);
      expect({ ...parsed, canonical: undefined }, v.slice(0, 20)).toEqual({ ...DEFAULT, canonical: undefined });
      expect(parsed.canonical, v.slice(0, 20)).toBe('');
    }
    const repeated = mod.parseTabState('?tab=seguridad&tab=preferencias', 'account', ALLOW);
    expect(repeated.tab).toBe('seguridad');
    expect(repeated.canonical).toBe('?tab=seguridad');
    expect(mod.parseTabState('?tab=seguridad&sub=peso', 'account', ALLOW).canonical, 'sub no existe en esta pantalla').toBe('?tab=seguridad');
    const { env, calls } = makeEnv('/cuenta?tab=zzz');
    expect(mod.createUrlTabController({ screen: 'account', env, allowance: ALLOW }).restore()).toEqual(DEFAULT);
    expect(calls).toEqual([{ kind: 'replace', url: '/cuenta' }]);
  });

  it('[REQ-PRF17-005][P3][EDGE-017-030] ?tab=legal (retirado) termina en /cuenta con replace (sin entrada nueva de historial) y Datos; conserva otros parametros; con #notificaciones abre Preferencias y conserva el hash', async () => {
    const mod = await load();
    const plain = makeEnv('/cuenta?tab=legal');
    expect(mod.createUrlTabController({ screen: 'account', env: plain.env, allowance: ALLOW }).restore()).toEqual(DEFAULT);
    expect(plain.calls).toEqual([{ kind: 'replace', url: '/cuenta' }]);
    const extra = makeEnv('/cuenta?tab=legal&x=1');
    expect(mod.createUrlTabController({ screen: 'account', env: extra.env, allowance: ALLOW }).restore()).toEqual(DEFAULT);
    expect(extra.calls).toEqual([{ kind: 'replace', url: '/cuenta?x=1' }]);
    const hashed = makeEnv('/cuenta?tab=legal#notificaciones');
    expect(mod.createUrlTabController({ screen: 'account', env: hashed.env, allowance: ALLOW }).restore().tab).toBe('preferencias');
    expect(hashed.calls.every((c) => c.kind === 'replace')).toBe(true);
    expect(hashed.url()).toBe('/cuenta?tab=preferencias#notificaciones');
    for (const bad of ['?tab=LEGAL', '?tab=legal&tab=legal', '?tab=%6Cegal']) expect(mod.parseTabState(bad, 'account', ALLOW).tab, bad).toBe('datos');
  });

  it('[REQ-TAB17-002] cambiar de grupo es push; conserva otros parametros y el hash; mismo grupo o invalido no escribe', async () => {
    const mod = await load();
    const { env, calls, url } = makeEnv('/cuenta#x');
    const c = mod.createUrlTabController({ screen: 'account', env, allowance: ALLOW });
    c.selectTab('seguridad');
    c.selectTab('seguridad');
    c.selectTab('zzz');
    c.selectTab('registro');
    expect(calls).toEqual([{ kind: 'push', url: '/cuenta?tab=seguridad#x' }]);
    expect(c.current()).toEqual({ tab: 'seguridad', sub: null, pending: false });
    c.selectTab('datos');
    expect(calls[1]).toEqual({ kind: 'push', url: '/cuenta#x' });
    expect(url()).toBe('/cuenta#x');
    expect(c.current().sub).toBeNull();
    c.selectSub('peso');
    expect(calls).toHaveLength(2);
  });

  it('[REQ-TAB17-002] Atras/Adelante (popstate) recalcula el grupo desde la URL', async () => {
    const mod = await load();
    const { env } = makeEnv('/cuenta?tab=seguridad');
    const c = mod.createUrlTabController({ screen: 'account', env, allowance: ALLOW });
    expect(c.current().tab).toBe('seguridad');
    const moved = makeEnv('/cuenta?tab=preferencias');
    const c2 = mod.createUrlTabController({ screen: 'account', env: moved.env, allowance: ALLOW });
    expect(c2.onPopState().tab).toBe('preferencias');
  });

  it('[G3] #notificaciones sin ?tab abre Preferencias y normaliza con replace conservando el hash (ancla de 016)', async () => {
    const mod = await load();
    const { env, calls, url } = makeEnv('/cuenta#notificaciones');
    const c = mod.createUrlTabController({ screen: 'account', env, allowance: ALLOW });
    expect(c.current()).toEqual({ tab: 'preferencias', sub: null, pending: false });
    expect(c.restore()).toEqual({ tab: 'preferencias', sub: null, pending: false });
    expect(calls).toEqual([{ kind: 'replace', url: '/cuenta?tab=preferencias#notificaciones' }]);
    expect(url()).toBe('/cuenta?tab=preferencias#notificaciones');
  });

  it('[G3] un ?tab= valido gana sobre el hash #notificaciones (y sin reescribir la URL)', async () => {
    const mod = await load();
    for (const v of ['seguridad', 'preferencias']) {
      const { env, calls } = makeEnv(`/cuenta?tab=${v}#notificaciones`);
      const c = mod.createUrlTabController({ screen: 'account', env, allowance: ALLOW });
      expect(c.restore().tab, v).toBe(v);
      expect(calls, v).toEqual([]);
    }
  });

  it('[G3] otros hashes no cambian el grupo y el href del Centro de notificaciones sigue apuntando a /cuenta#notificaciones', async () => {
    const mod = await load();
    const { env, calls } = makeEnv('/cuenta#otra-cosa');
    expect(mod.createUrlTabController({ screen: 'account', env, allowance: ALLOW }).restore()).toEqual(DEFAULT);
    expect(calls).toEqual([]);
    const routes = readFileSync('src/presentation/web/notification-routes.ts', 'utf8');
    expect(routes).toMatch(/\/cuenta#notificaciones/);
  });

  it('[REQ-TAB17-001] buildTabUrl para account omite el defecto y conserva hash y parametros', async () => {
    const mod = await load();
    const loc = { pathname: '/cuenta', search: '?x=1', hash: '#notificaciones' };
    expect(mod.buildTabUrl(loc, 'account', { tab: 'seguridad', sub: null })).toBe('/cuenta?x=1&tab=seguridad#notificaciones');
    expect(mod.buildTabUrl(loc, 'account', { tab: 'datos', sub: null })).toBe('/cuenta?x=1#notificaciones');
  });

  it('[REQ-PRF17-002] AccountPage usa useUrlTabState(\'account\') y sin eventos de visibilidad/foco/pageshow (INV-AUTH2-002)', () => {
    const src = accountSource();
    expect(src).toMatch(/useUrlTabState\(\s*'account'/);
    expect(src).not.toMatch(/addEventListener\(\s*['"](focus|visibilitychange|pageshow)/);
    expect(src).not.toMatch(/behavior:\s*'smooth'/);
  });
});

// ---------------------------------------------------------------------------
// (3) Regresion funcional: mismas funciones y controles (G4, REQ-PRF17-003)
// ---------------------------------------------------------------------------
describe('T2371 (3) sin regresion funcional (G4, REQ-PRF17-003)', () => {
  const ALL = (markup: string): string => markup;
  it('[G4] los controles de cuenta, telefono, notificaciones y borrado conservan id/name/aria-label (todos montados, no desmontados al cambiar de grupo)', () => {
    for (const id of ['profile-displayName', 'profile-email', 'profile-preferredLanguage', 'profile-timezone', 'password-currentPassword', 'password-newPassword', 'deletion-confirmationPhrase', 'deletion-password', 'google-link-currentPassword']) {
      expect(ALL(WITH_PASSWORD), id).toContain(`id="${id}"`);
    }
    expect(WITH_PASSWORD).toContain('Eliminar mi cuenta');
    expect(WITH_PASSWORD).toContain('id="phone-title"');
    expect(WITH_PASSWORD).toContain('id="notificaciones"');
    for (const id of ['delete-google-title', 'delete-google-confirmationPhrase']) expect(GOOGLE_ONLY, id).toContain(`id="${id}"`);
    expect(GOOGLE_ONLY).toContain('google-linked-title');
  });

  it('[G4] los paneles inactivos permanecen montados (hidden), asi el token del respaldo y los borradores sobreviven al cambio de grupo', () => {
    expect(panelOf(WITH_PASSWORD, 'seguridad')).toContain('id="danger-title"');
    expect(panelOf(WITH_PASSWORD, 'seguridad')).toContain('id="deletion-password"');
    const src = accountSource();
    expect(src, 'no se desmonta con renderizado condicional por grupo').not.toMatch(/\{\s*(?:tab|active\w*|selected\w*)\s*===\s*['"](?:datos|seguridad|preferencias)['"]\s*(?:&&|\?)/);
    expect(src).toMatch(/hidden=\{/);
  });

  it('[G4] «Cerrar sesion» no se mueve ni se duplica en la pagina (vive en el marco) y no hay mensaje nuevo de funcion', () => {
    expect(WITH_PASSWORD).not.toMatch(/Cerrar sesión/);
    expect(WITH_PASSWORD).not.toMatch(/hogar/i);
  });

  it('[G4] el unico h1 es «Perfil» y los h2 de cada seccion no cambian', () => {
    expect([...WITH_PASSWORD.matchAll(/<h1[\s>]/g)]).toHaveLength(1);
    expect(WITH_PASSWORD).toMatch(/<h1[^>]*>Perfil<\/h1>/);
    const h2 = [...WITH_PASSWORD.matchAll(/<h2[^>]*>([^<]*)</g)].map((m) => (m[1] ?? '').trim());
    expect(h2).toContain('Foto de perfil');
    expect(h2, 'J4: ya no hay h2 «Legal»').not.toContain('Legal');
    for (const label of Object.values(LABELS)) expect(h2, `la etiqueta «${label}» no duplica un h2`).not.toContain(label);
  });

  it('[REQ-PRF17-003] el AccountPage sigue siendo duenio de ImageLightbox, UserAvatarEditor y notificaciones-title (pruebas por codigo fuente t1554/t1556/t2351/t2352)', () => {
    const page = readFileSync('src/presentation/web/pages/AccountPage.tsx', 'utf8');
    expect(page).toContain('ImageLightbox');
    expect(page).toContain('UserAvatarEditor');
    expect(page).toContain('notificaciones-title');
  });
});

// ---------------------------------------------------------------------------
// (4) Accesibilidad: tablist, teclado, lector de pantalla (G5, G6, NFR-017-004)
// ---------------------------------------------------------------------------
describe('T2371 (4) accesibilidad (G5, G6, NFR-017-004)', () => {
  it('[G6] tablist vertical; cada pestana con id, aria-controls al panel y aria-selected; solo Datos seleccionada', () => {
    expect(attr(tagsWithRole(WITH_PASSWORD, 'tablist')[0]?.raw ?? '', 'aria-orientation')).toBe('vertical');
    for (const v of TABS) {
      const tag = tabTag(WITH_PASSWORD, v);
      expect(tag, v).not.toBe('');
      expect(attr(tag, 'aria-controls'), v).toBe(`account-panel-${v}`);
      expect(attr(tag, 'aria-selected'), v).toBe(v === 'datos' ? 'true' : 'false');
      expect(attr(tag, 'type'), v).toBe('button');
    }
  });

  it('[G6] cada panel: role tabpanel, aria-labelledby a su pestana y tabindex 0 (Tab desde la pestana va al panel visible)', () => {
    for (const v of TABS) {
      const tag = panelTag(WITH_PASSWORD, v);
      expect(attr(tag, 'aria-labelledby'), v).toBe(`account-tab-${v}`);
      expect(attr(tag, 'tabindex'), v).toBe('0');
    }
  });

  it('[G5] roving tabindex: solo la pestana seleccionada es tabulable (0) y las demas -1', () => {
    for (const v of TABS) expect(attr(tabTag(WITH_PASSWORD, v), 'tabindex'), v).toBe(v === 'datos' ? '0' : '-1');
  });

  it('[G5] flechas ↓/→ y ↑/← circulares, Home/End, con 3 pestanas (nextFocusIndex)', () => {
    expect(['ArrowDown', 'ArrowRight'].map((k) => nextFocusIndex(k, 2, 3))).toEqual([0, 0]);
    expect(['ArrowUp', 'ArrowLeft'].map((k) => nextFocusIndex(k, 0, 3))).toEqual([2, 2]);
    expect([nextFocusIndex('Home', 2, 3), nextFocusIndex('End', 1, 3), nextFocusIndex('Tab', 1, 3)]).toEqual([0, 2, null]);
  });

  it('[G5] el codigo usa nextFocusIndex sobre las 3 pestanas, activa al mover el foco y deja el foco en la pestana (patron APG)', () => {
    const src = accountSource();
    expect(src).toMatch(/nextFocusIndex\(/);
    expect(src).toMatch(/onKeyDown/);
    expect(src).toMatch(/preventDefault\(\)/);
    expect(src).toMatch(/account-tab-/);
    expect(src).toMatch(/\.focus\(\)/);
    expect(src, 'foco visible con el mismo anillo que PetDashboard').toMatch(/focus-visible:ring-2/);
    expect(src).toMatch(/ring-terracota/);
  });

  it('[G5] Atras/Adelante: onPop mueve el foco a la pestana nueva solo si cambio (patron de la ficha)', () => {
    const src = accountSource();
    expect(src).toMatch(/useUrlTabState\(\s*'account'[^)]*,[^)]*\)/s);
    expect(src).toMatch(/prev\.tab\s*!==\s*next\.tab|next\.tab\s*!==\s*prev\.tab/);
  });

  it('[G6] las 3 etiquetas son unicas, la pestana activa no depende solo del color (aria-selected + font-semibold + barra)', () => {
    expect(new Set(Object.values(LABELS)).size).toBe(3);
    const src = accountSource();
    expect(src).toMatch(/font-semibold/);
    expect(src).toMatch(/border-l-4/);
    expect(src).toMatch(/min-h-12/);
  });

  it('[G7/H-17-G4] filas de pestana de 48 px (min-h-12) y gap de 4 px; los enlaces legales del pie usan LEGAL_LINK_CLASS a 48 px (DEUDA-017-INFO-T2364)', () => {
    const tab = tabTag(WITH_PASSWORD, 'datos');
    expect(attr(tab, 'class') ?? '').toMatch(/min-h-12/);
    expect(attr(tagsWithRole(WITH_PASSWORD, 'tablist')[0]?.raw ?? '', 'class') ?? '').toMatch(/gap-1\b/);
    expect(readFileSync('src/presentation/web/components/LegalFooter.tsx', 'utf8')).toMatch(/LEGAL_LINK_CLASS\s*=\s*\n?\s*['"`][^'"`]*min-h-12/);
  });

  it('[G7] diseno responsivo: columna en movil y rejilla 14rem + panel desde lg, sin desborde (max-w-5xl)', () => {
    const src = accountSource();
    expect(src).toMatch(/lg:grid-cols-\[14rem_minmax\(0,1fr\)\]/);
    expect(src).toMatch(/lg:max-w-5xl/);
  });
});

/** Codigo fuente de la pantalla: `AccountPage.tsx` y, si T2372 extrae componentes, `components/Account*.tsx`. */
function accountSource(): string {
  const parts = [readFileSync('src/presentation/web/pages/AccountPage.tsx', 'utf8')];
  for (const f of readdirSync('src/presentation/web/components')) if (/^Account.*\.tsx$/.test(f) && f !== 'AccountPhone.tsx') parts.push(readFileSync(`src/presentation/web/components/${f}`, 'utf8'));
  return parts.join('\n');
}
