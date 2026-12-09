/**
 * T2331 (Feature 017, Bloque C, GH #120; PRUEBAS ROJAS hasta T2333/T2334; `/keymaker`): (3) cliente de `petIds`, (4) copy del aviso de consulta (acta `/sati` T2330 §2), (5) estado vacio del selector
 * (`EDGE-017-002`, §3.4) y (6) estructura de «Miembros de la Manada» con el ORDEN LITERAL de `REQ-MPT17-005` (Miembros actuales, Invitaciones enviadas, Invitar a una persona; NO el propuesto por sati §4.1).
 * `REQ-MPT17-003`, `REQ-MPT17-004`, `REQ-MPT17-005`, `INV-MPT17-001`, `EDGE-017-002`, `AD-17-04`. Decisiones de Neo no reabiertas: D-3 = sin `ctx` en la URL; H-17-C3 = una sola mascota es una casilla funcional.
 *
 * Contrato que fijan estas pruebas para T2333/T2334 (nombres a respetar o a renegociar con /architect):
 *  - `src/presentation/web/tipi-pets.ts` (puro): `PETS_REQUEST_CAP = 20`; `selectedCountText(n)`; `toggleSelected(selected, petId, cap)`; `createHouseholdBody(name, selected)` (sin la clave `petIds` si no hay marcadas;
 *    con marcadas, `petIds` sin duplicados, en el orden recibido); `PETS_NOT_CREATED_NOTE`.
 *  - `components/TipiPetsSelector.tsx` exporta `TipiPetsSelector({ pets, failed, selected, onToggle, disabled?, legend? })`: `pets` = tarjetas de «Mis mascotas» ya filtradas o `null` mientras cargan.
 *  - `components/ConsultBanner.tsx` (props sin cambio) con el copy A/B del acta.
 *  - `HouseholdCard` recibe `sentInvitations?: JSX.Element | null` ademas de `inviteForm`; dibuja tres secciones con `h4` en el orden literal; el `h4` «Invitaciones enviadas» lo pone la ranura (`SentInvitations`).
 * Sin jsdom: `renderToStaticMarkup` e inspeccion de fuentes. Los modulos nuevos se cargan con `import()` dentro de cada prueba (rojo por caso).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HouseholdCard } from '../../../src/presentation/web/pages/HouseholdsPage.tsx';
import type { PetCardView } from '../../../src/presentation/web/view-model.ts';
import { ME, OTHER, card, household, member } from './presentation-fixtures.ts';

const noop = (): void => undefined;
const HOUSEHOLDS_PAGE = readFileSync('src/presentation/web/pages/HouseholdsPage.tsx', 'utf8');

// Rutas en variable: los modulos aun no existen (rojo por caso) y tsc debe pasar; T2333 los crea.
const PURE_PATH: string = resolve(process.cwd(), 'src/presentation/web/tipi-pets.ts');
const SELECTOR_PATH: string = resolve(process.cwd(), 'src/presentation/web/components/TipiPetsSelector.tsx');
type Pure = {
  PETS_REQUEST_CAP: number;
  PETS_NOT_CREATED_NOTE: string;
  selectedCountText: (n: number) => string;
  toggleSelected: (selected: readonly string[], petId: string, cap: number) => string[];
  createHouseholdBody: (name: string, selected: readonly string[]) => Record<string, unknown>;
};
const pure = async (): Promise<Pure> => (await import(/* @vite-ignore */ PURE_PATH as string)) as unknown as Pure;
type SelectorProps = { pets: readonly PetCardView[] | null; failed: boolean; selected: readonly string[]; onToggle: (id: string) => void; disabled?: boolean };
const selector = async (props: Partial<SelectorProps> & Pick<SelectorProps, 'pets'>): Promise<string> => {
  const mod = (await import(/* @vite-ignore */ SELECTOR_PATH as string)) as unknown as { TipiPetsSelector: (p: SelectorProps) => JSX.Element };
  return renderToStaticMarkup(h(mod.TipiPetsSelector as never, { failed: false, selected: [], onToggle: noop, ...props } as never));
};
const manyPets = (n: number): PetCardView[] => Array.from({ length: n }, (_, i) => card(`pet-${String(i + 1).padStart(2, '0')}`, `Mascota ${i + 1}`));
const checkboxes = (markup: string): string[] => markup.match(/<input[^>]*type="checkbox"[^>]*>/g) ?? [];

describe('T2331 (3) cuerpo de la peticion `petIds` (REQ-MPT17-003, INV-MPT17-001, AD-17-04)', () => {
  it('sin casillas marcadas el cuerpo es {name} y NO lleva la clave petIds (comportamiento 004)', async () => {
    const body = (await pure()).createHouseholdBody('Casa Norte', []);
    expect(body).toEqual({ name: 'Casa Norte' });
    expect('petIds' in body).toBe(false);
  });

  it('con marcadas, petIds sin duplicados y en el orden recibido; el nombre no se altera', async () => {
    const body = (await pure()).createHouseholdBody('Casa Norte', ['b', 'a', 'b', 'c']);
    expect(body).toEqual({ name: 'Casa Norte', petIds: ['b', 'a', 'c'] });
  });

  it('el tope de peticion es 20 (maxItems del contrato, no limite de producto) y toggleSelected nunca lo supera ni duplica', async () => {
    const { PETS_REQUEST_CAP, toggleSelected } = await pure();
    expect(PETS_REQUEST_CAP).toBe(20);
    const full = Array.from({ length: 20 }, (_, i) => `p${i}`);
    expect(toggleSelected(full, 'extra', PETS_REQUEST_CAP)).toEqual(full);
    expect(toggleSelected(full, 'p3', PETS_REQUEST_CAP)).toEqual(full.filter((x) => x !== 'p3'));
    expect(toggleSelected(['a'], 'b', PETS_REQUEST_CAP)).toEqual(['a', 'b']);
    expect(toggleSelected(['a', 'b'], 'a', PETS_REQUEST_CAP)).toEqual(['b']);
  });

  it('contador y nota de fallo con el copy del acta (§3.2, §3.3)', async () => {
    const { selectedCountText, PETS_NOT_CREATED_NOTE } = await pure();
    expect([selectedCountText(0), selectedCountText(1), selectedCountText(2), selectedCountText(20)]).toEqual([
      'Ninguna mascota seleccionada.',
      '1 mascota seleccionada.',
      '2 mascotas seleccionadas.',
      '20 mascotas seleccionadas (máximo por vez). Podrás asignar las demás después.',
    ]);
    expect(PETS_NOT_CREATED_NOTE).toBe('No se creó la Manada ni se asignó ninguna mascota.');
  });

  it('la pagina envia petIds por createHouseholdBody (no arma el cuerpo a mano) y usa PUT pet-assignments para editar', () => {
    expect(HOUSEHOLDS_PAGE).toMatch(/createHouseholdBody\(/);
    expect(HOUSEHOLDS_PAGE).toContain('pet-assignments');
    expect(HOUSEHOLDS_PAGE).toContain('PETS_NOT_CREATED_NOTE');
  });

  it('el selector vive DENTRO del formulario «Crear Manada» y toma las mascotas de «Mis mascotas» filtradas (ownedPetCards); el panel de edicion se llama «Asignar mis mascotas»', () => {
    const form = /aria-label=\{`Crear \$\{HP\.s\}`\}[\s\S]*?<\/form>/.exec(HOUSEHOLDS_PAGE)?.[0] ?? '';
    expect(form).toMatch(/<TipiPetsSelector\b/);
    expect(HOUSEHOLDS_PAGE).toMatch(/\bownedPetCards\b/);
    expect(HOUSEHOLDS_PAGE).toContain('Asignar mis mascotas');
  });
});

describe('T2331 (4) copy del aviso de consulta, acta /sati T2330 §2 (REQ-MPT17-004)', () => {
  const banner = async (manageLink: boolean, petName = 'Argos', contextLabel = 'Casa Norte'): Promise<string> => {
    const mod = (await import('../../../src/presentation/web/components/ConsultBanner.tsx')) as unknown as { ConsultBanner: (p: Record<string, unknown>) => JSX.Element };
    return renderToStaticMarkup(h(mod.ConsultBanner, { petName, contextLabel, manageLink, onManage: noop }));
  };

  it('variante A (titular, manageLink): texto del acta con «Gestionar en Mis mascotas» entre comillas angulares y el boton', async () => {
    const markup = await banner(true);
    expect(markup).toContain('aria-label="Vista de consulta"');
    expect(markup).toContain('Consultar');
    expect(markup).toContain('Estás en modo consulta de tus Manadas. Ves a Argos desde Casa Norte. Para editar su perfil o registrar datos, usa «Gestionar en Mis mascotas».');
    expect(markup).toMatch(/<button[^>]*type="button"[^>]*>\s*Gestionar en Mis mascotas\s*<\/button>/);
  });

  it('variante B (sin enlace): texto del acta, sin el verbo gestionar, sin boton y sin prometer una accion inexistente', async () => {
    const markup = await banner(false);
    expect(markup).toContain('Estás en modo consulta de tus Manadas. Ves a Argos desde Casa Norte. Desde aquí solo puedes consultar su ficha.');
    expect(markup).not.toContain('Gestionar');
    expect(markup).not.toContain('gestiónala');
    expect(markup).not.toContain('<button');
  });

  it('ni la variante A ni la B conservan el copy anterior (femenino «gestiónala» y «Estás viendo a»)', async () => {
    for (const markup of [await banner(true), await banner(false)]) {
      expect(markup).not.toContain('gestiónala');
      expect(markup).not.toContain('Estás viendo a');
    }
  });

  it('el nombre de la mascota y de la Manada siguen siendo texto de React (se escapan) en ambas variantes', async () => {
    for (const manageLink of [true, false]) {
      const markup = await banner(manageLink, '<i>A</i>', '<b>T</b>');
      expect(markup).toContain('&lt;i&gt;A&lt;/i&gt;');
      expect(markup).not.toContain('<i>');
      expect(markup).not.toContain('<b>');
    }
  });

  it('el literal anterior ya no existe en src/ (fuente unica del copy junto a ConsultBanner)', () => {
    const banner = readFileSync('src/presentation/web/components/ConsultBanner.tsx', 'utf8');
    expect(banner).not.toContain('Estás viendo a');
    expect(banner).not.toContain('gestiónala');
  });
});

describe('T2331 (5) selector de mascotas propias y su estado vacio (EDGE-017-002, sati §3)', () => {
  it('[EDGE-017-002] 0 mascotas propias: explicacion + enlace nativo «Ir a Mis mascotas» a «/»; CERO casillas y CERO botones muertos', async () => {
    const markup = await selector({ pets: [] });
    expect(markup).toContain('Mascotas para asignar (opcional)');
    expect(markup).toContain('Aún no tienes mascotas propias para asignar. Crea una en Mis mascotas y asígnala después desde esta Manada.');
    expect(markup).toMatch(/<a[^>]*href="\/"[^>]*>\s*Ir a Mis mascotas\s*<\/a>/);
    expect(checkboxes(markup)).toHaveLength(0);
    expect(markup).not.toContain('<button');
    expect(markup).not.toContain('seleccionada');
  });

  it('1 mascota propia (H-17-C3): una casilla funcional con su nombre, SIN texto de estado vacio', async () => {
    const markup = await selector({ pets: [card('solo', 'Argos')] });
    expect(checkboxes(markup)).toHaveLength(1);
    expect(checkboxes(markup)[0]).toContain('value="solo"');
    expect(checkboxes(markup)[0]).toContain('name="petIds"');
    expect(checkboxes(markup)[0]).not.toContain('disabled');
    expect(markup).toContain('Argos');
    expect(markup).not.toContain('Aún no tienes mascotas propias');
    expect(markup).not.toContain('Ir a Mis mascotas');
    expect(markup).toContain('Ninguna mascota seleccionada.');
  });

  it('estructura accesible: fieldset con legend, ayuda asociada, lista etiquetada, contador role=status unico y label de 48 px', async () => {
    const markup = await selector({ pets: manyPets(3), selected: ['pet-02'] });
    expect(markup).toMatch(/<fieldset[^>]*aria-describedby="[^"]+"/);
    expect(markup).toMatch(/<legend[^>]*>\s*Mascotas para asignar \(opcional\)\s*<\/legend>/);
    expect(markup).toContain('aria-label="Mis mascotas disponibles"');
    expect(checkboxes(markup)).toHaveLength(3);
    expect(checkboxes(markup).filter((c) => /\bchecked\b/.test(c))).toHaveLength(1);
    expect((markup.match(/role="status"/g) ?? []).length).toBe(1);
    expect(markup).toContain('1 mascota seleccionada.');
    expect(markup).toMatch(/<label[^>]*min-h-12/);
    expect(markup).not.toContain('Seleccionar todas');
  });

  it('con 20 marcadas de 21 candidatas, la unica sin marcar queda `disabled` y el contador dice «máximo»; las marcadas siguen activas', async () => {
    const pets = manyPets(21);
    const selected = pets.slice(0, 20).map((p) => p.profile.id);
    const markup = await selector({ pets, selected });
    const boxes = checkboxes(markup);
    expect(boxes.filter((c) => /\bdisabled\b/.test(c))).toHaveLength(1);
    expect(boxes.filter((c) => /\bchecked\b/.test(c) && !/\bdisabled\b/.test(c))).toHaveLength(20);
    expect(markup).toContain('20 mascotas seleccionadas (máximo por vez). Podrás asignar las demás después.');
  });

  it('cargando: «Cargando tus mascotas…» en role=status, sin casillas; el formulario no queda bloqueado', async () => {
    const markup = await selector({ pets: null });
    expect(markup).toMatch(/<p[^>]*role="status"[^>]*>\s*Cargando tus mascotas…\s*<\/p>/);
    expect(checkboxes(markup)).toHaveLength(0);
    expect(markup).not.toMatch(/<fieldset[^>]*\bdisabled\b/);
  });

  it('error de carga: role=alert que dice que se puede crear la Manada igual; no bloquea (sin fieldset disabled) y no ofrece casillas', async () => {
    const markup = await selector({ pets: null, failed: true });
    expect(markup).toMatch(/<p[^>]*role="alert"[^>]*>\s*No pudimos cargar tus mascotas\. Puedes crear la Manada igual y asignarlas después\.\s*<\/p>/);
    expect(checkboxes(markup)).toHaveLength(0);
    expect(markup).not.toMatch(/<fieldset[^>]*\bdisabled\b/);
  });

  it('con el limite de manadas alcanzado el fieldset va `disabled` (no se pide asignar para una Manada que no se puede crear)', async () => {
    const markup = await selector({ pets: manyPets(2), disabled: true });
    expect(markup).toMatch(/<fieldset[^>]*\bdisabled\b/);
  });

  it('el nombre y la especie de la mascota son texto de React: se escapan', async () => {
    const markup = await selector({ pets: [card('x', '<b>Rocky</b>')] });
    expect(markup).toContain('&lt;b&gt;Rocky&lt;/b&gt;');
    expect(markup).not.toContain('<b>Rocky');
  });
});

describe('T2331 (6) «Miembros de la Manada»: orden literal de REQ-MPT17-005 sin cambiar permisos', () => {
  const SLOT_SENT = 'RANURA-ENVIADAS';
  const SLOT_INVITE = 'RANURA-INVITAR';
  const sent = h('p', null, SLOT_SENT);
  const invite = h('p', null, SLOT_INVITE);
  const render = (viewer: 'OWNER' | 'ADMIN' | 'CAREGIVER' | 'READER', slots: { sentInvitations?: unknown; inviteForm?: unknown }): string => {
    const view = household(viewer);
    const withExtras = { ...view, members: [...view.members, { ...member(OTHER, 'ex', 'Ex miembro', 'READER', false, null), membership: { ...member(OTHER, 'ex', 'Ex miembro', 'READER', false, null).membership, status: 'LEFT' } }] };
    return renderToStaticMarkup(
      h(HouseholdCard, { view: withExtras, myUserId: ME, onMemberAction: noop, onDelete: noop, onChangeRole: noop, onTransferOwnership: noop, inviteForm: null, ...slots } as never),
    );
  };
  const headings = (markup: string): string[] => [...markup.matchAll(/<h4[^>]*>([^<]*)<\/h4>/g)].map((m) => m[1]!.trim());

  it('propietario: tres secciones en el orden LITERAL de la spec: Miembros actuales (solo ACTIVE), Invitaciones enviadas y Invitar a una persona', () => {
    const markup = render('OWNER', { sentInvitations: sent, inviteForm: invite });
    expect(headings(markup)).toEqual(['Miembros actuales (2)', 'Invitar a una persona']);
    const at = (text: string): number => markup.indexOf(text);
    expect(at('Miembros actuales')).toBeGreaterThan(-1);
    expect(at('Miembros actuales')).toBeLessThan(at(SLOT_SENT));
    expect(at(SLOT_SENT)).toBeLessThan(at('Invitar a una persona'));
    expect(at('Invitar a una persona')).toBeLessThan(at(SLOT_INVITE));
  });

  it('cada h4 encabeza su propia <section aria-labelledby> y las secciones tras la primera llevan separador superior (border-t)', () => {
    const markup = render('OWNER', { sentInvitations: sent, inviteForm: invite });
    for (const id of [...markup.matchAll(/<h4[^>]*id="([^"]+)"/g)].map((m) => m[1]!)) expect(markup).toContain(`aria-labelledby="${id}"`);
    const sections = [...markup.matchAll(/<section[^>]*aria-labelledby="[^"]*-(?:miembros|invitar|enviadas)[^"]*"[^>]*>/g)].map((m) => m[0]);
    expect(sections.length).toBeGreaterThanOrEqual(2);
    expect(sections.slice(1).every((s) => s.includes('border-t'))).toBe(true);
  });

  it('ADMIN no propietario: ve Miembros actuales e Invitaciones enviadas pero NO «Invitar a una persona» (sin heading nuevo para quien no ve el formulario)', () => {
    const markup = render('ADMIN', { sentInvitations: sent, inviteForm: null });
    expect(headings(markup)).toEqual(['Miembros actuales (2)']);
    expect(markup).toContain(SLOT_SENT);
    expect(markup).not.toContain('Invitar a una persona');
    expect(markup.indexOf('Miembros actuales')).toBeLessThan(markup.indexOf(SLOT_SENT));
  });

  it('CAREGIVER y READER: solo Miembros actuales; sin invitaciones enviadas ni formulario', () => {
    for (const viewer of ['CAREGIVER', 'READER'] as const) {
      const markup = render(viewer, {});
      expect(headings(markup)).toEqual(['Miembros actuales (2)']);
      expect(markup).not.toContain(SLOT_SENT);
      expect(markup).not.toContain('Invitar a una persona');
    }
  });

  it('[sin cambio de permisos] la lista conserva su etiqueta, los data-attributes y los controles por rol (instantanea de HOY: nada se ocupa ni se pierde)', () => {
    const controls = (markup: string) => ({
      buttons: [...markup.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]),
      selects: [...markup.matchAll(/<select[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]),
    });
    const owner = render('OWNER', {});
    expect(owner).toContain('aria-label="Miembros de Casa"');
    expect(owner).toContain('data-member-role="ADMIN"');
    expect(owner).toContain('data-membership-status="ACTIVE"');
    expect(controls(owner)).toEqual({ buttons: ['Eliminar Manada', 'Transferir propiedad', 'Retirar'], selects: ['Rol de María'] });
    expect(controls(render('ADMIN', {}))).toEqual({ buttons: ['Abandonar Manada'], selects: ['Rol de María'] });
    expect(controls(render('CAREGIVER', {}))).toEqual({ buttons: ['Abandonar Manada'], selects: [] });
    expect(controls(render('READER', {}))).toEqual({ buttons: ['Abandonar Manada'], selects: [] });
  });

  it('la pagina entrega la lista de enviadas a HouseholdCard por la ranura (propietario y ADMIN) y deja la ranura de invitar solo al propietario', () => {
    expect(HOUSEHOLDS_PAGE).toMatch(/sentInvitations=\{/);
    const slot = /sentInvitations=\{([\s\S]*?)\}\s*\n?\s*(?:inviteForm|\/>)/.exec(HOUSEHOLDS_PAGE)?.[1] ?? '';
    expect(slot).toMatch(/HouseholdSentInvitations/);
  });
});
