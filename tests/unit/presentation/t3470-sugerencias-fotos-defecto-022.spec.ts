/**
 * Orden de Neo (022, Sugerencias): (1) la columna de 10rem de la tarjeta del operador solo existe cuando se muestra una foto; sin foto el texto usa todo el ancho; (2) fotos ESTATICAS por defecto
 * (public/suggestions/*.jpeg): sin foto subida desde /admin se muestra la estatica (cabecera y operador por nombre); una foto personalizada la reemplaza; si la personalizada falla, vuelve a la estatica.
 *
 * @implements REQ-SUG22-003, REQ-SUG22-011
 */
import { existsSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SuggestionsView, type SuggestionsViewProps } from '../../../src/presentation/web/components/SuggestionsScreen.tsx';
import type { SuggestionsConfigData } from '../../../src/presentation/web/suggestions-api.ts';
import * as V from '../../../src/presentation/web/suggestions-view.ts';

const CONFIG: SuggestionsConfigData = { headerText: 'Uno de nuestros operadores tomará tu requerimiento (a cambio de pollito)', headerPhotoUrl: 'https://media.example/suggestions/header.jpg?sig=1', textMaxChars: 1000, dailyLimit: 2, dailyRemaining: 2, pendingCap: 5, pendingRemaining: 5, resetsAt: '2026-12-09T05:00:00.000Z', noticeVersion: 'ai-1' };
const noop = (): void => undefined;
const consent = (over: Partial<NonNullable<SuggestionsViewProps['consent']>> = {}): NonNullable<SuggestionsViewProps['consent']> => ({ granted: false, busy: false, error: null, noticeOutdated: false, onAccept: noop, ...over });
const base: SuggestionsViewProps = { idPrefix: 'sug', phase: 'READY', config: CONFIG, text: '', onText: noop, fieldError: null, failure: null, pending: false, sent: null, quota: { kind: 'OPEN' }, consent: consent({ granted: true }), mine: [], roadmap: [], onSubmit: noop, onRetry: noop, onAnother: noop, onReload: noop };
const render = (over: Partial<SuggestionsViewProps> = {}): string => renderToStaticMarkup(h(SuggestionsView, { ...base, ...over }));
const sentOf = (name: string, photoUrl: string | null): NonNullable<SuggestionsViewProps['sent']> => ({ id: 'i', createdAt: 'c', operator: { name, photoUrl, message: 'Mensaje del operador.' }, analysis: 'NOT_ANALYZED' as const, dailyRemaining: 1, pendingRemaining: 4 });
const noHeader = { ...CONFIG, headerPhotoUrl: null };

describe('layout de la tarjeta del operador', () => {
  it('sin foto (ni personalizada ni por defecto): NO hay columna de 10rem', () => {
    const html = render({ sent: sentOf('Operador sin foto por defecto', null), config: noHeader });
    expect(html).toContain('data-testid="operator-card"');
    expect(html).not.toContain('10rem');
  });
  it('con foto: SI hay columna de 10rem', () => {
    expect(render({ sent: sentOf('Mara', 'https://media.example/o.jpg?sig=1') })).toContain('sm:grid-cols-[10rem_1fr]');
    expect(render({ sent: sentOf('Mara', null) })).toContain('sm:grid-cols-[10rem_1fr]');
  });
});

describe('fotos estaticas por defecto', () => {
  it('los cinco archivos estaticos existen en public/suggestions', () => {
    for (const f of ['header', 'mara', 'munchies', 'pancho', 'mota']) expect(existsSync(`public/suggestions/${f}.jpeg`)).toBe(true);
  });
  it('operador sin foto subida: usa la estatica por nombre (Mara, Munchies, Pancho, Mota)', () => {
    for (const n of ['Mara', 'Munchies', 'Pancho', 'Mota']) expect(render({ sent: sentOf(n, null), config: noHeader })).toContain(`src="/suggestions/${n.toLowerCase()}.jpeg"`);
  });
  it('operador con foto personalizada: usa esa, no la estatica', () => {
    const html = render({ sent: sentOf('Mara', 'https://media.example/o.jpg?sig=1'), config: noHeader });
    expect(html).toContain('src="https://media.example/o.jpg?sig=1"');
    expect(html).not.toContain('/suggestions/mara.jpeg');
  });
  it('cabecera sin foto subida: usa header.jpeg con su titulo; con foto subida usa la subida', () => {
    const none = render({ config: noHeader });
    expect(none).toContain('src="/suggestions/header.jpeg"');
    expect(none).toContain(V.SUGGESTION_ALT_HEADER);
    const own = render({});
    expect(own).toContain('src="https://media.example/suggestions/header.jpg?sig=1"');
    expect(own).not.toContain('/suggestions/header.jpeg');
  });
  it('fallback puro: foto personalizada que falla -> estatica -> nada', () => {
    expect(V.photoSources('https://x/y.jpg', '/suggestions/mara.jpeg')).toEqual(['https://x/y.jpg', '/suggestions/mara.jpeg']);
    expect(V.photoSources(null, '/suggestions/mara.jpeg')).toEqual(['/suggestions/mara.jpeg']);
    expect(V.photoSources(null, null)).toEqual([]);
    expect(V.defaultOperatorPhoto(' MARA ')).toBe('/suggestions/mara.jpeg');
    expect(V.defaultOperatorPhoto('Otro')).toBeNull();
    expect(V.DEFAULT_HEADER_PHOTO).toBe('/suggestions/header.jpeg');
  });
});
