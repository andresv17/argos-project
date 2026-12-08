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
  ASSISTANT_NOTICE_SECTIONS,
  ASSISTANT_NOTICE_TITLE,
  ASSISTANT_NOTICE_VERSION,
  NOTICE_CLOSING,
  RETENTION_BULLETS,
  RETENTION_TITLE,
  askErrorView,
  disabledTexts,
  pendingNoticeMarkers,
  placeholderQuestion,
  quotaExhaustedTexts,
  quotaLine,
  refusalTexts,
  trimTurns,
  validateDraft,
} from '../../../src/presentation/web/assistant-view.ts';

describe('T3270 aviso aprobado (assistant-1)', () => {
  it('[decision 1] la version es assistant-1 y coincide con la del servidor', () => {
    expect(ASSISTANT_NOTICE_VERSION).toBe('assistant-1');
    expect(readFileSync('src/domain/ai/ai-notice.ts', 'utf8')).toContain("AI_NOTICE_VERSION = 'assistant-1'");
  });

  it('[decision 5] el cuerpo ampliado se muestra EXACTO (encabezado, intro, 5 apartados y cierre)', () => {
    expect(ASSISTANT_NOTICE_TITLE).toBe('Antes de empezar: aviso de privacidad');
    expect(ASSISTANT_NOTICE_INTRO).toBe(
      'Para responderte, Tipi envía un resumen clínico de la mascota (sin su nombre propio ni el tuyo) a un proveedor externo de inteligencia artificial, Google (Vertex AI). El resumen no incluye tu nombre, tu correo ni datos de otras mascotas.',
    );
    expect(ASSISTANT_NOTICE_SECTIONS).toEqual([
      { lead: 'Qué guardamos.', text: 'Tipi no guarda tus preguntas ni las respuestas: solo cuenta cuántas preguntas haces cada día.' },
      { lead: 'Entrenamiento.', text: 'Según la documentación oficial de Google Cloud, Google no usa estos datos para entrenar ni ajustar sus modelos sin tu permiso previo ni el de Tipi. Tipi no ha dado ese permiso.' },
      { lead: 'Registros del proveedor.', text: 'Google puede registrar las preguntas y respuestas para detectar abusos y conservarlas hasta 90 días en la misma región donde se procesan.' },
      { lead: 'Dónde se procesa y se guarda.', text: 'El procesamiento de la inteligencia artificial ocurre en Estados Unidos (región us-central1, Iowa). Tipi guarda sus propios datos en Estados Unidos (Ohio).' },
      { lead: 'No sustituye al veterinario.', text: 'Las respuestas son orientativas.' },
    ]);
    expect(NOTICE_CLOSING).toBe('Puedes retirar tu consentimiento cuando quieras desde este mismo panel. Si el aviso cambia, te lo volveremos a pedir.');
  });

  it('[decision 8, H-08 cerrado 2026-12-08] las copias de §3.2 van completas con plazos reales: copias 14 d, registros 30 d, Neon 6 h, sin marcadores', () => {
    expect(RETENTION_TITLE).toBe('Cuánto tiempo se conservan tus datos');
    expect(RETENTION_BULLETS).toHaveLength(9);
    expect(RETENTION_BULLETS[0]).toEqual({ lead: 'Preguntas y respuestas del asistente:', text: 'no se guardan en Tipi. Solo guardamos cuántas preguntas haces por día, y ese contador se borra a los 35 días o cuando eliminas tu cuenta.' });
    expect(RETENTION_BULLETS[1]!.text).toContain('Puedes retirarlo cuando quieras desde este mismo panel.');
    expect(RETENTION_BULLETS[3]!.text).toContain('hasta 90 días');
    expect(RETENTION_BULLETS[4]).toEqual({ lead: 'Copias de seguridad:', text: 'Las copias de respaldo que contienen tus datos se borran automáticamente a los 14 días.' });
    expect(RETENTION_BULLETS[5]).toEqual({ lead: 'Registros técnicos:', text: 'Tipi conserva registros técnicos de funcionamiento durante 30 días. Los registros no contienen el texto de tus preguntas ni de tus sugerencias.' });
    expect(RETENTION_BULLETS[6]).toEqual({ lead: 'Recuperación de la base de datos:', text: 'Para poder recuperar la base de datos ante un fallo, el proveedor de la base de datos conserva un historial de cambios de hasta 6 horas.' });
    expect(RETENTION_BULLETS[7]!.lead).toBe('Eliminar tu cuenta');
    expect(RETENTION_BULLETS[8]).toEqual({ lead: 'Descarga de tus datos:', text: 'La exportación que descargas desde tu cuenta incluye tus mascotas y sus registros. No incluye tus sugerencias, tu consentimiento ni tus contadores de uso.' });
    expect(JSON.stringify(RETENTION_BULLETS)).not.toMatch(/borrado total|no guardamos copias|snapshot|ramas de respaldo/i);
  });

  it('[H-08 cerrado] ya no queda ningún marcador pendiente (guarda de publicación en limpio); versión del aviso intacta', () => {
    expect(pendingNoticeMarkers()).toEqual([]);
    expect(ASSISTANT_NOTICE_VERSION).toBe('assistant-1');
    const all = JSON.stringify([ASSISTANT_NOTICE_INTRO, ASSISTANT_NOTICE_SECTIONS, NOTICE_CLOSING, RETENTION_BULLETS]);
    expect(all).not.toContain('N-5');
    expect(all).not.toContain('H-08');
    expect(all).not.toContain('PENDIENTE');
    expect(all).not.toContain('[A CONFIRMAR');
  });
});

describe('T3270 textos aprobados de estado (ficha y Manada)', () => {
  it('cuota restante', () => {
    expect(quotaLine(6, 10)).toBe('Te quedan 6 de 10 preguntas hoy. Se reinician mañana a las 00:00.');
    expect(quotaLine(0, 10)).toBe('Te quedan 0 de 10 preguntas hoy.');
    expect(quotaLine(1, 1)).toBe('Te queda 1 de 1 pregunta hoy. Se reinician mañana a las 00:00.');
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

describe('T3270 turnos solo de memoria (REQ-IAD22-014, INV-022-007)', () => {
  const turn = (n: number, refused = false) => ({ question: `p${n}`, answer: `r${n}`, refused });
  it('al servidor viajan los 6 últimos turnos y NUNCA los rechazados', () => {
    const all = [...Array.from({ length: 8 }, (_, i) => turn(i)), turn(99, true)];
    const sent = trimTurns(all);
    expect(sent).toHaveLength(6);
    expect(sent.map((t) => t.question)).toEqual(['p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
    expect(sent.every((t) => Object.keys(t).sort().join() === 'answer,question')).toBe(true);
  });
  it('la pregunta se valida antes de enviar: 1..500 caracteres tras recortar, sin caracteres de control', () => {
    expect(validateDraft('  ¿Cómo va su peso?  ')).toEqual({ ok: true, question: '¿Cómo va su peso?' });
    for (const bad of ['', '   ', 'x'.repeat(501), 'a\u0000b']) expect(validateDraft(bad).ok, bad).toBe(false);
    expect(validateDraft('x'.repeat(500)).ok).toBe(true);
  });
});
