import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SentInvitationsView, type SentInvitationItem } from '../../../src/presentation/web/components/SentInvitations.tsx';

/**
 * T2032 (5), (15), (16) (015, Bloque C, GH #88) pruebas ROJAS de «Invitaciones enviadas»: el componente `SentInvitations` (T2035) no existe todavía. `SentInvitationsView` es la
 * vista presentacional SUPUESTA (props `items`, `busy`, `onCancel`); sin DOM simulado (render estático y lectura del código fuente, como T1617/T1191). El estado y el marcador salen del
 * CONTRATO (`status`, `canCancel`, `ownerNotice`), no de comparar cadenas ni de deducir al invitador (C1).
 *
 * @implements REQ-INV15-001, REQ-INV15-005, INV-INV15-001, EDGE-015-057; SC-015-008, SC-015-011
 */
const SRC = (path: string): string => readFileSync(new URL(`../../../src/presentation/web/${path}`, import.meta.url), 'utf8');
const noop = (): void => undefined;
const row = (over: Partial<SentInvitationItem> & Pick<SentInvitationItem, 'id' | 'status'>): SentInvitationItem => ({
  username: 'ana', ownerNotice: null, sentAt: '2026-11-05T12:00:00.000Z', expiresAt: '2026-11-12T12:00:00.000Z', canCancel: over.status === 'INVITED', ...over,
});
const render = (items: readonly SentInvitationItem[], busy = false): string => renderToStaticMarkup(h(SentInvitationsView, { items, busy, onCancel: noop }));
const cancelButtons = (markup: string): number => (markup.match(/<button[^>]*>[^<]*Cancelar[^<]*<\/button>/g) ?? []).length;
const ID = (n: number): string => `55555555-5555-4555-8555-${String(n).padStart(12, '0')}`;

describe('T2032 (5) SentInvitations por estado y «Cancelar» solo en INVITED', () => {
  it('[REQ-INV15-001][SC-015-008] cada estado muestra su texto (no solo color): Pendiente, Vencida, Cancelada, Rechazada; el username se muestra con @', () => {
    const markup = render([
      row({ id: ID(1), status: 'INVITED', username: 'ana' }),
      row({ id: ID(2), status: 'EXPIRED', username: 'ben' }),
      row({ id: ID(3), status: 'CANCELLED', username: 'cleo' }),
      row({ id: ID(4), status: 'DECLINED', username: 'dan' }),
    ]);
    for (const text of ['@ana', '@ben', '@cleo', '@dan', 'Pendiente', 'Vencida', 'Cancelada', 'Rechazada']) expect(markup).toContain(text);
    expect(markup).toMatch(/<ul[^>]*aria-label="Invitaciones enviadas"/);
  });

  it('[REQ-INV15-001][INV-INV15-001] solo la fila INVITED con canCancel ofrece «Cancelar la invitación a @username»; EXPIRED, CANCELLED y DECLINED nunca, aunque canCancel llegue true', () => {
    const only = render([row({ id: ID(1), status: 'INVITED' })]);
    expect(cancelButtons(only)).toBe(1);
    expect(only).toMatch(/aria-label="Cancelar la invitación a @ana"/);
    const others = render([
      row({ id: ID(2), status: 'EXPIRED', canCancel: true }),
      row({ id: ID(3), status: 'CANCELLED', canCancel: true }),
      row({ id: ID(4), status: 'DECLINED', canCancel: true }),
      row({ id: ID(5), status: 'INVITED', canCancel: false }),
    ]);
    expect(cancelButtons(others)).toBe(0);
  });

  it('[REQ-INV15-001] lista vacía: mensaje claro; con busy los botones quedan deshabilitados; las regiones live (alert y status) están montadas desde el primer render', () => {
    const empty = render([]);
    expect(empty).toContain('No hay invitaciones enviadas.');
    expect(empty).toMatch(/role="status"/);
    expect(render([row({ id: ID(1), status: 'INVITED' })], true)).toMatch(/<button[^>]*disabled[^>]*>[^<]*Cancelar/);
  });

  it('[INV-INV15-001] la fila real y la no resuelta se pintan igual: la vista solo conoce id, username, estado, fechas y canCancel (sin ningún indicio de resolución)', () => {
    // El username aparece en el texto y en el aria-label del botón: se normalizan TODAS sus apariciones (la prueba original usaba replace de una sola).
    const a = render([row({ id: ID(1), status: 'INVITED', username: 'zz.nadie' })]).split(ID(1)).join('ID').split('zz.nadie').join('U');
    const b = render([row({ id: ID(2), status: 'INVITED', username: 'lucia.r' })]).split(ID(2)).join('ID').split('lucia.r').join('U');
    expect(a).toBe(b);
    expect(SRC('components/SentInvitations.tsx')).not.toMatch(/unresolved|resolved|exists|existe/i);
  });
});

describe('T2032 (15) marcador por ownerNotice (C1, N2 = A)', () => {
  it('[REQ-INV15-002][SC-015-011] con ownerNotice no nulo y username null pinta «Invitación enviada por otro titular» y nunca «@null» ni un username; sin botón de cancelar si canCancel es false', () => {
    const markup = render([row({ id: ID(1), status: 'INVITED', username: null, ownerNotice: 'SENT_BY_OTHER_OWNER', canCancel: false })]);
    expect(markup).toContain('Invitación enviada por otro titular');
    expect(markup).not.toMatch(/@null|@undefined|@<|null/);
    expect(cancelButtons(markup)).toBe(0);
  });

  it('[REQ-INV15-002][C1] el marcador depende SOLO de ownerNotice: con ownerNotice null y username presente no aparece, y el código no compara cadenas ni deduce al invitador', () => {
    expect(render([row({ id: ID(1), status: 'INVITED', username: 'ana' })])).not.toContain('Invitación enviada por otro titular');
    const src = SRC('components/SentInvitations.tsx');
    expect(src).toContain('ownerNotice');
    expect(src).not.toMatch(/invitedBy|currentUserId|SENT_BY_OTHER_OWNER['"]\s*===\s*|username\s*===/);
  });

  it('[REQ-INV15-001][C8] una fila vencida de otro titular muestra «Vencida» y el marcador a la vez', () => {
    const markup = render([row({ id: ID(1), status: 'EXPIRED', username: null, ownerNotice: 'SENT_BY_OTHER_OWNER', canCancel: false })]);
    expect(markup).toContain('Vencida');
    expect(markup).toContain('Invitación enviada por otro titular');
  });
});

describe('T2032 (16) CoOwners.tsx deja la cancelación a SentInvitations', () => {
  const coOwners = SRC('components/CoOwners.tsx');

  it('[REQ-INV15-001][C1] «Cancelar invitación a @username» ya no sale de ownership.coOwners (los titulares que no invitaron no lo ven)', () => {
    expect(coOwners).not.toContain('Cancelar invitación a @');
    expect(coOwners).not.toContain('Cancelar la invitación a @${row.username}');
    expect(coOwners).not.toMatch(/ownership\.coOwners[\s\S]{0,200}filter\(\(r\) => r\.status === 'INVITED'\)[\s\S]{0,400}cancelInvitation/);
  });

  it('[REQ-INV15-001] el panel monta SentInvitations para la mascota, y la cancelación por canCancel pasa por cancelSentCoOwnerInvitation', () => {
    expect(coOwners).toContain('<SentInvitations');
    expect(SRC('components/SentInvitations.tsx')).toContain('canCancel');
    expect(SRC('co-ownership-api.ts')).toMatch(/cancelSentInvitation|co-owner-invitations\/sent/);
  });

  it('[REQ-INV15-001] el Tipi también muestra SentInvitations en su pantalla de hogares', () => {
    expect(SRC('pages/HouseholdsPage.tsx')).toContain('<SentInvitations');
  });

  it('[REQ-INV15-001][H-C2] el Tipi muestra la lista también al ADMIN (no solo al propietario), con fuente memoizada y sin formulario de invitar', () => {
    const src = SRC('pages/HouseholdsPage.tsx');
    expect(src).toMatch(/current\.myRole === 'ADMIN' \? <HouseholdSentInvitations householdId=\{current\.household\.id\} \/>/);
    expect(src).toMatch(/useMemo\(\(\) => sentHouseholdInvitationsSource\(createCoOwnershipApi\(\), householdId\), \[householdId\]\)/);
    expect(src.match(/<InviteForm householdId/g)).toHaveLength(1); // el ADMIN no recibe el formulario de invitar, solo la lista
  });
});
