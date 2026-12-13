/**
 * Puerto del webhook de eventos del proveedor de correo (feature 023, Bloque F, R4, T3763; contrato `email-provider-webhooks` 0.1.0; REQ-INV23-024, EDGE-023-028). El verificador comprueba la firma sobre el cuerpo CRUDO y
 * normaliza los eventos; `null` = firma ausente, invalida, vencida o proveedor desconocido (401 uniforme, sin distinguir la causa).
 *
 * @implements REQ-INV23-024, EDGE-023-028
 */
import type { components } from '../../generated/v46/index.ts';

export type NormalizedEmailEventType = components['schemas']['ProviderEvent']['type'];

export interface NormalizedEmailEvent {
  readonly type: NormalizedEmailEventType;
  /** Direcciones afectadas (un evento puede traer varias). Nunca se registran. */
  readonly addresses: readonly string[];
  readonly occurredAt: string | null;
}

export interface VerifiedEmailWebhook {
  /** `svix-id`: estable entre reintentos del proveedor; base de la idempotencia. */
  readonly id: string;
  readonly event: NormalizedEmailEvent;
}

export interface EmailWebhookVerifierPort {
  verify(provider: string, rawBody: Uint8Array, headers: Readonly<Record<string, string | string[] | undefined>>, nowMs: number): VerifiedEmailWebhook | null;
}
