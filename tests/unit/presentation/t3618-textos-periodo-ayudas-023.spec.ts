/**
 * T3618 pasos 3 y 7 (023, Bloque D; ai-assistant 0.5.2 (f)(g), error-catalog 0.2.4, admin-parameters 1.15.2 (c)(f)): textos del Asistente por periodo DAY/WEEK/MONTH y ayudas de pantalla de Parámetros, con cadenas literales.
 *
 * @implements REQ-CUP23-001, REQ-CUP23-003, REQ-ADM23-010
 */
import { describe, expect, it } from 'vitest';
import { AI_FIELD } from '../../../src/presentation/admin/ai-parameters-view.ts';
import { LIMIT_DESCRIPTION } from '../../../src/presentation/admin/scene-limits-view.ts';
import { SUGGESTIONS_FIELD } from '../../../src/presentation/admin/suggestions-parameters-view.ts';
import { AiQuotaExceededError } from '../../../src/application/use-cases/ai-assistant-use-cases.ts';
import { askErrorView, availabilityRows, globalCapNotice, periodResetLabel, quotaExhaustedTexts, quotaLine, refusalTexts, type QuotaView } from '../../../src/presentation/web/assistant-view.ts';

const base: QuotaView = { dailyLimit: 20, remaining: 6, monthlyLimit: 200, monthlyRemaining: 150, monthResetsLabel: 'el 1 de enero' };

describe('T3618 paso 3: textos del Asistente por periodo [REQ-CUP23-001]', () => {
  it('REQ-CUP23-001: DAY es identico a 0.5.1', () => {
    expect(availabilityRows(base)[0]).toEqual({ label: 'Hoy', text: 'Te quedan 6 de 20 preguntas. Se renuevan mañana a las 00:00.', exhausted: false });
    expect(availabilityRows({ ...base, remaining: 0 })[0]!.text).toBe('Agotado. Hiciste tus 20 preguntas de hoy. Vuelves a preguntar mañana a las 00:00.');
    expect(quotaLine(6, 20)).toBe('Te quedan 6 de 20 preguntas hoy. Se reinician mañana a las 00:00.');
    expect(globalCapNotice('DAY', 'mañana')).toBe('El asistente llegó hoy a su límite de consultas para todos. Vuelve mañana a las 00:00.');
    expect(refusalTexts('Luna').note).toBe('Esta pregunta no ha gastado ninguna de tus preguntas de hoy.');
  });

  it('WEEK: esta semana y el lunes, sin «hoy» ni «mañana»', () => {
    const q: QuotaView = { ...base, period: 'WEEK', periodResetsLabel: 'el lunes' };
    expect(availabilityRows(q)).toEqual([
      { label: 'Esta semana', text: 'Te quedan 6 de 20 preguntas. Se renuevan el lunes a las 00:00.', exhausted: false },
      { label: 'Este mes', text: 'Te quedan 150 de 200 preguntas. Se renuevan el 1 de enero a las 00:00.', exhausted: false },
    ]);
    expect(availabilityRows({ ...q, remaining: 0 })[0]!.text).toBe('Agotado. Hiciste tus 20 preguntas de esta semana. Vuelves a preguntar el lunes a las 00:00.');
    expect(quotaLine(6, 20, 'WEEK', 'el lunes')).toBe('Te quedan 6 de 20 preguntas esta semana. Se reinician el lunes a las 00:00.');
    expect(quotaExhaustedTexts('PET', 'Luna', 20, 'WEEK', 'el lunes')).toEqual({
      title: 'Esta semana ya has hecho todas tus preguntas',
      body: 'El asistente descansa hasta el lunes a las 00:00 y entonces vuelves a tener tus 20 preguntas. Mientras tanto, el historial de Luna sigue a tu disposición en «Historial / archivos».',
      hint: 'Vuelve el lunes a partir de las 00:00 para hacer otra pregunta.',
    });
    expect(globalCapNotice('WEEK', 'el lunes')).toBe('El asistente llegó esta semana a su límite de consultas para todos. Vuelve el lunes a las 00:00.');
    expect(refusalTexts('Luna', 'WEEK').note).toBe('Esta pregunta no ha gastado ninguna de tus preguntas de esta semana.');
    const all = JSON.stringify([availabilityRows(q), availabilityRows({ ...q, remaining: 0 }), quotaExhaustedTexts('HERD', null, 20, 'WEEK', 'el lunes'), globalCapNotice('WEEK', 'el lunes'), refusalTexts('Luna', 'WEEK')]);
    expect(all).not.toMatch(/\bhoy\b|\bHoy\b|mañana/);
  });

  it('MONTH: este mes, el 1 de <mes> y la fila mensual pasa a «Tope del mes»', () => {
    expect(periodResetLabel('MONTH', '2027-01-01T05:00:00.000Z')).toBe('el 1 de enero');
    const q: QuotaView = { ...base, period: 'MONTH', periodResetsLabel: 'el 1 de enero' };
    const rows = availabilityRows(q);
    expect(rows[0]).toEqual({ label: 'Este mes', text: 'Te quedan 6 de 20 preguntas. Se renuevan el 1 de enero a las 00:00.', exhausted: false });
    expect(rows[1]!.label).toBe('Tope del mes');
    expect(availabilityRows({ ...q, remaining: 0 })[0]!.text).toBe('Agotado. Hiciste tus 20 preguntas de este mes. Vuelves a preguntar el 1 de enero a las 00:00.');
    expect(quotaExhaustedTexts('PET', 'Luna', 20, 'MONTH', 'el 1 de enero').title).toBe('Este mes ya has hecho todas tus preguntas');
    expect(globalCapNotice('MONTH', 'el 1 de enero')).toBe('El asistente llegó este mes a su límite de consultas para todos. Vuelve el 1 de enero a las 00:00.');
    expect(JSON.stringify(rows)).not.toMatch(/\bhoy\b|mañana/);
  });

  it('el 429 de cupo usa el periodo recibido', () => {
    const view = askErrorView({ code: 'ERR-AI-QUOTA-EXCEEDED', status: 429, scope: 'USER' }, 'Luna', 'PET', 20, undefined, { period: 'WEEK', resetsLabel: 'el lunes' });
    expect(view.title).toBe('Esta semana ya has hecho todas tus preguntas');
    expect(view.body).toContain('hasta el lunes a las 00:00');
  });
});

describe('T3618 paso 3: plantillas de ERR-AI-QUOTA-EXCEEDED por ventana (error-catalog 0.2.4)', () => {
  const iso = '2026-12-14T05:00:00.000Z';
  it('usuario', () => {
    expect(new AiQuotaExceededError('USER', iso).message).toBe('[ERR-AI-QUOTA-EXCEEDED] ' + 'Por hoy ya usaste todas tus consultas con el asistente. Vuelve a preguntar mañana a partir de las 00:00 (hora local); la manada te espera.');
    expect(new AiQuotaExceededError('USER', iso, 'WEEK').message).toBe('[ERR-AI-QUOTA-EXCEEDED] ' + 'Esta semana ya usaste todas tus consultas con el asistente. Vuelve a preguntar el lunes a partir de las 00:00 (hora local); la manada te espera.');
    expect(new AiQuotaExceededError('USER', iso, 'MONTH').message).toBe('[ERR-AI-QUOTA-EXCEEDED] ' + 'Este mes ya usaste todas tus consultas con el asistente. Vuelve a preguntar el día 1 del mes siguiente a partir de las 00:00 (hora local); la manada te espera.');
  });
  it('global', () => {
    expect(new AiQuotaExceededError('GLOBAL', iso).message).toBe('[ERR-AI-QUOTA-EXCEEDED] ' + 'El asistente ya atendió todas las consultas de hoy. Vuelve a intentarlo mañana a partir de las 00:00 (hora local).');
    expect(new AiQuotaExceededError('GLOBAL', iso, 'WEEK').message).toBe('[ERR-AI-QUOTA-EXCEEDED] ' + 'El asistente ya atendió todas las consultas de esta semana. Vuelve a intentarlo el lunes a partir de las 00:00 (hora local).');
    expect(new AiQuotaExceededError('GLOBAL', iso, 'MONTH').message).toBe('[ERR-AI-QUOTA-EXCEEDED] ' + 'El asistente ya atendió todas las consultas de este mes. Vuelve a intentarlo el día 1 del mes siguiente a partir de las 00:00 (hora local).');
  });
});

describe('T3618 paso 7: ayudas de pantalla (c1)-(c6) y (f) de admin-parameters 1.15.2', () => {
  it('Asistente (f) y (c4)', () => {
    expect(AI_FIELD['ai.owner.period_quota_max'].help).toBe('De 1 a 150. Defecto 20. Cuenta las consultas de cada persona por período de la cuota (Día, Semana o Mes) y vuelve a cero al empezar el período siguiente; si cambias el período, el conteo vuelve a cero. También rige el límite de «Consultas personales al mes».');
    expect(AI_FIELD['ai.global_monthly_quota_max'].help).toBe('Rango de 1 a 1 000 000. Defecto 3 000. Entre todas las personas (el veterinario comparte este tope) se aceptan hasta este número de consultas por mes calendario, además del tope global por período. Al agotarse, nadie pregunta hasta el mes siguiente. No se reinicia por persona: se recupera subiendo el máximo.');
  });
  it('Escena (c1)(c2)(c3)', () => {
    expect(LIMIT_DESCRIPTION['scene.global_period_quota_max']).toBe('Cuántas imágenes se pueden crear por período entre todas las personas, contadas por el período de la cuota por persona (Día, Semana o Mes). Al agotarse, nadie genera hasta que el período se reinicie. Este conteo global no se reinicia por persona: se recupera subiendo el máximo.');
    expect(LIMIT_DESCRIPTION['scene.user_monthly_quota_max']).toBe('Cuántas generaciones puede crear cada persona por mes calendario, además de su cupo por período. Se cuenta aparte y vuelve a cero al empezar cada mes (hora local); el reinicio de la cuenta de la persona también lo pone a cero.');
    expect(LIMIT_DESCRIPTION['scene.usd_alert_threshold']).toBe('Porcentaje del techo mensual de gasto desde el cual se registra una alerta de gasto de escenas. Solo avisa: no bloquea; el bloqueo lo hace el techo mensual.');
  });
  it('Sugerencias (c5)(c6)', () => {
    expect(SUGGESTIONS_FIELD['suggestions.global_monthly_quota_max'].help).toBe('Entre todas las personas se aceptan hasta este número de sugerencias por mes calendario. Al agotarse, nadie envía hasta el mes siguiente. No se reinicia por persona: se recupera subiendo el máximo.');
    expect(SUGGESTIONS_FIELD['suggestions.user_monthly_limit'].help).toBe('Cada persona puede enviar hasta este número de sugerencias por mes calendario, además de su límite por día. Si el envío no se guarda, la unidad se devuelve. El reinicio de la cuenta de la persona lo pone a cero.');
  });
  it('ninguna ayuda de clave de período o mes dice «hoy» ni cifras de costo', () => {
    const helps = [AI_FIELD['ai.owner.period_quota_max'].help, AI_FIELD['ai.global_monthly_quota_max'].help, LIMIT_DESCRIPTION['scene.global_period_quota_max'], LIMIT_DESCRIPTION['scene.user_monthly_quota_max'], LIMIT_DESCRIPTION['scene.usd_alert_threshold'], SUGGESTIONS_FIELD['suggestions.global_monthly_quota_max'].help, SUGGESTIONS_FIELD['suggestions.user_monthly_limit'].help];
    for (const help of helps) expect(help).not.toMatch(/\bhoy\b|micro|39 ?000|67 ?000|45 ?000|75 ?000/i);
  });
});
