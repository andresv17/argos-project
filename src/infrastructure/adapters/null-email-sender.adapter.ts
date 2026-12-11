/**
 * Adaptador de correo nulo (feature 023, T3625; REQ-INV23-001): descarta el mensaje. Solo para suites de vitest que no leen el correo; NO es un sustituto de runtime.
 *
 * @implements REQ-INV23-001
 */
import type { EmailMessage, EmailSenderPort } from '../../application/ports/email-sender.port.ts';

export class NullEmailSender implements EmailSenderPort {
  async send(_message: EmailMessage): Promise<void> {
    // Intencionalmente vacío.
  }
}
