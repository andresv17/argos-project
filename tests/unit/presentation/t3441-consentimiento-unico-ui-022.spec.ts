/**
 * T3441 / T3438 (022, Bloque I, E1): UI del consentimiento ÚNICO de IA (aviso `ai-1` de `ai-notice-unified.md`), casilla del alta, «Mi perfil › Inteligencia artificial», banner para usuarios existentes y cliente HTTP.
 * Render estático (sin red) y `fetch` simulado. El texto es el APROBADO como diseño; lo marcado PENDIENTE /sati no se prueba por su copia.
 *
 * @implements REQ-IAD22-016, REQ-IAD22-018, REQ-IAD22-021, REQ-IAD22-022, REQ-IAD22-023, EDGE-022-020, EDGE-022-021, SC-022-012, INV-022-012
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { createAiConsentApi } from '../../../src/presentation/web/ai-consent-api.ts';
import * as V from '../../../src/presentation/web/ai-consent-view.ts';
import { AiConsentProfileView, type AiConsentProfileViewProps } from '../../../src/presentation/web/components/AiConsentProfile.tsx';
import { AiNoticePanel } from '../../../src/presentation/web/components/AiNoticePanel.tsx';
import { AiConsentField } from '../../../src/presentation/web/pages/AuthPages.tsx';
import { ChooseUsernameView as ChooseView } from '../../../src/presentation/web/pages/ChooseUsernamePage.tsx';

const noop = (): void => undefined;
const CONSENT = { purpose: 'AI' as const, noticeVersion: 'ai-1', granted: true, grantedAt: '2026-12-09T10:00:00.000Z', effective: { SCENES: true, ASSISTANT: true, SUGGESTIONS: true }, historyMaxTurns: 10, historyRetentionDays: 30 };
const profile = (over: Partial<AiConsentProfileViewProps> = {}): string =>
  renderToStaticMarkup(h(MemoryRouter, null, h(AiConsentProfileView, { consent: CONSENT, loadFailed: false, showNotice: false, confirmWithdraw: false, busy: false, error: null, onShowNotice: noop, onCloseNotice: noop, onAccept: noop, onAskWithdraw: noop, onConfirmWithdraw: noop, onCancelWithdraw: noop, ...over })));

describe('T3441 aviso unico ai-1 (copia de ai-notice-unified.md §1)', () => {
  it('version ai-1 y los parrafos del aviso: tres funciones, que sale a Google, historial guardado en servidor con N y D, sugerencias, copias, entrenamiento, registros, region, veterinario, opcional', () => {
    expect(V.AI_NOTICE_VERSION).toBe('ai-1');
    const text = V.aiNoticeParagraphs().map((p) => `${p.lead ?? ''} ${p.text}`).join('\n');
    for (const piece of ['Escenas, el Asistente IA y las Sugerencias', 'Qué sale hacia Google.', 'hasta 10 mensajes o 30 días, lo que se cumpla primero', 'Se guardan en Tipi, no en tu navegador.', 'durante 12 meses', 'hasta 14 días después de ese borrado', 'historial de cambios de hasta 6 horas', 'Entrenamiento.', 'Registros del proveedor.', 'Estados Unidos (Ohio)', 'orientativas', 'Mi perfil › Inteligencia artificial']) expect(text).toContain(piece);
    expect(text).not.toContain('no guarda tus preguntas');
    expect(text).not.toMatch(/\[[ND]\]/);
  });
  it('N y D se sustituyen por los valores vigentes cuando se conocen', () => {
    expect(V.aiNoticeParagraphs(5, 7).map((p) => p.text).join(' ')).toContain('hasta 5 mensajes o 7 días');
  });
  it('[orden de Neo a] los ultimos N y D leidos del servidor rigen en todos los avisos (perfil, banner, Sugerencias); un valor invalido se ignora', () => {
    try {
      V.setAiNoticeLimits({ turns: 4, days: 12 });
      expect(renderToStaticMarkup(h(AiNoticePanel, { idPrefix: 'x', busy: false, error: null, onAccept: noop }))).toContain('hasta 4 mensajes o 12 días');
      V.setAiNoticeLimits({ turns: 0, days: 12 });
      V.setAiNoticeLimits({ turns: 4, days: 1.5 });
      expect(V.currentAiNoticeLimits()).toEqual({ turns: 4, days: 12 });
    } finally {
      V.resetAiNoticeLimits();
    }
    expect(V.currentAiNoticeLimits()).toEqual({ turns: V.AI_NOTICE_DEFAULT_TURNS, days: V.AI_NOTICE_DEFAULT_DAYS });
  });
  it('el panel muestra el aviso, «Acepto», los enlaces legales y la marca de pendiente de revision juridica', () => {
    const html = renderToStaticMarkup(h(AiNoticePanel, { idPrefix: 'x', busy: false, error: null, onAccept: noop }));
    expect(html).toContain('Funciones de inteligencia artificial de Tipi');
    expect(html).toContain('>Acepto<');
    expect(html).toContain('href="/terminos"');
    expect(html).toContain('Pendiente de revisión jurídica');
    expect(renderToStaticMarkup(h(AiNoticePanel, { idPrefix: 'x', busy: false, error: 'No hemos podido', onAccept: noop }))).toContain('No hemos podido');
  });
});

describe('T3441 casilla UNICA del alta [REQ-IAD22-021, EDGE-022-021]', () => {
  it('nunca premarcada, con el texto de §2 y «Ver aviso»; separada de la casilla de Terminos', () => {
    const html = renderToStaticMarkup(h(AiConsentField, { id: 'ai', checked: false, onChange: noop }));
    expect(html).toContain('Acepto activar las funciones de IA de Tipi (Escenas, Asistente y Sugerencias) (opcional)');
    expect(html).toContain('Ver aviso');
    expect(html).not.toMatch(/checked/);
    expect(html).not.toContain('required');
  });
  it('registerAiFields: solo viaja cuando esta marcada, con la version vigente; sin marcar no envia nada (no bloquea)', () => {
    expect(V.registerAiFields(true)).toEqual({ aiConsentAccepted: true, aiNoticeVersion: 'ai-1' });
    expect(V.registerAiFields(false)).toEqual({});
  });
  it('el primer acceso con Google (elegir usuario) tambien muestra la casilla, sin marcar', () => {
    const html = renderToStaticMarkup(h(MemoryRouter, null, h(ChooseView, { values: { username: '' }, errors: {}, message: null, restart: false, busy: false, onChange: noop, onSubmit: noop })));
    expect(html).toContain('Acepto activar las funciones de IA de Tipi');
    expect(html).toContain('Los campos marcados con * son obligatorios.');
  });
});

describe('T3441 «Mi perfil › Inteligencia artificial» [REQ-IAD22-022, REQ-IAD22-023]', () => {
  it('activas: estado con la fecha, «Retirar mi consentimiento» y enlace de plazos; sin «Activar»', () => {
    const html = profile();
    expect(html).toContain('Inteligencia artificial');
    expect(html).toContain('Funciones de IA activas desde el 2026-12-09.');
    expect(html).toContain('Retirar mi consentimiento');
    expect(html).toContain('Cuánto tiempo se conservan tus datos');
    expect(html).not.toContain('>Activar<');
  });
  it('desactivadas: «Activar»; al pulsarlo se muestra el aviso unico con «Acepto»', () => {
    const off = { ...CONSENT, granted: false, grantedAt: null, effective: { SCENES: false, ASSISTANT: false, SUGGESTIONS: false } };
    expect(profile({ consent: off })).toContain('Funciones de IA desactivadas.');
    expect(profile({ consent: off })).toContain('>Activar<');
    expect(profile({ consent: off, showNotice: true })).toContain('>Acepto<');
  });
  it('el retiro pide confirmacion con el texto exacto de §2: que se borra (historial, imagenes, derivados), que se conserva y las copias de 14 dias y 6 horas', () => {
    const html = profile({ confirmWithdraw: true });
    expect(html).toContain('Vas a retirar tu consentimiento de IA.');
    for (const piece of ['se borran tus preguntas y respuestas del Asistente, de todas tus mascotas', 'se borran las imágenes que Escenas generó para ti', 'el vector y el título automático', 'hasta 14 días', 'hasta 6 horas']) expect(html).toContain(piece);
    expect(html).toContain('Sí, retirar');
    expect(html).toContain('Cancelar');
  });
});

describe('T3441 cliente HTTP /api/ai-consent [INV-AUTH-007]', () => {
  const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  it('GET, POST (version ai-1) y withdraw con X-Argos-Request y la forma cerrada', async () => {
    const spy = vi.fn(async () => json(CONSENT));
    const api = createAiConsentApi(spy as unknown as typeof fetch);
    expect((await api.get()).effective.SCENES).toBe(true);
    await api.grant();
    await api.withdraw();
    const calls = spy.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map((c) => [c[0], c[1].method])).toEqual([['/api/ai-consent', 'GET'], ['/api/ai-consent', 'POST'], ['/api/ai-consent/withdraw', 'POST']]);
    expect(JSON.parse(calls[1]![1].body as string)).toEqual({ noticeVersion: 'ai-1' });
    expect((calls[1]![1].headers as Record<string, string>)['X-Argos-Request']).toBe('1');
  });
  it('error: solo el code; forma invalida = inesperado', async () => {
    const bad = createAiConsentApi((async () => json({ code: 'ERR-AI-NOTICE-OUTDATED', detail: 'SECRETO' }, 400)) as unknown as typeof fetch);
    const err = await bad.grant().catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'ERR-AI-NOTICE-OUTDATED', status: 400 });
    expect(JSON.stringify(err)).not.toContain('SECRETO');
    await expect(createAiConsentApi((async () => json({ purpose: 'AI' })) as unknown as typeof fetch).get()).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED' });
  });
});

describe('T3438/T3441 sin texto en el navegador [INV-022-012]', () => {
  it('ningun componente ni modulo nuevo del consentimiento, del chat o de Sugerencias usa almacenamiento del navegador ni HTML crudo', () => {
    for (const f of ['components/AiConsentProfile.tsx', 'components/AiConsentBanner.tsx', 'components/AiNoticePanel.tsx', 'components/AssistantChat.tsx', 'components/SuggestionsScreen.tsx', 'ai-consent-api.ts', 'assistant-api.ts', 'assistant-session.ts']) {
      expect(readFileSync(`src/presentation/web/${f}`, 'utf8'), f).not.toMatch(/dangerouslySetInnerHTML|localStorage|sessionStorage|indexedDB|document\.cookie/);
    }
  });
  it('el banner de usuarios existentes solo aparece sin consentimiento y no bloquea (no se renderiza sin lectura)', async () => {
    const { AiConsentBanner } = await import('../../../src/presentation/web/components/AiConsentBanner.tsx');
    expect(renderToStaticMarkup(h(AiConsentBanner, { api: { get: async () => CONSENT, grant: async () => CONSENT, withdraw: async () => CONSENT } }))).toBe('');
  });
});

describe('T3455 cliente ai-consent 0.2.0: N y D vigentes del servidor [orden de Neo]', () => {
  const body = (turns: number, days: number) => ({ ...CONSENT, historyMaxTurns: turns, historyRetentionDays: days });
  const okFetch = (json: unknown) => vi.fn(async () => new Response(JSON.stringify(json), { status: 200 })) as unknown as typeof fetch;
  it('get/grant/withdraw parsean historyMaxTurns e historyRetentionDays y los publican con setAiNoticeLimits', async () => {
    try {
      const api = createAiConsentApi(okFetch(body(6, 21)));
      for (const call of [api.get, api.grant, api.withdraw]) {
        V.resetAiNoticeLimits();
        const data = await call();
        expect([data.historyMaxTurns, data.historyRetentionDays]).toEqual([6, 21]);
        expect(V.currentAiNoticeLimits()).toEqual({ turns: 6, days: 21 });
      }
    } finally {
      V.resetAiNoticeLimits();
    }
  });
  it('respuesta sin los campos o fuera de rango = ERR-INTERNAL-UNEXPECTED (campos requeridos del contrato)', async () => {
    for (const bad of [{ ...CONSENT, historyMaxTurns: undefined, historyRetentionDays: undefined }, body(0, 30), body(51, 30), body(10, 366), body(10.5, 30)]) {
      await expect(createAiConsentApi(okFetch(bad)).get()).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED' });
    }
  });
  it('el aviso del perfil (sin mascota) muestra N y D vigentes leidos del servidor; la casilla del alta sigue con 10 y 30', async () => {
    try {
      V.resetAiNoticeLimits();
      await createAiConsentApi(okFetch({ ...body(3, 9), granted: false, grantedAt: null })).get();
      expect(profile({ consent: { ...body(3, 9), granted: false, grantedAt: null }, showNotice: true })).toContain('hasta 3 mensajes o 9 días');
    } finally {
      V.resetAiNoticeLimits();
    }
    expect(renderToStaticMarkup(h(AiConsentField, { id: 'ai', checked: false, onChange: noop }))).not.toContain('mensajes o');
  });
});
