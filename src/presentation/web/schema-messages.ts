import { HOUSEHOLD_PHRASE as HP } from './terms.ts';
/**
 * Mensajes humanos de error de esquema (T293, REQ-UI-005, REQ-UI2-006, INV-ARCH-003; decisiones D1 y D2 del hallazgo 6-A).
 * Solo presentación: el código del error sigue siendo el del catálogo; aquí solo se redacta el texto visible para
 * `ERR-SCHEMA-VALIDATION-FAILED`, de modo que ningún campo muestre «El payload incumple el esquema formal…».
 *
 * @implements REQ-UI-005, REQ-UI2-006, INV-ARCH-003, ERR-SCHEMA-VALIDATION-FAILED
 */

/** Sintagma nominal en lenguaje llano de cada campo de los formularios (nombre del campo del contrato → texto). */
const FIELD_PHRASE: Readonly<Record<string, string>> = {
  username: 'el usuario',
  displayName: 'el nombre visible',
  email: 'el correo',
  password: 'la contraseña',
  confirmPassword: 'la confirmación de la contraseña',
  currentPassword: 'la contraseña actual',
  newPassword: 'la contraseña nueva',
  confirmationPhrase: 'la frase de confirmación',
  name: 'el nombre',
  species: 'la especie',
  breed: 'la raza',
  birthDate: 'la fecha de nacimiento',
  deceasedAt: 'la fecha de fallecimiento',
  lifeStatus: 'el estado',
  biography: 'la biografía',
  sex: 'el sexo',
  avatarUrl: 'la URL del avatar',
  baseHouseholdId: `la ${HP.s} base`,
  roleOnJoin: 'el rol al unirse',
  preferredLanguage: 'el idioma',
  timezone: 'la zona horaria',
  recordedAt: 'la fecha',
  weightKg: 'el peso',
  neckCm: 'la medida del cuello',
  chestCm: 'la medida del pecho',
  backLengthCm: 'el largo del lomo',
  waistCm: 'la medida de la cintura',
  notes: 'las notas',
  vaccineName: 'el nombre de la vacuna',
  appliedAt: 'la fecha de aplicación',
  nextBoosterAt: 'la fecha del próximo refuerzo',
  batchOrClinic: 'el lote o la clínica',
  productBrand: 'el producto',
  dewormingType: 'el tipo de desparasitación',
  nextSuggestedDoseAt: 'la fecha de la próxima dosis',
  visitDate: 'la fecha de la consulta',
  reason: 'el motivo',
  diagnosis: 'el diagnóstico',
  treatment: 'el tratamiento',
  clinicOrVet: 'la clínica o el veterinario',
  observations: 'las observaciones',
  category: 'la categoría',
  symptomType: 'el tipo de síntoma',
  severity: 'la intensidad',
  title: 'el título',
  description: 'la descripción',
};

/** Frase para un error general del formulario (por ejemplo, un dato que el formulario no admite). */
export const GENERAL_SCHEMA_MESSAGE = 'Revisa los datos: hay un dato que este formulario no admite.';

/** Hora del síntoma inválida (REQ-PAR17-004, acta /sati T2340 §3.2): sin reflejar lo tecleado (R7). */
export const OCCURRED_TIME_MESSAGE = 'Escribe una hora válida, de 00:00 a 23:59.';

/** Mensaje llano para un campo con error de esquema; sin campo conocido, la frase general. */
export function humanSchemaMessage(field?: string): string {
  if (field === undefined) return GENERAL_SCHEMA_MESSAGE;
  if (field === 'occurredTime') return OCCURRED_TIME_MESSAGE;
  const phrase = FIELD_PHRASE[field];
  return phrase === undefined ? GENERAL_SCHEMA_MESSAGE : `Revisa ${phrase}: falta o no tiene un formato válido.`;
}

/** Marca de una regla de negocio del servidor: su `detail` cita el requisito que la origina, p. ej. «(REQ-FAL7-005)». Los errores crudos de JSON Schema no la llevan. */
const BUSINESS_RULE_MARK = /\(REQ-[A-Z0-9]+-\d+\)/;
/** Rastros de un error técnico de JSON Schema (nombre del esquema, verbos de Ajv, vocabulario del formal): nunca se muestran. */
const TECHNICAL_TRACE = /\b(must|should|payload|schema|instancePath|additionalProperties|keyword)\b|esquema|\b[A-Z][A-Za-z0-9]*(?:Input|Request|Profile|Body):|^\s*\//i;

/**
 * Mensaje humano de una regla de negocio que el servidor devuelve bajo `ERR-SCHEMA-VALIDATION-FAILED` (p. ej. fecha posterior al fallecimiento, REQ-FAL7-005):
 * se conserva en lugar del genérico «Revisa la fecha…», sin la referencia al requisito ni la lista de identificadores internos. `undefined` si el texto es un error
 * técnico crudo de esquema o no es una regla de negocio reconocible (entonces se usa `humanSchemaMessage`).
 */
export function businessRuleMessage(detail: string | undefined): string | undefined {
  if (detail === undefined || !BUSINESS_RULE_MARK.test(detail) || TECHNICAL_TRACE.test(detail)) return undefined;
  const text = detail
    .replace(/\s*\(REQ-[A-Z0-9]+-\d+\)/g, '')
    .replace(/:\s*[A-Za-z]+:[^\s,]+(?:,\s*[A-Za-z]+:[^\s,]+)*\.?\s*$/, '.')
    .trim();
  return text === '' ? undefined : text;
}
