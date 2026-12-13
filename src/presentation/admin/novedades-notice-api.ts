/**
 * Cliente del aviso de Novedades por correo (023, Bloque J, B-3; contrato `admin-novedades-notice` 0.1.0 APPROVED, sin cambios): `POST /api/admin/email/novedades-notice` con `{ version, headline, confirm: true }` y `X-Argos-Request`.
 * Solo `SUPER_ADMIN`; sin step-up. La respuesta solo trae conteos (nunca correos). El resultado se reduce a casos que la interfaz sabe explicar.
 *
 * @implements REQ-INV23-028
 */
import type { components } from '../../generated/v46/api/openapi-types.ts';

export type NoticeResult = components['schemas']['NovedadesNoticeResult'];
export type NoticeOutcome =
  | { readonly kind: 'OK'; readonly value: NoticeResult }
  | { readonly kind: 'SESSION_LOST' }
  | { readonly kind: 'FORBIDDEN' }
  | { readonly kind: 'NOT_PUBLISHED' }
  | { readonly kind: 'PAUSED' }
  | { readonly kind: 'FAILED' };

const PATH = '/api/admin/email/novedades-notice';

export function parseNoticeResult(raw: unknown): NoticeResult | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { sent, cap, capReached, failed } = raw as Record<string, unknown>;
  if (!Number.isInteger(sent) || !Number.isInteger(cap) || !Number.isInteger(failed) || typeof capReached !== 'boolean') return null;
  return { sent: sent as number, cap: cap as number, capReached, failed: failed as number };
}

export async function sendNovedadesNotice(input: { readonly version: string; readonly headline: string }): Promise<NoticeOutcome> {
  try {
    const response = await fetch(PATH, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Argos-Request': '1' },
      body: JSON.stringify({ version: input.version, headline: input.headline, confirm: true }),
    });
    if (response.status === 200) {
      const value = parseNoticeResult(await response.json());
      return value === null ? { kind: 'FAILED' } : { kind: 'OK', value };
    }
    if (response.status === 404) return { kind: 'SESSION_LOST' };
    if (response.status === 403) return { kind: 'FORBIDDEN' };
    if (response.status === 422) return { kind: 'NOT_PUBLISHED' };
    if (response.status === 503) return { kind: 'PAUSED' };
    return { kind: 'FAILED' };
  } catch {
    return { kind: 'FAILED' };
  }
}
