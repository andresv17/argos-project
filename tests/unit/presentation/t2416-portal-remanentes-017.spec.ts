import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SceneAllowancesPanel } from '../../../src/presentation/web/components/SceneAllowancesPanel.tsx';
import { SCENE_BLOCK_CODES, calendarRenewalText, rollingRenewalText, sceneBlockMessage, waitSpan } from '../../../src/presentation/web/scene-allowances-view.ts';
import { sceneProblemMessage } from '../../../src/presentation/web/scene-view.ts';
import type { AllowanceWindow, SceneAllowances } from '../../../src/presentation/web/scene-api.ts';

/**
 * T2416 (Feature 017, Bloque A2; `/keymaker`): panel «Tus generaciones» y mensajes por causa (acta `/sati` T2402 §2 y §3). Cubre el panel (filas, `<details>` solo abierto con un limite agotado, sin USD ni
 * `windowKey`), la fecha compuesta con reloj inyectado (hoy / mañana / fecha) y el respaldo sin `getSceneAllowances` (nunca «409», HTTP ni el texto generico).
 *
 * @implements REQ-BUG17-010, REQ-BUG17-011, SC-017-013, SC-017-018
 */
const RESETS = '2026-12-01T05:00:00.000Z';
const cal = (remaining: number, max = 5): AllowanceWindow => ({ max, remaining, windowType: 'CALENDAR', windowKey: '2026-11', resetsAt: RESETS });
const rolling = (remaining: number, max: number, resetsAt: string | null): AllowanceWindow => ({ max, remaining, windowType: 'ROLLING_24H', windowKey: null, resetsAt });
const base = (antiAbuse: Partial<SceneAllowances['antiAbuse']> = {}): SceneAllowances => ({
  period: 'MONTH',
  userQuota: cal(3),
  platformQuota: cal(42, 80),
  antiAbuse: { attemptsPerDay: rolling(12, 15, null), failedForScene: rolling(10, 10, null), closedWithoutCallForScene: rolling(20, 20, null), cooldownSecondsRemaining: 0, ...antiAbuse },
});
const MONEY = /USD|US\$|\$|costo|precio|gasto|presupuesto|micro|d[oó]lar|\b409\b|\b429\b/i;

describe('T2416 panel «Tus generaciones»', () => {
  it('[SC-017-018] con saldo: frase directa de la cuota propia (T2443), antiabuso dentro de un <details> cerrado y sin dinero ni windowKey', () => {
    const html = renderToStaticMarkup(h(SceneAllowancesPanel, { idPrefix: 'x', allowances: base() }));
    expect(html).toContain('Te quedan 3 de 5 generaciones este mes.');
    expect(html).not.toContain('Quedan 42 de 80');
    expect(html).toContain('Límites de uso');
    expect(html).not.toMatch(/<details[^>]*open/);
    expect(html).not.toMatch(MONEY);
    expect(html).not.toMatch(/2026-11|2026-W/);
  });

  it('[SC-017-018] con un limite agotado: el <details> se abre, el resumen lo dice y la fila dice «Agotado» con la ventana', () => {
    const html = renderToStaticMarkup(h(SceneAllowancesPanel, { idPrefix: 'x', allowances: base({ attemptsPerDay: rolling(0, 15, '2026-11-06T20:40:00.000Z') }) }));
    expect(html).toMatch(/<details[^>]*open/);
    expect(html).toContain('Límites de uso: hay un límite agotado');
    expect(html).toMatch(/Agotado\. Te quedan 0 de 15 intentos en las últimas 24 horas\. Podrás intentarlo de nuevo el 6 de noviembre a las 3:40 p\. m\./);
  });

  it('[REQ-BUG17-011] sin datos: nada con allowances = null; con fallo, el texto estatico y sin romper la escena', () => {
    expect(renderToStaticMarkup(h(SceneAllowancesPanel, { idPrefix: 'x', allowances: null }))).toBe('');
    expect(renderToStaticMarkup(h(SceneAllowancesPanel, { idPrefix: 'x', allowances: null, failed: true }))).toContain('No pudimos cargar tus límites de uso. Puedes seguir usando la escena.');
  });
});

describe('T2416 fecha de renovacion con reloj inyectado (la UI no lee Date)', () => {
  const NOW = Date.parse('2026-11-06T18:00:00.000Z');
  it('[AD-17-15] calendario: MONTH «el 1 de diciembre», WEEK con dia de la semana, DAY «mañana»; otro anio lo incluye', () => {
    expect(calendarRenewalText(RESETS, 'MONTH', NOW)).toBe('el 1 de diciembre');
    expect(calendarRenewalText('2026-12-07T05:00:00.000Z', 'WEEK', NOW)).toBe('el lunes, 7 de diciembre');
    expect(calendarRenewalText(RESETS, 'DAY', NOW)).toBe('mañana');
    expect(calendarRenewalText('2027-01-01T05:00:00.000Z', 'MONTH', NOW)).toBe('el 1 de enero de 2027');
    expect(calendarRenewalText(null, 'MONTH', NOW)).toBeNull();
  });

  it('[AD-17-24] ventana movil: hoy, mañana o fecha, con la hora en America/Bogota', () => {
    expect(rollingRenewalText('2026-11-06T20:40:00.000Z', NOW)).toBe('hoy a las 3:40 p. m.');
    expect(rollingRenewalText('2026-11-07T20:40:00.000Z', NOW)).toBe('mañana a las 3:40 p. m.');
    expect(rollingRenewalText('2026-11-09T20:40:00.000Z', NOW)).toBe('el 9 de noviembre a las 3:40 p. m.');
    expect(rollingRenewalText(null, NOW)).toBeNull();
    expect(waitSpan(42)).toBe('42 segundos');
    expect(waitSpan(1)).toBe('1 segundo');
    expect(waitSpan(3_601)).toBe('2 horas');
  });
});

describe('T2416 mensajes por causa (AD-17-28)', () => {
  it('[SC-017-013] los 7 mensajes con datos usan la ventana del antiabuso cuando existe y el Retry-After cuando no; nunca «409» ni dinero', () => {
    const exhausted = base({ failedForScene: rolling(0, 10, '2026-11-06T20:40:00.000Z') });
    const NOW = Date.parse('2026-11-06T18:00:00.000Z');
    expect(sceneBlockMessage('ERR-SCENE-FAILED-LIMIT', exhausted, 3_600, NOW)).toContain('Podrás intentarlo de nuevo hoy a las 3:40 p. m.');
    expect(sceneBlockMessage('ERR-SCENE-FAILED-LIMIT', base(), 5_400, NOW)).toContain('Podrás intentarlo de nuevo en 2 horas.');
    expect(sceneBlockMessage('ERR-SCENE-SPEND-CAP-REACHED', base(), undefined, NOW)).toContain('Podrás generar de nuevo a partir del 1 de diciembre.'); // el hallazgo del E2E: «a partir de el»
    expect(sceneBlockMessage('ERR-SCENE-COOLDOWN-ACTIVE', base(), 42, NOW)).toContain('Podrás pedir otra en 42 segundos.');
    expect(sceneBlockMessage('ERR-SCENE-ACTOR-LIMIT', base(), undefined, NOW)).toContain('Iniciaste 15 intentos en las últimas 24 horas.');
    for (const code of SCENE_BLOCK_CODES) expect(sceneBlockMessage(code, base(), 60, NOW), code).not.toMatch(MONEY);
  });

  it('[AD-17-28] sin getSceneAllowances cada codigo tiene su respaldo propio, distinto entre si, sin cifras ni «409»; el cuerpo del servidor nunca se usa', () => {
    const texts = SCENE_BLOCK_CODES.map((code) => sceneBlockMessage(code, null));
    expect(new Set(texts).size).toBe(7);
    for (const text of texts) {
      expect(text).not.toMatch(MONEY);
      expect(text).not.toMatch(/inesperado|cambios parciales/i);
      expect(text).not.toMatch(/\b(?!24\b)\d+\b/); // sin cifras propias del usuario; «24 horas» es la ventana fija
    }
    for (const code of ['ERR-SCENE-SPEND-CAP-REACHED', 'ERR-SCENE-COOLDOWN-ACTIVE', 'ERR-SCENE-FAILED-LIMIT', 'ERR-SCENE-CLOSED-LIMIT', 'ERR-SCENE-ACTOR-LIMIT']) {
      expect(sceneProblemMessage(code), code).not.toMatch(MONEY);
      expect(sceneProblemMessage(code), code).not.toMatch(/inesperado|cambios parciales/i);
    }
  });
});
