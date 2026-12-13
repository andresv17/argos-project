import { afterEach, describe, expect, it } from 'vitest';
import { SendNovedadesNoticeUseCase } from '../../../src/application/use-cases/novedades-notice.ts';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { canonicalState } from '../../fixtures/application-harness.ts';
import { createApi, type Api } from './api-harness.ts';

/**
 * T3768/T3769 sobre SQLite (023, Bloque F, R5, [GH:#76]; email-transactional 0.1.3, email-subscriptions 0.1.0 y admin-parameters 1.16.0 APPROVED): aviso manual de Novedades de un SUPER_ADMIN a los suscritos a NOVEDADES.
 * Solo suscritos con cuenta ACTIVE y correo principal verificado, sin direcciones suprimidas (alcance MARKETING, M-R4-02 y C-2), con tope de destinatarios, una vez por version y cabecera de baja RFC 8058.
 * REQ-INV23-028, REQ-INV23-022, INV-023-013, EDGE-023-026.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const NOW = '2026-12-11T15:00:00.000Z';
const SUPER = { adminId: '00000000-0000-4000-8000-0000000000a1', role: 'SUPER_ADMIN' } as const;
const BODY = { version: '1.4.0', headline: 'Fotos mas grandes y recordatorios por correo', confirm: true };
const setParam = (a: Api, key: string, value: string): void => {
  a.db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at) VALUES (?, ?, 'prueba', '2026-11-20T00:00:00.000Z') ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, value);
};
const codeOf = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise;
    return 'OK';
  } catch (error) {
    return (error as { code?: string }).code ?? `OTHER:${String(error)}`;
  }
};

interface Boot {
  a: Api;
  sender: MemoryEmailSender;
  ids: string[];
  use: SendNovedadesNoticeUseCase;
}
/** Crea `count` cuentas con correo verificado y suscripcion activa (ids ordenables). */
async function boot(options: { count?: number; suppress?: (address: string, scope?: string) => boolean; links?: boolean; scopes?: Array<string | undefined> } = {}): Promise<Boot> {
  const sender = new MemoryEmailSender();
  const a = await createApi(canonicalState(), {
    email: {
      sender,
      publicBaseUrl: 'https://tipi.pet',
      ...(options.suppress === undefined ? {} : { suppression: { isSuppressed: async (address: string, scope?: 'MARKETING' | 'ALL') => (options.scopes?.push(scope), options.suppress!(address, scope)) } }),
      ...(options.links === false ? {} : { unsubscribe: { linkFor: () => null, linkForList: (userId: string, list: string) => ({ pageUrl: `https://tipi.pet/baja-correo#token=${list}.${userId}`, oneClickUrl: `https://tipi.pet/api/email/unsubscribe?token=${list}.${userId}` }) } }),
      ...(options.links === false ? {} : { requireUnsubscribe: true }),
    },
  });
  api = a;
  a.clock.setClock(NOW.slice(0, 10), NOW);
  const count = options.count ?? 3;
  const ids: string[] = [];
  for (let i = 1; i <= count; i += 1) {
    const id = `d000000${i}-0000-4000-8000-00000000000${i}`;
    await a.deps.uow.runInTransaction(async (r) => {
      const template = (await r.users.findByUsername('andres'))!;
      await r.users.insert({ ...template, id, username: `lector${i}`, email: `lector${i}@ejemplo.com`, emailVerifiedAt: '2026-11-01T00:00:00.000Z' });
    });
    await a.deps.uow.runInTransaction((r) => r.emailSubscriptions.set(id, 'NOVEDADES', true, 'ACCOUNT', '2026-11-02T00:00:00.000Z'));
    ids.push(id);
  }
  return { a, sender, ids, use: new SendNovedadesNoticeUseCase(a.deps) };
}

describe('T3768 envio a los suscritos [REQ-INV23-028, REQ-INV23-022]', () => {
  it('un SUPER_ADMIN envia el aviso SOLO a los suscritos: contenido de la plantilla, cabecera de baja RFC 8058 y pie de baja de la lista', async () => {
    const { a, sender, ids, use } = await boot({ count: 3 });
    // un usuario existente NO suscrito (Andres de la fixture) no recibe nada
    a.db.prepare("UPDATE users SET email = 'andres@ejemplo.com', email_verified_at = '2026-11-01T00:00:00.000Z' WHERE username = 'andres'").run();
    expect(await use.execute(SUPER, BODY)).toEqual({ sent: 3, cap: 500, capReached: false, failed: 0 });
    expect(sender.sent.map((m) => m.to).sort()).toEqual(['lector1@ejemplo.com', 'lector2@ejemplo.com', 'lector3@ejemplo.com']);
    const mail = sender.sent.find((m) => m.to === 'lector2@ejemplo.com')!;
    expect(mail.category).toBe('LIST');
    expect(mail.subject).toBe('Novedades de Tipi: versión 1.4.0');
    expect(mail.text).toContain('Hola, lector2.');
    expect(mail.text).toContain('Fotos mas grandes y recordatorios por correo. Conoce todo lo que cambió en la versión 1.4.0.');
    expect(mail.text).toContain('https://tipi.pet/novedades');
    expect(mail.text).toContain(`Darte de baja: https://tipi.pet/baja-correo#token=NOVEDADES.${ids[1]}`);
    expect(mail.headers).toEqual({ 'List-Unsubscribe': `<https://tipi.pet/api/email/unsubscribe?token=NOVEDADES.${ids[1]}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' });
    expect(`${mail.subject}${mail.text}${mail.html}`).not.toMatch(/ejemplo\.com|argos|microchip/i); // ni la direccion ni datos de mascotas
    expect(a.db.prepare("SELECT COUNT(*) FROM admin_audit_entries WHERE action = 'ADMIN_NEWS_NOTICE_SENT' AND object_ref = 'news:1.4.0'").pluck().get()).toBe(1);
  });

  it('elegibilidad: baja de la lista, cuenta que no esta ACTIVE, correo sin verificar o sin correo no reciben; la suscripcion no se toca ni se inventa consentimiento', async () => {
    const { a, sender, ids, use } = await boot({ count: 5 });
    await a.deps.uow.runInTransaction((r) => r.emailSubscriptions.set(ids[0]!, 'NOVEDADES', false, 'UNSUBSCRIBE_LINK', '2026-12-01T00:00:00.000Z')); // de baja
    a.db.prepare("UPDATE users SET account_status = 'PENDING', decided_at = NULL WHERE id = ?").run(ids[1]); // cuenta no activa
    a.db.prepare('UPDATE users SET email_verified_at = NULL WHERE id = ?').run(ids[2]); // correo sin verificar
    a.db.prepare('UPDATE users SET email = NULL WHERE id = ?').run(ids[3]); // sin correo principal
    const consentBefore = a.db.prepare('SELECT user_id, subscribed, consent_at, updated_at FROM email_subscriptions ORDER BY user_id').all();
    expect((await use.execute(SUPER, BODY)).sent).toBe(1);
    expect(sender.sent.map((m) => m.to)).toEqual(['lector5@ejemplo.com']);
    expect(a.db.prepare('SELECT user_id, subscribed, consent_at, updated_at FROM email_subscriptions ORDER BY user_id').all()).toEqual(consentBefore);
    expect(a.db.prepare('SELECT COUNT(*) FROM email_subscriptions').pluck().get()).toBe(5); // no se crean filas para los no suscritos
  });

  it('supresion con alcance MARKETING (rebote duro o queja) bloquea al suprimido y no se reserva su envio', async () => {
    const scopes: Array<string | undefined> = [];
    const { a, sender, use } = await boot({ count: 3, suppress: (address) => address === 'lector2@ejemplo.com', scopes });
    expect((await use.execute(SUPER, BODY)).sent).toBe(2);
    expect(sender.sent.map((m) => m.to).sort()).toEqual(['lector1@ejemplo.com', 'lector3@ejemplo.com']);
    expect(new Set(scopes)).toEqual(new Set(['MARKETING']));
    expect(a.db.prepare("SELECT COUNT(*) FROM notification_email_dispatch WHERE dedupe_key = 'NEWS_PUBLISHED:1.4.0'").pluck().get()).toBe(2);
  });
});

describe('T3768 tope de destinatarios y una vez por version [REQ-INV23-028]', () => {
  it('el tope (email.novedades.max_recipients_per_send) corta el envio; repetir la misma version continua con los que faltan y nunca duplica', async () => {
    const { a, sender, use } = await boot({ count: 5 });
    setParam(a, 'email.novedades.max_recipients_per_send', '2');
    expect(await use.execute(SUPER, BODY)).toEqual({ sent: 2, cap: 2, capReached: true, failed: 0 });
    expect(sender.sent.map((m) => m.to)).toEqual(['lector1@ejemplo.com', 'lector2@ejemplo.com']);
    expect((await use.execute(SUPER, BODY)).sent).toBe(2);
    expect((await use.execute(SUPER, BODY)).sent).toBe(1);
    expect(await use.execute(SUPER, BODY)).toEqual({ sent: 0, cap: 2, capReached: false, failed: 0 });
    expect(sender.sent.map((m) => m.to)).toEqual(['lector1', 'lector2', 'lector3', 'lector4', 'lector5'].map((n) => `${n}@ejemplo.com`));
    // otra version vuelve a avisar a los mismos suscritos
    expect((await use.execute(SUPER, { ...BODY, version: '1.5.0' })).sent).toBe(2);
  });

  it('el tope por defecto es 500 y un valor fuera de rango o ilegible cae al defecto', async () => {
    const { a, use } = await boot({ count: 1 });
    for (const bad of ['0', '5001', 'abc', '-3']) {
      setParam(a, 'email.novedades.max_recipients_per_send', bad);
      expect((await use.execute(SUPER, { ...BODY, version: `9.${bad.length}.${Math.abs(Number(bad)) || 0}` })).cap, bad).toBe(500);
    }
  });

  it('un fallo del proveedor no reintenta ni frena a los demas: cuenta como fallido y queda reservado', async () => {
    const { a, sender, use } = await boot({ count: 3 });
    sender.failNext = true;
    expect(await use.execute(SUPER, BODY)).toEqual({ sent: 2, cap: 500, capReached: false, failed: 1 });
    expect(a.db.prepare("SELECT COUNT(*) FROM notification_email_dispatch WHERE dedupe_key = 'NEWS_PUBLISHED:1.4.0'").pluck().get()).toBe(3);
    expect((await use.execute(SUPER, BODY)).sent).toBe(0); // sin reintento automatico
  });

  it('M-01: si el modo pasa a PAUSED a mitad del envio se corta con 503 antes de agotar a los suscritos; los ya enviados quedan reservados', async () => {
    const { a, sender, use } = await boot({ count: 5 });
    const original = sender.send.bind(sender);
    sender.send = async (message) => {
      await original(message);
      if (sender.sent.length === 2) setParam(a, 'email.sending_mode', 'PAUSED');
    };
    expect(await codeOf(use.execute(SUPER, BODY))).toBe('ERR-INV23-SENDING-PAUSED');
    expect(sender.sent).toHaveLength(2);
    expect(a.db.prepare("SELECT COUNT(*) FROM notification_email_dispatch WHERE dedupe_key = 'NEWS_PUBLISHED:1.4.0'").pluck().get()).toBe(2);
    setParam(a, 'email.sending_mode', 'ALL');
    expect((await use.execute(SUPER, BODY)).sent).toBe(3); // continua sin duplicar
  });

  it('M-04: si el escaneo se corta por su limite y aun quedan suscritos, capReached es true', async () => {
    const { a, use } = await boot({ count: 1 });
    setParam(a, 'email.novedades.max_recipients_per_send', '100'); // 100 x 10 < 2000: rige el piso de escaneo
    for (let i = 0; i < 2100; i += 1) {
      const id = `e${String(i).padStart(7, '0')}-0000-4000-8000-000000000000`;
      await a.deps.uow.runInTransaction(async (r) => {
        const template = (await r.users.findByUsername('andres'))!;
        await r.users.insert({ ...template, id, username: `sinverificar${i}`, email: `sv${i}@ejemplo.com` });
        await r.emailSubscriptions.set(id, 'NOVEDADES', true, 'ACCOUNT', '2026-11-02T00:00:00.000Z');
      });
    }
    const result = await use.execute(SUPER, BODY);
    expect(result.capReached).toBe(true);
    expect(result.sent).toBe(1);
  }, 60000);
});

describe('T3768 compuertas del envio [REQ-INV23-028]', () => {
  it('solo SUPER_ADMIN: OPERATOR y SUPPORT reciben 403 de rol y no sale nada', async () => {
    const { sender, use } = await boot({ count: 2 });
    for (const role of ['OPERATOR', 'SUPPORT', 'USER']) expect(await codeOf(use.execute({ adminId: '00000000-0000-4000-8000-0000000000a2', role }, BODY)), role).toBe('ERR-ADM11-ROLE-NOT-AUTHORIZED');
    expect(sender.sent).toHaveLength(0);
  });

  it('cuerpo cerrado: version y titulo validos y confirm:true; propiedades extra, version malformada o sin confirmacion se rechazan', async () => {
    const { sender, use } = await boot({ count: 1 });
    expect(await codeOf(use.execute(SUPER, { ...BODY, confirm: false }))).toBe('ERR-ADM23-CONFIRM-REQUIRED');
    expect(await codeOf(use.execute(SUPER, { version: BODY.version, headline: BODY.headline }))).toBe('ERR-ADM23-CONFIRM-REQUIRED');
    for (const body of [null, [], { ...BODY, extra: 1 }, { ...BODY, version: '1.4' }, { ...BODY, version: '1.4.0\nBcc: a@b.c' }, { ...BODY, headline: '' }, { ...BODY, headline: 'x'.repeat(121) }, { ...BODY, headline: 7 }]) {
      expect(await codeOf(use.execute(SUPER, body)), JSON.stringify(body)).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    }
    expect(sender.sent).toHaveLength(0);
  });

  it('modo de envio CRITICAL_ONLY o PAUSED (o email.sending_paused) y correo desconectado: 503 ERR-INV23-SENDING-PAUSED y no sale nada', async () => {
    const { a, sender, use } = await boot({ count: 2 });
    for (const mode of ['CRITICAL_ONLY', 'PAUSED']) {
      setParam(a, 'email.sending_mode', mode);
      expect(await codeOf(use.execute(SUPER, BODY)), mode).toBe('ERR-INV23-SENDING-PAUSED');
    }
    setParam(a, 'email.sending_mode', 'ALL');
    setParam(a, 'email.sending_paused', 'true');
    expect(await codeOf(use.execute(SUPER, BODY))).toBe('ERR-INV23-SENDING-PAUSED');
    expect(sender.sent).toHaveLength(0);
    const off = await createApi(canonicalState(), {});
    try {
      expect(await codeOf(new SendNovedadesNoticeUseCase(off.deps).execute(SUPER, BODY))).toBe('ERR-INV23-SENDING-PAUSED');
    } finally {
      await off.close();
    }
  });

  it('con requireUnsubscribe y sin enlace de baja de lista el aviso NO sale (falla cerrado antes de reservar)', async () => {
    const sender = new MemoryEmailSender();
    const a = await createApi(canonicalState(), { email: { sender, publicBaseUrl: 'https://tipi.pet', unsubscribe: { linkFor: () => null }, requireUnsubscribe: true } });
    api = a;
    a.clock.setClock(NOW.slice(0, 10), NOW);
    a.db.prepare("UPDATE users SET email = 'andres@ejemplo.com', email_verified_at = '2026-11-01T00:00:00.000Z' WHERE username = 'andres'").run();
    const id = a.db.prepare("SELECT id FROM users WHERE username = 'andres'").pluck().get() as string;
    await a.deps.uow.runInTransaction((r) => r.emailSubscriptions.set(id, 'NOVEDADES', true, 'ACCOUNT', '2026-11-02T00:00:00.000Z'));
    expect((await new SendNovedadesNoticeUseCase(a.deps).execute(SUPER, BODY)).sent).toBe(0);
    expect([sender.sent.length, a.db.prepare('SELECT COUNT(*) FROM notification_email_dispatch').pluck().get()]).toEqual([0, 0]);
  });
});
