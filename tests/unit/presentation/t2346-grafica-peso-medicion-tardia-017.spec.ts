/**
 * T2346 H1 (Feature 017, Bloque D; `/keymaker`): la grafica de peso mide el ancho del contenedor en cuanto el `<figure>` existe, tambien cuando el componente se monto SIN mediciones
 * (estado vacio, sin figure) y la primera medicion se registra despues en la misma sesion (0 -> 1). Sin jsdom: se sustituyen los hooks de React por un arnes minimo que conserva estado,
 * adjunta un nodo con `clientWidth` al `ref` del `<figure>` al "comprometer" y re-ejecuta los efectos solo cuando cambian sus dependencias.
 *
 * @implements REQ-PAR17-003, NFR-017-004
 */
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

interface Slot {
  value?: unknown;
  deps?: readonly unknown[] | undefined;
  cleanup?: (() => void) | void;
}
const harness = vi.hoisted(() => ({ slots: [] as Slot[], cursor: 0, pending: [] as Array<() => void>, dirty: false }));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  const slot = (): Slot => (harness.slots[harness.cursor] ??= {});
  return {
    ...actual,
    useId: () => 'chart-id',
    useRef: (initial: unknown) => {
      const s = slot();
      harness.cursor += 1;
      return (s.value ??= { current: initial });
    },
    useState: (initial: unknown) => {
      const s = slot();
      harness.cursor += 1;
      if (!('value' in s)) s.value = initial;
      return [
        s.value,
        (next: unknown) => {
          if (!Object.is(s.value, next)) {
            s.value = next;
            harness.dirty = true;
          }
        },
      ];
    },
    useEffect: (effect: () => (() => void) | void, deps?: readonly unknown[]) => {
      const s = slot();
      harness.cursor += 1;
      const changed = s.deps === undefined || deps === undefined || deps.some((d, i) => !Object.is(d, s.deps![i]));
      if (!changed) return;
      s.deps = deps;
      harness.pending.push(() => {
        if (typeof s.cleanup === 'function') s.cleanup();
        s.cleanup = effect();
      });
    },
  };
});

const { WeightChart } = await import('../../../src/presentation/web/components/WeightChart.tsx');
const { weight } = await import('./presentation-fixtures.ts');

type Tree = ReactElement<{ children?: unknown; viewBox?: string }> & { ref?: { current: unknown } };

function find(node: unknown, type: string): Tree | undefined {
  if (node === null || typeof node !== 'object') return undefined;
  if (Array.isArray(node)) return node.map((c) => find(c, type)).find((r) => r !== undefined);
  const el = node as Tree;
  if (el.type === type) return el;
  return find(el.props?.children, type);
}

/** Un "commit": renderiza, adjunta `containerWidth` al ref del figure si existe, corre efectos y re-renderiza mientras haya estado sucio. */
function commit(entries: ReturnType<typeof weight>[], containerWidth: number): Tree {
  let tree: Tree;
  for (let pass = 0; pass < 5; pass += 1) {
    harness.cursor = 0;
    harness.dirty = false;
    tree = (WeightChart as unknown as (p: unknown) => Tree)({ entries });
    const figure = find(tree, 'figure');
    const ref = figure?.ref ?? (figure?.props as { ref?: { current: unknown } } | undefined)?.ref;
    if (ref !== undefined) ref.current = { clientWidth: containerWidth };
    const effects = harness.pending.splice(0);
    effects.forEach((run) => run());
    if (!harness.dirty) return tree;
  }
  return tree!;
}

describe('T2346 H1: la grafica de peso mide el ancho aunque el figure aparezca tras el montaje (0 -> 1 mediciones)', () => {
  it('[REQ-PAR17-003][NFR-017-004] montada vacia y con la primera medicion despues, el viewBox refleja el ancho medido del contenedor (497), no el inicial 600', () => {
    harness.slots = [];
    const empty = commit([], 497);
    expect(find(empty, 'svg'), 'vacia: sin svg').toBeUndefined();
    const withOne = commit([weight('w0', '2026-03-05', 10.4, null)], 497);
    const viewBox = find(withOne, 'svg')?.props.viewBox ?? '';
    expect(viewBox.split(' ')[2]).toBe('497');
  });

  it('[REQ-PAR17-003] el ancho medido se acota a [240, 720] tambien en el caso 0 -> 1 (contenedor de 254 px -> 254; 200 px -> 240)', () => {
    harness.slots = [];
    commit([], 254);
    const withOne = commit([weight('w0', '2026-03-05', 10.4, null)], 254);
    expect((find(withOne, 'svg')?.props.viewBox ?? '').split(' ')[2]).toBe('254');
    harness.slots = [];
    commit([], 200);
    const narrow = commit([weight('w0', '2026-03-05', 10.4, null)], 200);
    expect((find(narrow, 'svg')?.props.viewBox ?? '').split(' ')[2]).toBe('240');
  });
});
