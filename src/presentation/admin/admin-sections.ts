/**
 * Secciones del portal /admin (Feature 013, Bloque D, [GH:#84]; diseño: `.specify/memory/audits/sati-013-bloqueD-2026-11-28.md` §1-§2).
 * `visibleSections` es pura (reutiliza `canSeeParameters` y `canSeeAdministrators`); `useAdminSection` la ata a `?tab=` mediante `admin-url-tab-state` (copia recortada de `use-url-tab-state`, 017, T2322, D-2: el hash `#<sección>` de 013 se lee una vez y se migra con `replace`).
 * La URL es solo comodidad de navegación: el servidor autoriza cada operación (INV-ADM13-001).
 *
 * @implements REQ-ADM13-001, REQ-ADM13-003, EDGE-013-002, REQ-TAB17-001, REQ-TAB17-003, EDGE-017-001
 */
import { useCallback, useRef } from 'react';
import { useUrlTabState, type TabAllowance } from './admin-url-tab-state.ts';
import { canSeeAdministrators, canSeeParameters, type SelfView } from './administrators-view.ts';

export type AdminSectionId = 'solicitudes' | 'usuarios' | 'parametros' | 'promocion' | 'estadisticas' | 'perfiles' | 'sugerencias' | 'legal' | 'acerca-de' | 'mi-perfil';

export interface AdminSection {
  readonly id: AdminSectionId;
  readonly label: string;
  readonly visible: (self: SelfView | null) => boolean;
}

const ALWAYS = (): boolean => true;

/** Orden y etiquetas de la navegación; el valor de `?tab=` de cada sección es su `id`. */
export const ADMIN_SECTIONS: readonly AdminSection[] = [
  { id: 'solicitudes', label: 'Solicitudes', visible: ALWAYS },
  // 023 (Bloque C, D23-11): lectura para SUPER_ADMIN y OPERATOR (el servidor autoriza; SUPPORT no la ve); las acciones se muestran solo al SUPER_ADMIN.
  { id: 'usuarios', label: 'Gestión de usuarios', visible: canSeeParameters },
  { id: 'parametros', label: 'Parámetros', visible: canSeeParameters },
  { id: 'promocion', label: 'Visitas y QR', visible: ALWAYS },
  // 024 (Bloque M, #181, punto h del prototipo): totales de uso solo para SUPER_ADMIN y OPERATOR (el servidor devuelve 403 a SUPPORT); por URL, SUPPORT es redirigido a una sección visible (el aviso 403 solo aparece si el servidor lo devolviera).
  { id: 'estadisticas', label: 'Estadísticas', visible: canSeeParameters },
  { id: 'perfiles', label: 'Perfiles y roles', visible: canSeeAdministrators },
  // suggestions 0.2.0 (D1): la gestión de sugerencias es solo PLATFORM_ADMIN (= SUPER_ADMIN); sin rol conocido se oculta (falla cerrada); el servidor responde 403 ERR-SUG-ADMIN-FORBIDDEN al resto.
  { id: 'sugerencias', label: 'Sugerencias', visible: canSeeAdministrators },
  { id: 'legal', label: 'Términos y privacidad', visible: ALWAYS },
  { id: 'acerca-de', label: 'Acerca de', visible: canSeeParameters },
  { id: 'mi-perfil', label: 'Mi perfil', visible: ALWAYS },
];

/** Nombre visible de una sección (para anunciarla a tecnología de apoyo). */
export function sectionLabel(id: AdminSectionId): string {
  return ADMIN_SECTIONS.find((section) => section.id === id)?.label ?? id;
}

export function visibleSections(self: SelfView | null): readonly AdminSection[] {
  return ADMIN_SECTIONS.filter((section) => section.visible(self));
}

/** Navegación visible: las secciones permitidas menos «Mi perfil», que se abre desde la cabecera (nombre/avatar; ajuste de Neo 2026-12-05) y sigue siendo válida en `?tab=`. */
export function navSections(self: SelfView | null): readonly AdminSection[] {
  return visibleSections(self).filter((section) => section.id !== 'mi-perfil');
}

/** Hash que el `SkipLink` del portal usa; nunca cambia de sección. */
const NEUTRAL_HASH = '#main-content';

/** Secciones que no dependen del rol: se pueden montar antes de resolver `/me` (H-D2). */
const ROLE_FREE: TabAllowance = { tabs: ADMIN_SECTIONS.filter((section) => section.visible === ALWAYS).map((section) => section.id), subs: [] };

/** Valor pedido por la URL (`?tab=` o, una vez, el hash legado), solo para decidir si hay que esperar al rol. */
function requestedSection(): string | null {
  if (typeof window === 'undefined') return null;
  const tab = new URLSearchParams(window.location.search).get('tab');
  if (tab !== null) return tab;
  const { hash } = window.location;
  return hash === '' || hash === '#' || hash === NEUTRAL_HASH ? null : hash.slice(1);
}

export interface AdminSectionState {
  readonly active: AdminSectionId | null;
  readonly pending: boolean;
  /** `true` si el último cambio de sección lo inició la persona (para llevar el foco al `h2`); se consume con `consumeUserNav`. */
  readonly consumeUserNav: () => boolean;
  readonly markUserNav: () => void;
  /** Cambia de sección con `pushState` (`?tab=`); no hace nada si la sección ya está activa. */
  readonly select: (id: AdminSectionId) => void;
}

export function useAdminSection(self: SelfView | null, selfResolved: boolean): AdminSectionState {
  const userNavRef = useRef(false);
  const requested = selfResolved ? null : requestedSection();
  // H-D2: sin /me resuelto, `canSeeParameters(null)` es true (T1528); no montar secciones dependientes de rol hasta saber el rol.
  const allowance: TabAllowance | null = selfResolved ? { tabs: visibleSections(self).map((section) => section.id), subs: [] } : requested === null || ROLE_FREE.tabs.includes(requested) ? ROLE_FREE : null;
  // Atrás/Adelante (y el salto a otra sección por enlace interno) cuentan como navegación de la persona; el SkipLink (#main-content) no (H-1).
  const url = useUrlTabState(allowance, () => {
    if (window.location.hash !== NEUTRAL_HASH) userNavRef.current = true;
  });
  const consumeUserNav = useCallback((): boolean => {
    const was = userNavRef.current;
    userNavRef.current = false;
    return was;
  }, []);
  const markUserNav = useCallback((): void => {
    userNavRef.current = true;
  }, []);
  const select = useCallback(
    (id: AdminSectionId): void => {
      url.selectTab(id);
    },
    [url.selectTab],
  );
  return { active: url.pending ? null : (url.tab as AdminSectionId), pending: url.pending, consumeUserNav, markUserNav, select };
}
