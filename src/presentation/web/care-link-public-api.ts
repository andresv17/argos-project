/**
 * Cliente HTTP PÚBLICO del enlace temporal de cuidador (Feature 015, Bloque E, GH #90, T2058; `care-links.openapi.yaml` 0.4.0: `openCareLink`, `logCareLinkDone`, `revertCareLinkEntry`).
 * Sin sesión y sin credenciales de navegador (no envía ni recibe cookies), sin referente y sin caché; la única cabecera propia es `X-Argos-Request` (CSRF del contrato) y `Content-Type`. El token
 * viaja SOLO en el cuerpo (D5), nunca en ruta ni consulta, y este módulo no lo guarda en ningún almacén. No notifica la actividad de sesión (no hay sesión).
 *
 * @implements REQ-ENL15-002, REQ-ENL15-003, REQ-ENL15-007, INV-ENL15-001, INV-ENL15-005, INV-ENL15-010
 */
export type CareLinkKind = 'MEDICATION' | 'MEAL' | 'WALK' | 'OTHER';
export type CareLinkUnit = 'MG' | 'MCG' | 'ML' | 'TABLET' | 'DROP';
export type CareLinkOccurrenceStatus = 'PENDING' | 'DONE' | 'OVERDUE';

export interface CareLinkPublicRoutine {
  readonly routineId: string;
  readonly seriesId: string;
  readonly title: string;
  readonly kind: CareLinkKind;
  readonly dose: number | null;
  readonly unit: CareLinkUnit | null;
  readonly times: readonly string[];
  readonly instructions: string | null;
}
export interface CareLinkPublicOccurrence {
  readonly routineId: string;
  readonly seriesId: string;
  readonly date: string;
  readonly time: string;
  readonly status: CareLinkOccurrenceStatus;
  readonly loggedBy: string | null;
  readonly loggedAt: string | null;
  readonly entryId: string | null;
  readonly canRevert: boolean;
}
export interface CareLinkPublicNext {
  readonly routineId: string;
  readonly title: string;
  readonly date: string;
  readonly time: string;
}
export interface CareLinkPublicView {
  readonly petName: string;
  readonly label: string;
  readonly expiresAt: string;
  readonly routines: readonly CareLinkPublicRoutine[];
  readonly today: readonly CareLinkPublicOccurrence[];
  readonly next: CareLinkPublicNext | null;
}
export interface CareLinkPublicLogEntry {
  readonly entryId: string;
  readonly loggedBy: string;
  readonly loggedAt: string;
  readonly canRevertUntil: string;
}

export const PUBLIC_UNEXPECTED_CODE = 'ERR-INTERNAL-UNEXPECTED';
export class CareLinkPublicError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    /** Hora del registro ajeno en un `409 ERR-CAR12-ALREADY-LOGGED` (la autoría llega genérica: INV-ENL15-009). */
    public readonly existingAt: string | null = null,
    public readonly retryAfterSeconds: number | null = null,
  ) {
    super(code);
    this.name = 'CareLinkPublicError';
  }
}

export interface CareLinkPublicApi {
  open(token: string): Promise<CareLinkPublicView>;
  log(token: string, body: { readonly routineId: string; readonly date: string; readonly time: string }): Promise<CareLinkPublicLogEntry>;
  revert(token: string, entryId: string, confirmNotGiven: boolean): Promise<void>;
  /**
   * 023 Bloque I (T3696, [GH:#112]; `care-action-photo` 0.1.0): adjunta la foto de una accion propia con `POST /care-links/photo` (multipart: `token`, `actionId`, `photo`; el token viaja en el cuerpo, nunca en la ruta).
   * Opcional: ausente = el enlace no ofrece foto. `prepare` reduce la foto a 2 MiB en el cliente (el servidor no recomprime).
   */
  attachPhoto?: (token: string, actionId: string, photo: Blob) => Promise<{ readonly purgeAfter: string }>;
  prepare?: (file: File) => Promise<Blob>;
}

export function createCareLinkPublicApi(fetchImpl: typeof fetch = (...args) => fetch(...args), baseUrl = '/api', prepare?: (file: File) => Promise<Blob>): CareLinkPublicApi {
  async function post(path: string, body: unknown): Promise<Response> {
    let response: Response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method: 'POST',
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        // `FormData` (foto del cuidador): el navegador fija el `Content-Type` multipart con su boundary; no se declara aqui.
        headers: body instanceof FormData ? { 'X-Argos-Request': '1' } : { 'X-Argos-Request': '1', 'Content-Type': 'application/json' },
        body: body instanceof FormData ? body : JSON.stringify(body),
      });
    } catch {
      throw new CareLinkPublicError(PUBLIC_UNEXPECTED_CODE, 0);
    }
    if (response.ok) return response;
    let code = PUBLIC_UNEXPECTED_CODE;
    let existingAt: string | null = null;
    try {
      const problem = (await response.json()) as { code?: unknown; existing?: { performedAt?: unknown } | null };
      if (typeof problem.code === 'string') code = problem.code;
      if (typeof problem.existing?.performedAt === 'string') existingAt = problem.existing.performedAt;
    } catch {
      // cuerpo no JSON: error del transporte
    }
    const retry = Number(response.headers.get('retry-after'));
    throw new CareLinkPublicError(code, response.status, existingAt, Number.isFinite(retry) && retry > 0 ? retry : null);
  }
  return {
    async open(token) {
      return (await (await post('/care-links/open', { token })).json()) as CareLinkPublicView;
    },
    async log(token, body) {
      return (await (await post('/care-links/log', { token, ...body })).json()) as CareLinkPublicLogEntry;
    },
    async revert(token, entryId, confirmNotGiven) {
      await post('/care-links/log/revert', { token, entryId, ...(confirmNotGiven ? { confirmNotGiven: true } : {}) });
    },
    async attachPhoto(token, actionId, photo) {
      const form = new FormData();
      form.append('token', token);
      form.append('actionId', actionId);
      form.append('photo', photo, 'foto');
      return (await (await post('/care-links/photo', form)).json()) as { purgeAfter: string };
    },
    ...(prepare === undefined ? {} : { prepare }),
  };
}
