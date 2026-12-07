import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as careView from '../../../src/presentation/web/care-view.ts';
import { careLinksIntro } from '../../../src/presentation/web/care-link-view.ts';
import { HouseholdCareView, type HouseholdCareViewProps } from '../../../src/presentation/web/components/HouseholdCarePanel.tsx';
import { SceneBlockView, type SceneBlockViewProps } from '../../../src/presentation/web/components/SceneBlock.tsx';
import { ShareLinksView, type ShareLinksViewProps } from '../../../src/presentation/web/components/ShareLinks.tsx';
import * as sceneViewMod from '../../../src/presentation/web/scene-view.ts';
import * as shareView from '../../../src/presentation/web/share-view.ts';
import { HOUSEHOLD_ID, sceneView } from './escena-fixtures.ts';

/**
 * T2361 (Feature 017, Bloque F, GH #125; PRUEBAS ROJAS hasta T2363; `/keymaker`): descripciones introductorias de Modo cuidador (Tipi), Compartir (ficha y Tipi) y Escena, con el copy final del acta
 * `claude/sati-017-T2360-2026-12-01.md` §1 (criterio C1). Constantes en los modulos `*-view.ts` existentes (nombres de la propuesta del acta): `HCARE_INTRO` (care-view), `SHARE_INTRO(petName)` y
 * `SHARE_INTRO_HOUSEHOLD` (share-view), `SCENE_INTRO` y `SCENE_INTRO_NO_QUOTA` (scene-view). El copy de `CareLinksPanel` (`careLinksIntro`) NO cambia (guarda verde).
 *
 * @implements REQ-UXC17-001, SC-017-009
 */
const noop = (): void => undefined;
const HCARE_INTRO = 'Revisa las rutinas de cuidado de hoy de las mascotas de esta Manada y marca las que ya hiciste. Lo que puedes registrar depende del acceso que te dio su propietario.';
const SHARE_PET = 'Compartir sirve para que tu veterinario consulte la información de Argos sin necesitar cuenta. Creas un enlace, decides qué incluye y cuándo deja de funcionar, y puedes revocarlo cuando quieras.';
const SHARE_HOUSEHOLD = 'Compartir sirve para que tu veterinario consulte las mascotas de esta Manada que elijas, sin necesitar cuenta. Creas un enlace, decides qué incluye y cuándo deja de funcionar, y puedes revocarlo cuando quieras.';
const SCENE_QUOTA = 'La escena es una ilustración en pixel art de las mascotas de esta Manada, creada con inteligencia artificial. Puedes pedir una nueva cuando quieras, dentro del cupo que ves abajo.';
const SCENE_NO_QUOTA = 'La escena es una ilustración en pixel art de las mascotas de esta Manada, creada con inteligencia artificial.';
const read = (path: string): string => readFileSync(path, 'utf8');
const exported = (mod: unknown, name: string): unknown => (mod as Record<string, unknown>)[name];

const careProps = (petCount: number): HouseholdCareViewProps =>
  ({
    householdId: '11111111-1111-4111-8111-111111111101', petCount, status: 'ready', error: null, notice: null, busy: false, pending: null, actionError: null, access: {}, filter: 'all',
    onFilter: noop, onRefresh: noop, onPending: noop, onLog: async () => 'ok', onRevert: async () => 'ok', today: { date: '2026-11-28', timezone: 'America/Bogota', pets: [] }, routines: {},
  }) as unknown as HouseholdCareViewProps;
const shareProps = (extra: Record<string, unknown>): ShareLinksViewProps =>
  ({
    petName: 'Argos', household: null, canCreateLinks: true, now: '2026-11-18T12:00:00.000Z', scope: 'PET', expiresInDays: 7, includeMicrochip: false, includeClinicalFiles: false, busy: false, error: null, created: null,
    copyStatus: 'IDLE', list: { items: [], activeCount: 0, maxActiveLinks: 20 }, confirmRevokeId: null, notice: null, onScope: noop, onExpiry: noop, onMicrochip: noop, onClinicalFiles: noop, onCreate: noop,
    onCancel: noop, onCopy: noop, onDone: noop, onAskRevoke: noop, onConfirmRevoke: noop, onCancelRevoke: noop, onPreview: noop, ...extra,
  }) as unknown as ShareLinksViewProps;
const sceneProps = (view: ReturnType<typeof sceneView>): SceneBlockViewProps => ({ idPrefix: 'escena-h1', scope: { kind: 'HOUSEHOLD', householdId: HOUSEHOLD_ID }, view, status: 'READY', error: null, busy: false, onRegenerate: noop });

describe('T2361 (6) constantes de copy con el texto final de /sati (C1, REQ-UXC17-001)', () => {
  it('[REQ-UXC17-001] [C1] HCARE_INTRO, SHARE_INTRO(mascota), SHARE_INTRO_HOUSEHOLD, SCENE_INTRO y SCENE_INTRO_NO_QUOTA existen con el copy del acta', () => {
    expect(exported(careView, 'HCARE_INTRO')).toBe(HCARE_INTRO);
    expect(typeof exported(shareView, 'SHARE_INTRO')).toBe('function');
    expect((exported(shareView, 'SHARE_INTRO') as (n: string) => string)('Argos')).toBe(SHARE_PET);
    expect(exported(shareView, 'SHARE_INTRO_HOUSEHOLD')).toBe(SHARE_HOUSEHOLD);
    expect(exported(sceneViewMod, 'SCENE_INTRO')).toBe(SCENE_QUOTA);
    expect(exported(sceneViewMod, 'SCENE_INTRO_NO_QUOTA')).toBe(SCENE_NO_QUOTA);
  });

  it('[C1] reglas del copy: 1-2 frases, sin «solo lectura» (EDGE-012-049) y la escena no repite la etiqueta «Imagen generada con inteligencia artificial»', () => {
    for (const text of [HCARE_INTRO, SHARE_PET, SHARE_HOUSEHOLD, SCENE_QUOTA, SCENE_NO_QUOTA]) {
      expect(text.split(/(?<=\.)\s/).length).toBeLessThanOrEqual(2);
      expect(text.toLowerCase()).not.toContain('solo lectura');
    }
    expect(sceneViewMod.SCENE_AI_LABEL).toBe('Imagen generada con inteligencia artificial');
    expect(SCENE_QUOTA).not.toContain(sceneViewMod.SCENE_AI_LABEL);
  });

  it('[C1][guarda verde] el panel de enlaces del cuidador ya tiene su descripcion y NO se duplica ni cambia', () => {
    expect(careLinksIntro('Luna')).toBe('Da a una persona sin cuenta un enlace para ver las rutinas de hoy de Luna y marcarlas como hechas. Puedes revocarlo cuando quieras.');
  });
});

describe('T2361 (6) las descripciones se pintan en las superficies (REQ-UXC17-001, SC-017-009)', () => {
  it('[SC-017-009] [C1] Modo cuidador (Tipi): la finalidad (CARE_PURPOSE_BODY, T2443/REQ-CUI17-003, que reemplaza a HCARE_INTRO) visible con mascotas asignadas', () => {
    const markup = renderToStaticMarkup(h(HouseholdCareView, careProps(1)));
    expect(markup).toContain(String(exported(careView, 'CARE_PURPOSE_BODY')));
    expect(markup).not.toMatch(/<[^>]*aria-live[^>]*>[^<]*El Modo cuidador sirve/);
  });

  it('[C1] Compartir: la ficha muestra SHARE_INTRO con el nombre de la mascota y la Manada (alcance hogar) la variante de la Manada', () => {
    expect(renderToStaticMarkup(h(ShareLinksView, shareProps({})))).toContain(SHARE_PET);
    const household = renderToStaticMarkup(h(ShareLinksView, shareProps({ scope: 'HOUSEHOLD', household: { petCount: 2 }, hideScopeChoice: true, petName: 'Casa Vallejo' })));
    expect(household).toContain(SHARE_HOUSEHOLD);
    expect(household).not.toContain('de Casa Vallejo sin necesitar cuenta');
  });

  it('[C1][EDGE-017-007 copy] Escena CON cupo visible: SCENE_INTRO (remite al cupo); SIN cupo (rol sin permiso): SCENE_INTRO_NO_QUOTA y ninguna mencion al cupo en la descripcion', () => {
    const withQuota = renderToStaticMarkup(h(SceneBlockView, sceneProps(sceneView())));
    expect(typeof sceneViewMod.sceneQuotaLine(sceneView())).toBe('string');
    expect(withQuota).toContain(SCENE_QUOTA);
    const roleView = sceneView({ actions: { canUpdate: false, canRegenerate: false, canUploadHouseholdPhoto: false, blockedReason: 'ROLE', retryAfterSeconds: null } });
    expect(sceneViewMod.sceneQuotaLine(roleView)).toBeNull();
    const noQuota = renderToStaticMarkup(h(SceneBlockView, sceneProps(roleView)));
    expect(noQuota).toContain(SCENE_NO_QUOTA);
    expect(noQuota).not.toContain('dentro del cupo que ves abajo');
  });

  it('[C1] las superficies referencian las constantes (una sola cadena, no copias): HouseholdCarePanel, ShareLinks y SceneBlock', () => {
    expect(read('src/presentation/web/components/HouseholdCarePanel.tsx')).toContain('CarePurpose');
    expect(read('src/presentation/web/components/ShareLinks.tsx')).toMatch(/SHARE_INTRO\b/);
    expect(read('src/presentation/web/components/ShareLinks.tsx')).toContain('SHARE_INTRO_HOUSEHOLD');
    const scene = read('src/presentation/web/components/SceneBlock.tsx');
    expect(scene).toContain('SCENE_INTRO');
    expect(scene).toContain('SCENE_INTRO_NO_QUOTA');
  });
});
