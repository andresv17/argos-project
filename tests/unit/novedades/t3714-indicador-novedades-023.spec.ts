/**
 * T3714 (Feature 023, Bloque J, [GH:#113]; REQ-NOV23-003, D23-15): enlace discreto «Novedades» en el pie e indicador solo para una version MENOR o MAYOR nueva; en `localStorage` solo la version vista
 * (clave `tipi.novedades.visto`), se apaga al abrir `/novedades` y nunca rompe si el almacenamiento falla.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { hasNewMinorOrMajor } from '../../../src/domain/novedades/novedades.ts';
import { LegalFooter } from '../../../src/presentation/web/components/LegalFooter.tsx';
import { NovedadesFooterLink, NovedadesFooterLinkView } from '../../../src/presentation/web/components/NovedadesFooterLink.tsx';
import { markVersionSeen, NOVEDADES_SEEN_EVENT, NOVEDADES_SEEN_KEY, readSeenVersion } from '../../../src/presentation/web/novedades-seen.ts';

const read = (path: string): string => readFileSync(join(process.cwd(), path), 'utf8');
const render = (node: JSX.Element): string => renderToStaticMarkup(h(MemoryRouter, null, node));

/** `window` minimo con `localStorage` en memoria y `dispatchEvent` contado. */
function fakeWindow(options: { readonly throwing?: boolean; readonly initial?: Record<string, string> } = {}): { readonly store: Map<string, string>; readonly events: string[] } {
  const store = new Map<string, string>(Object.entries(options.initial ?? {}));
  const events: string[] = [];
  const localStorage = {
    getItem: (k: string) => {
      if (options.throwing === true) throw new Error('blocked');
      return store.get(k) ?? null;
    },
    setItem: (k: string, v: string) => {
      if (options.throwing === true) throw new Error('quota');
      store.set(k, v);
    },
  };
  (globalThis as { window?: unknown }).window = { localStorage, dispatchEvent: (e: Event) => events.push(e.type), addEventListener: () => undefined, removeEventListener: () => undefined };
  return { store, events };
}
afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
});

describe('T3714 enlace e indicador en el pie (REQ-NOV23-003)', () => {
  it('REQ-NOV23-003: el pie trae un enlace discreto «Novedades» a /novedades, aparte del nav «Legal», que conserva sus dos enlaces', () => {
    const html = render(h(LegalFooter));
    expect(html).not.toContain('<nav aria-label="Novedades">');
    expect(html).toMatch(/<a [^>]*href="\/novedades"[^>]*>Novedades<\/a>/);
    const legal = /<nav aria-label="Legal"[^>]*>([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? '';
    expect([...legal.matchAll(/href="([^"]*)"/g)].map((m) => m[1])).toEqual(['/terminos', '/privacidad']);
    expect(html).toContain('data-testid="app-version"');
  });
  it('en el primer render (y sin version vista) no hay indicador', () => {
    const html = render(h(NovedadesFooterLink, { latest: '9.9.0' }));
    expect(html).not.toContain('data-testid="novedades-dot"');
    expect(html).not.toContain('Nuevo');
  });
  it('con una version nueva: punto, texto «Nuevo» (no solo color), aviso para lectores de pantalla y objetivo de 48 px', () => {
    const html = render(h(NovedadesFooterLinkView, { isNew: true }));
    expect(html).toContain('data-testid="novedades-dot"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('· Nuevo');
    expect(html).toContain('sr-only">: hay una versión nueva');
    expect(html).toContain('min-h-12');
    expect(html).toContain('focus-visible:ring-2');
  });
  it('LegalFooter sigue puro: los hooks viven en el componente del enlace', () => {
    expect(read('src/presentation/web/components/LegalFooter.tsx')).not.toMatch(/useSession|useState|useEffect|localStorage|fetch\(/);
    expect(read('src/presentation/web/components/NovedadesFooterLink.tsx')).not.toMatch(/localStorage|fetch\(/);
  });
});

describe('T3714 version vista en localStorage (D23-15)', () => {
  it('guarda SOLO la version, en la clave acordada, y avisa al pie', () => {
    const { store, events } = fakeWindow();
    markVersionSeen('1.4.0');
    expect([...store.entries()]).toEqual([[NOVEDADES_SEEN_KEY, '1.4.0']]);
    expect(NOVEDADES_SEEN_KEY).toBe('tipi.novedades.visto');
    expect(events).toEqual([NOVEDADES_SEEN_EVENT]);
    expect(readSeenVersion()).toBe('1.4.0');
  });
  it('abrir una version vieja no apaga lo nuevo (solo sube) y repetir no reescribe', () => {
    const { store, events } = fakeWindow({ initial: { [NOVEDADES_SEEN_KEY]: '1.4.0' } });
    markVersionSeen('1.3.0');
    markVersionSeen('1.4.0');
    expect(store.get(NOVEDADES_SEEN_KEY)).toBe('1.4.0');
    expect(events).toEqual([]);
    markVersionSeen('1.5.0');
    expect(store.get(NOVEDADES_SEEN_KEY)).toBe('1.5.0');
  });
  it('rechaza lo que no es una version (nada de texto libre, cabeceras ni identidad)', () => {
    const { store } = fakeWindow();
    for (const bad of ['', 'x', '1.4', '1.4.0\n', '<script>', '1.4.0; admin']) markVersionSeen(bad);
    expect(store.size).toBe(0);
    const stored = fakeWindow({ initial: { [NOVEDADES_SEEN_KEY]: 'basura' } });
    expect(readSeenVersion()).toBeNull();
    expect(stored.store.get(NOVEDADES_SEEN_KEY)).toBe('basura');
  });
  it('si el almacenamiento falla (modo privado, cuota) o no existe, no lanza y no hay indicador', () => {
    fakeWindow({ throwing: true });
    expect(markVersionSeen('1.4.0')).toBeUndefined(); // no lanza
    expect(readSeenVersion()).toBeNull();
    delete (globalThis as { window?: unknown }).window;
    expect(markVersionSeen('1.4.0')).toBeUndefined(); // no lanza
    expect(readSeenVersion()).toBeNull();
  });
  it('simular una version nueva y descartarla: se enciende con 1.4.0 sobre 1.3.0 y se apaga al abrir /novedades', () => {
    fakeWindow({ initial: { [NOVEDADES_SEEN_KEY]: '1.3.0' } });
    expect(hasNewMinorOrMajor('1.4.0', readSeenVersion())).toBe(true);
    expect(hasNewMinorOrMajor('1.3.1', readSeenVersion())).toBe(false);
    markVersionSeen('1.4.0'); // lo que hace la pagina al abrirse
    expect(hasNewMinorOrMajor('1.4.0', readSeenVersion())).toBe(false);
  });
  it('el pie nunca escribe: solo la pagina /novedades marca la version como vista (cableado)', () => {
    const page = read('src/presentation/web/pages/NovedadesPage.tsx');
    expect(page).toMatch(/markVersionSeen\(latest\.version\)/);
    expect(page).toMatch(/markVersionSeen\(route\.entry\.version\)/);
    expect(read('src/presentation/web/components/NovedadesFooterLink.tsx')).not.toMatch(/markVersionSeen/);
    expect(read('src/presentation/web/novedades-seen.ts')).toMatch(/NOVEDADES_SEEN_EVENT[\s\S]*useNovedadesIndicator/);
  });
});
