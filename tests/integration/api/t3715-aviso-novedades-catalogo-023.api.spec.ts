import { afterEach, describe, expect, it } from 'vitest';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { NOVEDADES } from '../../../src/domain/novedades/novedades-content.ts';
import { bootGov, problem, type Gov } from '../../fixtures/admin-governance-015.ts';

/**
 * T3715 / B-1 y B-2 (023, Bloque J, [GH:#113]; admin-novedades-notice 0.1.0 APPROVED, sin cambio de contrato): con el catalogo de Novedades inyectado (`deps.novedadesCatalog`, la composicion real le pasa `content/novedades.json`),
 * `POST /api/admin/email/novedades-notice` solo envia una version que EXISTE en el contenido (422 ERR-SCHEMA-VALIDATION-FAILED, como el resto de cuerpos invalidos) y usa el titular de la pagina, no el tecleado.
 * Sin catalogo (deps de pruebas ajenas) el comportamiento de 0.1.0 no cambia.
 *
 * @implements REQ-INV23-028, REQ-NOV23-002
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});
const PATH = '/api/admin/email/novedades-notice';
const CATALOG = [{ version: '1.4.0', headline: 'Titular de la pagina para 1.4.0' }, { version: '1.3.0', headline: 'Titular de la pagina para 1.3.0' }];

async function setup(catalog: typeof CATALOG | undefined): Promise<{ h: Gov; sender: MemoryEmailSender }> {
  g = await bootGov();
  const sender = new MemoryEmailSender();
  const deps = g.api.deps as unknown as { email: unknown; novedadesCatalog?: unknown };
  deps.email = {
    sender,
    publicBaseUrl: 'https://tipi.pet',
    unsubscribe: { linkFor: () => null, linkForList: (userId: string, list: string) => ({ pageUrl: `https://tipi.pet/baja-correo#token=${list}.${userId}`, oneClickUrl: `https://tipi.pet/api/email/unsubscribe?token=${list}.${userId}` }) },
    requireUnsubscribe: true,
  };
  if (catalog !== undefined) deps.novedadesCatalog = catalog;
  const id = (g.api.db.prepare("SELECT id FROM users WHERE username = 'maria.v'").get() as { id: string }).id;
  g.api.db.prepare("UPDATE users SET email = 'maria@ejemplo.com', email_verified_at = '2026-11-01T00:00:00.000Z' WHERE id = ?").run(id);
  await g.api.deps.uow.runInTransaction((r) => r.emailSubscriptions.set(id, 'NOVEDADES', true, 'ACCOUNT', '2026-11-02T00:00:00.000Z'));
  return { h: g, sender };
}
const audits = (h: Gov): number => (h.api.db.prepare("SELECT COUNT(*) AS n FROM admin_audit_entries WHERE action = 'ADMIN_NEWS_NOTICE_SENT'").get() as { n: number }).n;

describe('T3715 aviso de Novedades contra el catalogo [REQ-INV23-028, REQ-NOV23-002]', () => {
  it('B-1: una version que la pagina no muestra da 422, no envia nada y no audita', async () => {
    const { h, sender } = await setup(CATALOG);
    const r = problem(await h.call(h.root, 'POST', PATH, { version: '9.9.9', headline: 'Inventado', confirm: true }));
    expect(r).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    expect(sender.sent).toHaveLength(0);
    expect(audits(h)).toBe(0);
  });
  it('B-2: la version del catalogo sale con el titular de la pagina aunque el cuerpo traiga otro', async () => {
    const { h, sender } = await setup(CATALOG);
    const r = await h.call(h.root, 'POST', PATH, { version: '1.4.0', headline: 'Otro titular tecleado', confirm: true });
    expect([r.status, r.json]).toEqual([200, { sent: 1, cap: 500, capReached: false, failed: 0 }]);
    const mail = JSON.stringify(sender.sent[0]);
    expect(mail).toContain('Titular de la pagina para 1.4.0');
    expect(mail).not.toContain('Otro titular tecleado');
    expect(audits(h)).toBe(1);
  });
  it('el orden de las guardas no cambia: sin confirm sigue siendo 400 y un cuerpo invalido 422 antes de mirar el catalogo', async () => {
    const { h, sender } = await setup(CATALOG);
    expect(problem(await h.call(h.root, 'POST', PATH, { version: '1.4.0', headline: 'x' }))).toEqual({ status: 400, code: 'ERR-ADM23-CONFIRM-REQUIRED' });
    expect(problem(await h.call(h.root, 'POST', PATH, { version: '1.4', headline: 'x', confirm: true })).status).toBe(422);
    expect(sender.sent).toHaveLength(0);
  });
  it('sin catalogo inyectado el contrato 0.1.0 no cambia: la version y el titular del cuerpo mandan', async () => {
    const { h, sender } = await setup(undefined);
    const r = await h.call(h.root, 'POST', PATH, { version: '1.4.0', headline: 'Titular del cuerpo', confirm: true });
    expect(r.status).toBe(200);
    expect(JSON.stringify(sender.sent[0])).toContain('Titular del cuerpo');
  });
  it('la composicion real inyecta el contenido de la pagina (content/novedades.json) y la ultima version existe en el', async () => {
    const { readFileSync } = await import('node:fs');
    const server = readFileSync('src/infrastructure/http/server.ts', 'utf8');
    expect(server).toMatch(/novedadesCatalog:\s*NOVEDADES/);
    expect(NOVEDADES.length).toBeGreaterThan(0);
  });
});
