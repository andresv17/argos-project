/**
 * Cliente de `PUT /account/birth-date` (Feature 023, Bloque A, E2, T3815; contrato `auth-registration` 0.3.0, `setBirthDate`; REQ-AUT23-014, INV-023-001).
 * - Ingresa, cambia o borra (`null`) la fecha de nacimiento OPCIONAL del titular; la respuesta solo dice si queda registrada (`birthDateSet`), nunca devuelve la fecha.
 * - Cliente tipado `v45` (`AccountApi`, T3820), sin casts. Sin almacenamiento del navegador ni registro del valor.
 *
 * @implements REQ-AUT23-014, INV-023-001
 */
import type { components } from '../../generated/v45/api/openapi-types.ts';
import { unwrap, type AccountApi } from './api.ts';

type SelfEmailsDelta = components['schemas']['SelfEmailsDelta'];

/** E3 (D23-24, contrato 0.4.0): `emails.birthDateSet` del perfil propio. Solo el booleano; la fecha nunca llega al navegador (INV-023-001). Sin perfil o sin el campo (cliente defensivo): false. */
export function readBirthDateSet(user: unknown): boolean {
  const emails = typeof user === 'object' && user !== null ? (user as { emails?: Partial<SelfEmailsDelta> }).emails : undefined;
  return emails?.birthDateSet === true;
}

/** `PUT /account/birth-date`: `birthDate` `YYYY-MM-DD` o `null` para borrarla; devuelve si la cuenta queda con fecha registrada. */
export async function setBirthDate(api: AccountApi, birthDate: string | null): Promise<boolean> {
  const data = await unwrap(api.PUT('/account/birth-date', { body: { birthDate } }));
  if (typeof data !== 'object' || data === null || typeof data.birthDateSet !== 'boolean') throw new Error('respuesta de fecha de nacimiento inválida');
  return data.birthDateSet;
}
