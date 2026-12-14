/**
 * Estado del resumen de solicitudes de cuenta pendientes (024, Bloque F, D24-12 = A; tabla `registration_summary_state`, una sola fila; REQ-PAR24-004, EDGE-024-014).
 * Cuando una solicitud nueva llega DENTRO del intervalo de `email.admin_notice.min_interval_minutes`, no se envia nada en ese momento: se anota el vencimiento (`next_due_at`) y el barrido
 * (`NOTIFICATION_SWEEP`) envia UN resumen al vencer. La reserva es una escritura condicional atomica por clave (`REGISTRATION_SUMMARY:<next_due_at>`): con varias instancias solo una la gana.
 * Sin datos de los solicitantes: solo un instante y un conteo (INV-023-011).
 *
 * @implements REQ-PAR24-004, EDGE-024-014, INV-023-011
 */
export interface RegistrationSummaryState {
  /** Instante UTC (ISO) en que vence el resumen retenido; `null` = nada que avisar. */
  readonly nextDueAt: string | null;
  /** Solicitudes retenidas desde el ultimo aviso (informativo; el conteo real se lee de las pendientes al enviar). */
  readonly pendingCount: number;
}

export interface RegistrationSummaryStateRepository {
  /** Anota una solicitud retenida: conserva el `next_due_at` vigente (el primero gana) y suma 1 al conteo. */
  hold(dueAt: string): Promise<void>;
  find(): Promise<RegistrationSummaryState>;
  /** Reserva atomica del resumen vencido: solo si `next_due_at` sigue siendo `dueAt` lo pone en NULL y el conteo en 0 y devuelve `true`; si otra instancia ya lo reservo, `false`. */
  claim(dueAt: string): Promise<boolean>;
}

/** Clave de reserva del resumen (documenta la clave por instante; la reserva real es la escritura condicional sobre `next_due_at`). */
export const registrationSummaryKey = (dueAt: string): string => `REGISTRATION_SUMMARY:${dueAt}`;
