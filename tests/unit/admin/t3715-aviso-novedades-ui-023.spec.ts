/**
 * T3715 / B-3 (Feature 023, Bloque J, [GH:#113]; contrato `admin-novedades-notice` 0.1.0 APPROVED sin cambios; REQ-INV23-028): bloque minimo en `/admin → Parámetros → Correo de Tipi` para enviar el aviso de una version publicada.
 * Solo `SUPER_ADMIN`, titular tomado del contenido de la pagina, confirmacion obligatoria, solo conteos en el resultado.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NovedadEntry } from '../../../src/domain/novedades/novedades.ts';
import { NovedadesNoticeView, NOTICE_TEXT, noticeMessage } from '../../../src/presentation/admin/NovedadesNoticeBlock.tsx';
import { parseNoticeResult, sendNovedadesNotice } from '../../../src/presentation/admin/novedades-notice-api.ts';

const entry = (version: string, headline: string): NovedadEntry => ({ version, date: '2026-12-09', headline, summary: 's', sections: [{ heading: 'h', items: ['i'] }] });
const ENTRIES = [entry('1.4.0', 'Titular nuevo'), entry('1.3.0', 'Titular anterior')];
const view = (over: Partial<Parameters<typeof NovedadesNoticeView>[0]> = {}): string =>
  renderToStaticMarkup(h(NovedadesNoticeView, { entries: ENTRIES, version: '1.4.0', confirmed: false, busy: false, message: null, onVersion: () => undefined, onConfirmed: () => undefined, onSend: () => undefined, ...over }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('T3715 B-3 vista del bloque', () => {
  it('SC-023-010: muestra la version elegida, su titular del contenido y la confirmacion; el boton nace deshabilitado', () => {
    const html = view();
    expect(html).toContain('Titular nuevo');
    expect(html).toContain('<option value="1.4.0" selected');
    expect(html).toContain('<option value="1.3.0"');
    expect(html).toContain(NOTICE_TEXT.confirm);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Enviar aviso<\/button>/);
    expect(html).not.toMatch(/<input[^>]*type="(text|email)"/); // el titular no se teclea (B-2)
  });
  it('con la confirmacion marcada el boton se habilita; ocupado muestra «Enviando…»', () => {
    expect(view({ confirmed: true })).not.toMatch(/<button[^>]*disabled=""/);
    expect(view({ confirmed: true, busy: true })).toContain(NOTICE_TEXT.sending);
    expect(view({ confirmed: true, version: '1.3.0' })).toContain('Titular anterior');
  });
  it('sin versiones publicadas solo dice que no hay y no ofrece enviar', () => {
    const html = view({ entries: [] });
    expect(html).toContain(NOTICE_TEXT.empty);
    expect(html).not.toContain('<button');
  });
});

describe('T3715 B-3 mensajes de resultado (solo conteos, sin datos personales)', () => {
  it('exito, parcial por tope, fallos y errores explicados', () => {
    expect(noticeMessage({ kind: 'OK', value: { sent: 1, cap: 500, capReached: false, failed: 0 } })).toEqual({ variant: 'success', text: 'Aviso enviado a 1 persona.' });
    expect(noticeMessage({ kind: 'OK', value: { sent: 500, cap: 500, capReached: true, failed: 0 } }).variant).toBe('warning');
    expect(noticeMessage({ kind: 'OK', value: { sent: 3, cap: 500, capReached: false, failed: 2 } }).text).toContain('2 no se pudieron enviar');
    expect(noticeMessage({ kind: 'PAUSED' }).text).toBe(NOTICE_TEXT.paused);
    expect(noticeMessage({ kind: 'NOT_PUBLISHED' }).variant).toBe('error');
    expect(noticeMessage({ kind: 'FORBIDDEN' }).text).toBe(NOTICE_TEXT.forbidden);
    expect(noticeMessage({ kind: 'FAILED' }).text).toBe(NOTICE_TEXT.failed);
  });
});

describe('T3715 B-3 cliente del endpoint (contrato 0.1.0 intacto)', () => {
  const respond = (status: number, body: unknown = {}): ReturnType<typeof vi.fn> => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };
  it('envia exactamente {version, headline, confirm:true} con X-Argos-Request y cookie del mismo origen', async () => {
    const fetchMock = respond(200, { sent: 2, cap: 500, capReached: false, failed: 0 });
    const outcome = await sendNovedadesNotice({ version: '1.4.0', headline: 'Titular nuevo' });
    expect(outcome).toEqual({ kind: 'OK', value: { sent: 2, cap: 500, capReached: false, failed: 0 } });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/admin/email/novedades-notice');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    expect((init.headers as Record<string, string>)['X-Argos-Request']).toBe('1');
    expect(JSON.parse(init.body as string)).toEqual({ version: '1.4.0', headline: 'Titular nuevo', confirm: true });
  });
  it('traduce 404, 403, 422, 503 y fallos de red sin lanzar', async () => {
    for (const [status, kind] of [[404, 'SESSION_LOST'], [403, 'FORBIDDEN'], [422, 'NOT_PUBLISHED'], [503, 'PAUSED'], [500, 'FAILED']] as const) {
      respond(status);
      expect((await sendNovedadesNotice({ version: '1.4.0', headline: 'x' })).kind, String(status)).toBe(kind);
    }
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('red'))));
    expect((await sendNovedadesNotice({ version: '1.4.0', headline: 'x' })).kind).toBe('FAILED');
    respond(200, { sent: 'x' });
    expect((await sendNovedadesNotice({ version: '1.4.0', headline: 'x' })).kind).toBe('FAILED');
  });
  it('la respuesta se reduce a los cuatro conteos', () => {
    expect(parseNoticeResult({ sent: 1, cap: 2, capReached: true, failed: 0, correo: 'a@b.c' })).toEqual({ sent: 1, cap: 2, capReached: true, failed: 0 });
    expect(parseNoticeResult(null)).toBeNull();
  });
});

describe('T3715 B-3 cableado: solo SUPER_ADMIN y dentro de «Correo de Tipi»', () => {
  it('ParametersPanel monta el bloque con canSeeAdministrators como hijo de la tarjeta, al final del subbloque', () => {
    const panel = readFileSync('src/presentation/admin/ParametersPanel.tsx', 'utf8');
    expect(panel).toMatch(/<EmailParametersCard [\s\S]*?>\{canSeeAdministrators\(self\) \? <NovedadesNoticeBlock onSessionLost=\{onSessionLost\} \/> : null\}<\/EmailParametersCard>/);
    const card = readFileSync('src/presentation/admin/EmailParametersPanel.tsx', 'utf8');
    expect(card).toMatch(/\{children\}\s*<\/div>\s*\);\s*\}/);
    expect(card).not.toMatch(/<Disclosure/);
    expect(card).toMatch(/<h5 className=\{ROW_TITLE\}>\{EMAIL_BLOCK_TITLE\}<\/h5>/);
  });
  it('el bloque no importa nada del portal web ni lee almacenamiento', () => {
    const src = readFileSync('src/presentation/admin/NovedadesNoticeBlock.tsx', 'utf8') + readFileSync('src/presentation/admin/novedades-notice-api.ts', 'utf8');
    expect(src).not.toMatch(/presentation\/web|localStorage|sessionStorage|dangerouslySetInnerHTML/);
  });
});
