import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readNovedadesMaxRecipients } from '../../../src/application/use-cases/email-lists.ts';
import { ADMIN_PARAMETER_CATALOG, ADMIN_PARAMETER_KEYS, EMAIL_OPERATION_ADMIN_KEYS, effectiveParameter } from '../../../src/domain/platform/admin-parameter-catalog.ts';
import { EmailParametersCard } from '../../../src/presentation/admin/EmailParametersPanel.tsx';
import { EMAIL_FIELD, EMAIL_OPS_KEYS, emailShownValue, validateEmailField } from '../../../src/presentation/admin/email-parameters-view.ts';
import { PARAMETER_KEYS, type ParameterView } from '../../../src/presentation/admin/parameters-api.ts';
import { KEY_LABEL } from '../../../src/presentation/admin/parameters-view.ts';
import type { RepositorySet } from '../../../src/application/ports/repositories.port.ts';

/**
 * T3772/T3773 (023, R6; admin-parameters 1.16.0 APPROVED): catalogo de 52 claves, reglas de guardado, defectos, tarjeta de /admin y lector del tope de Novedades. REQ-INV23-029, EDGE-023-030.
 */
const spec = (key: (typeof EMAIL_OPERATION_ADMIN_KEYS)[number]) => ADMIN_PARAMETER_CATALOG[key];

describe('T3772 catalogo 1.16.0 [REQ-INV23-029]', () => {
  it('REQ-INV23-029: las 8 claves van al final del orden, tras las 2 de 1.15.5, y el catalogo llega a 53 (024 N: + email.cost_micro_usd_per_email)', () => {
    expect(ADMIN_PARAMETER_KEYS).toHaveLength(53);
    expect(ADMIN_PARAMETER_KEYS.slice(-9, -1)).toEqual([...EMAIL_OPERATION_ADMIN_KEYS]);
    expect(ADMIN_PARAMETER_KEYS.slice(-11, -9)).toEqual(['email.verification_required', 'email.verification.ttl_hours']);
    expect(PARAMETER_KEYS.slice(-9, -1)).toEqual([...EMAIL_OPERATION_ADMIN_KEYS]);
    expect([...EMAIL_OPS_KEYS]).toEqual([...EMAIL_OPERATION_ADMIN_KEYS]);
    for (const key of EMAIL_OPERATION_ADMIN_KEYS) expect(typeof KEY_LABEL[key], key).toBe('string');
  });

  it('defectos y rangos del contrato: ALL, 30 (10..60), 10 (1..1000), 3 (1..100), 60 (1..10000), false, 60 (5..1440) y 500 (1..5000)', () => {
    const table: Array<[(typeof EMAIL_OPERATION_ADMIN_KEYS)[number], string, number?, number?]> = [
      ['email.sending_mode', 'ALL'],
      ['auth.password_reset.ttl_minutes', '30', 10, 60],
      ['auth.password_reset.ip_limit_per_hour', '10', 1, 1000],
      ['auth.password_reset.email_limit_per_hour', '3', 1, 100],
      ['email.unsubscribe.ip_limit_per_hour', '60', 1, 10000],
      ['email.admin_notice.enabled', 'false'],
      ['email.admin_notice.min_interval_minutes', '60', 5, 1440],
      ['email.novedades.max_recipients_per_send', '500', 1, 5000],
    ];
    for (const [key, def, min, max] of table) {
      const s = spec(key);
      expect([s.defaultValue, s.writable], key).toEqual([def, true]);
      if (min !== undefined && max !== undefined) {
        expect(s.constraints, key).toEqual({ min, max });
        expect([s.isCanonical(String(min)), s.isCanonical(String(max)), s.isCanonical(String(min - 1)), s.isCanonical(String(max + 1)), s.isCanonical(`0${min}`), s.isCanonical('+5'), s.isCanonical('')], key).toEqual([true, true, false, false, false, false, false]);
      }
    }
  });

  it('email.sending_mode solo acepta los tres valores exactos y email.admin_notice.enabled solo true o false; lo invalido se lee como el defecto', () => {
    const mode = spec('email.sending_mode');
    expect(mode.constraints).toEqual({ allowed: ['ALL', 'CRITICAL_ONLY', 'PAUSED'] });
    for (const ok of ['ALL', 'CRITICAL_ONLY', 'PAUSED']) expect(mode.isCanonical(ok)).toBe(true);
    for (const bad of ['all', 'Paused', 'NONE', '', ' ALL']) expect(mode.isCanonical(bad), bad).toBe(false);
    expect(effectiveParameter(mode, 'nada')).toEqual({ value: 'ALL', source: 'DEFAULT' });
    expect(effectiveParameter(mode, 'CRITICAL_ONLY')).toEqual({ value: 'CRITICAL_ONLY', source: 'DATABASE' });
    const notice = spec('email.admin_notice.enabled');
    expect([notice.isCanonical('true'), notice.isCanonical('false'), notice.isCanonical('TRUE'), notice.isCanonical('1')]).toEqual([true, true, false, false]);
  });
});

describe('T3772 bloque «Correo de Tipi» [REQ-INV23-029]', () => {
  const view = (key: (typeof EMAIL_OPERATION_ADMIN_KEYS)[number], value: string): ParameterView => {
    const s = spec(key);
    return { key, valueType: s.valueType, value, default: s.defaultValue, source: 'DATABASE', constraints: s.constraints, writable: true, lastEditedAt: null, lastEditedBy: null, etag: `e-${key}` } as ParameterView;
  };
  const noop = (): void => undefined;
  const card = (params: readonly ParameterView[]) => createElement(EmailParametersCard, { params, onSaved: noop, onPrecondition: noop, onSessionLost: noop });

  it('pinta una fila por clave con su rotulo, el modo con sus tres opciones y avisa si la pausa heredada esta activa', () => {
    const params = EMAIL_OPERATION_ADMIN_KEYS.map((k) => view(k, spec(k).defaultValue));
    const html = renderToStaticMarkup(card(params));
    for (const key of EMAIL_OPERATION_ADMIN_KEYS) {
      expect(html, key).toContain(`data-testid="param-${key}"`);
      expect(html, key).toContain(EMAIL_FIELD[key].heading);
    }
    expect(html).toContain('value="CRITICAL_ONLY"');
    expect(html).toContain('value="PAUSED"');
    expect(html).not.toContain('email-paused-notice');
    const paused = { ...view('email.verification_required' as never, 'true'), key: 'email.sending_paused', value: 'true' } as unknown as ParameterView;
    expect(renderToStaticMarkup(card([...params, paused]))).toContain('email-paused-notice');
  });

  it('valida el borrador con el rango del servidor y muestra valores legibles', () => {
    const range = { min: 10, max: 60 };
    expect(validateEmailField('auth.password_reset.ttl_minutes', '30', range)).toEqual({ ok: true, value: '30' });
    for (const bad of ['9', '61', '030', '3 0', '', '1e1']) expect(validateEmailField('auth.password_reset.ttl_minutes', bad, range).ok, bad).toBe(false);
    expect(validateEmailField('email.sending_mode', 'PAUSED', {})).toEqual({ ok: true, value: 'PAUSED' });
    expect(validateEmailField('email.sending_mode', 'paused', {}).ok).toBe(false);
    expect(validateEmailField('email.admin_notice.enabled', 'false', {})).toEqual({ ok: true, value: 'false' });
    expect(validateEmailField('email.admin_notice.enabled', 'si', {}).ok).toBe(false);
    expect(emailShownValue('email.sending_mode', 'CRITICAL_ONLY')).toBe('Solo críticos');
    expect(emailShownValue('email.admin_notice.enabled', 'true')).toBe('Activado');
    expect(emailShownValue('auth.password_reset.ttl_minutes', '30')).toBe('30 minutos');
  });
});

describe('T3772 tope de destinatarios de Novedades [REQ-INV23-028, REQ-INV23-029]', () => {
  const repos = (value: string | undefined): RepositorySet => ({ adminParameters: { find: async () => (value === undefined ? null : { value }) } }) as unknown as RepositorySet;
  it('REQ-INV23-028: lee la fila en caliente; ausente, fuera de rango o no canonica = 500', async () => {
    expect(await readNovedadesMaxRecipients(repos(undefined))).toBe(500);
    expect(await readNovedadesMaxRecipients(repos('1'))).toBe(1);
    expect(await readNovedadesMaxRecipients(repos('5000'))).toBe(5000);
    for (const bad of ['0', '5001', '0500', '-1', 'abc', '']) expect(await readNovedadesMaxRecipients(repos(bad)), bad).toBe(500);
  });
});
