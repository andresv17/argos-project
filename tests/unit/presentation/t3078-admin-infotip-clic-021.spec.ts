/**
 * T3078 [TEST] (021, hallazgo H-1 MEDIA del oracle; REQ-ADM21-001): el clic sobre el tooltip de ayuda no debe cerrar lo que hover o foco
 * ya abrieron. El entorno de pruebas es node (sin DOM), asi que se simula la secuencia de eventos de React sobre la transicion pura.
 */
import { describe, expect, it } from 'vitest';
import { nextTipOpen, type TipEvent } from '../../../src/presentation/admin/AdminInfoTip.tsx';

const run = (events: readonly TipEvent[], start = false): boolean => events.reduce((open, event) => nextTipOpen(open, event), start);

describe('t3078 AdminInfoTip: el clic abre o fija, no alterna (H-1)', () => {
  it('raton/teclado: pointerenter -> focus -> click deja el tooltip ABIERTO', () => {
    expect(run(['enter', 'focus', 'click'])).toBe(true);
  });
  it('tactil: pointerenter -> click deja el tooltip ABIERTO', () => {
    expect(run(['enter', 'click'])).toBe(true);
  });
  it('Enter sobre el boton ya enfocado (focus -> click) lo deja abierto; clic en frio lo abre', () => {
    expect(run(['focus', 'click'])).toBe(true);
    expect(run(['click'])).toBe(true);
  });
  it('conserva el cierre por Esc, salida del foco y salida del puntero', () => {
    expect(run(['enter', 'focus', 'click', 'escape'])).toBe(false);
    expect(run(['focus', 'click', 'blur'])).toBe(false);
    expect(run(['enter', 'click', 'leave'])).toBe(false);
  });
});
