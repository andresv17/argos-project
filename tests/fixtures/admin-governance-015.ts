/**
 * Arnés de las pruebas ROJAS de T2073 (Feature 015, Bloque F, GH #91; `/keymaker`): gobernanza de `/admin` (parámetro `care.absence_min_inactive_days`, `person_id` canónico, arbitraje por administrador único).
 * Rojas por MÓDULO o RUTA ausente, no por aserción trivial: los módulos de T2075/T2077 se cargan por import dinámico (`loadGovernanceModule`), de modo que `tsc --noEmit` sigue verde (los tipos son LOCALES,
 * la API SUPUESTA de abajo se deriva de `plan.md` «Estructura de módulos», de `admin-governance.openapi.yaml` 0.3.0 y de `STATE-ADMSOLO15-001` 0.3.0). Las rutas HTTP ausentes responden el 404 uniforme: por eso cada prueba
 * NEGATIVA (403/404/409/422/429) abre con un CONTROL POSITIVO (la operación válida hace 200) y no puede pasar en vacío.
 *
 * Desviaciones de nombres: si `/keymaker` (T2075/T2077) debe elegir otro nombre, se ajusta aquí y en los tipos locales, no en las aserciones.
 *
 * @implements REQ-ADM15-001, REQ-ADM15-002, REQ-ADM15-003, REQ-ADM15-004, INV-ADM15-001, INV-ADM15-002, INV-ADM15-003, INV-ADM15-004, INV-ADM15-005, INV-ADM15-006
 */
import { deflateSync } from 'node:zlib';
import { expect } from 'vitest';
import { DeterministicMalwareScannerAdapter } from '../../src/infrastructure/adapters/deterministic-malware-scanner.adapter.ts';
import { createApi, type Api, type ApiResponse } from '../integration/api/api-harness.ts';
import { NEW_PET } from '../integration/api/api-fixtures.ts';
import { ADMIN_EMAIL, ADMIN_SUB, adminKit, adminLogin, type AdminKit } from './admin-fixtures.ts';
import { canonicalState } from './application-harness.ts';
import { ControlledStorage, DEFAULT_LIMITS } from './media-harness.ts';
import { parameterKit } from './parameters-fixtures.ts';

export const GOV_NOW = '2026-11-05T12:00:00.000Z';
export const CHIP_A = '985112345678901';
export const CHIP_B = '985112345678902';
export const MIN = 60_000;
export const HOUR = 3_600_000;
export const NC = { contract: false } as const;

/** Valores de `person_id` de prueba: 24 y 8 caracteres (máscara solo desde 24), distintos incluso por mayúsculas. */
export const PID_24 = 'Qw3rTy7UiOp9AsDf2GhJk5Lz'; // 24 = longitud mínima de la máscara
export const PID_24_B = 'Mn8bVcX1zLkJh4GfDs6AqWe0'; // 24
export const PID_8 = 'Zq7Xw9Kp'; // 8
export const PID_8_B = 'Bh2Nm4Lc'; // 8
export const PID_23 = 'Qw3rTy7UiOp9AsDf2GhJk5L'; // 23

export const PATHS = {
  persons: '/api/admin/administrators/persons',
  stepUp: '/api/admin/governance/step-up',
  personId: (adminId: string): string => `/api/admin/administrators/${adminId}/person-id`,
  solo: (disputeId: string): string => `/api/admin/disputes/${disputeId}/solo-arbitration`,
  execute: (disputeId: string): string => `/api/admin/disputes/${disputeId}/solo-arbitration/execute`,
  parameter: (key: string): string => `/api/admin/parameters/${encodeURIComponent(key)}`,
  parameters: '/api/admin/parameters',
} as const;
export const ABSENCE_KEY = 'care.absence_min_inactive_days';

export type GovModule = 'person-id' | 'solo-arbitration';
/** Importa `src/domain/admin/<nombre>.ts`; si no existe lanza el error de «módulo ausente» que hace ROJA la prueba. */
export async function loadGovernanceModule<T>(name: GovModule): Promise<T> {
  return (await import(/* @vite-ignore */ `../../src/domain/admin/${name}.ts`)) as T;
}
/** Constantes de `feature-015-limits.ts` leídas por nombre (las del Bloque F aún no existen). */
export async function limit015(name: string): Promise<unknown> {
  const mod = (await import('../../src/domain/platform/feature-015-limits.ts')) as unknown as Record<string, unknown>;
  return mod[name];
}

export const codeOf = (r: ApiResponse): string | undefined => (r.json as { code?: string } | undefined)?.code;
export const problem = (r: ApiResponse): { status: number; code: string | undefined } => ({ status: r.status, code: codeOf(r) });
export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------- PNG y multipart mínimos
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff;
  for (const x of bytes) crc = crcTable[(crc ^ x) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Uint8Array): Uint8Array => {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), Buffer.from(data)]);
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), 8 + data.length);
  return out;
};
function png(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(8, 0);
  ihdr.writeUInt32BE(8, 4);
  ihdr[8] = 8;
  const rows = Buffer.concat(Array.from({ length: 8 }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(8)])));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
const BOUNDARY = 'argosboundary7MA4YWxk';
const MULTIPART = { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` };
function disputeForm(chip: string): Buffer {
  return Buffer.concat([
    Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="microchipId"\r\n\r\n${chip}\r\n`),
    Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="evidence"; filename="x"\r\nContent-Type: image/png\r\n\r\n`),
    png(),
    Buffer.from(`\r\n--${BOUNDARY}--\r\n`),
  ]);
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------- Arnés HTTP
export type AdminKind = 'ROOT' | 'SUPER_NONROOT' | 'OPERATOR' | 'SUPPORT';
export interface AdminSession {
  readonly cookie: string;
  readonly adminId: string;
  readonly email: string;
  readonly kind: AdminKind;
}
export interface Gov {
  readonly api: Api;
  readonly kit: AdminKit;
  readonly logs: string[];
  readonly root: AdminSession;
  readonly andres: string;
  readonly maria: string;
  ipSeq: number;
  call(session: { cookie: string } | string | null, method: string, url: string, body?: unknown, extra?: { csrf?: boolean; headers?: Record<string, string>; ip?: string }): Promise<ApiResponse>;
}

const adminIdOf = (api: Api, email: string): string => (api.db.prepare('SELECT admin_id AS id FROM admin_identities WHERE email = ?').get(email) as { id: string }).id;

/**
 * Desde 021 (#139, 4e86357) la cuenta nueva nace CON `person_id` por defecto. Estas pruebas de 015 modelan la cuenta heredada SIN identificador (la primera asignacion no exige motivo; cambiar uno
 * ya asignado si, EDGE-015-052), asi que el arnes la devuelve a ese estado tras el primer acceso.
 */
const clearPersonId = (api: Api, email: string): void => {
  api.db.prepare('UPDATE admin_identities SET person_id = NULL WHERE email = ?').run(email);
};

/** API real con administrador raíz con sesión, `andres` (reclamante) y `maria` (titular de dos mascotas con chips A y B). El segundo administrador NO existe todavía (administrador único). */
export async function bootGov(): Promise<Gov> {
  const kit = adminKit([ADMIN_EMAIL]);
  const logs: string[] = [];
  const params = parameterKit();
  const api = await createApi(canonicalState(), {
    admin: kit.admin,
    platformParameters: params.port,
    media: { storage: new ControlledStorage(() => new Date(GOV_NOW)), limits: DEFAULT_LIMITS },
    logger: { level: 'info', stream: { write: (line: string) => void logs.push(line) } },
  } as never);
  params.bind(api);
  (api.deps as unknown as { malwareScanner: unknown }).malwareScanner = new DeterministicMalwareScannerAdapter();
  const maria = await api.login('maria.v');
  const andres = await api.login('andres');
  for (const [name, chip] of [['Luna', CHIP_A], ['Nube', CHIP_B]] as const) {
    const created = await api.call('POST', '/api/pets', { cookie: maria, body: { ...NEW_PET, name, microchipId: chip }, ...NC });
    expect(created.status).toBe(201);
  }
  const logged = await adminLogin(api, { ip: '10.15.0.1' });
  clearPersonId(api, ADMIN_EMAIL);
  const root: AdminSession = { cookie: logged.cookie!, adminId: adminIdOf(api, ADMIN_EMAIL), email: ADMIN_EMAIL, kind: 'ROOT' };
  const gov: Gov = {
    api,
    kit,
    logs,
    root,
    andres,
    maria,
    ipSeq: 10,
    call: (session, method, url, body, extra = {}) =>
      api.call(method, url, {
        cookie: session === null ? null : typeof session === 'string' ? session : session.cookie,
        ...(body === undefined ? {} : { body }),
        ...(extra.csrf === undefined ? {} : { csrf: extra.csrf }),
        ...(extra.headers === undefined ? {} : { headers: extra.headers }),
        ...(extra.ip === undefined ? {} : { ip: extra.ip }),
        ...NC,
      }),
  };
  return gov;
}

/** Inicia otra sesión de `/admin` de una identidad ya creada (otra IP), p. ej. tras avanzar el reloj o para probar el grant de otra sesión (B-2). */
export async function reloginAdmin(g: Gov, session: AdminSession, sub: string = ADMIN_SUB): Promise<AdminSession> {
  g.ipSeq += 1;
  g.kit.oidc.identity = { sub, email: session.email };
  const done = await adminLogin(g.api, { ip: `10.15.0.${g.ipSeq}` });
  expect(done.cookie).not.toBe(null);
  return { ...session, cookie: done.cookie! };
}

/**
 * Crea un administrador adicional: entra por Google como raíz (lista cerrada) para materializar su fila de `admin_identities` y, si no es raíz, pasa a delegado ACTIVE con el rol pedido (el rol se resuelve en cada
 * petición, patrón de 012).
 */
export async function addAdmin(g: Gov, kind: AdminKind, tag: string): Promise<AdminSession> {
  const email = `gov.${tag}@example.test`;
  const sub = `google-sub-gov-${tag}`;
  g.kit.emails.push(email);
  g.kit.oidc.identity = { sub, email };
  g.ipSeq += 1;
  const done = await adminLogin(g.api, { ip: `10.15.0.${g.ipSeq}` });
  expect(done.cookie).not.toBe(null);
  clearPersonId(g.api, email);
  const adminId = adminIdOf(g.api, email);
  if (kind !== 'ROOT') {
    g.kit.emails.splice(g.kit.emails.indexOf(email), 1);
    const role = kind === 'SUPER_NONROOT' ? 'SUPER_ADMIN' : kind;
    const stamp = '2026-11-01T00:00:00.000Z';
    g.api.db
      .prepare("INSERT INTO admin_delegates (admin_id, email, role, status, provider, provider_subject, anchored_at, created_by_admin_id, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', 'GOOGLE', ?, ?, ?, ?, ?)")
      .run(adminId, email, role, sub, stamp, g.root.adminId, stamp, stamp);
  }
  return { cookie: done.cookie!, adminId, email, kind };
}

/** Degrada a un administrador raíz a delegado con otro rol (o lo desactiva) SIN cerrar su sesión: el rol se revalida en cada petición. */
export function demoteAdmin(g: Gov, session: AdminSession, role: 'OPERATOR' | 'SUPPORT' | 'DISABLED'): void {
  const sub = `google-sub-gov-${session.email.split('.')[1]!.split('@')[0]!}`;
  const idx = g.kit.emails.indexOf(session.email);
  if (idx >= 0) g.kit.emails.splice(idx, 1);
  const stamp = '2026-11-01T00:00:00.000Z';
  g.api.db
    .prepare("INSERT INTO admin_delegates (admin_id, email, role, status, provider, provider_subject, anchored_at, disabled_at, created_by_admin_id, created_at, updated_at) VALUES (?, ?, ?, ?, 'GOOGLE', ?, ?, ?, ?, ?, ?)")
    .run(session.adminId, session.email, role === 'DISABLED' ? 'OPERATOR' : role, role === 'DISABLED' ? 'DISABLED' : 'ACTIVE', sub, stamp, role === 'DISABLED' ? stamp : null, g.root.adminId, stamp, stamp);
}

/** Abre una disputa `CHIP_DISPUTE`/`CHIP_APPROPRIATION` en `UNDER_REVIEW`: `andres` reclama el chip de una mascota de `maria`. Devuelve el id de la disputa. */
export async function openDispute(g: Gov, chip: string = CHIP_A): Promise<string> {
  const before = new Set((g.api.db.prepare("SELECT id FROM owner_requests WHERE action = 'CHIP_DISPUTE'").all() as Array<{ id: string }>).map((r) => r.id));
  const opened = await g.api.call('POST', '/api/chip-disputes', { cookie: g.andres, raw: disputeForm(chip), headers: MULTIPART, ...NC });
  expect(opened.status).toBe(202);
  const row = (g.api.db.prepare("SELECT id FROM owner_requests WHERE action = 'CHIP_DISPUTE' AND status = 'UNDER_REVIEW'").all() as Array<{ id: string }>).find((r) => !before.has(r.id));
  expect(row?.id, 'la disputa quedó UNDER_REVIEW').toMatch(/^[0-9a-f-]{36}$/);
  return row!.id;
}

export const setNow = (g: Gov, iso: string): void => g.api.clock.setClock(iso.slice(0, 10), iso);
export const addHours = (iso: string, hours: number): string => new Date(Date.parse(iso) + hours * HOUR).toISOString();
export const addMs = (iso: string, ms: number): string => new Date(Date.parse(iso) + ms).toISOString();

export type StepUpAction = 'set_person_id' | 'enable_solo' | 'execute_solo';
/** Emite un grant (exige 200) y devuelve su id. */
export async function grant(g: Gov, who: AdminSession, action: StepUpAction, targetId: string): Promise<string> {
  const r = await g.call(who, 'POST', PATHS.stepUp, { action, targetId });
  expect(r.status, `step-up ${action}`).toBe(200);
  const body = r.json as { grantId: string; expiresAt: string };
  expect(Object.keys(body).sort()).toEqual(['expiresAt', 'grantId']);
  return body.grantId;
}

/** Asigna el `person_id` (grant + PUT). Devuelve la respuesta del PUT. */
export async function putPersonId(g: Gov, who: AdminSession, targetAdminId: string, personId: string, reason?: string, grantId?: string): Promise<ApiResponse> {
  const stepUpGrantId = grantId ?? (await grant(g, who, 'set_person_id', targetAdminId));
  return g.call(who, 'PUT', PATHS.personId(targetAdminId), { personId, stepUpGrantId, ...(reason === undefined ? {} : { reason }) });
}

export interface SoloView {
  disputeId: string;
  state: string;
  activeAdminsWithPersonId: number;
  dualControlRequired: boolean;
  outcome: string | null;
  enabledAt: string | null;
  executesAfter: string | null;
  enableCount: number;
  version: number;
}
export async function getSolo(g: Gov, who: AdminSession, disputeId: string): Promise<SoloView> {
  const r = await g.call(who, 'GET', PATHS.solo(disputeId));
  expect(r.status, 'GET solo-arbitration').toBe(200);
  return r.json as SoloView;
}

export async function enableSolo(g: Gov, who: AdminSession, disputeId: string, over: { outcome?: string; reason?: string; grantId?: string; version?: number } = {}): Promise<ApiResponse> {
  const version = over.version ?? (await getSolo(g, who, disputeId)).version;
  const stepUpGrantId = over.grantId ?? (await grant(g, who, 'enable_solo', disputeId));
  return g.call(who, 'POST', PATHS.solo(disputeId), { reason: over.reason ?? 'Sin segundo administrador disponible', outcome: over.outcome ?? 'REJECT', stepUpGrantId, expectedVersion: version });
}

export async function executeSolo(g: Gov, who: AdminSession, disputeId: string, over: { grantId?: string; version?: number } = {}): Promise<ApiResponse> {
  const version = over.version ?? (await getSolo(g, who, disputeId)).version;
  const stepUpGrantId = over.grantId ?? (await grant(g, who, 'execute_solo', disputeId));
  return g.call(who, 'POST', PATHS.execute(disputeId), { stepUpGrantId, expectedVersion: version });
}

export const soloRow = (g: Gov, disputeId: string): Record<string, unknown> | undefined =>
  g.api.db.prepare('SELECT * FROM owner_requests WHERE id = ?').get(disputeId) as Record<string, unknown> | undefined;
export const auditDump = (g: Gov): string => JSON.stringify(g.api.db.prepare('SELECT * FROM admin_audit_entries').all());

/** Raíz con `person_id` asignado (precondición común del arbitraje solitario). */
export async function rootWithPersonId(g: Gov, personId: string = PID_24): Promise<void> {
  const r = await putPersonId(g, g.root, g.root.adminId, personId);
  expect(r.status, 'el raíz fija su propio person_id').toBe(200);
}
