import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NEWSLETTER_CHECKBOX_LABEL } from '../../../src/presentation/web/pages/AuthPages.tsx';
import { CheckboxField } from '../../../src/presentation/web/components/Field.tsx';
import { NotificationEmailPreferencesView, type NotificationEmailPreferencesViewProps } from '../../../src/presentation/web/components/NotificationEmailPreferences.tsx';
import { UNSUBSCRIBE_TEXT, UnsubscribeView, readUnsubscribeToken } from '../../../src/presentation/web/pages/UnsubscribePage.tsx';
import { createEmailListsApi, EmailListsApiError } from '../../../src/presentation/web/email-lists-api.ts';
import { readFileSync } from 'node:fs';
import { MemoryRouter } from 'react-router-dom';

/**
 * T3764 (023, Bloque F, R4, [GH:#76]; prototipos aprobados `claude/prototipos-023-r4/`): `/baja-correo`, casilla de Novedades del registro y lista «Novedades de Tipi» en Preferencias de correo.
 * Vistas puras con `renderToStaticMarkup` (patron del repo). REQ-INV23-021, REQ-INV23-023, EDGE-023-027.
 */
const TOKEN = `v1.${'a'.repeat(24)}.NOVEDADES.${'b'.repeat(64)}`;
const render = (view: Parameters<typeof UnsubscribeView>[0]['view']): string => renderToStaticMarkup(h(MemoryRouter, null, h(UnsubscribeView, { view, onConfirm: () => undefined })));

describe('T3764 /baja-correo [REQ-INV23-023, EDGE-023-027]', () => {
  it('EDGE-023-027, REQ-INV23-023: lee el token solo del fragmento y solo si tiene forma de token de baja', () => {
    expect(readUnsubscribeToken(`#token=${TOKEN}`)).toBe(TOKEN);
    for (const bad of ['', '#', '#token=', '#token=corto', '#token=%3Cscript%3E' + 'x'.repeat(30)]) expect(readUnsubscribeToken(bad)).toBeNull();
  });

  it('antes de confirmar muestra el NOMBRE del tema (no el codigo), el boton «Confirmar baja» y que abrir el enlace no da de baja; sin correo ni nombre', () => {
    for (const [topic, name] of [['NOVEDADES', 'Novedades de Tipi'], ['QR_CONTACT_LEFT', 'Alguien dejó un mensaje sobre tu mascota'], ['HEALTH_REMINDERS', 'Recordatorios de salud']] as const) {
      const html = render({ kind: 'ask', topic, busy: false, failed: false });
      expect(html).toContain(`<strong>${name}</strong>`);
      expect(html).not.toContain(topic === 'NOVEDADES' ? 'QR_CONTACT_LEFT' : `>${topic}<`);
      expect(html).toContain(UNSUBSCRIBE_TEXT.confirm);
      expect(html).toContain('Abrir este enlace no te da de baja');
      expect(html).not.toMatch(/@|ana_ruiz/);
    }
  });

  it('cargando: boton deshabilitado y texto «Dando de baja…»; fallo de conexion: aviso y «Reintentar» (idempotente)', () => {
    const busy = render({ kind: 'ask', topic: 'NOVEDADES', busy: true, failed: false });
    expect(busy).toContain('disabled');
    expect(busy).toContain(UNSUBSCRIBE_TEXT.busyButton);
    const failed = render({ kind: 'ask', topic: 'NOVEDADES', busy: false, failed: true });
    expect(failed).toContain(UNSUBSCRIBE_TEXT.failed);
    expect(failed).toContain(UNSUBSCRIBE_TEXT.retry);
  });

  it('exito: mismo texto para cualquier tema, sin repetir tema, correo ni nombre, con salida a Mi cuenta; invalido: un solo mensaje', () => {
    const done = render({ kind: 'done' });
    expect(done).toContain('Listo: ya no recibirás este tipo de correos');
    expect(done).toContain('Tu baja quedó registrada.');
    expect(done).toContain('href="/cuenta?tab=preferencias"');
    expect(done).not.toContain('Novedades de Tipi');
    const invalid = render({ kind: 'invalid' });
    expect(invalid).toContain('No pudimos usar este enlace');
    expect(invalid).toContain('El enlace no es válido o está incompleto.');
    expect(render({ kind: 'unreachable' })).toContain(UNSUBSCRIBE_TEXT.failed);
  });

  it('el cliente publico lleva el token SOLO en el cuerpo JSON (nunca en la URL), sin sesion; 404 y red se distinguen por estado', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const answer = (status: number, body?: unknown) => (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    expect(await createEmailListsApi(answer(200, { topic: 'QR_SCANNED' })).validateUnsubscribe(TOKEN)).toBe('QR_SCANNED');
    await createEmailListsApi(answer(204)).unsubscribe(TOKEN);
    expect(calls.map((c) => [c.init.method, c.url])).toEqual([['POST', '/api/email/unsubscribe/validate'], ['POST', '/api/email/unsubscribe']]);
    for (const c of calls) {
      expect(c.url).not.toContain(TOKEN);
      expect(JSON.parse(String(c.init.body))).toEqual({ token: TOKEN });
    }
    await expect(createEmailListsApi(answer(404, { code: 'ERR-EML23-UNSUBSCRIBE-INVALID' })).unsubscribe(TOKEN)).rejects.toMatchObject({ status: 404, code: 'ERR-EML23-UNSUBSCRIBE-INVALID' });
    await expect(createEmailListsApi((async () => { throw new Error('red'); }) as unknown as typeof fetch).unsubscribe(TOKEN)).rejects.toBeInstanceOf(EmailListsApiError);
  });

  it('el cliente de Mi cuenta usa GET y PUT { lists: { NOVEDADES } } con X-Argos-Request', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ lists: { NOVEDADES: true } }), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    const api = createEmailListsApi(fetchImpl);
    await api.getSubscriptions();
    await api.putSubscriptions(true);
    expect(calls.map((c) => [c.init.method, c.url])).toEqual([['GET', '/api/account/email-subscriptions'], ['PUT', '/api/account/email-subscriptions']]);
    expect((calls[1]!.init.headers as Record<string, string>)['X-Argos-Request']).toBe('1');
    expect(JSON.parse(String(calls[1]!.init.body))).toEqual({ lists: { NOVEDADES: true } });
  });
});

describe('T3764 casilla de Novedades del registro [REQ-INV23-021]', () => {
  it('texto exacto de REQ-INV23-021 (sin ayuda, REQ-UXC24-011); la casilla nace sin marcar y solo viaja newsletterOptIn: true', () => {
    expect(NEWSLETTER_CHECKBOX_LABEL).toBe('Quiero recibir las novedades de Tipi');
    const source = readFileSync(new URL('../../../src/presentation/web/pages/AuthPages.tsx', import.meta.url), 'utf8');
    expect(source).toContain('const [newsletter, setNewsletter] = useState(false);');
    expect(source).toContain("...(newsletter ? { newsletterOptIn: true } : {})");
    expect(source).not.toMatch(/newsletterOptIn:\s*false/);
  });
  it('[REQ-UXC24-011] [EDGE-024-039] sin texto de ayuda: la constante no existe y el input no emite aria-describedby', () => {
    const source = readFileSync(new URL('../../../src/presentation/web/pages/AuthPages.tsx', import.meta.url), 'utf8');
    expect(source).not.toContain('NEWSLETTER_CHECKBOX_HINT');
    expect(source).not.toContain('Te escribiremos desde');
    const html = renderToStaticMarkup(h(CheckboxField, { id: 'register-newsletterOptIn', label: NEWSLETTER_CHECKBOX_LABEL, name: 'newsletterOptIn', checked: false, onChange: () => undefined, errors: {} }));
    expect(html).not.toContain('aria-describedby');
    expect(html).not.toContain('register-newsletterOptIn-hint');
    const withError = renderToStaticMarkup(h(CheckboxField, { id: 'x', label: 'l', name: 'n', checked: false, onChange: () => undefined, errors: { n: 'mal' } }));
    expect(withError).toContain('aria-describedby="x-error"');
  });
});

describe('T3764 «Lista de correo» en Preferencias de correo [REQ-INV23-021]', () => {
  const topics = { QR_CONTACT_LEFT: true, QR_SCANNED: false, ACTION_REQUIRED: false, HEALTH_REMINDERS: false, CAREGIVER: false };
  const view = (over: Partial<NotificationEmailPreferencesViewProps> = {}): string =>
    renderToStaticMarkup(h(NotificationEmailPreferencesView, { preferences: { emailStatus: 'VERIFIED', topics }, loadFailed: false, states: {}, failedTopic: null, onToggle: () => undefined, onRetry: () => undefined, ...over }));
  const switches = (html: string): string[] => html.match(/<button[^>]*role="switch"[^>]*>/g) ?? [];

  it('muestra el grupo «Lista de correo» con «Novedades de Tipi» apagada por defecto y el grupo «Avisos por correo» con los cinco temas', () => {
    const html = view({ novedades: { on: false, state: 'idle' } });
    expect(html).toContain('Lista de correo');
    expect(html).toContain('Avisos por correo');
    expect(html).toContain('Novedades de Tipi');
    const all = switches(html);
    expect(all).toHaveLength(6);
    expect(all[0]).toContain('aria-checked="false"');
    expect(all[0]).toContain('email-NOVEDADES-l');
  });

  it('sin la lista (aun no cargada) no hay grupo; con correo sin verificar la lista tambien queda deshabilitada; error de guardado la nombra', () => {
    expect(view()).not.toContain('Lista de correo');
    const blocked = view({ preferences: { emailStatus: 'UNVERIFIED', topics }, novedades: { on: true, state: 'idle' } });
    for (const sw of switches(blocked)) expect(sw).toContain('disabled');
    const failed = view({ novedades: { on: false, state: 'error' }, failedList: true });
    expect(failed).toContain('No pudimos guardar «Novedades de Tipi». Se mantiene como estaba.');
    expect(failed).toContain('⚠ No se guardó. Reintenta.');
  });
});
