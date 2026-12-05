/**
 * T3038 / T3040 [TEST] (GH:#139, REQ-ADM21-001, REQ-ADM21-002, REQ-ADM21-004; DD-21-08): tooltip accesible de «Identificador de persona»,
 * un único mensaje de estado vacío en Solicitudes y avatar con rol bajo el nombre (sin subida de imagen). El portal admin no importa de web/ (guarda T1235).
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AdminInfoTip } from '../../../src/presentation/admin/AdminInfoTip.tsx';
import { PERSON_ID_TIP, PERSON_ID_HEADING } from '../../../src/presentation/admin/governance-view.ts';
import { REGISTRATIONS_EMPTY, showPendingSubtitle } from '../../../src/presentation/admin/registrations-view.ts';
import { ROLE_LABEL } from '../../../src/presentation/admin/administrators-view.ts';

const read = (path: string): string => readFileSync(path, 'utf8');

describe('t3038 tooltip de person_id (REQ-ADM21-001)', () => {
  it('abierto: botón con aria-describedby hacia un panel role="tooltip" con el texto; cerrado: sin panel ni describedby', () => {
    const open = renderToStaticMarkup(h(AdminInfoTip, { id: 'pid', label: PERSON_ID_HEADING, initialOpen: true, children: PERSON_ID_TIP }));
    expect(open).toMatch(/aria-describedby="([^"]+)"/);
    const id = /aria-describedby="([^"]+)"/.exec(open)![1]!;
    expect(open).toContain(`id="${id}"`);
    expect(open).toContain('role="tooltip"');
    expect(open).toContain(PERSON_ID_TIP);
    expect(open).toMatch(/h-11 w-11/);
    const closed = renderToStaticMarkup(h(AdminInfoTip, { id: 'pid', label: PERSON_ID_HEADING, children: PERSON_ID_TIP }));
    expect(closed).not.toContain('role="tooltip"');
    expect(closed).not.toContain('aria-describedby');
  });
  it('el texto es corto, sin jerga, y explica que es un código interno de auditoría (no correo ni nombre)', () => {
    expect(PERSON_ID_TIP).toBe('Código interno que identifica a esta persona en el registro de auditoría. No es su correo ni su nombre.');
    expect(PERSON_ID_TIP).not.toMatch(/pseudonimiz/i);
    expect(PERSON_ID_TIP.length).toBeLessThan(130);
  });
  it('el tooltip se ve siempre: el editor (ahora de solo lectura, 021 #139) lo monta junto al encabezado, sin formulario', () => {
    const src = read('src/presentation/admin/PersonIdEditor.tsx');
    expect(src).not.toContain('{open ? (');
    expect(src.match(/<AdminInfoTip/g)).toHaveLength(1);
  });
  it('maneja Esc, foco y hover; el editor lo monta junto al encabezado; sin importar de web/', () => {
    const tip = read('src/presentation/admin/AdminInfoTip.tsx');
    expect(tip).toContain("'Escape'");
    expect(tip).toContain('onFocus');
    expect(tip).toContain('onPointerEnter');
    expect(tip).not.toMatch(/from '\.\.\/web/);
    expect(read('src/presentation/admin/PersonIdEditor.tsx')).toContain('<AdminInfoTip');
  });
});

describe('t3038 estado vacío único en Solicitudes (REQ-ADM21-004)', () => {
  it('con la lista lista y vacía no se repite el subtítulo del contador; con elementos o cargando se conserva', () => {
    expect(showPendingSubtitle({ listReady: true, items: 0 })).toBe(false);
    expect(showPendingSubtitle({ listReady: true, items: 2 })).toBe(true);
    expect(showPendingSubtitle({ listReady: false, items: 0 })).toBe(true);
    expect(REGISTRATIONS_EMPTY).toBe('No hay solicitudes por revisar.');
  });
  it('el panel usa ambos auxiliares', () => {
    const panel = read('src/presentation/admin/RegistrationsPanel.tsx');
    expect(panel).toContain('showPendingSubtitle(');
    expect(panel).toContain('REGISTRATIONS_EMPTY');
    expect(panel).not.toContain('<p className="text-base text-text-primary">No hay solicitudes por revisar.</p>');
  });
});

describe('t3040 avatar con rol bajo el nombre (REQ-ADM21-002, DD-21-08)', () => {
  it('el shell muestra el rol de la sesión con su rótulo y no ofrece subida de imagen', () => {
    const portal = read('src/presentation/admin/AdminPortal.tsx');
    expect(portal).toContain('<AdminProfileBadge');
    expect(read('src/presentation/admin/AdminProfileBadge.tsx')).toContain('ROLE_LABEL[self.role]');
    expect(portal).not.toMatch(/type="file"/);
    expect(ROLE_LABEL).toEqual({ SUPER_ADMIN: 'Super-administrador', OPERATOR: 'Operador', SUPPORT: 'Soporte' });
  });
});
