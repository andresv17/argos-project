import { Writable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import type { EmergencyServices } from '../../../src/application/use-cases/use-case-support.ts';
import { validateEmergencyCardPublicViewV20 } from '../../../src/generated/v42/index.ts';
import { cloudLoggerOptions } from '../../../src/infrastructure/http/cloud-logging.ts';
import { ARGOS, canonicalState } from '../../fixtures/application-harness.ts';
import { WEBKIT_CANVAS_JPEG } from '../../fixtures/avatar-navegadores-reales-011.ts';
import { SECRETS as EXIF_SECRETS, contains as containsText, jpegWithExif } from '../../fixtures/orientation-images-020.ts';
import { readOrientation } from '../../../src/domain/images/sanitize-keeping-orientation.ts';
import { SequentialEntropy } from '../../fixtures/emergency-012.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../../fixtures/media-harness.ts';
import { createApi, type Api } from './api-harness.ts';

/**
 * T2755 (020, Bloque B, `[GH:#134]`; `/keymaker`): backend de la foto publica de la ficha QR. `GET /api/emergency/{token}/photo` y `photoUrl` en la vista (contrato `emergency-photo.openapi.yaml` APPROVED).
 * Foto = SOLO la principal (avatar) y saneada al leer (sin EXIF/GPS, falla cerrada); mismo 404 uniforme que la ficha ante cualquier otra causa; HEAD, OPTIONS, barra final y otras subrutas siguen en 404;
 * mismo contador por IP (2 aciertos por visita con foto); el token no se registra. La vista sigue sin campos del duenio.
 *
 * @implements REQ-QRF20-002, INV-020-003, EDGE-020-001, EDGE-020-002, NFR-020-004, SC-012-125, SC-012-126
 */
let api: Api;
afterEach(async () => api.close());

const NC = { contract: false } as const;
const NOW = '2026-11-26T15:00:00.000Z';
const PET = ARGOS.id;
const NOTICE = '0.1.0';
const AVATAR_OBJECT = '77777777-7777-4777-8777-777777777702';
const ALBUM_OBJECT = '77777777-7777-4777-8777-777777777703';
const config: EmergencyServices = {
  phoneHmacKey: 'phone-hmac-key-A-0123456789abcdef0123456789',
  publicBaseUrl: 'https://argos.example',
  noticeVersion: NOTICE,
  noticeEffectiveAt: '2026-11-01T00:00:00.000Z',
  entropy: new SequentialEntropy(),
};
const ON = { consentAccepted: true, noticeVersion: NOTICE };
const ascii = (value: string): number[] => [...new TextEncoder().encode(value)];
const segment = (marker: number, payload: number[]): number[] => [0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 255, ...payload];

/** JPEG real de WebKit con un APP1 Exif que lleva etiquetas GPS ficticias justo tras el SOI. */
function jpegWithGps(): Uint8Array {
  const exif = segment(0xe1, [...ascii('Exif\0\0'), ...ascii('GPSLatitudeRef=N;GPSLatitude=4.7110;GPSLongitude=-74.0721;Make=Argos;')]);
  const body = WEBKIT_CANVAS_JPEG.slice(2);
  return Uint8Array.from([0xff, 0xd8, ...exif, ...body]);
}
const contains = (bytes: Uint8Array, text: string): boolean => Buffer.from(bytes).includes(Buffer.from(text, 'latin1'));

interface Fixture {
  readonly token: string;
  readonly andres: string;
  readonly storage: ControlledStorage;
}

async function activated(options: { avatar?: Uint8Array | null; logger?: import('fastify').FastifyServerOptions['logger'] } = {}): Promise<Fixture> {
  const storage = new ControlledStorage(() => new Date(NOW));
  api = await createApi(canonicalState(), { emergency: { ...config, entropy: new SequentialEntropy() }, media: { storage, limits: DEFAULT_LIMITS }, ...(options.logger === undefined ? {} : { logger: options.logger }) });
  api.clock.setClock(NOW.slice(0, 10), NOW);
  const andres = await api.login('andres');
  await api.call('PUT', `/api/pets/${PET}/critical-allergies`, { cookie: andres, body: { criticalAllergies: ['Penicilina'] }, ...NC });
  const issued = await api.call('POST', `/api/pets/${PET}/emergency-card/activate`, { cookie: andres, body: ON, ...NC });
  const token = (issued.json as { token: string }).token;
  const avatar = options.avatar === undefined ? jpegWithGps() : options.avatar;
  if (avatar !== null) await setAvatar(storage, avatar, 'image/jpeg');
  return { token, andres, storage };
}

async function setAvatar(storage: ControlledStorage, bytes: Uint8Array, mime: string): Promise<void> {
  await storage.put(`pets/${PET}/avatar/${AVATAR_OBJECT}`, bytes, mime);
  await api.deps.uow.runInTransaction((r) => r.pets.replaceAvatar(PET, AVATAR_OBJECT, null));
}

const get = (url: string, ip?: string) => api.app.inject({ method: 'GET', url, ...(ip === undefined ? {} : { remoteAddress: ip }) });
const referenceNotFound = async (): Promise<{ status: number; body: string }> => {
  const res = await get('/api/emergency/nada');
  return { status: res.statusCode, body: res.body };
};

describe('T2755 vista publica: photoUrl [REQ-QRF20-002, EDGE-020-001]', () => {
  it('[REQ-QRF20-002] con foto principal: photoUrl relativa al token y la vista sigue sin campos del duenio', async () => {
    const { token } = await activated();
    const res = await get(`/api/emergency/${token}`);
    expect(res.statusCode).toBe(200);
    const view = res.json() as Record<string, unknown>;
    expect(Object.keys(view).sort()).toEqual(['contactPhones', 'criticalAllergies', 'petName', 'photoUrl']);
    expect(view['photoUrl']).toBe(`/api/emergency/${token}/photo`);
    expect(String(view['photoUrl'])).toMatch(/^\/api\/emergency\/[A-Za-z0-9_-]{43}\/photo$/);
    // Esquema cerrado del contrato APPROVED (additionalProperties: false): cualquier campo extra del duenio lo rompe.
    expect(validateEmergencyCardPublicViewV20(view)).toBe(true);
    expect(validateEmergencyCardPublicViewV20({ ...view, ownerUserId: 'x' })).toBe(false);
    expect(res.body).not.toMatch(/ownerUserId|userId|email|username|displayName|petId|avatar|hasPhoto/i);
    expect(res.body).not.toContain(PET);
  });
  it('[EDGE-020-001] sin foto principal: photoUrl es null (sin marco ni imagen)', async () => {
    const { token } = await activated({ avatar: null });
    const view = (await get(`/api/emergency/${token}`)).json();
    expect((view as { photoUrl: unknown }).photoUrl).toBeNull();
    expect(validateEmergencyCardPublicViewV20(view)).toBe(true);
  });
  it('[INV-020-003] una foto solo del album NO cuenta: photoUrl null y la ruta de la foto da 404', async () => {
    const { token, storage } = await activated({ avatar: null });
    await storage.put(`pets/${PET}/photos/${ALBUM_OBJECT}`, jpegWithGps(), 'image/jpeg');
    expect(((await get(`/api/emergency/${token}`)).json() as { photoUrl: unknown }).photoUrl).toBeNull();
    const photo = await get(`/api/emergency/${token}/photo`);
    expect([photo.statusCode, photo.body]).toEqual([(await referenceNotFound()).status, (await referenceNotFound()).body]);
  });
});

describe('T2755 GET /api/emergency/{token}/photo [INV-020-003]', () => {
  it('[INV-020-003][T2903] una foto legada (original con GPS, serie y orientación 6) se sirve SIN metadatos pero CON la orientación 6', async () => {
    const original = jpegWithExif({ orientation: 6 });
    for (const secret of EXIF_SECRETS) expect(containsText(original, secret), secret).toBe(true);
    const { token } = await activated({ avatar: original });
    const res = await get(`/api/emergency/${token}/photo`);
    expect(res.statusCode).toBe(200);
    const out = new Uint8Array(res.rawPayload);
    for (const secret of EXIF_SECRETS) expect(containsText(out, secret), secret).toBe(false);
    expect(readOrientation('image/jpeg', out)).toBe(6);
  });
  it('[INV-020-003][NFR-020-004] 200 con la foto principal SIN EXIF/GPS, tipo por firma y cabeceras cerradas', async () => {
    const original = jpegWithGps();
    expect(contains(original, 'GPSLatitude')).toBe(true);
    const { token } = await activated({ avatar: original });
    const res = await get(`/api/emergency/${token}/photo`);
    expect(res.statusCode).toBe(200);
    const out = new Uint8Array(res.rawPayload);
    expect(out.length).toBeGreaterThan(100);
    expect([out[0], out[1]]).toEqual([0xff, 0xd8]);
    for (const needle of ['GPSLatitude', 'GPSLongitude', 'Exif', 'Make=Argos']) expect(contains(out, needle), needle).toBe(false);
    expect(res.headers['content-type']).toBe('image/jpeg');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBe("default-src 'none'");
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['content-disposition']).toBe('inline');
    expect(String(res.headers['x-robots-tag'])).toContain('noindex');
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(Object.keys(res.headers).filter((h) => h.startsWith('access-control-'))).toEqual([]);
    expect(res.body).not.toContain(PET);
  });
  it('[INV-020-003] el tipo sale de la firma de los bytes, no del contentType almacenado (PNG guardado como image/jpeg)', async () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, ...ascii('IHDR'), 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0, 0x90, 0x77, 0x53, 0xde, 0, 0, 0, 0x0c, ...ascii('IDAT'), 8, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0, 0, 3, 1, 1, 0, 0x18, 0xdd, 0x8d, 0xb0, 0, 0, 0, 0, ...ascii('IEND'), 0xae, 0x42, 0x60, 0x82]);
    const { token } = await activated({ avatar: png });
    const res = await get(`/api/emergency/${token}/photo`);
    expect([res.statusCode, res.headers['content-type']]).toEqual([200, 'image/png']);
  });
  it('[INV-020-003] falla cerrada: bytes que no se pueden sanear, SVG o tipos no permitidos dan el 404 uniforme y NUNCA se sirve el original', async () => {
    const reference = await (async () => {
      await activated({ avatar: null });
      return referenceNotFound();
    })();
    await api.close();
    const broken = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x20, ...ascii('Exif\0\0GPSLatitude=4.7;truncado')]);
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const pdf = Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, ...new Array<number>(64).fill(0x41)]);
    for (const bytes of [broken, svg, pdf, new Uint8Array(0)]) {
      const { token } = await activated({ avatar: bytes });
      const res = await get(`/api/emergency/${token}/photo`);
      expect([res.statusCode, res.body]).toEqual([reference.status, reference.body]);
      expect(res.headers['content-type']).toContain('application/problem+json');
      await api.close();
    }
  });
  it('[INV-020-003] objeto ausente o almacenamiento caido: el mismo 404 (nunca 500)', async () => {
    const { token, storage } = await activated();
    const reference = await referenceNotFound();
    storage.down = true;
    const down = await get(`/api/emergency/${token}/photo`);
    expect([down.statusCode, down.body]).toEqual([reference.status, reference.body]);
    storage.down = false;
    await storage.delete(`pets/${PET}/avatar/${AVATAR_OBJECT}`);
    const missing = await get(`/api/emergency/${token}/photo`);
    expect([missing.statusCode, missing.body]).toEqual([reference.status, reference.body]);
  });
  it('[EDGE-020-002] se elimina la foto mientras alguien la ve: la siguiente peticion da el 404 uniforme', async () => {
    const { token, andres } = await activated();
    expect((await get(`/api/emergency/${token}/photo`)).statusCode).toBe(200);
    const del = await api.call('DELETE', `/api/pets/${PET}/avatar`, { cookie: andres, ...NC });
    expect(del.status).toBe(204);
    const reference = await referenceNotFound();
    const after = await get(`/api/emergency/${token}/photo`);
    expect([after.statusCode, after.body]).toEqual([reference.status, reference.body]);
    expect(((await get(`/api/emergency/${token}`)).json() as { photoUrl: unknown }).photoUrl).toBeNull();
  });
  it('[INV-020-003] misma guarda que la ficha: token inexistente, mal formado, regenerado y ficha desactivada dan el MISMO 404 (cuerpo y cabeceras)', async () => {
    const { token, andres } = await activated();
    const reference = await get('/api/emergency/nada');
    const headerSet = (res: { headers: Record<string, unknown> }) => JSON.stringify(Object.entries(res.headers).filter(([k]) => !['date', 'content-length'].includes(k)).sort());
    const regenerated = await api.call('POST', `/api/pets/${PET}/emergency-card/regenerate`, { cookie: andres, body: ON, ...NC });
    const fresh = (regenerated.json as { token: string }).token;
    for (const bad of ['nada', token.slice(0, 42), `${token}x`, 'a'.repeat(200), '%00', token]) {
      const res = await get(`/api/emergency/${bad}/photo`);
      expect([res.statusCode, res.body], bad).toEqual([404, reference.body]);
      expect(headerSet(res), bad).toBe(headerSet(reference));
      expect(res.body).not.toContain(bad === '%00' ? 'zzzz' : token);
    }
    expect((await get(`/api/emergency/${fresh}/photo`)).statusCode).toBe(200);
    await api.call('POST', `/api/pets/${PET}/emergency-card/deactivate`, { cookie: andres, ...NC });
    const off = await get(`/api/emergency/${fresh}/photo`);
    expect([off.statusCode, off.body]).toEqual([404, reference.body]);
  });
  it('[SC-012-126] solo se admite el segmento literal photo: HEAD, OPTIONS, POST, barra final, mayusculas y otras subrutas siguen en el 404 uniforme', async () => {
    const { token } = await activated();
    const reference = await get('/api/emergency/nada');
    for (const [method, url] of [
      ['HEAD', `/api/emergency/${token}/photo`],
      ['OPTIONS', `/api/emergency/${token}/photo`],
      ['POST', `/api/emergency/${token}/photo`],
      ['DELETE', `/api/emergency/${token}/photo`],
      ['GET', `/api/emergency/${token}/photo/`],
      ['GET', `/api/emergency/${token}/photo/x`],
      ['GET', `/api/emergency/${token}/PHOTO`],
      ['GET', `/api/emergency/${token}/photos`],
      ['GET', `/api/emergency/${token}/foto`],
      ['GET', `/api/emergency/${token}/`],
      ['GET', `/api/emergency/${token}//photo`],
      ['GET', `/api/emergency//photo`],
      ['GET', `/api/emergency/photo`],
      ['GET', `/api/emergency/${token}/photo%2Fx`],
      ['GET', `/api/emergency/${token}/%70hoto/`],
    ] as const) {
      const res = await api.app.inject({ method, url });
      expect(res.statusCode, `${method} ${url}`).toBe(404);
      if (method !== 'HEAD') expect(res.body, `${method} ${url}`).toBe(reference.body);
      expect(res.headers['content-type'] ?? '', `${method} ${url}`).not.toMatch(/^image\//);
    }
  });
  it('[NFR-020-004] mismo contador por IP: la visita con foto gasta 2 aciertos (ficha + foto) y a la 31.ª peticion da 429 uniforme con Retry-After', async () => {
    const { token } = await activated();
    const ip = '203.0.113.77';
    for (let i = 0; i < 15; i += 1) {
      expect((await get(`/api/emergency/${token}`, ip)).statusCode, `visita ${i} ficha`).toBe(200);
      expect((await get(`/api/emergency/${token}/photo`, ip)).statusCode, `visita ${i} foto`).toBe(200);
    }
    const limited = await get(`/api/emergency/${token}/photo`, ip);
    expect(limited.statusCode).toBe(429);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    expect(JSON.parse(limited.body)).toMatchObject({ code: 'ERR-RATE-LIMITED', instance: '/emergency' });
    expect(limited.body).not.toContain(token);
    expect((await get(`/api/emergency/${token}/photo`, '203.0.113.78')).statusCode).toBe(200);
  });
  it('[INV-020-003] ningun registro contiene el token completo ni la URL de la foto, ni en 200, 404 ni 429', async () => {
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk: Buffer, _encoding, done) {
        lines.push(chunk.toString('utf8'));
        done();
      },
    });
    const { token } = await activated({ logger: { ...cloudLoggerOptions({ databaseUrl: undefined }), stream } });
    for (const suffix of ['/photo', '/photo/', '/photo/x', '/foto']) await get(`/api/emergency/${token}${suffix}`);
    await get(`/api/emergency/${token}`);
    for (let i = 0; i < 35; i += 1) await get(`/api/emergency/${token}/photo`, '203.0.113.90');
    const dump = lines.join('\n');
    expect(dump.length).toBeGreaterThan(0);
    expect(dump).not.toContain(token);
    expect(dump).not.toContain(token.slice(0, 20));
    expect(dump).not.toContain('GPSLatitude');
    expect(api.dump()).not.toContain(token);
  });
});
