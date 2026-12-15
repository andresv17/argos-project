import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { ADMIN_PARAMETER_CATALOG, ADMIN_PARAMETER_KEYS, EMAIL_COST_ADMIN_KEYS } from '../../../src/domain/platform/admin-parameter-catalog.ts';
import { EmailParametersCard } from '../../../src/presentation/admin/EmailParametersPanel.tsx';
import { EMAIL_FIELD, EMAIL_PANEL_KEYS, emailFormValue, emailShownValue, validateEmailField } from '../../../src/presentation/admin/email-parameters-view.ts';
import { PARAMETER_KEYS, type ParameterView } from '../../../src/presentation/admin/parameters-api.ts';

/**
 * T4152 (024, Bloque N, #182; `/keymaker`): clave `email.cost_micro_usd_per_email` (defecto 0, entero, escribible) y su fila en `/admin → Parámetros`, en USD.
 *
 * @implements REQ-COS24-001, INV-024-007, INV-CFG9-003
 */
const KEY = 'email.cost_micro_usd_per_email' as const;
const spec = ADMIN_PARAMETER_CATALOG[KEY];

describe('T4152 catálogo: email.cost_micro_usd_per_email [REQ-COS24-001]', () => {
  it('es la última del catálogo cerrado (53), entera, escribible, defecto 0, rango 0..1 000 000 [REQ-COS24-001]', () => {
    expect([...EMAIL_COST_ADMIN_KEYS]).toEqual([KEY]);
    expect(ADMIN_PARAMETER_KEYS).toHaveLength(53);
    expect(ADMIN_PARAMETER_KEYS.at(-1)).toBe(KEY);
    expect(PARAMETER_KEYS.at(-1)).toBe(KEY);
    expect(spec).toMatchObject({ key: KEY, valueType: 'INTEGER', defaultValue: '0', writable: true, constraints: { min: 0, max: 1_000_000 } });
  });
  it('canónico solo para enteros 0..1 000 000; ilegible = defecto 0 (INV-CFG9-003)', () => {
    for (const ok of ['0', '1', '1000', '1000000']) expect(spec.isCanonical(ok), ok).toBe(true);
    for (const bad of ['', '-1', '1000001', '01', '1.5', ' 2', 'abc']) expect(spec.isCanonical(bad), bad).toBe(false);
  });
});

describe('T4152 vista: se escribe y se ve en USD [INV-024-007]', () => {
  const view: ParameterView = { key: KEY, valueType: 'INTEGER', value: '1500', default: '0', source: 'DATABASE', constraints: spec.constraints, writable: true, lastEditedAt: null, lastEditedBy: null, etag: 'e1' };
  it('la fila está en el panel de correo y traduce micro-USD <-> USD', () => {
    expect(EMAIL_PANEL_KEYS.at(-1)).toBe(KEY);
    expect(EMAIL_FIELD[KEY]).toMatchObject({ heading: 'Costo por correo enviado', kind: 'usd' });
    expect(emailFormValue(KEY, '1500')).toBe('0,0015');
    expect(emailShownValue(KEY, '0')).toBe('0,00 USD por correo');
    expect(validateEmailField(KEY, '0,0015', spec.constraints)).toEqual({ ok: true, value: '1500' });
    expect(validateEmailField(KEY, '0', spec.constraints)).toEqual({ ok: true, value: '0' });
    expect(validateEmailField(KEY, '1', spec.constraints)).toEqual({ ok: true, value: '1000000' });
  });
  it('rechaza más de 6 decimales, negativos, texto y por encima del rango', () => {
    for (const bad of ['0,0000001', '-1', 'abc', '', '2']) expect(validateEmailField(KEY, bad, spec.constraints).ok, bad).toBe(false);
  });
  it('aparece editable (formulario) sin la palabra micro en pantalla', () => {
    const html = renderToStaticMarkup(createElement(EmailParametersCard, { params: [view], onSaved: () => undefined, onPrecondition: () => undefined, onSessionLost: () => undefined }));
    expect(html).toContain(`data-testid="param-${KEY}"`);
    expect(html).toContain('Costo por correo enviado');
    expect(html).toContain('<form');
    expect(html).toContain('0,0015');
    expect(html.replace(/<[^>]+>/g, ' ')).not.toMatch(/micro/i);
  });
});
