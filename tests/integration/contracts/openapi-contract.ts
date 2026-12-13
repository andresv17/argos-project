import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import type { ValidateFunction } from 'ajv';
import { parse as parseYaml } from 'yaml';

/**
 * El OpenAPI de contracts/openapi/ como validador de respuestas reales.
 * Los $ref relativos ('../schemas/x.schema.json#/$defs/Y') se resuelven contra el $id de cada esquema
 * (https://argos.local/contracts/schemas/...), con el documento OpenAPI publicado en https://argos.local/contracts/openapi/.
 */
export const OPENAPI_PATH = 'specs/002-plataforma-v21/contracts/openapi/pet-tracker-api.openapi.yaml';
const OPENAPI_ID = 'https://argos.local/contracts/openapi/pet-tracker-api.openapi.yaml';
export const API_PREFIX = '/api';
const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

type Json = Record<string, unknown>;
export const openapi = parseYaml(readFileSync(OPENAPI_PATH, 'utf8')) as Json & { paths: Record<string, Record<string, Json>> };

export interface Operation {
  readonly method: string;
  readonly path: string;
  readonly operationId: string;
  readonly statuses: readonly string[];
}

/** Las operaciones del OpenAPI: método en mayúsculas, ruta con prefijo /api y estados declarados. */
export const OPERATIONS: readonly Operation[] = Object.entries(openapi.paths).flatMap(([path, item]) =>
  METHODS.filter((m) => item[m] !== undefined).map((m) => {
    const op = item[m] as Json & { operationId: string; responses: Json };
    return { method: m.toUpperCase(), path: `${API_PREFIX}${path}`, operationId: op.operationId, statuses: Object.keys(op.responses) };
  }),
);

// T578 (REQ-ARC-001): las rutas de medios y avatar solo existen en el OpenAPI 3.1.0 de la 004. Se incorporan al documento del arnés con sus respuestas
// tal como las declara la 004 (los `$ref` de componentes que comparten ambos documentos, como `Problem` y `ProblemDetails`, siguen resolviéndose en el de la 002).
const OPENAPI_004_PATH = 'specs/004-catalogos-registros-archivos/contracts/openapi/pet-tracker-api.openapi.yaml';
const MEDIA_004 = 'specs/004-catalogos-registros-archivos/contracts/schemas/media.schema.json';
const openapi004 = parseYaml(readFileSync(OPENAPI_004_PATH, 'utf8')) as { paths: Record<string, Record<string, Json>> };
const MEDIA_PATHS = ['/pets/{petId}/media', '/pets/{petId}/media/{mediaId}/access', '/pets/{petId}/media/{mediaId}', '/pets/{petId}/avatar'];
for (const mediaPath of MEDIA_PATHS) openapi.paths[mediaPath] = openapi004.paths[mediaPath]!;
/** Operaciones de medios y avatar de la 004: SOLO sirven para comprobar respuestas; el inventario `OPERATIONS` (la API 002 de 40 operaciones) no cambia. */
export const MEDIA_OPERATIONS: readonly Operation[] = MEDIA_PATHS.flatMap((path) =>
  METHODS.filter((m) => openapi004.paths[path]![m] !== undefined).map((m) => {
    const op = openapi004.paths[path]![m] as Json & { operationId: string; responses: Json };
    return { method: m.toUpperCase(), path: `${API_PREFIX}${path}`, operationId: op.operationId, statuses: Object.keys(op.responses) };
  }),
);



// Mismas opciones numéricas que los validadores generados (scripts/codegen.mjs): sin multipleOfPrecision, 32.85 no es múltiplo de 0.001 por coma flotante (T226).
export const ajv = new Ajv2020({ strict: false, allErrors: true, multipleOfPrecision: 10 });
addFormats(ajv);
// T525: las respuestas de mascota llevan `breedCode` (pet.schema.json 3.1.0 de la 004, mismo $id). `avatarVersion` se exige desde T584
// (columna de avatar); el resto de esquemas sigue siendo el de la 002.
const PET_004 = 'specs/004-catalogos-registros-archivos/contracts/schemas/pet.schema.json';
// T535: los parámetros adicionales llevan `symptomType` y `severity` (medical-records.schema.json 3.1.0 de la 004, mismo $id).
// T614 (H-O-T540-1, diferido desde T540): `revision` (D-16 A, solo lectura) ya la leen y la devuelven los 3 repositorios y todas las respuestas de
// registros; se RETIRÓ su exención y el arnés la exige como `required` en los 6 registros (y en los registros anidados de tablero y listados).
// T617: `symptomType` y `severity` vuelven a ser obligatorios en el registro (ya no hay exportación 3.0.0 que los omita); es un endurecimiento.
const RECORDS_004 = 'specs/004-catalogos-registros-archivos/contracts/schemas/medical-records.schema.json';
// T617: el respaldo es 3.1.0 (backup-envelope.schema.json 3.1.0 de la 004, mismo $id; conserva BackupEnvelopeV3 y los heredados, añade
// BackupEnvelopeV31 y amplía `sourceSchemaVersion` a 3.1.0). SUPERSESIÓN LEGÍTIMA, no debilitamiento: el OpenAPI de la 002 declara la respuesta de
// POST /backup/export como BackupEnvelopeV3 y la exportación ahora emite 3.1.0 (REQ-BACKUP2-001 de la 004); el arnés apunta esa respuesta a
// BackupEnvelopeV31 del mismo OpenAPI de la 004, y se valida con el esquema completo (breedCode, symptomType y severity obligatorios, sin
// propiedades adicionales). `mediaToDeleteCount` (ImportPreviewResult) es de la vista previa de T604/T605: ya se exige (T605 retiró su exención).
// T549 (REQ-LOG-002, REQ-LOG-001): `Username` admite mayúsculas (`^[A-Za-z0-9._-]+$`) y `LoginInput.username` llega a 254 (identity.schema.json 3.1.0 de la 004, mismo $id).
const IDENTITY_004 = 'specs/004-catalogos-registros-archivos/contracts/schemas/identity.schema.json';
const BACKUP_004 = 'specs/004-catalogos-registros-archivos/contracts/schemas/backup-envelope.schema.json';
const exportOk = (openapi.paths['/backup/export']!['post'] as { responses: Record<string, { content: Record<string, { schema: { $ref: string } }> }> }).responses['200']!.content['application/json']!.schema;
// 007 (Caso B, T1067): el OpenAPI de la 002 ya declara BackupEnvelopeV32; la sustitución solo aplica a la referencia heredada V3 (con V32 un replace de prefijo produciría V312).
if (exportOk.$ref.endsWith('#/$defs/BackupEnvelopeV3')) exportOk.$ref = exportOk.$ref.replace('#/$defs/BackupEnvelopeV3', '#/$defs/BackupEnvelopeV31');
for (const file of readdirSync('specs/002-plataforma-v21/contracts/schemas')) {
  if (file === 'medical-records.schema.json') {
    ajv.addSchema(JSON.parse(readFileSync(RECORDS_004, 'utf8')));
  } else if (file === 'identity.schema.json') {
    ajv.addSchema(JSON.parse(readFileSync(IDENTITY_004, 'utf8')));
  } else if (file === 'backup-envelope.schema.json') {
    // T605 (H-O-T617-2): `mediaToDeleteCount` ya lo devuelve la vista previa; se retira su exención y el arnés lo exige como `required`.
    // 017 (T2344, REQ-PAR17-004; ajuste por diseño MEDIA-3): `sourceSchemaVersion` de ImportBackupResult e ImportPreviewResult admite también 3.4.0 (el sobre 3.4.0 de 017; el contrato 004 no se edita, solo el arnés).
    const backup004 = JSON.parse(readFileSync(BACKUP_004, 'utf8')) as { $defs: Record<string, { properties?: { sourceSchemaVersion?: { enum: string[] } } }> };
    for (const name of ['ImportBackupResult', 'ImportPreviewResult']) {
      const versions = backup004.$defs[name]?.properties?.sourceSchemaVersion?.enum;
      if (versions !== undefined && !versions.includes('3.4.0')) versions.push('3.4.0');
      // 020 (T2801, REQ-LOC20-002): el sobre 3.5.0 (ENM firmada por Neo) tambien es origen valido de importacion.
      if (versions !== undefined && !versions.includes('3.5.0')) versions.push('3.5.0');
    }
    ajv.addSchema(backup004);
  } else if (file === 'pet.schema.json') {
    // T584 (H-O-004A-1): `avatarVersion` ya existe en el servidor (columna `avatar_version`); se RETIRÓ su exención y el arnés la exige como `required`
    // en toda respuesta de mascota (el esquema completo de la 004, sin filtrar).
    ajv.addSchema(JSON.parse(readFileSync(PET_004, 'utf8')));
  } else ajv.addSchema(JSON.parse(readFileSync(join('specs/002-plataforma-v21/contracts/schemas', file), 'utf8')));
}
ajv.addSchema(JSON.parse(readFileSync(MEDIA_004, 'utf8')));
// 017 (T2344, REQ-PAR17-004; ajuste por diseño MEDIA-3): la exportación emite el sobre 3.4.0 (backup-envelope-v34.schema.json de 017, que referencia por $id los tipos 3.3.0/3.1.0 de 004 y OccurredTime de
// symptom-time.schema.json). Sustitución legítima, no debilitamiento: la respuesta de POST /backup/export se valida con el esquema COMPLETO de 3.4.0 (occurredTime obligatoria-nullable, sin propiedades extra).
const C017 = 'specs/017-pulido-post-pruebas-reales/contracts/schemas';
ajv.addSchema(JSON.parse(readFileSync(join(C017, 'symptom-time.schema.json'), 'utf8')));
ajv.addSchema(JSON.parse(readFileSync(join(C017, 'backup-envelope-v34.schema.json'), 'utf8')));
// 020 (T2801, REQ-LOC20-002): la exportacion emite el sobre 3.5.0 (backup-envelope-v35.schema.json, APPROVED; +occurredTimeZone opcional-nullable). Misma sustitucion legitima: se valida con el esquema COMPLETO de 3.5.0.
const C020 = 'specs/020-pulido-ux-qr-localizacion/contracts/schemas';
ajv.addSchema(JSON.parse(readFileSync(join(C020, 'symptom-time-zone.schema.json'), 'utf8')));
ajv.addSchema(JSON.parse(readFileSync(join(C020, 'backup-envelope-v35.schema.json'), 'utf8')));
exportOk.$ref = '../schemas/backup-envelope-v35.schema.json#/$defs/BackupEnvelopeV35';
ajv.addSchema({ ...openapi, $id: OPENAPI_ID });

const pointer = (...parts: string[]) => parts.map((p) => p.replace(/~/g, '~0').replace(/\//g, '~1')).join('/');
const validators = new Map<string, ValidateFunction>();

/** Plantilla del OpenAPI que corresponde a una URL concreta (sin consulta), o null. */
export function matchOperation(method: string, url: string): Operation | null {
  const path = url.split('?')[0]!;
  return (
    [...OPERATIONS, ...MEDIA_OPERATIONS].find((op) => op.method === method.toUpperCase() && new RegExp(`^${op.path.replace(/\{[^}]+\}/g, '[^/]+')}$`).test(path)) ?? null
  );
}

export interface ContractCheck {
  readonly operationId: string | null;
  readonly errors: readonly string[];
}

const E164 = /^\+[1-9][0-9]{7,14}$/;
const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;
const IANA_ZONE = /^[A-Za-z]+(?:[_+\-][A-Za-z0-9]+)*(?:\/[A-Za-z0-9_+\-]+){0,2}$/;

// 023 (T3819, E3 D23-24): `user.emails` (SelfEmailsDelta de auth-registration 0.4.0, APPROVED) es aditivo en el perfil propio de 002 (`UserSelfProfile` es cerrado y no lo conoce). Se valida contra
// `components.schemas.SelfEmailsDelta` de ese contrato (misma forma que `v45`) y se retira antes del esquema base, sin editar el contrato firmado.
const AUTH_REGISTRATION_023 = 'specs/023-invitaciones-carne-novedades-pulido/contracts/openapi/auth-registration-0.1.0.openapi.yaml';
const selfEmailsDelta = parseYaml(readFileSync(AUTH_REGISTRATION_023, 'utf8')) as { components: { schemas: { SelfEmailsDelta: object } } };
const validateSelfEmailsDelta = ajv.compile(selfEmailsDelta.components.schemas.SelfEmailsDelta);

/**
 * Anexo aditivo de la 012 (`emergency-additive-annex.md` §1, APPROVED): `phone` (E.164 o `null`) en el perfil propio de cuenta (002) y `criticalAllergies` (0 a 5 textos de 1 a 60) en el perfil de la
 * mascota (004) son opcionales y NO editan los contratos cerrados de 001..011. Se validan aquí con su forma propia y se retiran del cuerpo antes de validar contra el esquema base; cualquier otra
 * propiedad adicional sigue fallando.
 *
 * 021 Bloque N: `avatarFocus` (`avatar-focus.schema.json`) sigue el mismo trato aditivo.
 *
 * ALCANCE HEURÍSTICO (D-3): no se acota por `operationId`; identifica el objeto por su forma (perfil propio = `preferredLanguage`+`timezone`+`username`; perfil de mascota = `avatarVersion`+`species`+`ownerUserId`)
 * y lo hace en cualquier profundidad de cualquier respuesta. Por eso un `phone` o `criticalAllergies` extra en otra operación con esa misma forma de objeto también se tolera (tras validar su forma). Acotarlo
 * por operación exigiría listar a mano las rutas de 002/004 que devuelven esos perfiles y es deuda aceptada.
 */
function withoutAnnexFields(node: unknown, errors: string[]): unknown {
  if (Array.isArray(node)) return node.map((item) => withoutAnnexFields(item, errors));
  if (typeof node !== 'object' || node === null) return node;
  const source = node as Json;
  const out: Json = {};
  const isSelfProfile = 'preferredLanguage' in source && 'timezone' in source && 'username' in source;
  const isPetProfile = 'avatarVersion' in source && 'species' in source && 'ownerUserId' in source;
  // Los registros del respaldo no llevan `revision`: su `occurredTime` la valida el esquema 3.4.0 completo y no se retira.
  const isCustomParameter = 'symptomType' in source && 'severity' in source && 'category' in source && 'recordedAt' in source && 'title' in source && 'revision' in source;
  if (isCustomParameter && !('occurredTime' in source)) errors.push('017 AD-17-05: occurredTime es obligatoria-nullable en todo parámetro de salida');
  for (const [key, value] of Object.entries(source)) {
    if (key === 'occurredTime' && isCustomParameter) {
      // 017 (T2344, REQ-PAR17-004; ajuste por diseño MEDIA-3): CustomParameterRecordV17 = el registro de 004 más `occurredTime` (HH:mm de 24 h; null fuera de SYMPTOM). Se valida su forma y se retira antes del esquema base cerrado de 004.
      const valid = value === null || (typeof value === 'string' && HH_MM.test(value) && source['category'] === 'SYMPTOM');
      if (!valid) errors.push('017 AD-17-05: occurredTime debe ser HH:mm (solo con SYMPTOM) o null');
      continue;
    }
    if (key === 'occurredTimeZone' && isCustomParameter) {
      // 020 (T2801, REQ-LOC20-002): `occurredTimeZone` = zona IANA (patron y 64 max de symptom-time-zone.schema.json) o null; solo con SYMPTOM. Se valida su forma y se retira antes del esquema base cerrado.
      const valid = value === null || (typeof value === 'string' && value.length <= 64 && IANA_ZONE.test(value) && source['category'] === 'SYMPTOM');
      if (!valid) errors.push('020 REQ-LOC20-002: occurredTimeZone debe ser una zona IANA (solo con SYMPTOM) o null');
      continue;
    }
    if (key === 'emails' && isSelfProfile) {
      if (!validateSelfEmailsDelta(value)) errors.push(`023 SelfEmailsDelta: ${(validateSelfEmailsDelta.errors ?? []).map((e) => `${e.instancePath} ${e.message}`).join('; ')}`);
      continue;
    }
    if (key === 'phone' && isSelfProfile) {
      if (value !== null && !(typeof value === 'string' && E164.test(value))) errors.push('anexo 012: phone debe ser E.164 o null');
      continue;
    }
    if (key === 'avatarFocus' && 'avatarVersion' in source) {
      // 021 Bloque N (`avatar-focus.schema.json` 0.1.0, APPROVED; REQ-PRF21-007): `avatarFocus` = `{x, y}` enteros 0..100 o `null`, aditivo en Pet/PetSummary y en AvatarVersionResult de 004. Se valida su forma y se retira.
      const coordinate = (n: unknown): boolean => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 100;
      const focus = value as Json | null;
      const ok = focus === null || (typeof focus === 'object' && Object.keys(focus).sort().join() === 'x,y' && coordinate(focus['x']) && coordinate(focus['y']));
      if (!ok) errors.push('021 REQ-PRF21-007: avatarFocus debe ser {x, y} enteros 0..100 o null');
      continue;
    }
    if (key === 'criticalAllergies' && isPetProfile) {
      const ok = Array.isArray(value) && value.length <= 5 && value.every((t) => typeof t === 'string' && t.length >= 1 && t.length <= 60);
      if (!ok) errors.push('anexo 012: criticalAllergies debe ser 0 a 5 textos de 1 a 60');
      continue;
    }
    out[key] = withoutAnnexFields(value, errors);
  }
  return out;
}

/**
 * Comprueba una respuesta contra el OpenAPI: estado declarado, tipo de contenido y cuerpo según el esquema.
 * Sin operación que coincida, o con un estado no declarado, devuelve el error correspondiente.
 */
export function checkResponse(method: string, url: string, status: number, contentType: string | undefined, body: unknown): ContractCheck {
  const op = matchOperation(method, url);
  if (op === null) return { operationId: null, errors: [`sin operación en el OpenAPI para ${method} ${url}`] };
  const template = op.path.slice(API_PREFIX.length);
  let response = (openapi.paths[template]![method.toLowerCase()] as { responses: Record<string, Json> }).responses[String(status)];
  if (response === undefined) return { operationId: op.operationId, errors: [`${op.operationId}: estado ${status} no declarado (${op.statuses.join(', ')})`] };
  let base = pointer('paths', template, method.toLowerCase(), 'responses', String(status));
  if (typeof response['$ref'] === 'string') {
    base = (response['$ref'] as string).slice(2);
    response = base.split('/').reduce<Json>((node, key) => node[key] as Json, openapi);
  }
  const content = response['content'] as Record<string, unknown> | undefined;
  if (content === undefined) return { operationId: op.operationId, errors: body === undefined || body === '' ? [] : [`${op.operationId}: ${status} no debe tener cuerpo`] };
  // Varios tipos declarados (p. ej. el avatar: image/jpeg, image/png, image/webp): se usa el que coincide con el de la respuesta.
  const declared = Object.keys(content);
  const mediaType = declared.find((type) => (contentType ?? '').startsWith(type)) ?? declared[0]!;
  if (!(contentType ?? '').startsWith(mediaType)) return { operationId: op.operationId, errors: [`${op.operationId}: content-type ${contentType} en vez de ${mediaType}`] };
  const ref = `${OPENAPI_ID}#/${base}/${pointer('content', mediaType, 'schema')}`;
  let validate = validators.get(ref);
  if (validate === undefined) {
    validate = ajv.compile({ $ref: ref });
    validators.set(ref, validate);
  }
  const annexErrors: string[] = [];
  const stripped = withoutAnnexFields(body, annexErrors);
  return {
    operationId: op.operationId,
    errors: [...annexErrors, ...(validate(stripped) ? [] : (validate.errors ?? []).map((e) => `${op.operationId} ${status}: ${e.instancePath} ${e.message}`))],
  };
}
