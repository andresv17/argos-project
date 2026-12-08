/**
 * T3310 (022, Bloque F, #34): rojos de dominio puro de Sugerencias. Texto (1..1000, solo texto), cupo diario por dia civil Bogota, cupo de pendientes DERIVADO por grupo efectivo con fusiones
 * y sin ciclos (EDGE-022-007), orden de decision del cupo (derivada (d)), operador de presentacion aleatorio con 0/1/n activos (EDGE-022-008, decision 10: sin identidad en BD) y retencion constante.
 *
 * @implements REQ-SUG22-002, REQ-SUG22-003, REQ-SUG22-008, REQ-SUG22-009, EDGE-022-007, EDGE-022-008, INV-022-008
 */
import { describe, expect, it } from 'vitest';
import {
  OPERATOR_MESSAGE_MAX_CHARS,
  OPERATOR_NAME_MAX_CHARS,
  PUBLIC_TITLE_MAX_CHARS,
  SUGGESTION_DAILY_LIMIT_DEFAULT,
  SUGGESTION_PENDING_CAP_DEFAULT,
  SUGGESTION_RETENTION_MONTHS,
  SUGGESTION_TEXT_MAX_CHARS,
  validateOperatorInput,
  validatePublicTitle,
  validateSuggestionText,
} from '../../../src/domain/suggestions/suggestion-limits.ts';
import { bogotaDayBounds, decideSuggestionQuota } from '../../../src/domain/suggestions/suggestion-quota.ts';
import { canMergeInto, countPendingForUser, effectiveGroupId, type GroupNode } from '../../../src/domain/suggestions/suggestion-groups.ts';
import { canRemoveOperator, pickOperator, type OperatorNode } from '../../../src/domain/suggestions/suggestion-operators.ts';

const g = (id: string, status: GroupNode['status'], mergedInto: string | null = null): GroupNode => ({ id, status, mergedInto });
const map = (...groups: GroupNode[]): ReadonlyMap<string, GroupNode> => new Map(groups.map((x) => [x.id, x]));
const op = (id: string, active: boolean): OperatorNode => ({ id, active });

describe('T3310 constantes y texto [REQ-SUG22-002, REQ-SUG22-008, INV-022-008]', () => {
  it('valores iniciales de D22-09 y retencion constante de 12 meses (no parametro)', () => {
    expect([SUGGESTION_TEXT_MAX_CHARS, SUGGESTION_DAILY_LIMIT_DEFAULT, SUGGESTION_PENDING_CAP_DEFAULT, SUGGESTION_RETENTION_MONTHS]).toEqual([1000, 2, 5, 12]);
    expect([PUBLIC_TITLE_MAX_CHARS, OPERATOR_MESSAGE_MAX_CHARS, OPERATOR_NAME_MAX_CHARS]).toEqual([120, 600, 80]);
  });
  it('texto: recorta, acepta 1000, rechaza vacio, solo espacios, 1001, control y no textual; no interpreta HTML (se guarda tal cual)', () => {
    expect(validateSuggestionText('  Quiero recordatorios  ')).toEqual({ ok: true, text: 'Quiero recordatorios' });
    expect(validateSuggestionText('<img src=x onerror=alert(1)>')).toEqual({ ok: true, text: '<img src=x onerror=alert(1)>' });
    expect(validateSuggestionText('a'.repeat(1000)).ok).toBe(true);
    for (const bad of ['', '   \n ', 'a'.repeat(1001), 'hola\u0000x', 'hola\u001bx', 7, null, undefined]) expect(validateSuggestionText(bad), String(bad)).toEqual({ ok: false });
  });
  it('titulo publico: 1..120 recortado, null lo retira, 121 o control se rechaza', () => {
    expect(validatePublicTitle('  Mas recordatorios ')).toEqual({ ok: true, title: 'Mas recordatorios' });
    expect(validatePublicTitle(null)).toEqual({ ok: true, title: null });
    for (const bad of ['', '  ', 'a'.repeat(121), 'x\u0000', 5, undefined]) expect(validatePublicTitle(bad), String(bad)).toEqual({ ok: false });
  });
  it('personaje: nombre 1..80 y mensaje 1..600 obligatorios; sin campos de identidad (solo name, message, position, active)', () => {
    expect(validateOperatorInput({ name: ' Mara ', message: 'Hola', position: 3, active: false })).toEqual({ ok: true, value: { name: 'Mara', message: 'Hola', position: 3, active: false } });
    expect(validateOperatorInput({ name: 'Mota', message: 'Hola' })).toEqual({ ok: true, value: { name: 'Mota', message: 'Hola', position: 0, active: true } });
    for (const bad of [{ name: '', message: 'x' }, { name: 'a'.repeat(81), message: 'x' }, { name: 'n', message: 'a'.repeat(601) }, { name: 'n', message: 'x', email: 'a@b.co' }, { name: 'n', message: 'x', position: 1001 }, null, 'x']) expect(validateOperatorInput(bad), JSON.stringify(bad)).toEqual({ ok: false });
  });
});

describe('T3310 cupo diario: dia civil America/Bogota [REQ-SUG22-008, EDGE-022-006]', () => {
  it('el dia civil Bogota [00:00, 24:00) es [05:00Z, 05:00Z del dia siguiente)', () => {
    expect(bogotaDayBounds('2026-12-07')).toEqual({ fromIso: '2026-12-07T05:00:00.000Z', toIso: '2026-12-08T05:00:00.000Z' });
    expect(bogotaDayBounds('2026-12-31').toIso).toBe('2027-01-01T05:00:00.000Z');
    expect(bogotaDayBounds('2028-02-28').toIso).toBe('2028-02-29T05:00:00.000Z');
  });
  it('orden de decision (derivada d): diario antes que pendientes; con cupo libre en ambos, devuelve lo restante', () => {
    expect(decideSuggestionQuota({ dailyUsed: 2, dailyLimit: 2, pendingUsed: 5, pendingCap: 5 })).toEqual({ ok: false, reason: 'DAILY' });
    expect(decideSuggestionQuota({ dailyUsed: 1, dailyLimit: 2, pendingUsed: 5, pendingCap: 5 })).toEqual({ ok: false, reason: 'PENDING' });
    expect(decideSuggestionQuota({ dailyUsed: 1, dailyLimit: 2, pendingUsed: 3, pendingCap: 5 })).toEqual({ ok: true, dailyRemaining: 0, pendingRemaining: 1 });
    expect(decideSuggestionQuota({ dailyUsed: 0, dailyLimit: 2, pendingUsed: 0, pendingCap: 5 })).toEqual({ ok: true, dailyRemaining: 1, pendingRemaining: 4 });
  });
  it('limites no enteros positivos cierran en falso (fail-closed)', () => {
    expect(decideSuggestionQuota({ dailyUsed: 0, dailyLimit: 0, pendingUsed: 0, pendingCap: 5 })).toEqual({ ok: false, reason: 'DAILY' });
    expect(decideSuggestionQuota({ dailyUsed: 0, dailyLimit: 2, pendingUsed: 0, pendingCap: Number.NaN })).toEqual({ ok: false, reason: 'PENDING' });
  });
});

describe('T3310 grupo efectivo y cupo de pendientes derivado [REQ-SUG22-009, EDGE-022-007]', () => {
  it('sin fusion el grupo efectivo es el propio; con cadena A->B->C resuelve el destino final', () => {
    const m = map(g('A', 'Duplicate / Grouped', 'B'), g('B', 'Duplicate / Grouped', 'C'), g('C', 'Pending Review'), g('D', 'Planned'));
    expect(effectiveGroupId('D', m)).toBe('D');
    expect(effectiveGroupId('A', m)).toBe('C');
  });
  it('destino borrado (merged_into NULL por SET NULL) o ausente: el grupo efectivo es el ultimo alcanzable; ciclo = null', () => {
    expect(effectiveGroupId('A', map(g('A', 'Duplicate / Grouped', null)))).toBe('A');
    expect(effectiveGroupId('A', map(g('A', 'Duplicate / Grouped', 'Z')))).toBe('A');
    expect(effectiveGroupId('A', map(g('A', 'Duplicate / Grouped', 'B'), g('B', 'Duplicate / Grouped', 'A')))).toBeNull();
    expect(effectiveGroupId('X', map())).toBeNull();
  });
  it('cuenta solo sugerencias cuyo grupo efectivo esta en Pending Review; al pasar el destino a Planned/In Progress/Done/Declined el cupo se libera', () => {
    const own = ['A', 'B', 'D', 'D'];
    for (const [status, pending] of [['Pending Review', 4], ['Planned', 1], ['In Progress', 1], ['Done', 1], ['Declined', 1]] as const) {
      const m = map(g('A', 'Duplicate / Grouped', 'C'), g('B', 'Duplicate / Grouped', 'C'), g('C', status), g('D', 'Pending Review'));
      expect(countPendingForUser(own, m), status).toBe(pending);
    }
  });
  it('un grupo Duplicate sin destino alcanzable no cuenta como pendiente', () => {
    expect(countPendingForUser(['A'], map(g('A', 'Duplicate / Grouped', null)))).toBe(0);
  });
  it('fusionar: rechaza a si mismo y a un descendiente (ciclo); acepta destino no emparentado; solo destino alcanzable', () => {
    const m = map(g('A', 'Duplicate / Grouped', 'B'), g('B', 'Pending Review'), g('C', 'Pending Review'), g('D', 'Duplicate / Grouped', 'C'));
    expect(canMergeInto('B', 'B', m)).toBe(false);
    expect(canMergeInto('B', 'A', m)).toBe(false); // A ya esta fusionado en B: B->A seria un ciclo
    expect(canMergeInto('C', 'D', m)).toBe(false);
    expect(canMergeInto('B', 'C', m)).toBe(true);
    expect(canMergeInto('B', 'ZZ', m)).toBe(false);
  });
});

describe('T3310 personaje de presentacion [REQ-SUG22-003, EDGE-022-008, decision 10]', () => {
  it('0 activos = null; 1 activo siempre el mismo; n activos reparte por el aleatorio inyectado, ignorando inactivos', () => {
    expect(pickOperator([], 0.5)).toBeNull();
    expect(pickOperator([op('a', false)], 0.5)).toBeNull();
    expect(pickOperator([op('a', true)], 0.99)?.id).toBe('a');
    const ops = [op('a', true), op('x', false), op('b', true), op('c', true)];
    expect(pickOperator(ops, 0)?.id).toBe('a');
    expect(pickOperator(ops, 0.34)?.id).toBe('b');
    expect(pickOperator(ops, 0.999999)?.id).toBe('c');
    expect(pickOperator(ops, 1)?.id).toBe('c');
    expect(pickOperator(ops, -1)?.id).toBe('a');
  });
  it('no se puede borrar ni desactivar el ultimo activo (>= 1 activo)', () => {
    const ops = [op('a', true), op('b', false)];
    expect(canRemoveOperator(ops, 'a')).toBe(false);
    expect(canRemoveOperator(ops, 'b')).toBe(true);
    expect(canRemoveOperator([op('a', true), op('c', true)], 'a')).toBe(true);
  });
});
