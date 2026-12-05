/**
 * T3029 [TEST] (GH:#138; REQ-PER21-004, REQ-PER21-005; DD-21-07): skeletons en los estados de carga; transiciones apagadas con `prefers-reduced-motion`;
 * el aviso «Conectando con el servidor, esto puede tardar unos segundos...» aparece solo tras 4 s, con `role="status"` y sin mencionar el nivel gratuito.
 * El temporizador lo da el planificador autorizado (`browser-scheduler.ts`); aquí se prueba con uno falso (sin reloj real ni jsdom).
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WAIT_NOTICE_DELAY_MS, WAIT_NOTICE_TEXT, scheduleWaitNotice } from '../../../src/presentation/web/slow-notice.ts';
import { ListSkeleton, SlowLoadNotice, WaitNotice } from '../../../src/presentation/web/components/LoadingStates.tsx';

const read = (p: string): string => readFileSync(p, 'utf8');

describe('t3029 aviso de espera [REQ-PER21-005][DD-21-07]', () => {
  it('constantes: 4000 ms y el texto aprobado, sin mención al nivel gratuito', () => {
    expect(WAIT_NOTICE_DELAY_MS).toBe(4000);
    expect(WAIT_NOTICE_TEXT).toBe('Conectando con el servidor, esto puede tardar unos segundos...');
    expect(WAIT_NOTICE_TEXT).not.toMatch(/gratuit|free|tier|plan\b|cuota|costo|coste/i);
  });
  it('el planificador dispara el aviso a los 4 s y no antes; cancelar lo impide', () => {
    const jobs: Array<{ run: () => void; ms: number; cancelled: boolean }> = [];
    const after = (run: () => void, ms: number): (() => void) => {
      const job = { run, ms, cancelled: false };
      jobs.push(job);
      return () => {
        job.cancelled = true;
      };
    };
    let shown = 0;
    const cancel = scheduleWaitNotice(after, () => (shown += 1));
    expect([jobs.length, jobs[0]!.ms, shown]).toEqual([1, 4000, 0]);
    cancel();
    expect(jobs[0]!.cancelled).toBe(true);
    const cancel2 = scheduleWaitNotice(after, () => (shown += 1));
    jobs[1]!.run();
    expect(shown).toBe(1);
    cancel2();
  });
  it('WaitNotice anuncia con role="status" (nunca alert) y el texto exacto', () => {
    const html = renderToStaticMarkup(h(WaitNotice));
    expect(html).toContain('role="status"');
    expect(html).not.toContain('role="alert"');
    expect(html).toContain(WAIT_NOTICE_TEXT);
  });
  it('SlowLoadNotice en el primer render no muestra nada (aún no pasaron 4 s), con o sin carga pendiente', () => {
    expect(renderToStaticMarkup(h(SlowLoadNotice, { pending: true }))).toBe('');
    expect(renderToStaticMarkup(h(SlowLoadNotice, { pending: false }))).toBe('');
  });
});

describe('t3029 skeletons y transiciones [REQ-PER21-004]', () => {
  it('ListSkeleton: marcado ocupado, sin roles de aviso, con pulso solo si no hay reduced-motion', () => {
    const html = renderToStaticMarkup(h(ListSkeleton));
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toMatch(/role="(alert|status)"/);
    expect(html).toContain('motion-safe:animate-pulse');
    expect(html).not.toMatch(/(?<!motion-safe:)animate-(pulse|spin|bounce)/);
  });
  it('toda animación nueva va con el prefijo motion-safe (se apaga con prefers-reduced-motion)', () => {
    for (const f of ['src/presentation/web/components/LoadingStates.tsx', 'src/presentation/web/components/StatusBubble.tsx']) {
      const code = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
      const bare = code.match(/(?<!motion-safe:)\banimate-[a-z-]+/g) ?? [];
      expect(bare, f).toEqual([]);
    }
  });
  it('Mascotas y Tipis usan skeleton y aviso en su primera carga', () => {
    for (const f of ['src/presentation/web/pages/PetsPage.tsx', 'src/presentation/web/pages/HouseholdsPage.tsx']) {
      const src = read(f);
      expect(src, f).toMatch(/<ListSkeleton\b/);
      expect(src, f).toMatch(/<SlowLoadNotice\b/);
    }
  });
});
