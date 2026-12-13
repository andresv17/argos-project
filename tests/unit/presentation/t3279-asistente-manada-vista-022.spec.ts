/**
 * T3279 (022, Bloque E, #27): panel «Asistente de la Manada» junto a «Escena» (prototipo T3278 firmado por Neo): selector NATIVO `<select>` de UNA mascota (solo con lectura clínica), estados sin
 * selección, mascota elegida, cero elegibles, mascota ya no accesible, cuota agotada, error, interruptor apagado en gris; reutiliza `AssistantChatView` de T3270 (cuota, consentimiento y retiro son
 * los mismos). Sin jsdom: `renderToStaticMarkup`, funciones puras de `assistant-herd.ts` e inspección del cableado en `HouseholdsPage`.
 *
 * @implements REQ-IAD22-013, REQ-IAD22-014, REQ-IAD22-005, REQ-IAD22-006, INV-022-004, INV-022-005, NFR-022-005
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AssistantChatView, type AssistantChatViewProps } from '../../../src/presentation/web/components/AssistantChat.tsx';
import { eligibleHerdPets, herdAfterSelect, type HerdState } from '../../../src/presentation/web/assistant-herd.ts';
import { askErrorView } from '../../../src/presentation/web/assistant-view.ts';

const noop = (): void => undefined;
const PETS = [{ id: 'p1', name: 'Luna' }, { id: 'p2', name: 'Toby' }, { id: 'p3', name: 'Kira' }];
const base: AssistantChatViewProps = {
  idPrefix: 'mn', scope: 'HERD', headingLevel: 4, petName: null, phase: 'CHAT', noticeOutdated: false, quota: { dailyLimit: 10, remaining: 6, monthlyLimit: 200, monthlyRemaining: 148, monthResetsLabel: 'el 1 de enero' }, turns: [], draft: '', pending: false, failure: null,
  fieldError: null, consentBusy: false, showNotice: false, noticeError: null, historyMessage: null, historyError: null, emptyLog: 'Elige una mascota para empezar la conversación.', canWrite: false,
  herd: { pets: PETS, selectedId: '', onSelect: noop, goneName: null },
  textareaRef: { current: null }, onDraft: noop, onSubmit: noop, onRetry: noop, onAccept: noop, onShowNotice: noop, onCloseNotice: noop, onClearHistory: noop, onReload: noop, onReloadStatus: noop,
};
const render = (over: Partial<AssistantChatViewProps> = {}): string => renderToStaticMarkup(h(AssistantChatView, { ...base, ...over }));

describe('T3279 estado 1: sin mascota seleccionada', () => {
  const html = render();
  it('encabezado «Asistente de la Manada», aviso fijo y selector NATIVO con la pregunta aprobada', () => {
    expect(html).toContain('Asistente IA de la Manada');
    expect(html).toContain('no sustituyen al veterinario');
    expect(html).toMatch(/<label for="mn-select"[^>]*>¿Sobre qué mascota quieres preguntar\?<\/label>/);
    expect(html).toMatch(/<select id="mn-select"/);
    expect(html).toContain('<option value="" selected="">Elige una mascota</option>');
    for (const p of PETS) expect(html).toContain(`<option value="${p.id}">${p.name}</option>`);
    expect(html).toContain('Pregunto sobre una sola mascota cada vez. Si cambias de mascota, verás la conversación de esa mascota.');
  });
  it('sin selección no se puede enviar: campo y «Enviar» inactivos con la razón en texto', () => {
    expect(html).toMatch(/<textarea[^>]*\sdisabled=""/);
    expect(html).toMatch(/<button[^>]*\sdisabled=""[^>]*>Enviar pregunta<\/button>/);
    expect(html).toContain('Elige una mascota arriba para poder escribir.');
    expect(html).toContain('Elige una mascota para empezar la conversación.');
    expect(html).toContain('>Tu pregunta</label>');
    expect(html).toContain('Te quedan 6 de 10 preguntas. Se renuevan mañana a las 00:00.');
  });
  it('no usa un combobox personalizado: ni role=combobox ni listbox', () => {
    expect(html).not.toMatch(/role="(combobox|listbox)"/);
  });
});

describe('T3279 estados 2 y 3: mascota elegida y cambio', () => {
  it('con Luna elegida: etiqueta y ayuda con su nombre, campo activo', () => {
    const html = render({ petName: 'Luna', canWrite: true, herd: { ...base.herd!, selectedId: 'p1' }, emptyLog: 'Has cambiado a Luna. Aquí está su conversación.' });
    expect(html).toContain('>Tu pregunta sobre Luna</label>');
    expect(html).toContain('Máximo 500 caracteres. Solo respondo sobre Luna: su historial, peso, vacunas y evolución.');
    expect(html).not.toMatch(/<textarea[^>]*\sdisabled=""/);
    expect(html).toContain('Has cambiado a Luna. Aquí está su conversación.');
    expect(html).toMatch(/<option value="p1" selected="">Luna<\/option>/);
  });
});

describe('T3279 estado 4: cero mascotas elegibles', () => {
  const html = render({ herd: { pets: [], selectedId: '', onSelect: noop, goneName: null }, noEligible: true, emptyLog: null });
  it('explicación en gris, selector, campo y «Enviar» inactivos con la razón y sin cuota ni aviso', () => {
    expect(html).toContain('Todavía no hay ninguna mascota sobre la que preguntar');
    expect(html).toContain('El asistente solo responde sobre mascotas de las que puedes ver el historial clínico. Cuando tengas acceso a alguna, aparecerá aquí.');
    expect(html).toMatch(/<select[^>]*\sdisabled=""/);
    expect(html).toContain('No hay mascotas disponibles.');
    expect(html).toContain('No hay ninguna mascota elegida.');
    expect(html).toMatch(/<textarea[^>]*\sdisabled=""/);
    expect(html).toMatch(/<button[^>]*\sdisabled=""[^>]*>Enviar pregunta<\/button>/);
    expect(html).toMatch(/border-slate-300 bg-slate-100/);
    expect(html).not.toContain('Antes de empezar');
  });
});

describe('T3279 estado 5: la mascota elegida ya no es accesible', () => {
  it('aviso con el nombre, conversación vaciada y selector sin ella; sin dato clínico ni código', () => {
    const html = render({ herd: { pets: PETS.filter((p) => p.id !== 'p2'), selectedId: '', onSelect: noop, goneName: 'Toby' } });
    expect(html).toContain('Ya no puedes ver el historial de Toby');
    expect(html).toContain('Hemos vaciado la conversación. Elige otra mascota para seguir preguntando.');
    expect(html).not.toContain('>Toby</option>');
    expect(html).not.toMatch(/ERR-|404/);
    expect(html).toMatch(/role="alert"/);
  });
});

describe('T3279 estados 6 a 9: rechazo, cuota agotada, error e interruptor apagado', () => {
  it('rechazo amable con el nombre de la mascota elegida', () => {
    const html = render({ petName: 'Toby', canWrite: true, herd: { ...base.herd!, selectedId: 'p2' }, turns: [{ question: '¿Qué tiempo hará mañana?', answer: 'x', refused: true }] });
    expect(html).toContain('De eso no sé, ¡yo solo entiendo de Toby!');
    expect(html).toContain('Esta pregunta no ha gastado ninguna de tus preguntas de hoy.');
  });
  it('cuota agotada: texto adaptado a la Manada («en sus fichas»), selector y campo inactivos, historial conservado', () => {
    const failure = askErrorView({ code: 'ERR-AI-QUOTA-EXCEEDED', status: 429, scope: 'USER' }, 'Toby', 'HERD', 10);
    const html = render({ petName: 'Toby', canWrite: true, quota: { dailyLimit: 10, remaining: 0, monthlyLimit: 200, monthlyRemaining: 148, monthResetsLabel: 'el 1 de enero' }, failure, herd: { ...base.herd!, selectedId: 'p2' }, turns: [{ question: '¿Y las vacunas?', answer: 'Están al día.', refused: false }] });
    expect(html).toContain('Hoy ya has hecho todas tus preguntas');
    expect(html).toContain('Mientras tanto, el historial de tus mascotas sigue a tu disposición en sus fichas.');
    expect(html).not.toContain('Historial / archivos');
    expect(html).toMatch(/<select[^>]*\sdisabled=""/);
    expect(html).toMatch(/<textarea[^>]*\sdisabled=""/);
    expect(html).toContain('Están al día.');
    expect(html).toContain('Agotado. Hiciste tus 10 preguntas de hoy.');
  });
  it('error de servicio: texto aprobado, la pregunta sigue en el campo y «Reintentar»', () => {
    const failure = askErrorView({ code: 'ERR-AI-UNAVAILABLE', status: 503 }, 'Toby', 'HERD', 10);
    const html = render({ petName: 'Toby', canWrite: true, failure, herd: { ...base.herd!, selectedId: 'p2' }, draft: '¿Cómo ha evolucionado el peso de Toby este año?' });
    expect(html).toContain('No hemos podido responder ahora');
    expect(html).toContain('>Reintentar<');
  });
  it('interruptor apagado: gris como «Escena», sin selector, campo ni botón activos', () => {
    const html = render({ phase: 'DISABLED' });
    expect(html).toContain('El asistente no está disponible por ahora');
    expect(html).toContain('Tus datos y el historial de tus mascotas no se ven afectados.');
    expect(html).not.toContain('<select');
    expect(html).not.toContain('<textarea');
    for (const b of html.match(/<button\b[^>]*>/g) ?? []) expect(b).toMatch(/\sdisabled(?:=|\s|>)/);
  });
  it('consentimiento unico (E1): sin activar la IA, el panel solo explica y ofrece «Activar funciones de IA» (sin aviso propio)', () => {
    const html = render({ phase: 'NOTICE' });
    expect(html).toContain('Para usar el Asistente IA necesitas activar las funciones de IA.');
    expect(html).toContain('Activar funciones de IA');
    expect(html).not.toContain('Antes de empezar: aviso de privacidad');
  });
});

describe('T3279 lógica pura de la Manada (assistant-herd.ts)', () => {
  const pets = [
    { id: 'p1', name: 'Luna', myRole: 'OWNER' },
    { id: 'p2', name: 'Toby', myRole: 'READER' },
    { id: 'p3', name: 'Kira', myRole: 'CAREGIVER' },
    { id: 'p4', name: 'Rex', myRole: 'ADMIN' },
  ];
  it('elegibles: solo con lectura clínica (OWNER, ADMIN, CAREGIVER); el READER queda fuera', () => {
    expect(eligibleHerdPets(pets, new Set()).map((p) => p.name)).toEqual(['Luna', 'Kira', 'Rex']);
    expect(eligibleHerdPets(pets, new Set(['p3'])).map((p) => p.name)).toEqual(['Luna', 'Rex']);
    expect(eligibleHerdPets([{ id: 'x', name: 'X', myRole: undefined }], new Set())).toEqual([]);
  });
  it('elegir otra mascota reinicia (anuncio «Has cambiado a…»); volver a «Elige una mascota» limpia; una inexistente se ignora', () => {
    const elig = eligibleHerdPets(pets, new Set());
    const s0: HerdState = { selectedId: '', goneName: null, announce: null };
    const s1 = herdAfterSelect(s0, elig, 'p1');
    expect(s1).toEqual({ selectedId: 'p1', goneName: null, announce: 'Has cambiado a Luna. Aquí está su conversación.' });
    expect(herdAfterSelect({ ...s1, goneName: 'Toby' }, elig, 'p3')).toMatchObject({ selectedId: 'p3', goneName: null });
    expect(herdAfterSelect(s1, elig, '')).toEqual({ selectedId: '', goneName: null, announce: null });
    expect(herdAfterSelect(s1, elig, 'inventada')).toEqual(s1);
  });
});

describe('T3279 cableado: pestaña propia «Asistente IA» junto a «Escena»', () => {
  const src = readFileSync('src/presentation/web/pages/HouseholdsPage.tsx', 'utf8');
  it('«Escena» solo monta HomeScene; el panel del asistente vive en la pestaña propia «asistente»', () => {
    const scene = src.slice(src.indexOf("tab === 'escena' ?"), src.indexOf("tab === 'asistente' ?"));
    expect(scene).toContain('<HomeScene');
    expect(scene).not.toContain('<AssistantHerdPanel');
    const own = src.slice(src.indexOf("tab === 'asistente' ?"), src.indexOf("tab === 'asistente' ?") + 700);
    expect(own).toContain('<AssistantHerdPanel');
    expect(src).toContain("{ key: 'asistente', label: 'Asistente IA' }");
  });
  it('el panel recibe las mascotas de la Manada con su rol (el selector filtra por lectura clínica)', () => {
    expect(src).toMatch(/<AssistantHerdPanel[^>]*pets=\{/);
  });
});
