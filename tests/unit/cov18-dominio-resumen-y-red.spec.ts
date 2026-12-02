import { describe, expect, it } from 'vitest';
import { normalizeClientIp } from '../../src/domain/sharing/client-ip.ts';
import { normalizeInviteeQuery, selectPetInvitees } from '../../src/domain/sharing/invitee-search-policy.ts';
import { hashesEqual } from '../../src/domain/sharing/share-token.ts';
import { epochMillis } from '../../src/domain/scene/utc-instant.ts';
import { nextQuotaWindow } from '../../src/domain/scene/quota-window.ts';
import { sanitizeBiography } from '../../src/domain/scene/sanitize-free-text.ts';
import { buildClinicalSummary, orderPetsForSummary, type SummaryPetInput } from '../../src/domain/summary/clinical-summary.ts';
import { ARGOS } from '../fixtures/application-harness.ts';
import { upgradePet } from '../fixtures/storage-upgrade.ts';
import type { PetRecordCollections } from '../../src/domain/pet/pet-invariants.ts';

/**
 * Cobertura de ramas de dominio (Feature 018, Bloque C, T2581; REQ-COV18-001, REQ-COV18-003): IP, búsqueda de invitados, instantes, biografía y resumen clínico.
 * @implements REQ-COV18-001, REQ-COV18-003
 */
describe('client-ip: normalización', () => {
  it('IPv6 completa, abreviada o inválida y IPv4 mapeada dan su clave /64 o «unknown»', () => {
    expect(normalizeClientIp('2001:db8:1:2:3:4:5:6')).toBe('2001:0db8:0001:0002::/64');
    expect(normalizeClientIp('::1')).toBe('0000:0000:0000:0000::/64');
    expect(normalizeClientIp('2001:db8::')).toBe('2001:0db8:0000:0000::/64');
    expect(normalizeClientIp('1:2:3:4:5:6:7')).toBe('unknown');
    expect(normalizeClientIp('1:2:3:4:5:6:7:8:9::')).toBe('unknown');
    expect(normalizeClientIp('1:2:3:4:5:6:7:8::')).toBe('unknown');
    expect(normalizeClientIp('zzzz::1')).toBe('unknown');
    expect(normalizeClientIp('::ffff:10.0.0.1')).toBe('10.0.0.1');
    expect(normalizeClientIp('  ')).toBe('unknown');
    expect(normalizeClientIp('no-es-ip')).toBe('unknown');
  });
});

describe('búsqueda de invitados y comparación de hashes', () => {
  it('el prefijo no textual no se consulta y los candidatos se ordenan sin distinguir mayúsculas', () => {
    expect(normalizeInviteeQuery(42)).toBeNull();
    expect(normalizeInviteeQuery(' AB ')).toBeNull();
    expect(normalizeInviteeQuery(' ÁbC ')).toBe('ábc');
    const candidates = [{ username: 'zoe' }, { username: 'Ana' }, { username: 'beto' }, { username: 'pend', accountStatus: 'PENDING' as const }, { username: 'bea' }];
    expect(selectPetInvitees(candidates, ['BEA'], { prefix: 'B' })).toEqual(['beto']);
    expect(selectPetInvitees(candidates, [], { max: 3 })).toEqual(['Ana', 'bea', 'beto']);
  });
  it('hashes de distinta longitud nunca son iguales y los iguales sí', () => {
    expect(hashesEqual('abc', 'abcd')).toBe(false);
    expect(hashesEqual('abc', 'abd')).toBe(false);
    expect(hashesEqual('abc', 'abc')).toBe(true);
  });
});

describe('instantes, ventanas y biografía', () => {
  it('un instante o una ventana con formato inválido lanzan RangeError y la ventana de diciembre cruza el año', () => {
    expect(() => epochMillis('2026-11-26 10:00')).toThrow(RangeError);
    expect(() => nextQuotaWindow('2026/11')).toThrow(RangeError);
    expect(nextQuotaWindow('2026-12')).toBe('2027-01');
    expect(nextQuotaWindow('2026-03')).toBe('2026-04');
  });
  it('una biografía que solo contiene delimitadores o espacios queda en null y la normal se conserva', () => {
    expect(sanitizeBiography(42)).toBeNull();
    expect(sanitizeBiography(' \t\n ')).toBeNull();
    expect(sanitizeBiography('  Le   gusta   correr  ')).toBe('Le gusta correr');
  });
});

describe('resumen clínico: orden y campos opcionales ausentes', () => {
  const empty: PetRecordCollections = { weights: [], bodyMeasurements: [], vaccinations: [], dewormings: [], medicalVisits: [], customParameters: [] };
  const base = upgradePet(ARGOS);
  const GEN = '2026-11-18T23:30:00.000Z';
  it('mascotas con el mismo nombre se ordenan por identificador y los registros por fecha descendente con desempate por id', () => {
    const a = { ...base, id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };
    const b = { ...base, id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' };
    expect(orderPetsForSummary([b, a]).map((p) => p.id)).toEqual([a.id, b.id]);
    expect(orderPetsForSummary([a, a]).length).toBe(2);
    const vacc = (id: string, appliedAt: string) => ({ id, petId: a.id, vaccineName: 'Rabia', appliedAt, notes: null }) as never;
    const input: SummaryPetInput = { pet: a, files: [], records: { ...empty, vaccinations: [vacc('v1', '2026-01-01'), vacc('v2', '2026-01-01'), vacc('v3', '2026-02-01')] } };
    const summary = buildClinicalSummary('HOUSEHOLD', [{ ...input, pet: b }, input], GEN, { includeMicrochip: false, includeClinicalFiles: false });
    expect(summary.pets.map((p) => p.profile.name)).toEqual([base.name, base.name]);
    const vaccinations = summary.pets[0]!.vaccinations;
    expect(vaccinations.map((v) => v.appliedAt)).toEqual(['2026-02-01', '2026-01-01', '2026-01-01']);
    expect(vaccinations[0]).toMatchObject({ nextBoosterAt: null, batchOrClinic: null, veterinarianName: null });
  });
  it('una mascota sin marca de fecha estimada ni vacunas con refuerzo informa los valores por defecto', () => {
    const pet = { ...base, birthDateIsEstimate: undefined } as never;
    const dew = { id: 'd1', petId: base.id, productBrand: 'X', dewormingType: 'INTERNAL', appliedAt: '2026-01-01', notes: null } as never;
    const summary = buildClinicalSummary('PET', [{ pet, files: [], records: { ...empty, dewormings: [dew] } }], GEN, { includeMicrochip: false, includeClinicalFiles: false });
    expect(summary.pets[0]!.profile.birthDateIsEstimate).toBe(false);
    expect(summary.pets[0]!.dewormings[0]).toMatchObject({ nextSuggestedDoseAt: null, batchOrClinic: null, veterinarianName: null });
  });
});
