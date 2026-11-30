/** @implements EDGE-015-009 */
/**
 * Adaptadores de búsqueda del combobox de invitados por alcance (feature 015, T2035, ADR-015-04): co-propiedad consulta `GET /pets/{petId}/co-owner-invitees` (hasta 8, solo titulares) y el Tipi conserva
 * `GET /households/{householdId}/invitees` (hasta 5). Ambos reciben el prefijo, recortan, pasan la señal de cancelación y devuelven solo los `username`; el combobox no sabe de qué alcance viene.
 * El cliente de la sesión se genera del OpenAPI 002/004, que no declara la ruta de co-propiedad (015 `invitations.openapi.yaml`): se usa una vista estrecha del mismo cliente.
 *
 * @implements REQ-INV15-003, REQ-INV15-004, ADR-015-04
 */
import { unwrap, type ApiClient } from './api.ts';
import type { InviteeSearchFn } from './invitee-search.ts';

/** Vista del cliente de la sesión para la ruta de co-propiedad (la ruta es de 015; el cliente generado no la tipa). */
export interface PetInviteeClient {
  GET(
    path: '/pets/{petId}/co-owner-invitees',
    init: { readonly params: { readonly path: { readonly petId: string }; readonly query: { readonly q: string } }; readonly signal?: AbortSignal },
  ): Promise<{ readonly data?: ReadonlyArray<{ readonly username: string }>; readonly error?: unknown; readonly response: Response }>;
}
export const petInviteeClientOf = (api: ApiClient): PetInviteeClient => api as unknown as PetInviteeClient;

export function searchPetCoOwnerInvitees(api: PetInviteeClient, petId: string): InviteeSearchFn {
  return async (query, signal) => {
    const items = await unwrap(api.GET('/pets/{petId}/co-owner-invitees', { params: { path: { petId }, query: { q: query.trim() } }, signal }));
    return items.map((item) => item.username);
  };
}

export function searchHouseholdInvitees(api: ApiClient, householdId: string): InviteeSearchFn {
  return async (query, signal) => {
    const result = await unwrap(api.GET('/households/{householdId}/invitees', { params: { path: { householdId }, query: { q: query.trim() } }, signal }));
    return result.items.map((item) => item.username);
  };
}
