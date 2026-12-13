/**
 * T3270 (022, Bloque E, #27): módulo puro del asistente de la ficha y de la Manada (`assistant-view.ts`): textos APROBADOS (prototipos T3260/T3278 firmados por Neo; aviso `assistant-1` y copias de
 * `ai-notice-retention.md`, aprobados el 2026-12-07), turnos solo de memoria (máx. 6, sin rechazos), mensajes por código de error y la guarda de marcadores pendientes (N-5 cerrado; H-08 abierto).
 *
 * @implements REQ-IAD22-001, REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-006, REQ-IAD22-014, INV-022-007
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ASSISTANT_NOTICE_INTRO,
  ASSISTANT_NOTICE_LEGAL_LEAD,
  NOTICE_LEGAL_LINKS,
  ASSISTANT_NOTICE_TITLE,
  ASSISTANT_NOTICE_VERSION,
  askErrorView,
  disabledTexts,
  pendingNoticeMarkers,
  placeholderQuestion,
  quotaExhaustedTexts,
  availabilityRows,
  quotaLine,
  monthResetLabel,
  refusalTexts,
  validateDraft,
} from '../../../src/presentation/web/assistant-view.ts';

describe('T3270 aviso corto del asistente del VETERINARIO por enlace (sin cambios) y version del aviso unico (E1)', () => {
  it('[E1, D22-19] la version es ai-1 (aviso unificado) y coincide con la del servidor', () => {
    expect(ASSISTANT_NOTICE_VERSION).toBe('ai-1');
    expect(readFileSync('src/domain/ai/ai-notice.ts', 'utf8')).toContain("AI_NOTICE_VERSION = 'ai-1'");
  });

  it('[§6.1] el aviso son dos lineas exactas con enlaces a Terminos y Privacidad', () => {
    expect(ASSISTANT_NOTICE_TITLE).toBe('Antes de empezar: aviso de privacidad');
    expect(ASSISTANT_NOTICE_INTRO).toBe('Para responderte, Tipi envía un resumen clínico de tu mascota, sin nombres, a Google (Vertex AI) y no guarda tus preguntas ni las respuestas.');
    expect(ASSISTANT_NOTICE_LEGAL_LEAD).toBe('Es orientativo y no sustituye al veterinario. Más detalle en los');
    expect(NOTICE_LEGAL_LINKS.terms).toEqual({ label: 'Términos y Condiciones', to: '/terminos' });
    expect(NOTICE_LEGAL_LINKS.privacy).toEqual({ label: 'Política de Privacidad', to: '/privacidad' });
  });

  it('[§6.1] la pantalla no contiene vector, 12 meses, 14 dias, 30 dias, 6 horas ni descarga', () => {
    const all = JSON.stringify([ASSISTANT_NOTICE_INTRO, ASSISTANT_NOTICE_LEGAL_LEAD]);
    expect(all).not.toMatch(/vector|12 meses|14 días|30 días|6 horas|descarga/i);
  });

  it('sin marcadores pendientes (guarda de publicación en limpio)', () => {
    expect(pendingNoticeMarkers()).toEqual([]);
    const all = JSON.stringify([ASSISTANT_NOTICE_INTRO, ASSISTANT_NOTICE_LEGAL_LEAD]);
    expect(all).not.toContain('N-5');
    expect(all).not.toContain('H-08');
    expect(all).not.toContain('PENDIENTE');
  });
});

describe('T3270 textos aprobados de estado (ficha y Manada)', () => {
  it('cuota restante (asistente del veterinario, sin cambios)', () => {
    expect(quotaLine(6, 10)).toBe('Te quedan 6 de 10 preguntas hoy. Se reinician mañana a las 00:00.');
    expect(quotaLine(0, 10)).toBe('Te quedan 0 de 10 preguntas hoy.');
    expect(quotaLine(1, 1)).toBe('Te queda 1 de 1 pregunta hoy. Se reinician mañana a las 00:00.');
  });

  it('[T3535] «Tu disponibilidad»: dos filas Hoy y Este mes con el texto firmado en el prototipo T3531', () => {
    const q = { dailyLimit: 20, remaining: 12, monthlyLimit: 200, monthlyRemaining: 148, monthResetsLabel: 'el 1 de enero' };
    expect(availabilityRows(q)).toEqual([
      { label: 'Hoy', text: 'Te quedan 12 de 20 preguntas. Se renuevan mañana a las 00:00.', exhausted: false },
      { label: 'Este mes', text: 'Te quedan 148 de 200 preguntas. Se renuevan el 1 de enero a las 00:00.', exhausted: false },
    ]);
    expect(availabilityRows({ ...q, remaining: 0 })[0]).toEqual({ label: 'Hoy', text: 'Agotado. Hiciste tus 20 preguntas de hoy. Vuelves a preguntar mañana a las 00:00.', exhausted: true });
    expect(availabilityRows({ ...q, remaining: 9, monthlyRemaining: 0 })).toEqual([
      { label: 'Hoy', text: 'Te quedan 9 de 20 preguntas, pero el límite del mes ya se cumplió.', exhausted: false },
      { label: 'Este mes', text: 'Agotado. Hiciste tus 200 preguntas de este mes. Vuelves a preguntar el 1 de enero a las 00:00.', exhausted: true },
    ]);
    expect(availabilityRows({ ...q, remaining: 1 })[0]!.text).toBe('Te queda 1 de 20 preguntas. Se renuevan mañana a las 00:00.');
  });

  it('[T3535] la fecha de renovacion mensual sale del reinicio diario del servidor (hora de Bogota)', () => {
    expect(monthResetLabel('2026-12-11T05:00:00.000Z')).toBe('el 1 de enero');
    expect(monthResetLabel('2026-11-06T05:00:00.000Z')).toBe('el 1 de diciembre');
    expect(monthResetLabel('2026-12-01T05:00:00.000Z')).toBe('el 1 de diciembre'); // hoy es 30 de noviembre
    expect(monthResetLabel('')).toBe('el día 1 del mes siguiente');
  });

  it('[T3535] 429 mensual: titulo y mensaje propios, sin codigos', () => {
    const view = askErrorView({ code: 'ERR-AI-MONTHLY-QUOTA-EXCEEDED', status: 429 }, 'Luna', 'PET', 20, { limit: 200, resetsLabel: 'el 1 de enero' });
    expect(view).toMatchObject({ kind: 'MONTHLY_QUOTA', title: 'Este mes ya has hecho todas tus preguntas', retry: false });
    expect(view.body).toBe('El asistente descansa hasta el 1 de enero a las 00:00 y entonces vuelves a tener tus 200 preguntas del mes. Mientras tanto, el historial de Luna sigue a tu disposición en «Historial / archivos».');
  });

  it('cuota agotada: remite al historial de la ficha o, en la Manada, a las fichas', () => {
    expect(quotaExhaustedTexts('PET', 'Luna', 10).body).toBe('El asistente descansa hasta mañana a las 00:00 y entonces vuelves a tener tus 10 preguntas. Mientras tanto, el historial de Luna sigue a tu disposición en «Historial / archivos».');
    expect(quotaExhaustedTexts('HERD', null, 10).body).toBe('El asistente descansa hasta mañana a las 00:00 y entonces vuelves a tener tus 10 preguntas. Mientras tanto, el historial de tus mascotas sigue a tu disposición en sus fichas.');
    expect(quotaExhaustedTexts('PET', 'Luna', 10).title).toBe('Hoy ya has hecho todas tus preguntas');
    expect(quotaExhaustedTexts('PET', 'Luna', 10).hint).toBe('Vuelve mañana a partir de las 00:00 para hacer otra pregunta.');
  });

  it('rechazo amable con el nombre de la mascota y sin gasto de cuota', () => {
    expect(refusalTexts('Toby')).toEqual({
      answer: 'De eso no sé, ¡yo solo entiendo de Toby! Pregúntame por su peso, sus vacunas o cómo le fue en su última visita, y te ayudo encantado.',
      note: 'Esta pregunta no ha gastado ninguna de tus preguntas de hoy.',
    });
  });

  it('interruptor apagado: gris con el texto aprobado', () => {
    expect(disabledTexts('PET', 'Luna')).toEqual({ title: 'El asistente no está disponible por ahora', body: 'El equipo de Tipi lo ha desactivado temporalmente. Tus datos y el historial de Luna no se ven afectados.', action: 'Preguntar al asistente' });
    expect(disabledTexts('HERD', null).body).toBe('El equipo de Tipi lo ha desactivado temporalmente. Tus datos y el historial de tus mascotas no se ven afectados.');
  });

  it('campo de pregunta', () => {
    expect(placeholderQuestion()).toBe('Por ejemplo: ¿cómo va su peso este año?');
  });
});

describe('T3270 errores del servidor sin jerga ni códigos', () => {
  const v = (code: string, status: number, scope?: 'USER' | 'GLOBAL') => askErrorView({ code, status, ...(scope === undefined ? {} : { scope }) }, 'Luna', 'PET', 10);
  it('503 ERR-AI-UNAVAILABLE: «No hemos podido responder ahora», conserva la pregunta y permite reintentar', () => {
    expect(v('ERR-AI-UNAVAILABLE', 503)).toMatchObject({ kind: 'UNAVAILABLE', title: 'No hemos podido responder ahora', body: 'El asistente no está disponible en este momento. Tu pregunta sigue en el campo; prueba de nuevo en unos minutos.', retry: true });
  });
  it('429 de cuota (usuario o global): mismo mensaje de cuota agotada', () => {
    expect(v('ERR-AI-QUOTA-EXCEEDED', 429, 'USER').kind).toBe('QUOTA');
    expect(v('ERR-AI-QUOTA-EXCEEDED', 429, 'GLOBAL').kind).toBe('QUOTA');
  });
  it('404 ERR-AI-DISABLED: pasa a gris; 404 mascota: «Ya no puedes ver el historial»; 403 consentimiento: pide el aviso', () => {
    expect(v('ERR-AI-DISABLED', 404).kind).toBe('DISABLED');
    expect(v('ERR-PET-NOT-FOUND', 404).kind).toBe('PET_GONE');
    expect(v('ERR-AI-CONSENT-REQUIRED', 403).kind).toBe('CONSENT');
    expect(v('ERR-AI-NOTICE-OUTDATED', 400).kind).toBe('NOTICE_OUTDATED');
    expect(v('ERR-ACC-FORBIDDEN', 403).kind).toBe('FORBIDDEN');
    expect(v('ERR-AI-QUESTION-INVALID', 422).kind).toBe('QUESTION');
    expect(v('ERR-RATE-LIMITED', 429).kind).toBe('RATE_LIMITED');
  });
  it('un código desconocido o fallo de red cae a «No hemos podido responder ahora» sin mostrar el código', () => {
    const out = v('ERR-LO-QUE-SEA', 500);
    expect(out.kind).toBe('UNAVAILABLE');
    expect(JSON.stringify(out)).not.toContain('ERR-');
  });
});

describe('T3270 historial del servidor y validacion de la pregunta (REQ-IAD22-014, INV-022-012)', () => {
  it('el cliente no envia turnos: `trimTurns` ya no existe (el contexto sale del historial guardado en el servidor)', async () => {
    const mod = (await import('../../../src/presentation/web/assistant-view.ts')) as Record<string, unknown>;
    expect(mod['trimTurns']).toBeUndefined();
  });
  it('la pregunta se valida antes de enviar: 1..500 caracteres tras recortar, sin caracteres de control', () => {
    expect(validateDraft('  ¿Cómo va su peso?  ')).toEqual({ ok: true, question: '¿Cómo va su peso?' });
    for (const bad of ['', '   ', 'x'.repeat(501), 'a\u0000b']) expect(validateDraft(bad).ok, bad).toBe(false);
    expect(validateDraft('x'.repeat(500)).ok).toBe(true);
  });
});
