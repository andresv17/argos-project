/** 020 T2794 (REQ-LOC20-005, EDGE-020-004): selector IANA buscable, frecuentes primero, respaldo estático y marca de la zona por defecto. */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { TimeZoneSelect } from '../../../src/presentation/web/components/TimeZoneSelect.tsx';
import { FREQUENT_TIME_ZONES, zoneInputText, foldZone, orderedTimeZones, searchTimeZones, STATIC_TIME_ZONES, supportedTimeZones, timeZoneOptionText } from '../../../src/presentation/web/time-zone-search.ts';
import { isKnownTimeZone } from '../../../src/presentation/web/time-zone.ts';

describe('t2794 lista de zonas', () => {
  it('[REQ-LOC20-005] sin consulta: la zona del navegador, luego las frecuentes y después el resto alfabético, sin repetir', () => {
    const list = orderedTimeZones('Asia/Tokyo', ['Zulu/Test'.replace('Zulu/Test', 'Africa/Cairo'), 'Asia/Tokyo', 'America/Bogota', 'Europe/Paris', 'Africa/Abidjan']);
    const ids = list.map((i) => i.id);
    expect(ids.slice(0, 3)).toEqual(['Asia/Tokyo', 'America/Bogota', 'America/Mexico_City']);
    expect(ids.slice(ids.indexOf('Europe/Madrid') + 1).filter((z) => !FREQUENT_TIME_ZONES.includes(z))).toEqual(['Africa/Abidjan', 'Africa/Cairo', 'Europe/Paris']);
    expect(new Set(ids).size).toBe(ids.length);
    expect(list[0]).toMatchObject({ frequent: true, label: 'Asia/Tokyo (UTC+9)' });
  });
  it('con el navegador en el runtime real hay cientos de zonas válidas y siempre UTC', () => {
    const all = supportedTimeZones();
    expect(all.length).toBeGreaterThan(100);
    expect(all.every(isKnownTimeZone)).toBe(true);
    expect(all).toContain('UTC');
  });
  it('respaldo estático cuando Intl.supportedValuesOf no existe o falla', () => {
    for (const read of [() => undefined, () => [], () => { throw new Error('sin soporte'); }]) {
      const all = supportedTimeZones(read);
      expect(STATIC_TIME_ZONES.filter((z) => all.includes(z)).length).toBeGreaterThan(30);
      expect(all).toContain('America/Bogota');
    }
  });
  it('búsqueda tolerante a tildes, mayúsculas, guiones bajos y barras', () => {
    expect(foldZone('América/Mexico_City')).toBe('america mexico city');
    expect(searchTimeZones('mexico city', 'America/Bogota')[0]?.id).toBe('America/Mexico_City');
    expect(searchTimeZones('MÉXICO', 'America/Bogota').map((i) => i.id)).toContain('America/Mexico_City');
    expect(searchTimeZones('buenos', 'America/Bogota')[0]?.id).toBe('America/Argentina/Buenos_Aires');
    expect(searchTimeZones('zzzz-no-existe', 'America/Bogota')).toEqual([]);
    expect(searchTimeZones('', 'America/Bogota')).toEqual(orderedTimeZones('America/Bogota'));
  });
  it('la zona por defecto se marca solo cuando el navegador no informó una', () => {
    const item = { id: 'America/Bogota', label: 'America/Bogota (UTC−5)', frequent: true };
    expect(timeZoneOptionText(item, true)).toBe('America/Bogota (UTC−5) · zona por defecto');
    expect(timeZoneOptionText(item, false)).toBe('America/Bogota (UTC−5)');
    expect(timeZoneOptionText({ ...item, id: 'Asia/Tokyo' }, true)).toBe('America/Bogota (UTC−5)');
  });
});

describe('t2794 componente y cableado', () => {
  it('combobox accesible con etiqueta, aria-expanded=false y sin lista cerrada', () => {
    const html = renderToStaticMarkup(h(TimeZoneSelect, { id: 'tz', label: 'Zona horaria', value: 'Asia/Tokyo', onChange: () => undefined }));
    expect(html).toContain('<label for="tz"');
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('value="Asia/Tokyo (UTC+9)"');
    expect(html).not.toContain('role="listbox"');
    expect(html).toContain('min-h-12');
  });
  it('el formulario de síntomas lo usa; ningún otro campo de zona es de texto libre', () => {
    const form = readFileSync('src/presentation/web/components/RecordForm.tsx', 'utf8');
    expect(form).toContain('<TimeZoneSelect');
    expect(form).toMatch(/isSymptom \? \(/);
  });
});

describe('F2/F3 (Neo): selector desplegable con chevron', () => {
  it('el texto del campo es el escrito aunque quede vacío; solo sin edición muestra la zona elegida', () => {
    expect(zoneInputText(null, 'Asia/Tokyo (UTC+9)')).toBe('Asia/Tokyo (UTC+9)');
    expect(zoneInputText('lon', 'Asia/Tokyo (UTC+9)')).toBe('lon');
    expect(zoneInputText('', 'Asia/Tokyo (UTC+9)')).toBe('');
  });
  it('trae un chevron al final (botón fuera del orden de tabulación) y abre al pulsar o enfocar el campo', () => {
    const html = renderToStaticMarkup(h(TimeZoneSelect, { id: 'tz', label: 'Zona horaria', value: 'Asia/Tokyo', onChange: () => undefined }));
    expect(html).toContain('data-tz-chevron');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('pr-12');
    const src = readFileSync('src/presentation/web/components/TimeZoneSelect.tsx', 'utf8');
    expect(src).toMatch(/onClick=\{\(\) => setOpen\(true\)\}/);
    expect(src).toMatch(/onFocus=\{\(e\) => \{\s*e\.target\.select\(\);\s*setOpen\(true\);/);
    expect(src).toContain('zoneInputText(query');
  });
  it('Mi cuenta: la tarjeta de perfil crea su propio contexto de apilamiento por encima de la siguiente (lista no queda oculta)', () => {
    const acc = readFileSync('src/presentation/web/pages/AccountPage.tsx', 'utf8');
    expect(acc).toMatch(/aria-labelledby="profile-title" className=\{`\$\{CARD\} relative z-20`\}/);
  });
});

describe('t2794 flecha: abre al primer clic', () => {
  it('la flecha calcula el estado ANTES de enfocar el campo (onFocus ya abre) y no alterna con el estado previo', () => {
    const src = readFileSync('src/presentation/web/components/TimeZoneSelect.tsx', 'utf8');
    const click = src.slice(src.indexOf('data-tz-chevron'), src.indexOf('</button>'));
    expect(click).toMatch(/const next = !open;\s*input\.current\?\.focus\(\);\s*setOpen\(next\);/);
    expect(click).not.toContain('setOpen((v) => !v)');
  });
});
