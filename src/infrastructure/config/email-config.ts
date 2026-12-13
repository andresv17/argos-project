/**
 * Configuración del correo transaccional (feature 023, T3625; REQ-INV23-001, REQ-INV23-011, NFR-023-003). Lee el entorno solo aquí (INV-ARCH-006).
 * - `EMAIL_DRIVER=resend` exige `RESEND_API_KEY` y `EMAIL_FROM`; si falta alguno la app NO arranca (fail-closed, sin caer a otro adaptador).
 * - Sin `EMAIL_DRIVER` el correo queda DESCONECTADO (`null`): la composición lo avisa en voz alta y el envío de invitaciones responde 503 `ERR-INV23-SENDING-PAUSED`. No hay adaptador nulo en runtime.
 * - Cualquier otro valor (incluidos `null` y `memory`) es inválido: esos adaptadores son solo de vitest.
 * Los mensajes de error nunca incluyen el valor recibido.
 *
 * @implements REQ-INV23-001, REQ-INV23-011, NFR-023-003
 */
export interface EmailConfig {
  readonly driver: 'resend';
  readonly apiKey: string;
  readonly from: string;
}

const FROM_PATTERN = /^[^\r\n<>]{0,80}<[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>$|^[^\s<>@\r\n]+@[^\s<>@\r\n]+\.[^\s<>@\r\n]+$/;

export function loadEmailConfig(env: Readonly<Record<string, string | undefined>> = process.env): EmailConfig | null {
  const driver = env['EMAIL_DRIVER'];
  if (driver === undefined || driver === '') return null;
  if (driver !== 'resend') throw new Error('EMAIL_DRIVER inválido: use resend (null y memory son solo de pruebas).');
  const apiKey = env['RESEND_API_KEY'];
  if (apiKey === undefined || !/^[\x21-\x7e]{8,512}$/.test(apiKey)) throw new Error('RESEND_API_KEY ausente o inválida con EMAIL_DRIVER=resend.');
  const from = env['EMAIL_FROM'];
  if (from === undefined || from.length > 200 || !FROM_PATTERN.test(from)) throw new Error('EMAIL_FROM ausente o inválido con EMAIL_DRIVER=resend.');
  return { driver, apiKey, from };
}
