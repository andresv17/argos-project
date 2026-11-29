/**
 * Secciones del portal /admin (Feature 013, Bloque D, [GH:#84]; diseño: `.specify/memory/audits/sati-013-bloqueD-2026-11-28.md` §1-§2).
 * `visibleSections` y `resolveHash` son puras (reutilizan `canSeeParameters` y `canSeeAdministrators`); `useAdminSection` las ata al hash del navegador sin router.
 * El hash es solo comodidad de navegación: el servidor autoriza cada operación (INV-ADM13-001).
 *
 * @implements REQ-ADM13-001, REQ-ADM13-003, EDGE-013-002
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { canSeeAdministrators, canSeeParameters, type SelfView } from './administrators-view.ts';

export type AdminSectionId = 'solicitudes' | 'parametros' | 'perfiles' | 'sugerencias' | 'legal' | 'acerca-de';

export interface AdminSection {
  readonly id: AdminSectionId;
  readonly label: string;
  readonly visible: (self: SelfView | null) => boolean;
}

const ALWAYS = (): boolean => true;

/** Orden y etiquetas de la navegación; el hash de cada sección es su `id`. */
export const ADMIN_SECTIONS: readonly AdminSection[] = [
  { id: 'solicitudes', label: 'Solicitudes', visible: ALWAYS },
  { id: 'parametros', label: 'Parámetros', visible: canSeeParameters },
  { id: 'perfiles', label: 'Perfiles y roles', visible: canSeeAdministrators },
  { id: 'sugerencias', label: 'Sugerencias', visible: ALWAYS },
  { id: 'legal', label: 'Términos y privacidad', visible: ALWAYS },
  { id: 'acerca-de', label: 'Acerca de', visible: canSeeParameters },
];

export function visibleSections(self: SelfView | null): readonly AdminSection[] {
  return ADMIN_SECTIONS.filter((section) => section.visible(self));
}

/** Hash que el `SkipLink` del portal usa; nunca cambia de sección. */
const NEUTRAL_HASH = '#main-content';

export interface ResolvedHash {
  /** Sección a montar; `null` solo con `pending`. */
  readonly id: AdminSectionId | null;
  /** Hash a escribir con `replaceState` (`''` = limpiar); `null` = no tocar. */
  readonly rewrite: string | null;
  /** El rol aún no se resolvió y el hash apunta a una sección que lo exige: mostrar «Cargando…». */
  readonly pending: boolean;
}

export function resolveHash(hash: string, visible: readonly AdminSection[], selfResolved: boolean, current: AdminSectionId | null): ResolvedHash {
  const first = (visible[0] as AdminSection).id;
  if (hash === NEUTRAL_HASH) return { id: current ?? first, rewrite: current === null ? '' : `#${current}`, pending: false };
  if (hash === '' || hash === '#') return { id: first, rewrite: null, pending: false };
  const known = ADMIN_SECTIONS.find((section) => `#${section.id}` === hash);
  // H-D2: sin /me resuelto, `canSeeParameters(null)` es true (T1528); no montar secciones dependientes de rol hasta saber el rol.
  if (known !== undefined && !selfResolved && known.visible !== ALWAYS) return { id: null, rewrite: null, pending: true };
  if (known !== undefined && visible.some((section) => section.id === known.id)) return { id: known.id, rewrite: null, pending: false };
  if (known !== undefined && !selfResolved && known.visible({ delegateId: '', role: 'SUPER_ADMIN', isRoot: false })) return { id: null, rewrite: null, pending: true };
  return { id: first, rewrite: `#${first}`, pending: false };
}

export interface AdminSectionState {
  readonly active: AdminSectionId | null;
  readonly pending: boolean;
  /** `true` si el último cambio de sección lo inició la persona (para llevar el foco al `h2`); se consume con `consumeUserNav`. */
  readonly consumeUserNav: () => boolean;
  readonly markUserNav: () => void;
}

export function useAdminSection(self: SelfView | null, selfResolved: boolean): AdminSectionState {
  const [hash, setHash] = useState<string>(() => (typeof window === 'undefined' ? '' : window.location.hash));
  const userNavRef = useRef(false);
  const currentRef = useRef<AdminSectionId | null>(null);
  const resolved = resolveHash(hash, visibleSections(self), selfResolved, currentRef.current);
  const resolvedId = resolved.id;
  useEffect(() => {
    if (resolvedId !== null) currentRef.current = resolvedId;
  }, [resolvedId]);
  useEffect(() => {
    const onHashChange = (): void => {
      // El `SkipLink` (#main-content) no cambia de sección: no cuenta como navegación de la persona (H-1).
      if (window.location.hash !== NEUTRAL_HASH) userNavRef.current = true;
      setHash(window.location.hash);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  useEffect(() => {
    if (resolved.rewrite === null) return;
    window.history.replaceState(null, '', resolved.rewrite === '' ? window.location.pathname + window.location.search : resolved.rewrite);
    setHash(resolved.rewrite);
  }, [resolved.rewrite]);
  const consumeUserNav = useCallback((): boolean => {
    const was = userNavRef.current;
    userNavRef.current = false;
    return was;
  }, []);
  const markUserNav = useCallback((): void => {
    userNavRef.current = true;
  }, []);
  return { active: resolved.id, pending: resolved.pending, consumeUserNav, markUserNav };
}
