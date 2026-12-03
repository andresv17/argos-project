/**
 * T2341 (Feature 017, Bloque D, GH #126; PRUEBAS ROJAS hasta T2344; `/keymaker`): hora del sintoma en la interfaz (REQ-PAR17-004, EDGE-017-004, AD-17-06; criterios H1, H2, H5, H7 del acta /sati T2340 §3).
 * Sin jsdom: `renderToStaticMarkup` del formulario («Hora (opcional)» con los segmentos «Hora» y «Minuto», solo con categoria Sintoma), del listado de Parametros («{fecha} · HH:MM», a lectores «a las HH:MM»,
 * sin hora = solo la fecha), de los valores iniciales de edicion y de la validacion en cliente con el esquema del modulo (`spec.schema`, sin nombrar el validador: T2344 lo cambia a `CreateCustomParameterInputV17`).
 * El comportamiento de teclado (H3 «09»+«30» emite `09:30`, H4 pegar «0930», H6 a 320/1024/1280, H8 axe) es de navegador y queda para T2347.
 *
 * Entradas legitimas en verde HOY: la hora no esta en el DOM fuera de Sintoma, el sintoma sin hora se lista solo con la fecha, un campo de hora vacio no viaja, `occurredTime` ausente es valido.
 *
 * @implements REQ-PAR17-004, EDGE-017-004, AD-17-06, NFR-017-004
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PetDashboard } from '../../../src/presentation/web/components/PetDashboard.tsx';
import { RecordForm } from '../../../src/presentation/web/components/RecordForm.tsx';
import { browserTimeZone, timeFieldHelp } from '../../../src/presentation/web/time-zone.ts';
import { recordInitialValues } from '../../../src/presentation/web/record-actions.ts';
import { RECORD_MODULES } from '../../../src/presentation/web/records.ts';
import { formValues, validateInput } from '../../../src/presentation/web/validation.ts';
import { dashboard } from './presentation-fixtures.ts';

const noop = (): void => undefined;
const PARAMETERS = RECORD_MODULES.find((m) => m.id === 'customParameters')!;
// 020 (T2793): la ayuda ya no fija Bogotá; usa la zona del navegador (con respaldo America/Bogota).
const HELP = timeFieldHelp(browserTimeZone());
const clean = (value: string): string => value.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '');
const form = (initial: Record<string, string>, extra: Record<string, unknown> = {}): string =>
  renderToStaticMarkup(h(RecordForm, { spec: PARAMETERS, onSubmit: async () => undefined, species: 'CANINE', initial, ...extra } as never));
const timeFieldset = (markup: string): string => /<fieldset[^>]*>(?:(?!<\/fieldset>)[\s\S])*?<legend[^>]*>\s*Hora \(opcional\)[\s\S]*?<\/fieldset>/.exec(markup)?.[0] ?? '';

describe('T2341 formulario: campo «Hora (opcional)» del sintoma (REQ-PAR17-004, H1, H2)', () => {
  it('[REQ-PAR17-004][H1] con categoria «Sintoma» aparece el campo de hora, exactamente uno, en el alta', () => {
    const markup = form({ category: 'SYMPTOM' });
    expect(markup.match(/Hora \(opcional\)/g) ?? []).toHaveLength(1);
    expect(timeFieldset(markup), 'fieldset con leyenda «Hora (opcional)»').not.toBe('');
  });

  it('[REQ-PAR17-004][H1] con cualquier otra categoria el campo NO esta en el DOM (alta y edicion) — entrada legitima en verde', () => {
    for (const category of ['DIET_CHANGE', 'ALLERGY', 'SURGERY', 'BEHAVIOR', 'OTHER']) {
      for (const mode of ['create', 'edit'] as const) {
        const markup = form({ category, title: 'x', description: 'y', recordedAt: '2026-11-04' }, { mode });
        expect(markup, `${category}/${mode}`).not.toContain('Hora (opcional)');
        expect(markup, `${category}/${mode}`).not.toContain('aria-label="Minuto"');
      }
    }
  });

  it('[REQ-PAR17-004][H2] dentro del fieldset hay exactamente dos controles con nombre accesible «Hora» y «Minuto», numericos, de 2 digitos, con marcadores HH y MM y alto >= 48 px', () => {
    const fieldset = timeFieldset(form({ category: 'SYMPTOM' }));
    const inputs = [...fieldset.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]);
    expect(inputs).toHaveLength(2);
    expect(inputs.map((tag) => /aria-label="([^"]*)"/.exec(tag)?.[1])).toEqual(['Hora', 'Minuto']);
    expect(inputs.map((tag) => /placeholder="([^"]*)"/.exec(tag)?.[1])).toEqual(['HH', 'MM']);
    for (const tag of inputs) {
      expect(tag).toContain('inputMode="numeric"');
      expect(tag).toContain('maxLength="2"');
      expect(tag).toContain('min-h-12');
      expect(tag).not.toContain('type="time"'); // la presentacion 12/24 h dependeria del dispositivo; el contrato exige 24 h HH:mm
    }
  });

  it('[REQ-PAR17-004][H2] la ayuda visible fija la zona y el formato, y ambos segmentos la referencian con aria-describedby', () => {
    const fieldset = timeFieldset(form({ category: 'SYMPTOM' }));
    expect(clean(fieldset)).toContain(HELP);
    const helpId = new RegExp(`<[a-z]+[^>]*\\bid="([^"]+)"[^>]*>${HELP.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).exec(fieldset.replace(/<!-- -->/g, ''))?.[1];
    expect(typeof helpId, 'la ayuda tiene id').toBe('string');
    const inputs = [...fieldset.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]);
    for (const tag of inputs) expect(/aria-describedby="([^"]*)"/.exec(tag)?.[1] ?? '').toContain(helpId!);
  });

  it('[REQ-PAR17-004] en la edicion de un sintoma con hora guardada, los segmentos traen «09» y «30»', () => {
    const fieldset = timeFieldset(form({ category: 'SYMPTOM', recordedAt: '2026-11-04', title: 'Vómito', description: 'Dos veces.', symptomType: 'VOMIT', severity: 'MODERATE', occurredTime: '09:30' }, { mode: 'edit' }));
    expect(fieldset).not.toBe('');
    const values = [...fieldset.matchAll(/<input\b[^>]*>/g)].map((m) => /value="([^"]*)"/.exec(m[0])?.[1]);
    expect(values).toEqual(['09', '30']);
  });

  it('[REQ-PAR17-004] sin hora guardada los segmentos van vacios y la edicion los deja listos para escribir', () => {
    const fieldset = timeFieldset(form({ category: 'SYMPTOM', recordedAt: '2026-11-04', title: 'Vómito', description: 'Dos veces.', symptomType: 'VOMIT', severity: 'MODERATE' }, { mode: 'edit' }));
    expect(fieldset).not.toBe('');
    expect([...fieldset.matchAll(/<input\b[^>]*>/g)].map((m) => /value="([^"]*)"/.exec(m[0])?.[1] ?? '')).toEqual(['', '']);
  });
});

describe('T2341 valores iniciales de edicion y validacion en cliente (REQ-PAR17-004, H3, H5)', () => {
  const SYMPTOM = { id: 's1', petId: 'p', recordedAt: '2026-11-04', category: 'SYMPTOM', title: 'Vómito', description: 'Dos veces.', notes: null, createdAt: '2026-11-04T10:00:00.000Z', symptomType: 'VOMIT', severity: 'MODERATE' };

  it('[REQ-PAR17-004] recordInitialValues lleva la hora guardada al formulario de edicion como «HH:mm»', () => {
    expect(recordInitialValues('customParameters', { ...SYMPTOM, occurredTime: '09:30' })['occurredTime']).toBe('09:30');
  });

  it('[REQ-PAR17-004][EDGE-017-004] sin hora (null o ausente) el valor inicial queda vacio y no inventa una hora — entrada legitima en verde', () => {
    expect(recordInitialValues('customParameters', { ...SYMPTOM, occurredTime: null })['occurredTime'] ?? '').toBe('');
    expect(recordInitialValues('customParameters', SYMPTOM)['occurredTime'] ?? '').toBe('');
  });

  const body = (extra: Record<string, string>) =>
    formValues({ recordedAt: '2026-11-04', category: 'SYMPTOM', title: 'Vómito', description: 'Dos veces.', notes: '', symptomType: 'VOMIT', severity: 'MODERATE', ...extra });

  it('[REQ-PAR17-004][H3] el esquema del formulario acepta «09:30» y «23:59» con Sintoma, y un campo de hora vacio no viaja (hora ausente valida)', () => {
    expect(validateInput(PARAMETERS.schema, body({ occurredTime: '09:30' }))).toEqual({});
    expect(validateInput(PARAMETERS.schema, body({ occurredTime: '23:59' }))).toEqual({});
    expect(body({ occurredTime: '' })).not.toHaveProperty('occurredTime'); // vacio = ausente
    expect(validateInput(PARAMETERS.schema, body({ occurredTime: '' }))).toEqual({});
  });

  it('[REQ-PAR17-004][H3][H5] «24:00», «9:5» y «23:60» se rechazan en el campo occurredTime con mensaje de campo y SIN reflejar lo tecleado (R7)', () => {
    expect(validateInput(PARAMETERS.schema, body({ occurredTime: '09:30' }))).toEqual({}); // la entrada valida pasa: el rechazo siguiente es del valor y no del campo desconocido
    for (const value of ['24:00', '9:5', '23:60']) {
      const errors = validateInput(PARAMETERS.schema, body({ occurredTime: value }));
      expect(Object.keys(errors), value).toContain('occurredTime');
      expect(errors['occurredTime'], value).not.toContain(value);
    }
  });

  it('[REQ-PAR17-004][H5] una hora con categoria distinta de Sintoma se rechaza en el esquema del formulario sin reflejar el valor (la UI la descarta antes, el contrato la rechaza)', () => {
    expect(validateInput(PARAMETERS.schema, body({ occurredTime: '09:30' }))).toEqual({});
    const errors = validateInput(PARAMETERS.schema, formValues({ recordedAt: '2026-11-04', category: 'ALLERGY', title: 'Polen', description: 'Estornudos', occurredTime: '09:30' }));
    expect(Object.keys(errors)).toContain('occurredTime');
    expect(errors['occurredTime']).not.toContain('09:30');
  });
});

describe('T2341 listado de Parametros: fecha y hora del sintoma (REQ-PAR17-004, H7, AD-17-06)', () => {
  const TS = '2026-11-05T10:00:00.000Z';
  const symptom = (id: string, title: string, occurredTime: string | null | undefined) => ({
    id,
    petId: 'p',
    recordedAt: '2026-11-05',
    category: 'SYMPTOM',
    title,
    description: `Descripción de ${title}`,
    notes: null,
    createdAt: TS,
    revision: 0,
    symptomType: 'VOMIT',
    severity: 'MODERATE',
    ...(occurredTime === undefined ? {} : { occurredTime }),
  });
  const view = {
    ...dashboard('OWNER'),
    customParameters: [symptom('a', 'Con hora', '09:30'), symptom('b', 'Hora nula', null), symptom('c', 'Registro previo', undefined), { ...symptom('d', 'Alergia previa', undefined), category: 'ALLERGY', symptomType: null, severity: null }],
  };
  const markup = renderToStaticMarkup(h(PetDashboard, { dashboard: view, activeTab: 'customParameters', onTabChange: noop, onAddRecord: async () => undefined, onEdit: noop, onDelete: noop, mediaSlot: null, albumSlot: null, shareSlot: null, ownersSlot: null, careSlot: null } as never));
  const itemOf = (title: string): string => markup.split('<li').find((chunk) => chunk.includes(`<strong>${title}</strong>`)) ?? '';

  it('[REQ-PAR17-004][H7] el sintoma con hora muestra «{fecha} · HH:MM» y para lectores «a las HH:MM» (sr-only), con el separador oculto', () => {
    const item = itemOf('Con hora');
    expect(item).not.toBe('');
    expect(clean(item)).toContain('2026-11-05');
    expect(clean(item)).toMatch(/2026-11-05\s*·\s*(a las\s*)?09:30/); // el texto sr-only «a las » queda entre el separador y la hora en el orden del DOM
    expect(item).toContain('<span class="sr-only">a las </span>');
    expect(item).toMatch(/<span[^>]*aria-hidden="true"[^>]*>\s*·\s*<\/span>/);
    expect(item).toContain('tabular-nums'); // misma tipografia del chip de fecha
  });

  it('[REQ-PAR17-004][H7][EDGE-017-004] sin hora (null) y en registros previos (sin la clave) solo se ve la fecha: sin «Sin hora», sin guion y sin hora inventada — entrada legitima en verde', () => {
    for (const title of ['Hora nula', 'Registro previo', 'Alergia previa']) {
      const item = itemOf(title);
      expect(item, title).not.toBe('');
      expect(clean(item), title).toContain('2026-11-05');
      expect(clean(item), title).not.toMatch(/\d{2}:\d{2}/);
      expect(item, title).not.toContain('a las ');
      expect(clean(item), title).not.toContain('Sin hora');
      expect(clean(item), title).not.toMatch(/2026-11-05\s*[·\-–—]\s*(?!Intensidad)\S/);
    }
  });
});
