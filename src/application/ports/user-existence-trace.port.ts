/**
 * Puerto de la traza de usuarios (023, Bloque C, #164; D23-05; tabla `user_existence_trace`, sin FK a `users`) y del directorio de /admin (lectura que une las cuentas ACTIVE con las filas dadas de baja).
 * Todo es `Promise` (INV-ARCH-005). Sin correo, fecha de nacimiento, edad ni id de cuenta (INV-023-001, INV-023-002).
 *
 * @implements REQ-USR23-001, REQ-USR23-004, REQ-USR23-005, REQ-USR23-006, REQ-USR23-013, INV-023-002
 */
import type { DeletionChannel } from '../../domain/account/user-existence-trace.ts';

/** Fila del directorio: `ref` es el `users.id` de una cuenta ACTIVE o el id propio de la traza de una INACTIVE (opaco para el cliente). */
export interface DirectoryRow {
  readonly ref: string;
  readonly username: string;
  readonly usernameKey: string;
  readonly status: 'ACTIVE' | 'INACTIVE';
  readonly requestedAt: string;
  /** `null` = cuenta previa a la migración 0020 (sin aprobación registrada). */
  readonly acceptedAt: string | null;
  readonly deletedAt: string | null;
  readonly deletionChannel: DeletionChannel | null;
}

export interface DirectoryQuery {
  /** Texto ya normalizado por `usernameKeyOf` (vacío = sin filtro). */
  readonly q: string;
  readonly status: 'ACTIVE' | 'INACTIVE' | 'ALL';
}

export interface DirectoryPosition {
  readonly key: string;
  readonly ref: string;
}

export interface AcceptedRecord {
  readonly username: string;
  readonly requestedAt: string;
  readonly acceptedAt: string;
}

export interface UserExistenceTraceRepository {
  /** Al aceptar la cuenta: fila nueva (`deleted_at` nulo); idempotente por `username_key`. */
  recordAcceptance(row: { readonly id: string; readonly username: string; readonly requestedAt: string; readonly acceptedAt: string | null }): Promise<void>;
  /** En la MISMA transacción de la baja: completa la fila viva del nombre (o la crea si no existía) con baja, canal y `purge_after`. Una sola fila por cuenta (EDGE-023-006). */
  recordDeletion(row: { readonly id: string; readonly username: string; readonly requestedAt: string; readonly acceptedAt: string | null; readonly deletedAt: string; readonly channel: DeletionChannel; readonly purgeAfter: string }): Promise<void>;
  /** Cierto si existe una fila DADA DE BAJA con esa `username_key` (reserva hasta la purga, D23-05 b). */
  isUsernameReserved(usernameKey: string): Promise<boolean>;
  /** Últimos aceptados con aceptación real (`accepted_at` no nulo), del más reciente al más antiguo. */
  listAccepted(limit: number): Promise<AcceptedRecord[]>;
  listDirectory(query: DirectoryQuery, after: DirectoryPosition | null, limit: number): Promise<DirectoryRow[]>;
  countDirectory(query: DirectoryQuery): Promise<number>;
  /** Una entrada por `ref` (cuenta ACTIVE o traza dada de baja); `null` si no existe. */
  findDirectoryEntry(ref: string): Promise<DirectoryRow | null>;
  /** Barrido: borra las filas con `purge_after <= now` (libera también la reserva). Devuelve solo el conteo. */
  purgeDue(now: string): Promise<number>;
}
