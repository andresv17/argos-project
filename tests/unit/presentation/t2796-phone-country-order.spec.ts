/** 020 T2796 (REQ-LOC20-003, EDGE-020-005): selector de indicativo con el catálogo ISO/E.164 completo, país detectado primero, sin «frecuentes» ni «Otro país». */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CountrySelectView } from '../../../src/presentation/web/components/CountrySelect.tsx';
import * as search from '../../../src/presentation/web/country-search.ts';
import { countrySelectReducer, initialCountrySelectState } from '../../../src/presentation/web/country-select-state.ts';
import { PHONE_COUNTRY_DATASET } from '../../../src/presentation/web/phone-countries.ts';

const noop = (): void => undefined;
const open = (detected: string | null) => countrySelectReducer(initialCountrySelectState('CO', detected), { type: 'OPEN' });
const render = (detected: string | null): string => renderToStaticMarkup(h(CountrySelectView, { id: 'sel', label: 'País o región', state: open(detected), onType: noop, onKey: () => false, onPick: noop, onToggle: noop }));

describe('t2796 orden del selector de indicativo', () => {
  it('se retiraron FREQUENT_COUNTRY_IDS y OTHER_COUNTRY_ITEM del módulo y de las pantallas', () => {
    expect('FREQUENT_COUNTRY_IDS' in search).toBe(false);
    expect('OTHER_COUNTRY_ITEM' in search).toBe(false);
    for (const file of ['country-search.ts', 'components/CountrySelect.tsx', 'components/AccountPhone.tsx', 'components/EmergencyCard.tsx']) {
      const source = readFileSync(`src/presentation/web/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      expect(source, file).not.toMatch(/FREQUENT_COUNTRY_IDS|OTHER_COUNTRY_ITEM/);
    }
  });
  it('[REQ-LOC20-003] catálogo completo: cada país del dataset aparece una sola vez y en orden alfabético', () => {
    const all = search.visibleCountries('');
    expect(all.length).toBe(PHONE_COUNTRY_DATASET.length);
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
    const collator = new Intl.Collator('es');
    expect(all.map((c) => c.name)).toEqual([...all.map((c) => c.name)].sort((a, b) => collator.compare(a, b)));
  });
  it('país detectado primero y sin repetirse; uno ausente del catálogo no altera el orden (EDGE-020-005)', () => {
    const base = search.visibleCountries('').map((c) => c.id);
    for (const detected of ['MX', 'ES', 'CO', 'JP']) {
      const ids = search.visibleCountries('', detected).map((c) => c.id);
      expect(ids[0]).toBe(detected);
      expect(ids.filter((id) => id === detected).length).toBe(1);
      expect(ids.length).toBe(base.length);
    }
    expect(search.visibleCountries('', null).map((c) => c.id)).toEqual(base);
    expect(search.visibleCountries('', 'ZZ').map((c) => c.id)).toEqual(base);
  });
  it('en una búsqueda el detectado gana los empates (+1 con detectado CA pone a CA antes que a PR)', () => {
    const ids = search.searchCountries('+1', 'CA').map((c) => c.id);
    expect(ids.indexOf('CA')).toBeLessThan(ids.indexOf('PR'));
  });
  it('la lista abierta muestra «Tu país» solo con país detectado, y nunca «Frecuentes» ni «Otro país»', () => {
    const withHint = render('MX');
    expect(withHint).toContain('Tu país');
    expect(withHint).toContain('Todos los países');
    expect(withHint.indexOf('México (+52)')).toBeLessThan(withHint.indexOf('Afganistán (+93)'));
    const without = render(null);
    expect(without).not.toContain('Tu país');
    expect(without).toContain('Todos los países');
    for (const html of [withHint, without]) {
      expect(html).not.toContain('Frecuentes');
      expect(html).not.toContain('Otro país');
    }
  });
  it('los dos usos del selector (Mi cuenta y la ficha QR) pasan por el mismo CountrySelect con detección', () => {
    expect(readFileSync('src/presentation/web/components/AccountPhone.tsx', 'utf8')).toContain('<CountrySelect');
    expect(readFileSync('src/presentation/web/components/CountrySelect.tsx', 'utf8')).toContain('useDetectedCountry()');
  });
});
