import { HOUSEHOLD_PHRASE as HP } from './terms.ts';
/**
 * Logica pura del selector de mascotas propias al crear o editar un Tipi (Feature 017, T2333; acta /sati T2330 §3). Sin React ni red.
 * El tope 20 es el `maxItems` de la PETICION (AD-17-04), no un limite de producto; el servidor valida igualmente todo o nada (INV-MPT17-001).
 *
 * @implements REQ-MPT17-003, INV-MPT17-001, AD-17-04, EDGE-017-002
 */
export const PETS_REQUEST_CAP = 20;

/** Nota fija bajo el error de servidor cuando se pidieron mascotas (acta §3.3). */
export const PETS_NOT_CREATED_NOTE = `No se creó ${HP.la} ni se asignó ninguna mascota.`;
/** Nota equivalente al EDITAR: el lote es atomico, no se asigno ninguna. */
export const PETS_NOT_ASSIGNED_NOTE = `No se asignó ninguna mascota ${HP.al}.`;

/** Contador del selector (`role="status"`, acta §3.2). */
export function selectedCountText(n: number): string {
  if (n >= PETS_REQUEST_CAP) return `${PETS_REQUEST_CAP} mascotas seleccionadas (máximo por vez). Podrás asignar las demás después.`;
  if (n === 0) return 'Ninguna mascota seleccionada.';
  return n === 1 ? '1 mascota seleccionada.' : `${n} mascotas seleccionadas.`;
}

/** Marca o desmarca; nunca duplica ni supera `cap` (una marca nueva con la lista llena se ignora). */
export function toggleSelected(selected: readonly string[], petId: string, cap: number): string[] {
  if (selected.includes(petId)) return selected.filter((id) => id !== petId);
  return selected.length >= cap ? [...selected] : [...selected, petId];
}

/** Cuerpo de `POST /households`: sin la clave `petIds` si no hay marcadas (comportamiento 004); con marcadas, sin duplicados y en el orden recibido. */
export function createHouseholdBody(name: string, selected: readonly string[]): { name: string; petIds?: string[] } {
  const petIds = [...new Set(selected)];
  return petIds.length === 0 ? { name } : { name, petIds };
}

/** Texto de exito del aviso de Tipi creado: añade las mascotas asignadas solo si las hubo. */
export function assignedSuffix(n: number): string {
  if (n === 0) return '';
  return n === 1 ? ' Con 1 mascota asignada.' : ` Con ${n} mascotas asignadas.`;
}

/** Estado de las mascotas asignadas a un Tipi: `pets === null` solo mientras carga por primera vez. */
export interface HouseholdPetsState<T> {
  readonly householdId: string;
  readonly pets: readonly T[] | null;
  readonly failed: boolean;
}

/**
 * Estado al INICIAR una (re)carga (MEDIA-1 de T2333): el mismo Tipi conserva su lista (sin pasar por `null`, para que el panel «Asignar mis mascotas» no se desmonte y conserve foco y mensaje de exito);
 * otro Tipi parte de `null` (nunca se muestran mascotas de un Tipi anterior).
 */
export function petsStateOnReload<T>(cur: HouseholdPetsState<T>, householdId: string): HouseholdPetsState<T> {
  return cur.householdId === householdId ? { ...cur, failed: false } : { householdId, pets: null, failed: false };
}
