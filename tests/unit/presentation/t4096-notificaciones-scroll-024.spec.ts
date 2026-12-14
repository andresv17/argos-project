/** 024 T4092/T4096 (REQ-NAV24-001..004, SC-024-010): logo como enlace sin Referer en todo layout y scroll exacto al título bajo la barra fija. */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PublicHeader } from '../../../src/presentation/web/components/PublicHeader.tsx';
import { resolveNotificationTarget } from '../../../src/presentation/web/notification-routes.ts';
import { ADMIN_NOTIFICATION_DESTINATIONS, WEB_NOTIFICATION_DESTINATIONS } from '../../../src/presentation/web/notification-destinations.ts';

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
  it('todo destino con título reserva scroll-mt bajo la barra fija de escritorio (lg:scroll-mt-24)', () => {
    for (const dest of WEB_NOTIFICATION_DESTINATIONS) {
      if (dest.source === null || dest.titleId === null) continue;
      const src = read(dest.source);
      const idPart = dest.titleId.replace('<grupo>', '');
      expect(src, dest.kind).toContain(idPart);
      expect(src, dest.kind).toMatch(/scroll-mt-6[^'"`]*lg:scroll-mt-24|scroll-mt-6 lg:scroll-mt-24/);
    }
  });
  it('el panel QR hace scroll al título (no a la sección)', () => {
    const src = read('src/presentation/web/components/FinderContactsPanel.tsx');
    expect(src).toContain("titleRef.current?.scrollIntoView?.({ block: 'start' })");
    expect(src).not.toContain('sectionRef.current?.scrollIntoView');
  });
  it('/admin: avisos llevan a la sección y la alinean bajo la cabecera fija', () => {
    const src = read('src/presentation/admin/AdminPortal.tsx');
    expect(ADMIN_NOTIFICATION_DESTINATIONS.every((d) => d.section === 'solicitudes')).toBe(true);
    expect(src).toContain('onNavigate={goToFromNotice}');
    expect(src).toContain("sectionRef.current?.scrollIntoView?.({ block: 'start' })");
    expect(src).toContain('className="scroll-mt-28"');
  });
});
