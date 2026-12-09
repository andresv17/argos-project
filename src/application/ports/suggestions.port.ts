/**
 * Puertos de persistencia de Sugerencias (022, Bloque F, #34; T3311; REQ-SUG22-003, REQ-SUG22-008, REQ-SUG22-009, REQ-SUG22-012, INV-022-008): `suggestion_groups`, `suggestions` y `suggestion_operators`.
 * Solo se obtienen dentro de `UnitOfWorkPort.runInTransaction`; todo es `Promise` (INV-ARCH-005). Filas en camelCase; marcas ISO UTC. SIN identidad de operador en la BD: `suggestions` no referencia
 * al personaje mostrado y `suggestion_operators` guarda solo nombre de presentacion, mensaje y foto (decision 10).
 *
 * @implements REQ-SUG22-003, REQ-SUG22-008, REQ-SUG22-009, REQ-SUG22-012, INV-022-008, INV-ARCH-005
 */
import type { ClassificationStatus, SuggestionCategory, SuggestionPriority, SuggestionStatus } from '../../domain/suggestions/suggestion-groups.ts';

export interface SuggestionGroupRow {
  readonly id: string;
  readonly status: SuggestionStatus;
  readonly priority: SuggestionPriority | null;
  readonly category: SuggestionCategory;
  /** Titulo generado o recortado del cuerpo (texto derivado del autor; solo `/admin`). */
  readonly title: string | null;
  /** Titulo publico curado por el administrador; `null` = no publico. */
  readonly publicTitle: string | null;
  /** Descripcion publica curada por el administrador (una linea, 1..300) o `null` (0.4.0, REQ-SUG22-016). */
  readonly publicDescription?: string | null;
  readonly mergedInto: string | null;
  readonly embedding: readonly number[] | null;
  readonly classificationStatus: ClassificationStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SuggestionRow {
  readonly id: string;
  readonly userId: string;
  readonly groupId: string;
  /** Texto original (dato personal indirecto): solo `/admin` sin autor ni correo y el propio usuario. */
  readonly body: string;
  readonly createdAt: string;
}

export interface SuggestionOperatorRow {
  readonly id: string;
  readonly name: string;
  readonly message: string;
  readonly photoObjectId: string | null;
  readonly position: number;
  readonly active: boolean;
  readonly createdAt: string;
}

export interface SuggestionGroupRepository {
  insert(row: SuggestionGroupRow): Promise<void>;
  find(id: string): Promise<SuggestionGroupRow | null>;
  /** Filas de los ids existentes (los ausentes se omiten). */
  findMany(ids: readonly string[]): Promise<SuggestionGroupRow[]>;
  /** Actualiza SOLO si la fila existe: nunca inserta (una clasificacion o fusion en vuelo sobre un grupo ya borrado no lo resucita, EDGE-022-015). */
  update(row: SuggestionGroupRow): Promise<void>;
  /** Grupos cuyo `mergedInto` esta en `ids` (fuentes fusionadas), para el calculo de autores recursivo. */
  findMergedInto(ids: readonly string[]): Promise<SuggestionGroupRow[]>;
  /** Grupos con alguno de los `statuses` (zona publica y `/admin`); el llamador filtra y ordena. */
  listByStatuses(statuses: readonly SuggestionStatus[]): Promise<SuggestionGroupRow[]>;
  /** Borra el grupo; los que apuntaban a el con `mergedInto` quedan en `null` (`ON DELETE SET NULL`). */
  delete(id: string): Promise<void>;
}

export interface SuggestionRepository {
  /**
   * Bloqueo por usuario (EDGE-022-006): serializa los envios del mismo usuario dentro de la transaccion (PostgreSQL: `SELECT ... FOR UPDATE` sobre la cuenta; SQLite y memoria ya serializan las
   * escrituras en `BEGIN IMMEDIATE` / cola). Debe llamarse ANTES de contar los cupos.
   */
  lockUser(userId: string): Promise<void>;
  insert(row: SuggestionRow): Promise<void>;
  /** Sugerencias del usuario creadas en `[fromIso, toIso)` (cupo diario por dia civil Bogota). */
  countCreatedBetween(userId: string, fromIso: string, toIso: string): Promise<number>;
  /** `groupId` de CADA sugerencia del usuario (con repeticion): base del cupo de pendientes derivado. */
  groupIdsOfUser(userId: string): Promise<string[]>;
  /** Retencion (D22-14): borra las sugerencias con `created_at` anterior a `cutoffIso` y devuelve el `groupId` de CADA una borrada (con repeticion). */
  deleteCreatedBefore(cutoffIso: string): Promise<string[]>;
  /** Limpieza de /admin (0.3.0): borra las sugerencias propias de `groupIds` y devuelve el `groupId` de CADA una borrada (con repeticion). */
  deleteInGroups(groupIds: readonly string[]): Promise<string[]>;
  /** Limpieza de /admin (0.3.0, `ALL`): borra TODAS las sugerencias y devuelve el `groupId` de CADA una borrada (con repeticion). */
  deleteAll(): Promise<string[]>;
  /** Todas las sugerencias del usuario (`GET /api/suggestions/mine`), mas recientes primero (`createdAt` desc, `id` asc). */
  listByUser(userId: string): Promise<SuggestionRow[]>;
  /** Una sugerencia por id (o `null`). */
  find(id: string): Promise<SuggestionRow | null>;
  /** Sugerencias cuyo `groupId` esta en `groupIds` (bandeja y detalle de `/admin`; el llamador oculta el autor). */
  listByGroups(groupIds: readonly string[]): Promise<SuggestionRow[]>;
  /** Mueve una sugerencia a otro grupo (clasificacion manual). */
  moveToGroup(id: string, groupId: string): Promise<void>;
  /** Sugerencias propias de un grupo (sin contar las de los grupos fusionados en el). */
  countInGroup(groupId: string): Promise<number>;
  /** Borrado propio (0.6.0, REQ-SUG22-018): borra UNA sugerencia por id. El llamador reconcilia el grupo en la misma transaccion. */
  deleteById(id: string): Promise<void>;
}

export interface SuggestionOperatorRepository {
  insert(row: SuggestionOperatorRow): Promise<void>;
  find(id: string): Promise<SuggestionOperatorRow | null>;
  /** Actualiza SOLO si la fila existe. */
  update(row: SuggestionOperatorRow): Promise<void>;
  delete(id: string): Promise<void>;
  /** Orden por `position`, luego `createdAt`, luego `id`. */
  list(): Promise<SuggestionOperatorRow[]>;
}
