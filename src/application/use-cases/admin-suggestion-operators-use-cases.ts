/**
 * Personajes de presentacion («operadores») y cabecera de Sugerencias en `/admin` (022, Bloque F, #34; T3314; contrato `suggestions` 0.1.0): alta, edicion (nombre, mensaje, orden, activo), borrado,
 * foto de personaje y de cabecera. Solo NOMBRE DE PRESENTACION, mensaje, foto y orden: ninguna identidad ni dato personal (decision 10; los textos son de cara al usuario, no personas reales). Invariante:
 * al menos UN personaje activo (EDGE-022-008). Las fotos usan el saneo existente (lista blanca MIME por firma, <= 512 KiB, reescritura SIN EXIF/XMP/comentarios), el prefijo propio `suggestions/` y el
 * protocolo INTENT -> put -> transaccion final -> DELETE del anterior (sin huerfanos). La URL de la foto es una URL FIRMADA de lectura (sin ruta nueva; el contrato no declara una). Los textos se tratan
 * como TEXTO. Semilla: si la tabla esta VACIA se siembran los 4 mensajes del inbox sin binarios (`DEFAULT_SUGGESTION_OPERATORS`).
 *
 * @implements REQ-SUG22-003, REQ-SUG22-006, REQ-SUG22-011, REQ-SUG22-013, REQ-SUG22-014, EDGE-022-008, INV-022-008
 */
import { MAX_IMAGE_PIXELS, MAX_IMAGE_SIDE, readImageDimensions, stripImageMetadata, type StrippableMime } from '../../domain/images/image-metadata-stripper.ts';
import { detectMediaType, isAllowedForKind } from '../../domain/media/index.ts';
import { SUGGESTIONS_HEADER_PHOTO_KEY, suggestionOperatorPhotoObjectKey } from '../../domain/media/media-keys.ts';
import { DEFAULT_SUGGESTION_OPERATORS } from '../../domain/suggestions/suggestion-operator-seed.ts';
import { canRemoveOperator } from '../../domain/suggestions/suggestion-operators.ts';
import { validateOperatorInput } from '../../domain/suggestions/suggestion-limits.ts';
import { DomainError } from '../../generated/v44/index.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import type { SuggestionOperatorRow } from '../ports/suggestions.port.ts';
import { SUGGESTIONS_HEADER_AUDIT_OBJECT, SUGGESTION_AUDIT_ACTIONS, auditSuggestionMutation } from './suggestion-admin-audit.ts';
import { SuggestionNotFoundError } from './admin-suggestions-use-cases.ts';
import { mapStorageError, purgeObjects, requireMedia } from './media-use-cases.ts';
import { readSuggestionParameters } from './suggestions-use-cases.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** Tope de la foto de un personaje o de la cabecera: 512 KiB (REQ-SUG22-014). */
export const SUGGESTION_PHOTO_MAX_BYTES = 512 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const invalidShape = (detail: string, field?: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field ?? null);
const invalidRule = (detail: string): DomainError => new DomainError('ERR-SUG-INVALID', detail);

export interface OperatorView {
  readonly id: string;
  readonly name: string;
  readonly message: string;
  readonly photoUrl: string | null;
  readonly position: number;
  readonly active: boolean;
}

/**
 * URL FIRMADA de lectura de un objeto de Sugerencias, o `null` si no hay medios, el objeto no existe o el almacenamiento falla: una foto ausente nunca rompe el envio ni la pantalla (solo se muestra sin foto).
 * El tipo se toma de los METADATOS del objeto guardado (ya saneado), sin descargar su contenido (MEDIA-1).
 */
export async function signedPhotoUrl(deps: ApplicationDeps, key: string | null): Promise<string | null> {
  if (key === null || deps.media === undefined) return null;
  try {
    const contentType = await deps.media.storage.contentTypeOf(key);
    if (contentType === null) return null;
    const ext = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
    return (await deps.media.storage.createReadUrl({ key, contentType, filename: `foto.${ext}`, ttlSeconds: deps.media.limits.signedUrlTtlSeconds })).url;
  } catch {
    return null;
  }
}

/** Siembra los 4 personajes del inbox SOLO si la tabla esta vacia (idempotente; dentro de la transaccion del llamador). */
export async function ensureDefaultOperators(r: RepositorySet, now: string): Promise<void> {
  if ((await r.suggestionOperators.list()).length > 0) return;
  for (const seed of DEFAULT_SUGGESTION_OPERATORS) await r.suggestionOperators.insert({ id: seed.id, name: seed.name, message: seed.message, photoObjectId: null, position: seed.position, active: true, createdAt: now });
}

const viewOf = async (deps: ApplicationDeps, row: SuggestionOperatorRow): Promise<OperatorView> => ({ id: row.id, name: row.name, message: row.message, photoUrl: await signedPhotoUrl(deps, row.photoObjectId), position: row.position, active: row.active });

function exactBody(input: unknown, keys: readonly string[], minProperties: number): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw invalidShape('El cuerpo debe ser un objeto.');
  const body = input as Record<string, unknown>;
  if (Object.keys(body).some((k) => !keys.includes(k))) throw invalidShape('El cuerpo trae propiedades no admitidas.');
  if (Object.keys(body).length < minProperties) throw invalidShape('El cuerpo no trae ninguna propiedad.');
  return body;
}
/** Tipos de la forma (string, entero, booleano): lo que no es de ese tipo es `ERR-SCHEMA-VALIDATION-FAILED`; los rangos y el texto son reglas (`ERR-SUG-INVALID`). */
function checkTypes(body: Record<string, unknown>): void {
  for (const key of ['name', 'message'] as const) if (key in body && typeof body[key] !== 'string') throw invalidShape('Texto invalido.', key);
  if ('position' in body && (typeof body['position'] !== 'number' || !Number.isInteger(body['position']))) throw invalidShape('El orden debe ser un entero.', 'position');
  if ('active' in body && typeof body['active'] !== 'boolean') throw invalidShape('Activo debe ser verdadero o falso.', 'active');
}
const notFound = (): SuggestionNotFoundError => new SuggestionNotFoundError();
const findOperator = async (r: RepositorySet, id: string): Promise<SuggestionOperatorRow> => {
  const found = UUID.test(id) ? await r.suggestionOperators.find(id) : null;
  if (found === null) throw notFound();
  return found;
};

/** `GET /api/admin/suggestions/operators` (siembra si esta vacia). */
export class ListAdminSuggestionOperatorsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(): Promise<{ items: OperatorView[] }> {
    const rows = await this.deps.uow.runInTransaction(async (r) => {
      await ensureDefaultOperators(r, this.deps.clock.nowIsoTimestamp());
      return r.suggestionOperators.list();
    });
    return { items: await Promise.all(rows.map((row) => viewOf(this.deps, row))) };
  }
}

/** `POST /api/admin/suggestions/operators`. */
export class CreateAdminSuggestionOperatorUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(adminId: string, input: unknown): Promise<OperatorView> {
    const body = exactBody(input, ['name', 'message', 'position', 'active'], 0);
    if (typeof body['name'] !== 'string' || typeof body['message'] !== 'string') throw invalidShape('Se esperan nombre y mensaje.', 'name');
    checkTypes(body);
    const checked = validateOperatorInput(body);
    if (!checked.ok) throw invalidRule('Nombre (1 a 80), mensaje (1 a 600) y orden (0 a 1000) deben ser texto sin caracteres de control.');
    const now = this.deps.clock.nowIsoTimestamp();
    const row: SuggestionOperatorRow = { id: this.deps.ids.nextId(), name: checked.value.name, message: checked.value.message, photoObjectId: null, position: checked.value.position, active: checked.value.active, createdAt: now };
    await this.deps.uow.runInTransaction(async (r) => {
      await ensureDefaultOperators(r, now);
      await r.suggestionOperators.insert(row);
      await auditSuggestionMutation(r, this.deps, adminId, SUGGESTION_AUDIT_ACTIONS.operatorCreated, row.id, undefined, now);
    });
    return viewOf(this.deps, row);
  }
}

/** `PATCH /api/admin/suggestions/operators/{operatorId}`. */
export class UpdateAdminSuggestionOperatorUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(adminId: string, operatorId: string, input: unknown): Promise<OperatorView> {
    const row = await this.deps.uow.runInTransaction(async (r) => {
      const current = await findOperator(r, operatorId);
      const body = exactBody(input, ['name', 'message', 'position', 'active'], 1);
      checkTypes(body);
      const merged = { name: current.name, message: current.message, position: current.position, active: current.active, ...body };
      const checked = validateOperatorInput(merged);
      if (!checked.ok) throw invalidRule('Nombre (1 a 80), mensaje (1 a 600) y orden (0 a 1000) deben ser texto sin caracteres de control.');
      if (current.active && !checked.value.active && !canRemoveOperator(await r.suggestionOperators.list(), current.id)) throw invalidRule('Debe quedar al menos un personaje activo.');
      const next: SuggestionOperatorRow = { ...current, name: checked.value.name, message: checked.value.message, position: checked.value.position, active: checked.value.active };
      await r.suggestionOperators.update(next);
      await auditSuggestionMutation(r, this.deps, adminId, SUGGESTION_AUDIT_ACTIONS.operatorUpdated, current.id, Object.keys(body));
      return next;
    });
    return viewOf(this.deps, row);
  }
}

/** `DELETE /api/admin/suggestions/operators/{operatorId}`: borra el personaje y su foto. */
export class DeleteAdminSuggestionOperatorUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(adminId: string, operatorId: string): Promise<void> {
    const { deps } = this;
    const key = await deps.uow.runInTransaction(async (r) => {
      const current = await findOperator(r, operatorId);
      if (!canRemoveOperator(await r.suggestionOperators.list(), current.id)) throw invalidRule('Debe quedar al menos un personaje activo.');
      await r.suggestionOperators.delete(current.id);
      await auditSuggestionMutation(r, deps, adminId, SUGGESTION_AUDIT_ACTIONS.operatorDeleted, current.id);
      if (current.photoObjectId !== null) await r.mediaQueue.enqueue(current.photoObjectId, 'DELETE', deps.clock.nowIsoTimestamp());
      return current.photoObjectId;
    });
    if (key !== null) await purgeObjects(deps, [key]);
  }
}

interface PreparedPhoto {
  readonly mime: StrippableMime;
  readonly bytes: Uint8Array;
}

/** Peso (<= 512 KiB), firma (JPEG, PNG o WebP), dimensiones y reescritura sin metadatos; cualquier fallo es `ERR-SCHEMA-VALIDATION-FAILED` y no toca el almacenamiento. */
function preparePhoto(bytes: Uint8Array): PreparedPhoto {
  const bad = (): DomainError => invalidShape('La foto no cumple la politica: JPEG, PNG o WebP de hasta 512 KiB.');
  if (bytes.length === 0 || bytes.length > SUGGESTION_PHOTO_MAX_BYTES) throw bad();
  const detection = detectMediaType(bytes);
  if (!detection.ok || !isAllowedForKind(detection.mime, 'PHOTO')) throw bad();
  const mime = detection.mime as StrippableMime;
  const size = readImageDimensions(mime, bytes);
  if (size === null || size.width * size.height > MAX_IMAGE_PIXELS || Math.max(size.width, size.height) > MAX_IMAGE_SIDE) throw bad();
  const clean = stripImageMetadata(mime, bytes);
  if (!clean.ok) throw bad();
  return { mime: clean.mime, bytes: clean.bytes };
}

/** `PUT /api/admin/suggestions/operators/{operatorId}/photo`. */
export class PutAdminSuggestionOperatorPhotoUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(adminId: string, operatorId: string, bytes: Uint8Array): Promise<OperatorView> {
    const { deps } = this;
    const media = requireMedia(deps);
    // Orden: personaje inexistente (404) -> politica de la foto (422) -> almacenamiento.
    const key = await deps.uow.runInTransaction(async (r) => {
      const current = await findOperator(r, operatorId);
      return suggestionOperatorPhotoObjectKey(current.id, deps.ids.nextId());
    });
    const photo = preparePhoto(bytes);
    await deps.uow.runInTransaction((r) => r.mediaQueue.enqueue(key, 'INTENT', deps.clock.nowIsoTimestamp()));
    try {
      await media.storage.put(key, photo.bytes, photo.mime);
    } catch (error) {
      await this.discard(key);
      throw mapStorageError(error);
    }
    try {
      const { row, previous } = await deps.uow.runInTransaction(async (r) => {
        const current = await findOperator(r, operatorId);
        const next: SuggestionOperatorRow = { ...current, photoObjectId: key };
        await r.suggestionOperators.update(next);
        if (current.photoObjectId !== null) await r.mediaQueue.enqueue(current.photoObjectId, 'DELETE', deps.clock.nowIsoTimestamp());
        await r.mediaQueue.remove(key);
        await auditSuggestionMutation(r, deps, adminId, SUGGESTION_AUDIT_ACTIONS.operatorPhotoSet, current.id, ['photo']);
        return { row: next, previous: current.photoObjectId };
      });
      if (previous !== null) await purgeObjects(deps, [previous]);
      return viewOf(deps, row);
    } catch (error) {
      await this.discard(key);
      throw error;
    }
  }

  private async discard(key: string): Promise<void> {
    try {
      await this.deps.uow.runInTransaction((r) => r.mediaQueue.enqueue(key, 'DELETE', this.deps.clock.nowIsoTimestamp()));
      await purgeObjects(this.deps, [key]);
    } catch {
      /* queda en la cola para el mantenimiento */
    }
  }
}

export interface HeaderView {
  readonly headerText: string;
  readonly headerPhotoUrl: string | null;
}

/** `GET /api/admin/suggestions/header`: texto vigente (el del codigo si el parametro esta vacio) y foto de cabecera. */
export class GetAdminSuggestionsHeaderUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(): Promise<HeaderView> {
    const params = await this.deps.uow.runInTransaction((r) => readSuggestionParameters(r));
    return { headerText: params.headerText, headerPhotoUrl: await signedPhotoUrl(this.deps, SUGGESTIONS_HEADER_PHOTO_KEY) };
  }
}

/** `PUT /api/admin/suggestions/header/photo`: UNA foto de cabecera, reemplazada en su sitio (clave fija). */
export class PutAdminSuggestionsHeaderPhotoUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(adminId: string, bytes: Uint8Array): Promise<HeaderView> {
    const media = requireMedia(this.deps);
    const photo = preparePhoto(bytes);
    try {
      await media.storage.put(SUGGESTIONS_HEADER_PHOTO_KEY, photo.bytes, photo.mime);
    } catch (error) {
      throw mapStorageError(error);
    }
    await this.deps.uow.runInTransaction((r) => auditSuggestionMutation(r, this.deps, adminId, SUGGESTION_AUDIT_ACTIONS.headerPhotoSet, SUGGESTIONS_HEADER_AUDIT_OBJECT, ['photo']));
    return new GetAdminSuggestionsHeaderUseCase(this.deps).execute();
  }
}
