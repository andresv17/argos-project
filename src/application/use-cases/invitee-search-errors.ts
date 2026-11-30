/**
 * 429 `ERR-RATE-LIMITED` del autocompletado de invitados con `Retry-After` en segundos (feature 015, EDGE-015-055; también el límite por minuto de 008): MISMO cuerpo para el tope por minuto, por
 * usuario y por IP (no revela cuál contador se agotó); solo cambia el valor de `Retry-After`, que la capa HTTP traduce a cabecera (`problem-details.ts`).
 *
 * @implements EDGE-015-055, REQ-INV15-004, REQ-INV8-003, ERR-RATE-LIMITED
 */

import { DomainError } from '../../generated/index.ts';

export class InviteeSearchRateLimitedError extends DomainError {
  constructor(readonly retryAfterSeconds: number) {
    super('ERR-RATE-LIMITED');
    this.name = 'InviteeSearchRateLimitedError';
  }
}
