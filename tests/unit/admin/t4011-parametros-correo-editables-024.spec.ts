import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ADMIN_PARAMETER_CATALOG } from '../../../src/domain/platform/admin-parameter-catalog.ts';
import { EmailParametersCard } from '../../../src/presentation/admin/EmailParametersPanel.tsx';
import { EMAIL_DELIVERY_KEYS, EMAIL_FIELD, EMAIL_PANEL_KEYS, emailShownValue, isEmailOpsKey, validateEmailField } from '../../../src/presentation/admin/email-parameters-view.ts';
import type { ParameterView } from '../../../src/presentation/admin/parameters-api.ts';
import { KEY_LABEL, PARAMETER_HELP } from '../../../src/presentation/admin/parameters-view.ts';

/**
 * T4011 (024, Bloque F; REQ-PAR24-001, REQ-PAR24-003, EDGE-024-012): las 6 claves de invitaciones por correo y verificacion son editables en /admin → Parametros (limites del catalogo,
 * booleanos, solo lectura sin permiso de escritura) y cada parametro general trae una descripcion clara y no tecnica. Render estatico (sin DOM): 320 y 1280 comparten el mismo marcado fluido.
 */
const KEYS = ['invitations.email.ttl_days', 'invitations.email.max_active_per_user', 'invitations.email.ip_limit_per_hour', 'email.sending_paused', 'email.verification_required', 'email.verification.ttl_hours'] as const;
const view = (key: (typeof KEYS)[number], over: Partial<ParameterView> = {}): ParameterView => {
  const s = ADMIN_PARAMETER_CATALOG[key];
  return { key, valueType: s.valueType, value: s.defaultValue, default: s.defaultValue, source: 'DATABASE', constraints: s.constraints, writable: true, lastEditedAt: null, lastEditedBy: null, etag: `e-${key}`, ...over } as ParameterView;
};
const noop = (): void => undefined;
const card = (params: readonly ParameterView[]): string => renderToStaticMarkup(createElement(EmailParametersCard, { params, onSaved: noop, onPrecondition: noop, onSessionLost: noop }));

describe('T4011 las 6 claves en el panel [REQ-PAR24-001]', () => {
  it('estan en el panel tras las 8 de 023, con rotulo y fila editable (formulario con Guardar) cada una [REQ-PAR24-001] [SC-024-006]', () => {
    expect([...EMAIL_DELIVERY_KEYS]).toEqual([...KEYS]);
    expect(EMAIL_PANEL_KEYS.slice(-7, -1)).toEqual([...KEYS]);
    const html = card(KEYS.map((k) => view(k)));
    for (const key of KEYS) {
      expect(isEmailOpsKey(key)).toBe(true);
      expect(html, key).toContain(`data-testid="param-${key}"`);
      expect(html, key).toContain(EMAIL_FIELD[key].heading);
      expect(typeof KEY_LABEL[key]).toBe('string');
    }
    expect((html.match(/<form/g) ?? []).length).toBe(6);
    expect(html).toContain('Guardar');
  });

  it('enteros con los limites del catalogo: dentro pasa; fuera, con ceros a la izquierda, decimales o vacio, no [EDGE-024-012]', () => {
    const table: Array<[(typeof KEYS)[number], number, number]> = [
      ['invitations.email.ttl_days', 1, 30],
      ['invitations.email.max_active_per_user', 1, 100],
      ['invitations.email.ip_limit_per_hour', 1, 1000],
      ['email.verification.ttl_hours', 1, 168],
    ];
    for (const [key, min, max] of table) {
      const constraints = view(key).constraints;
      expect(constraints, key).toMatchObject({ min, max });
      expect(validateEmailField(key, String(min), constraints), key).toEqual({ ok: true, value: String(min) });
      expect(validateEmailField(key, String(max), constraints).ok, key).toBe(true);
      for (const bad of [String(min - 1), String(max + 1), '', '0' + String(min), '1.5', ' 2', 'abc']) expect(validateEmailField(key, bad, constraints).ok, `${key} ${bad}`).toBe(false);
    }
  });

  it('booleanos: solo true/false; se leen como Activado/Apagado', () => {
    for (const key of ['email.sending_paused', 'email.verification_required'] as const) {
      expect(validateEmailField(key, 'true', {})).toEqual({ ok: true, value: 'true' });
      expect(validateEmailField(key, 'false', {})).toEqual({ ok: true, value: 'false' });
      expect(validateEmailField(key, 'si', {}).ok).toBe(false);
      expect(emailShownValue(key, 'true')).toBe('Activado');
      expect(emailShownValue(key, 'false')).toBe('Apagado');
    }
    expect(emailShownValue('invitations.email.ttl_days', '7')).toBe('7 días');
    expect(emailShownValue('email.verification.ttl_hours', '24')).toBe('24 horas');
  });

  it('sin permiso de escritura (rol distinto de SUPER_ADMIN): solo lectura, sin formulario y sin ocultar la fila', () => {
    const html = card(KEYS.map((k) => view(k, { writable: false })));
    expect(html).not.toContain('<form');
    for (const key of KEYS) {
      expect(html, key).toContain(`data-testid="param-${key}"`);
      expect(html, key).toContain('Valor vigente');
    }
  });

  it('recarga: un valor distinto llega al marcado como valor vigente', () => {
    const html = card([view('invitations.email.ttl_days', { value: '12' }), view('email.verification_required', { value: 'true' })]);
    expect(html).toContain('12 días');
    expect(html).toContain('Activado');
  });
});

describe('T4011 descripciones claras [REQ-PAR24-003]', () => {
  it('cada parametro general y de correo tiene descripcion no tecnica; se pinta bajo el titulo [REQ-PAR24-003]', () => {
    const all = Object.keys(PARAMETER_HELP);
    for (const key of [...KEYS, 'album.max_photos_per_pet', 'care.absence_min_inactive_days', 'public.stats_threshold', 'public.promo_sources', 'email.sending_mode', 'email.admin_notice.enabled']) expect(all, key).toContain(key);
    for (const [key, text] of Object.entries(PARAMETER_HELP)) {
      expect(text!.length, key).toBeGreaterThan(40);
      expect(text, key).not.toMatch(/\bHMAC\b|\bTTL\b|\bAPI\b|\bJSON\b|\bSQL\b|ERR-|_/);
    }
    const html = card(KEYS.map((k) => view(k)));
    for (const key of KEYS) expect(html, key).toContain(`data-testid="param-help-${key}"`);
    expect(html).toContain('Días que sirve el enlace de una invitación por correo');
  });
});
