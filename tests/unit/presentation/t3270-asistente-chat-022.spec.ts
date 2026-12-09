/**
 * T3270 (022, Bloque E, #27): componente del chat (`AssistantChatView`, presentacional, sin jsdom: `renderToStaticMarkup`) en los estados del prototipo T3260 firmado: vacío con aviso, procesando,
 * conversación con respuesta, rechazo amable, cuota agotada, error de servicio, interruptor apagado en gris (igual que «Escena») y foco/orden de tab. Texto de la respuesta SOLO como texto (sin HTML),
 * `role="log"` con `aria-live="polite"`, cuota restante visible, aviso aprobado `assistant-1` y retiro del consentimiento en el propio panel.
 *
 * @implements REQ-IAD22-001, REQ-IAD22-005, REQ-IAD22-006, INV-022-007
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AssistantChatView, type AssistantChatViewProps } from '../../../src/presentation/web/components/AssistantChat.tsx';
import { askErrorView, disabledTexts } from '../../../src/presentation/web/assistant-view.ts';

const ASSISTANT_DISCLAIMER_PROBE = 'no sustituye';
const noop = (): void => undefined;
const base: AssistantChatViewProps = {
  idPrefix: 'as',
  scope: 'PET',
  headingLevel: 3,
  petName: 'Luna',
  phase: 'CHAT',
  noticeOutdated: false,
  quota: { dailyLimit: 10, remaining: 6 },
  turns: [],
  draft: '',
  pending: false,
  failure: null,
  fieldError: null,
  consentBusy: false,
  confirmWithdraw: false,
  withdrawError: null,
  emptyLog: null,
  canWrite: true,
  textareaRef: { current: null },
  onDraft: noop,
  onSubmit: noop,
  onRetry: noop,
  onAccept: noop,
  onAskWithdraw: noop,
  onConfirmWithdraw: noop,
  onCancelWithdraw: noop,
  onReload: noop,
  onReloadStatus: noop,
};
const render = (over: Partial<AssistantChatViewProps> = {}): string => renderToStaticMarkup(h(AssistantChatView, { ...base, ...over }));

describe('T3270 estado 1: vacío con aviso de consentimiento', () => {
  const html = render({ phase: 'NOTICE' });
  it('muestra el aviso aprobado y el botón «Acepto y quiero preguntar» (REQ-IAD22-006)', () => {
    expect(html).toContain('Antes de empezar: aviso de privacidad');
    expect(html).toContain('Google (Vertex AI)');
    expect(html).toContain('Términos y Condiciones');
    expect(html).toContain('href="/privacidad"');
    expect(html).toContain('Acepto y quiero preguntar');
    expect(html).toMatch(/role="group"[^>]*aria-labelledby="as-notice-title"/);
  });
  it('campo y «Enviar pregunta» inactivos con la razón visible; mensaje vacío del prototipo', () => {
    expect(html).toMatch(/<textarea[^>]*\sdisabled=""/);
    expect(html).toMatch(/<button[^>]*\sdisabled=""[^>]*>Enviar pregunta<\/button>/);
    expect(html).toContain('Acepta el aviso de arriba para poder escribir.');
    expect(html).toContain('Aún no hay mensajes. Cuando aceptes el aviso, puedes empezar.');
  });
  it('[orden de Neo 2026-12-08] la conversacion (log + caja de pregunta) vive en su propia tarjeta, fuera del aviso y del encabezado', () => {
    const html = renderToStaticMarkup(h(AssistantChatView, base));
    const card = /<div data-testid="assistant-chat-card"[^>]*>([\s\S]*)<\/div><\/section>$/.exec(html)?.[1] ?? '';
    expect(card).toContain('role="log"');
    expect(card).toContain('<form');
    expect(card).not.toContain(ASSISTANT_DISCLAIMER_PROBE);
  });
  it('el aviso fijo «no sustituye al veterinario» está siempre visible sobre el chat', () => {
    expect(html.indexOf('no sustituyen al veterinario')).toBeGreaterThan(-1);
    expect(html.indexOf('no sustituyen al veterinario')).toBeLessThan(html.indexOf('<textarea'));
  });
  it('el aviso corto no trae el desplegable de plazos (pasó a las páginas legales) y sin marcadores', () => {
    expect(html).not.toContain('Cuánto tiempo se conservan tus datos');
    expect(html).not.toContain('PENDIENTE');
  });
  it('con el aviso desactualizado pide recargar', () => {
    expect(render({ phase: 'NOTICE', noticeOutdated: true })).toContain('Recarga la página');
  });
});

describe('T3270 estados 2 y 3: procesando y conversación', () => {
  const turn = { question: '¿Cómo ha evolucionado el peso de Luna este año?', answer: 'Luna pesaba 18,2 kg en enero y 19,1 kg en octubre.', refused: false };
  it('registro con role=log, aria-live polite y etiqueta; pregunta y respuesta se rotulan «Tú» y «Asistente IA»', () => {
    const html = render({ turns: [turn] });
    expect(html).toMatch(/role="log"[^>]*aria-live="polite"[^>]*aria-relevant="additions"[^>]*aria-label="Conversación con el asistente"/);
    expect(html).toContain('Tú');
    expect(html).toContain('Asistente IA');
    expect(html).toContain('Luna pesaba 18,2 kg');
  });
  it('[INV-022-007] el texto de la respuesta se pinta SOLO como texto: el HTML del modelo se escapa', () => {
    const html = render({ turns: [{ question: 'q', answer: '<img src=x onerror=alert(1)><b>hola</b>', refused: false }] });
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<b>hola</b>');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).not.toContain('dangerouslySetInnerHTML');
  });
  it('procesando: campo y botón bloqueados y aviso de estado «El asistente está preparando la respuesta…»', () => {
    const html = render({ pending: true, turns: [] });
    expect(html).toContain('El asistente está preparando la respuesta…');
    expect(html).toMatch(/<textarea[^>]*\sdisabled=""/);
    expect(html).toMatch(/<button[^>]*\sdisabled=""[^>]*>Enviar pregunta<\/button>/);
  });
  it('cuota restante visible y asociada al campo', () => {
    const html = render();
    expect(html).toContain('Te quedan 6 de 10 preguntas hoy. Se reinician mañana a las 00:00.');
    expect(html).toMatch(/<textarea[^>]*aria-describedby="as-hint as-quota"/);
    expect(html).toContain('Tu pregunta sobre Luna');
    expect(html).toContain('Máximo 500 caracteres. Solo respondo sobre Luna: su historial, peso, vacunas y evolución.');
    expect(html).toMatch(/maxLength="500"/i);
  });
});

describe('T3270 estado 4: rechazo amable', () => {
  it('respuesta normal con el nombre de la mascota y la nota de que no gastó cuota', () => {
    const html = render({ turns: [{ question: '¿Qué tiempo hará mañana?', answer: 'texto del servidor', refused: true }] });
    expect(html).toContain('De eso no sé, ¡yo solo entiendo de Luna!');
    expect(html).toContain('Esta pregunta no ha gastado ninguna de tus preguntas de hoy.');
    expect(html).not.toContain('texto del servidor');
  });
});

describe('T3270 estado 5: cuota agotada', () => {
  const failure = askErrorView({ code: 'ERR-AI-QUOTA-EXCEEDED', status: 429, scope: 'USER' }, 'Luna', 'PET', 10);
  const html = render({ quota: { dailyLimit: 10, remaining: 0 }, failure, turns: [{ question: '¿Y las vacunas?', answer: 'Están al día.', refused: false }] });
  it('mensaje del equipo con la hora de reinicio, historial conservado y campo inactivo con la razón', () => {
    expect(html).toContain('Hoy ya has hecho todas tus preguntas');
    expect(html).toContain('el historial de Luna sigue a tu disposición en «Historial / archivos»');
    expect(html).toContain('Están al día.');
    expect(html).toMatch(/<textarea[^>]*\sdisabled=""/);
    expect(html).toContain('Vuelve mañana a partir de las 00:00 para hacer otra pregunta.');
    expect(html).toContain('Te quedan 0 de 10 preguntas hoy.');
  });
});

describe('T3270 estado 6: error de servicio', () => {
  const failure = askErrorView({ code: 'ERR-AI-UNAVAILABLE', status: 503 }, 'Luna', 'PET', 10);
  const html = render({ failure, draft: '¿Cómo ha evolucionado el peso de Luna este año?' });
  it('alerta con rótulo y texto, la pregunta sigue en el campo y hay «Reintentar»; sin códigos ni detalles', () => {
    expect(html).toContain('No hemos podido responder ahora');
    expect(html).toContain('Tu pregunta sigue en el campo');
    expect(html).toContain('¿Cómo ha evolucionado el peso de Luna este año?</textarea>');
    expect(html).toContain('>Reintentar<');
    expect(html).toMatch(/role="alert"/);
    expect(html).not.toMatch(/ERR-|503/);
  });
});

describe('T3270 estado 7: interruptor apagado, en gris como «Escena»', () => {
  const html = render({ phase: 'DISABLED' });
  it('la pestaña se mantiene, con explicación en texto, sin campo ni botón activos', () => {
    const d = disabledTexts('PET', 'Luna');
    expect(html).toContain(d.title);
    expect(html).toContain(d.body);
    expect(html).not.toContain('<textarea');
    const buttons = html.match(/<button\b[^>]*>/g) ?? [];
    expect(buttons.length).toBeGreaterThan(0);
    for (const b of buttons) expect(b).toMatch(/\sdisabled(?:=|\s|>)/);
    expect(html).toMatch(/border-slate-\d{3}[^"]*bg-slate-100|bg-slate-100[^"]*border-slate-\d{3}/);
  });
});

describe('T3270 estado 8: foco y orden de tab', () => {
  it('orden: campo, Enviar (y Reintentar si hay error); sin tabindex positivo; foco visible terracota', () => {
    const html = render({ failure: askErrorView({ code: 'ERR-AI-UNAVAILABLE', status: 503 }, 'Luna', 'PET', 10) });
    expect(html.indexOf('<textarea')).toBeLessThan(html.indexOf('>Enviar pregunta<'));
    expect(html.indexOf('>Enviar pregunta<')).toBeLessThan(html.indexOf('>Reintentar<'));
    expect(html).not.toMatch(/tabindex="[1-9]/);
    expect(html).toContain('focus-visible:ring-terracota');
  });
  it('el log no es foco (sin tabindex) y el campo tiene etiqueta asociada', () => {
    const html = render();
    expect(/role="log"[^>]*tabindex/.test(html)).toBe(false);
    expect(html).toMatch(/<label for="as-question"[^>]*>Tu pregunta sobre Luna<\/label>/);
    expect(html).toMatch(/<textarea id="as-question"/);
  });
});

describe('T3270 retiro del consentimiento en el propio panel (decisión 8)', () => {
  it('con consentimiento vigente hay «Retirar mi consentimiento» y, al pedirlo, una confirmación en línea', () => {
    expect(render()).toContain('Retirar mi consentimiento');
    const confirm = render({ confirmWithdraw: true });
    expect(confirm).toContain('¿Retirar tu consentimiento?');
    expect(confirm).toContain('Sí, retirar');
    expect(confirm).toContain('Cancelar');
  });
});

describe('T3270 sin persistencia y sin HTML crudo', () => {
  it('el componente no usa dangerouslySetInnerHTML ni almacenamiento del navegador', () => {
    const src = readFileSync('src/presentation/web/components/AssistantChat.tsx', 'utf8');
    expect(src).not.toMatch(/dangerouslySetInnerHTML|localStorage|sessionStorage|indexedDB/);
  });
});
