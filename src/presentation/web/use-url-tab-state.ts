/**
 * Estado de pestañas en la URL (Feature 017, Bloque B, T2322, `[GH:#121]`; diseño: `claude/sati-017-T2320-2026-11-30.md`, `AD-17-08`; Neo D-1..D-4).
 * Módulo canónico para la ficha de mascota y Tipis (la pantalla de administración tiene su copia recortada en su propio paquete): la pestaña (`?tab=`) y la subsección de Registro (`?sub=`) viven en la URL y se restauran al montar.
 * - Lectura: función pura `parseTabState`; el valor se busca por igualdad exacta en la LISTA CERRADA de la pantalla y jamás se renderiza, concatena ni usa como ruta, selector o id (EDGE-017-001).
 * - Escritura: solo se tocan `tab` y `sub`; se conservan el resto de parámetros (`pet`, ...) y el `hash`. Cambio de pestaña = `pushState`; de subsección y normalizaciones = `replaceState`.
 * - D-4: el valor por defecto se OMITE de la URL. D-1 = A: `?pet` sigue siendo de un solo uso (lo consume 016). D-3: sin `ctx`.
 * - D-2: la pantalla de administración lee UNA vez el hash legado (`#parametros`) y lo reescribe a `?tab=` con `replace` quitando el hash; `#main-content` (SkipLink) se ignora.
 * - Sin eventos de visibilidad ni de foco de ventana (INV-AUTH2-002): solo `popstate` para Atrás/Adelante.
 * - Una pestaña no autorizada nunca se monta: el valor cae al defecto sin distinguir «no existe» de «no autorizado»; con el rol aún sin resolver el estado es «pendiente» (sin reescribir).
 *
 * @implements REQ-TAB17-001, REQ-TAB17-002, REQ-TAB17-003, EDGE-017-001, SC-017-004, EDGE-017-030
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { reloadAtTop, withoutFragment } from './reload-at-top.ts';

export type TabScreen = 'pet' | 'households' | 'admin' | 'account';
export interface TabState {
  readonly tab: string;
  readonly sub: string | null;
  readonly pending: boolean;
}
export interface TabAllowance {
  readonly tabs: readonly string[];
  readonly subs: readonly string[];
}
export interface TabFlags {
  readonly showShare: boolean;
  readonly showOwners: boolean;
  readonly showCare: boolean;
  readonly showAlbum: boolean;
  /** 020 (T2751): pestaña «QR» (`?tab=qr`) tras «Álbum». */
  readonly showQr?: boolean | undefined;
  /** 023: pestaña «Carné» (`?tab=carne`) tras «QR». */
  readonly showCard?: boolean | undefined;
  readonly showHistory: boolean;
  /** 022 (T3270): subsección «Asistente» (`?sub=asistente`) tras «Historial / archivos». */
  readonly showAssistant?: boolean | undefined;
  readonly editing: boolean;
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
  /** HUM 024: un clic en la pestaña ya activa navega al mismo URL (recarga, como una página web normal). Opcional: sin él (pruebas) no hace nada. */
  readonly navigate?: ((url: string) => void) | undefined;
}
export interface TabController {
  current(): TabState;
  restore(): TabState;
  onPopState(): TabState;
  selectTab(tab: string): void;
  selectSub(sub: string): void;
  /** Filtro de mascotas de Tipis → Modo cuidador: `replace`, solo con `tab=cuidador` (017, T2383). */
  selectPets(selected: readonly string[] | null, petIds: readonly string[]): void;
  reset(): void;
  setAllowance(allow: TabAllowance | null): void;
}
export type ParsedTabState = TabState & { readonly canonical: string | null };
/** Filtro de mascotas de Tipis → Modo cuidador (017, T2383, `AD-17-37`): `selected = null` es «Todas»; `canonical` = query a escribir con `replace` (`''` = sin query) o `null` si la URL ya es canónica. */
export interface PetFilterState {
  readonly selected: readonly string[] | null;
  readonly canonical: string | null;
}

/** Valores por defecto por pantalla (se omiten de la URL, D-4). */
const DEFAULT_TAB: Readonly<Record<TabScreen, string>> = { pet: 'registro', households: 'miembros', admin: 'solicitudes', account: 'datos' };
const DEFAULT_PET_SUB = 'peso';
const MAX_VALUE_LENGTH = 32;
const NEUTRAL_HASH = '#main-content';
const PET_FILTER_PARAM = 'mascotas';
const PET_FILTER_TAB = 'cuidador';
/** Tope de valores leídos de `mascotas` (EDGE-017-001): lo demás se ignora. */
const MAX_PET_FILTER_VALUES = 20;

/** Listas cerradas por pantalla (acta sati T2320 §2). Las claves internas no se exponen en la URL. */
export const PET_TABS = ['registro', 'compartir', 'propietarios', 'cuidador', 'album', 'qr', 'carne'] as const;
export const PET_SUBS = ['peso', 'medidas', 'vacunas', 'desparasitacion', 'consultas', 'parametros', 'historial', 'asistente'] as const;
export const HOUSEHOLD_TABS = ['resumen', 'miembros', 'mascotas', 'compartir', 'cuidador', 'album', 'escena', 'asistente'] as const;
/** Mi perfil (`/cuenta`, T2372, AD-17-08; J4: 3 grupos): solo `tab`, sin `sub`. `?tab=legal` (retirado) cae en la normalización de valor desconocido y termina en Datos con `replace`; `#notificaciones` sin `?tab=` válido abre Preferencias (ancla de 016). */
export const ACCOUNT_TABS = ['datos', 'seguridad', 'preferencias'] as const;
export const ADMIN_TABS = ['solicitudes', 'parametros', 'promocion', 'perfiles', 'sugerencias', 'legal', 'acerca-de', 'mi-perfil'] as const;

/** Pestañas y subsecciones de la ficha que existen según los flags (misma regla que `visibleSections`/`visibleSubTabs`). */
export function petAllowance(flags: TabFlags): TabAllowance {
  const aux = (shown: boolean): boolean => !flags.editing && shown;
  const tabs: string[] = ['registro'];
  if (aux(flags.showShare)) tabs.push('compartir');
  if (aux(flags.showOwners)) tabs.push('propietarios');
  if (aux(flags.showCare)) tabs.push('cuidador');
  if (aux(flags.showAlbum)) tabs.push('album');
  if (aux(flags.showQr === true)) tabs.push('qr');
  if (aux(flags.showCard === true)) tabs.push('carne');
  const subs = PET_SUBS.filter((s) => (s !== 'historial' || aux(flags.showHistory)) && (s !== 'asistente' || aux(flags.showAssistant === true)));
  return { tabs, subs };
}

function defaultState(screen: TabScreen, pending: boolean): TabState {
  return { tab: DEFAULT_TAB[screen], sub: screen === 'pet' ? DEFAULT_PET_SUB : null, pending };
}

function pick(params: URLSearchParams, key: string, list: readonly string[]): { readonly count: number; readonly value: string | null } {
  const all = params.getAll(key);
  const raw = all[0];
  const value = raw !== undefined && raw.length <= MAX_VALUE_LENGTH && list.includes(raw) ? raw : null;
  return { count: all.length, value };
}

function evaluate(params: URLSearchParams, screen: TabScreen, allow: TabAllowance | null, force: boolean): ParsedTabState {
  if (allow === null) return { ...defaultState(screen, true), canonical: null };
  const def = DEFAULT_TAB[screen];
  const t = pick(params, 'tab', allow.tabs);
  const tab = t.value ?? def;
  const registro = screen === 'pet' && tab === 'registro';
  const s = pick(params, 'sub', allow.subs);
  const sub = registro ? (s.value ?? DEFAULT_PET_SUB) : null;
  const badTab = t.count > 1 || (t.count === 1 && (t.value === null || t.value === def));
  const badSub = s.count > 1 || (s.count === 1 && (!registro || s.value === null || s.value === DEFAULT_PET_SUB));
  let canonical: string | null = null;
  if (force || badTab || badSub) {
    const next = new URLSearchParams(params);
    next.delete('tab');
    next.delete('sub');
    if (tab !== def) next.append('tab', tab);
    if (sub !== null && sub !== DEFAULT_PET_SUB) next.append('sub', sub);
    const qs = next.toString();
    canonical = qs === '' ? '' : `?${qs}`;
  }
  return { tab, sub, pending: false, canonical };
}

/** Lee el estado de la query. `allow = null` (rol sin resolver) devuelve «pendiente» sin canónica. `canonical` = query a escribir con `replace` (`''` = sin query), o `null` si la URL ya es canónica. */
export function parseTabState(search: string, screen: TabScreen, allow: TabAllowance | null): ParsedTabState {
  return evaluate(new URLSearchParams(search), screen, allow, false);
}

/** URL resultante de fijar `tab`/`sub` sobre la ubicación actual; conserva el resto de parámetros y el hash, y omite los valores por defecto. */
export function buildTabUrl(location: TabLocation, screen: TabScreen, state: { readonly tab: string; readonly sub: string | null }): string {
  const next = new URLSearchParams(location.search);
  next.delete('tab');
  next.delete('sub');
  if (state.tab !== PET_FILTER_TAB) next.delete(PET_FILTER_PARAM);
  if (state.tab !== DEFAULT_TAB[screen]) next.append('tab', state.tab);
  if (screen === 'pet' && state.tab === 'registro' && state.sub !== null && state.sub !== DEFAULT_PET_SUB) next.append('sub', state.sub);
  const qs = next.toString();
  return `${location.pathname}${qs === '' ? '' : `?${qs}`}${location.hash}`;
}

/**
 * Lee el filtro `mascotas`. Solo es válido con `tab=cuidador`; la lista es CERRADA (igualdad exacta con `petIds`, sin repetidos, hasta 20 valores). Vacío, ausente, inválido o equivalente a «todas» → `selected = null`
 * y el parámetro se quita con `replace`. El valor nunca se refleja ni se usa como selector (EDGE-017-001); «no existe» y «no autorizado» dan el mismo resultado.
 */
export function parsePetFilter(search: string, petIds: readonly string[]): PetFilterState {
  const params = new URLSearchParams(search);
  const raws = params.getAll(PET_FILTER_PARAM);
  if (raws.length === 0) return { selected: null, canonical: null };
  const onTab = params.getAll('tab')[0] === PET_FILTER_TAB;
  let selected: string[] | null = null;
  if (onTab) {
    const wanted = new Set(raws.flatMap((r) => r.split(',').slice(0, MAX_PET_FILTER_VALUES)));
    const picked = petIds.filter((id) => wanted.has(id));
    selected = picked.length === 0 || picked.length === petIds.length ? null : picked;
  }
  const next = new URLSearchParams(params);
  next.delete(PET_FILTER_PARAM);
  if (selected !== null) next.append(PET_FILTER_PARAM, selected.join(','));
  const qs = next.toString();
  const canonical = qs === '' ? '' : `?${qs}`;
  const same = raws.length === 1 && selected !== null && raws[0] === selected.join(',');
  return { selected, canonical: same ? null : canonical };
}

/** URL con `mascotas=a,b` (orden de `petIds`) o sin el parámetro si `selected` es `null` o cubre todas; conserva el resto de parámetros y el hash. */
export function buildPetFilterUrl(location: TabLocation, selected: readonly string[] | null, petIds: readonly string[]): string {
  const next = new URLSearchParams(location.search);
  next.delete(PET_FILTER_PARAM);
  const picked = selected === null ? [] : petIds.filter((id) => selected.includes(id));
  if (picked.length > 0 && picked.length < petIds.length) next.append(PET_FILTER_PARAM, picked.join(','));
  const qs = next.toString();
  return `${location.pathname}${qs === '' ? '' : `?${qs}`}${location.hash}`;
}

export function createUrlTabController(options: { readonly screen: TabScreen; readonly env: TabEnv; readonly allowance: TabAllowance | null }): TabController {
  const { screen, env } = options;
  let allow = options.allowance;
  let lastSub: string | null = null;

  /** D-2: solo la pantalla de administración, sin `?tab`, con un hash que no sea el del SkipLink. */
  const legacyHash = (): string | null => {
    if (screen !== 'admin') return null;
    const { hash, search } = env.location;
    if (hash === '' || hash === '#' || hash === NEUTRAL_HASH) return null;
    return new URLSearchParams(search).getAll('tab').length === 0 ? hash.slice(1) : null;
  };
  /** Mi perfil: `#notificaciones` sin `?tab=` válido abre Preferencias y se normaliza conservando el hash. */
  const accountHash = (params: URLSearchParams): boolean => {
    if (screen !== 'account' || allow === null || env.location.hash !== '#notificaciones') return false;
    const raw = params.getAll('tab')[0];
    return raw === undefined || !allow.tabs.includes(raw);
  };
  const read = (): { readonly parsed: ParsedTabState; readonly legacy: boolean } => {
    const params = new URLSearchParams(env.location.search);
    const legacy = legacyHash();
    if (legacy !== null) params.set('tab', legacy);
    const fromHash = accountHash(params);
    if (fromHash) params.set('tab', 'preferencias');
    return { parsed: evaluate(params, screen, allow, legacy !== null || fromHash), legacy: legacy !== null };
  };
  const toState = (p: ParsedTabState): TabState => ({ tab: p.tab, sub: p.sub, pending: p.pending });
  let state: TabState = toState(read().parsed);
  const remember = (): void => {
    if (screen === 'pet' && state.tab === 'registro' && state.sub !== null) lastSub = state.sub;
  };
  remember();
  const hashOf = (): string => (screen === 'admin' ? '' : env.location.hash);

  const sync = (): TabState => {
    const { parsed, legacy } = read();
    state = toState(parsed);
    remember();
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
        env.navigate?.(withoutFragment(`${env.location.pathname}${env.location.search}`));
        return;
      }
      const sub = screen === 'pet' && tab === 'registro' ? (lastSub !== null && allow.subs.includes(lastSub) ? lastSub : DEFAULT_PET_SUB) : null;
      env.history.pushState(null, '', buildTabUrl({ ...env.location, hash: hashOf() }, screen, { tab, sub }));
      state = { tab, sub, pending: false };
      remember();
    },
    selectSub(sub) {
      if (screen !== 'pet' || allow === null || state.pending || state.tab !== 'registro' || !allow.subs.includes(sub)) return;
      if (sub === state.sub) {
        env.navigate?.(withoutFragment(`${env.location.pathname}${env.location.search}`));
        return;
      }
      env.history.replaceState(null, '', buildTabUrl(env.location, screen, { tab: 'registro', sub }));
      state = { tab: 'registro', sub, pending: false };
      remember();
    },
    selectPets(selected, petIds) {
      if (screen !== 'households' || allow === null || state.pending || state.tab !== PET_FILTER_TAB) return;
      const url = buildPetFilterUrl(env.location, selected, petIds);
      if (url === `${env.location.pathname}${env.location.search}${env.location.hash}`) return;
      env.history.replaceState(null, '', url);
    },
    reset() {
      const params = new URLSearchParams(env.location.search);
      if (params.has('tab') || params.has('sub')) env.history.replaceState(null, '', buildTabUrl({ ...env.location, hash: hashOf() }, screen, { tab: DEFAULT_TAB[screen], sub: null }));
      lastSub = null;
      state = defaultState(screen, allow === null);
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
    navigate: reloadAtTop,
  };
}

const sameState = (a: TabState, b: TabState): boolean => a.tab === b.tab && a.sub === b.sub && a.pending === b.pending;
const allowanceKey = (a: TabAllowance | null): string | null => (a === null ? null : `${a.tabs.join(',')}|${a.subs.join(',')}`);

export interface UrlTabHandle extends TabState {
  readonly selectTab: (tab: string) => void;
  readonly selectSub: (sub: string) => void;
  /** Quita `tab`/`sub` de la URL con `replace` (cambio de mascota o de Tipi). */
  readonly reset: () => void;
}

/**
 * Hook de la pantalla. `allowance = null` mientras no se conocen los flags/rol. `onPop(prev, next)` se llama tras Atrás/Adelante (para llevar el foco a la pestaña nueva solo si cambió).
 * Solo escucha `popstate`.
 */
export function useUrlTabState(screen: TabScreen, allowance: TabAllowance | null, onPop?: (prev: TabState, next: TabState) => void): UrlTabHandle {
  const ctrlRef = useRef<TabController | null>(null);
  if (ctrlRef.current === null) ctrlRef.current = createUrlTabController({ screen, env: browserEnv(), allowance });
  const ctrl = ctrlRef.current;
  const [state, setState] = useState<TabState>(() => ctrl.current());
  const shown = useRef<TabState>(state);
  const popRef = useRef(onPop);
  popRef.current = onPop;
  const publish = useCallback(
    (next: TabState): void => {
      if (sameState(shown.current, next)) return;
      shown.current = next;
      setState(next);
    },
    [],
  );
  const key = allowanceKey(allowance);
  useEffect(() => {
    ctrl.setAllowance(allowance);
    publish(ctrl.restore());
  }, [key]);
  useEffect(() => {
    const onPopState = (): void => {
      const prev = ctrl.current();
      const next = ctrl.onPopState();
      publish(next);
      popRef.current?.(prev, next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const selectTab = useCallback((tab: string): void => {
    const before = ctrl.current().tab;
    ctrl.selectTab(tab);
    publish(ctrl.current());
    if (ctrl.current().tab !== before && typeof window.scrollTo === 'function') window.scrollTo(0, 0); // 024: cambiar de pestaña sube al inicio (un ancla explícita de aviso la reaplica la pantalla después)
  }, []);
  const selectSub = useCallback((sub: string): void => {
    ctrl.selectSub(sub);
    publish(ctrl.current());
  }, []);
  const reset = useCallback((): void => {
    ctrl.reset();
    publish(ctrl.current());
  }, []);
  return { tab: state.tab, sub: state.sub, pending: state.pending, selectTab, selectSub, reset };
}

/** Escribe el filtro con `replace` (nunca `push`), solo con `tab=cuidador`. */
export function writePetFilter(selected: readonly string[] | null, petIds: readonly string[]): void {
  if (typeof window === 'undefined' || new URLSearchParams(window.location.search).getAll('tab')[0] !== PET_FILTER_TAB) return;
  const url = buildPetFilterUrl(window.location, selected, petIds);
  if (url !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(window.history.state, '', url);
}
