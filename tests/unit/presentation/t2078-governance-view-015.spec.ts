/**
 * T2078 (Feature 015, Bloque F, [GH:#91]): reglas puras y literales de la gobernanza de /admin (`governance-view.ts`; acta `claude/sati-015-blocF-2026-11-29.md`, D1..D9 = A).
 * @implements REQ-ADM15-001, REQ-ADM15-002, REQ-ADM15-003, INV-ADM15-003, INV-ADM15-005, INV-ADM15-006
 */
import { describe, expect, it } from 'vitest';
import type { PersonView, SoloArbitrationView } from '../../../src/presentation/admin/governance-api.ts';
import {
  SOLO_BADGE,
  SOLO_BODY,
  SOLO_OUTCOME_LABEL,
  SOLO_OUTCOMES,
  absenceNeedsReason,
  canOfferEnable,
  canSubmitEnable,
  countdownText,
  forcedByConflict,
  formatBogota,
  indicatorFor,
  isValidPersonId,
  personStatusText,
  soloEnabledSuccess,
  soloFailureText,
  soloKind,
  validateAbsenceDays,
} from '../../../src/presentation/admin/governance-view.ts';

const view = (over: Partial<SoloArbitrationView> = {}): SoloArbitrationView => ({
  disputeId: '11111111-1111-4111-8111-111111111111',
  state: 'BLOCKED',
  activeAdminsWithPersonId: 1,
  dualControlRequired: false,
  outcome: null,
  enabledAt: null,
  executesAfter: null,
  enableCount: 0,
  version: 0,
  ...over,
});

describe('T2078 estado de presentación (STATE-ADMSOLO15-001)', () => {
  it('[REQ-ADM15-003] cada estado del servidor y cada caso de BLOCKED tiene su insignia literal', () => {
    const table: ReadonlyArray<readonly [Partial<SoloArbitrationView>, string]> = [
      [{}, 'Sin habilitar'],
      [{ enableCount: 2 }, 'Límite alcanzado'],
      [{ dualControlRequired: true }, 'Requiere control dual'],
      [{ activeAdminsWithPersonId: 0 }, 'Falta tu identificador'],
      [{ state: 'SOLO_ENABLED' }, 'Aviso en curso'],
      [{ state: 'SOLO_EXECUTABLE' }, 'Lista para ejecutar'],
      [{ state: 'EXECUTED' }, 'Ejecutada'],
      [{ state: 'CANCELLED', enableCount: 1 }, 'Cancelada'],
      [{ state: 'SUPERSEDED_BY_DUAL' }, 'Pasó a control dual'],
      [{ state: 'MOOT' }, 'Cerrada sin efecto'],
    ];
    for (const [over, badge] of table) expect(SOLO_BADGE[soloKind(view(over))], JSON.stringify(over)).toBe(badge);
  });

  it('[INV-ADM15-003] «Requiere control dual» usa el texto genérico del catálogo, sin causa (D3 = A)', () => {
    expect(SOLO_BODY.DUAL).toBe('Esta disputa no puede resolverse con un solo administrador. Se requiere control dual.');
    expect(SOLO_BODY.DUAL.toLowerCase()).not.toMatch(/parte|segundo|titular|cuenta/);
    expect(SOLO_BODY.LIMIT).toBe('Esta disputa ya agotó las habilitaciones de arbitraje por administrador único.');
    expect(SOLO_BODY.MISSING_ID).toBe('Para usar esta vía necesitas un identificador de persona asignado a tu cuenta.');
  });

  it('[REQ-ADM15-003] el formulario solo se ofrece sin habilitar o tras cancelar con habilitaciones restantes', () => {
    expect(canOfferEnable('OPEN', view())).toBe(true);
    expect(canOfferEnable('CANCELLED', view({ state: 'CANCELLED', enableCount: 1 }))).toBe(true);
    expect(canOfferEnable('CANCELLED', view({ state: 'CANCELLED', enableCount: 2 }))).toBe(false);
    for (const kind of ['LIMIT', 'DUAL', 'MISSING_ID', 'ENABLED', 'EXECUTABLE', 'EXECUTED', 'SUPERSEDED', 'MOOT'] as const) expect(canOfferEnable(kind, view()), kind).toBe(false);
  });

  it('[INV-ADM15-005] el desenlace no tiene valor por defecto, ofrece solo 3 opciones (sin terminar copropiedad) y exige motivo de hasta 500', () => {
    expect(SOLO_OUTCOMES).toEqual(['REJECT', 'ADD_CO_OWNER', 'REQUEST_CHANGE_PRINCIPAL']);
    expect(Object.values(SOLO_OUTCOME_LABEL).join(' ')).not.toContain('Terminar');
    expect(canSubmitEnable(null, 'motivo')).toBe(false);
    expect(canSubmitEnable('REJECT', '   ')).toBe(false);
    expect(canSubmitEnable('REJECT', 'x'.repeat(500))).toBe(true);
    expect(canSubmitEnable('REJECT', 'x'.repeat(501))).toBe(false);
  });

  it('[REQ-ADM15-003] un 409 de catálogo impone el estado local: tope, control dual, y «Pasó a control dual» si ocurre al ejecutar', () => {
    expect(forcedByConflict({ kind: 'CONFLICT', code: 'ERR-ADM15-SOLO-LIMIT' }, 'enable')).toBe('LIMIT');
    expect(forcedByConflict({ kind: 'CONFLICT', code: 'ERR-ADM15-SOLO-NOT-AVAILABLE' }, 'enable')).toBe('DUAL');
    expect(forcedByConflict({ kind: 'CONFLICT', code: 'ERR-ADM15-SOLO-NOT-AVAILABLE' }, 'execute')).toBe('SUPERSEDED');
    expect(forcedByConflict({ kind: 'CONFLICT', code: 'ERR-ADM15-SOLO-WINDOW-OPEN' }, 'execute')).toBeNull();
    expect(forcedByConflict({ kind: 'STALE' }, 'enable')).toBeNull();
    expect(soloKind(view({ state: 'SOLO_ENABLED' }), 'SUPERSEDED')).toBe('SUPERSEDED');
  });
});

describe('T2078 textos de error literales', () => {
  it('[INV-ADM15-004] un 403 no dice qué falló; 409, 422 y 429 tienen su texto del acta; la red usa el texto de la acción', () => {
    expect(soloFailureText({ kind: 'FORBIDDEN' }, 'enable')).toBe('No se pudo verificar tu identidad. Vuelve a intentarlo.');
    expect(soloFailureText({ kind: 'STALE' }, 'execute')).toBe('El estado cambió mientras lo veías. Actualizamos la pantalla; revisa y vuelve a intentarlo.');
    expect(soloFailureText({ kind: 'STALE' }, 'cancel')).toBe('Esta habilitación ya no se puede cancelar. Actualizamos la pantalla.');
    expect(soloFailureText({ kind: 'INVALID' }, 'enable')).toBe('Revisa el motivo (obligatorio, hasta 500 caracteres) y elige una decisión.');
    expect(soloFailureText({ kind: 'RATE_LIMITED' }, 'enable')).toBe('Hiciste muchos intentos seguidos. Espera un momento y vuelve a intentarlo.');
    expect(soloFailureText({ kind: 'CONFLICT', code: 'ERR-ADM15-SOLO-WINDOW-OPEN' }, 'execute')).toBe('La decisión se podrá ejecutar cuando termine la ventana de aviso.');
    expect(soloFailureText({ kind: 'NOT_FOUND' }, 'enable')).toBe('Esta disputa ya no existe.');
    expect(soloFailureText({ kind: 'FAILED' }, 'enable')).toBe('No pudimos habilitar el arbitraje. Vuelve a intentarlo.');
    expect(soloFailureText({ kind: 'FAILED' }, 'execute')).toBe('No pudimos ejecutar la decisión. Vuelve a intentarlo.');
  });
});

describe('T2078 fecha absoluta y cuenta atrás (D6 = A)', () => {
  it('[REQ-ADM15-003] la fecha lleva día de la semana, hora de 24 h y zona de Bogotá', () => {
    expect(formatBogota('2026-12-04T19:35:00.000Z')).toBe('viernes 4 dic a las 14:35 (hora de Bogotá)');
    expect(formatBogota('2026-12-05T04:05:00.000Z')).toBe('viernes 4 dic a las 23:05 (hora de Bogotá)');
    expect(formatBogota('no es fecha')).toBe('no es fecha');
  });

  it('[REQ-ADM15-003] la cuenta atrás usa días y horas desde 24 h, horas y minutos después, y «menos de 1 minuto»', () => {
    const target = '2026-12-04T19:35:00.000Z';
    const at = (iso: string): number => Date.parse(iso);
    expect(countdownText(at('2026-11-29T19:35:00.000Z'), target)).toBe('Faltan 5 d 0 h');
    expect(countdownText(at('2026-11-29T16:05:00.000Z'), target)).toBe('Faltan 5 d 3 h');
    expect(countdownText(at('2026-12-04T05:00:00.000Z'), target)).toBe('Faltan 14 h 35 min');
    expect(countdownText(at('2026-12-04T19:34:30.000Z'), target)).toBe('Faltan menos de 1 minuto');
    expect(countdownText(at('2026-12-05T00:00:00.000Z'), target)).toBe('Faltan menos de 1 minuto');
  });

  it('[REQ-ADM15-003] el aviso de habilitación nombra el desenlace sellado y la fecha de ejecución', () => {
    const text = soloEnabledSuccess(view({ state: 'SOLO_ENABLED', outcome: 'REJECT', executesAfter: '2026-12-04T19:35:00.000Z' }));
    expect(text).toBe('Arbitraje habilitado. La decisión «Rechazar (sin cambios)» quedó sellada y se podrá ejecutar desde el viernes 4 dic a las 14:35 (hora de Bogotá).');
  });
});

describe('T2078 indicador y persona', () => {
  const person = (hasPersonId: boolean, n: number): PersonView => ({ delegateId: `00000000-0000-4000-8000-00000000000${n}`, hasPersonId, personIdMasked: null });
  it('[REQ-ADM15-004] «Administrador único» con menos de dos identificadores y «Control dual» desde dos, sin nombres', () => {
    expect(indicatorFor([]).label).toBe('Administrador único');
    expect(indicatorFor([person(true, 1), person(false, 2)]).label).toBe('Administrador único');
    expect(indicatorFor([person(true, 1), person(true, 2)]).label).toBe('Control dual');
    expect(indicatorFor([person(true, 1)]).text).toBe('Hay un solo administrador activo con identificador de persona. Las disputas de apropiación de microchip pueden usar el arbitraje por administrador único.');
  });

  it('[INV-ADM15-006] el estado muestra la máscara solo si el servidor la dio; si no, solo «Asignado»', () => {
    expect(personStatusText(null)).toBe('Sin asignar');
    expect(personStatusText({ ...person(false, 1) })).toBe('Sin asignar');
    expect(personStatusText({ ...person(true, 1), personIdMasked: 'abc…xyz' })).toBe('Asignado (abc…xyz)');
    expect(personStatusText(person(true, 1))).toBe('Asignado');
  });

  it('[REQ-ADM15-002] el identificador admite de 8 a 64 caracteres de letras, números, guion y guion bajo', () => {
    for (const ok of ['abcdefgh', 'a_b-c_d-e', 'A'.repeat(64)]) expect(isValidPersonId(ok), ok).toBe(true);
    for (const bad of ['abcdefg', 'A'.repeat(65), 'con espacio1', 'ñandú-1234', 'a.b.c.d.e.f']) expect(isValidPersonId(bad), bad).toBe(false);
  });
});

describe('T2078 parámetro de ausencia (D5 = A)', () => {
  it('[REQ-ADM15-001] valida entero canónico dentro de 14 a 180 y distingue formato de rango', () => {
    expect(validateAbsenceDays('14', 14, 180)).toBeNull();
    expect(validateAbsenceDays('180', 14, 180)).toBeNull();
    expect(validateAbsenceDays('13', 14, 180)).toBe('El valor indicado no está dentro del rango permitido para este parámetro.');
    expect(validateAbsenceDays('181', 14, 180)).toBe('El valor indicado no está dentro del rango permitido para este parámetro.');
    for (const raw of ['', '030', '1e2', '20.5', '-20', ' 20', 'abc']) expect(validateAbsenceDays(raw, 14, 180), raw).toBe('Escribe un número entero entre 14 y 180, sin espacios.');
  });

  it('[REQ-ADM15-001] el motivo se pide solo si el valor nuevo baja respecto del vigente', () => {
    expect(absenceNeedsReason('20', '30')).toBe(true);
    expect(absenceNeedsReason('30', '30')).toBe(false);
    expect(absenceNeedsReason('45', '30')).toBe(false);
    expect(absenceNeedsReason('', '30')).toBe(false);
  });
});
