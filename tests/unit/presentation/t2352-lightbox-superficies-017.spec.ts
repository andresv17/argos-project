import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { blobToDataUrl } from '../../../src/presentation/web/photo-thumbnail.ts';
import { LIGHTBOX_COPY, LIGHTBOX_SURFACES } from '../../../src/presentation/web/image-lightbox.ts';
import { ImageLightboxView } from '../../../src/presentation/web/components/ImageLightbox.tsx';
import { PhotoAlbumView, type PhotoAlbumViewProps } from '../../../src/presentation/web/components/PhotoAlbum.tsx';

/**
 * T2352 (Feature 017, Bloque E, GH #122; `/keymaker`): complementos de la implementacion del `ImageLightbox` que cierran H-E2 y H-E3 del acta de `/oracle` T2351 y la decision H-E7 de `/sati`
 * (`claude/sati-017-T2350-H-E7-decision-2026-12-01.md`). Sin DOM (H-17-E3): origen de cada superficie, copy del reintento automatico y forma SSR del boton del album.
 *
 * @implements REQ-MED17-001, EDGE-017-006, SC-017-007
 */
const WEB = 'src/presentation/web';
const src = (file: string): string => readFileSync(`${WEB}/${file}`, 'utf8');
const noop = (): void => undefined;

describe('T2352 H-E2: cada superficie amplia SU ruta propia o acceso ya existente (sin URL publica nueva)', () => {
  const source = (id: string): string => LIGHTBOX_SURFACES.find((s) => s.id === id)?.source ?? '';
  it.each([
    ['PET_PROFILE', 'avatarImagePath'],
    ['ACCOUNT_PROFILE', 'userAvatarImagePath'],
    ['ALBUM', 'getMediaAccess'],
    ['HOUSEHOLD', 'householdPhotoPath'],
    ['SCENE', 'sceneImagePath'],
    ['FILES', 'getMediaAccess'],
  ] as const)('[REQ-MED17-001][H-E2] %s declara su origen %s', (id, expected) => {
    expect(source(id)).toBe(expected);
  });

  it('[REQ-MED17-001][H-E2] los adoptantes pasan al lightbox exactamente ese origen: el hogar por householdPhotoPath, la escena por sceneImagePath, el album y Archivos por el acceso firmado', () => {
    // 020 (T2714, R20-01): la ruta propia se arma con householdThumbSrc (misma ruta, sobre householdPhotoPath).
    expect(src('components/HouseholdPhoto.tsx')).toMatch(/photoSrc=\{householdThumbSrc\(householdId, tag\)\}/);
    expect(src('household-photo-thumb.ts')).toMatch(/householdPhotoPath\(householdId, tag\)/);
    expect(src('components/HouseholdPhoto.tsx')).toMatch(/<ImageLightbox[\s\S]*?src=\{photoSrc\}/);
    expect(src('components/SceneBlock.tsx')).toMatch(/const src = view === null \? null : sceneImagePath\(scope, view\.imageTag\)/);
    expect(src('components/SceneBlock.tsx')).toMatch(/<ImageLightbox[\s\S]*?src=\{src\}/);
    expect(src('components/HomeSceneImage.tsx')).toMatch(/sceneImagePath\(\{ kind: 'HOUSEHOLD', householdId \}, view\.imageTag\)/);
    expect(src('components/HomeSceneImage.tsx')).toMatch(/<ImageLightbox[\s\S]*?src=\{src\}/);
    expect(src('components/PhotoAlbum.tsx')).toMatch(/onResolveUrl=\{async \(item\) => \(await api\.access\(petId, item\.id\)\)\.url\}/);
    expect(src('components/MediaPanel.tsx')).toMatch(/onResolveImage=\{async \(item\) => \(await api\.access\(petId, item\.id\)\)\.url\}/);
    expect(src('components/PetDashboard.tsx')).toMatch(/<ImageLightbox[\s\S]*?src=\{imagePath\}/);
    expect(src('pages/AccountPage.tsx')).toMatch(/<ImageLightbox[\s\S]*?src=\{imagePath\}/);
  });

  it('[REQ-MED17-001] ni el lightbox ni sus adoptantes crean blob: ni piden nada fuera del acceso o la ruta propia', () => {
    for (const file of ['components/ImageLightbox.tsx', 'image-lightbox.ts', 'components/PetAvatar.tsx', 'components/UserAvatar.tsx', 'components/HomeSceneImage.tsx', 'components/SceneBlock.tsx', 'components/PhotoAlbum.tsx']) {
      expect(src(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''), file).not.toMatch(/\bblob:|createObjectURL/);
    }
  });
});

describe('T2352 H-17-E2: la miniatura de la foto del hogar es data:, no blob: (la CSP img-src \'self\' data: bloquea blob:)', () => {
  it('[REQ-MED17-001][H-17-E2] HouseholdPhoto ya no crea ni revoca object URLs para la miniatura', () => {
    expect(src('components/HouseholdPhoto.tsx').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')).not.toMatch(/createObjectURL|revokeObjectURL|\bblob:/);
    // 020 (T2714, R20-01): la miniatura ya no es data: (no hay fetch del objeto); es la ruta propia por <img>, sin blob: ni object URLs.
    expect(src('components/HouseholdPhoto.tsx')).toMatch(/setThumbSrc\(householdThumbSrc\(householdId, tag\)\)/);
  });
  it('[REQ-MED17-001][H-17-E2] blobToDataUrl entrega el data: URI que lee el navegador y rechaza si la lectura falla', async () => {
    class OkReader {
      result: string | null = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsDataURL(): void {
        this.result = 'data:image/jpeg;base64,AAAA';
        this.onload?.();
      }
    }
    class FailReader extends OkReader {
      override readAsDataURL(): void {
        this.onerror?.();
      }
    }
    const g = globalThis as unknown as { FileReader?: unknown };
    const previous = g.FileReader;
    try {
      g.FileReader = OkReader;
      expect(await blobToDataUrl(new Blob(['x']))).toBe('data:image/jpeg;base64,AAAA');
      g.FileReader = FailReader;
      await expect(blobToDataUrl(new Blob(['x']))).rejects.toThrow('data-url');
    } finally {
      g.FileReader = previous;
    }
  });
});

describe('T2352 H-E3: copy del reintento automatico en la vista', () => {
  const render = (state: Record<string, unknown>): string =>
    renderToStaticMarkup(
      h(ImageLightboxView as never, { idPrefix: 'lb', state, title: 'Foto 1 de 3 de Luna', alt: 'Foto 1 de 3 de Luna', src: null, onClose: noop, onRetry: noop, onImageLoad: noop, onImageError: noop } as never),
    );
  it('[EDGE-017-006] en LOADING tras el primer fallo (autoRetried 1) el unico role="status" dice «Actualizando el acceso a la imagen…»', () => {
    const markup = render({ status: 'LOADING', attempt: 2, autoRetried: 1, error: null });
    expect(markup).toContain(LIGHTBOX_COPY.refreshing);
    expect(markup).not.toContain(LIGHTBOX_COPY.loading);
    expect((markup.match(/role="status"/g) ?? []).length).toBe(1);
  });
  it('[EDGE-017-006] en la primera carga (autoRetried 0) dice «Cargando imagen…» y no hay <img> sin origen', () => {
    const markup = render({ status: 'LOADING', attempt: 1, autoRetried: 0, error: null });
    expect(markup).toContain(LIGHTBOX_COPY.loading);
    expect(markup).not.toContain('<img');
  });
});

describe('T2352 H-E7: album con boton «Ampliar foto N de T de {mascota}» y alt descriptivo intacto', () => {
  const PET = '44444444-4444-4444-8444-444444444401';
  const items = Array.from({ length: 3 }, (_, i) => ({ id: `55555555-5555-4555-8555-5555555555${String(i + 1).padStart(2, '0')}`, petId: PET, kind: 'PHOTO', mime: 'image/jpeg', sizeBytes: 100, originalName: `foto-${i + 1}.jpg`, createdAt: '2026-11-17T10:00:00.000Z' }) as const);
  const markup = renderToStaticMarkup(
    h(PhotoAlbumView, {
      petName: 'Luna',
      items,
      urls: Object.fromEntries(items.map((i) => [i.id, `https://b.storage.googleapis.com/${i.id}?sig=1`])),
      page: 1,
      total: 3,
      status: 'READY',
      error: null,
      onPage: noop,
      onImageError: noop,
    } as PhotoAlbumViewProps),
  );
  it('[REQ-MED17-001][SC-017-007] cada foto va dentro de un boton con aria-label «Ampliar foto N de 3 de Luna» de al menos 48 px', () => {
    for (const n of [1, 2, 3]) {
      const button = new RegExp(`<button type="button" aria-label="Ampliar foto ${n} de 3 de Luna"[^>]*>`).exec(markup)?.[0] ?? '';
      expect(button, `foto ${n}`).toContain('min-h-12');
      expect(button).toContain('min-w-12');
    }
  });
  it('[H-E7] el img conserva su alt descriptivo con la fecha («Foto N de T de {mascota}, subida el …») y sigue lazy', () => {
    for (const n of [1, 2, 3]) expect(markup).toMatch(new RegExp(`<img [^>]*alt="Foto ${n} de 3 de Luna, subida el [^"]+"`));
    expect(markup).not.toContain('alt=""');
    for (const tag of markup.match(/<img [^>]*>/g) ?? []) expect(tag).toContain('loading="lazy"');
  });
});
