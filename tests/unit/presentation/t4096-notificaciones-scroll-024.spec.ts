/** 024 T4092/T4096 (REQ-NAV24-001..004, SC-024-010): logo como enlace sin Referer en todo layout y scroll exacto al título bajo la barra fija. */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PublicHeader } from '../../../src/presentation/web/components/PublicHeader.tsx';
import { resolveNotificationTarget } from '../../../src/presentation/web/notification-routes.ts';
import { WEB_NOTIFICATION_DESTINATIONS } from '../../../src/presentation/web/notification-destinations.ts';
import { ADMIN_NOTIFICATION_DESTINATIONS } from '../../../src/presentation/admin/admin-notification-destinations.ts';
import { deriveAdminNotifications } from '../../../src/presentation/admin/admin-notifications.ts';
import { ADMIN_SECTIONS } from '../../../src/presentation/admin/admin-sections.ts';
import { NOTIFICATION_TARGET_KINDS, NOTIFICATION_TYPE_CATEGORY } from '../../../src/domain/notifications/notification-policy.ts';

const read = (p: string): string => readFileSync(p, 'utf8');

describe('t4092 logo como enlace (REQ-NAV24-001)', () => {
  it('PublicHeader (vistas con token y públicas) envuelve el logo en un enlace a / sin Referer', () => {
    const html = renderToStaticMarkup(h(PublicHeader, {}));
    expect(html).toMatch(/<a href="\/"[^>]*referrerPolicy="no-referrer"|<a href="\/"[^>]*referrerpolicy="no-referrer"/i);
    expect(html).not.toMatch(/href="\/[^"]+"/);
    expect(html).not.toContain('?');
  });
  it.each([
    ['src/presentation/web/pages/AppShell.tsx', /<Link to="\/" referrerPolicy="no-referrer"/],
    ['src/presentation/admin/AdminPortal.tsx', /<a href="\/admin" referrerPolicy="no-referrer"/],
  ])('%s: el logo es un enlace sin Referer', (file, pattern) => {
    expect(read(file)).toMatch(pattern);
  });
});

describe('t4096 destinos de notificación y scroll exacto (REQ-NAV24-002..004)', () => {
  const UUID = '3f2b8c1e-5a4d-4e6f-8a9b-0c1d2e3f4a5b';
  it('la matriz web coincide con el mapeo de rutas (QR abre la pestaña QR con ancla)', () => {
    expect(resolveNotificationTarget({ kind: 'PET_QR', ref: UUID })).toEqual({ kind: 'ROUTE', path: `/?pet=${UUID}&tab=qr#contactos-qr` });
    expect(resolveNotificationTarget({ kind: 'ACCOUNT_NOTIFICATIONS', ref: null })).toEqual({ kind: 'ROUTE', path: '/cuenta#notificaciones' });
    expect(WEB_NOTIFICATION_DESTINATIONS.find((d) => d.kind === 'PET_QR')?.types).toContain('QR_CONTACT_LEFT');
  });
  /** Etiqueta de apertura del elemento cuyo `id` es el título destino (no cualquier `scroll-mt` del archivo). */
  const titleTag = (src: string, titleId: string): string | null => {
    const needle = titleId === '<grupo>-title' ? 'id={`${id}-title`}' : titleId === 'care-title-<petId>' ? 'id={`care-title-${petId}`}' : `id="${titleId}"`;
    const at = src.indexOf(needle);
    if (at < 0) return null;
    const start = src.lastIndexOf('<', at);
    const end = src.indexOf('>', at);
    return src.slice(start, end + 1);
  };
  it('todo destino con título reserva scroll-mt en ESE título bajo la barra fija de escritorio (lg:scroll-mt-24)', () => {
    let checked = 0;
    for (const dest of WEB_NOTIFICATION_DESTINATIONS) {
      if (dest.source === null || dest.titleId === null) continue;
      const tag = titleTag(read(dest.source), dest.titleId);
      expect(typeof tag, `${dest.kind}: no existe el título ${dest.titleId} en ${dest.source}`).toBe('string');
      expect(tag, dest.kind).toMatch(/\bscroll-mt-6\b/);
      expect(tag, dest.kind).toMatch(/\blg:scroll-mt-24\b/);
      checked += 1;
    }
    expect(checked).toBe(5);
  });
  it('[REQ-NAV24-003] PET_CARE abre la pestaña Modo cuidador y PET_RECORDS la de Registro, con ancla (Resolución 6)', () => {
    expect(resolveNotificationTarget({ kind: 'PET_CARE', ref: UUID })).toEqual({ kind: 'ROUTE', path: `/?pet=${UUID}&tab=cuidador#cuidados` });
    expect(resolveNotificationTarget({ kind: 'PET_RECORDS', ref: UUID })).toEqual({ kind: 'ROUTE', path: `/?pet=${UUID}&tab=registro#registros` });
    expect(resolveNotificationTarget({ kind: 'PET', ref: UUID })).toEqual({ kind: 'ROUTE', path: `/?pet=${UUID}` });
    expect(resolveNotificationTarget({ kind: 'PET_CARE', ref: 'no-es-uuid' })).toEqual({ kind: 'NEUTRAL' });
    for (const kind of ['PET_CARE', 'PET_RECORDS']) {
      const d = WEB_NOTIFICATION_DESTINATIONS.find((x) => x.kind === kind);
      expect(d?.tab, kind).toBe(kind === 'PET_CARE' ? 'cuidador' : 'registro');
      expect(d?.route, kind).toContain(`tab=${d?.tab}`);
    }
    expect(WEB_NOTIFICATION_DESTINATIONS.find((d) => d.kind === 'PET_RECORDS')?.types).toEqual(['RECORD_CREATED', 'VACCINE_DUE_SOON', 'DEWORMING_DUE_SOON']);
  });
  it('[REQ-NAV24-003] la ficha hace scroll al ancla de cuidados y registros una vez cargada', () => {
    const src = read('src/presentation/web/pages/PetsPage.tsx');
    expect(src).toContain("location.hash === '#cuidados'");
    expect(src).toContain("location.hash === '#registros'");
    expect(src).toContain('target.scrollIntoView?.({ block:');
  });
  it('[REQ-NAV24-003] el ancla explícita se respeta: PetsPage la aplica tras el scroll al inicio del cambio de pestaña y una sola vez por aviso', () => {
    const dash = read('src/presentation/web/components/PetDashboard.tsx');
    const page = read('src/presentation/web/pages/PetsPage.tsx');
    expect(dash).toContain('window.scrollTo(0, 0);'); // efecto de layout del hijo: corre antes que el efecto del ancla del padre
    expect(page).toContain('fichaAnchorDone.current === location.key');
    expect(page).toContain('fichaAnchorDone.current = location.key;');
  });
  it('la matriz web cubre EXACTAMENTE el catálogo real de tipos de aviso y de destinos del contrato', () => {
    const matrixTypes = WEB_NOTIFICATION_DESTINATIONS.flatMap((d) => d.types);
    expect([...matrixTypes].sort()).toEqual(Object.keys(NOTIFICATION_TYPE_CATEGORY).sort());
    expect(new Set(matrixTypes).size).toBe(matrixTypes.length);
    expect(WEB_NOTIFICATION_DESTINATIONS.map((d) => d.kind).sort()).toEqual([...NOTIFICATION_TARGET_KINDS].sort());
  });
  it('[EDGE-024-016] ancla o recurso inexistente: la resolución no inventa ancla ni ruta (pantalla neutra, sin error)', () => {
    expect(resolveNotificationTarget({ kind: 'SOLICITUDES', ref: 'seccion-borrada' })).toEqual({ kind: 'NEUTRAL' });
    expect(resolveNotificationTarget({ kind: 'PET_QR', ref: 'no-es-uuid' })).toEqual({ kind: 'NEUTRAL' });
    expect(resolveNotificationTarget({ kind: 'DESTINO_NUEVO', ref: null })).toEqual({ kind: 'NEUTRAL' });
    expect(resolveNotificationTarget(null)).toEqual({ kind: 'NEUTRAL' });
  });
  it('el panel QR hace scroll al título (no a la sección)', () => {
    const src = read('src/presentation/web/components/FinderContactsPanel.tsx');
    expect(src).toContain("titleRef.current?.scrollIntoView?.({ block: 'start' })");
    expect(src).not.toContain('sectionRef.current?.scrollIntoView');
  });
  it('/admin: los avisos derivados reales apuntan a una sección existente y la matriz coincide con ellos', () => {
    const derived = deriveAdminNotifications({
      registrations: { items: [{ registrationId: 'r1', requestedAt: '2026-12-14T10:00:00Z' }], nextCursor: null } as never,
      disputes: [{ disputeId: 'd1', createdAt: '2026-12-14T11:00:00Z', slaOverdue: false }] as never,
    });
    expect(derived.map((n) => n.kind).sort()).toEqual(ADMIN_NOTIFICATION_DESTINATIONS.map((d) => d.kind).sort());
    const sectionIds = ADMIN_SECTIONS.map((s) => s.id);
    for (const n of derived) {
      expect(sectionIds, n.id).toContain(n.section);
      expect(ADMIN_NOTIFICATION_DESTINATIONS.find((d) => d.kind === n.kind)?.section, n.id).toBe(n.section);
    }
  });
  it('/admin: activar el aviso alinea la sección bajo la cabecera fija', () => {
    const src = read('src/presentation/admin/AdminPortal.tsx');
    expect(src).toContain('onNavigate={goToFromNotice}');
    expect(src).toContain("sectionRef.current?.scrollIntoView?.({ block: 'start' })");
    expect(src).toContain('className="scroll-mt-28"');
  });
});
