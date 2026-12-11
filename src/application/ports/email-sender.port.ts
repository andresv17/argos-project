/**
 * Puerto de envío de correo transaccional (feature 023, Bloque F, T3625; REQ-INV23-001, NFR-023-003).
 * En runtime solo opera el adaptador HTTP de Resend (`EMAIL_DRIVER=resend`); los adaptadores nulo y memoria existen únicamente para las suites de vitest.
 * Un fallo del envío se informa con `EmailSendError` SIN el destinatario, el cuerpo ni el token (REQ-INV23-010).
 *
 * @implements REQ-INV23-001, REQ-INV23-010
 */
export interface EmailMessage {
  /** Destinatario (correo normalizado). Nunca se registra. */
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

export interface EmailSenderPort {
  /** Entrega el mensaje al proveedor; rechaza con `EmailSendError` si el proveedor no lo acepta. */
  send(message: EmailMessage): Promise<void>;
}

/** Fallo de envío sin datos personales: solo un motivo corto y, si existe, el estado HTTP del proveedor. */
export class EmailSendError extends Error {
  constructor(readonly reason: 'PROVIDER_REJECTED' | 'NETWORK' | 'TIMEOUT', readonly providerStatus: number | null = null) {
    super(`email_send_failed:${reason}${providerStatus === null ? '' : `:${providerStatus}`}`);
    this.name = 'EmailSendError';
  }
}
