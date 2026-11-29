import { describe, expect, it } from 'vitest';
import {
  INVITEE_SEARCH_MIN_CHARS,
  inviteeSearchDayKey,
  normalizeInviteeQuery,
  selectPetInvitees,
} from '../../src/domain/sharing/invitee-search-policy.ts';
import {
  CO_OWNER_UNRESOLVED_RETENTION_DAYS,
  INVITEE_SEARCH_DAILY_CAP,
  INVITEE_SEARCH_IP_RETENTION_DAYS,
  INVITEE_SEARCH_MAX_RESULTS_PET,
} from '../../src/domain/platform/feature-015-limits.ts';
import { INVITEE_SEARCH_MAX_RESULTS } from '../../src/domain/households/invitee-search.ts';

/**
 * T2032 (015, Bloque C, GH #88) pruebas ROJAS de la política pura de sugerencias de invitados (Q15-03 = A, C8) y de las constantes de la feature.
 * Rojas porque `src/domain/sharing/invitee-search-policy.ts` y `src/domain/platform/feature-015-limits.ts` aún no existen (T2033). Los NOMBRES de los exports
 * son la API SUPUESTA de esta prueba: si T2033 elige otros, se ajustan aquí por Caso B de /keymaker, sin tocar la regla que fijan los valores.
 *
 * @implements REQ-INV15-003, REQ-INV15-004, INV-INV15-001, EDGE-015-055; SC-015-008, SC-015-009
 */
describe('T2032 (1) política de sugerencias de co-propiedad (Q15-03)', () => {
  it('[REQ-INV15-004] mínimo de 3 caracteres tras recortar; menos de 3 no consulta (null)', () => {
    expect(INVITEE_SEARCH_MIN_CHARS).toBe(3);
    expect([normalizeInviteeQuery('pe'), normalizeInviteeQuery('  pe '), normalizeInviteeQuery(''), normalizeInviteeQuery('   ')]).toEqual([null, null, null, null]);
    expect(normalizeInviteeQuery('ped')).toBe('ped');
  });

  it('[REQ-INV15-004] normaliza: recorte, NFC y minúsculas (igual que normalizeUsername de 012)', () => {
    expect(normalizeInviteeQuery('  PeDrO ')).toBe('pedro');
    expect(normalizeInviteeQuery('Joséph')).toBe('joséph'); // NFC antes de minúsculas
    expect(normalizeInviteeQuery('ABC')).toBe('abc');
  });

  it('[REQ-INV15-004] el tope de co-propiedad es 8 y el del Tipi sigue siendo 5 (C8)', () => {
    expect(INVITEE_SEARCH_MAX_RESULTS_PET).toBe(8);
    expect(INVITEE_SEARCH_MAX_RESULTS).toBe(5);
  });

  it('[REQ-INV15-004][INV-INV15-001] solo cuentas ACTIVE (ausente = ACTIVE): PENDING y REJECTED nunca se sugieren, sin pista del motivo', () => {
    const picked = selectPetInvitees(
      [{ username: 'ana.a' }, { username: 'ana.b', accountStatus: 'ACTIVE' }, { username: 'ana.c', accountStatus: 'PENDING' }, { username: 'ana.d', accountStatus: 'REJECTED' }],
      [],
    );
    expect(picked).toEqual(['ana.a', 'ana.b']);
  });

  it('[REQ-INV15-004] excluye usernames dados (propietarios y ya invitados) sin distinguir mayúsculas, orden alfabético y tope 8', () => {
    const names = ['u7', 'u3', 'U1', 'u6', 'u2', 'u5', 'u4', 'u9', 'u8', 'u10'].map((username) => ({ username }));
    expect(selectPetInvitees(names, ['u2', 'U3'])).toEqual(['U1', 'u10', 'u4', 'u5', 'u6', 'u7', 'u8', 'u9']);
    expect(selectPetInvitees(names, [])).toHaveLength(8);
    expect(selectPetInvitees([], [])).toEqual([]);
  });

  it('[REQ-INV15-004] el prefijo es literal: coincide solo al inicio y los comodines LIKE no se interpretan', () => {
    const names = ['pedro_a', 'pedroXa', 'xpedro', '%edro', 'pedro.a'].map((username) => ({ username }));
    expect(selectPetInvitees(names, [], { prefix: 'pedro_' })).toEqual(['pedro_a']);
    expect([...selectPetInvitees(names, [], { prefix: 'ped' })].sort()).toEqual(['pedro.a', 'pedro_a', 'pedroXa']);
    expect(selectPetInvitees(names, [], { prefix: '%ed' })).toEqual(['%edro']);
  });
});

describe('T2032 (7, 19) constantes del tope diario y de la retención (EDGE-015-055, C3, C6)', () => {
  it('[EDGE-015-055] tope diario 300; retención de filas no resueltas 30 días; retención del contador por IP 2 días', () => {
    expect([INVITEE_SEARCH_DAILY_CAP, CO_OWNER_UNRESOLVED_RETENTION_DAYS, INVITEE_SEARCH_IP_RETENTION_DAYS]).toEqual([300, 30, 2]);
  });

  it('[EDGE-015-055] la clave del día es el día civil de America/Bogota: 04:59Z sigue el día anterior y 05:00Z abre el siguiente', () => {
    expect(inviteeSearchDayKey('2026-11-06T04:59:59.999Z')).toBe('2026-11-05');
    expect(inviteeSearchDayKey('2026-11-06T05:00:00.000Z')).toBe('2026-11-06');
  });
});
