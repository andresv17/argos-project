/**
 * Cliente de `GET /auth/registration-status` (024-02, D24-09 = B; contrato `auth-registration-status` 0.1.0, cliente tipado `v47`): estado de la PROPIA solicitud para el portador del ticket.
 * La cookie `HttpOnly` la envía el navegador sola; la SPA no la lee, no la guarda ni la copia a `localStorage`/`sessionStorage` (INV-024-009). Cualquier respuesta que no sea 200 válida
 * (404 indistinto, 429, fallo de red) degrada a `null`: la pantalla muestra «Iniciar sesión» (EDGE-024-010).
 *
 * @implements REQ-ACC24-001, REQ-ACC24-002, INV-024-004, INV-024-009
 */
import { createApiClient } from '../../generated/v47/api/client.ts';

export type RegistrationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type RegistrationStatusApi = Pick<ReturnType<typeof createApiClient>, 'GET'>;

export async function readRegistrationStatus(api: RegistrationStatusApi = createApiClient()): Promise<RegistrationStatus | null> {
  try {
    const { data, response } = await api.GET('/auth/registration-status', {});
    const status = response.ok && typeof data === 'object' && data !== null ? (data as { accountStatus?: unknown }).accountStatus : undefined;
    return status === 'PENDING' || status === 'APPROVED' || status === 'REJECTED' ? status : null;
  } catch {
    return null;
  }
}

/** Motivo de navegación (estado del router, en memoria) con el que la pantalla «en revisión» envía a `/login` a una cuenta ya aprobada. No contiene identidad. */
export const APPROVED_NOTICE_REASON = 'approved';
