/**
 * Adaptador HTTP de Resend (feature 023, T3625; REQ-INV23-001, NFR-023-003): `fetch` directo a `https://api.resend.com/emails`, sin SDK ni dependencia nueva. La clave solo vive en esta clausura
 * (nunca se registra ni se incluye en errores). Un rechazo del proveedor produce `EmailSendError` con el estado HTTP y sin cuerpo, destinatario ni token (REQ-INV23-010).
 *
 * @implements REQ-INV23-001, REQ-INV23-010, NFR-023-003
 */
import { EmailSendError, type EmailMessage, type EmailSenderPort } from '../../application/ports/email-sender.port.ts';

export const RESEND_ENDPOINT = 'https://api.resend.com/emails';

export interface ResendEmailSenderOptions {
  readonly apiKey: string;
  /** Remitente verificado en Resend (placeholder: `Nombre <remitente@dominio-verificado>`; el valor real viene solo de `EMAIL_FROM`). */
  readonly from: string;
  readonly timeoutMs?: number;
  /** Inyectable en pruebas (sin llamadas reales). */
  readonly fetch?: typeof fetch;
}

export class ResendEmailSender implements EmailSenderPort {
  private readonly apiKey: string;
  private readonly from: string;
  private readonly timeoutMs: number;
  private readonly doFetch: typeof fetch;

  constructor(options: ResendEmailSenderOptions) {
    if (options.apiKey.trim() === '' || options.from.trim() === '') throw new Error('ResendEmailSender exige apiKey y from.');
    this.apiKey = options.apiKey;
    this.from = options.from;
    this.timeoutMs = options.timeoutMs ?? 10_000;
    this.doFetch = options.fetch ?? fetch;
  }

  async send(message: EmailMessage): Promise<void> {
    let response: Response;
    try {
      response = await this.doFetch(RESEND_ENDPOINT, {
        method: 'POST',
        headers: { authorization: `Bearer ${this.apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: this.from, to: [message.to], subject: message.subject, text: message.text, html: message.html }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw new EmailSendError((error as { name?: string }).name === 'TimeoutError' || (error as { name?: string }).name === 'AbortError' ? 'TIMEOUT' : 'NETWORK');
    }
    if (!response.ok) throw new EmailSendError('PROVIDER_REJECTED', response.status);
  }
}
