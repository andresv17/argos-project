/**
 * T1941 (014, Bloque D, `[GH:#94]`): pruebas ROJAS de la ficha de la Manada en modo consulta. Acta `.specify/memory/audits/sati-014-bloqueD-2026-11-29.md` (CC-D1..CC-D6, §8).
 * REQ-CON14-001..005, INV-CON14-001, EDGE-014-007, EDGE-014-008, SC-014-005.
 *
 * Contrato que fijan estas pruebas para T1942/T1943 (nombres a respetar o a renegociar con /architect):
 *  - `src/presentation/web/consult-policy.ts` exporta `consultPolicy(dashboard, { context: 'MINE' | 'HOUSEHOLD', viewerUserId })` -> `{ showProfileActions, readOnlyRegistro, manageLink }`.
 *  - `PetDashboard` recibe la prop `consult` (el resultado de `consultPolicy`) SOLO en el contexto Tipi: sin barra «Secciones de la ficha», `h3#registro-title` «Registro» + `RegistroPanel` con 7 subpestañas.
 *  - `components/ConsultBanner.tsx` exporta `ConsultBanner({ petName, contextLabel, manageLink, onManage })`.
 *  - `components/CriticalAllergiesBlock.tsx` exporta `CriticalAllergiesBlock({ petId, allergies, canEdit })` (`h3#allergies-title`, lista, `details` solo si `canEdit`).
 *  - `CriticalAllergiesEditorView` acepta `headingLevel` (2 por defecto) y `embedded`.
 * Los módulos nuevos se cargan con `import()` dentro de cada prueba para contar rojo por caso (no por archivo). Sin jsdom: `renderToStaticMarkup` e inspección de fuentes.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PetDashboard } from '../../../src/presentation/web/components/PetDashboard.tsx';
import { CriticalAllergiesEditorView } from '../../../src/presentation/web/components/EmergencyAllergies.tsx';
import { HOUSEHOLD_TABS } from '../../../src/presentation/web/pages/HouseholdsPage.tsx';
import { ME, OTHER, dashboard, permissionsOf } from './presentation-fixtures.ts';

const noop = (): void => undefined;
const SLOT = (name: string) => h('p', null, `RANURA-${name}`);
const ALL_SLOTS = { mediaSlot: SLOT('ARCHIVOS'), albumSlot: SLOT('ALBUM'), shareSlot: SLOT('SHARE'), ownersSlot: SLOT('OWNERS'), careSlot: SLOT('CARE') };
const SUBS = ['Peso', 'Medidas', 'Vacunas', 'Desparasitación', 'Consultas', 'Salud', 'Historial / archivos'];
const RETIRED = ['Compartir con veterinario', 'Propietarios', 'Modo cuidador', 'Modo cuidador', 'Álbum'];
const MAIN = ['Registro', 'Compartir con veterinario', 'Propietarios', 'Modo cuidador', 'Álbum'];
const PAGE = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');

type Role = 'OWNER' | 'ADMIN' | 'CAREGIVER' | 'READER' | 'MEMBER';
type Consult = { readonly showProfileActions: boolean; readonly readOnlyRegistro: boolean; readonly manageLink: boolean };
type PolicyModule = { consultPolicy: (d: unknown, ctx: { context: 'MINE' | 'HOUSEHOLD'; viewerUserId: string }) => Consult };

/** Dashboard por rol; MEMBER (rol de hogar sin escritura) llega con la matriz de READER. `coOwner` = OWNER ACTIVE cuya mascota principal es de otra persona. */
const dash = (role: Role, coOwner = false) => {
  const base = dashboard(role === 'MEMBER' ? 'READER' : role);
  const withRole = { ...base, myRole: role } as typeof base;
  return coOwner ? { ...withRole, profile: { ...withRole.profile, ownerUserId: OTHER } } : withRole;
};
const policy = async (): Promise<PolicyModule['consultPolicy']> => ((await import('../../../src/presentation/web/consult-policy.ts')) as unknown as PolicyModule).consultPolicy;
const HOUSEHOLD = { context: 'HOUSEHOLD', viewerUserId: ME } as const;

const renderDash = (d: ReturnType<typeof dash>, consult: Consult | undefined, extra: Record<string, unknown> = {}): string =>
  renderToStaticMarkup(
    h(PetDashboard, {
      dashboard: d,
      activeTab: 'weights',
      onTabChange: noop,
      onAddRecord: async () => undefined,
      onEditRecord: async () => undefined,
      onDeleteRecord: async () => undefined,
      onEdit: noop,
      onDelete: noop,
      onTransfer: noop,
      ...ALL_SLOTS,
      ...(consult === undefined ? {} : { consult }),
      ...extra,
    } as never),
  );
const tabsOf = (markup: string, label: string): string[] => {
  const list = new RegExp(`<div[^>]*role="tablist"[^>]*aria-label="${label}"[^>]*>(.*?)</div>`, 's').exec(markup)?.[1] ?? '';
  return [...list.matchAll(/<button[^>]*role="tab"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ""));
};
const TITULAR: Consult = { showProfileActions: false, readOnlyRegistro: true, manageLink: true };
const NO_TITULAR: Consult = { showProfileActions: false, readOnlyRegistro: false, manageLink: false };

describe('T1941 (1) consultPolicy por rol (REQ-CON14-003, Q14-04 = B)', () => {
  it('OWNER propietario principal: sin acciones de perfil, Registro en lectura, con enlace a Mis mascotas', async () => {
    expect((await policy())(dash('OWNER'), HOUSEHOLD)).toEqual(TITULAR);
  });
  it('co-propietario ACTIVE (OWNER de mascota ajena): mismo tratamiento que el titular', async () => {
    expect((await policy())(dash('OWNER', true), HOUSEHOLD)).toEqual(TITULAR);
  });
  it.each(['ADMIN', 'CAREGIVER'] as const)('%s conserva lo que el servidor le permite: Registro NO en lectura y sin enlace', async (role) => {
    expect((await policy())(dash(role), HOUSEHOLD)).toEqual(NO_TITULAR);
  });
  it.each(['READER', 'MEMBER'] as const)('%s: sin enlace, sin acciones de perfil; los permisos de solo lectura salen del servidor', async (role) => {
    const result = (await policy())(dash(role), HOUSEHOLD);
    expect(result.manageLink).toBe(false);
    expect(result.showProfileActions).toBe(false);
    expect(Object.values(dash(role).permissions).some(Boolean)).toBe(false);
  });
  it('en «Mis mascotas» la política no cambia nada: acciones de perfil visibles, Registro editable, sin enlace', async () => {
    for (const role of ['OWNER', 'ADMIN', 'CAREGIVER', 'READER'] as const)
      expect((await policy())(dash(role), { context: 'MINE', viewerUserId: ME })).toEqual({ showProfileActions: true, readOnlyRegistro: false, manageLink: false });
  });
  it('[REQ-CON14-003] es pura y nunca amplía permisos: no muta el dashboard ni devuelve escritura a un READER', async () => {
    const d = dash('READER');
    const before = JSON.stringify(d);
    const out = (await policy())(d, HOUSEHOLD);
    expect(JSON.stringify(d)).toBe(before);
    expect(out.readOnlyRegistro).toBe(false); // lo decide `permissions` (todo falso): ningún formulario aparece
    expect(renderDash(d, out)).not.toContain('<form');
  });
});

describe('T1941 (2) PetDashboard en contexto HOUSEHOLD (REQ-CON14-001, REQ-CON14-002, CC-D3, CC-D4)', () => {
  it.each(['OWNER', 'ADMIN', 'CAREGIVER', 'READER'] as const)('%s: cero pestañas {Compartir, Propietarios, Modo cuidador, Álbum} aunque la página pasara las ranuras', async (role) => {
    const markup = renderDash(dash(role), (await policy())(dash(role), HOUSEHOLD));
    expect(tabsOf(markup, 'Secciones de la ficha')).toEqual([]);
    for (const text of RETIRED) expect(markup).not.toContain(`>${text}<`);
    for (const slot of ['SHARE', 'OWNERS', 'CARE', 'ALBUM']) expect(markup).not.toContain(`RANURA-${slot}`);
    expect(markup).not.toContain('id="section-tab-');
    expect(markup).not.toContain('id="section-panel-');
  });
  it('Registro con 7 subsecciones (ids module-tab-*), `h3#registro-title` «Registro» y sin tabpanel de sección', async () => {
    const markup = renderDash(dash('OWNER'), (await policy())(dash('OWNER'), HOUSEHOLD));
    expect(tabsOf(markup, 'Tipo de registro')).toEqual(SUBS);
    expect(/<h3[^>]*id="registro-title"[^>]*>\s*Registro\s*<\/h3>/.test(markup)).toBe(true);
    expect(markup).toContain('aria-labelledby="registro-title"');
    expect(markup.match(/id="module-panel-/g)).toHaveLength(1);
  });
  it('[EDGE-014-007] titular (propia o co-poseída): sin «Editar», «Eliminar», «Transferir», sin aviso multi-propietario ni acciones por registro', async () => {
    for (const coOwner of [false, true]) {
      const d = dash('OWNER', coOwner);
      const markup = renderDash(d, (await policy())(d, HOUSEHOLD), { multiOwner: true });
      for (const label of ['Editar', 'Eliminar', 'Transferir']) expect(markup).not.toMatch(new RegExp(`<button[^>]*>\\s*${label}`));
      expect(markup).not.toContain('multi-owner-notice');
      expect(markup).not.toContain('Transferir propiedad');
    }
  });
  it('[CC-D4] ADMIN con editPetBasics=true tampoco ve «Editar»/«Eliminar»/«Transferir» en el contexto Tipi', async () => {
    const d = dash('ADMIN');
    expect(d.permissions.editPetBasics).toBe(true);
    const markup = renderDash(d, (await policy())(d, HOUSEHOLD));
    for (const label of ['Editar', 'Eliminar', 'Transferir']) expect(markup).not.toMatch(new RegExp(`<button(?![^>]*aria-label)[^>]*>\\s*${label}`));
  });
  it('[REQ-CON14-002] titular: Registro en lectura (sin formularios de alta ni «Registra el primero»), línea fija hacia Mis mascotas', async () => {
    const d = dash('OWNER');
    const markup = renderDash(d, (await policy())(d, HOUSEHOLD));
    expect(markup).not.toContain('<form');
    expect(markup).not.toContain('Registra el primero');
    expect(markup).toContain('Para agregar o corregir registros, usa Gestionar en Mis mascotas.');
  });
  it('[REQ-CON14-003, Q14-04 = B] CAREGIVER conserva los formularios que su matriz permite; READER ninguno', async () => {
    const caregiver = dash('CAREGIVER');
    expect(renderDash(caregiver, (await policy())(caregiver, HOUSEHOLD))).toContain('<form');
    const reader = dash('READER');
    expect(renderDash(reader, (await policy())(reader, HOUSEHOLD))).not.toContain('<form');
  });
  it('[REQ-CON14-003] el cliente no amplía: con permisos vacíos y un `consult` de titular no aparece ningún control de escritura', async () => {
    const d = { ...dash('READER'), permissions: permissionsOf('READER') };
    expect(renderDash(d, TITULAR)).not.toContain('<form');
  });
  it('PetsPage fuerza la vista de consulta en el contexto Tipi: usa consultPolicy y no pasa slots retirados ni acciones de perfil allí', () => {
    expect(PAGE).toMatch(/import \{[^}]*consultPolicy[^}]*\} from '\.\.\/consult-policy\.ts'/);
    expect(PAGE).toMatch(/ConsultBanner/);
    expect(PAGE).toMatch(/consult=\{/);
  });
});

describe('T1941 (3) «Mis mascotas» conserva las cinco pestañas (SC-014-005, REQ-REG14-001)', () => {
  it('sin `consult` la barra principal tiene exactamente las cinco pestañas en orden y ninguna prop nueva es obligatoria', () => {
    expect(tabsOf(renderDash(dash('OWNER'), undefined), 'Secciones de la ficha')).toEqual(MAIN);
  });
  it('con `consult` ausente siguen las acciones de perfil del titular (Editar y Eliminar)', () => {
    const markup = renderDash(dash('OWNER'), undefined);
    expect(markup).toMatch(/<button[^>]*>\s*Editar/);
    expect(markup).toMatch(/<button[^>]*>\s*Eliminar/);
  });
  it('en «Mis mascotas» la política deja la ficha igual que sin política', async () => {
    const d = dash('OWNER');
    const mine = renderDash(d, (await policy())(d, { context: 'MINE', viewerUserId: ME }));
    expect(tabsOf(mine, 'Secciones de la ficha')).toEqual(MAIN);
    expect(mine).toMatch(/<button[^>]*>\s*Editar/);
  });
  it('el editor de alergias en «Compartir» conserva su `h2` por defecto (PetsPage sin cambio)', () => {
    const markup = renderToStaticMarkup(h(CriticalAllergiesEditorView, { text: '', busy: false, error: null, saved: null, onText: noop, onSave: noop }));
    expect(markup).toMatch(/<h2[^>]*id="allergies-title"/);
    expect(markup).toContain('<section');
  });
});

describe('T1941 (4) D14-08: cada capacidad retirada tiene destino (INV-CON14-001)', () => {
  it('Manadas > Compartir, Manadas > Modo cuidador y manadas > Álbum existen como pestañas de la Manada', () => {
    const labels = HOUSEHOLD_TABS.map((t) => t.label);
    for (const destino of ['Compartir con veterinario', 'Modo cuidador', 'Álbum']) expect(labels).toContain(destino);
  });
  it('Mis mascotas > Propietarios existe para el titular y solo para él', () => {
    expect(tabsOf(renderDash(dash('OWNER'), undefined), 'Secciones de la ficha')).toContain('Propietarios');
    expect(tabsOf(renderDash(dash('ADMIN'), undefined, { ownersSlot: undefined }), 'Secciones de la ficha')).not.toContain('Propietarios');
  });
  it('Mis mascotas > QR (antes Compartir, 020 Q-B4) ofrece las alergias críticas con `h2` y sin `embedded`', () => {
    expect(PAGE).toMatch(/CriticalAllergiesEditor[^\n]*petId=\{dashboard\.profile\.id\}/);
    expect(PAGE).toMatch(/qrSlot:/);
  });
  it('[REQ-CON14-005] ficha de la Manada: bloque «Alergias críticas» `h3#allergies-title`, lista de lectura y sin QR', async () => {
    const mod = (await import('../../../src/presentation/web/components/CriticalAllergiesBlock.tsx')) as unknown as { CriticalAllergiesBlock: (p: Record<string, unknown>) => JSX.Element };
    const markup = renderToStaticMarkup(h(mod.CriticalAllergiesBlock, { petId: 'p1', allergies: ['Penicilina', '<b>x</b>'], canEdit: false }));
    expect(markup).toMatch(/<h3[^>]*id="allergies-title"[^>]*>\s*Alergias críticas/);
    expect(markup).toContain('<ul');
    expect(markup).toContain('Penicilina');
    expect(markup).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(markup).not.toContain('<details');
    expect(markup).not.toContain('<textarea');
    expect(markup).not.toMatch(/QR|Ficha de emergencia/);
  });
  it('[REQ-CON14-005] editable por OWNER/ADMIN: `details` cerrado «Editar alergias críticas» con el editor embebido', async () => {
    const mod = (await import('../../../src/presentation/web/components/CriticalAllergiesBlock.tsx')) as unknown as { CriticalAllergiesBlock: (p: Record<string, unknown>) => JSX.Element };
    const markup = renderToStaticMarkup(h(mod.CriticalAllergiesBlock, { petId: 'p1', allergies: ['Penicilina'], canEdit: true }));
    expect(markup).toMatch(/<details(?![^>]*\bopen\b)/);
    expect(markup).toContain('Editar alergias críticas');
    expect(markup).toContain('<textarea');
  });
  it('[REQ-CON14-005] lista vacía: frase literal revisada por /maggie m-6, sin texto clínico nuevo', async () => {
    const mod = (await import('../../../src/presentation/web/components/CriticalAllergiesBlock.tsx')) as unknown as { CriticalAllergiesBlock: (p: Record<string, unknown>) => JSX.Element };
    const markup = renderToStaticMarkup(h(mod.CriticalAllergiesBlock, { petId: 'p1', allergies: [], canEdit: false }));
    expect(markup).toContain('No hay alergias críticas registradas en esta ficha. Esto no significa que la mascota no tenga alergias.');
  });
  it('`CriticalAllergiesEditorView` acepta `headingLevel` 3 y `embedded` sin cambiar el valor por defecto', () => {
    const markup = renderToStaticMarkup(h(CriticalAllergiesEditorView, { text: '', busy: false, error: null, saved: null, onText: noop, onSave: noop, headingLevel: 3, embedded: true } as never));
    expect(markup).not.toMatch(/<h2[^>]*id="allergies-title"/);
    expect(markup).not.toContain('<section');
  });
});

describe('T1941 (5) mascota propia en el contexto Tipi (EDGE-014-007, CC-D1, CC-D2)', () => {
  it('ConsultBanner variante A (titular): insignia «Consultar», texto del acta y botón «Gestionar en Mis mascotas»', async () => {
    const mod = (await import('../../../src/presentation/web/components/ConsultBanner.tsx')) as unknown as { ConsultBanner: (p: Record<string, unknown>) => JSX.Element };
    const markup = renderToStaticMarkup(h(mod.ConsultBanner, { petName: 'Argos', contextLabel: 'Casa Norte', manageLink: true, onManage: noop }));
    expect(markup).toContain('aria-label="Vista de consulta"');
    expect(markup).toContain('Consultar');
    expect(markup).toContain('Estás en modo consulta de tus Manadas. Ves a Argos desde Casa Norte. Para editar su perfil o registrar datos, usa «Gestionar en Mis mascotas».'); // 017 T2331 (REQ-MPT17-004, acta sati T2330 §2)
    expect(markup).toMatch(/<button[^>]*type="button"[^>]*>\s*Gestionar en Mis mascotas\s*<\/button>/);
    expect(markup).not.toContain('solo lectura');
  });
  it('ConsultBanner variante B (ADMIN, CAREGIVER, MEMBER, READER): sin enlace muerto a Mis mascotas', async () => {
    const mod = (await import('../../../src/presentation/web/components/ConsultBanner.tsx')) as unknown as { ConsultBanner: (p: Record<string, unknown>) => JSX.Element };
    const markup = renderToStaticMarkup(h(mod.ConsultBanner, { petName: 'Argos', contextLabel: 'Casa Norte', manageLink: false, onManage: noop }));
    expect(markup).toContain('Estás en modo consulta de tus Manadas. Ves a Argos desde Casa Norte. Desde aquí solo puedes consultar su ficha.'); // 017 T2331 (variante B)
    expect(markup).not.toContain('Gestionar en Mis mascotas');
    expect(markup).not.toContain('<button');
  });
  it('ConsultBanner escapa el nombre de la mascota y de la Manada (texto de React, nunca HTML)', async () => {
    const mod = (await import('../../../src/presentation/web/components/ConsultBanner.tsx')) as unknown as { ConsultBanner: (p: Record<string, unknown>) => JSX.Element };
    const markup = renderToStaticMarkup(h(mod.ConsultBanner, { petName: '<i>A</i>', contextLabel: '<b>T</b>', manageLink: false, onManage: noop }));
    expect(markup).not.toContain('<i>');
    expect(markup).not.toContain('<b>');
  });
  it('«Gestionar en Mis mascotas»: conserva la mascota activa, cambia al contexto MINE y mueve el foco a #pet-title (WCAG 2.4.3)', () => {
    expect(PAGE).toMatch(/setContextId\(MINE_CONTEXT_ID\)/);
    expect(PAGE).toMatch(/Ficha de \$\{[^}]+\} en Mis mascotas\./);
    expect(readFileSync('src/presentation/web/components/PetDashboard.tsx', 'utf8')).toMatch(/id="pet-title"[^>]*tabIndex=\{-1\}|tabIndex=\{-1\}[^>]*id="pet-title"/);
  });
  it('[CC-D4] el titular en consulta no ve la insignia «Solo lectura» (la franja ya lo explica)', async () => {
    const d = dash('OWNER');
    expect(renderDash(d, (await policy())(d, HOUSEHOLD))).not.toContain('Solo lectura');
    const reader = dash('READER');
    expect(renderDash(reader, (await policy())(reader, HOUSEHOLD))).toContain('Solo lectura');
  });
});

describe('T1941 (6) Tipi sin mascotas: emptyHint intacto (EDGE-014-008, H-D3)', () => {
  it('conserva literalmente los dos copys de PetsPage', () => {
    expect(PAGE).toContain('`Quien sea dueño puede asignar mascotas ${HP.al} desde Editar.`');
    expect(PAGE).toContain("'Usa «Nueva mascota» para añadir la primera.'");
    expect(PAGE).toContain('Selecciona una mascota para ver su ficha.');
  });
  it('no se agrega franja de consulta cuando no hay ficha cargada (dashboard === null)', () => {
    const empty = PAGE.indexOf('Selecciona una mascota para ver su ficha.');
    const banner = PAGE.indexOf('<ConsultBanner');
    expect(banner).toBeGreaterThan(empty);
  });
});
