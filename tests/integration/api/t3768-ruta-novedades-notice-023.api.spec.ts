import { afterEach, describe, expect, it } from 'vitest';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { addAdmin, bootGov, problem, type Gov } from '../../fixtures/admin-governance-015.ts';

/**
 * T3768 ruta HTTP (023, R5; admin-novedades-notice 0.1.0 APPROVED, M-05): `POST /api/admin/email/novedades-notice`, solo SUPER_ADMIN, sin step-up, cuerpo `{ version, headline, confirm }`;
 * 200 `{ sent, cap, capReached, failed }`, 400 ERR-ADM23-CONFIRM-REQUIRED, 403 de rol, 422 de cuerpo, 503 ERR-INV23-SENDING-PAUSED; auditoria sin dato personal.
 *
 * @implements REQ-INV23-028, REQ-INV23-022
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});
const PATH = '/api/admin/email/novedades-notice';
const BODY = { version: '1.4.0', headline: 'Fotos mas grandes', confirm: true };

async function setup(connected = true): Promise<{ h: Gov; sender: MemoryEmailSender; op: Awaited<ReturnType<typeof addAdmin>> }> {
  g = await bootGov();
  const op = await addAdmin(g, 'OPERATOR', 'oper');
  const sender = new MemoryEmailSender();
  if (connected) {
    (g.api.deps as unknown as { email: unknown }).email = {
      sender,
      publicBaseUrl: 'https://tipi.pet',
      unsubscribe: { linkFor: () => null, linkForList: (userId: string, list: string) => ({ pageUrl: `https://tipi.pet/baja-correo#token=${list}.${userId}`, oneClickUrl: `https://tipi.pet/api/email/unsubscribe?token=${list}.${userId}` }) },
      requireUnsubscribe: true,
    };
  }
  const id = (g.api.db.prepare("SELECT id FROM users WHERE username = 'maria.v'").get() as { id: string }).id;
  g.api.db.prepare("UPDATE users SET email = 'maria@ejemplo.com', email_verified_at = '2026-11-01T00:00:00.000Z' WHERE id = ?").run(id);
  await g.api.deps.uow.runInTransaction((r) => r.emailSubscriptions.set(id, 'NOVEDADES', true, 'ACCOUNT', '2026-11-02T00:00:00.000Z'));
  return { h: g, sender, op };
}

describe('T3768 ruta POST /api/admin/email/novedades-notice [REQ-INV23-028]', () => {
  it('SUPER_ADMIN: 200 con los cuatro conteos y sin direcciones; envia a los suscritos y audita ADMIN_NEWS_NOTICE_SENT sin dato personal', async () => {
    const { h, sender } = await setup();
    const r = await h.call(h.root, 'POST', PATH, BODY);
    expect([r.status, r.json]).toEqual([200, { sent: 1, cap: 500, capReached: false, failed: 0 }]);
    expect(sender.sent).toHaveLength(1);
    const rows = h.api.db.prepare("SELECT * FROM admin_audit_entries WHERE action = 'ADMIN_NEWS_NOTICE_SENT'").all() as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(1);
    const dump = JSON.stringify(rows);
    for (const secret of ['maria@ejemplo.com', 'maria.v', 'Fotos mas grandes']) expect(dump).not.toContain(secret);
    expect(JSON.stringify(r.json)).not.toContain('maria');
    // repetir la misma version no duplica
    expect((await h.call(h.root, 'POST', PATH, BODY)).json).toEqual({ sent: 0, cap: 500, capReached: false, failed: 0 });
    expect(sender.sent).toHaveLength(1);
  });

  it('un OPERATOR recibe 403 ERR-ADM11-ROLE-NOT-AUTHORIZED; sin sesion, el 404 uniforme; no sale nada', async () => {
    const { h, sender, op } = await setup();
    expect(problem(await h.call(op, 'POST', PATH, BODY))).toEqual({ status: 403, code: 'ERR-ADM11-ROLE-NOT-AUTHORIZED' });
    expect((await h.call(null, 'POST', PATH, BODY)).status).toBe(404);
    expect(sender.sent).toHaveLength(0);
  });

  it('sin confirm o confirm:false con cuerpo valido: 400 ERR-ADM23-CONFIRM-REQUIRED; cuerpo invalido: 422; sin envio ni auditoria', async () => {
    const { h, sender } = await setup();
    const { confirm: _omit, ...noConfirm } = BODY;
    expect(problem(await h.call(h.root, 'POST', PATH, noConfirm))).toEqual({ status: 400, code: 'ERR-ADM23-CONFIRM-REQUIRED' });
    expect(problem(await h.call(h.root, 'POST', PATH, { ...BODY, confirm: false }))).toEqual({ status: 400, code: 'ERR-ADM23-CONFIRM-REQUIRED' });
    expect(problem(await h.call(h.root, 'POST', PATH, { ...BODY, version: '1.4' })).status).toBe(422);
    expect(problem(await h.call(h.root, 'POST', PATH, { ...BODY, headline: '   ' })).status).toBe(422);
    expect(problem(await h.call(h.root, 'POST', PATH, { ...BODY, extra: 1 })).status).toBe(422);
    expect(problem(await h.call(h.root, 'POST', PATH, [BODY])).status).toBe(422);
    expect(sender.sent).toHaveLength(0);
    expect((h.api.db.prepare("SELECT COUNT(*) AS n FROM admin_audit_entries WHERE action = 'ADMIN_NEWS_NOTICE_SENT'").get() as { n: number }).n).toBe(0);
  });

  it('503 ERR-INV23-SENDING-PAUSED con el correo desconectado o con la pausa activa; no se envia ni se audita', async () => {
    const { h: off } = await setup(false);
    expect(problem(await off.call(off.root, 'POST', PATH, BODY))).toEqual({ status: 503, code: 'ERR-INV23-SENDING-PAUSED' });
    await g?.api.close();
    const { h, sender } = await setup();
    h.api.db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at) VALUES ('email.sending_mode', 'PAUSED', 'prueba', '2026-11-20T00:00:00.000Z')").run();
    expect(problem(await h.call(h.root, 'POST', PATH, BODY))).toEqual({ status: 503, code: 'ERR-INV23-SENDING-PAUSED' });
    expect(sender.sent).toHaveLength(0);
    expect((h.api.db.prepare("SELECT COUNT(*) AS n FROM admin_audit_entries WHERE action = 'ADMIN_NEWS_NOTICE_SENT'").get() as { n: number }).n).toBe(0);
  });
});
