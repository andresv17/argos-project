/**
 * T2341 (Feature 017, Bloque D, GH #126; PRUEBAS ROJAS hasta T2342/T2345; `/keymaker`): contrato observable por marcado de (1) el selector de fecha de registro (REQ-PAR17-001; cierre real en
 * `tests/e2e/pulido-017/t2341-calendario-017.spec.ts`), (2) el paso `0.1` del peso sin cambiar la precision de dominio (REQ-PAR17-002) y (3) el orden de Categorias (REQ-PAR17-005; criterios C1-C4 del acta
 * /sati T2340 §4). Sin jsdom (OBS-3 de T923): `renderToStaticMarkup` e inspeccion de la fuente.
 *
 * Entradas legitimas en verde HOY (guardas de regresion que T2342/T2345 no pueden romper): precision de dominio del peso, `noValidate`, paso 1 de las medidas, una sola logica de apertura del calendario,
 * un solo origen de `type="date"`, categoria inicial distinta de Sintoma. El resto es rojo por AUSENCIA real de implementacion.
 *
 * @implements REQ-PAR17-001, REQ-PAR17-002, REQ-PAR17-005, SC-017-006, NFR-017-004
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DateField } from '../../../src/presentation/web/components/DateField.tsx';
import { RecordForm } from '../../../src/presentation/web/components/RecordForm.tsx';
import { hasAtMostTwoDecimals, validateRecordInput } from '../../../src/domain/records/record-invariants.ts';
import { initialRecordValues, RECORD_MODULES } from '../../../src/presentation/web/records.ts';

const noop = (): void => undefined;
const spec = (id: string) => RECORD_MODULES.find((m) => m.id === id)!;
const form = (id: string, extra: Record<string, unknown> = {}): string => renderToStaticMarkup(h(RecordForm, { spec: spec(id), onSubmit: async () => undefined, ...extra } as never));
const dateField = (value: string, label = 'Fecha'): string =>
  renderToStaticMarkup(h(DateField, { id: 'weights-recordedAt', label, name: 'recordedAt', value, onChange: noop, errors: {}, required: true }));

/** Texto del elemento con ese id (sin etiquetas); `null` si no existe. */
const textOfId = (markup: string, id: string): string | null => {
  const found = new RegExp(`<([a-z0-9]+)[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)</\\1>`).exec(markup);
  return found === null ? null : found[2]!.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '');
};
const classOfId = (markup: string, id: string): string => new RegExp(`<[a-z0-9]+[^>]*\\bid="${id}"[^>]*>`).exec(markup)?.[0] ?? '';
const buttonOf = (markup: string): string => /<button[^>]*aria-label="Abrir calendario[^"]*"[^>]*>/.exec(markup)?.[0] ?? '';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe('T2341 selector de fecha: nombre y descripcion del boton del calendario (REQ-PAR17-001, F2, H-17-D3)', () => {
  it('[REQ-PAR17-001][F2] el boton se llama «Abrir calendario de {etiqueta}» (no el generico «Abrir calendario»)', () => {
    const markup = dateField('', 'Fecha de aplicación');
    expect(buttonOf(markup)).toContain('aria-label="Abrir calendario de Fecha de aplicación"');
    expect(markup).not.toMatch(/aria-label="Abrir calendario"/);
  });

  it('[REQ-PAR17-001][F2] sin fecha, el boton esta descrito (aria-describedby) por un sr-only «Sin fecha elegida»', () => {
    const markup = dateField('');
    const describedBy = /aria-describedby="([^"]+)"/.exec(buttonOf(markup))?.[1];
    expect(typeof describedBy, 'el boton tiene aria-describedby').toBe('string');
    expect(classOfId(markup, describedBy!)).toContain('sr-only');
    expect(textOfId(markup, describedBy!)).toBe('Sin fecha elegida');
  });

  it('[REQ-PAR17-001][F2] con fecha, el sr-only dice «Fecha elegida: DD/MM/AAAA» (y se actualiza con el valor)', () => {
    const markup = dateField('2026-03-14');
    const describedBy = /aria-describedby="([^"]+)"/.exec(buttonOf(markup))?.[1];
    expect(typeof describedBy).toBe('string');
    expect(textOfId(markup, describedBy!)).toBe('Fecha elegida: 14/03/2026');
    const other = dateField('2026-02-02');
    expect(textOfId(other, /aria-describedby="([^"]+)"/.exec(buttonOf(other))?.[1] ?? '')).toBe('Fecha elegida: 02/02/2026');
  });

  it('[REQ-PAR17-001][F2] el sr-only es hermano del boton dentro del mismo fieldset: no hay region aria-live nueva', () => {
    const markup = dateField('2026-03-14');
    expect(markup).not.toContain('aria-live');
    expect(markup).not.toContain('role="status"');
  });

  it('[REQ-PAR17-001] TODOS los selectores de fecha de los 6 formularios de registro usan el boton nombrado y descrito (una sola via de cierre)', () => {
    const dateFields = RECORD_MODULES.flatMap((m) => m.fields.filter((f) => f.type === 'date').map((f) => ({ module: m.id, field: f })));
    expect(dateFields.length).toBeGreaterThanOrEqual(8); // peso, medidas, vacuna x2, desparasitacion x2, consulta, parametro
    for (const { module, field } of dateFields) {
      const markup = form(module);
      const id = `${module}-${field.name}`;
      const fieldset = new RegExp(`<fieldset id="${id}"[\\s\\S]*?</fieldset>`).exec(markup)?.[0] ?? '';
      expect(fieldset, `${id} es un DateField`).not.toBe('');
      expect(buttonOf(fieldset), `${id}: nombre del boton`).toContain(`aria-label="Abrir calendario de ${field.label}"`);
      expect(buttonOf(fieldset), `${id}: aria-describedby`).toMatch(/aria-describedby="[^"]+"/);
    }
  });
});

describe('T2341 una sola logica de calendario para todos los formularios (REQ-PAR17-001, acta /sati §5.3.5)', () => {
  const SOURCES = sourceFiles('src/presentation/web');

  it('[REQ-PAR17-001][J2] ningun archivo declara un input type="date" (calendario propio, AD-17-44): ningun formulario tiene su propio selector nativo', () => {
    const owners = SOURCES.filter((file) => /<input\b[^>]*?\btype=["']date["']/.test(readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')));
    expect(owners).toEqual([]);
  });

  it('[REQ-PAR17-001][J2] showPicker() no se invoca en ningun archivo (sin logica de apertura nativa)', () => {
    const owners = SOURCES.filter((file) => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').includes('showPicker'));
    expect(owners).toEqual([]);
  });

  it('[REQ-PAR17-001] PetForm y CarePanel (otras fechas de la app) delegan en TextField type="date" y no abren calendarios propios', () => {
    for (const file of ['src/presentation/web/components/PetForm.tsx', 'src/presentation/web/components/CarePanel.tsx']) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).not.toContain('showPicker');
      expect(source, file).not.toMatch(/<input[^>]*type=["']date["']/);
    }
  });
});

describe('T2341 peso con paso 0.1 sin cambiar la precision de dominio (REQ-PAR17-002, P1-P4)', () => {
  const weightInput = (markup: string): string => /<input[^>]*name="weightKg"[^>]*>/.exec(markup)?.[0] ?? '';

  it('[REQ-PAR17-002][P1] el campo «Peso (kg)» declara step 0.1 en la especificacion del modulo y en el marcado, tipo number', () => {
    const field = spec('weights').fields.find((f) => f.name === 'weightKg')!;
    expect(field.step).toBe('0.1');
    const input = weightInput(form('weights'));
    expect(input).toContain('step="0.1"');
    expect(input).toContain('type="number"');
    expect(form('weights')).toMatch(/<label[^>]*>Peso \(kg\)/);
  });

  it('[REQ-PAR17-002][P1] solo el peso cambia: las medidas siguen en centimetros enteros (paso 1, teclado numerico)', () => {
    for (const name of ['neckCm', 'chestCm', 'backLengthCm', 'waistCm']) {
      const input = new RegExp(`<input[^>]*name="${name}"[^>]*>`).exec(form('measurements'))?.[0] ?? '';
      expect(input, name).toContain('step="1"');
      expect(input, name).toContain('inputMode="numeric"');
    }
  });

  it('[REQ-PAR17-002][P2] el formulario es noValidate: un valor de dos decimales (12.35) no activa el stepMismatch del navegador con el paso 0.1', () => {
    expect(form('weights')).toMatch(/<form[^>]*novalidate/i);
  });

  it('[REQ-PAR17-002][P3][P4] la precision de dominio no cambia: 12.35 sigue siendo valido; 12.355 se rechaza (dos decimales exactos)', () => {
    expect(hasAtMostTwoDecimals(12.35)).toBe(true);
    expect(hasAtMostTwoDecimals(12.355)).toBe(false);
    const valid = { recordedAt: '2026-11-04', weightKg: 12.35 };
    expect(validateRecordInput('weights', valid, '2020-05-01', '2026-11-05', 'CANINE')).toEqual(valid);
    expect(() => validateRecordInput('weights', { ...valid, weightKg: 12.355 }, '2020-05-01', '2026-11-05', 'CANINE')).toThrow(/weightKg/);
  });

  it('[REQ-PAR17-002] un valor guardado con dos decimales sigue visible tal cual en el marcado de edicion (no se redondea al paso)', () => {
    const markup = form('weights', { initial: { recordedAt: '2026-11-04', weightKg: '12.35', notes: '' }, mode: 'edit' });
    expect(weightInput(markup)).toContain('value="12.35"');
  });
});

describe('T2341 orden de Categorias: Sintoma primero y Otro ultimo (REQ-PAR17-005, C1-C4)', () => {
  const OPTIONS = spec('customParameters').fields.find((f) => f.name === 'category')!.options!;
  const EXPECTED_VALUES = ['SYMPTOM', 'DIET_CHANGE', 'ALLERGY', 'SURGERY', 'BEHAVIOR', 'OTHER'];
  const EXPECTED_LABELS = ['Síntoma', 'Cambio de dieta', 'Alergia', 'Cirugía', 'Comportamiento', 'Otro'];
  const optionsIn = (markup: string): string[] => {
    const select = /<select[^>]*name="category"[^>]*>([\s\S]*?)<\/select>/.exec(markup)?.[1] ?? '';
    return [...select.matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map((m) => m[1]!);
  };

  it('[REQ-PAR17-005][C1] la especificacion del modulo ofrece exactamente [Sintoma, Cambio de dieta, Alergia, Cirugia, Comportamiento, Otro] (orden relativo del medio sin cambio)', () => {
    expect(OPTIONS.map((o) => o.value)).toEqual(EXPECTED_VALUES);
    expect(OPTIONS.map((o) => o.label)).toEqual(EXPECTED_LABELS);
  });

  it('[REQ-PAR17-005][C1] el selector «Categoria» del formulario pinta las opciones en ese orden, en el alta tras el marcador deshabilitado «Elige una categoria» y en la edicion sin marcador', () => {
    expect(optionsIn(form('customParameters'))).toEqual(['Elige una categoría', ...EXPECTED_LABELS]);
    expect(optionsIn(form('customParameters', { mode: 'edit', initial: { recordedAt: '2026-11-04', category: 'ALLERGY', title: 'Polen', description: 'Estornudos' } }))).toEqual(EXPECTED_LABELS);
  });

  it('[REQ-PAR17-005][C2] el conjunto y los codigos del enum no cambian (solo se mueve Sintoma al inicio y Otro al final); los datos no se tocan', () => {
    expect([...OPTIONS.map((o) => o.value)].sort()).toEqual(['ALLERGY', 'BEHAVIOR', 'DIET_CHANGE', 'OTHER', 'SURGERY', 'SYMPTOM']);
  });

  it('[REQ-PAR17-005][C4] poner Sintoma primero NO lo preselecciona: el alta abre con categoria inicial vacia (marcador deshabilitado) y sin los campos de sintoma', () => {
    expect(initialRecordValues(spec('customParameters'))['category']).toBe('');
    const markup = form('customParameters');
    expect(markup).toMatch(/<option(?=[^>]*value="")(?=[^>]*disabled)[^>]*>Elige una categoría<\/option>/);
    expect(markup).not.toContain('name="symptomType"');
    expect(markup).not.toContain('name="severity"');
  });
});
