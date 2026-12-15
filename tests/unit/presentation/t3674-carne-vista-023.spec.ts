/**
 * T3674 (Feature 023, Bloque H, [GH:#103]): funcion pura `pet-card-view` del carne digital (REQ-CAR23-001..004, EDGE-023-010; SC-023-008).
 * Sin DOM ni canvas: datos de entrada -> modelo de vista.
 *
 * @implements REQ-CAR23-002, REQ-CAR23-003, REQ-CAR23-004, EDGE-023-010, REQ-CAR24-003, REQ-CAR24-004, REQ-CAR24-005, INV-024-010
 */
import { describe, expect, it } from 'vitest';
import { encodeQr, qrToSvg } from '../../../src/domain/emergency/qr-encoder.ts';
import { parseQrModules } from '../../../src/presentation/web/emergency-view.ts';
import { buildPetCardModel, medicalAlertsFromRecords, PET_CARD_TEXTS, petCardInputFromProfile, type PetCardInput } from '../../../src/presentation/web/pet-card-view.ts';

const SVG = qrToSvg(encodeQr('https://argos.example/e/token-de-prueba'));
const base: PetCardInput = {
  name: 'Luna', speciesLabel: 'Perro', breed: 'Criollo', sexLabel: 'Hembra', birthDate: '2023-08-12', age: { years: 3, months: 4 },
  microchipId: '985112004558213', includeMicrochip: false, includeBirthDate: true,
};

describe('T3674 pet-card-view: filas e interruptores (REQ-CAR23-002)', () => {
  it('REQ-CAR23-002, REQ-CAR23-004: por defecto: fecha de nacimiento si, microchip no [REQ-CAR24-002]', () => {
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
  it('con SVG valido trae los modulos reales (QR y escaner no cambian) y el reverso no lleva datos sin interruptor', () => {
    const m = buildPetCardModel({ ...base, qrSvg: SVG });
    expect(m.qr?.modules.length).toBe(parseQrModules(SVG)?.modules.length);
    expect(m.qr?.modules.length).toBeGreaterThan(100);
    expect(m.backTitle).toBe('Información de contacto & salud');
    expect(m.back.ownerRows.every((r) => r.value === '') && m.back.alertRows.every((r) => r.value === '')).toBe(true);
    expect(m.altText).not.toContain('QR');
    expect(JSON.stringify(m.qr)).not.toMatch(/phone|dueñ|owner/i); // INV-024-010: ningun dato del responsable entra en el QR
  });
  it('sin SVG, con SVG inseguro o sin modulos: sin QR', () => {
    expect(buildPetCardModel(base).qr).toBeNull();
    expect(buildPetCardModel({ ...base, qrSvg: null }).qr).toBeNull();
    expect(buildPetCardModel({ ...base, qrSvg: '<svg><script>alert(1)</script></svg>' }).qr).toBeNull();
    expect(buildPetCardModel({ ...base, qrSvg: '<svg viewBox="0 0 5 5"></svg>' }).qr).toBeNull();
    expect(buildPetCardModel(base).altText).not.toContain('QR');
  });
  it('[decision Neo] mascota fallecida: marca «En memoria», «Vivio» y SIN QR aunque llegue el SVG', () => {
    const m = buildPetCardModel({ ...base, deceased: true, qrSvg: SVG });
    expect(m.memorial).toBe(true);
    expect(m.kindLabel).toBe(PET_CARD_TEXTS.memorial);
    expect(m.qr).toBeNull();
    expect(m.rows[0]).toEqual({ label: 'Vivió', value: '3 años y 4 meses' });
    expect(m.altText).toContain('En memoria');
    expect(buildPetCardModel(base).kindLabel).toBe('Carné de mascota');
  });
});

describe('T4122 pet-card-view: reverso como la referencia (REQ-CAR24-003..005, INV-024-010, orden de Neo 2026-12-14)', () => {
  const owner = { name: 'Clara Méndez Torres', phone: '+34 612 849 301', email: 'clara@petcare.es' };
  const alerts = { allergies: ['Alergia a picaduras de pulga'], diet: 'Pienso hipoalergénico' };
  const full = { ...base, owner, medicalAlerts: alerts, includeOwner: true, includeMedicalAlerts: true };
  const labels = (rows: ReadonlyArray<{ readonly label: string }>): string[] => rows.map((r) => r.label);
  it('secciones y filas SIEMPRE presentes, con valor vacio cuando no hay dato o el interruptor esta apagado', () => {
    for (const m of [buildPetCardModel(base), buildPetCardModel({ ...base, owner, medicalAlerts: alerts })]) {
      expect(labels(m.back.ownerRows)).toEqual(['Propietaria', 'Teléfono', 'Email', 'Dirección']);
      expect(labels(m.back.alertRows)).toEqual(['Alergias', 'Dieta', 'Condición']);
      expect(m.back.ownerRows.concat(m.back.alertRows as never).every((r) => r.value === '')).toBe(true);
      expect(JSON.stringify(m)).not.toContain('Clara');
    }
  });
  it('encendidos: valores reales; direccion y condicion siguen vacias (no existen en el modelo); sin insignias ni texto neutro', () => {
    const m = buildPetCardModel(full);
    expect(m.back.ownerRows).toEqual([
      { icon: 'user', label: 'Propietaria', value: 'Clara Méndez Torres' },
      { icon: 'phone', label: 'Teléfono', value: '+34 612 849 301' },
      { icon: 'mail', label: 'Email', value: 'clara@petcare.es' },
      { icon: 'pin', label: 'Dirección', value: '' },
    ]);
    expect(m.back.alertRows).toEqual([
      { label: 'Alergias', value: 'Alergia a picaduras de pulga' },
      { label: 'Dieta', value: 'Pienso hipoalergénico' },
      { label: 'Condición', value: '' },
    ]);
    expect(JSON.stringify(m.back)).not.toMatch(/vacuna|microchip registrado|insignia|Sin datos/i);
    expect(m.altText).toContain('Reverso');
  });
  it('datos parciales: fila presente con valor vacio; maximo 3 alergias', () => {
    const m = buildPetCardModel({ ...full, owner: { name: 'Clara', phone: '  ', email: null }, medicalAlerts: { allergies: ['a', 'b', 'c', 'd'], diet: ' ' } });
    expect(m.back.ownerRows.map((r) => r.value)).toEqual(['Clara', '', '', '']);
    expect(m.back.alertRows.map((r) => r.value)).toEqual(['a, b, c', '', '']);
    expect(buildPetCardModel({ ...full, owner: null, medicalAlerts: null }).back.ownerRows.every((r) => r.value === '')).toBe(true);
    expect(buildPetCardModel({ ...full, medicalAlerts: { allergies: [], diet: 'Sin pollo' } }).back.alertRows.map((r) => r.value)).toEqual(['', 'Sin pollo', '']);
  });
  it('interruptor apagado de un bloque: sus valores quedan vacios, la seccion sigue', () => {
    expect(buildPetCardModel({ ...full, includeMedicalAlerts: false }).back.alertRows.every((r) => r.value === '')).toBe(true);
    expect(buildPetCardModel({ ...full, includeOwner: false }).back.ownerRows.every((r) => r.value === '')).toBe(true);
  });
  it('medicalAlertsFromRecords: criticas primero; sin ellas, el ultimo ALLERGY; dieta = ultimo DIET_CHANGE; sin datos null', () => {
    const recs = [
      { category: 'ALLERGY', title: 'Polen', recordedAt: '2026-01-01' },
      { category: 'ALLERGY', title: 'Pulgas', recordedAt: '2026-06-01' },
      { category: 'DIET_CHANGE', title: 'Pienso A', recordedAt: '2026-02-01' },
      { category: 'DIET_CHANGE', title: 'Pienso B', recordedAt: '2026-05-01' },
      { category: 'SYMPTOM', title: 'Tos', recordedAt: '2026-07-01' },
    ];
    expect(medicalAlertsFromRecords(['Penicilina'], recs)).toEqual({ allergies: ['Penicilina'], diet: 'Pienso B' });
    expect(medicalAlertsFromRecords([], recs)).toEqual({ allergies: ['Pulgas'], diet: 'Pienso B' });
    expect(medicalAlertsFromRecords([], [])).toBeNull();
    expect(medicalAlertsFromRecords(undefined, null)).toBeNull();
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
