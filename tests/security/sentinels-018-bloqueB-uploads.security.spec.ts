/**
 * Sentinels 018 Bloque B (T2550 y T2566; Agente /sentinels): uploads de medios y avatar. SOLO local (API en memoria,
 * almacenamiento controlado, sin red). Vectores: MIME por firma (no por Content-Type ni extensión), contenido
 * disfrazado (HTML/SVG/ejecutables con cabecera de imagen), polyglot, nombre de archivo hostil, tamaño por encima del
 * tope (413), y concurrencia de subidas (ERR-RATE-LIMITED por instancia). Un fallo es un HALLAZGO con evidencia.
 *
 * @implements REQ-SEC18-006, EDGE-018-011, REQ-ARC-001, REQ-ARC-003, REQ-AVA-001
 */
import { afterEach, describe, expect, it } from 'vitest';
import { ControlledStorage, DEFAULT_LIMITS, JPEG, PNG, text } from '../fixtures/media-harness.ts';
import { NEW_PET } from '../integration/api/api-fixtures.ts';
import { createApi, problemOf, type Api } from './exploits/security-harness.ts';

const LIMITS = DEFAULT_LIMITS;
const MiB = 1024 * 1024;
let api: Api | undefined;
afterEach(async () => {
  await api?.close();
  api = undefined;
});

const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
};

async function setup(): Promise<{ readonly cookie: string; readonly petId: string }> {
  api = await createApi(undefined, { media: { storage: new ControlledStorage(() => new Date('2026-11-05T12:00:00.000Z')), limits: LIMITS } });
  const cookie = await api.login('andres');
  const petId = (await api.call('POST', '/api/pets', { cookie, body: { ...NEW_PET, name: 'Upload 018' } })).json as { id: string };
  return { cookie, petId: petId.id };
}

const upload = (cookie: string, petId: string, kind: 'PHOTO' | 'FILE', bytes: Uint8Array, filename: string, contentType = 'application/octet-stream') =>
  api!.call('POST', `/api/pets/${petId}/media?kind=${kind}`, { cookie, raw: bytes, headers: { 'content-type': contentType, 'x-argos-filename': encodeURIComponent(filename) }, contract: false });

const HTML = text('<!doctype html><html><script>fetch("/api/auth/me")</script></html>');
const SVG = text('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>');
const ELF = new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const PE = new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0]);
const PHP = text('<?php system($_GET["c"]); ?>');

describe('B6 uploads (T2550): MIME por firma, nunca por cabecera ni extensión', () => {
  const cases: Array<[string, Uint8Array, string]> = [
    ['HTML con cabecera image/jpeg', HTML, 'foto.jpg'],
    ['SVG con onload', SVG, 'logo.png'],
    ['ELF ejecutable', ELF, 'bin.jpg'],
    ['PE ejecutable', PE, 'setup.png'],
    ['PHP', PHP, 'shell.jpg'],
  ];
  for (const [label, bytes, name] of cases) {
    it(`PHOTO rechaza ${label}`, async () => {
      const { cookie, petId } = await setup();
      const r = await upload(cookie, petId, 'PHOTO', bytes, name, 'image/jpeg');
      expect(r.status, `${label} no debe guardarse como foto`).toBeGreaterThanOrEqual(400);
      expect(r.status).toBeLessThan(500);
    });
  }

  it('PHOTO con PNG válido y cola HTML (polyglot): debe guardarse como image/png, nunca text/html', async () => {
    const { cookie, petId } = await setup();
    const r = await upload(cookie, petId, 'PHOTO', concat(PNG(64), HTML), 'polyglot.png', 'text/html');
    const mime = (r.json as { mime?: string } | undefined)?.mime;
    console.info('[sentinels-018 T2550 polyglot] status:', r.status, 'mime:', mime ?? '-');
    if (r.status === 201) expect(mime).toBe('image/png');
    else expect(r.status).toBeGreaterThanOrEqual(400);
  });

  it('FILE con HTML disfrazado de PDF o .txt: el tipo lo decide la firma y text/html nunca se acepta', async () => {
    const { cookie, petId } = await setup();
    const r = await upload(cookie, petId, 'FILE', HTML, 'informe.pdf', 'application/pdf');
    const mime = (r.json as { mime?: string } | undefined)?.mime;
    console.info('[sentinels-018 T2550 FILE html] status:', r.status, 'mime:', mime ?? '-', 'cuerpo:', r.text.slice(0, 120));
    expect(mime).not.toBe('text/html');
    expect(mime).not.toBe('image/svg+xml');
  });

  it('nombre de archivo hostil (ruta, CRLF, HTML) se sanea y no aparece tal cual en la respuesta', async () => {
    const { cookie, petId } = await setup();
    const hostile = '../../etc/passwd\r\nSet-Cookie: x=1<img src=x onerror=alert(1)>.jpg';
    const r = await api!.call('POST', `/api/pets/${petId}/media?kind=PHOTO`, { cookie, raw: JPEG(64), headers: { 'content-type': 'image/jpeg', 'x-argos-filename': encodeURIComponent(hostile) }, contract: false });
    console.info('[sentinels-018 T2550 nombre] status:', r.status, 'cuerpo:', r.text.slice(0, 200));
    if (r.status === 201) {
      expect(r.text).not.toContain('../');
      expect(r.text).not.toContain('<img');
      expect(r.headers['set-cookie']).toBeUndefined();
    }
  });

  it('Content-Type de multipart/form-data no cambia la decisión: PNG crudo sigue por firma', async () => {
    const { cookie, petId } = await setup();
    const r = await upload(cookie, petId, 'PHOTO', PNG(64), 'ok.png', 'multipart/form-data; boundary=x');
    expect(r.status).toBe(201);
    expect((r.json as { mime?: string }).mime).toBe('image/png');
  });
});

describe('B6 tamaño (T2550/T2566): tope por encima de ARGOS_MEDIA_MAX_BYTES y avatar', () => {
  it('[REQ-SEC18-006] 10 MiB + 1 byte en PHOTO responde 413 (bodyLimit)', async () => {
    const { cookie, petId } = await setup();
    const big = concat(PNG(64), new Uint8Array(LIMITS.maxBytes));
    const r = await upload(cookie, petId, 'PHOTO', big, 'grande.png', 'image/png');
    console.info('[sentinels-018 T2550 tamaño] status:', r.status, problemOf(r)?.code ?? '-');
    expect(r.status).toBe(413);
  });

  it('avatar por encima de 2 MiB responde 413 (021 N)', async () => {
    const { cookie, petId } = await setup();
    const r = await api!.call('PUT', `/api/pets/${petId}/avatar`, { cookie, raw: concat(JPEG(64), new Uint8Array(2 * 1024 * 1024)), headers: { 'content-type': 'image/jpeg' }, contract: false });
    console.info('[sentinels-018 T2550 avatar] status:', r.status);
    expect(r.status).toBe(413);
  });
});

describe('T2566 concurrencia de subidas (EDGE-018-011)', () => {
  it('[EDGE-018-011] 8 subidas de 10 MiB simultáneas: como máximo ARGOS_MEDIA_MAX_CONCURRENT_UPLOADS entran, el resto 429 o 413', async () => {
    const { cookie, petId } = await setup();
    const body = concat(PNG(64), new Uint8Array(LIMITS.maxBytes - 64));
    const before = process.memoryUsage().rss;
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => upload(cookie, petId, 'PHOTO', body, `c${i}.png`, 'image/png')));
    const after = process.memoryUsage().rss;
    const dist: Record<string, number> = {};
    for (const r of results) dist[String(r.status)] = (dist[String(r.status)] ?? 0) + 1;
    console.info('[sentinels-018 T2566] distribución:', JSON.stringify(dist), 'RSS delta MiB:', Math.round((after - before) / MiB));
    expect(results.every((r) => r.status === 201 || r.status === 429 || r.status === 413)).toBe(true);
    expect(results.filter((r) => r.status === 201).length).toBeLessThanOrEqual(LIMITS.maxConcurrentUploads);
  });
});
