/**
 * T2721 (020, Bloque A): sin `READ_ALERTS` (solo `READER`) un visitante de un Tipi ajeno no ve alerta, contador ni «Sin alertas» en ninguna vista de la matriz de T2720
 * (diagnóstico T2720 del bloque A). Servidor: el resumen neutro y `alert: null` por rol (017, sin cambios); cliente: se oculta cada bloque. Roles: READER, CAREGIVER, ADMIN, OWNER.
 *
 * @implements REQ-UXM20-009, INV-020-002
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { sanitaryAlertViewFor } from '../../../src/application/use-cases/use-case-support.ts';
import { readFileSync } from 'node:fs';
import { PetCardList } from '../../../src/presentation/web/components/PetCards.tsx';
import { PetDashboard } from '../../../src/presentation/web/components/PetDashboard.tsx';
import { canSeeAlerts, householdAlertsText } from '../../../src/presentation/web/view-model.ts';
import { card, dashboard } from './presentation-fixtures.ts';

const ROLES = ['OWNER', 'ADMIN', 'CAREGIVER', 'READER'] as const;
const noop = (): void => undefined;
const asyncNoop = async (): Promise<void> => undefined;
const dash = (role: (typeof ROLES)[number], tab: 'weights' | 'vaccinations'): string => renderToStaticMarkup(h(PetDashboard, { dashboard: dashboard(role), activeTab: tab, onTabChange: noop, onAddRecord: asyncNoop, onEdit: noop, onDelete: noop }));
const rail = (role: (typeof ROLES)[number]): string => renderToStaticMarkup(h(PetCardList, { cards: [card('p9', 'Luna', { role, owner: 'c0000000-0000-4000-8000-0000000000aa', ownerName: 'María' })], activePetId: null, onSelect: noop }));

const records = {
  vaccinations: [{ id: 'v1', petId: 'p', category: 'VACCINE', vaccineName: 'Rabia', appliedAt: '2026-01-01', nextBoosterAt: '2026-10-01', batchOrClinic: null, veterinarianName: null, veterinarianLicense: null, notes: null, createdAt: '2026-01-01T00:00:00.000Z' }],
  dewormings: [],
} as unknown as Parameters<typeof sanitaryAlertViewFor>[2];

describe('[REQ-UXM20-009] servidor: solo READER recibe el resumen neutro y alert null (017)', () => {
  it.each(ROLES)('rol %s', (role) => {
    const view = sanitaryAlertViewFor(role, false, records, '2026-11-05');
    if (role === 'READER') {
      expect(view.alertsSummary).toEqual({ overdueCount: 0, dueSoonCount: 0, upToDateCount: 0, totalActiveAlerts: 0 });
      expect(view.vaccinations.map((e) => e.alert)).toEqual([null]);
    } else {
      expect(view.alertsSummary.overdueCount).toBe(1);
      expect(view.vaccinations[0]?.alert?.status).toBe('OVERDUE');
    }
  });
});

describe('[REQ-UXM20-009][INV-020-002] cliente: canSeeAlerts espeja READ_ALERTS', () => {
  it('[INV-020-002][REQ-UXM20-009] OWNER, ADMIN y CAREGIVER ven alertas; READER no', () => {
    expect(ROLES.map((r) => [r, canSeeAlerts(r)])).toEqual([['OWNER', true], ['ADMIN', true], ['CAREGIVER', true], ['READER', false]]);
  });
});

describe('[REQ-UXM20-009][INV-020-002] cliente: matriz de vistas por rol', () => {
  it.each(ROLES)('riel de mascotas, rol %s', (role) => {
    const html = rail(role);
    if (canSeeAlerts(role)) expect(html).toContain('Alertas: ');
    else expect(html).not.toMatch(/Alertas:|vencida|próxima/);
  });
  it.each(ROLES)('tarjeta «Estado de vacunación», rol %s', (role) => {
    const html = dash(role, 'weights');
    if (canSeeAlerts(role)) {
      expect(html).toContain('Estado de vacunación');
      expect(html).toContain('alertas activas');
    } else {
      expect(html).not.toMatch(/Estado de vacunación|alertas activas|Todo al día|Sin alertas/);
    }
  });
  it.each(ROLES)('semáforo del registro de vacunas, rol %s', (role) => {
    const html = dash(role, 'vaccinations');
    if (canSeeAlerts(role)) expect(html).toContain('data-alert-status');
    else expect(html).not.toMatch(/data-alert-status|Sin próxima fecha/);
    expect(html).toContain('Rabia'); // el historial sigue visible (MEDIA-1 oracle T2313)
  });
  it('resumen del Tipi: solo cuentan mascotas legibles; si ninguna lo es, la frase se oculta (null) en vez de «Ninguna mascota requiere atención»', () => {
    const readable = { ...card('a', 'A', { role: 'ADMIN' }), alertsSummary: { overdueCount: 2, dueSoonCount: 0, upToDateCount: 0, totalActiveAlerts: 2 } };
    const hidden = { ...card('b', 'B', { role: 'READER' }), alertsSummary: { overdueCount: 0, dueSoonCount: 0, upToDateCount: 0, totalActiveAlerts: 0 } };
    expect(householdAlertsText([hidden])).toBeNull();
    expect(householdAlertsText([readable, hidden])).toBe('Alertas: 2 vencidas · 0 próximas');
    expect(householdAlertsText([{ ...hidden, myRole: 'CAREGIVER' }])).toBe('Ninguna mascota requiere atención');
  });
  it('[REQ-DEU21-003] una fila sin `myRole` (undefined) NO es legible: ni cuenta ni dice «Ninguna mascota requiere atención»', () => {
    const noRole = { profile: { lifeStatus: 'ALIVE' } as never, alertsSummary: { overdueCount: 3, dueSoonCount: 1, upToDateCount: 0, totalActiveAlerts: 4 } };
    expect(householdAlertsText([noRole])).toBeNull();
    const readable = { ...card('a', 'A', { role: 'ADMIN' }), alertsSummary: { overdueCount: 2, dueSoonCount: 0, upToDateCount: 0, totalActiveAlerts: 2 } };
    expect(householdAlertsText([readable, noRole])).toBe('Alertas: 2 vencidas · 0 próximas');
  });
  it('alergias críticas: la ficha de consulta no monta el bloque sin READ_ALERTS (el servidor entrega [] y «No hay alergias críticas» sería falso consuelo)', () => {
    expect(readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8')).toMatch(/consult === undefined \|\| !canSeeAlerts\(dashboard\.myRole\)/);
  });
});
