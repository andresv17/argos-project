/**
 * Lógica pura del panel «Asistente de la Manada» (022, T3279; REQ-IAD22-013, REQ-IAD22-014, EDGE-022-017): qué mascotas ofrece el selector (solo con lectura clínica, como el servidor:
 * `READ_ALERTS` = OWNER, ADMIN y CAREGIVER; el READER no) y cómo cambia el estado al elegir. Nada se persiste: ni la selección ni el texto.
 *
 * @implements REQ-IAD22-013, REQ-IAD22-014, EDGE-022-017
 */
import { HERD_TEXT } from './assistant-view.ts';
import { canSeeAlerts } from './view-model.ts';

export interface HerdPet {
  readonly id: string;
  readonly name: string;
}
export interface HerdState {
  readonly selectedId: string;
  /** Nombre de la mascota que dejó de ser accesible (alerta hasta la siguiente elección). */
  readonly goneName: string | null;
  /** Primera línea del registro tras elegir/cambiar de mascota (aria-live). */
  readonly announce: string | null;
}
export const INITIAL_HERD: HerdState = { selectedId: '', goneName: null, announce: null };

/** Mascotas de la Manada con lectura clínica del usuario, menos las que el servidor ya declaró inaccesibles (404 uniforme). Sin rol conocido NO es legible. */
export function eligibleHerdPets(pets: ReadonlyArray<{ readonly id: string; readonly name: string; readonly myRole: string | undefined }>, goneIds: ReadonlySet<string>): readonly HerdPet[] {
  return pets.filter((p) => p.myRole !== undefined && canSeeAlerts(p.myRole) && !goneIds.has(p.id)).map((p) => ({ id: p.id, name: p.name }));
}

export function herdAfterSelect(state: HerdState, eligible: readonly HerdPet[], id: string): HerdState {
  if (id === '') return { ...INITIAL_HERD };
  const pet = eligible.find((p) => p.id === id);
  if (pet === undefined) return state;
  return { selectedId: pet.id, goneName: null, announce: HERD_TEXT.switched(pet.name) };
}

/** La mascota elegida dejó de ser accesible: se vuelve al selector con el aviso. */
export const herdAfterGone = (name: string): HerdState => ({ selectedId: '', goneName: name, announce: null });
