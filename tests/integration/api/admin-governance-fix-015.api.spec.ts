import { afterEach, describe, expect, it } from 'vitest';
import { ABSENCE_KEY, GOV_NOW, MIN, PATHS, PID_24, addMs, bootGov, enableSolo, executeSolo, getSolo, grant, openDispute, problem, putPersonId, reloginAdmin, setNow, type Gov } from '../../fixtures/admin-governance-015.ts';

/**
 * T2079 correcciones de seraph (Feature 015, Bloque F, GH #91; `/keymaker`): G-1/G-3 (el límite 429 de enable_solo/execute_solo va ANTES del grant: un 429 no lo consume y los fallos 403 cuentan) y G-2 (motivo del
 * umbral de ausencia recortado y normalizado NFC: solo espacios = motivo ausente).
 *
 * @implements INV-ADM15-004, TRI-F-28, RD-07
 * Cubre SC-015-031
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});

describe('G-1 / G-3 el 429 de enable_solo y execute_solo precede al grant', () => {
  it('[G-1] un 429 NO consume el grant y los 403 por grant inválido cuentan: al liberarse el límite el MISMO grant sirve', async () => {
    g = await bootGov();
    expect((await putPersonId(g, g.root, g.root.adminId, PID_24)).status).toBe(200);
    const id = await openDispute(g);
    const version = (await getSolo(g, g.root, id)).version;
    let root = g.root;
    const bogus = async () => enableSolo(g!, root, id, { grantId: 'grant-inexistente', version });
    expect((await bogus()).status).toBe(403); // t0: cuenta en el límite (G-3)
    setNow(g, addMs(GOV_NOW, 11 * MIN));
    root = await reloginAdmin(g, root); // la sesión de t0 pudo vencer; el límite se lleva por administrador e IP, no por sesión
    const valid = await grant(g, root, 'enable_solo', id); // vive hasta t0 + 16 min
    let blocked = -1;
    for (let i = 0; i < 40 && blocked < 0; i += 1) {
      const r = await bogus();
      if (r.status === 429) blocked = i;
      else expect(r.status, `intento ${i}`).toBe(403);
    }
    expect(blocked, 'los fallos 403 agotan el cupo (30)').toBe(29);
    const limited = await enableSolo(g, root, id, { grantId: valid, version });
    expect(problem(limited)).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    setNow(g, addMs(GOV_NOW, 15 * MIN + 1000)); // el primer intento sale de la ventana; el grant (5 min) sigue vigente
    expect((await enableSolo(g, root, id, { grantId: valid, version })).status).toBe(200);
  });

  it('[G-1] execute_solo: con el cupo agotado el grant válido responde 429 y no se quema', async () => {
    g = await bootGov();
    expect((await putPersonId(g, g.root, g.root.adminId, PID_24)).status).toBe(200);
    const id = await openDispute(g);
    const version = (await getSolo(g, g.root, id)).version;
    const valid = await grant(g, g.root, 'execute_solo', id);
    for (let i = 0; i < 30; i += 1) expect((await executeSolo(g, g.root, id, { grantId: 'grant-inexistente', version })).status).toBe(403);
    expect(problem(await executeSolo(g, g.root, id, { grantId: valid, version }))).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    setNow(g, addMs(GOV_NOW, 4 * MIN + 59_000)); // dentro de la vida del grant, el cupo sigue agotado: sigue 429 (no 403 por grant consumido)
    expect((await executeSolo(g, g.root, id, { grantId: valid, version })).status).toBe(429);
  });
});

describe('G-2 el motivo del umbral de ausencia se recorta y normaliza', () => {
  const put = async (h: Gov, body: unknown) => {
    const list = await h.call(h.root, 'GET', PATHS.parameters);
    const etag = (list.json as { items: Array<{ key: string; etag: string }> }).items.find((i) => i.key === ABSENCE_KEY)!.etag;
    return h.call(h.root, 'PUT', PATHS.parameter(ABSENCE_KEY), body, { headers: { 'if-match': etag } });
  };
  it('[G-2] bajar con motivo de solo espacios o blancos Unicode es 422; con texto rodeado de espacios se guarda recortado', async () => {
    g = await bootGov();
    expect((await put(g, { value: 60 })).status).toBe(200);
    for (const reason of ['   ', '\t\n ', '  ']) {
      const r = await put(g, { value: 40, reason });
      expect(problem(r), JSON.stringify(reason)).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    }
    expect((await put(g, { value: 40, reason: '  Ajuste  ' })).status).toBe(200);
    const audit = JSON.stringify(g.api.db.prepare("SELECT metadata FROM admin_audit_entries WHERE action = 'ADMIN_PARAMETER_UPDATE'").all());
    expect(audit).toContain('\\"reason\\":\\"Ajuste\\"');
  });
});
