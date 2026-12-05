/**
 * T3038 / T3040 [TEST] (GH:#139, REQ-ADM21-001, REQ-ADM21-002, REQ-ADM21-004; DD-21-08): tooltip accesible de «Identificador de persona»,
 * un único mensaje de estado vacío en Solicitudes y avatar con rol bajo el nombre (sin subida de imagen). El portal admin no importa de web/ (guarda T1235).
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PersonIdView } from '../../../src/presentation/admin/PersonIdEditor.tsx';
import { AdminInfoTip } from '../../../src/presentation/admin/AdminInfoTip.tsx';
import { PERSON_ID_TIP, PERSON_ID_HEADING } from '../../../src/presentation/admin/governance-view.ts';
import { REGISTRATIONS_EMPTY, showPendingSubtitle } from '../../../src/presentation/admin/registrations-view.ts';
import { ROLE_LABEL } from '../../../src/presentation/admin/administrators-view.ts';

const noop = (): void => undefined;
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
  it('el texto es corto, en lenguaje llano y explica que es un código que impide que una misma persona apruebe sola un control dual con dos cuentas', () => {
    expect(PERSON_ID_TIP).toBe('Código que impide que una misma persona apruebe sola un control dual con dos cuentas. Se crea solo; no tienes que inventarlo.');
    expect(PERSON_ID_TIP).not.toMatch(/auditor|hash|CSPRNG/i);
    expect(PERSON_ID_TIP).not.toMatch(/pseudonimiz/i);
    expect(PERSON_ID_TIP.length).toBeLessThan(130);
  });
  it('el tooltip se ve en el estado cerrado: el editor lo monta junto al encabezado de solo lectura, fuera del formulario', () => {
    const src = read('src/presentation/admin/PersonIdEditor.tsx');
    expect(src.indexOf('<AdminInfoTip')).toBeLessThan(src.indexOf('{open ? ('));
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

describe('t3038 identificador de persona sin conocimientos técnicos (GH:#139)', () => {
  const base = { idSuffix: 'x', label: 'tu cuenta', open: false, draft: '', reason: '', busy: false, message: null, revealed: null, onOpen: noop, onDraft: noop, onReason: noop, onGenerate: noop, onCreateAuto: noop, onSave: noop, onCancel: noop, onDismiss: noop };
  const view = (over: Record<string, unknown> = {}): string => renderToStaticMarkup(h(PersonIdView, { ...base, person: { delegateId: 'x', hasPersonId: false, personIdMasked: null }, ...over }));
  it('sin identificador: botón principal «Crear identificador automático» y el campo libre no se muestra por defecto', () => {
    const html = view();
    expect(html).toContain('Crear identificador automático');
    expect(html).toContain('Escribirlo a mano');
    expect(html).not.toContain('<input');
    expect(html).not.toContain('Generar');
  });
  it('abierto: el campo libre queda dentro de «Escribirlo a mano» colapsado cuando ya hay identificador, y abierto cuando se eligió escribirlo', () => {
    const has = view({ open: true, person: { delegateId: 'x', hasPersonId: true, personIdMasked: null } });
    expect(has).toMatch(/<details(?![^>]*\sopen)[^>]*>[\s\S]*Escribirlo a mano[\s\S]*<input/);
    expect(has).toContain('Crear identificador automático');
    const manual = view({ open: true });
    expect(manual).toMatch(/<details[^>]*\sopen=""[^>]*>[\s\S]*<input/);
  });
  it('con identificador: se muestra enmascarado y dice «Asignado»', () => {
    const html = view({ person: { delegateId: 'x', hasPersonId: true, personIdMasked: 'abc…xyz' } });
    expect(html).toContain('Asignado (abc…xyz)');
    expect(html).not.toContain('Crear identificador automático');
  });
  it('un clic: «Crear» usa el mismo generador del navegador que «Generar» y guarda por la misma vía (sin tocar validación ni servidor)', () => {
    const src = read('src/presentation/admin/PersonIdEditor.tsx');
    expect(src).toMatch(/onCreateAuto=\{[^}]*generatePersonId\(\)/);
    expect(src).toContain('isValidPersonId(value)');
    expect(src).toContain('setAdministratorPersonId(');
    expect(src.match(/generatePersonId\(\)/g)!.length).toBeGreaterThanOrEqual(2);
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
    expect(portal).toContain('ROLE_LABEL[self.role]');
    expect(portal).not.toMatch(/type="file"/);
    expect(ROLE_LABEL).toEqual({ SUPER_ADMIN: 'Super-administrador', OPERATOR: 'Operador', SUPPORT: 'Soporte' });
  });
});
