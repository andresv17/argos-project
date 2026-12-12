import { describe, expect, it, vi } from 'vitest';
import { EmailSendError } from '../../../src/application/ports/email-sender.port.ts';
import { buildInvitationEmail, invitationLink } from '../../../src/domain/invitations/email-invitation-template.ts';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { NullEmailSender } from '../../../src/infrastructure/adapters/null-email-sender.adapter.ts';
import { RESEND_ENDPOINT, ResendEmailSender } from '../../../src/infrastructure/adapters/resend-email-sender.adapter.ts';
import { loadEmailConfig } from '../../../src/infrastructure/config/email-config.ts';

/** T3625 (023, Bloque F): puerto de correo, adaptadores, plantilla y configuracion. REQ-INV23-001, REQ-INV23-004, REQ-INV23-010, NFR-023-003. */
const MESSAGE = { to: 'lucia@ejemplo.com', subject: 'Asunto', text: 'texto', html: '<p>html</p>' };

describe('T3625 adaptadores de prueba', () => {
  it('REQ-INV23-001: memoria captura el mensaje y puede fallar una vez; nulo lo descarta', async () => {
    const memory = new MemoryEmailSender();
    await memory.send(MESSAGE);
    expect(memory.sent).toEqual([MESSAGE]);
    memory.failNext = true;
    await expect(memory.send(MESSAGE)).rejects.toBeInstanceOf(EmailSendError);
    await expect(new NullEmailSender().send(MESSAGE)).resolves.toBeUndefined();
  });
});

describe('T3625 plantilla [REQ-INV23-004]', () => {
  const content = buildInvitationEmail({ inviterDisplayName: 'Mara <b>', inviterUsername: 'mara.v', publicBaseUrl: 'https://tipi.pet/', token: 'tok_en-1', ttlDays: 7 });
  it('REQ-INV23-004: dice quien invita, lleva /register#invite= y no menciona mascotas ni datos clinicos', () => {
    expect(content.subject).toBe('Mara <b> te invita a unirte a Tipi');
    expect(content.text).toContain('https://tipi.pet/register#invite=tok_en-1');
    expect(content.text).toContain('(@mara.v)');
    expect(content.html).not.toContain('<b>');
    expect(content.html).toContain('Mara &lt;b&gt;');
    expect(`${content.text}${content.html}`).not.toMatch(/vacuna|diagn|manada|co-propiet/i);
  });
  it('B.3: presenta Tipi como «la plataforma de seguimiento y bienestar para las mascotas del hogar» (texto y HTML)', () => {
    expect(content.text).toContain('la plataforma de seguimiento y bienestar para las mascotas del hogar.');
    expect(content.html).toContain('la plataforma de seguimiento y bienestar para las mascotas del hogar.');
    expect(`${content.text}${content.html}`).not.toContain('la app para cuidar');
  });
  it('el asunto no admite saltos de linea (sin inyeccion de cabeceras)', () => {
    const injected = buildInvitationEmail({ inviterDisplayName: 'A\r\nBcc: x@y.z', inviterUsername: 'u', publicBaseUrl: 'https://tipi.pet', token: 't', ttlDays: 7 });
    expect(injected.subject).not.toMatch(/[\r\n]/);
  });
  it('invitationLink no duplica la barra final', () => expect(invitationLink('https://tipi.pet///', 'abc')).toBe('https://tipi.pet/register#invite=abc'));
});

describe('T3625 adaptador HTTP de Resend con fetch simulado [NFR-023-003]', () => {
  it('POST a api.resend.com/emails con Bearer y cuerpo JSON', async () => {
    const fetchMock = vi.fn(async () => new Response('{"id":"x"}', { status: 200 }));
    await new ResendEmailSender({ apiKey: 'clave-de-prueba', from: 'Tipi <invitaciones@tipi.pet>', fetch: fetchMock as unknown as typeof fetch }).send(MESSAGE);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(RESEND_ENDPOINT);
    expect(RESEND_ENDPOINT).toBe('https://api.resend.com/emails');
    expect((init.headers as Record<string, string>)['authorization']).toBe('Bearer clave-de-prueba');
    expect(JSON.parse(String(init.body))).toEqual({ from: 'Tipi <invitaciones@tipi.pet>', to: ['lucia@ejemplo.com'], subject: 'Asunto', text: 'texto', html: '<p>html</p>' });
  });
  it('un rechazo 4xx/5xx o un fallo de red lanzan EmailSendError sin correo, cuerpo ni clave', async () => {
    const rejected = new ResendEmailSender({ apiKey: 'clave-de-prueba', from: 'a@b.co', fetch: (async () => new Response('lucia@ejemplo.com invalido', { status: 422 })) as unknown as typeof fetch });
    const error = (await rejected.send(MESSAGE).catch((e: unknown) => e)) as EmailSendError;
    expect([error.reason, error.providerStatus]).toEqual(['PROVIDER_REJECTED', 422]);
    expect(error.message).not.toMatch(/lucia|clave/);
    const down = new ResendEmailSender({ apiKey: 'clave-de-prueba', from: 'a@b.co', fetch: (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch });
    expect(((await down.send(MESSAGE).catch((e: unknown) => e)) as EmailSendError).reason).toBe('NETWORK');
  });
  it('sin clave o remitente no se construye', () => {
    expect(() => new ResendEmailSender({ apiKey: '', from: 'a@b.co' })).toThrow(/apiKey/);
  });
});

describe('T3625 configuracion fail-closed [REQ-INV23-011]', () => {
  it('REQ-INV23-011: sin EMAIL_DRIVER = null (correo desconectado, avisado por la composicion)', () => expect(loadEmailConfig({})).toBeNull());
  it('resend completo carga; sin clave o sin remitente lanza', () => {
    expect(loadEmailConfig({ EMAIL_DRIVER: 'resend', RESEND_API_KEY: 'clave-de-prueba', EMAIL_FROM: 'Tipi <invitaciones@tipi.pet>' })).toEqual({ driver: 'resend', apiKey: 'clave-de-prueba', from: 'Tipi <invitaciones@tipi.pet>' });
    expect(() => loadEmailConfig({ EMAIL_DRIVER: 'resend', EMAIL_FROM: 'a@b.co' })).toThrow(/RESEND_API_KEY/);
    expect(() => loadEmailConfig({ EMAIL_DRIVER: 'resend', RESEND_API_KEY: 'clave-de-prueba' })).toThrow(/EMAIL_FROM/);
  });
  it('null y memory no son drivers de runtime y el error no filtra el valor', () => {
    for (const driver of ['null', 'memory', 'smtp']) expect(() => loadEmailConfig({ EMAIL_DRIVER: driver })).toThrow(/inválido/);
    expect(() => loadEmailConfig({ EMAIL_DRIVER: 'resend', RESEND_API_KEY: 'secreto-super-largo', EMAIL_FROM: 'malo' })).toThrow(/^(?!.*secreto).*$/s);
  });
});
