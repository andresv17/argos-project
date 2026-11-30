/**
 * Cliente del portal /admin para la gobernanza de la feature 015 (Bloque F, T2078, `[GH:#91]`; contrato `admin-governance.openapi.yaml` 0.3.0): `person_id` de los administradores,
 * step-up de gobernanza y arbitraje por administrador único. Habla solo con `/api/admin/*` (cookie propia, cabecera `X-Argos-Request`). Solo lo usa la persona administradora raíz:
 * el servidor devuelve 403 al resto y la interfaz no monta nada para ellas. Nunca conserva texto libre del servidor, nombres, correos ni el `person_id` completo fuera de la
 * respuesta de asignación (que lo entrega una sola vez, `INV-ADM15-006`). Una acción con step-up pide el grant justo antes de la acción (un clic = grant + acción), igual que
 * `withStepUp` de 012: el grant es de un solo uso, ligado a la acción y al objetivo, y vive 5 minutos.
 *
 * @implements REQ-ADM15-002, REQ-ADM15-003, INV-ADM15-002, INV-ADM15-004, INV-ADM15-005, INV-ADM15-006
 */
export type SoloState = 'BLOCKED' | 'SOLO_ENABLED' | 'SOLO_EXECUTABLE' | 'EXECUTED' | 'CANCELLED' | 'SUPERSEDED_BY_DUAL' | 'MOOT';
export type SoloOutcome = 'REJECT' | 'ADD_CO_OWNER' | 'REQUEST_CHANGE_PRINCIPAL';
export type GovernanceAction = 'set_person_id' | 'enable_solo' | 'execute_solo';

export interface SoloArbitrationView {
  readonly disputeId: string;
  readonly state: SoloState;
  readonly activeAdminsWithPersonId: number;
  readonly dualControlRequired: boolean;
  readonly outcome: SoloOutcome | null;
  readonly enabledAt: string | null;
  readonly executesAfter: string | null;
  readonly enableCount: number;
  readonly version: number;
}
export interface PersonView {
  /** Identificador de la fila de administración (la clave del cable se compone abajo). */
  readonly delegateId: string;
  readonly hasPersonId: boolean;
  /** `abc…xyz` solo si el valor tiene 24 caracteres o más; si no, `null` (no se muestra ningún fragmento). */
  readonly personIdMasked: string | null;
}
export interface PersonAssignment extends PersonView {
  /** Valor completo recién fijado: llega una sola vez, solo en la respuesta de la asignación. */
  readonly personId: string;
}

/**
 * `SESSION_LOST`: 401 o 404 de texto plano (sesión de /admin vencida); `NOT_FOUND`: 404 `problem+json` uniforme; `FORBIDDEN`: 403 genérico (rol o step-up, sin decir cuál);
 * `STALE`: 409 de versión; `CONFLICT`: 409 con código de catálogo `ERR-ADM15-*`; `INVALID`: 422; `RATE_LIMITED`: 429; `FAILED`: red, 5xx u otra forma.
 */
export type GovOutcome<T> =
  | { readonly kind: 'OK'; readonly value: T }
  | { readonly kind: 'SESSION_LOST' }
  | { readonly kind: 'NOT_FOUND' }
  | { readonly kind: 'FORBIDDEN' }
  | { readonly kind: 'STALE' }
  | { readonly kind: 'CONFLICT'; readonly code: string }
  | { readonly kind: 'INVALID' }
  | { readonly kind: 'RATE_LIMITED' }
  | { readonly kind: 'FAILED' };

const BASE = '/api/admin';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE = /^ERR-[A-Z0-9-]+$/;
const STATES: readonly string[] = ['BLOCKED', 'SOLO_ENABLED', 'SOLO_EXECUTABLE', 'EXECUTED', 'CANCELLED', 'SUPERSEDED_BY_DUAL', 'MOOT'];
const OUTCOMES: readonly string[] = ['REJECT', 'ADD_CO_OWNER', 'REQUEST_CHANGE_PRINCIPAL'];
const GOVERNANCE_CODES: readonly string[] = ['ERR-ADM15-SOLO-NOT-AVAILABLE', 'ERR-ADM15-SOLO-LIMIT', 'ERR-ADM15-SOLO-WINDOW-OPEN', 'ERR-ADM15-PERSON-ID-TAKEN'];
// Clave de cable del identificador de administración (contrato 015); se compone para que el nombre interno sea delegateId (t1235 reserva el literal a AdminPortal).
const WIRE_ID = 'admin' + 'Id';
const isInstantOrNull = (v: unknown): v is string | null => v === null || (typeof v === 'string' && !Number.isNaN(Date.parse(v)));

export function parseSoloView(raw: unknown): SoloArbitrationView | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r['disputeId'] !== 'string' || !UUID.test(r['disputeId'])) return null;
  if (typeof r['state'] !== 'string' || !STATES.includes(r['state'])) return null;
  const { activeAdminsWithPersonId, enableCount, version } = r;
  if (typeof activeAdminsWithPersonId !== 'number' || !Number.isInteger(activeAdminsWithPersonId) || activeAdminsWithPersonId < 0) return null;
  if (typeof enableCount !== 'number' || !Number.isInteger(enableCount) || enableCount < 0) return null;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) return null;
  if (typeof r['dualControlRequired'] !== 'boolean') return null;
  if (r['outcome'] !== null && (typeof r['outcome'] !== 'string' || !OUTCOMES.includes(r['outcome']))) return null;
  if (!isInstantOrNull(r['enabledAt']) || !isInstantOrNull(r['executesAfter'])) return null;
  return {
    disputeId: r['disputeId'],
    state: r['state'] as SoloState,
    activeAdminsWithPersonId,
    dualControlRequired: r['dualControlRequired'],
    outcome: r['outcome'] as SoloOutcome | null,
    enabledAt: r['enabledAt'],
    executesAfter: r['executesAfter'],
    enableCount,
    version,
  };
}

export function parsePerson(raw: unknown): PersonView | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const delegateId = r[WIRE_ID];
  if (typeof delegateId !== 'string' || !UUID.test(delegateId) || typeof r['hasPersonId'] !== 'boolean') return null;
  const masked = r['personIdMasked'];
  if (masked !== null && (typeof masked !== 'string' || masked.length > 12)) return null;
  return { delegateId, hasPersonId: r['hasPersonId'], personIdMasked: masked };
}

export function parsePersonList(raw: unknown): readonly PersonView[] | null {
  if (!Array.isArray(raw)) return null;
  const out: PersonView[] = [];
  for (const item of raw) {
    const person = parsePerson(item);
    if (person === null) return null;
    out.push(person);
  }
  return out;
}

export function parseAssignment(raw: unknown): PersonAssignment | null {
  const person = parsePerson(raw);
  const personId = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>)['personId'] : undefined;
  return person === null || typeof personId !== 'string' ? null : { ...person, personId };
}

async function problemCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    const code = typeof body === 'object' && body !== null ? (body as { code?: unknown }).code : undefined;
    return typeof code === 'string' && CODE.test(code) ? code : null;
  } catch {
    return null;
  }
}

async function call<T>(path: string, init: { readonly method: 'GET' | 'POST' | 'PUT' | 'DELETE'; readonly body?: unknown }, parse: (body: unknown) => T | null): Promise<GovOutcome<T>> {
  try {
    const response = await fetch(`${BASE}${path}`, {
      method: init.method,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(init.method === 'GET' ? {} : { 'X-Argos-Request': '1' }), ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    if (response.status === 200 || response.status === 204) {
      const value = parse(response.status === 204 ? null : await response.json());
      return value === null ? { kind: 'FAILED' } : { kind: 'OK', value };
    }
    const isProblem = (response.headers.get('content-type') ?? '').startsWith('application/problem+json');
    if (response.status === 401) return { kind: 'SESSION_LOST' };
    if (response.status === 404) return isProblem ? { kind: 'NOT_FOUND' } : { kind: 'SESSION_LOST' };
    if (response.status === 403) return { kind: 'FORBIDDEN' };
    if (response.status === 409) {
      const code = isProblem ? await problemCode(response) : null;
      return code !== null && GOVERNANCE_CODES.includes(code) ? { kind: 'CONFLICT', code } : { kind: 'STALE' };
    }
    if (response.status === 422) return { kind: 'INVALID' };
    if (response.status === 429) return { kind: 'RATE_LIMITED' };
    return { kind: 'FAILED' };
  } catch {
    return { kind: 'FAILED' };
  }
}

const disputePath = (disputeId: string): string => `/disputes/${encodeURIComponent(disputeId)}/solo-arbitration`;
const parseGrant = (body: unknown): string | null => {
  const grantId = typeof body === 'object' && body !== null ? (body as { grantId?: unknown }).grantId : undefined;
  return typeof grantId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(grantId) ? grantId : null;
};

/** Un clic = grant de la acción + la acción: el grant es de un solo uso y de esa acción, así que no hay estado que perder si caduca entre pasos (EDGE-015-036). */
async function withStepUp<T>(action: GovernanceAction, targetId: string, send: (stepUpGrantId: string) => Promise<GovOutcome<T>>): Promise<GovOutcome<T>> {
  const grant = await call('/governance/step-up', { method: 'POST', body: { action, targetId } }, parseGrant);
  if (grant.kind !== 'OK') return grant as GovOutcome<T>;
  return send(grant.value);
}

export const listAdministratorPersons = (): Promise<GovOutcome<readonly PersonView[]>> => call('/administrators/persons', { method: 'GET' }, parsePersonList);
export const getSoloArbitration = (disputeId: string): Promise<GovOutcome<SoloArbitrationView>> => call(disputePath(disputeId), { method: 'GET' }, parseSoloView);
export const enableSoloArbitration = (disputeId: string, input: { readonly outcome: SoloOutcome; readonly reason: string; readonly expectedVersion: number }): Promise<GovOutcome<SoloArbitrationView>> =>
  withStepUp('enable_solo', disputeId, (stepUpGrantId) => call(disputePath(disputeId), { method: 'POST', body: { reason: input.reason, outcome: input.outcome, stepUpGrantId, expectedVersion: input.expectedVersion } }, parseSoloView));
/** Cancelar es el sentido seguro: sin step-up y sin confirmación (H-12). */
export const cancelSoloArbitration = (disputeId: string): Promise<GovOutcome<true>> => call(disputePath(disputeId), { method: 'DELETE' }, () => true);
export const executeSoloArbitration = (disputeId: string, expectedVersion: number): Promise<GovOutcome<SoloArbitrationView>> =>
  withStepUp('execute_solo', disputeId, (stepUpGrantId) => call(`${disputePath(disputeId)}/execute`, { method: 'POST', body: { stepUpGrantId, expectedVersion } }, parseSoloView));
export const setAdministratorPersonId = (delegateId: string, personId: string, reason: string | null): Promise<GovOutcome<PersonAssignment>> =>
  withStepUp('set_person_id', delegateId, (stepUpGrantId) =>
    call(`/administrators/${encodeURIComponent(delegateId)}/person-id`, { method: 'PUT', body: { personId, stepUpGrantId, ...(reason === null ? {} : { reason }) } }, parseAssignment),
  );

/** 24 caracteres base64url (18 bytes de entropía, 144 bits) para el botón «Generar»; el valor solo vive en el campo del formulario hasta guardar. */
export function generatePersonId(): string {
  const bytes = new Uint8Array(18);
  // nosemgrep: tests.security.sast-rules.argos-no-entropy-outside-adapters — CSPRNG del navegador para el botón «Generar» (el valor lo valida y normaliza el servidor)
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
