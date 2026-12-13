/**
 * T3319 (022, suggestions 0.3.0): tarjeta «Limpiar la bandeja» de /admin → Sugerencias. Texto en español, botón de vaciado, frase exacta para confirmar y cliente que envía
 * `{confirm: true, scope: 'ALL', confirmPhrase}` con `X-Argos-Request`; el mensaje lleva solo cifras.
 *
 * @implements REQ-SUG22-012, INV-022-003
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GroupDeleteButton } from '../../../src/presentation/admin/GroupDeleteButton.tsx';
import { SuggestionsCleanup } from '../../../src/presentation/admin/SuggestionsCleanup.tsx';
import { aiHelpFor } from '../../../src/presentation/admin/ai-parameters-view.ts';
import { cleanupAllSuggestions, cleanupGroups } from '../../../src/presentation/admin/suggestions-api.ts';
import { CLEANUP_PHRASE, cleanupDone } from '../../../src/presentation/admin/suggestions-view.ts';

afterEach(() => vi.unstubAllGlobals());
const noop = (): void => {};

describe('T3319 tarjeta «Limpiar la bandeja»', () => {
  it('[T3618] zona de peligro del prototipo: «Limpieza de bandeja», ayuda, campo de la frase siempre visible y botón «Vaciar sugerencias» aria-disabled', () => {
    const html = renderToStaticMarkup(h(SuggestionsCleanup, { onSessionLost: noop, onDone: noop }));
    expect(html).toContain('Limpieza de bandeja');
    expect(html).toContain('border-2 border-danger');
    expect(html).toContain('Escribe VACIAR SUGERENCIAS para confirmar');
    expect(html).toMatch(/<button[^>]*aria-disabled="true"[^>]*>Vaciar sugerencias<\/button>/);
    expect(html).toContain('No toca los personajes ni la foto de la cabecera');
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
  it('[T3618] el botón solo se habilita con la frase exacta; con la frase mal escrita explica el error y devuelve el foco al campo (verificación a nivel de código: no hay entorno DOM)', () => {
    const src = readFileSync('src/presentation/admin/SuggestionsCleanup.tsx', 'utf8');
    expect(src).toContain('const ready = phrase === CLEANUP_PHRASE;');
    expect(src).toMatch(/aria-disabled=\{busy \|\| !ready \? 'true' : undefined\}/);
    expect(src).toContain('phraseRef.current?.focus();');
    expect(src).toContain('CLEANUP_PHRASE_WRONG');
  });
  it('[H-04] la ayuda de embeddings omite «Sin fijar, …» cuando hay valor guardado y conserva el texto de Neo con valor vacío', () => {
    const neo = 'Lo usan las sugerencias para agruparlas. Sin fijar, no se agrupan con inteligencia artificial.';
    expect(aiHelpFor('ai.embedding_model', '')).toBe(neo);
    expect(aiHelpFor('ai.embedding_model', 'text-embedding-005')).toBe('Lo usan las sugerencias para agruparlas.');
  });

  it('botón «Eliminar este grupo»: render, cliente GROUPS de un solo grupo sin frase, y Escape/foco a nivel de código', async () => {
    const html = renderToStaticMarkup(h(GroupDeleteButton, { groupId: 'g-1', onSessionLost: noop, onDone: noop }));
    expect(html).toContain('Eliminar este grupo');
    expect(html).not.toContain('¿Eliminar este grupo y sus sugerencias?');
    const spy = vi.fn(async () => new Response(JSON.stringify({ scope: 'GROUPS', deletedSuggestions: 1, deletedGroups: 1 }), { status: 200 }));
    vi.stubGlobal('fetch', spy);
    expect(await cleanupGroups(['11111111-1111-4111-8111-111111111111'])).toEqual({ kind: 'OK', value: { scope: 'GROUPS', deletedSuggestions: 1, deletedGroups: 1 } });
    const [, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ confirm: true, scope: 'GROUPS', groupIds: ['11111111-1111-4111-8111-111111111111'] });
    const src = readFileSync('src/presentation/admin/GroupDeleteButton.tsx', 'utf8');
    expect(src).toMatch(/e\.key === 'Escape' && !busy && setConfirming\(false\)/);
    expect(src).toContain('else if (wasConfirming.current) buttonRef.current?.focus();');
  });
});

