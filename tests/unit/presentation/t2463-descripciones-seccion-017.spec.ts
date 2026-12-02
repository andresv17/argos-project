import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CarePurpose } from '../../../src/presentation/web/components/CarePurpose.tsx';
import { ClinicalFilesPanelView, type ClinicalFilesPanelViewProps } from '../../../src/presentation/web/components/ClinicalFilesPanel.tsx';
import { SceneBlockView, type SceneBlockViewProps } from '../../../src/presentation/web/components/SceneBlock.tsx';
import { SectionPurpose } from '../../../src/presentation/web/components/SectionPurpose.tsx';
import { ShareLinksView, type ShareLinksViewProps } from '../../../src/presentation/web/components/ShareLinks.tsx';
import { CARE_PURPOSE_BODY, CARE_PURPOSE_OWNER, CARE_PURPOSE_TITLE } from '../../../src/presentation/web/care-view.ts';
import { MEDIA_EMPTY, MEDIA_PURPOSE_BODY, MEDIA_PURPOSE_FORMATS, MEDIA_PURPOSE_READER, MEDIA_PURPOSE_TITLE } from '../../../src/presentation/web/media-view.ts';
import { SCENE_INTRO, SCENE_INTRO_NO_QUOTA, SCENE_PURPOSE_TITLE, SCENE_THIRD_PARTY_SENTENCE } from '../../../src/presentation/web/scene-view.ts';
import { SHARE_INTRO, SHARE_INTRO_HOUSEHOLD, SHARE_PURPOSE_TITLE } from '../../../src/presentation/web/share-view.ts';
import { HOUSEHOLD_ID, sceneView } from './escena-fixtures.ts';

/**
 * T2463 (Feature 017, Bloque J3, `[GH:#125]`; REQ-UXC17-005, REQ-UXC17-006, SC-017-030; acta `/sati` Bloque J §4): descripciones introductorias homogéneas. Compartir (ficha y Tipi), Escena (con y sin cupo)
 * e Historial/Archivos abren con el MISMO componente `SectionPurpose` que el Modo cuidador (`CarePurpose` pasa a envoltorio sin cambio visual), con h3 «Para qué sirve …», ANTES de la tarjeta de trabajo,
 * visible sin clic. Sin «Argos» ni la frase «solo ve lo que elijas aquí» en Compartir; Archivos con formatos y sin tamaño máximo, con la descripción también cuando hay archivos y estado vacío corto.
 *
 * @implements REQ-UXC17-005, REQ-UXC17-006; SC-017-030
 */
const noop = (): void => undefined;
const PET = '44444444-4444-4444-8444-444444444401';
const FILE = { id: '55555555-5555-4555-8555-555555555501', petId: PET, kind: 'FILE', mime: 'application/pdf', sizeBytes: 2048, originalName: 'hemograma.pdf', createdAt: '2026-11-12T10:00:00.000Z' } as const;

const shareProps = (extra: Record<string, unknown>): ShareLinksViewProps =>
  ({
    petName: 'Luna', household: null, canCreateLinks: true, now: '2026-11-18T12:00:00.000Z', scope: 'PET', expiresInDays: 7, includeMicrochip: false, includeClinicalFiles: false, busy: false, error: null, created: null,
    copyStatus: 'IDLE', list: { items: [], activeCount: 0, maxActiveLinks: 20 }, confirmRevokeId: null, notice: null, onScope: noop, onExpiry: noop, onMicrochip: noop, onClinicalFiles: noop, onCreate: noop,
    onCancel: noop, onCopy: noop, onDone: noop, onAskRevoke: noop, onConfirmRevoke: noop, onCancelRevoke: noop, onPreview: noop, ...extra,
  }) as unknown as ShareLinksViewProps;
const sceneProps = (view: ReturnType<typeof sceneView>): SceneBlockViewProps => ({ idPrefix: 'escena-h1', scope: { kind: 'HOUSEHOLD', householdId: HOUSEHOLD_ID }, view, status: 'READY', error: null, busy: false, onRegenerate: noop });
const filesView = (over: Partial<ClinicalFilesPanelViewProps> = {}): string =>
  renderToStaticMarkup(
    h(ClinicalFilesPanelView, { petName: 'Luna', items: [FILE], total: 1, page: 1, canUpload: true, canDelete: true, uploading: false, chosenName: null, error: null, viewer: null, confirmDeleteId: null, onChoose: noop, onUpload: noop, onView: noop, onCloseViewer: noop, onAskDelete: noop, onConfirmDelete: noop, onCancelDelete: noop, onPage: noop, ...over } as ClinicalFilesPanelViewProps),
  );
const purposeOf = (html: string): string => /<section aria-labelledby="[^"]*-purpose-title"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
const beforeCard = (html: string, cardMarker: string): boolean => html.indexOf('-purpose-title') > -1 && html.indexOf('-purpose-title') < html.indexOf(cardMarker);

describe('T2463 (a) SectionPurpose = CarePurpose generalizado (REQ-UXC17-005)', () => {
  it('[REQ-UXC17-005] [D1] CarePurpose es un envoltorio: mismo marcado exacto que SectionPurpose con las constantes del Modo cuidador (sin cambio visual)', () => {
    const wrapped = renderToStaticMarkup(h(CarePurpose, { audience: 'OWNER', idPrefix: 'care' }, h('p', null, 'Nota')));
    const direct = renderToStaticMarkup(h(SectionPurpose, { idPrefix: 'care', title: CARE_PURPOSE_TITLE, body: CARE_PURPOSE_BODY, sentence: CARE_PURPOSE_OWNER }, h('p', null, 'Nota')));
    expect(wrapped).toBe(direct);
    expect(wrapped).toMatch(/^<section aria-labelledby="care-purpose-title" class="grid min-w-0 gap-2 rounded-2xl border border-border-strong bg-cream p-4 md:p-5"><h3 id="care-purpose-title" class="text-lg font-semibold text-slate-900">/);
  });
});

describe('T2463 (b) Compartir: arriba, copy sin «Argos» ni frase absoluta (REQ-UXC17-005)', () => {
  it('[D1][D2] ficha: SectionPurpose antes de la tarjeta de trabajo, h3 «Para qué sirve compartir con tu veterinario», visible sin <details> ni title', () => {
    const html = renderToStaticMarkup(h(ShareLinksView, shareProps({})));
    expect(purposeOf(html)).toContain(`<h3 id="share-purpose-title" class="text-lg font-semibold text-slate-900">${SHARE_PURPOSE_TITLE}</h3>`);
    expect(SHARE_PURPOSE_TITLE).toBe('Para qué sirve compartir con tu veterinario');
    expect(beforeCard(html, 'id="share-links-title"')).toBe(true);
    expect(purposeOf(html)).toContain(SHARE_INTRO('Luna'));
    expect(html.split(SHARE_INTRO('Luna')).length - 1).toBe(1); // una sola vez: no se repite dentro de la tarjeta
    expect(html).not.toMatch(/<details|title="Para qué sirve/);
  });

  it('[D4] SHARE_INTRO y SHARE_INTRO_HOUSEHOLD sin «Argos», con el copy del acta y sin la frase «Quien reciba el enlace solo ve lo que elijas aquí»', () => {
    expect(SHARE_INTRO('Luna')).toBe('Compartir sirve para que tu veterinario consulte la información de Luna sin necesitar cuenta. Creas un enlace, decides qué incluye y cuándo deja de funcionar, y puedes revocarlo cuando quieras.');
    expect(SHARE_INTRO_HOUSEHOLD).toBe('Compartir sirve para que tu veterinario consulte las mascotas de este Tipi que elijas, sin necesitar cuenta. Creas un enlace, decides qué incluye y cuándo deja de funcionar, y puedes revocarlo cuando quieras.');
    for (const text of [SHARE_INTRO('Luna'), SHARE_INTRO_HOUSEHOLD, SHARE_PURPOSE_TITLE]) expect(text).not.toContain('Argos');
    const html = renderToStaticMarkup(h(ShareLinksView, shareProps({})));
    expect(html).not.toContain('solo ve lo que elijas aquí');
  });

  it('[D1] Tipi (alcance hogar): misma descripción de hogar arriba', () => {
    const html = renderToStaticMarkup(h(ShareLinksView, shareProps({ scope: 'HOUSEHOLD', household: { petCount: 2 }, hideScopeChoice: true, petName: 'Casa Vallejo' })));
    expect(purposeOf(html)).toContain(SHARE_INTRO_HOUSEHOLD);
    expect(beforeCard(html, 'id="share-links-title"')).toBe(true);
  });
});

describe('T2463 (b) Escena con y sin cupo (REQ-UXC17-005, D-J5 = mantener)', () => {
  it('[D1][D2] con cupo: h3 «Para qué sirve la escena», SCENE_INTRO y la frase de terceros, antes de «Mi Tipi», una sola vez', () => {
    const html = renderToStaticMarkup(h(SceneBlockView, sceneProps(sceneView())));
    const purpose = purposeOf(html);
    expect(purpose).toContain(`>${SCENE_PURPOSE_TITLE}</h3>`);
    expect(SCENE_PURPOSE_TITLE).toBe('Para qué sirve la escena');
    expect(purpose).toContain(SCENE_INTRO);
    expect(purpose).toContain(SCENE_THIRD_PARTY_SENTENCE);
    expect(beforeCard(html, 'id="escena-h1-title"')).toBe(true);
    expect(html.split(SCENE_INTRO).length - 1).toBe(1);
  });

  it('[D1] sin cupo (ROLE): SCENE_INTRO_NO_QUOTA sin mención al cupo, y la frase de terceros se mantiene', () => {
    const roleView = sceneView({ actions: { canUpdate: false, canRegenerate: false, canUploadHouseholdPhoto: false, blockedReason: 'ROLE', retryAfterSeconds: null } });
    const html = renderToStaticMarkup(h(SceneBlockView, sceneProps(roleView)));
    expect(purposeOf(html)).toContain(SCENE_INTRO_NO_QUOTA);
    expect(html).not.toContain('dentro del cupo que ves abajo');
    expect(purposeOf(html)).toContain(SCENE_THIRD_PARTY_SENTENCE);
  });
});

describe('T2463 (b)(c) Historial/Archivos (REQ-UXC17-006)', () => {
  it('[D3] CON archivos también muestra la descripción arriba, con formatos y sin tamaño máximo; antes de la tarjeta «Archivos»', () => {
    const html = filesView();
    const purpose = purposeOf(html);
    expect(purpose).toContain(`>${MEDIA_PURPOSE_TITLE}</h3>`);
    expect(MEDIA_PURPOSE_TITLE).toBe('Para qué sirve Historial / archivos');
    expect(purpose).toContain(MEDIA_PURPOSE_BODY('Luna'));
    expect(MEDIA_PURPOSE_BODY('Luna')).toBe('Aquí guardas los archivos clínicos de Luna: resultados de exámenes, radiografías o fotos médicas de control. Así los tienes juntos cuando los necesites en una consulta.');
    expect(purpose).toContain(MEDIA_PURPOSE_FORMATS);
    expect(MEDIA_PURPOSE_FORMATS).toBe('Formatos permitidos: PDF, JPEG, PNG o WebP.');
    expect(purpose).not.toMatch(/\bMB\b|tamaño máximo|máximo de/i);
    expect(beforeCard(html, 'id="clinical-files-title"')).toBe(true);
    expect(html).toContain('hemograma.pdf');
  });

  it('[D3] SIN archivos: el vacío es solo «Aún no hay archivos clínicos.» y la explicación larga no se repite al final', () => {
    const html = filesView({ items: [], total: 0 });
    expect(MEDIA_EMPTY).toBe('Aún no hay archivos clínicos.');
    expect(html).toContain(`>${MEDIA_EMPTY}</p>`);
    expect(html).not.toContain('Guarda aquí resultados');
    expect(html.split('radiografías o fotos médicas de control').length - 1).toBe(1);
  });

  it('[REQ-UXC17-006] la frase de rol aparece solo si no puede subir ni borrar', () => {
    expect(filesView({ canUpload: false, canDelete: false })).toContain(MEDIA_PURPOSE_READER);
    expect(filesView({ canUpload: true, canDelete: false })).not.toContain(MEDIA_PURPOSE_READER);
    expect(filesView({ canUpload: false, canDelete: true })).not.toContain(MEDIA_PURPOSE_READER);
    expect(filesView({ petName: undefined })).toContain('de esta mascota');
  });
});

describe('T2463 (d) sin cambio visual del Modo cuidador y descripciones sin tooltips', () => {
  it('[D6] ninguna de las tres superficies pinta la descripción dentro de la tarjeta de trabajo (ni duplicada al final)', () => {
    for (const html of [renderToStaticMarkup(h(ShareLinksView, shareProps({}))), renderToStaticMarkup(h(SceneBlockView, sceneProps(sceneView()))), filesView()]) {
      expect((html.match(/-purpose-title"/g) ?? []).length).toBe(2); // aria-labelledby + id del h3
    }
  });
});
