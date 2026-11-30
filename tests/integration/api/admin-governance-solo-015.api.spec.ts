import { afterEach, describe, expect, it } from 'vitest';
import {
  GOV_NOW,
  MIN,
  PATHS,
  PID_24,
  PID_24_B,
  addAdmin,
  addHours,
  addMs,
  bootGov,
  demoteAdmin,
  enableSolo,
  executeSolo,
  getSolo,
  grant,
  openDispute,
  problem,
  putPersonId,
  reloginAdmin,
  setNow,
  soloRow,
  type AdminSession,
  type Gov,
} from '../../fixtures/admin-governance-015.ts';

/**
 * T2073 (Feature 015, Bloque F, GH #91; PRUEBAS ROJAS hasta T2077; `/keymaker`): arbitraje por administrador único sobre la API real (`STATE-ADMSOLO15-001` 0.3.0): habilitar con desenlace SELLADO, cancelar sin step-up,
 * ejecutar tras 120 h, `SUPERSEDED_BY_DUAL` y `DUAL_LOST`, tope de 2 habilitaciones, parte del conflicto (cuenta; el `person_id` canónico se prueba en el dominio) y revalidación al ejecutar. Rojas por ruta ausente.
 * Cubre TRI-F-09..16, TRI-F-19, RD-10, RD-14, REQ-ADM15-003, REQ-ADM15-004, INV-ADM15-003, INV-ADM15-005, EDGE-015-028..036, EDGE-015-050..054. El mapeo `admin_identities`-`users` se supone POR CORREO (suposición
 * de la prueba, registrada en la bitácora): se enlaza dando a la cuenta de usuario el correo del administrador.
 *
 * @implements REQ-ADM15-003, REQ-ADM15-004, INV-ADM15-003, INV-ADM15-005, TRI-F-09, TRI-F-10, TRI-F-11, TRI-F-12, TRI-F-13, TRI-F-14, TRI-F-15, TRI-F-16, TRI-F-19, RD-10, RD-14
 * Cubre SC-015-035..045
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});

const linkAdminToUser = (h: Gov, adminEmail: string, username: 'andres' | 'maria.v'): void => {
  h.api.db.prepare('UPDATE users SET email = ? WHERE username = ?').run(adminEmail, username);
};
const setDisputeStatus = (h: Gov, id: string, status: string): void => {
  h.api.db.prepare('UPDATE owner_requests SET status = ? WHERE id = ?').run(status, id);
};

/** Raíz con person_id y una disputa en UNDER_REVIEW, lista para habilitar. */
async function ready(h: Gov): Promise<string> {
  const put = await putPersonId(h, h.root, h.root.adminId, PID_24);
  expect(put.status, 'el raíz fija su person_id').toBe(200);
  return openDispute(h);
}

describe('T2073 habilitar: desenlace sellado y ventana de 120 h (TRI-F-09, TRI-F-10, INV-ADM15-005)', () => {
  it('[SC-015-037] [REQ-ADM15-003][TRI-F-10] el administrador único habilita: estado SOLO_ENABLED, desenlace sellado, executesAfter = ahora + 120 h (calculado por el servidor), tope en 1 y columnas solo_* persistidas', async () => {
    g = await bootGov();
    const id = await ready(g);
    const before = await getSolo(g, g.root, id);
    expect(before).toMatchObject({ state: 'BLOCKED', activeAdminsWithPersonId: 1, dualControlRequired: false, outcome: null, enabledAt: null, executesAfter: null, enableCount: 0 });
    const r = await enableSolo(g, g.root, id, { outcome: 'ADD_CO_OWNER', reason: 'Único administrador activo' });
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(Object.keys(r.json as object).sort()).toEqual(['activeAdminsWithPersonId', 'disputeId', 'dualControlRequired', 'enableCount', 'enabledAt', 'executesAfter', 'outcome', 'state', 'version']);
    expect(r.json).toMatchObject({ disputeId: id, state: 'SOLO_ENABLED', outcome: 'ADD_CO_OWNER', enableCount: 1, enabledAt: GOV_NOW, executesAfter: addHours(GOV_NOW, 120) });
    expect((r.json as { version: number }).version).toBeGreaterThan(before.version);
    expect(soloRow(g, id)).toMatchObject({ solo_state: 'SOLO_ENABLED', solo_outcome: 'ADD_CO_OWNER', solo_enabled_at: GOV_NOW, solo_executes_after: addHours(GOV_NOW, 120), solo_enable_count: 1, solo_enabled_by_admin_id: g.root.adminId });
  });

  it('[TRI-F-09] outcome fuera del conjunto cerrado o ausente: 422 sin consumir el estado; los tres válidos pasan (el último en una disputa distinta)', async () => {
    g = await bootGov();
    const id = await ready(g);
    for (const outcome of ['END_CO_OWNERSHIP', 'reject', '', null, 7]) {
      const stepUp = await grant(g, g.root, 'enable_solo', id);
      const r = await g.call(g.root, 'POST', PATHS.solo(id), { reason: 'Motivo', outcome, stepUpGrantId: stepUp, expectedVersion: (await getSolo(g, g.root, id)).version });
      expect(r.status, String(outcome)).toBe(422);
    }
    expect((await getSolo(g, g.root, id)).state).toBe('BLOCKED');
    expect((await enableSolo(g, g.root, id, { outcome: 'REQUEST_CHANGE_PRINCIPAL' })).status).toBe(200);
  });

  it('[TRI-F-02] el cuerpo cerrado rechaza campos extra al habilitar (executesAfter, adminId, state) y motivo ausente, vacío o de 501 caracteres con 422', async () => {
    g = await bootGov();
    const id = await ready(g);
    const base = { reason: 'Motivo', outcome: 'REJECT' };
    for (const patch of [{ executesAfter: addHours(GOV_NOW, 0) }, { adminId: g.root.adminId }, { state: 'SOLO_EXECUTABLE' }, { reason: '' }, { reason: 'x'.repeat(501) }, { reason: undefined }]) {
      const stepUp = await grant(g, g.root, 'enable_solo', id);
      const r = await g.call(g.root, 'POST', PATHS.solo(id), { ...base, stepUpGrantId: stepUp, expectedVersion: (await getSolo(g, g.root, id)).version, ...patch });
      expect(r.status, JSON.stringify(patch)).toBe(422);
    }
    expect((await getSolo(g, g.root, id)).enableCount).toBe(0);
  });

  it('[TRI-F-12] expectedVersion desfasado al habilitar: 409 sin habilitar', async () => {
    g = await bootGov();
    const id = await ready(g);
    const version = (await getSolo(g, g.root, id)).version;
    const r = await enableSolo(g, g.root, id, { version: version + 7 });
    expect(r.status).toBe(409);
    expect((await getSolo(g, g.root, id)).state).toBe('BLOCKED');
    expect((await enableSolo(g, g.root, id, { version })).status).toBe(200);
  });

  it('[ERR-ADM15-SOLO-NOT-AVAILABLE] [INV-ADM15-005] habilitar de nuevo con la vía ya habilitada no cambia el desenlace sellado: ERR-ADM15-SOLO-NOT-AVAILABLE', async () => {
    g = await bootGov();
    const id = await ready(g);
    expect((await enableSolo(g, g.root, id, { outcome: 'ADD_CO_OWNER' })).status).toBe(200);
    const again = await enableSolo(g, g.root, id, { outcome: 'REJECT' });
    expect(problem(again)).toEqual({ status: 409, code: 'ERR-ADM15-SOLO-NOT-AVAILABLE' });
    expect(soloRow(g, id)).toMatchObject({ solo_outcome: 'ADD_CO_OWNER', solo_enable_count: 1 });
  });

  it('[TRI-F-13] disputa de otro estado o de otro tipo: el mismo ERR-ADM15-SOLO-NOT-AVAILABLE, sin filtrar datos de la disputa; el id inexistente es 404', async () => {
    g = await bootGov();
    const id = await ready(g);
    const absence = await openDispute(g, '985112345678902');
    g.api.db.prepare("UPDATE owner_requests SET dispute_reason = 'PRINCIPAL_ABSENT', chip_hmac = NULL, chip_last4 = NULL WHERE id = ?").run(absence);
    setDisputeStatus(g, id, 'EXPIRED');
    for (const target of [id, absence]) {
      const r = await enableSolo(g, g.root, target, { version: 1 });
      expect(problem(r), target).toEqual({ status: 409, code: 'ERR-ADM15-SOLO-NOT-AVAILABLE' });
      expect(r.text).not.toMatch(/Luna|Nube|andres|maria|985112345678|PERSON/i);
    }
    const missing = await g.call(g.root, 'POST', PATHS.solo('99999999-9999-4999-8999-999999999999'), { reason: 'x', outcome: 'REJECT', stepUpGrantId: await grant(g, g.root, 'enable_solo', id), expectedVersion: 1 });
    expect(missing.status).toBe(404);
  });
});

describe('T2073 ventana y ejecución (TRI-F-10, TRI-F-12, RD-10)', () => {
  it('[SC-015-038][ERR-ADM15-SOLO-WINDOW-OPEN] [TRI-F-10] a 119 h 59 min 59 s: 409 ERR-ADM15-SOLO-WINDOW-OPEN y nada cambia; a 120 h exactas ejecuta EXACTAMENTE el desenlace sellado, cierra la disputa y fija resolved_at', async () => {
    g = await bootGov();
    const id = await ready(g);
    expect((await enableSolo(g, g.root, id, { outcome: 'REJECT' })).status).toBe(200);
    let session = g.root;
    setNow(g, addMs(addHours(GOV_NOW, 120), -1_000));
    session = await reloginAdmin(g, session);
    const early = await executeSolo(g, session, id);
    expect(problem(early)).toEqual({ status: 409, code: 'ERR-ADM15-SOLO-WINDOW-OPEN' });
    expect(soloRow(g, id)).toMatchObject({ status: 'UNDER_REVIEW', solo_state: 'SOLO_ENABLED', resolved_at: null });
    setNow(g, addHours(GOV_NOW, 120));
    session = await reloginAdmin(g, session);
    const done = await executeSolo(g, session, id);
    expect(done.status).toBe(200);
    expect(done.json).toMatchObject({ disputeId: id, state: 'EXECUTED', outcome: 'REJECT' });
    expect(soloRow(g, id)).toMatchObject({ status: 'RESOLVED', resolution: 'REJECT', solo_state: 'EXECUTED', resolved_at: addHours(GOV_NOW, 120) });
  });

  it('[TRI-F-09][INV-ADM15-005] el cuerpo de ejecutar no acepta outcome (422) y se aplica el sellado aunque el cliente lo intente cambiar', async () => {
    g = await bootGov();
    const id = await ready(g);
    expect((await enableSolo(g, g.root, id, { outcome: 'REJECT' })).status).toBe(200);
    setNow(g, addHours(GOV_NOW, 121));
    const session = await reloginAdmin(g, g.root);
    const stepUp = await grant(g, session, 'execute_solo', id);
    const hijack = await g.call(session, 'POST', PATHS.execute(id), { stepUpGrantId: stepUp, expectedVersion: (await getSolo(g, session, id)).version, outcome: 'ADD_CO_OWNER' });
    expect(hijack.status).toBe(422);
    expect(soloRow(g, id)).toMatchObject({ status: 'UNDER_REVIEW', solo_outcome: 'REJECT' });
    const done = await executeSolo(g, session, id);
    expect(done.status).toBe(200);
    expect(soloRow(g, id)).toMatchObject({ resolution: 'REJECT', solo_outcome: 'REJECT' });
  });

  it('[TRI-F-12] ejecutar de nuevo una disputa ya ejecutada es 409 ERR-ADM15-SOLO-NOT-AVAILABLE sin segundo efecto; expectedVersion desfasado es 409', async () => {
    g = await bootGov();
    const id = await ready(g);
    expect((await enableSolo(g, g.root, id)).status).toBe(200);
    setNow(g, addHours(GOV_NOW, 121));
    const session = await reloginAdmin(g, g.root);
    const stale = await executeSolo(g, session, id, { version: 0 });
    expect(stale.status).toBe(409);
    expect((await executeSolo(g, session, id)).status).toBe(200);
    const row = soloRow(g, id);
    const again = await executeSolo(g, session, id, { version: (row as { version: number }).version });
    expect(problem(again)).toEqual({ status: 409, code: 'ERR-ADM15-SOLO-NOT-AVAILABLE' });
    expect(soloRow(g, id)).toEqual(row);
  });

  it('[TRI-F-07][INV-ADM15-004] habilitar y ejecutar usan DOS grants distintos: el grant de enable_solo ya consumido no sirve para ejecutar', async () => {
    g = await bootGov();
    const id = await ready(g);
    const enableGrant = await grant(g, g.root, 'enable_solo', id);
    expect((await enableSolo(g, g.root, id, { grantId: enableGrant })).status).toBe(200);
    setNow(g, addHours(GOV_NOW, 121));
    const session = await reloginAdmin(g, g.root);
    const reuse = await executeSolo(g, session, id, { grantId: enableGrant });
    expect(reuse.status).toBe(403);
    expect(soloRow(g, id)).toMatchObject({ status: 'UNDER_REVIEW' });
    expect((await executeSolo(g, session, id)).status).toBe(200);
  });
});

describe('T2073 cancelar sin step-up y el tope de habilitaciones (H-12, EDGE-015-030, RD-10, TRI-F-11)', () => {
  it('[SC-015-039] [H-12][RD-10] DELETE con sesión + CSRF y SIN step-up: 204, vuelve a BLOCKED, conserva el conteo, limpia la habilitación y NO fija resolved_at', async () => {
    g = await bootGov();
    const id = await ready(g);
    expect((await enableSolo(g, g.root, id, { outcome: 'ADD_CO_OWNER' })).status).toBe(200);
    const cancel = await g.call(g.root, 'DELETE', PATHS.solo(id));
    expect(cancel.status).toBe(204);
    expect(await getSolo(g, g.root, id)).toMatchObject({ state: 'BLOCKED', outcome: null, enabledAt: null, executesAfter: null, enableCount: 1 });
    expect(soloRow(g, id)).toMatchObject({ status: 'UNDER_REVIEW', resolved_at: null, solo_outcome: null, solo_enable_count: 1 });
  });

  it('[H-12] no existe step-up de cancelar: la acción cancel_solo es 422 y cancelar sin habilitación vigente es 409 ERR-ADM15-SOLO-NOT-AVAILABLE', async () => {
    g = await bootGov();
    const id = await ready(g);
    expect((await grant(g, g.root, 'enable_solo', id)).length).toBeGreaterThan(7); // control positivo: el step-up de otras acciones existe
    const none = await g.call(g.root, 'POST', PATHS.stepUp, { action: 'cancel_solo', targetId: id });
    expect(none.status).toBe(422);
    expect(problem(await g.call(g.root, 'DELETE', PATHS.solo(id)))).toEqual({ status: 409, code: 'ERR-ADM15-SOLO-NOT-AVAILABLE' });
  });

  it('[SC-015-043][ERR-ADM15-SOLO-LIMIT] [TRI-F-11][EDGE-015-030] el ciclo habilitar/cancelar consume el tope: la 3.ª habilitación es 409 ERR-ADM15-SOLO-LIMIT y la re-habilitación sí exige step-up', async () => {
    g = await bootGov();
    const id = await ready(g);
    for (let i = 1; i <= 2; i += 1) {
      expect((await enableSolo(g, g.root, id)).status, `habilitación ${i}`).toBe(200);
      expect((await g.call(g.root, 'DELETE', PATHS.solo(id))).status).toBe(204);
    }
    const third = await enableSolo(g, g.root, id);
    expect(problem(third)).toEqual({ status: 409, code: 'ERR-ADM15-SOLO-LIMIT' });
    expect((await getSolo(g, g.root, id)).enableCount).toBe(2);
    const noGrant = await g.call(g.root, 'POST', PATHS.solo(id), { reason: 'x', outcome: 'REJECT', stepUpGrantId: 'grant-inexistente', expectedVersion: (await getSolo(g, g.root, id)).version });
    expect(noGrant.status).toBe(403);
  });
});

describe('T2073 transición a dual por lectura (D4, EDGE-015-028, EDGE-015-029, EDGE-015-052, TRI-F-19)', () => {
  it('[D4] un segundo administrador SIN person_id (ya con sesión Google) no cuenta: la vía sigue disponible y activeAdminsWithPersonId = 1', async () => {
    g = await bootGov();
    const id = await ready(g);
    await addAdmin(g, 'ROOT', 'segundo');
    expect(await getSolo(g, g.root, id)).toMatchObject({ state: 'BLOCKED', activeAdminsWithPersonId: 1, dualControlRequired: false });
    expect((await enableSolo(g, g.root, id)).status).toBe(200);
  });

  it('[SC-015-040] [EDGE-015-028][RD-10] al activarse el segundo administrador con person_id distinto, la lectura pasa a SUPERSEDED_BY_DUAL sin fijar resolved_at; ejecutar y habilitar son NOT-AVAILABLE', async () => {
    g = await bootGov();
    const id = await ready(g);
    expect((await enableSolo(g, g.root, id)).status).toBe(200);
    const second = await addAdmin(g, 'ROOT', 'segundo');
    expect((await putPersonId(g, second, second.adminId, PID_24_B)).status).toBe(200);
    const view = await getSolo(g, g.root, id);
    expect(view).toMatchObject({ state: 'SUPERSEDED_BY_DUAL', activeAdminsWithPersonId: 2, dualControlRequired: true, enableCount: 1 });
    expect(soloRow(g, id)).toMatchObject({ status: 'UNDER_REVIEW', resolved_at: null });
    setNow(g, addHours(GOV_NOW, 121));
    const session = await reloginAdmin(g, g.root);
    expect(problem(await executeSolo(g, session, id))).toEqual({ status: 409, code: 'ERR-ADM15-SOLO-NOT-AVAILABLE' });
    expect(problem(await enableSolo(g, session, id))).toEqual({ status: 409, code: 'ERR-ADM15-SOLO-NOT-AVAILABLE' });
  });

  it('[EDGE-015-029][EDGE-015-052] DUAL_LOST: si el segundo pierde la actividad, vuelve a BLOCKED CONSERVANDO el conteo; el tope total por disputa no se reinicia por oscilar', async () => {
    g = await bootGov();
    const id = await ready(g);
    expect((await enableSolo(g, g.root, id)).status).toBe(200);
    const second = await addAdmin(g, 'ROOT', 'segundo');
    expect((await putPersonId(g, second, second.adminId, PID_24_B)).status).toBe(200);
    expect((await getSolo(g, g.root, id)).state).toBe('SUPERSEDED_BY_DUAL');
    demoteAdmin(g, second, 'DISABLED');
    expect(await getSolo(g, g.root, id)).toMatchObject({ state: 'BLOCKED', activeAdminsWithPersonId: 1, enableCount: 1, outcome: null });
    expect((await enableSolo(g, g.root, id)).status).toBe(200); // segunda habilitación: cuenta 2
    expect((await g.call(g.root, 'DELETE', PATHS.solo(id))).status).toBe(204);
    expect(problem(await enableSolo(g, g.root, id))).toEqual({ status: 409, code: 'ERR-ADM15-SOLO-LIMIT' });
  });

  it('[EDGE-015-051][TRI-F-19] con dual al ejecutar (el segundo se activa DESPUÉS de la ventana): ejecutar es 409 NOT-AVAILABLE y no hay efecto parcial en la disputa', async () => {
    g = await bootGov();
    const id = await ready(g);
    expect((await enableSolo(g, g.root, id, { outcome: 'ADD_CO_OWNER' })).status).toBe(200);
    setNow(g, addHours(GOV_NOW, 121));
    let session: AdminSession = await reloginAdmin(g, g.root);
    const stepUp = await grant(g, session, 'execute_solo', id);
    const second = await addAdmin(g, 'ROOT', 'segundo');
    expect((await putPersonId(g, second, second.adminId, PID_24_B)).status).toBe(200);
    session = await reloginAdmin(g, g.root);
    const r = await executeSolo(g, session, id, { grantId: stepUp });
    expect([403, 409]).toContain(r.status);
    expect(soloRow(g, id)).toMatchObject({ status: 'UNDER_REVIEW', resolution: null, resolved_at: null });
  });
});

describe('T2073 parte del conflicto (M-3, REQ-ADM15-004, TRI-F-15)', () => {
  it('[SC-015-041] [REQ-ADM15-004] el raíz cuya cuenta es la SOLICITANTE de la disputa queda bloqueado: 409 ERR-ADM15-SOLO-NOT-AVAILABLE al habilitar, sin revelar quién es parte', async () => {
    g = await bootGov();
    const id = await ready(g);
    const ok = await getSolo(g, g.root, id); // control positivo: la lectura funciona
    expect(ok.state).toBe('BLOCKED');
    linkAdminToUser(g, g.root.email, 'andres');
    const r = await enableSolo(g, g.root, id);
    expect(problem(r)).toEqual({ status: 409, code: 'ERR-ADM15-SOLO-NOT-AVAILABLE' });
    expect(r.text).not.toMatch(/andres|maria|Luna/i);
    expect((await getSolo(g, g.root, id)).state).toBe('BLOCKED');
  });

  it('[M-3] el raíz cuya cuenta es el TITULAR vigente de la mascota (target) también queda bloqueado', async () => {
    g = await bootGov();
    const id = await ready(g);
    linkAdminToUser(g, g.root.email, 'maria.v');
    expect(problem(await enableSolo(g, g.root, id))).toEqual({ status: 409, code: 'ERR-ADM15-SOLO-NOT-AVAILABLE' });
  });

  it('[TRI-F-15][TRI-F-14] se REVALIDA al ejecutar: si durante las 120 h el raíz pasa a ser parte, ejecutar es 409 NOT-AVAILABLE sin efecto parcial y la habilitación sigue cancelable', async () => {
    g = await bootGov();
    const id = await ready(g);
    expect((await enableSolo(g, g.root, id, { outcome: 'ADD_CO_OWNER' })).status).toBe(200);
    linkAdminToUser(g, g.root.email, 'andres');
    setNow(g, addHours(GOV_NOW, 121));
    const session = await reloginAdmin(g, g.root);
    const r = await executeSolo(g, session, id);
    expect(problem(r)).toEqual({ status: 409, code: 'ERR-ADM15-SOLO-NOT-AVAILABLE' });
    expect(soloRow(g, id)).toMatchObject({ status: 'UNDER_REVIEW', resolution: null, resolved_at: null, solo_state: 'SOLO_ENABLED', solo_outcome: 'ADD_CO_OWNER' });
    expect((await g.call(session, 'DELETE', PATHS.solo(id))).status).toBe(204);
  });
});

describe('T2073 step-up de enable_solo vencido (INV-ADM15-004, TRI-F-05)', () => {
  it('[SC-015-042] [TRI-F-05] el grant vence a los 5 min + 1 s con el reloj inyectado: 403 genérico sin código de catálogo y la disputa no cambia; uno nuevo sí sirve', async () => {
    g = await bootGov();
    const id = await ready(g);
    const stale = await grant(g, g.root, 'enable_solo', id);
    setNow(g, addMs(GOV_NOW, 5 * MIN + 1_000));
    const r = await enableSolo(g, g.root, id, { grantId: stale });
    expect(r.status).toBe(403);
    expect((r.json as { code?: string } | undefined)?.code).toBeUndefined();
    expect((await getSolo(g, g.root, id)).state).toBe('BLOCKED');
    expect((await enableSolo(g, g.root, id)).status).toBe(200);
  });
});
