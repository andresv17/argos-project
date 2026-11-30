/**
 * Puerto del contador agregado de visitas por fuente (feature 015, Bloque G, T2093; REQ-PUB15-003, REQ-PUB15-004, INV-PUB15-001, NFR-015-004): solo `(src, day) -> count`, sin IP, agente, cookie ni referencia.
 * `day` = día civil de `America/Bogota` calculado por el llamador con el reloj del servidor. La fuente ya llega validada contra la lista blanca vigente (o `OTRAS`).
 *
 * @implements REQ-PUB15-003, REQ-PUB15-004, INV-PUB15-001, NFR-015-004
 */
export interface PromoVisitRecord {
  readonly src: string;
  readonly day: string;
  readonly count: number;
}

export interface PromoVisitRepositoryPort {
  /** UPSERT incremental atómico: crea la fila con 1 o suma 1. */
  increment(src: string, day: string): Promise<void>;
  /** Filas con `from <= day <= to`, ordenadas por `src` y `day`. */
  listRange(from: string, to: string): Promise<PromoVisitRecord[]>;
  /** Conteo BRUTO para las métricas públicas (REQ-PUB15-002): usuarios ACTIVE y mascotas (incluidas fallecidas) de usuarios ACTIVE. Solo la capa de aplicación lo ve; nunca sale tal cual. */
  countPublicStats(): Promise<{ readonly owners: number; readonly pets: number }>;
  /** Retención: borra las filas con `day < cutoffDay` (exclusivo; se conserva `hoy − 400`). Devuelve cuántas borró. */
  purgeBefore(cutoffDay: string): Promise<number>;
}
