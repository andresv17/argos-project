/**
 * `petIds` de la peticion de crear o editar un Tipi (Feature 017, T2333; contrato `households-pets.openapi.yaml` 0.1.0 DRAFT, `PetIdList`).
 * Validacion PURA y previa a cualquier lectura de repositorio: lista de 1..20 UUID v4 en minusculas, sin duplicados. Cualquier otra forma es `ERR-SCHEMA-VALIDATION-FAILED` (422).
 * `minItems: 1` se aplica LITERAL (una lista vacia es 422); el texto de `createHousehold` dice «vacio = comportamiento 004» y queda pendiente de aclarar por `/architect`.
 * El tope 20 es una cota de tamano de peticion (AD-17-04), no un limite de mascotas por Tipi.
 *
 * @implements REQ-MPT17-003, INV-MPT17-001, AD-17-04, ERR-SCHEMA-VALIDATION-FAILED
 */
import { DomainError } from '../../generated/index.ts';

export const PET_IDS_MAX = 20;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Textos constantes por motivo: ningun `new DomainError(...)` interpola valores (NFR-017-002, H-17-05; guardia t2314). */
const REASONS = {
  notList: 'petIds debe ser una lista.',
  empty: 'petIds debe tener al menos un elemento.',
  tooMany: 'petIds no admite mas de 20 elementos.',
  badItem: 'petIds solo admite identificadores validos.',
  repeated: 'petIds no admite elementos repetidos.',
} as const;

const invalid = (reason: keyof typeof REASONS): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', REASONS[reason], 'petIds');

/** Valida una `PetIdList` y la devuelve en el orden recibido; lanza 422 sin eco de los valores. */
export function parsePetIds(value: unknown): readonly string[] {
  if (!Array.isArray(value)) throw invalid('notList');
  if (value.length < 1) throw invalid('empty');
  if (value.length > PET_IDS_MAX) throw invalid('tooMany');
  const ids: string[] = [];
  for (const item of value as unknown[]) {
    if (typeof item !== 'string' || !UUID_V4.test(item)) throw invalid('badItem');
    ids.push(item);
  }
  if (new Set(ids).size !== ids.length) throw invalid('repeated');
  return ids;
}

/**
 * `CreateHouseholdWithPetsInput`: separa `petIds` (opcional) del resto, que sigue siendo el `CreateHouseholdInput` de 004 (se valida donde siempre). Sin la clave, `petIds` es `undefined`.
 * Un cuerpo que no es objeto se devuelve tal cual para que el 422 lo dicte la validacion existente.
 */
export function splitCreateHouseholdInput(input: unknown): { readonly rest: unknown; readonly petIds: readonly string[] | undefined } {
  if (typeof input !== 'object' || input === null || Array.isArray(input) || !('petIds' in input)) return { rest: input, petIds: undefined };
  const { petIds, ...rest } = input as Record<string, unknown>;
  return { rest, petIds: parsePetIds(petIds) };
}

/** `AssignPetsInput`: objeto cerrado con `petIds` obligatorio. */
export function parseAssignPetsInput(input: unknown): readonly string[] {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'AssignPetsInput debe ser un objeto.', null);
  const keys = Object.keys(input);
  const extra = keys.find((k) => k !== 'petIds');
  if (extra !== undefined) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'AssignPetsInput: hay una propiedad no permitida.', extra);
  if (!keys.includes('petIds')) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'AssignPetsInput: petIds es obligatorio.', 'petIds');
  return parsePetIds((input as Record<string, unknown>)['petIds']);
}
