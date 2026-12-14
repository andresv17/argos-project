/**
 * T3674 (Feature 023, Bloque H, [GH:#103]): funcion pura `pet-card-view` del carne digital (REQ-CAR23-001..004, EDGE-023-010; SC-023-008).
 * Sin DOM ni canvas: datos de entrada -> modelo de vista.
 *
 * @implements REQ-CAR23-002, REQ-CAR23-003, REQ-CAR23-004, EDGE-023-010
 */
import { describe, expect, it } from 'vitest';
import { encodeQr, qrToSvg } from '../../../src/domain/emergency/qr-encoder.ts';
import { parseQrModules } from '../../../src/presentation/web/emergency-view.ts';
import { buildPetCardModel, PET_CARD_TEXTS, petCardInputFromProfile, type PetCardInput } from '../../../src/presentation/web/pet-card-view.ts';

const SVG = qrToSvg(encodeQr('https://argos.example/e/token-de-prueba'));
const base: PetCardInput = {
  name: 'Luna', speciesLabel: 'Perro', breed: 'Criollo', sexLabel: 'Hembra', birthDate: '2023-08-12', age: { years: 3, months: 4 },
  microchipId: '985112004558213', includeMicrochip: false, includeBirthDate: true,
};

describe('T3674 pet-card-view: filas e interruptores (REQ-CAR23-002)', () => {
  it('REQ-CAR23-002, REQ-CAR23-004: por defecto: fecha de nacimiento si, microchip no', () => {
    const m = buildPetCardModel(base);
    expect(m.rows.map((r) => r.label)).toEqual(['Edad', 'Nació', 'Sexo']);
    expect(m.rows.find((r) => r.label === 'Nació')?.value).toBe('12 ago 2023');
    expect(m.rows.find((r) => r.label === 'Edad')?.value).toBe('3 años y 4 meses');
    expect(m.subtitle).toBe('Perro · Criollo');
  });
  it('microchip encendido: 15 digitos agrupados de a 3; apagado o vacio: no hay fila', () => {
    expect(buildPetCardModel({ ...base, includeMicrochip: true }).rows.find((r) => r.label === 'Microchip')?.value).toBe('985 112 004 558 213');
    expect(buildPetCardModel({ ...base, includeMicrochip: true, microchipId: '  ' }).rows.some((r) => r.label === 'Microchip')).toBe(false);
    expect(buildPetCardModel({ ...base, includeMicrochip: true, microchipId: null }).rows.some((r) => r.label === 'Microchip')).toBe(false);
    expect(buildPetCardModel({ ...base, includeMicrochip: true, microchipId: 'ABC123' }).rows.find((r) => r.label === 'Microchip')?.value).toBe('ABC123');
  });
  it('fecha apagada: no hay fila «Nació»; fecha estimada se marca «aprox.»', () => {
    expect(buildPetCardModel({ ...base, includeBirthDate: false }).rows.some((r) => r.label === 'Nació')).toBe(false);
    const est = buildPetCardModel({ ...base, birthDateIsEstimate: true });
    expect(est.rows.find((r) => r.label === 'Edad')?.value).toBe('aprox. 3 años y 4 meses');
    expect(est.rows.find((r) => r.label === 'Nació')?.value).toBe('aprox. 12 ago 2023');
  });
  it('[EDGE-023-010] dato ausente no se dibuja: solo lo minimo, sin «—» ni huecos', () => {
    const m = buildPetCardModel({ name: 'Pepa', speciesLabel: 'Ave', includeMicrochip: true, includeBirthDate: true });
    expect(m.rows).toEqual([]);
    expect(m.subtitle).toBe('Ave');
    expect(m.qr).toBeNull();
    expect(JSON.stringify(m)).not.toContain('—');
    expect(buildPetCardModel({ name: 'Pepa', speciesLabel: '', includeMicrochip: false, includeBirthDate: true }).subtitle).toBe('');
  });
  it('formatos de edad y fecha (por la API publica del modelo)', () => {
    const value = (label: string, input: Partial<PetCardInput>): string | undefined => buildPetCardModel({ ...base, ...input }).rows.find((r) => r.label === label)?.value;
    expect(value('Edad', { age: { years: 0, months: 8 } })).toBe('8 meses');
    expect(value('Edad', { age: { years: 7, months: 0 } })).toBe('7 años');
    expect(value('Edad', { age: { years: 1, months: 1 } })).toBe('1 año y 1 mes');
    expect(value('Edad', { age: { years: 0, months: 0 } })).toBe('menos de un mes');
    expect(value('Nació', { birthDate: '2025-10-03' })).toBe('3 oct 2025');
    expect(value('Nació', { birthDate: '2025-13-03' })).toBeUndefined();
    expect(value('Nació', { birthDate: 'no-es-fecha' })).toBeUndefined();
  });
  it('[B-04] fechas de calendario imposibles se rechazan; el 29 de febrero solo en bisiesto', () => {
    const born = (birthDate: string): string | undefined => buildPetCardModel({ ...base, birthDate }).rows.find((r) => r.label === 'Nació')?.value;
    expect(born('2023-02-31')).toBeUndefined();
    expect(born('2023-02-29')).toBeUndefined();
    expect(born('2023-04-31')).toBeUndefined();
    expect(born('2024-02-29')).toBe('29 feb 2024');
    expect(born('1900-02-29')).toBeUndefined();
    expect(born('2000-02-29')).toBe('29 feb 2000');
    expect(born('2023-12-31')).toBe('31 dic 2023');
  });
});

describe('T3674 pet-card-view: nombre largo y sin foto (EDGE-023-010)', () => {
  it('el nombre baja de tamano por tramos (14 y 28) y nunca se trunca', () => {
    const px = (name: string): number => buildPetCardModel({ ...base, name }).nameFontPx;
    expect(px('Luna')).toBeGreaterThan(px('Sir Bartholomew'));
    expect(px('Sir Bartholomew')).toBeGreaterThan(px('Sir Bartholomew Fernández de la Vega'));
    const long = 'Sir Bartholomew Fernández de la Vega';
    expect(buildPetCardModel({ ...base, name: long }).name).toBe(long);
  });
  it('sin foto el modelo trae la inicial en mayuscula (incluida la acentuada)', () => {
    expect(buildPetCardModel({ ...base, name: 'milo' }).initial).toBe('M');
    expect(buildPetCardModel({ ...base, name: 'émile' }).initial).toBe('É');
  });
  it('nombre de archivo saneado: sin tildes ni simbolos, maximo 40, y de reserva', () => {
    const file = (name: string): string => buildPetCardModel({ ...base, name }).fileName;
    expect(file('Ñoño & Cía.')).toBe('carne-nono-cia.png');
    expect(file('!!!')).toBe('carne-mascota.png');
    expect(file('a'.repeat(80))).toBe(`carne-${'a'.repeat(40)}.png`);
  });
});

describe('T3674 pet-card-view: QR de emergencia (REQ-CAR23-003, QR-1)', () => {
  it('con SVG valido trae los modulos reales y el texto aprobado, sin telefono ni dueno', () => {
    const m = buildPetCardModel({ ...base, qrSvg: SVG });
    expect(m.qr?.modules.length).toBe(parseQrModules(SVG)?.modules.length);
    expect(m.qr?.modules.length).toBeGreaterThan(100);
    expect(m.backTitle).toBe('Ficha de emergencia');
    expect(m.back).toEqual({ kind: 'qr', boxText: null, heading: 'Si encuentras a Luna', text: 'Escanea el código con la cámara de tu teléfono para ver cómo ayudarle.', alert: null });
    expect(m.altText).toContain('Incluye QR de la ficha de emergencia');
    expect(JSON.stringify(m)).not.toMatch(/phone|dueñ|owner|tel[eé]fono (del|de contacto)/i);
  });
  it('nombre largo en el QR usa «esta mascota» (prototipo)', () => {
    expect(buildPetCardModel({ ...base, name: 'Sir Bartholomew Fernández de la Vega', qrSvg: SVG }).back.heading).toBe('Si encuentras a esta mascota');
  });
  it('sin SVG, con SVG inseguro o sin modulos: sin QR', () => {
    expect(buildPetCardModel(base).qr).toBeNull();
    expect(buildPetCardModel({ ...base, qrSvg: null }).qr).toBeNull();
    expect(buildPetCardModel({ ...base, qrSvg: '<svg><script>alert(1)</script></svg>' }).qr).toBeNull();
    expect(buildPetCardModel({ ...base, qrSvg: '<svg viewBox="0 0 5 5"></svg>' }).qr).toBeNull();
    expect(buildPetCardModel(base).altText).not.toContain('QR');
    // 024 (T4123): sin QR el reverso lleva el aviso literal M-02 de 023, sin QR dibujado.
    expect(buildPetCardModel(base).back).toMatchObject({ kind: 'noQr', alert: 'El código QR se incluye al activar o regenerar la tarjeta de emergencia.', boxText: 'Sin código QR en este carné.' });
  });
  it('[decision Neo] mascota fallecida: marca «En memoria», «Vivio» y SIN QR aunque llegue el SVG', () => {
    const m = buildPetCardModel({ ...base, deceased: true, qrSvg: SVG });
    expect(m.memorial).toBe(true);
    expect(m.kindLabel).toBe(PET_CARD_TEXTS.memorial);
    expect(m.qr).toBeNull();
    expect(m.rows[0]).toEqual({ label: 'Vivió', value: '3 años y 4 meses' });
    expect(m.altText).toContain('En memoria');
    expect(m.back).toMatchObject({ kind: 'memorial', heading: 'Siempre en nuestro recuerdo', text: 'Luna vivió 3 años y 4 meses.', alert: null });
    expect(buildPetCardModel(base).kindLabel).toBe('Carné de mascota');
  });
});

describe('T3674 pet-card-view: puente desde la ficha', () => {
  const profile = { name: 'Nube', species: 'RABBIT', breed: 'Cabeza de león', sex: 'FEMALE', birthDate: '2026-04-20', birthDateIsEstimate: false, microchipId: null, lifeStatus: 'ALIVE' } as const;
  it('usa las etiquetas existentes y la especie «Otro» con su texto', () => {
    const input = petCardInputFromProfile(profile, { years: 0, months: 8, totalDays: 240 }, { includeMicrochip: false, includeBirthDate: true });
    expect([input.speciesLabel, input.sexLabel, input.deceased]).toEqual(['Conejo', 'Hembra', false]);
    expect(petCardInputFromProfile({ ...profile, species: 'OTHER', speciesOther: 'Erizo' }, null, { includeMicrochip: false, includeBirthDate: true }).speciesLabel).toBe('Erizo');
    expect(petCardInputFromProfile({ ...profile, lifeStatus: 'DECEASED' }, null, { includeMicrochip: false, includeBirthDate: true }).deceased).toBe(true);
  });
});
