/**
 * T3012 [TEST] (GH:#137; REQ-UXM21-001, REQ-UXM21-002, REQ-UXM21-004): el catálogo de mensajes `StatusBubble` solo admite 4 variantes cerradas,
 * sin props visuales libres; cada una con su ícono (forma distinta), rótulo de texto y contraste AA; `role="alert"` solo en Error y `role="status"` en el resto.
 * El portal /admin no importa de `web/` (guarda T1235): su copia es idéntica byte a byte y esta prueba evita que diverjan.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { STATUS_VARIANTS, StatusBubble, type StatusVariant } from '../../../src/presentation/web/components/StatusBubble.tsx';
import { STATUS_VARIANTS as ADMIN_VARIANTS, StatusBubble as AdminBubble } from '../../../src/presentation/admin/StatusBubble.tsx';

const read = (p: string): string => readFileSync(p, 'utf8');
const render = (variant: StatusVariant, text = 'Mensaje de prueba'): string => renderToStaticMarkup(h(StatusBubble, { variant, children: text }));

describe('t3012 catálogo cerrado [REQ-UXM21-001]', () => {
  it('exporta exactamente las 4 variantes: error, guide, success, warning', () => {
    expect([...STATUS_VARIANTS]).toEqual(['error', 'guide', 'success', 'warning']);
    expect([...ADMIN_VARIANTS]).toEqual([...STATUS_VARIANTS]);
  });
  it('las props del componente son solo variant, id y children: sin color, tamaño, className ni style', () => {
    const src = read('src/presentation/web/components/StatusBubble.tsx');
    const props = /export function StatusBubble\(\{([^}]*)\}/.exec(src)![1]!;
    expect(props.split(',').map((p) => p.trim()).sort()).toEqual(['children', 'id', 'variant']);
    expect(src).not.toMatch(/className\??\s*:/);
    expect(src).not.toMatch(/style\??\s*:/);
  });
  it('una clase o estilo pasados por la vista no llegan al marcado', () => {
    const html = renderToStaticMarkup(h(StatusBubble as unknown as (p: Record<string, unknown>) => JSX.Element, { variant: 'error', className: 'text-pink-500', style: { color: 'red' }, children: 'X' }));
    expect(html).not.toContain('text-pink-500');
    expect(html).not.toContain('style=');
  });
});

describe('t3012 accesibilidad y señales [REQ-UXM21-002][REQ-UXM21-004]', () => {
  it('role="alert" solo en error; role="status" en guide, success y warning', () => {
    expect(render('error')).toContain('role="alert"');
    for (const v of ['guide', 'success', 'warning'] as const) {
      const html = render(v);
      expect(html, v).toContain('role="status"');
      expect(html, v).not.toContain('role="alert"');
    }
  });
  it('cada variante tiene rótulo de texto propio y el ícono es decorativo (aria-hidden)', () => {
    const labels = { error: 'Error', guide: 'Guía', success: 'Éxito', warning: 'Advertencia' } as const;
    for (const v of STATUS_VARIANTS) {
      const html = render(v);
      expect(html, v).toContain(labels[v]);
      expect(html, v).toContain('Mensaje de prueba');
      expect(html, v).toMatch(/<svg[^>]*aria-hidden="true"/);
    }
  });
  it('el ícono de cada variante tiene una forma distinta (nunca solo color)', () => {
    const shapes = STATUS_VARIANTS.map((v) => /<svg[\s\S]*?<\/svg>/.exec(render(v))![0]);
    expect(new Set(shapes).size).toBe(4);
  });
  it('cada variante lleva borde, fondo y texto propios (paleta semántica AA aprobada)', () => {
    const classes = STATUS_VARIANTS.map((v) => /class="([^"]*)"/.exec(render(v))![1]!);
    expect(new Set(classes).size).toBe(4);
    expect(classes[0]).toMatch(/border-red-700.*bg-red-50.*text-red-900|bg-red-50.*border-red-700.*text-red-900/);
    expect(classes[2]).toMatch(/green-700/);
    expect(classes[3]).toMatch(/aviso/); // 024 (T4062): la advertencia usa la clase única `aviso` (borde ámbar 700 de 2 px, tailwind.config.ts)
  });
  it('la entrada animada respeta prefers-reduced-motion', () => {
    expect(render('error')).toContain('motion-safe:animate-fade-in');
  });
  it('sin mensaje no renderiza nada (ni contenedor vacío ni aria-live)', () => {
    for (const empty of [null, undefined, '', false]) expect(renderToStaticMarkup(h(StatusBubble, { variant: 'error', children: empty as never }))).toBe('');
  });
  it('acepta un id para enlazar con aria-describedby', () => {
    expect(renderToStaticMarkup(h(StatusBubble, { variant: 'error', id: 'x-error', children: 'E' }))).toContain('id="x-error"');
  });
});

describe('t3012 copia del portal /admin [REQ-UXM21-003]', () => {
  it('admin/StatusBubble.tsx es idéntico byte a byte al de web/ y se renderiza igual', () => {
    expect(read('src/presentation/admin/StatusBubble.tsx')).toBe(read('src/presentation/web/components/StatusBubble.tsx'));
    for (const v of STATUS_VARIANTS) expect(renderToStaticMarkup(h(AdminBubble, { variant: v, children: 'T' }))).toBe(render(v, 'T'));
  });
  it('el módulo solo importa de react (sin dependencias nuevas ni cruce web/admin)', () => {
    const imports = [...read('src/presentation/web/components/StatusBubble.tsx').matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    expect(imports).toEqual(['react']);
  });
});
