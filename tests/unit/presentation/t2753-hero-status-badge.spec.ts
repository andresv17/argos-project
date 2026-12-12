/**
 * T2753 (020, Bloque B, `[GH:#134]`): badge dinamico del hero con `heroStatusBadge` (AD-20-07). Prioridad `En memoria` > `Emergencia activa` > `Perfil activo`; tabla de verdad exhaustiva.
 *
 * @implements REQ-QRF20-004
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PetDashboard } from '../../../src/presentation/web/components/PetDashboard.tsx';
import { heroStatusBadge } from '../../../src/presentation/web/view-model.ts';
import { dashboard } from './presentation-fixtures.ts';

const noop = (): void => undefined;
const render = (extra: Record<string, unknown>, lifeStatus: 'ALIVE' | 'DECEASED' = 'ALIVE'): string => {
  const base = dashboard('OWNER');
  const view = { ...base, profile: { ...base.profile, lifeStatus } };
  return renderToStaticMarkup(h(PetDashboard, { dashboard: view, activeTab: 'weights', onTabChange: noop, onAddRecord: async () => undefined, onEdit: noop, onDelete: noop, ...extra } as never));
};
const badgeOf = (markup: string): string => /data-testid="pet-hero-status"[^>]*>([^<]*)</.exec(markup)?.[1] ?? '';

describe('T2753 heroStatusBadge [REQ-QRF20-004]', () => {
  it.each([
    ['ALIVE', false, 'Perfil activo'],
    ['ALIVE', true, 'Emergencia activa'],
    ['DECEASED', false, 'En memoria'],
    ['DECEASED', true, 'En memoria'],
  ] as const)('[REQ-QRF20-004] tabla de verdad lifeStatus=%s emergencia=%s -> %s', (lifeStatus, emergencyCardOn, expected) => {
    expect(heroStatusBadge({ lifeStatus, emergencyCardOn })).toBe(expected);
  });
  it('[REQ-QRF20-004] campos ausentes o desconocidos se leen como viva y sin QR', () => {
    expect(heroStatusBadge({})).toBe('Perfil activo');
    expect(heroStatusBadge({ lifeStatus: null, emergencyCardOn: null })).toBe('Perfil activo');
    expect(heroStatusBadge({ lifeStatus: 'OTRO', emergencyCardOn: undefined })).toBe('Perfil activo');
    expect(heroStatusBadge({ lifeStatus: undefined, emergencyCardOn: true })).toBe('Emergencia activa');
  });
  it('[REQ-QRF20-004] el hero dibuja el badge segun el estado (sin QR por defecto)', () => {
    expect(badgeOf(render({}))).toBe('Perfil activo');
    expect(badgeOf(render({ emergencyCardOn: false }))).toBe('Perfil activo');
    expect(badgeOf(render({ emergencyCardOn: true }))).toBe('Emergencia activa');
    expect(badgeOf(render({ emergencyCardOn: true }, 'DECEASED'))).toBe('En memoria');
    expect(badgeOf(render({}, 'DECEASED'))).toBe('En memoria');
  });
  it('[REQ-QRF20-004] el color de la insignia sigue al estado: Emergencia activa roja (bg-danger), Perfil activo verde (bg-lime), En memoria translucida', () => {
    const classOf = (markup: string): string => /data-testid="pet-hero-status" class="([^"]*)"/.exec(markup)?.[1] ?? '';
    expect(classOf(render({ emergencyCardOn: true }))).toContain('bg-danger text-white');
    expect(classOf(render({ emergencyCardOn: false }))).toContain('bg-lime text-forest');
    expect(classOf(render({}, 'DECEASED'))).toContain('bg-white/20');
  });
  it('[REQ-QRF20-004] PetsPage alimenta el badge con el estado del QR y lo refresca al cambiarlo', () => {
    const src = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
    expect(src).toContain('emergencyCardOn={');
    expect(src).toContain('onChanged={() => void loadEmergencyStatus()}');
    expect(src).toContain("status.status === 'ON'");
  });
});
