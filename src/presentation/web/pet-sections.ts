/**
 * Secciones de la ficha de la mascota (Feature 014, Bloque B, `[GH:#92]`): módulo puro y sin DOM que decide qué pestañas principales
 * (`Registro`, `Compartir`, `Propietarios`, `Modo cuidador`, `Álbum`) y qué subpestañas de «Registro» (los 6 módulos clínicos más
 * «Historial / archivos») se ven, y traduce el `ActiveTab` de la página a (sección, subpestaña). `ActiveTab` y la firma de `PetDashboard` no cambian.
 *
 * @implements REQ-REG14-001, REQ-REG14-005, INV-REG14-001, EDGE-020-010
 */
import { RECORD_MODULES, type RecordModule } from './records.ts';

/** Subpestaña de «Registro»: un módulo clínico o el historial de archivos (`RECORD_MODULES` no cambia). */
/** 022 (T3270): `assistant` es la pestaña «Asistente» de IA, junto a «Historial / archivos». */
export type RecordSubTab = RecordModule | 'history' | 'assistant';
/** Pestaña principal de la ficha. Ningún módulo clínico es una pestaña principal (INV-REG14-001). */
export type PetSection = 'registro' | 'share' | 'owners' | 'care' | 'album' | 'qr' | 'card';
/** Valor que la página guarda (`useState<ActiveTab>('weights')`): subpestaña de registro o sección auxiliar. */
export type ActiveTab = RecordSubTab | 'album' | 'share' | 'owners' | 'care' | 'qr' | 'card';

/** Qué ranuras existen; `editing` es la edición del perfil, que oculta todo salvo «Registro» y sus 6 módulos clínicos. */
export interface SectionFlags {
  readonly showShare: boolean;
  readonly showOwners: boolean;
  readonly showCare: boolean;
  readonly showAlbum: boolean;
  /** 020 (T2751, REQ-QRF20-001): pestaña «QR» tras «Álbum»; ausente = sin pestaña (los tests y vistas anteriores no cambian). */
  readonly showQr?: boolean | undefined;
  /** 023 (Bloque H, decisión de Neo): pestaña «Carné» (`?tab=carne`) tras «QR»; ausente = sin pestaña. */
  readonly showCard?: boolean | undefined;
  readonly showHistory: boolean;
  /** 022 (T3270, REQ-IAD22-001): pestaña «Asistente» tras «Historial / archivos»; ausente = sin pestaña (la ficha anterior no cambia). */
  readonly showAssistant?: boolean | undefined;
  readonly editing: boolean;
}

export const SECTION_LABEL: Readonly<Record<PetSection, string>> = {
  registro: 'Registro',
  share: 'Compartir con veterinario',
  owners: 'Propietarios',
  care: 'Modo cuidador',
  album: 'Álbum',
  qr: 'QR',
  card: 'Carné',
};
export const HISTORY_LABEL = 'Historial / archivos';
export const ASSISTANT_LABEL = 'Asistente IA';

const AUX_SECTIONS: readonly PetSection[] = ['share', 'owners', 'care', 'album', 'qr', 'card'];

export function toSection(tab: ActiveTab): PetSection {
  return AUX_SECTIONS.includes(tab as PetSection) ? (tab as PetSection) : 'registro';
}

export function visibleSections(flags: SectionFlags): readonly PetSection[] {
  const shown: Readonly<Record<PetSection, boolean>> = {
    registro: true,
    share: !flags.editing && flags.showShare,
    owners: !flags.editing && flags.showOwners,
    care: !flags.editing && flags.showCare,
    album: !flags.editing && flags.showAlbum,
    qr: !flags.editing && flags.showQr === true,
    card: !flags.editing && flags.showCard === true,
  };
  return (['registro', ...AUX_SECTIONS] as const).filter((s) => shown[s]);
}

export function visibleSubTabs(flags: SectionFlags): ReadonlyArray<{ readonly id: RecordSubTab; readonly label: string }> {
  return [...RECORD_MODULES.map((m) => ({ id: m.id as RecordSubTab, label: m.tabLabel })), ...(!flags.editing && flags.showHistory ? [{ id: 'history' as const, label: HISTORY_LABEL }] : []), ...(!flags.editing && flags.showAssistant === true ? [{ id: 'assistant' as const, label: ASSISTANT_LABEL }] : [])];
}

/** Sección y subpestaña activas; lo no visible (p. ej. `'care'` sin ranura o `'history'` sin `mediaSlot`) cae a Registro / Peso, como hasta ahora. */
export function resolveActive(tab: ActiveTab, flags: SectionFlags): { readonly section: PetSection; readonly sub: RecordSubTab } {
  const section = toSection(tab);
  if (section !== 'registro') return visibleSections(flags).includes(section) ? { section, sub: 'weights' } : { section: 'registro', sub: 'weights' };
  return { section, sub: visibleSubTabs(flags).some((s) => s.id === tab) ? (tab as RecordSubTab) : 'weights' };
}

/** Valor de `?tab=` ↔ sección interna (017, T2322, AD-17-08): mapa cerrado; las claves internas no se exponen en la URL. */
const URL_TAB_TO_SECTION: Readonly<Record<string, PetSection>> = { registro: 'registro', compartir: 'share', propietarios: 'owners', cuidador: 'care', album: 'album', qr: 'qr', carne: 'card' };
/** Valor de `?sub=` ↔ módulo de Registro (o `history`). */
const URL_SUB_TO_MODULE: Readonly<Record<string, RecordSubTab>> = {
  peso: 'weights',
  medidas: 'measurements',
  vacunas: 'vaccinations',
  desparasitacion: 'dewormings',
  consultas: 'visits',
  parametros: 'customParameters',
  historial: 'history',
  asistente: 'assistant',
};

/** `ActiveTab` que `PetDashboard` espera a partir del estado de la URL (ya validado contra la lista cerrada). */
export function urlToActiveTab(tab: string, sub: string | null): ActiveTab {
  const section = URL_TAB_TO_SECTION[tab] ?? 'registro';
  if (section !== 'registro') return section;
  return URL_SUB_TO_MODULE[sub ?? 'peso'] ?? 'weights';
}

/** Inversa: el valor de URL de una pestaña (`sub` solo en Registro). */
export function activeTabToUrl(tab: ActiveTab): { readonly tab: string; readonly sub: string | null } {
  const section = toSection(tab);
  const urlTab = Object.keys(URL_TAB_TO_SECTION).find((k) => URL_TAB_TO_SECTION[k] === section) ?? 'registro';
  if (section !== 'registro') return { tab: urlTab, sub: null };
  return { tab: 'registro', sub: Object.keys(URL_SUB_TO_MODULE).find((k) => URL_SUB_TO_MODULE[k] === tab) ?? 'peso' };
}

/** Id del botón de pestaña (`PetDashboard`/`RegistroPanel`) que recibe el foco tras Atrás/Adelante. */
export function tabButtonId(tab: string, sub: string | null): string {
  const section = URL_TAB_TO_SECTION[tab] ?? 'registro';
  if (section !== 'registro') return `module-tab-${section}`;
  return sub === null || sub === 'peso' ? 'module-tab-weights' : `module-tab-${URL_SUB_TO_MODULE[sub] ?? 'weights'}`;
}

/** 020 (decisión de Neo, alergias): la ficha QR es del OWNER; el editor de alergias críticas también del ADMIN de hogar (la pestaña se muestra a ambos). */
export function qrTabPolicy(role: string | undefined): { readonly showTab: boolean; readonly showCard: boolean; readonly showAllergies: boolean } {
  const owner = role === 'OWNER';
  const admin = role === 'ADMIN';
  return { showTab: owner || admin, showCard: owner, showAllergies: owner || admin };
}
