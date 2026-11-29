/**
 * Secciones de la ficha de la mascota (Feature 014, Bloque B, `[GH:#92]`): módulo puro y sin DOM que decide qué pestañas principales
 * (`Registro`, `Compartir`, `Propietarios`, `Modo cuidador`, `Álbum`) y qué subpestañas de «Registro» (los 6 módulos clínicos más
 * «Historial / Archivos») se ven, y traduce el `ActiveTab` de la página a (sección, subpestaña). `ActiveTab` y la firma de `PetDashboard` no cambian.
 *
 * @implements REQ-REG14-001, REQ-REG14-005, INV-REG14-001
 */
import { RECORD_MODULES, type RecordModule } from './records.ts';

/** Subpestaña de «Registro»: un módulo clínico o el historial de archivos (`RECORD_MODULES` no cambia). */
export type RecordSubTab = RecordModule | 'history';
/** Pestaña principal de la ficha. Ningún módulo clínico es una pestaña principal (INV-REG14-001). */
export type PetSection = 'registro' | 'share' | 'owners' | 'care' | 'album';
/** Valor que la página guarda (`useState<ActiveTab>('weights')`): subpestaña de registro o sección auxiliar. */
export type ActiveTab = RecordSubTab | 'album' | 'share' | 'owners' | 'care';

/** Qué ranuras existen; `editing` es la edición del perfil, que oculta todo salvo «Registro» y sus 6 módulos clínicos. */
export interface SectionFlags {
  readonly showShare: boolean;
  readonly showOwners: boolean;
  readonly showCare: boolean;
  readonly showAlbum: boolean;
  readonly showHistory: boolean;
  readonly editing: boolean;
}

export const SECTION_LABEL: Readonly<Record<PetSection, string>> = {
  registro: 'Registro',
  share: 'Compartir',
  owners: 'Propietarios',
  care: 'Modo cuidador',
  album: 'Álbum',
};
export const HISTORY_LABEL = 'Historial / Archivos';

const AUX_SECTIONS: readonly PetSection[] = ['share', 'owners', 'care', 'album'];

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
  };
  return (['registro', ...AUX_SECTIONS] as const).filter((s) => shown[s]);
}

export function visibleSubTabs(flags: SectionFlags): ReadonlyArray<{ readonly id: RecordSubTab; readonly label: string }> {
  return [...RECORD_MODULES.map((m) => ({ id: m.id as RecordSubTab, label: m.tabLabel })), ...(!flags.editing && flags.showHistory ? [{ id: 'history' as const, label: HISTORY_LABEL }] : [])];
}

/** Sección y subpestaña activas; lo no visible (p. ej. `'care'` sin ranura o `'history'` sin `mediaSlot`) cae a Registro / Peso, como hasta ahora. */
export function resolveActive(tab: ActiveTab, flags: SectionFlags): { readonly section: PetSection; readonly sub: RecordSubTab } {
  const section = toSection(tab);
  if (section !== 'registro') return visibleSections(flags).includes(section) ? { section, sub: 'weights' } : { section: 'registro', sub: 'weights' };
  return { section, sub: visibleSubTabs(flags).some((s) => s.id === tab) ? (tab as RecordSubTab) : 'weights' };
}
