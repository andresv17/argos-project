/**
 * Decorador del remitente de correo que cuenta los envios ACEPTADOS por familia (024, Bloque M, T4134, #181; REQ-EST24-002, EDGE-024-017, INV-024-003): `EMAILS_TRANSACTIONAL` (sin categoria), `EMAILS_NOTIFICATION` y `EMAILS_LIST`.
 * El conteo es best-effort en su propia transaccion, DESPUES del envio: un fallo del contador nunca falla ni retrasa el correo. Solo numeros; ni destinatario ni asunto.
 *
 * @implements REQ-EST24-002, EDGE-024-017, INV-024-003
 */
import type { EmailMessage, EmailSenderPort } from '../../application/ports/email-sender.port.ts';
import type { UnitOfWorkPort } from '../../application/ports/unit-of-work.port.ts';
import type { UsageMetric } from '../../application/ports/usage-counter.port.ts';
import { recordUsage } from '../../application/use-cases/usage-recorder.ts';

export const emailUsageMetric = (message: Pick<EmailMessage, 'category'>): UsageMetric =>
  message.category === 'NOTIFICATION' ? 'EMAILS_NOTIFICATION' : message.category === 'LIST' ? 'EMAILS_LIST' : 'EMAILS_TRANSACTIONAL';

export class UsageCountingEmailSender implements EmailSenderPort {
  constructor(
    private readonly inner: EmailSenderPort,
    private readonly uow: UnitOfWorkPort,
    private readonly nowIso: () => string,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    await this.inner.send(message);
    try {
      const metric = emailUsageMetric(message);
      const now = this.nowIso();
      await this.uow.runInTransaction((repositories) => recordUsage(repositories, now, metric));
    } catch {
      // Best-effort: el correo ya salio.
    }
  }
}
