import { describe, expect, it } from 'vitest';
import { carePhotoPurgeAfter, carePhotoScope, careUntilEndsAt, isWithinAttachWindow, sanitizeCareActionPhoto } from '../../src/domain/care/care-action-photo.ts';
import { careActionPhotoObjectKey, isMediaObjectKey, RECONCILED_PREFIXES, reconciliationAgeMinutes } from '../../src/domain/media/index.ts';
import { assertListPrefix } from '../../src/infrastructure/adapters/media-storage-guards.ts';
import { MultipartFormError, parseCarePhotoLinkForm } from '../../src/infrastructure/http/care-photo-multipart.ts';
import { CARE_PHOTO_DAILY_LIMIT, CARE_PHOTO_MULTIPART_ENVELOPE_BYTES, CARE_PHOTO_RETENTION_DAYS } from '../../src/domain/platform/feature-023-limits.ts';
import { PDF } from '../fixtures/media-harness.ts';
import { ILLEGIBLE_JPEG, SECRETS, bytesOf, contains, jpegWithExif, pngWithExif } from '../fixtures/orientation-images-020.ts';

/**
 * T3693/T3695/T3697 (023, Bloque I, [GH:#112]): dominio puro de la foto del cuidador (saneo sin recompresion, limites, regla de fin y ventana), clave de medios, lector multipart acotado y constantes.
 * @implements REQ-FOT23-002, REQ-FOT23-003, REQ-FOT23-004, REQ-FOT23-005, INV-023-006
 */
const PET = '11111111-1111-4111-8111-111111111111';
const OBJ = '22222222-2222-4222-8222-222222222222';

describe('saneo y limites (B1: el servidor NO recomprime)', () => {
  it('JPEG y PNG con EXIF/GPS salen sin metadatos y con la misma carga util de pixeles; WebP/otros ilegibles son 415', () => {
    for (const original of [jpegWithExif({ orientation: 6 }), pngWithExif({ orientation: 2 })]) {
      for (const secret of SECRETS) expect(contains(original, secret), secret).toBe(true);
      const verdict = sanitizeCareActionPhoto(original);
      expect(verdict.ok).toBe(true);
      if (verdict.ok) for (const secret of SECRETS) expect(contains(verdict.bytes, secret), secret).toBe(false);
    }
    for (const bad of [ILLEGIBLE_JPEG, PDF(), new Uint8Array(), pngWithExif({ animated: true })]) expect(sanitizeCareActionPhoto(bad)).toEqual({ ok: false, reason: 'UNSUPPORTED' });
  });

  it('mas de 2 MiB es TOO_LARGE (413) sin tocar la imagen; 2 MiB exactos pasan el peso (cae por tipo si no es imagen)', () => {
    expect(sanitizeCareActionPhoto(new Uint8Array(2_097_153))).toEqual({ ok: false, reason: 'TOO_LARGE' });
    expect(sanitizeCareActionPhoto(new Uint8Array(2_097_152))).toEqual({ ok: false, reason: 'UNSUPPORTED' });
  });

  it('resolucion 64..4096 px: un JPEG de 32x32 se rechaza (415)', () => {
    const tiny = bytesOf([0xff, 0xd8], [0xff, 0xc0, 0, 11, 8, 0, 32, 0, 32, 1, 1, 0x11, 0], [0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0], [0x12, 0x34], [0xff, 0xd9]);
    expect(sanitizeCareActionPhoto(tiny)).toEqual({ ok: false, reason: 'UNSUPPORTED' });
  });
});

describe('regla de fin y ventana (D23-12, B2, B4)', () => {
  const T = '2026-11-26T15:00:00.000Z';
  it('purgeAfter = menor entre creacion + 90 dias y los fines de acceso; nulos no limitan', () => {
    expect(CARE_PHOTO_RETENTION_DAYS).toBe(90);
    expect(carePhotoPurgeAfter(T, [])).toBe('2027-02-24T15:00:00.000Z');
    expect(carePhotoPurgeAfter(T, [null])).toBe('2027-02-24T15:00:00.000Z');
    expect(carePhotoPurgeAfter(T, ['2026-11-29T15:00:00.000Z', null])).toBe('2026-11-29T15:00:00.000Z');
    expect(carePhotoPurgeAfter(T, ['2028-01-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z'])).toBe('2026-12-01T00:00:00.000Z');
  });
  it('care_until es inclusivo: termina a las 00:00 de Bogota del dia siguiente', () => {
    expect(careUntilEndsAt('2026-11-27')).toBe('2026-11-28T05:00:00.000Z');
  });
  it('ventana de adjuntar = ventana de reversion (10 min, inclusiva)', () => {
    expect(isWithinAttachWindow(T, '2026-11-26T15:10:00.000Z')).toBe(true);
    expect(isWithinAttachWindow(T, '2026-11-26T15:10:00.001Z')).toBe(false);
  });
  it('ambito de la cuota y constantes (cuota 10, sobre 16 KiB; nunca literales en rutas)', () => {
    expect(carePhotoScope('ACCOUNT', 'abc')).toBe('user:abc');
    expect(carePhotoScope('LINK', 'abc')).toBe('link:abc');
    expect([CARE_PHOTO_DAILY_LIMIT, CARE_PHOTO_MULTIPART_ENVELOPE_BYTES]).toEqual([10, 16_384]);
  });
});

describe('clave de medios care/<petId>/photo/<objectId> (B3)', () => {
  it('es una clave valida, se concilia a los 15 min y su prefijo es listable; las variantes malformadas no', () => {
    const key = careActionPhotoObjectKey(PET, OBJ);
    expect(key).toBe(`care/${PET}/photo/${OBJ}`);
    expect(isMediaObjectKey(key)).toBe(true);
    expect(reconciliationAgeMinutes(key)).toBe(15);
    expect(RECONCILED_PREFIXES).toContain('care/');
    const listable = (prefix: string): boolean => {
      try {
        assertListPrefix(prefix);
        return true;
      } catch {
        return false;
      }
    };
    expect(['care/', `care/${PET}/`, `care/${PET}/photo/`].map(listable)).toEqual([true, true, true]);
    expect(listable(`care/${PET}/otra/`)).toBe(false);
    for (const bad of [`care/${PET}/files/${OBJ}`, `care/${PET}/photo/no-uuid`, `care/${PET}/photo/${OBJ}/x`, `care/x/photo/${OBJ}`]) expect(isMediaObjectKey(bad)).toBe(false);
    expect(() => careActionPhotoObjectKey('x', OBJ)).toThrow(RangeError);
  });
});

describe('lector multipart acotado de POST /care-links/photo', () => {
  const B = 'XB';
  const part = (name: string, value: string | Uint8Array, file = false): Uint8Array =>
    Buffer.concat([Buffer.from(`--${B}\r\nContent-Disposition: form-data; name="${name}"${file ? '; filename="f.jpg"' : ''}\r\n\r\n`), Buffer.from(value), Buffer.from('\r\n')]);
  const body = (...parts: Uint8Array[]): Uint8Array => Buffer.concat([...parts, Buffer.from(`--${B}--\r\n`)]);
  const ok = body(part('token', 'T'), part('actionId', 'A'), part('photo', new Uint8Array([1, 2, 3]), true));

  it('lee token, actionId y photo (en cualquier orden) y devuelve los bytes intactos', () => {
    expect(parseCarePhotoLinkForm(ok, B)).toEqual({ token: 'T', actionId: 'A', photo: new Uint8Array([1, 2, 3]) });
    const reordered = body(part('photo', new Uint8Array([9]), true), part('actionId', 'A'), part('token', 'T'));
    expect(parseCarePhotoLinkForm(reordered, B).photo).toEqual(new Uint8Array([9]));
  });

  it('campos extra, repetidos, faltantes, parte sin nombre, foto sin archivo, preambulo o cola: MultipartFormError (400)', () => {
    const cases: Uint8Array[] = [
      body(part('token', 'T'), part('actionId', 'A'), part('photo', 'x', true), part('extra', 'x')),
      body(part('token', 'T'), part('token', 'T'), part('photo', 'x', true)),
      body(part('token', 'T'), part('photo', 'x', true)),
      body(part('token', 'T'), part('actionId', 'A')),
      body(part('token', 'T'), part('actionId', 'A'), part('photo', 'x')), // photo sin filename
      body(part('token', 'T'), part('actionId', 'A', true), part('photo', 'x', true)), // texto con archivo
      Buffer.concat([Buffer.from('pre\r\n'), ok]),
      Buffer.concat([ok, Buffer.from('cola-extra')]),
      Buffer.from(Buffer.from(ok).toString('latin1').replace('name="actionId"', 'x="actionId"'), 'latin1'),
      Buffer.from(''),
    ];
    for (const c of cases) expect(() => parseCarePhotoLinkForm(c, B)).toThrow(MultipartFormError);
  });
});
