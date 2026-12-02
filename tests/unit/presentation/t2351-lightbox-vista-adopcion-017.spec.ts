import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

/**
 * T2351 (Feature 017, Bloque E, GH #122; PRUEBAS ROJAS hasta T2352; `/keymaker`): forma SSR del `ImageLightbox` y su ADOPCION en las superficies de imagen (REQ-MED17-001, NFR-017-003, SC-017-007; criterios
 * L1, L5, L9, L12 y G3 del acta `claude/sati-017-T2350-2026-12-01.md`). H-17-E3: sin DOM en vitest; el abrir/cerrar real, el foco devuelto, `Escape` y el clic en el fondo son de T2355 (e2e).
 *
 * Contrato que fija esta prueba para T2352: `src/presentation/web/components/ImageLightbox.tsx` exporta `ImageLightboxView` (presentacional, SSR) con props `idPrefix`, `state` (de `lightboxReducer`), `title`, `alt`, `src`,
 * `caption?`, `pixelated?`, `onClose`, `onRetry`, `onImageLoad`, `onImageError` (los nombres de los manejadores no se fijan: en SSR no se ejecutan). Un `<dialog>` nativo, «Cerrar» primero en el DOM con `min-h-12 min-w-12`,
 * un unico `role="alert"` solo en ERROR, «Reintentar» solo en ERROR de tipo LOAD. Adopcion: cada superficie del mapa referencia `ImageLightbox`; `PetCards`, `AppShell` y `SharedSummary` NO (D-E1 = A, H-17-E5).
 * Entradas legitimas en verde HOY (guardas): tarjetas, encabezado y pagina publica sin lightbox; ningun otro `<dialog>`/`aria-modal` con `<img>` fuera del componente unico.
 *
 * @implements REQ-MED17-001, NFR-017-003, SC-017-007
 */
type Kind = 'LOAD' | 'GONE' | 'FORBIDDEN';
interface State { readonly status: 'CLOSED' | 'LOADING' | 'READY' | 'ERROR'; readonly attempt: number; readonly autoRetried: 0 | 1; readonly error: Kind | null }
interface ViewModule { ImageLightboxView(props: Record<string, unknown>): JSX.Element }

const COMPONENT = 'src/presentation/web/components/ImageLightbox.tsx';
const WEB = 'src/presentation/web';
const noop = (): void => undefined;
const state = (status: State['status'], error: Kind | null = null): State => ({ status, attempt: 1, autoRetried: 0, error });
async function render(s: State, extra: Record<string, unknown> = {}): Promise<string> {
  const mod = (await import(/* @vite-ignore */ `../../../${COMPONENT}`)) as ViewModule;
  return renderToStaticMarkup(
    h(mod.ImageLightboxView as never, { idPrefix: 'lb', state: s, title: 'Foto 1 de 3 de Luna', alt: 'Foto 1 de 3 de Luna, subida el 17 nov 2026', src: '/api/pets/p/avatar?v=1', onClose: noop, onRetry: noop, onImageLoad: noop, onImageError: noop, ...extra } as never),
  );
}
const countOf = (markup: string, re: RegExp): number => (markup.match(re) ?? []).length;
const src = (path: string): string => readFileSync(path, 'utf8');
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe('T2351 ImageLightboxView (SSR): estructura del acta §2.2 (L5, L9)', () => {
  it('[REQ-MED17-001] el componente unico existe y usa el <dialog> nativo con showModal (sin dependencia nueva)', () => {
    expect(existsSync(COMPONENT)).toBe(true);
    const source = src(COMPONENT);
    expect(source).toContain('showModal');
    expect(source).toMatch(/<dialog\b/);
  });

  it('[REQ-MED17-001][L5] <dialog> con aria-labelledby valido y «Cerrar» como PRIMER control, de al menos 48 px (min-h-12 min-w-12), con texto visible «Cerrar»', async () => {
    const markup = await render(state('READY'));
    expect(markup).toMatch(/<dialog\b/);
    const labelledBy = /aria-labelledby="([^"]+)"/.exec(markup)?.[1] ?? '';
    expect(labelledBy).not.toBe('');
    expect(markup).toContain(`id="${labelledBy}"`);
    const firstButton = /<button\b[^>]*>[\s\S]*?<\/button>/.exec(markup)?.[0] ?? '';
    expect(firstButton).toContain('min-h-12');
    expect(firstButton).toContain('min-w-12');
    expect(firstButton.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '')).toBe('Cerrar');
  });

  it('[L9] la imagen ampliada lleva el alt heredado (no vacio) y la leyenda visible con el titulo', async () => {
    const markup = await render(state('READY'));
    expect(markup).toContain('alt="Foto 1 de 3 de Luna, subida el 17 nov 2026"');
    expect(markup).not.toContain('alt=""');
    expect(markup).toMatch(/<figcaption[^>]*>Foto 1 de 3 de Luna/);
  });

  it('[REQ-IA11-001][L9] la escena conserva la etiqueta de IA en la leyenda y la imagen pixelada', async () => {
    const markup = await render(state('READY'), { caption: 'Imagen generada con inteligencia artificial', pixelated: true });
    expect(markup).toContain('Imagen generada con inteligencia artificial');
    expect(markup).toMatch(/image-rendering:\s*pixelated/);
  });
});

describe('T2351 ImageLightboxView (SSR): estados de carga y error (EDGE-017-006)', () => {
  it('[EDGE-017-006] LOADING: texto «Cargando imagen…», una sola region role="status" y ningun alert', async () => {
    const markup = await render(state('LOADING'));
    expect(markup).toContain('Cargando imagen…');
    expect(countOf(markup, /role="status"/g)).toBe(1);
    expect(markup).not.toContain('role="alert"');
  });

  it('[EDGE-017-006] ERROR de tipo LOAD: un unico role="alert" con el mensaje y el boton «Reintentar»', async () => {
    const markup = await render(state('ERROR', 'LOAD'));
    expect(countOf(markup, /role="alert"/g)).toBe(1);
    expect(markup).toContain('No pudimos cargar la imagen. Puede que el acceso haya caducado o que no haya conexión.');
    expect(markup).toMatch(/<button\b[^>]*>Reintentar<\/button>/);
  });

  it.each([
    ['GONE', 'Esta imagen ya no está disponible.'],
    ['FORBIDDEN', 'No tienes permiso para ver esta imagen.'],
  ] as const)('[EDGE-017-006] ERROR de tipo %s: mensaje y SIN «Reintentar» (no tiene sentido reintentar)', async (kind, text) => {
    const markup = await render(state('ERROR', kind));
    expect(countOf(markup, /role="alert"/g)).toBe(1);
    expect(markup).toContain(text);
    expect(markup).not.toContain('Reintentar');
  });

  it('[EDGE-017-006] READY: sin alert ni «Reintentar» (nunca una imagen rota silenciosa ni un error fantasma)', async () => {
    const markup = await render(state('READY'));
    expect(markup).not.toContain('role="alert"');
    expect(markup).not.toContain('Reintentar');
  });
});

describe('T2351 adopcion en las superficies de imagen (L1, SC-017-007, H-17-E5, H-17-E6)', () => {
  const ADOPTERS: readonly (readonly [string, string])[] = [
    ['ficha de mascota (S1)', 'components/PetDashboard.tsx'],
    ['foto de perfil de cuenta (S2)', 'pages/AccountPage.tsx'],
    ['album de mascota y de Tipi (S3)', 'components/PhotoAlbum.tsx'],
    ['«Ampliar» de la foto del hogar (S4)', 'components/HouseholdPhoto.tsx'],
    ['escena en Mascotas (S5)', 'components/SceneBlock.tsx'],
    ['escena en Hogar (S5)', 'components/HomeSceneImage.tsx'],
    ['imagenes de «Archivos» (S6)', 'components/MediaPanel.tsx'],
  ];
  it.each(ADOPTERS)('[SC-017-007][L1] %s abre el ImageLightbox unico', (_label, file) => {
    expect(src(`${WEB}/${file}`)).toMatch(/ImageLightbox/);
  });

  it('[H-17-E6] «Archivos»: el PDF conserva su visor (el lightbox solo se usa para imagenes)', () => {
    expect(src(`${WEB}/components/MediaPanel.tsx`)).toMatch(/opensInLightbox|application\/pdf/);
  });

  it('[H-17-E5][D-E1 = A] tarjetas de mascota, chip del encabezado y pagina publica NO llevan lightbox (anidar controles rompe 4.1.2)', () => {
    for (const file of ['components/PetCards.tsx', 'pages/AppShell.tsx', 'components/SharedSummary.tsx']) expect(src(`${WEB}/${file}`), file).not.toMatch(/ImageLightbox/);
  });

  it('[L1] no existe un segundo componente de lightbox: ningun <dialog>/aria-modal con <img> fuera de ImageLightbox', () => {
    const offenders = sourceFiles(WEB).filter((f) => !f.endsWith('ImageLightbox.tsx') && /(<dialog\b|aria-modal)/.test(src(f)) && /<img\b/.test(src(f)));
    expect(offenders).toEqual([]);
  });

  it('[S4] la foto del hogar ya no alterna una imagen en linea: desaparece «Reducir» (la ampliacion es el lightbox)', () => {
    const source = src(`${WEB}/components/HouseholdPhoto.tsx`);
    expect(source).not.toContain('Reducir');
  });

  it('[S3] el album ofrece el boton «Ampliar foto N de T de {mascota}» sobre cada imagen', () => {
    const source = src(`${WEB}/components/PhotoAlbum.tsx`);
    expect(source).toMatch(/lightboxTriggerLabel|Ampliar foto/);
  });
});
