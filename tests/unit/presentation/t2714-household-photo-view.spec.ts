/**
 * T2714 (020, Bloque A): regresion de «Ver foto del hogar» (causa raiz en claude/diag-020-T2713-foto-hogar.md). Con la CSP de produccion (`connect-src` hereda `default-src 'self'`)
 * un `fetch` que sigue el 302 hacia `<bucket>.storage.googleapis.com` se bloquea y la UI mostraba «Ocurrio un error inesperado». La miniatura debe cargarse como `<img>` por la
 * ruta propia (regida por `img-src`, que si admite el bucket), sin `fetch` del objeto.
 *
 * @implements REQ-UXM20-003
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HouseholdPhotoView, type HouseholdPhotoViewProps } from '../../../src/presentation/web/components/HouseholdPhoto.tsx';
import { buildContentSecurityPolicy } from '../../../src/infrastructure/http/plugins/security-headers.ts';
import { householdThumbFailureMessage, householdThumbSrc } from '../../../src/presentation/web/household-photo-thumb.ts';
import { createSceneApi, SceneApiError } from '../../../src/presentation/web/scene-api.ts';
import { HOUSEHOLD_ID } from './escena-fixtures.ts';

const noop = (): void => undefined;
const props = (over: Partial<HouseholdPhotoViewProps>): HouseholdPhotoViewProps => ({
  idPrefix: 'h1', photoState: 'PRESENT', photoSrc: '/x', thumbState: 'IDLE', thumbSrc: null, canUpload: true, chosenName: null, uploading: false, confirmDelete: false, error: null,
  onShowPhoto: noop, onChoose: noop, onUpload: noop, onAskDelete: noop, onConfirmDelete: noop, onCancelDelete: noop, ...over,
});

describe('T2714 «Ver foto del hogar» sin fetch cruzado de origen [REQ-UXM20-003]', () => {
  it('[REQ-UXM20-003] la CSP de produccion admite el bucket solo en img-src: un fetch cruzado queda fuera de connect-src', () => {
    const csp = buildContentSecurityPolicy('argos-media.storage.googleapis.com');
    expect(csp).toContain("img-src 'self' data: https://argos-media.storage.googleapis.com");
    expect(csp).not.toContain('connect-src');
    expect(csp).toContain("default-src 'self'");
  });
  it('[REQ-UXM20-003] reproduccion: el fetch que sigue el 302 y la CSP bloquea sale como ERR-INTERNAL-UNEXPECTED (causa del mensaje visto por Neo)', async () => {
    const blocked = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    const error = await createSceneApi(blocked).getHouseholdPhotoBlob(HOUSEHOLD_ID).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SceneApiError);
    expect((error as SceneApiError).code).toBe('ERR-INTERNAL-UNEXPECTED');
  });
  it('[REQ-UXM20-003] la miniatura usa la ruta propia, con version si existe, y nunca una URL externa', () => {
    expect(householdThumbSrc(HOUSEHOLD_ID, null)).toBe(`/api/households/${HOUSEHOLD_ID}/photo`);
    expect(householdThumbSrc(HOUSEHOLD_ID, 'tag-1')).toBe(`/api/households/${HOUSEHOLD_ID}/photo?v=tag-1`);
  });
  it('[REQ-UXM20-003] el contenedor ya no descarga el objeto con fetch (getHouseholdPhotoBlob) para pintar la miniatura', () => {
    const src = readFileSync('src/presentation/web/components/HouseholdPhoto.tsx', 'utf8');
    expect(src).not.toContain('getHouseholdPhotoBlob');
    expect(src).toContain('householdThumbSrc(');
  });
  it('[REQ-UXM20-003] la vista pinta la miniatura acotada y avisa si la imagen falla al cargar (onThumbError)', () => {
    const html = renderToStaticMarkup(h(HouseholdPhotoView, props({ thumbState: 'READY', thumbSrc: `/api/households/${HOUSEHOLD_ID}/photo`, onThumbError: noop })));
    expect(html).toContain(`src="/api/households/${HOUSEHOLD_ID}/photo"`);
    expect(html).toContain('max-width:96px');
    expect(readFileSync('src/presentation/web/components/HouseholdPhoto.tsx', 'utf8')).toContain('onError={onThumbError}');
  });
});

describe('T2713 (opcion b) foto del hogar ausente del almacenamiento de desarrollo [REQ-UXM20-003]', () => {
  it('[REQ-UXM20-003] en desarrollo, si la miniatura no carga (404 de /__dev/media sin code), el mensaje es claro y no el generico', () => {
    const msg = householdThumbFailureMessage(true);
    expect(msg).toBe('La foto ya no está disponible en el almacenamiento de desarrollo. Vuelve a subirla.');
    expect(msg).not.toContain('error inesperado');
  });
  it('[REQ-UXM20-003] fuera de desarrollo no hay mensaje propio (se conserva el generico de produccion)', () => {
    expect(householdThumbFailureMessage(false)).toBeNull();
  });
  it('[REQ-UXM20-003] el contenedor usa el mensaje de desarrollo al fallar la miniatura', () => {
    const src = readFileSync('src/presentation/web/components/HouseholdPhoto.tsx', 'utf8');
    expect(src).toContain('householdThumbFailureMessage(');
  });
});
