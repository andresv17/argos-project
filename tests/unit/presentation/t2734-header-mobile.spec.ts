/**
 * T2734 (020, Bloque E): cabecera movil con campana y perfil a la derecha de la primera fila (como en escritorio) y la navegacion en su propia fila.
 * Sin jsdom: renderToStaticMarkup e inspeccion de clases.
 *
 * @implements REQ-RSP20-002
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ShellHeader } from '../../../src/presentation/web/pages/AppShell.tsx';

const noop = (): void => undefined;
const html = renderToStaticMarkup(h(MemoryRouter, {}, h(ShellHeader, { displayName: 'Beatriz Bloque', pendingRequests: 0, onLogout: noop })));
const classOf = (tag: string, marker: string): string => new RegExp(`<${tag}[^>]*class="([^"]*)"[^>]*${marker}|<${tag}[^>]*${marker}[^>]*class="([^"]*)"`).exec(html)?.slice(1).find((c) => c !== undefined) ?? '';

describe('T2734 cabecera movil [REQ-RSP20-002]', () => {
  it('[REQ-RSP20-002] el cluster campana + perfil va a la derecha (ml-auto), sin ocupar toda la fila ni apilarse', () => {
    const cluster = /<div class="([^"]*ml-auto[^"]*)"[^>]*><div data-notification-center/.exec(html)?.[1] ?? '';
    expect(cluster).toContain('ml-auto');
    expect(cluster).toContain('order-2');
    expect(cluster).toContain('shrink-0');
    expect(cluster).toContain('gap-2');
    expect(cluster).not.toMatch(/\bw-full\b|flex-wrap/);
  });
  it('[REQ-RSP20-002] la navegacion ocupa su propia fila en movil y se alinea en una fila desde md', () => {
    const nav = classOf('nav', 'aria-label="Principal"');
    expect(nav).toContain('order-3');
    expect(nav).toContain('w-full');
    expect(nav).toContain('lg:order-none');
  });
  it('[REQ-RSP20-002] el nombre se resume (solo avatar) bajo sm sin perder el area tactil de 44 px', () => {
    const btn = classOf('button', 'aria-haspopup="menu"');
    expect(btn).toContain('min-h-11');
    expect(html).toMatch(/class="hidden min-w-0 max-w-\[14rem\] truncate[^"]*sm:inline"[^>]*>Beatriz Bloque</);
    expect(html).toContain('aria-label="Perfil de Beatriz Bloque"');
  });
  it('[REQ-RSP20-002] la campana conserva 48 px (h-12 w-12)', () => {
    expect(html).toMatch(/<button[^>]*aria-controls="notif-panel"[^>]*class="[^"]*\bh-12 w-12\b|<button[^>]*class="[^"]*\bh-12 w-12\b[^"]*"[^>]*aria-controls/);
  });
});
