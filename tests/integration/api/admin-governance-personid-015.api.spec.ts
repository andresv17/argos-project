import { afterEach, describe, expect, it } from 'vitest';
import { PATHS, PID_23, PID_24, PID_24_B, PID_8, PID_8_B, addAdmin, auditDump, bootGov, demoteAdmin, grant, openDispute, problem, putPersonId, type Gov } from '../../fixtures/admin-governance-015.ts';

/**
 * T2073 (Feature 015, Bloque F, GH #91; PRUEBAS ROJAS hasta T2075; `/keymaker`): gestión del `person_id` por `PUT /api/admin/administrators/{adminId}/person-id`, `GET /api/admin/administrators/persons` y
 * `POST /api/admin/governance/step-up` (contrato `admin-governance.openapi.yaml` 0.3.0). Rojas por ruta ausente (404 uniforme). Cubre REQ-ADM15-002, INV-ADM15-004, INV-ADM15-006, TRI-F-17, TRI-F-18, TRI-F-25, TRI-F-20,
 * EDGE-015-050, EDGE-015-052, EDGE-015-054, M-1 (valor completo UNA sola vez), M-4 (forma canónica), RD-01, RD-03, RD-04, RD-05, RD-14.
 *
 * @implements REQ-ADM15-002, INV-ADM15-004, INV-ADM15-006, TRI-F-17, TRI-F-18, TRI-F-20, TRI-F-25, RD-01, RD-03, RD-04, RD-05, RD-14
 * Cubre SC-015-033, SC-015-034, SC-015-043, SC-015-044
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});

const ELLIPSIS = '…';
interface PersonView {
  adminId: string;
  hasPersonId: boolean;
  personIdMasked: string | null;
}

describe('T2073 asignar person_id: respuesta y visibilidad (M-1, INV-ADM15-006, RD-02, RD-05)', () => {
  it('[SC-015-034] [M-1] el PUT del raíz devuelve el valor completo UNA sola vez con la forma cerrada y no-store; el estado queda guardado como se escribió', async () => {
    g = await bootGov();
    const r = await putPersonId(g, g.root, g.root.adminId, PID_24);
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(Object.keys(r.json as object).sort()).toEqual(['adminId', 'hasPersonId', 'personId', 'personIdMasked']);
    expect(r.json).toEqual({ adminId: g.root.adminId, hasPersonId: true, personId: PID_24, personIdMasked: `${PID_24.slice(0, 3)}${ELLIPSIS}${PID_24.slice(-3)}` });
    expect(g.api.db.prepare('SELECT person_id AS p FROM admin_identities WHERE admin_id = ?').get(g.root.adminId)).toEqual({ p: PID_24 });
  });

  it('[M-1][RD-02] ninguna lectura posterior devuelve el valor completo: listAdministratorPersons va SIEMPRE enmascarado y con la forma cerrada', async () => {
    g = await bootGov();
    const second = await addAdmin(g, 'ROOT', 'segundo');
    expect((await putPersonId(g, g.root, g.root.adminId, PID_24)).status).toBe(200);
    expect((await putPersonId(g, g.root, second.adminId, PID_8)).status).toBe(200);
    const r = await g.call(g.root, 'GET', PATHS.persons);
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const items = r.json as PersonView[];
    expect(items.map((i) => Object.keys(i).sort())).toEqual([['adminId', 'hasPersonId', 'personIdMasked'], ['adminId', 'hasPersonId', 'personIdMasked']]);
    const byId = new Map(items.map((i) => [i.adminId, i]));
    expect(byId.get(g.root.adminId)).toEqual({ adminId: g.root.adminId, hasPersonId: true, personIdMasked: `${PID_24.slice(0, 3)}${ELLIPSIS}${PID_24.slice(-3)}` });
    expect(byId.get(second.adminId)).toEqual({ adminId: second.adminId, hasPersonId: true, personIdMasked: null }); // 8 caracteres: ningún fragmento
    expect(r.text).not.toContain(PID_24);
    expect(r.text).not.toContain(PID_8);
  });

  it('[TRI-F-25] longitudes 8, 23, 24 y 64: máscara solo desde 24; el valor completo no aparece en la lectura, la auditoría ni los logs', async () => {
    g = await bootGov();
    const long = 'Lg1_'.repeat(16); // 64
    for (const [value, masked] of [[PID_8, null], [PID_23, null], [PID_24, `${PID_24.slice(0, 3)}${ELLIPSIS}${PID_24.slice(-3)}`], [long, `${long.slice(0, 3)}${ELLIPSIS}${long.slice(-3)}`]] as const) {
      const done = await putPersonId(g, g.root, g.root.adminId, value, 'Cambio de prueba');
      expect(done.status, value).toBe(200);
      const view = ((await g.call(g.root, 'GET', PATHS.persons)).json as PersonView[]).find((i) => i.adminId === g!.root.adminId)!;
      expect(view.personIdMasked, `${value.length}`).toBe(masked);
    }
    const everything = `${auditDump(g)}\n${g.logs.join('\n')}`;
    for (const value of [PID_8, PID_23, PID_24, long]) expect(everything).not.toContain(value);
  });

  it('[TRI-F-25][RD-03] valor < 24: ningún fragmento (ni 3 primeros ni 3 últimos) en la auditoría ni en los logs; el valor anterior también va enmascarado al cambiar', async () => {
    g = await bootGov();
    expect((await putPersonId(g, g.root, g.root.adminId, PID_8)).status).toBe(200);
    expect((await putPersonId(g, g.root, g.root.adminId, PID_8_B, 'Corrección de asignación')).status).toBe(200);
    const everything = `${auditDump(g)}\n${g.logs.join('\n')}`;
    for (const value of [PID_8, PID_8_B]) {
      expect(everything).not.toContain(value.slice(0, 3));
      expect(everything).not.toContain(value.slice(-3));
    }
    expect(auditDump(g)).toMatch(/PERSON_ID/);
  });

  it('[RD-03][TRI-F-25] valor de 24 caracteres: la auditoría solo contiene abc…xyz (nunca el valor completo, tampoco el anterior)', async () => {
    g = await bootGov();
    expect((await putPersonId(g, g.root, g.root.adminId, PID_24)).status).toBe(200);
    expect((await putPersonId(g, g.root, g.root.adminId, PID_24_B, 'Cambio por rotación')).status).toBe(200);
    const audit = auditDump(g);
    expect(audit).not.toContain(PID_24);
    expect(audit).not.toContain(PID_24_B);
    expect(audit).toContain(`${PID_24.slice(0, 3)}${ELLIPSIS}${PID_24.slice(-3)}`);
    expect(audit).toContain(`${PID_24_B.slice(0, 3)}${ELLIPSIS}${PID_24_B.slice(-3)}`);
  });

  it('[RD-01] las respuestas de personas no llevan nombre, correo, IP ni agente de usuario', async () => {
    g = await bootGov();
    expect((await putPersonId(g, g.root, g.root.adminId, PID_24)).status).toBe(200);
    const text = (await g.call(g.root, 'GET', PATHS.persons)).text;
    expect(text).not.toMatch(/@|email|ip|userAgent|name/i);
  });
});

describe('T2073 formato, motivo y generación (TRI-F-17, EDGE-015-052, RD-05)', () => {
  it.each(['a'.repeat(7), 'a'.repeat(65), 'persona 0001', 'persona.0001', 'persona/0001', 'personaá_0001', '', 12345678, null])(
    '[TRI-F-17] el person_id %j es 422 ERR-SCHEMA-VALIDATION-FAILED y el 422 no repite el valor',
    async (bad) => {
      g = await bootGov();
      expect((await putPersonId(g, g.root, g.root.adminId, PID_24)).status).toBe(200); // control positivo
      const r = await putPersonId(g, g.root, g.root.adminId, bad as string, 'Intento inválido');
      expect(problem(r)).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
      if (typeof bad === 'string' && bad.length > 0) expect(r.text).not.toContain(bad);
      expect(g.api.db.prepare('SELECT person_id AS p FROM admin_identities WHERE admin_id = ?').get(g.root.adminId)).toEqual({ p: PID_24 });
    },
  );

  it('[EDGE-015-052] primera asignación sin motivo; cambiar un valor existente EXIGE motivo (1..500): sin reason, nulo, vacío o de 501 -> 422 sin cambiar', async () => {
    g = await bootGov();
    expect((await putPersonId(g, g.root, g.root.adminId, PID_24)).status).toBe(200);
    for (const reason of [undefined, null, '', 'x'.repeat(501)]) {
      const stepUp = await grant(g, g.root, 'set_person_id', g.root.adminId);
      const r = await g.call(g.root, 'PUT', PATHS.personId(g.root.adminId), { personId: PID_24_B, stepUpGrantId: stepUp, ...(reason === undefined ? {} : { reason }) });
      expect(r.status, String(reason).slice(0, 10)).toBe(422);
      expect(g.api.db.prepare('SELECT person_id AS p FROM admin_identities WHERE admin_id = ?').get(g.root.adminId)).toEqual({ p: PID_24 });
    }
    expect((await putPersonId(g, g.root, g.root.adminId, PID_24_B, 'Rotación acordada')).status).toBe(200);
  });

  it('[TRI-F-17] el motivo no se registra en logs ni vuelve en la respuesta ni en la lectura', async () => {
    g = await bootGov();
    const secret = 'Motivo-con-nombre-Maria-Gomez-5521';
    expect((await putPersonId(g, g.root, g.root.adminId, PID_24)).status).toBe(200);
    const r = await putPersonId(g, g.root, g.root.adminId, PID_24_B, secret);
    expect(r.status).toBe(200);
    expect(r.text).not.toContain(secret);
    expect((await g.call(g.root, 'GET', PATHS.persons)).text).not.toContain(secret);
    expect(g.logs.join('\n')).not.toContain(secret);
  });

  it('[TRI-F-17] el cuerpo cerrado rechaza campos extra (adminId, role, root, personIdMasked) con 422', async () => {
    g = await bootGov();
    expect((await putPersonId(g, g.root, g.root.adminId, PID_24)).status).toBe(200);
    for (const extra of [{ adminId: g.root.adminId }, { role: 'SUPER_ADMIN' }, { root: true }, { personIdMasked: 'abc…xyz' }]) {
      const stepUp = await grant(g, g.root, 'set_person_id', g.root.adminId);
      const r = await g.call(g.root, 'PUT', PATHS.personId(g.root.adminId), { personId: PID_24_B, stepUpGrantId: stepUp, reason: 'Rotación', ...extra });
      expect(r.status, JSON.stringify(extra)).toBe(422);
    }
    expect(g.api.db.prepare('SELECT person_id AS p FROM admin_identities WHERE admin_id = ?').get(g.root.adminId)).toEqual({ p: PID_24 });
  });
});

describe('T2073 unicidad canónica sin oráculo (TRI-F-18, M-4, EDGE-015-050)', () => {
  it('[SC-015-035][EDGE-015-034][ERR-ADM15-PERSON-ID-TAKEN] [TRI-F-18] asignar el person_id de OTRO administrador activo es 409 ERR-ADM15-PERSON-ID-TAKEN; el cuerpo no contiene el valor ni al poseedor', async () => {
    g = await bootGov();
    const second = await addAdmin(g, 'ROOT', 'segundo');
    expect((await putPersonId(g, second, second.adminId, PID_24_B)).status).toBe(200); // control positivo: la asignación válida funciona
    const r = await putPersonId(g, g.root, g.root.adminId, PID_24_B);
    expect(problem(r)).toEqual({ status: 409, code: 'ERR-ADM15-PERSON-ID-TAKEN' });
    expect(r.text).not.toContain(PID_24_B);
    expect(r.text).not.toContain(second.adminId);
    expect(r.text).not.toContain(second.email);
  });

  it('[M-4][EDGE-015-050] la colisión solo por mayúsculas es la MISMA 409 (código, cabeceras y cuerpo idénticos a la colisión exacta, salvo fecha)', async () => {
    g = await bootGov();
    const second = await addAdmin(g, 'ROOT', 'segundo');
    expect((await putPersonId(g, second, second.adminId, 'AbC12345')).status).toBe(200);
    const exact = await putPersonId(g, g.root, g.root.adminId, 'AbC12345');
    const lower = await putPersonId(g, g.root, g.root.adminId, 'abc12345');
    const upper = await putPersonId(g, g.root, g.root.adminId, 'ABC12345');
    const strip = (r: { status: number; text: string; headers: Record<string, unknown> }) => ({ status: r.status, text: r.text, headers: { ...r.headers, date: undefined, 'content-length': undefined } });
    expect(lower.status).toBe(409);
    expect(upper.status).toBe(409);
    expect(strip(lower)).toEqual(strip(exact));
    expect(strip(upper)).toEqual(strip(exact));
  });

  it('[TRI-F-18] independiente de quién posee el valor: propio (mismo valor otra vez) y de otro activo dan la misma forma de respuesta 409 o el mismo código de catálogo', async () => {
    g = await bootGov();
    const second = await addAdmin(g, 'ROOT', 'segundo');
    expect((await putPersonId(g, second, second.adminId, PID_24_B)).status).toBe(200);
    expect((await putPersonId(g, g.root, g.root.adminId, PID_24)).status).toBe(200);
    const ofOther = await putPersonId(g, g.root, g.root.adminId, PID_24_B, 'Intento ajeno');
    const own = await putPersonId(g, g.root, g.root.adminId, PID_24, 'Mismo valor propio');
    expect(problem(ofOther)).toEqual({ status: 409, code: 'ERR-ADM15-PERSON-ID-TAKEN' });
    expect(problem(own)).toEqual({ status: 409, code: 'ERR-ADM15-PERSON-ID-TAKEN' });
    expect(Object.keys(ofOther.json as object).sort()).toEqual(Object.keys(own.json as object).sort());
    expect((ofOther.json as { instance?: string }).instance).toBe((own.json as { instance?: string }).instance);
  });

  it('[RD-14][EDGE-015-050] el person_id de un administrador DESACTIVADO no se usa para el control dual y no figura como activo en el conteo', async () => {
    g = await bootGov();
    const second = await addAdmin(g, 'ROOT', 'segundo');
    expect((await putPersonId(g, g.root, g.root.adminId, PID_24)).status).toBe(200);
    expect((await putPersonId(g, second, second.adminId, PID_24_B)).status).toBe(200);
    const id = await openDispute(g);
    const dual = await g.call(g.root, 'GET', PATHS.solo(id));
    expect(dual.status).toBe(200);
    expect(dual.json).toMatchObject({ activeAdminsWithPersonId: 2, dualControlRequired: true });
    demoteAdmin(g, second, 'DISABLED');
    const single = await g.call(g.root, 'GET', PATHS.solo(id));
    expect(single.json).toMatchObject({ activeAdminsWithPersonId: 1, dualControlRequired: false });
  });
});

describe('T2073 raíz sin person_id: indicador (EDGE-015-054, TRI-F-16)', () => {
  it('[EDGE-015-054] el raíz sin person_id ve hasPersonId = false y el arbitraje solitario le queda bloqueado con el indicador, sin revelar el person_id de otros', async () => {
    g = await bootGov();
    const second = await addAdmin(g, 'ROOT', 'segundo');
    expect((await putPersonId(g, second, second.adminId, PID_24_B)).status).toBe(200);
    const list = (await g.call(g.root, 'GET', PATHS.persons)).json as PersonView[];
    expect(list.find((i) => i.adminId === g!.root.adminId)).toEqual({ adminId: g.root.adminId, hasPersonId: false, personIdMasked: null });
    const id = await openDispute(g);
    const view = await g.call(g.root, 'GET', PATHS.solo(id));
    expect(view.status).toBe(200);
    expect(view.text).not.toContain(PID_24_B);
    const stepUp = await grant(g, g.root, 'enable_solo', id);
    const enable = await g.call(g.root, 'POST', PATHS.solo(id), { reason: 'Sin person_id propio', outcome: 'REJECT', stepUpGrantId: stepUp, expectedVersion: (view.json as { version: number }).version });
    expect(problem(enable)).toEqual({ status: 409, code: 'ERR-ADM15-SOLO-NOT-AVAILABLE' });
    expect(enable.text).not.toContain(PID_24_B);
  });
});

describe('T2073 las copias seudónimas congeladas no se reescriben (TRI-F-20, EDGE-015-052, RD-04)', () => {
  it('[TRI-F-20] cambiar un person_id NO modifica resolved_by_person_id ni second_approver_person_id de expedientes ya decididos', async () => {
    g = await bootGov();
    expect((await putPersonId(g, g.root, g.root.adminId, PID_24)).status).toBe(200);
    const id = await openDispute(g);
    g.api.db.prepare('UPDATE owner_requests SET resolved_by_person_id = ?, second_approver_person_id = ? WHERE id = ?').run(PID_24, PID_24_B, id);
    expect((await putPersonId(g, g.root, g.root.adminId, PID_8, 'Cambio posterior a la decisión')).status).toBe(200);
    expect(g.api.db.prepare('SELECT resolved_by_person_id AS a, second_approver_person_id AS b FROM owner_requests WHERE id = ?').get(id)).toEqual({ a: PID_24, b: PID_24_B });
  });

  it('[RD-04] la copia completa *_person_id de owner_requests no llega a OPERATOR ni SUPPORT por la lectura de disputas', async () => {
    g = await bootGov();
    const operator = await addAdmin(g, 'OPERATOR', 'operador');
    expect((await putPersonId(g, g.root, g.root.adminId, PID_24)).status).toBe(200);
    const id = await openDispute(g);
    g.api.db.prepare('UPDATE owner_requests SET resolved_by_person_id = ?, second_approver_person_id = ? WHERE id = ?').run(PID_24, PID_24_B, id);
    const queue = await g.call(operator, 'GET', '/api/admin/disputes');
    const file = await g.call(operator, 'GET', `/api/admin/disputes/${id}`);
    expect(queue.status).toBe(200);
    expect(file.status).toBe(200);
    for (const text of [queue.text, file.text]) {
      expect(text).not.toContain(PID_24);
      expect(text).not.toContain(PID_24_B);
      expect(text).not.toMatch(/resolved_?[bB]y_?[pP]erson|second_?[aA]pprover_?[pP]erson|personId/);
    }
  });
});
