/**
 * Constantes de la Feature 021 (Fotos guardadas, invitaciones y pulido residual): un solo lugar para los numeros (INV-ARCH-006). Sin I/O. Crece por bloque.
 *
 * @implements INV-ARCH-006, REQ-CAD21-001, REQ-CAD21-004
 */

/** Tamano maximo de un lote de la caducidad de invitaciones de hogar por correo (una UoW por lote; patron de `NOTIFICATION_PURGE_BATCH` de 016; H-RAMA-T2938-02). */
export const EMAIL_INVITATION_PURGE_BATCH = 500;
/** `lock_timeout` corto de cada lote, en milisegundos (patron de 016: 2 s). Ante `55P03` la pasada termina y la siguiente reanuda. */
export const EMAIL_INVITATION_PURGE_LOCK_TIMEOUT_MS = 2000;
/** Presupuesto de tiempo de una pasada, en milisegundos (= `statement_timeout` de 016: 10 s); agotado, termina entre lotes y la siguiente pasada continua. */
export const EMAIL_INVITATION_PURGE_STEP_BUDGET_MS = 10_000;

/** Tamano maximo de un lote de la purga de `admin_notification_reads` (T3162; una UoW por lote, patron de la caducidad de invitaciones). */
export const ADMIN_NOTIFICATION_READ_PURGE_BATCH = 500;
/** `lock_timeout` corto de cada lote de esa purga, en milisegundos (patron de 016). */
export const ADMIN_NOTIFICATION_READ_PURGE_LOCK_TIMEOUT_MS = 2000;
/** Presupuesto de tiempo de una pasada de esa purga, en milisegundos; agotado, termina entre lotes y la siguiente continua. */
export const ADMIN_NOTIFICATION_READ_PURGE_STEP_BUDGET_MS = 10_000;
