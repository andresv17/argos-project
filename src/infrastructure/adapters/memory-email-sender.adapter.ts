/**
 * Adaptador de correo en memoria (feature 023, T3625; REQ-INV23-001): captura los mensajes para leerlos en las suites de vitest. NO es un sustituto de runtime: la composición de producción y de
 * desarrollo solo conecta el adaptador HTTP de Resend (`EMAIL_DRIVER=resend`).
 *
 * @implements REQ-INV23-001
 */
import { EmailSendError, type EmailMessage, type EmailSenderPort } from '../../application/ports/email-sender.port.ts';

export class MemoryEmailSender implements EmailSenderPort {
  readonly sent: EmailMessage[] = [];
  /** Las suites pueden forzar un fallo del proveedor. */
  failNext = false;

  async send(message: EmailMessage): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new EmailSendError('PROVIDER_REJECTED', 500);
    }
    this.sent.push(message);
  }
}
