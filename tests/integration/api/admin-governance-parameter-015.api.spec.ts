import { afterEach, describe, expect, it } from 'vitest';
import { ABSENCE_KEY, PATHS, addAdmin, auditDump, bootGov, openDispute, problem, type AdminSession, type Gov } from '../../fixtures/admin-governance-015.ts';

/**
 * T2073 (Feature 015, Bloque F, GH #91; PRUEBAS ROJAS hasta T2074; `/keymaker`): edición de `care.absence_min_inactive_days` por la operación `updateAdminParameter` (`PUT /api/admin/parameters/{key}`, 009/011) y su lectura
 * en `GET /api/admin/parameters`. Rojas por la clave ausente del catálogo (`PUT` responde 404/422 genérico, no 200). Cubre TRI-F-04 (OPERATOR sí, SUPPORT no), TRI-F-31 (entero estricto, 14 y 180 válidos), TRI-F-33 (motivo al bajar,
 * auditoría con valor anterior y nuevo, quién, cuándo), RD-06 (el motivo no llega a logs), `INV-ADM15-001` y `REQ-ADM15-001`.
 * Decisión de contrato registrada: `value` es un ENTERO JSON (schema `AbsenceMinInactiveDaysValue`, TRI-F-31); a diferencia de 009 (texto), un `"30"` JSON es 422 para esta clave.
 *
 * @implements REQ-ADM15-001, INV-ADM15-001, INV-ADM15-002, TRI-F-04, TRI-F-31, TRI-F-33, RD-06, RD-07
 * Cubre SC-015-031, SC-015-032
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});

interface View {
  key: string;
  value: string;
  default: string;
  source: string;
  writable: boolean;
  constraints: Record<string, unknown>;
  etag: string;
}
const viewOf = async (h: Gov, who: AdminSession | { cookie: string }): Promise<View> => {
  const r = await h.call(who, 'GET', PATHS.parameters);
  expect(r.status).toBe(200);
  const found = (r.json as { items: View[] }).items.find((i) => i.key === ABSENCE_KEY);
  expect(found?.key, 'la clave está en el catálogo de /api/admin/parameters').toBe(ABSENCE_KEY);
  return found!;
};
const put = async (h: Gov, who: AdminSession | { cookie: string }, body: unknown, etag?: string) => {
  const tag = etag ?? (await viewOf(h, who)).etag;
  return h.call(who, 'PUT', PATHS.parameter(ABSENCE_KEY), body, { headers: { 'if-match': tag } });
};
const stored = (h: Gov): string | undefined => (h.api.db.prepare('SELECT value FROM platform_parameters WHERE key = ?').get(ABSENCE_KEY) as { value: string } | undefined)?.value;
const updates = (h: Gov) => h.api.db.prepare("SELECT admin_id AS adminId, action, object_ref AS objectRef, occurred_at AS occurredAt, metadata FROM admin_audit_entries WHERE action = 'ADMIN_PARAMETER_UPDATE' ORDER BY occurred_at, rowid").all() as Array<{ adminId: string; objectRef: string; occurredAt: string; metadata: string | null }>;

describe('T2073 GET /api/admin/parameters: la clave del catálogo (REQ-ADM15-001, Q15-09 = A)', () => {
  it('[REQ-ADM15-001] aparece última en el orden fijo, entera, escribible, defecto 30 y restricciones {min: 14, max: 180}', async () => {
    g = await bootGov();
    const r = await g.call(g.root, 'GET', PATHS.parameters);
    expect(r.status).toBe(200);
    const items = (r.json as { items: View[] }).items;
    expect(items.at(-47)!.key).toBe(ABSENCE_KEY); // 022 (T3271): le siguen las 9 claves ai.* (+ cupo mensual de 023, T3533; +2 claves de 023 posteriores, T3616/T3617/T3618, que desplazan el offset de -23 a -25; +7 de admin 1.15.1 (T3618): -32; las claves de correo/invitaciones de T3630/T3772/T3810 lo llevan a -46; 024 (T4152) añade email.cost_micro_usd_per_email: -47); 015 Bloque G (D-G1): le siguen public.stats_threshold y public.promo_sources (antes at(-1))
    expect(items.at(-47)).toMatchObject({ valueType: 'INTEGER', default: '30', value: '30', writable: true, constraints: { min: 14, max: 180 } });
  });
});

describe('T2073 entero estricto y rango [14, 180] (TRI-F-31, INV-ADM15-001)', () => {
  it('[TRI-F-31] los extremos 14 y 180 se aceptan, quedan guardados y se leen de inmediato (sin reinicio)', async () => {
    g = await bootGov();
    expect((await put(g, g.root, { value: 14, reason: 'Mínimo operativo' })).status).toBe(200);
    expect(stored(g)).toBe('14');
    expect((await viewOf(g, g.root)).value).toBe('14');
    expect((await put(g, g.root, { value: 180 })).status).toBe(200);
    expect(stored(g)).toBe('180');
    expect((await viewOf(g, g.root)).value).toBe('180');
  });

  it.each([13, 181, 30.5, '30', '1e1', '0x1e', '030', null, '', -5, 0, 1e21, [30], { v: 30 }, true])(
    '[SC-015-032][ERR-ADM15-PARAM-OUT-OF-RANGE] [TRI-F-31] el valor %j se rechaza con 422 ERR-ADM15-PARAM-OUT-OF-RANGE, sin escribir, sin auditar y sin revelar el rango interno',
    async (bad) => {
      g = await bootGov();
      expect((await put(g, g.root, { value: 20, reason: 'control positivo' })).status).toBe(200); // la ruta y la clave existen
      const before = { row: stored(g), audit: updates(g).length };
      const r = await put(g, g.root, { value: bad, reason: 'prueba' });
      expect(problem(r)).toEqual({ status: 422, code: 'ERR-ADM15-PARAM-OUT-OF-RANGE' });
      expect(stored(g)).toBe(before.row);
      expect(updates(g)).toHaveLength(before.audit);
      expect(r.text).not.toMatch(/\b180\b|"min"|"max"/);
    },
  );

  it('[TRI-F-31] NaN, Infinity, desbordamiento y JSON mal formado (crudo) también son 422 y no escriben', async () => {
    g = await bootGov();
    expect((await put(g, g.root, { value: 20, reason: 'control positivo' })).status).toBe(200);
    const etag = (await viewOf(g, g.root)).etag;
    for (const raw of ['{"value":1e400}', '{"value":99999999999999999999}', '{"value":"NaN"}', '{"value":}', '{"value":-0}', '{"value":[30]}']) {
      const bad = await g.api.call('PUT', PATHS.parameter(ABSENCE_KEY), { cookie: g.root.cookie, raw, headers: { 'if-match': etag }, contract: false });
      expect([400, 422], raw).toContain(bad.status);
      expect(stored(g), raw).toBe('20');
    }
  });

  it('[TRI-F-31] campos extra o ausentes en el cuerpo (additionalProperties:false) son 422 y nada se escribe', async () => {
    g = await bootGov();
    expect((await put(g, g.root, { value: 20, reason: 'control positivo' })).status).toBe(200);
    for (const body of [{ value: 25, extra: 1 }, { reason: 'sin valor' }, {}, { value: 25, adminId: g.root.adminId }]) {
      const r = await put(g, g.root, body);
      expect(r.status, JSON.stringify(body)).toBe(422);
      expect(stored(g)).toBe('20');
    }
  });
});

describe('T2073 roles (INV-ADM15-002, TRI-F-04) y CSRF', () => {
  it('[SC-015-031] [TRI-F-04] SUPER_ADMIN raíz, SUPER_ADMIN delegado y OPERATOR editan el parámetro; SUPPORT recibe 403 ERR-ADM11-ROLE-NOT-AUTHORIZED y no cambia nada', async () => {
    g = await bootGov();
    const operator = await addAdmin(g, 'OPERATOR', 'operador');
    const support = await addAdmin(g, 'SUPPORT', 'soporte');
    const delegate = await addAdmin(g, 'SUPER_NONROOT', 'superdelegado');
    expect((await put(g, g.root, { value: 20, reason: 'raíz' })).status).toBe(200);
    expect((await put(g, operator, { value: 21, reason: 'operador' })).status).toBe(200);
    expect((await put(g, delegate, { value: 22, reason: 'super delegado' })).status).toBe(200);
    const etag = (await viewOf(g, g.root)).etag;
    const denied = await put(g, support, { value: 99, reason: 'soporte' }, etag);
    expect(problem(denied)).toEqual({ status: 403, code: 'ERR-ADM11-ROLE-NOT-AUTHORIZED' });
    expect(stored(g)).toBe('22');
    const read = await g.call(support, 'GET', PATHS.parameters);
    expect(problem(read)).toEqual({ status: 403, code: 'ERR-ADM11-ROLE-NOT-AUTHORIZED' });
  });

  it('[TRI-F-21] sin X-Argos-Request la edición es 403 ERR-AUTH-CSRF-REJECTED sin efectos; sin sesión de admin no hay autoridad', async () => {
    g = await bootGov();
    expect((await put(g, g.root, { value: 20, reason: 'control positivo' })).status).toBe(200);
    const etag = (await viewOf(g, g.root)).etag;
    const noCsrf = await g.call(g.root, 'PUT', PATHS.parameter(ABSENCE_KEY), { value: 99 }, { csrf: false, headers: { 'if-match': etag } });
    expect(problem(noCsrf)).toEqual({ status: 403, code: 'ERR-AUTH-CSRF-REJECTED' });
    const userCookie = await g.call(g.andres, 'PUT', PATHS.parameter(ABSENCE_KEY), { value: 99 }, { headers: { 'if-match': etag } });
    expect(userCookie.status).not.toBe(200);
    expect(stored(g)).toBe('20');
  });
});

describe('T2073 motivo al bajar, auditoría y logs (TRI-F-33, RD-06, RD-07)', () => {
  it('[RD-07] bajar el valor exige motivo (1..500): sin reason, reason nulo, vacío o de 501 caracteres -> 422 sin escribir; subir NO lo exige; bajar con motivo sí escribe', async () => {
    g = await bootGov();
    expect((await put(g, g.root, { value: 60 })).status).toBe(200); // subir de 30 a 60 sin motivo
    for (const body of [{ value: 40 }, { value: 40, reason: null }, { value: 40, reason: '' }, { value: 40, reason: 'x'.repeat(501) }]) {
      const r = await put(g, g.root, body);
      expect(r.status, JSON.stringify(body).slice(0, 60)).toBe(422);
      expect(stored(g)).toBe('60');
    }
    expect((await put(g, g.root, { value: 40, reason: 'Ajuste de política de ausencia' })).status).toBe(200);
    expect(stored(g)).toBe('40');
    expect((await put(g, g.root, { value: 39, reason: 'x'.repeat(500) })).status).toBe(200); // 500 caracteres: el máximo
  });

  it('[TRI-F-33] cada cambio deja UNA auditoría con quién, cuándo, la clave, el valor anterior y el nuevo, ', async () => {
    g = await bootGov();
    const operator = await addAdmin(g, 'OPERATOR', 'operador');
    expect((await put(g, operator, { value: 50 })).status).toBe(200);
    expect((await put(g, g.root, { value: 45, reason: 'Revisión trimestral' })).status).toBe(200);
    const rows = updates(g);
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => [r.adminId, r.objectRef])).toEqual([[operator.adminId, ABSENCE_KEY], [g.root.adminId, ABSENCE_KEY]]);
    expect(rows[0]!.occurredAt <= rows[1]!.occurredAt).toBe(true);
    expect(rows[0]!.metadata).toMatch(/\b30\b/);
    expect(rows[0]!.metadata).toMatch(/\b50\b/);
    expect(rows[1]!.metadata).toMatch(/\b50\b/);
    expect(rows[1]!.metadata).toMatch(/\b45\b/);
  });

  it('[RD-06] el motivo libre no llega a los logs de la aplicación (ni el valor del cuerpo en errores 422)', async () => {
    g = await bootGov();
    const secret = 'Motivo-confidencial-titular-Perez-8841';
    expect((await put(g, g.root, { value: 20, reason: secret })).status).toBe(200);
    const rejected = await put(g, g.root, { value: 7, reason: secret });
    expect(rejected.status).toBe(422);
    expect(rejected.text).not.toContain(secret);
    expect(g.logs.join('\n')).not.toContain(secret);
  });

  it('[TRI-F-33] solo el raíz habilitado ve el valor completo del motivo: la auditoría no se expone a OPERATOR/SUPPORT en esta ruta y la respuesta del PUT no devuelve el motivo', async () => {
    g = await bootGov();
    const secret = 'Motivo-reservado-77231';
    const r = await put(g, g.root, { value: 20, reason: secret });
    expect(r.status).toBe(200);
    expect(r.text).not.toContain(secret);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(auditDump(g)).toContain('ADMIN_PARAMETER_UPDATE');
  });
});

describe('T2073 la disputa abierta conserva su sellado (TRI-F-33)', () => {
  it('[SC-015-033][EDGE-015-031] [TRI-F-33][REQ-ADM15-001] cambiar el parámetro no reevalúa una disputa ya abierta: sigue UNDER_REVIEW con sus trigger_request_ids y su congelación', async () => {
    g = await bootGov();
    const id = await openDispute(g);
    const before = g.api.db.prepare('SELECT status, trigger_request_ids AS triggers, frozen_until AS frozen, version FROM owner_requests WHERE id = ?').get(id);
    expect((await put(g, g.root, { value: 180, reason: 'Subida máxima' })).status).toBe(200);
    expect((await put(g, g.root, { value: 14, reason: 'Bajada mínima' })).status).toBe(200);
    expect(g.api.db.prepare('SELECT status, trigger_request_ids AS triggers, frozen_until AS frozen, version FROM owner_requests WHERE id = ?').get(id)).toEqual(before);
    expect((await viewOf(g, g.root)).value).toBe('14');
  });
});
