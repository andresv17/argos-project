import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  EMAIL_PREF_NO_EMAIL,
  EMAIL_PREF_UNVERIFIED,
  EMAIL_TOPIC_ROWS,
  NotificationEmailPreferencesView,
  saveEmailTopic,
  type NotificationEmailPreferencesViewProps,
} from '../../../src/presentation/web/components/NotificationEmailPreferences.tsx';
import { createNotificationEmailPreferencesApi, type EmailStatus, type EmailTopic, type NotificationEmailPreferences, type NotificationEmailPreferencesApi } from '../../../src/presentation/web/notifications-api.ts';

/**
 * T3754 (023, Bloque F, R3, [GH:#76]; prototipo aprobado `claude/prototipos-023-r3/`): «Preferencias de correo» en Mi cuenta. Vista pura con `renderToStaticMarkup` (patron del repo) y guardado puro con la API inyectada.
 * Cinco temas sin ACTIVITY, interruptores deshabilitados con aviso si el correo no esta verificado, PUT parcial, reversion si falla. REQ-INV23-018, EDGE-023-026.
 */
const DEFAULT_TOPICS: Record<EmailTopic, boolean> = { QR_CONTACT_LEFT: true, QR_SCANNED: false, ACTION_REQUIRED: false, HEALTH_REMINDERS: false, CAREGIVER: false };
const prefs = (emailStatus: EmailStatus = 'VERIFIED', topics: Partial<Record<EmailTopic, boolean>> = {}): NotificationEmailPreferences => ({ emailStatus, topics: { ...DEFAULT_TOPICS, ...topics } });
const view = (over: Partial<NotificationEmailPreferencesViewProps> = {}): string =>
  renderToStaticMarkup(h(NotificationEmailPreferencesView, { preferences: prefs(), loadFailed: false, states: {}, failedTopic: null, onToggle: () => undefined, onRetry: () => undefined, ...over }));
const switchesOf = (html: string): string[] => html.match(/<button[^>]*role="switch"[^>]*>/g) ?? [];

describe('T3754 vista [REQ-INV23-018]', () => {
  it('REQ-INV23-018: muestra cinco interruptores (sin ACTIVITY) con nombre accesible, valor efectivo y la insignia solo en QR_CONTACT_LEFT', () => {
    const html = view();
    const switches = switchesOf(html);
    expect(switches).toHaveLength(5);
    expect(html).not.toMatch(/ACTIVITY|Actividad/);
    expect(switches[0]).toContain('aria-checked="true"');
    for (const sw of switches.slice(1)) expect(sw).toContain('aria-checked="false"');
    for (const sw of switches) expect(sw).not.toContain('disabled');
    for (const row of EMAIL_TOPIC_ROWS) expect(html).toContain(row.label);
    expect(html.match(/Activado por defecto/g)).toHaveLength(1);
    expect(html).toContain('Son correos adicionales a los avisos dentro de la app');
    expect(html).not.toMatch(/Reenviar confirmaci/i); // decision 3b de Neo: sin reenviar confirmacion en 023
  });

  it('con correo SIN verificar los interruptores se ven pero estan deshabilitados y el aviso explica por que', () => {
    const html = view({ preferences: prefs('UNVERIFIED') });
    for (const sw of switchesOf(html)) expect(sw).toContain('disabled');
    expect(html).toContain(EMAIL_PREF_UNVERIFIED);
    expect(html).not.toContain('Ir a Mi cuenta');
  });

  it('sin correo principal: interruptores deshabilitados, aviso y enlace a Mi cuenta', () => {
    const html = view({ preferences: prefs('NO_PRIMARY_EMAIL') });
    for (const sw of switchesOf(html)) expect(sw).toContain('disabled');
    expect(html).toContain(EMAIL_PREF_NO_EMAIL);
    expect(html).toContain('href="/cuenta?tab=datos"');
  });

  it('cargando: aria-busy y ningun interruptor; GET fallido: mensaje con Reintentar y ningun interruptor (no supone activo)', () => {
    const loading = view({ preferences: null });
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain('Cargando tus preferencias de correo');
    expect(switchesOf(loading)).toHaveLength(0);
    const failed = view({ preferences: null, loadFailed: true });
    expect(failed).toContain('No pudimos cargar tus preferencias de correo');
    expect(failed).toContain('Reintentar');
    expect(switchesOf(failed)).toHaveLength(0);
  });

  it('error de guardado: alerta con el tema y estado por tema; guardado muestra ✓', () => {
    const html = view({ failedTopic: 'QR_SCANNED', states: { QR_SCANNED: 'error', CAREGIVER: 'saved', ACTION_REQUIRED: 'saving' } });
    expect(html).toContain('No pudimos guardar «Se escaneó el QR de tu mascota». Se mantiene como estaba.');
    expect(html).toContain('role="alert"');
    expect(html).toContain('⚠ No se guardó. Reintenta.');
    expect(html).toContain('✓ Guardado');
    expect(html).toContain('Guardando…');
  });
});

function fakeApi(over: Partial<NotificationEmailPreferencesApi> = {}): NotificationEmailPreferencesApi & { puts: unknown[] } {
  const puts: unknown[] = [];
  return {
    puts,
    get: async () => prefs(),
    put: async (topics) => {
      puts.push(topics);
      return prefs('VERIFIED', topics);
    },
    ...over,
  };
}

describe('T3754 guardado [REQ-INV23-018]', () => {
  it('guarda UN tema con PUT parcial y devuelve lo que respondio el servidor', async () => {
    const api = fakeApi();
    const outcome = await saveEmailTopic({ api, confirmed: prefs(), topic: 'CAREGIVER', next: true });
    expect(api.puts).toEqual([{ CAREGIVER: true }]);
    expect(outcome.ok).toBe(true);
    expect(outcome.preferences.topics.CAREGIVER).toBe(true);
  });

  it('si el PUT falla revierte al ultimo estado confirmado', async () => {
    const confirmed = prefs();
    const outcome = await saveEmailTopic({ api: fakeApi({ put: async () => Promise.reject(new Error('red')) }), confirmed, topic: 'QR_CONTACT_LEFT', next: false });
    expect(outcome).toEqual({ ok: false, preferences: confirmed });
  });

  it('el cliente HTTP usa /api/notifications/email-preferences con X-Argos-Request y el cuerpo { topics } sin correos', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(prefs()), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    const api = createNotificationEmailPreferencesApi(fetchImpl);
    await api.get();
    await api.put({ QR_SCANNED: true });
    expect(calls.map((c) => [c.init.method, c.url])).toEqual([['GET', '/api/notifications/email-preferences'], ['PUT', '/api/notifications/email-preferences']]);
    expect((calls[1]!.init.headers as Record<string, string>)['X-Argos-Request']).toBe('1');
    expect(JSON.parse(String(calls[1]!.init.body))).toEqual({ topics: { QR_SCANNED: true } });
  });
});
