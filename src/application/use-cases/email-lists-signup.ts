/**
 * Casilla de Novedades del registro (feature 023, Bloque F, R4, T3764; contrato `auth-registration` 0.6.0 APPROVED; REQ-INV23-021). `newsletterOptIn` es opcional, defecto false y NUNCA premarcado; solo `true` crea la suscripcion.
 * Un valor que no es booleano es 422 uniforme (valor ilegible), distinto de un fallo al guardar la suscripcion (error interno dentro de la transaccion del alta).
 *
 * @implements REQ-INV23-021
 */
import { DomainError } from '../../generated/v40/index.ts';

export function splitNewsletterOptIn(input: unknown): { readonly rest: unknown; readonly optIn: boolean } {
  if (typeof input !== 'object' || input === null || Array.isArray(input) || !Object.hasOwn(input, 'newsletterOptIn')) return { rest: input, optIn: false };
  const { newsletterOptIn, ...rest } = input as Record<string, unknown>;
  if (typeof newsletterOptIn !== 'boolean') throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'newsletterOptIn debe ser verdadero o falso.', 'newsletterOptIn');
  return { rest, optIn: newsletterOptIn };
}
