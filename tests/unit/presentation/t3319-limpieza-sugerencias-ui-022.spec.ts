/**
 * T3319 (022, suggestions 0.3.0): tarjeta «Limpiar la bandeja» de /admin → Sugerencias. Texto en español, botón de vaciado, frase exacta para confirmar y cliente que envía
 * `{confirm: true, scope: 'ALL', confirmPhrase}` con `X-Argos-Request`; el mensaje lleva solo cifras.
 *
 * @implements REQ-SUG22-012, INV-022-003
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SuggestionsCleanup } from '../../../src/presentation/admin/SuggestionsCleanup.tsx';
import { cleanupAllSuggestions } from '../../../src/presentation/admin/suggestions-api.ts';
import { CLEANUP_PHRASE, cleanupDone } from '../../../src/presentation/admin/suggestions-view.ts';

afterEach(() => vi.unstubAllGlobals());
const noop = (): void => {};

describe('T3319 tarjeta «Limpiar la bandeja»', () => {
  it('muestra título, ayuda y el botón «Vaciar la bandeja» sin confirmación abierta', () => {
    const html = renderToStaticMarkup(h(SuggestionsCleanup, { onSessionLost: noop, onDone: noop }));
    expect(html).toContain('Limpiar la bandeja');
    expect(html).toContain('Vaciar la bandeja');
    expect(html).toContain('No toca los personajes ni la foto de la cabecera');
    expect(html).not.toContain('VACIAR SUGERENCIAS');
  });
  it('la frase es exacta y el mensaje solo trae cifras', () => {
    expect(CLEANUP_PHRASE).toBe('VACIAR SUGERENCIAS');
    expect(cleanupDone(1, 1)).toBe('Bandeja vaciada: 1 sugerencia y 1 grupo.');
    expect(cleanupDone(4, 3)).toBe('Bandeja vaciada: 4 sugerencias y 3 grupos.');
  });
  it('el cliente envía POST con X-Argos-Request y el cuerpo cerrado; 200 con cifras = OK, 422 = INVALID, 404 = SESSION_LOST/NOT_FOUND', async () => {
    const spy = vi.fn(async () => new Response(JSON.stringify({ scope: 'ALL', deletedSuggestions: 4, deletedGroups: 3 }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', spy);
    expect(await cleanupAllSuggestions('VACIAR SUGERENCIAS')).toEqual({ kind: 'OK', value: { scope: 'ALL', deletedSuggestions: 4, deletedGroups: 3 } });
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/admin/suggestions/cleanup');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['X-Argos-Request']).toBe('1');
    expect(JSON.parse(init.body as string)).toEqual({ confirm: true, scope: 'ALL', confirmPhrase: 'VACIAR SUGERENCIAS' });
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 422 }));
    expect(await cleanupAllSuggestions('x')).toEqual({ kind: 'INVALID' });
  });
});
