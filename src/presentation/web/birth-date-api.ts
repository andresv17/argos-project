/**
 * Cliente de `PUT /account/birth-date` (Feature 023, Bloque A, E2, T3815; contrato `auth-registration` 0.3.0, `setBirthDate`; REQ-AUT23-014, INV-023-001).
 * - Ingresa, cambia o borra (`null`) la fecha de nacimiento OPCIONAL del titular; la respuesta solo dice si queda registrada (`birthDateSet`), nunca devuelve la fecha.
 * - La ruta aun no esta en los tipos generados (`src/generated` se compila aparte): se llama por el cliente tipado de la SPA, como `self-emails.ts`. Sin almacenamiento del navegador ni registro del valor.
 *
 * @implements REQ-AUT23-014, INV-023-001
 */
import { CSRF_PARAMS, unwrap, type ApiClient } from './api.ts';

/** E3 (D23-24, contrato 0.4.0): `emails.birthDateSet` del perfil propio. Solo el booleano; la fecha nunca llega al navegador (INV-023-001). Sin perfil o sin el campo: false. */
export function readBirthDateSet(user: unknown): boolean {
  const emails = typeof user === 'object' && user !== null ? (user as { emails?: unknown }).emails : undefined;
  return typeof emails === 'object' && emails !== null && (emails as { birthDateSet?: unknown }).birthDateSet === true;
}

/** `PUT /account/birth-date`: `birthDate` `YYYY-MM-DD` o `null` para borrarla; devuelve si la cuenta queda con fecha registrada. */
export async function setBirthDate(api: ApiClient, birthDate: string | null): Promise<boolean> {
  const put = (api as unknown as { PUT(path: string, options: object): Promise<{ data?: unknown; error?: unknown; response: Response }> }).PUT;
  const data = await unwrap(put.call(api, '/account/birth-date', { params: CSRF_PARAMS, body: { birthDate } }));
  if (typeof data !== 'object' || data === null || typeof (data as { birthDateSet?: unknown }).birthDateSet !== 'boolean') throw new Error('respuesta de fecha de nacimiento inválida');
  return (data as { birthDateSet: boolean }).birthDateSet;
}
