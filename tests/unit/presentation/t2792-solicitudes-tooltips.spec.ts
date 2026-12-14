/** 020 T2792 (REQ-LOC20-001): un InfoTip por tipo de solicitud existente en Solicitudes. */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { GROUP_TIP, SolicitudesView, type GroupState, type SolicitudesViewProps } from '../../../src/presentation/web/pages/SolicitudesPage.tsx';

const noop = (): void => undefined;
const empty = { kind: 'ready', items: [] } as const satisfies GroupState<never>;
const props: SolicitudesViewProps = { aprobaciones: empty, coPropiedad: empty, tipi: empty, disputas: empty, atLimit: false, pendingCount: 0, busy: false, notice: null, actionError: null, onApprove: noop, onReject: noop, onCancelRequest: noop, onCoAccept: noop, onCoDecline: noop, onTipiAccept: noop, onTipiDecline: noop, onRetry: noop };
const html = (p: SolicitudesViewProps): string => renderToStaticMarkup(h(MemoryRouter, null, h(SolicitudesView, p)));

describe('t2792 tooltips de Solicitudes', () => {
  it('hay un botón de ayuda por cada uno de los 4 tipos, con el nombre de su grupo', () => {
    const out = html(props);
    expect(out.match(/aria-label="Ayuda: [^"]+"/g)).toEqual([
      'aria-label="Ayuda: Aprobaciones y solicitudes de propiedad"',
      'aria-label="Ayuda: Invitaciones de co-propiedad recibidas"',
      'aria-label="Ayuda: Invitaciones de Manada recibidas"',
      'aria-label="Ayuda: Reclamaciones y disputas"',
    ]);
    expect((out.match(/aria-expanded="false"/g) ?? []).length).toBe(4);
  });
  it('un grupo en error o cargando conserva su ayuda (el tipo existe aunque falle la lista)', () => {
    const out = html({ ...props, aprobaciones: { kind: 'loading' }, tipi: { kind: 'error' } });
    expect((out.match(/aria-label="Ayuda: /g) ?? []).length).toBe(4);
  });
  it('cada tipo tiene su texto breve, distinto y no vacío', () => {
    const texts = Object.values(GROUP_TIP);
    expect(texts.length).toBe(4);
    expect(new Set(texts).size).toBe(4);
    for (const text of texts) expect(text.length).toBeGreaterThan(40);
    expect(GROUP_TIP.disputas).toContain('microchip');
    expect(GROUP_TIP.tipi).toContain('Manada');
    expect(GROUP_TIP['co-propiedad']).toContain('propietario');
    expect(GROUP_TIP.aprobaciones).toContain('propietario');
  });
});
