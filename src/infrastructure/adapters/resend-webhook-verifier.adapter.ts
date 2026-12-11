/**
 * Verificador del webhook de Resend (feature 023, Bloque F, R4, T3763; contrato `email-provider-webhooks` 0.1.0; REQ-INV23-024, EDGE-023-028). Resend firma con Svix; esquema contrastado el 2026-12-11 con la documentacion vigente
 * (resend.com/docs/webhooks/verify-webhooks-requests y docs.svix.com/receiving/verifying-payloads/how-manual):
 * - Cabeceras `svix-id`, `svix-timestamp` (segundos Unix) y `svix-signature` (lista separada por espacios de `v1,<base64>`).
 * - Contenido firmado: `<svix-id>.<svix-timestamp>.<cuerpo crudo>` (los bytes exactos recibidos, sin reserializar).
 * - Clave: base64 del secreto tras quitar el prefijo `whsec_`; HMAC-SHA-256 en base64; comparacion en tiempo constante contra cada firma `v1`.
 * - Tolerancia de la marca de tiempo: 5 minutos (la documentacion de Resend no fija la cifra; es el valor por defecto de las librerias de Svix y el firmado por Neo).
 * Eventos nativos de Resend: `email.bounced` (`data.bounce.type`; solo `Permanent` es rebote duro), `email.complained`, `email.delivered`; destinatarios en `data.to[]`. Sin PII en errores ni logs.
 *
 * @implements REQ-INV23-024, EDGE-023-028
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { EmailWebhookVerifierPort, NormalizedEmailEvent, VerifiedEmailWebhook } from '../../application/ports/email-webhook.port.ts';

export const RESEND_WEBHOOK_TOLERANCE_MS = 5 * 60 * 1000;
const MAX_ADDRESSES = 50;

const single = (value: string | string[] | undefined): string | null => (typeof value === 'string' && value.length > 0 ? value : null);

function normalize(body: unknown): NormalizedEmailEvent {
  const other: NormalizedEmailEvent = { type: 'OTHER', addresses: [], occurredAt: null };
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return other;
  const envelope = body as Record<string, unknown>;
  const data = typeof envelope['data'] === 'object' && envelope['data'] !== null && !Array.isArray(envelope['data']) ? (envelope['data'] as Record<string, unknown>) : {};
  const to = Array.isArray(data['to']) ? data['to'].filter((a): a is string => typeof a === 'string' && a.length > 0 && a.length <= 254).slice(0, MAX_ADDRESSES) : [];
  const occurredAt = typeof envelope['created_at'] === 'string' ? envelope['created_at'] : null;
  const bounce = typeof data['bounce'] === 'object' && data['bounce'] !== null ? (data['bounce'] as Record<string, unknown>) : {};
  switch (envelope['type']) {
    case 'email.bounced':
      return { type: bounce['type'] === 'Permanent' ? 'HARD_BOUNCE' : 'SOFT_BOUNCE', addresses: to, occurredAt };
    case 'email.complained':
      return { type: 'COMPLAINT', addresses: to, occurredAt };
    case 'email.delivered':
      return { type: 'DELIVERED', addresses: to, occurredAt };
    default:
      return { ...other, occurredAt };
  }
}

export class ResendWebhookVerifier implements EmailWebhookVerifierPort {
  private readonly key: Buffer | null;

  /** `secret` es el `whsec_...` de Resend; ausente o ilegible = todo es 401 (falla cerrado). */
  constructor(secret: string | null) {
    const raw = secret === null ? '' : secret.startsWith('whsec_') ? secret.slice(6) : secret;
    const key = Buffer.from(raw, 'base64');
    this.key = raw.length > 0 && key.length > 0 ? key : null;
  }

  verify(provider: string, rawBody: Uint8Array, headers: Readonly<Record<string, string | string[] | undefined>>, nowMs: number): VerifiedEmailWebhook | null {
    if (provider !== 'resend' || this.key === null) return null;
    const id = single(headers['svix-id']);
    const timestamp = single(headers['svix-timestamp']);
    const signatures = single(headers['svix-signature']);
    if (id === null || timestamp === null || signatures === null || id.length > 128 || signatures.length > 1024 || !/^[0-9]{1,12}$/.test(timestamp)) return null;
    if (Math.abs(nowMs - Number(timestamp) * 1000) > RESEND_WEBHOOK_TOLERANCE_MS) return null;
    const expected = createHmac('sha256', this.key).update(`${id}.${timestamp}.`).update(rawBody).digest();
    let valid = false;
    for (const candidate of signatures.split(' ')) {
      const [version, value] = candidate.split(',');
      if (version !== 'v1' || value === undefined) continue;
      const received = Buffer.from(value, 'base64');
      if (received.length === expected.length && timingSafeEqual(received, expected)) valid = true; // sin salida anticipada: tiempo independiente de cual firma coincide
    }
    if (!valid) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(rawBody));
    } catch {
      return { id, event: { type: 'OTHER', addresses: [], occurredAt: null } };
    }
    return { id, event: normalize(parsed) };
  }
}
