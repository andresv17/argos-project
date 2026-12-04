import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AccountPhoneSectionView } from '../../../src/presentation/web/components/AccountPhone.tsx';

/**
 * T2361 (Feature 017, Bloque F, GH #125; PRUEBAS ROJAS hasta T2362; `/keymaker`): `CountrySelect` como UNICO selector de indicativo (REQ-UXC17-002, H-17-F1), busqueda tolerante a tildes (S1), combobox
 * accesible (A1, REQ-UXC17-004) y adopcion en `AccountPhone` (F1). Criterios del acta `claude/sati-017-T2360-2026-12-01.md` §3. Sin DOM: render estatico, reductor puro e inspeccion de fuentes (estilo
 * `InviteeCombobox`). El comportamiento real (foco, teclado en navegador, axe, tamanos 320/1024/1280) es de T2365 (e2e).
 *
 * API que fija esta prueba para T2362 (nombres supuestos, sin implementacion previa):
 *  - `src/presentation/web/country-search.ts`: `fold(text)`, `searchCountries(query)` -> `{id,name,dial}[]` por relevancia, `visibleCountries(query)` -> lista plana en orden de pantalla (consulta vacia: 8 frecuentes
 *    CO MX US ES AR CL PE EC, luego el resto alfabetico `Intl.Collator('es')` sin repetir y `OTHER` al final), `countrySelectLabel(id)` -> «Nombre (+dial)».
 *  - `src/presentation/web/country-select-state.ts`: `initialCountrySelectState(selectedId)` -> `{open, query, activeIndex, selectedId}`; `countrySelectReducer(state, action)` con acciones `OPEN`, `CLOSE`,
 *    `TYPE{query}`, `PICK{id}`, `KEY{key}`; `countrySelectAnnouncement(state)`.
 *  - `src/presentation/web/components/CountrySelect.tsx`: `CountrySelectView({ id, label, state, onType, onKey, onPick, onToggle })` (SSR), ids `${id}-listbox` y `${id}-option-${i}` (i = indice en `visibleCountries`).
 *
 * @implements REQ-UXC17-002, REQ-UXC17-004, EDGE-017-007, SC-017-008, NFR-017-004
 */
interface Item { readonly id: string; readonly name: string; readonly dial: string | null }
interface State { readonly open: boolean; readonly query: string; readonly activeIndex: number; readonly selectedId: string }
type Action = { type: 'OPEN' } | { type: 'CLOSE' } | { type: 'TYPE'; query: string } | { type: 'PICK'; id: string } | { type: 'KEY'; key: string };
interface Search { fold(t: string): string; searchCountries(q: string): readonly Item[]; visibleCountries(q: string): readonly Item[]; countrySelectLabel(id: string): string }
interface StateMod { initialCountrySelectState(id: string, detected?: string | null): State; countrySelectReducer(s: State, a: Action): State; countrySelectAnnouncement(s: State): string }
interface ViewMod { CountrySelectView(p: Record<string, unknown>): JSX.Element }

const WEB = 'src/presentation/web';
const noop = (): void => undefined;
async function load<T>(file: string): Promise<T> {
  expect(existsSync(`${WEB}/${file}`), `${WEB}/${file} debe existir (T2362)`).toBe(true);
  return (await import(/* @vite-ignore */ `../../../${WEB}/${file}`)) as T;
}
const ids = (items: readonly Item[]): string[] => items.map((i) => i.id);

describe('T2361 (S1) busqueda tolerante a tildes (REQ-UXC17-004)', () => {
  it('[REQ-UXC17-004] [S1] fold quita tildes, dieresis y enie, pasa a minusculas y recorta', async () => {
    const { fold } = await load<Search>('country-search.ts');
    expect(fold('Perú')).toBe('peru');
    expect(fold('  Ñandú ')).toBe('nandu');
    expect(fold('PARAGUAY')).toBe('paraguay');
    expect(fold('Curaçao')).toBe('curacao');
  });

  it('[SC-017-008] [S1] «peru» y «Perú» -> Peru primero; «mexico», «espana»/«españa», por ISO («co», «us») y por indicativo («+57», «57», «0057», «+1»)', async () => {
    const { searchCountries } = await load<Search>('country-search.ts');
    expect(ids(searchCountries('peru'))[0]).toBe('PE');
    expect(ids(searchCountries('Perú'))[0]).toBe('PE');
    expect(ids(searchCountries('mexico'))[0]).toBe('MX');
    expect(ids(searchCountries('espana'))[0]).toBe('ES');
    expect(ids(searchCountries('España'))[0]).toBe('ES');
    expect(ids(searchCountries('co'))[0]).toBe('CO');
    expect(ids(searchCountries('us'))[0]).toBe('US');
    for (const q of ['+57', '57', '0057']) expect(ids(searchCountries(q))[0], q).toBe('CO');
    const plus1 = searchCountries('+1');
    expect(plus1.every((c) => c.dial === '1' || String(c.dial).startsWith('1'))).toBe(true);
    expect(ids(plus1)[0]).toBe('US');
    expect(ids(plus1)).toEqual(expect.arrayContaining(['CA', 'PR']));
  });

  it('[S1] sin coincidencias devuelve una lista vacia', async () => {
    const { searchCountries } = await load<Search>('country-search.ts');
    expect(searchCountries('zzzzqq')).toEqual([]);
  });

  it('[S1][020 T2796] consulta vacia: sin «frecuentes» ni «Otro país»; alfabetico sin repetir y, con pais detectado, ese pais primero', async () => {
    const { visibleCountries } = await load<Search>('country-search.ts');
    const all = visibleCountries('');
    const collator = new Intl.Collator('es');
    expect(all.map((c) => c.name)).toEqual([...all.map((c) => c.name)].sort((a, b) => collator.compare(a, b)));
    expect(ids(all)).not.toContain('OTHER');
    expect(all.every((c) => c.dial !== null)).toBe(true);
    expect(new Set(ids(all)).size, 'sin ids repetidos (lector de pantalla)').toBe(all.length);
    expect(all.length).toBeGreaterThanOrEqual(240);
    const withHint = (visibleCountries as unknown as (q: string, detected: string | null) => readonly Item[])('', 'MX');
    expect(ids(withHint)[0]).toBe('MX');
    expect(withHint.length).toBe(all.length);
    expect(ids(withHint).slice(1)).toEqual(ids(all).filter((id) => id !== 'MX'));
    expect(ids((visibleCountries as unknown as (q: string, detected: string | null) => readonly Item[])('', 'ZZ'))).toEqual(ids(all));
  });

  it('[S1] countrySelectLabel da «Nombre (+indicativo)»', async () => {
    const { countrySelectLabel } = await load<Search>('country-search.ts');
    expect(countrySelectLabel('CO')).toBe('Colombia (+57)');
    expect(countrySelectLabel('PR')).toMatch(/\(\+1\)$/);
  });
});

describe('T2361 (5) reductor del combobox: teclado y estado (A1, REQ-UXC17-004)', () => {
  const run = (mod: StateMod, actions: readonly Action[], from?: State): State => actions.reduce(mod.countrySelectReducer, from ?? mod.initialCountrySelectState('CO', 'CO'));

  it('[A1] estado inicial cerrado con el pais vigente; OPEN abre con la opcion vigente activa', async () => {
    const mod = await load<StateMod>('country-select-state.ts');
    expect(mod.initialCountrySelectState('CO')).toMatchObject({ open: false, query: '', selectedId: 'CO' });
    expect(run(mod, [{ type: 'OPEN' }])).toMatchObject({ open: true, activeIndex: 0, selectedId: 'CO' }); // CO detectado va primero (020, T2796)
  });

  it('[A1] flechas abren y mueven sin ciclar; Home/End saltan a los extremos; Enter elige la activa y cierra', async () => {
    const mod = await load<StateMod>('country-select-state.ts');
    const search = await load<Search>('country-search.ts');
    const last = search.visibleCountries('').length - 1;
    const second = search.visibleCountries('')[0]!.id; // con CO detectado primero, el siguiente es el primero alfabetico
    expect(run(mod, [{ type: 'KEY', key: 'ArrowDown' }]).open).toBe(true);
    const two = run(mod, [{ type: 'OPEN' }, { type: 'KEY', key: 'ArrowDown' }, { type: 'KEY', key: 'ArrowDown' }]);
    expect(two.activeIndex).toBe(2);
    expect(run(mod, [{ type: 'KEY', key: 'ArrowUp' }], two).activeIndex).toBe(1);
    expect(run(mod, [{ type: 'OPEN' }, { type: 'KEY', key: 'ArrowUp' }]).activeIndex, 'no cicla hacia arriba').toBe(0);
    const atEnd = run(mod, [{ type: 'OPEN' }, { type: 'KEY', key: 'End' }]);
    expect(atEnd.activeIndex).toBe(last);
    expect(run(mod, [{ type: 'KEY', key: 'ArrowDown' }], atEnd).activeIndex, 'no cicla hacia abajo').toBe(last);
    expect(run(mod, [{ type: 'KEY', key: 'Home' }], atEnd).activeIndex).toBe(0);
    const picked = run(mod, [{ type: 'OPEN' }, { type: 'KEY', key: 'ArrowDown' }, { type: 'KEY', key: 'Enter' }]);
    expect(picked).toMatchObject({ open: false, selectedId: second, query: '' });
  });

  it('[A1] escribir filtra, activa la primera coincidencia y Enter elige (pais con tilde por texto sin tilde)', async () => {
    const mod = await load<StateMod>('country-select-state.ts');
    const typed = run(mod, [{ type: 'TYPE', query: 'peru' }]);
    expect(typed).toMatchObject({ open: true, query: 'peru', activeIndex: 0 });
    expect(run(mod, [{ type: 'KEY', key: 'Enter' }], typed)).toMatchObject({ open: false, selectedId: 'PE', query: '' });
  });

  it('[A1] Escape cierra y conserva el pais vigente (un segundo Escape no cambia nada); Tab cierra SIN cambiar la seleccion; Enter sin lista abierta o sin coincidencias no elige', async () => {
    const mod = await load<StateMod>('country-select-state.ts');
    const moved = run(mod, [{ type: 'OPEN' }, { type: 'KEY', key: 'ArrowDown' }]);
    const esc = run(mod, [{ type: 'KEY', key: 'Escape' }], moved);
    expect(esc).toMatchObject({ open: false, selectedId: 'CO', query: '' });
    expect(run(mod, [{ type: 'KEY', key: 'Escape' }], esc)).toEqual(esc);
    expect(run(mod, [{ type: 'KEY', key: 'Tab' }], moved)).toMatchObject({ open: false, selectedId: 'CO', query: '' });
    expect(run(mod, [{ type: 'KEY', key: 'Enter' }]).selectedId).toBe('CO');
    expect(run(mod, [{ type: 'TYPE', query: 'zzzzqq' }, { type: 'KEY', key: 'Enter' }]).selectedId).toBe('CO');
  });

  it('[A1] PICK (clic o toque) elige el pais indicado y cierra', async () => {
    const mod = await load<StateMod>('country-select-state.ts');
    expect(run(mod, [{ type: 'OPEN' }, { type: 'PICK', id: 'DE' }])).toMatchObject({ open: false, selectedId: 'DE', query: '' });
  });

  it('[A1][4.1.3] anuncio: «{n} países disponibles» al abrir/filtrar y mensaje de ayuda sin resultados', async () => {
    const mod = await load<StateMod>('country-select-state.ts');
    const search = await load<Search>('country-search.ts');
    expect(mod.countrySelectAnnouncement(run(mod, [{ type: 'OPEN' }]))).toBe(`${search.visibleCountries('').length} países disponibles`);
    expect(mod.countrySelectAnnouncement(run(mod, [{ type: 'TYPE', query: 'zzzzqq' }]))).toBe('Sin coincidencias. Prueba con otro nombre o el código, por ejemplo 57.');
    expect(mod.countrySelectAnnouncement(run(mod, [{ type: 'TYPE', query: '+1' }]))).toBe(`${search.searchCountries('+1').length} países disponibles`);
  });
});

describe('T2361 (5) CountrySelectView: roles ARIA, nombre, estado y tamano tactil (A1, A2, REQ-UXC17-004)', () => {
  const ID = 'account-phone-country';
  async function view(actions: readonly Action[]): Promise<{ markup: string; count: number }> {
    const stateMod = await load<StateMod>('country-select-state.ts');
    const search = await load<Search>('country-search.ts');
    const { CountrySelectView } = await load<ViewMod>('components/CountrySelect.tsx');
    const state = actions.reduce(stateMod.countrySelectReducer, stateMod.initialCountrySelectState('CO', 'CO'));
    const markup = renderToStaticMarkup(h(CountrySelectView as never, { id: ID, label: 'País o región', state, onType: noop, onKey: () => false, onPick: noop, onToggle: noop } as never));
    return { markup, count: (search.visibleCountries as unknown as (q: string, d: string | null) => readonly Item[])(state.query, 'CO').length };
  }

  it('[A1] cerrado: etiqueta asociada, input role=combobox con aria-expanded=false, aria-controls, aria-autocomplete=list, valor «Colombia (+57)» y sin aria-activedescendant', async () => {
    const { markup } = await view([]);
    expect(markup).toMatch(new RegExp(`<label[^>]*for="${ID}"[^>]*>País o región</label>`));
    const input = markup.match(/<input\b[^>]*>/)?.[0] ?? '';
    expect(input).toContain(`id="${ID}"`);
    expect(input).toContain('role="combobox"');
    expect(input).toContain('aria-expanded="false"');
    expect(input).toContain('aria-autocomplete="list"');
    expect(input).toContain(`aria-controls="${ID}-listbox"`);
    expect(input).toContain('autoComplete="off"');
    expect(input).toMatch(/value="Colombia \(\+57\)"/);
    expect(input).not.toContain('aria-activedescendant');
    expect(input).toMatch(/min-h-12/);
    expect(markup).not.toContain('<select');
  });

  it('[A1] abierto: aria-expanded=true, listbox con una opcion por pais, aria-activedescendant a la activa, una sola aria-selected=true (la vigente) y cada opcion con min-h-12', async () => {
    const { markup, count } = await view([{ type: 'OPEN' }, { type: 'KEY', key: 'ArrowDown' }]);
    const input = markup.match(/<input\b[^>]*>/)?.[0] ?? '';
    expect(input).toContain('aria-expanded="true"');
    expect(input).toContain(`aria-activedescendant="${ID}-option-1"`);
    expect(markup).toMatch(new RegExp(`<ul[^>]*id="${ID}-listbox"[^>]*role="listbox"|<ul[^>]*role="listbox"[^>]*id="${ID}-listbox"`));
    const options = markup.match(/<li\b[^>]*role="option"[^>]*>/g) ?? [];
    expect(options.length).toBe(count);
    expect(options.filter((o) => o.includes('aria-selected="true"')).length).toBe(1);
    expect(options[0]).toContain(`id="${ID}-option-0"`);
    expect(options[0]).toContain('aria-selected="true"');
    expect(options.every((o) => /min-h-12/.test(o))).toBe(true);
    expect(markup).toContain('Tu país');
    expect(markup).not.toContain('Frecuentes');
    expect(markup).not.toContain('Otro país');
    expect(markup).toContain('Todos los países');
    expect(markup).toMatch(/role="group"/);
  });

  it('[A1] boton «Mostrar países» de 48 x 48 con aria-expanded, fuera del orden de tabulacion; region role=status aria-live=polite con el anuncio', async () => {
    const { markup, count } = await view([{ type: 'OPEN' }]);
    const button = markup.match(/<button\b[^>]*>/)?.[0] ?? '';
    expect(button).toContain('aria-label="Mostrar países"');
    expect(button).toContain('aria-expanded="true"');
    expect(button).toContain('tabindex="-1"');
    expect(button).toMatch(/min-h-12/);
    expect(button).toMatch(/min-w-12/);
    expect(markup).toMatch(/<[^>]*role="status"[^>]*aria-live="polite"[^>]*>[^<]*países disponibles|<[^>]*aria-live="polite"[^>]*role="status"[^>]*>[^<]*países disponibles/);
    expect(markup).toContain(`${count} países disponibles`);
  });

  it('[A1] con texto escrito la lista es plana (sin grupos) y sin coincidencias anuncia la ayuda', async () => {
    const typed = await view([{ type: 'TYPE', query: 'peru' }]);
    expect(typed.markup).not.toContain('role="group"');
    expect(typed.markup).toContain('Perú (+51)');
    const none = await view([{ type: 'TYPE', query: 'zzzzqq' }]);
    expect(none.markup).toContain('Sin coincidencias. Prueba con otro nombre o el código, por ejemplo 57.');
    expect(none.markup).not.toMatch(/<li\b[^>]*role="option"/);
  });
});

describe('T2361 (2) CountrySelect es el unico selector de indicativo de src/ (F1, REQ-UXC17-002, H-17-F1)', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (path.includes(`${join('src', 'generated')}`)) return [];
      return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
    });

  it('[REQ-UXC17-002] [F1] AccountPhone usa CountrySelect: importa el componente y el render trae un combobox y ningun <select>', () => {
    const source = readFileSync(`${WEB}/components/AccountPhone.tsx`, 'utf8');
    expect(source).toMatch(/import\s*\{[^}]*CountrySelect[^}]*\}\s*from\s*'\.\/CountrySelect\.tsx'/);
    expect(source).not.toContain('<select');
    const markup = renderToStaticMarkup(h(AccountPhoneSectionView, { value: '', country: 'CO', busy: false, error: null, saved: null, onValue: noop, onCountry: noop, onSave: noop }));
    expect(markup).toContain('role="combobox"');
    expect(markup).not.toContain('<select');
    expect(markup).toMatch(/value="Colombia \(\+57\)"/);
  });

  it('[F1][guarda verde] el campo del numero sigue igual (type=tel, name=phone, tel-national) y «Otro país» pide el numero completo con +', () => {
    const co = renderToStaticMarkup(h(AccountPhoneSectionView, { value: '300', country: 'CO', busy: false, error: null, saved: null, onValue: noop, onCountry: noop, onSave: noop }));
    expect(co).toMatch(/<input[^>]*name="phone"[^>]*type="tel"|<input[^>]*type="tel"[^>]*name="phone"/);
    expect(co).toContain('autoComplete="tel-national"');
    const other = renderToStaticMarkup(h(AccountPhoneSectionView, { value: '', country: 'OTHER', busy: false, error: null, saved: null, onValue: noop, onCountry: noop, onSave: noop }));
    expect(other).toContain('Número completo con +');
  });

  it('[F1] ningun otro archivo de src/ tiene type="tel" y ningun archivo tiene un <select> de paises (CountrySelect.tsx existe y es la unica pieza)', () => {
    expect(existsSync(`${WEB}/components/CountrySelect.tsx`), 'CountrySelect.tsx debe existir (T2362)').toBe(true);
    const all = files('src');
    const withTel = all.filter((f) => /type=["']tel["']/.test(readFileSync(f, 'utf8')));
    expect(withTel).toEqual([`${WEB}/components/AccountPhone.tsx`]);
    const countrySelects = all.filter((f) => /<select\b[^>]*(country|pais|tel-country-code|phoneCountry)/i.test(readFileSync(f, 'utf8')));
    expect(countrySelects).toEqual([]);
    const usingDataset = all.filter((f) => /PHONE_COUNTRIES\.map|PHONE_COUNTRY_DATASET\.map/.test(readFileSync(f, 'utf8')) && !f.endsWith('CountrySelect.tsx') && !f.endsWith('country-search.ts'));
    expect(usingDataset, 'ningun otro componente pinta su propia lista de paises').toEqual([]);
  });
});
