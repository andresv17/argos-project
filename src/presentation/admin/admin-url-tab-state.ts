/**
 * Estado de la pestana en la URL para la pantalla de administracion (Feature 017, Bloque B, T2322, `[GH:#121]`; AD-17-08, enmienda ALTA-1 de `/oracle`).
 * Copia recortada del modulo canonico de la ficha y de Tipis, con el precedente de `admin-clock.ts`: el portal no importa de `web/` (t1235 A10/A16/A17) y `web/` no lo menciona.
 * La paridad de ambos modulos para esta pantalla la vigila `tests/unit/t2322-paridad-url-tab-admin-017.spec.ts`; ante un cambio de regla hay que tocar los dos.
 * - Lectura: funcion pura `parseTabState`; el valor se busca por igualdad exacta en la LISTA CERRADA y jamas se renderiza, concatena ni usa como ruta, selector o id (EDGE-017-001).
 * - Escritura: solo se toca `tab`; se conservan el resto de parametros. Cambio de pestana = `pushState`; normalizaciones = `replaceState`. D-4: el valor por defecto se OMITE.
 * - D-2: se lee UNA vez el hash legado (`#parametros`) y se reescribe a `?tab=` con `replace` quitando el hash; `#main-content` (SkipLink) se ignora.
 * - Sin eventos de visibilidad ni de foco de ventana (INV-AUTH2-002): solo `popstate` para Atras/Adelante.
 * - Una pestana no autorizada nunca se monta: cae al defecto sin distinguir «no existe» de «no autorizado»; con el rol sin resolver el estado es «pendiente» (sin reescribir).
 *
 * @implements REQ-TAB17-001, REQ-TAB17-003, EDGE-017-001
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export interface TabState {
  readonly tab: string;
  readonly sub: null;
  readonly pending: boolean;
}
export interface TabAllowance {
  readonly tabs: readonly string[];
  readonly subs: readonly string[];
}
export interface TabLocation {
  readonly pathname: string;
  readonly search: string;
  readonly hash: string;
}
export interface TabHistory {
  pushState(data: unknown, unused: string, url: string): void;
  replaceState(data: unknown, unused: string, url: string): void;
}
export interface TabEnv {
  readonly location: TabLocation;
  readonly history: TabHistory;
  /** HUM 024: un clic en la pestaña ya activa navega al mismo URL (recarga). Opcional: sin él (pruebas) no hace nada. */
  readonly navigate?: ((url: string) => void) | undefined;
}
export interface TabController {
  current(): TabState;
  restore(): TabState;
  onPopState(): TabState;
  selectTab(tab: string): void;
  reset(): void;
  setAllowance(allow: TabAllowance | null): void;
}
export type ParsedTabState = TabState & { readonly canonical: string | null };

const DEFAULT_TAB = 'solicitudes';
const MAX_VALUE_LENGTH = 32;
const NEUTRAL_HASH = '#main-content';

/** Lista cerrada de secciones. Las claves internas no se exponen en la URL. */
export const ADMIN_TABS = ['solicitudes', 'parametros', 'promocion', 'perfiles', 'sugerencias', 'legal', 'acerca-de', 'mi-perfil'] as const;

function defaultState(pending: boolean): TabState {
  return { tab: DEFAULT_TAB, sub: null, pending };
}

function evaluate(params: URLSearchParams, allow: TabAllowance | null, force: boolean): ParsedTabState {
  if (allow === null) return { ...defaultState(true), canonical: null };
  const all = params.getAll('tab');
  const raw = all[0];
  const value = raw !== undefined && raw.length <= MAX_VALUE_LENGTH && allow.tabs.includes(raw) ? raw : null;
  const tab = value ?? DEFAULT_TAB;
  const badTab = all.length > 1 || (all.length === 1 && (value === null || value === DEFAULT_TAB));
  const badSub = params.getAll('sub').length > 0;
  let canonical: string | null = null;
  if (force || badTab || badSub) {
    const next = new URLSearchParams(params);
    next.delete('tab');
    next.delete('sub');
    if (tab !== DEFAULT_TAB) next.append('tab', tab);
    const qs = next.toString();
    canonical = qs === '' ? '' : `?${qs}`;
  }
  return { tab, sub: null, pending: false, canonical };
}

/** Lee el estado de la query. `allow = null` (rol sin resolver) devuelve «pendiente» sin canonica. `canonical` = query a escribir con `replace` (`''` = sin query), o `null` si la URL ya es canonica. */
export function parseTabState(search: string, allow: TabAllowance | null): ParsedTabState {
  return evaluate(new URLSearchParams(search), allow, false);
}

/** URL resultante de fijar `tab` sobre la ubicacion actual; conserva el resto de parametros y el hash, y omite el valor por defecto. */
export function buildTabUrl(location: TabLocation, state: { readonly tab: string }): string {
  const next = new URLSearchParams(location.search);
  next.delete('tab');
  next.delete('sub');
  if (state.tab !== DEFAULT_TAB) next.append('tab', state.tab);
  const qs = next.toString();
  return `${location.pathname}${qs === '' ? '' : `?${qs}`}${location.hash}`;
}

export function createUrlTabController(options: { readonly env: TabEnv; readonly allowance: TabAllowance | null }): TabController {
  const { env } = options;
  let allow = options.allowance;

  /** D-2: sin `?tab`, con un hash que no sea el del SkipLink. */
  const legacyHash = (): string | null => {
    const { hash, search } = env.location;
    if (hash === '' || hash === '#' || hash === NEUTRAL_HASH) return null;
    return new URLSearchParams(search).getAll('tab').length === 0 ? hash.slice(1) : null;
  };
  const read = (): { readonly parsed: ParsedTabState; readonly legacy: boolean } => {
    const params = new URLSearchParams(env.location.search);
    const legacy = legacyHash();
    if (legacy !== null) params.set('tab', legacy);
    return { parsed: evaluate(params, allow, legacy !== null), legacy: legacy !== null };
  };
  const toState = (p: ParsedTabState): TabState => ({ tab: p.tab, sub: null, pending: p.pending });
  let state: TabState = toState(read().parsed);

  const sync = (): TabState => {
    const { parsed, legacy } = read();
    state = toState(parsed);
    if (!parsed.pending && parsed.canonical !== null) env.history.replaceState(null, '', `${env.location.pathname}${parsed.canonical}${legacy ? '' : env.location.hash}`);
    return state;
  };

  return {
    current: () => state,
    restore: sync,
    onPopState: sync,
    selectTab(tab) {
      if (allow === null || state.pending || !allow.tabs.includes(tab)) return;
      if (tab === state.tab) {
        env.navigate?.(`${env.location.pathname}${env.location.search}`);
        return;
      }
      env.history.pushState(null, '', buildTabUrl({ ...env.location, hash: '' }, { tab }));
      state = { tab, sub: null, pending: false };
    },
    reset() {
      const params = new URLSearchParams(env.location.search);
      if (params.has('tab') || params.has('sub')) env.history.replaceState(null, '', buildTabUrl({ ...env.location, hash: '' }, { tab: DEFAULT_TAB }));
      state = defaultState(allow === null);
    },
    setAllowance(next) {
      allow = next;
    },
  };
}

function browserEnv(): TabEnv {
  if (typeof window === 'undefined') {
    const noop = (): void => undefined;
    return { location: { pathname: '/', search: '', hash: '' }, history: { pushState: noop, replaceState: noop } };
  }
  return {
    location: window.location,
    history: {
      pushState: (data, unused, url) => window.history.pushState(data, unused, url),
      replaceState: (_data, unused, url) => window.history.replaceState(window.history.state, unused, url),
    },
    navigate: (url) => {
      // 024: recarga sin #fragmento (con ancla no recargaría) y sin restaurar el scroll: queda arriba del todo.
      try {
        window.history.scrollRestoration = 'manual';
      } catch {
        /* sin soporte */
      }
      window.scrollTo(0, 0);
      const at = url.indexOf('#');
      window.location.assign(at === -1 ? url : url.slice(0, at));
    },
  };
}

const sameState = (a: TabState, b: TabState): boolean => a.tab === b.tab && a.pending === b.pending;
const allowanceKey = (a: TabAllowance | null): string | null => (a === null ? null : `${a.tabs.join(',')}|${a.subs.join(',')}`);

export interface UrlTabHandle extends TabState {
  readonly selectTab: (tab: string) => void;
  /** Quita `tab` de la URL con `replace`. */
  readonly reset: () => void;
}

/**
 * Hook de la pantalla. `allowance = null` mientras no se conoce el rol. `onPop(prev, next)` se llama tras Atras/Adelante solo si la pestana cambio o sigue pendiente (BAJA-1 de `/oracle`).
 * Solo escucha `popstate`.
 */
export function useUrlTabState(allowance: TabAllowance | null, onPop?: (prev: TabState, next: TabState) => void): UrlTabHandle {
  const ctrlRef = useRef<TabController | null>(null);
  if (ctrlRef.current === null) ctrlRef.current = createUrlTabController({ env: browserEnv(), allowance });
  const ctrl = ctrlRef.current;
  const [state, setState] = useState<TabState>(() => ctrl.current());
  const shown = useRef<TabState>(state);
  const popRef = useRef(onPop);
  popRef.current = onPop;
  const publish = useCallback((next: TabState): void => {
    if (sameState(shown.current, next)) return;
    shown.current = next;
    setState(next);
  }, []);
  const key = allowanceKey(allowance);
  useEffect(() => {
    ctrl.setAllowance(allowance);
    publish(ctrl.restore());
  }, [key]);
  useEffect(() => {
    const onPopState = (): void => {
      const prev = ctrl.current();
      const asked = new URLSearchParams(window.location.search).get('tab');
      const next = ctrl.onPopState();
      publish(next);
      // Con el rol sin resolver, la seccion pedida puede no estar permitida aun y estarlo despues: se avisa igual para no perder la navegacion de la persona (t1842).
      const deferred = asked !== null && asked !== next.tab && (ADMIN_TABS as readonly string[]).includes(asked);
      if (next.pending || deferred || prev.tab !== next.tab) popRef.current?.(prev, next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const selectTab = useCallback((tab: string): void => {
    const before = ctrl.current().tab;
    ctrl.selectTab(tab);
    publish(ctrl.current());
    if (ctrl.current().tab !== before && typeof window.scrollTo === 'function') window.scrollTo(0, 0); // 024: cambiar de sección sube al inicio
  }, []);
  const reset = useCallback((): void => {
    ctrl.reset();
    publish(ctrl.current());
  }, []);
  return { tab: state.tab, sub: null, pending: state.pending, selectTab, reset };
}
