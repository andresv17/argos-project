/**
 * Cliente HTTP del panel «Enlaces temporales» del titular (Feature 015, Bloque E, GH #90, T2057; `care-links.openapi.yaml` 0.4.0): crear, listar, revocar y opt-in por rutina de medicación.
 * Reutiliza el transporte del Modo Cuidador (`createCareSend`: CSRF, actividad, problem+json). Las formas se declaran aquí (la presentación solo admite módulos concretos de `generated/`).
 * El token viene SOLO en la respuesta de crear (INV-ENL15-010): este módulo no lo guarda en ningún almacén; quien llama lo conserva en estado de componente y lo descarta al cerrar.
 *
 * @implements REQ-ENL15-001, REQ-ENL15-005, REQ-ENL15-008, INV-ENL15-010, MAG-E-01
 */
import { CareApiError, createCareSend } from './care-api.ts';

export type CareLinkState = 'ACTIVE' | 'EXPIRED' | 'REVOKED';
export type CareLinkTtlHours = 24 | 48 | 72 | 168;
export type OptInIneligibleReason = 'NOT_OPTED_IN' | 'RECENT_VERSION' | 'FUTURE_EFFECTIVE' | 'DOSE_ABOVE_THRESHOLD' | 'EXPIRED';

export interface CareLinkView {
  readonly id: string;
  readonly petId: string;
  readonly label: string;
  readonly state: CareLinkState;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly revokedAt: string | null;
}
export interface CareLinkCreatedView {
  readonly link: CareLinkView;
  /** Solo en esta respuesta; nunca se persiste. */
  readonly token: string;
  /** `/c/#<token>`: el cliente compone la URL absoluta con su origen. */
  readonly path: string;
}
export interface CareLinkOptInView {
  readonly routineId: string;
  readonly enabled: boolean;
  readonly enabledAt: string | null;
  readonly eligible: boolean;
  readonly ineligibleReason: OptInIneligibleReason | null;
}

export interface CareLinkApi {
  list(petId: string): Promise<CareLinkView[]>;
  create(petId: string, body: { label: string; ttlHours: CareLinkTtlHours }): Promise<CareLinkCreatedView>;
  revoke(petId: string, linkId: string): Promise<void>;
  listOptIns(petId: string): Promise<CareLinkOptInView[]>;
  setOptIn(petId: string, routineId: string, enabled: boolean): Promise<CareLinkOptInView>;
}

export type CareLinkContext = 'create' | 'list' | 'revoke' | 'optin';
/** Texto de la interfaz por código y operación (acta /sati del Bloque E, §2.2, §2.4, §3.2); sin datos del servidor. */
export function careLinkProblemMessage(error: unknown, context: CareLinkContext): string {
  const code = error instanceof CareApiError ? error.code : 'ERR-INTERNAL-UNEXPECTED';
  if (code === 'ERR-ENL15-LINK-LIMIT') return 'Esta mascota ya tiene el máximo de enlaces temporales activos. Revoca alguno antes de crear otro.';
  if (code === 'ERR-RATE-LIMITED') return context === 'create' ? 'Creaste muchos enlaces seguidos. Espera un momento y vuelve a intentarlo.' : 'Hiciste muchos cambios seguidos. Espera un momento y vuelve a intentarlo.';
  if (context === 'create') {
    if (code === 'ERR-ACC-FORBIDDEN' || code === 'ERR-PET-NOT-FOUND') return 'No tienes permiso para crear enlaces de esta mascota.';
    if (code === 'ERR-SCHEMA-VALIDATION-FAILED') return 'Escribe un nombre de 1 a 60 caracteres.';
    return 'No pudimos crear el enlace. Vuelve a intentarlo.';
  }
  if (context === 'list') return 'No pudimos cargar los enlaces.';
  if (context === 'optin') return 'No pudimos cambiar esta rutina. Actualizamos la lista.';
  return 'No pudimos revocar el enlace. Vuelve a intentarlo.';
}

export function createCareLinkApi(fetchImpl: typeof fetch = (...args) => fetch(...args), baseUrl = '/api'): CareLinkApi {
  const send = createCareSend(fetchImpl, baseUrl);
  const json = async <T>(response: Response): Promise<T> => (await response.json()) as T;
  const enc = encodeURIComponent;
  const links = (petId: string): string => `/pets/${enc(petId)}/care-links`;
  return {
    async list(petId) {
      return json<CareLinkView[]>(await send(links(petId), 'GET'));
    },
    async create(petId, body) {
      return json<CareLinkCreatedView>(await send(links(petId), 'POST', body));
    },
    async revoke(petId, linkId) {
      await send(`${links(petId)}/${enc(linkId)}`, 'DELETE');
    },
    async listOptIns(petId) {
      return json<CareLinkOptInView[]>(await send(`${links(petId)}/routine-optins`, 'GET'));
    },
    async setOptIn(petId, routineId, enabled) {
      return json<CareLinkOptInView>(await send(`${links(petId)}/routine-optins/${enc(routineId)}`, 'PUT', { enabled }));
    },
  };
}
