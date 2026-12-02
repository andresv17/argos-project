/**
 * Sentinels 018 Bloque B, segunda pasada (T2550, Agente /sentinels): multipart de disputas de chip (`POST /api/chip-disputes`).
 * Complementa `tests/integration/api/chip-routes-012.api.spec.ts` (411, 413, 422 de forma, 6 archivos, EICAR, 429 por usuario)
 * con los vectores que no estaban probados: firmas disfrazadas en disputa, tope por archivo (`media.limits.maxBytes`),
 * tope de píxeles (16 MP), separador de límite dentro del contenido, cabeceras de parte excesivas, `microchipId` fuera de rango,
 * parte de archivo sin `filename`, origen ajeno (403 antes de leer, sin consumir cupo), aislamiento del contador por usuario
 * y tope por IP (30 al día) repartido entre cuatro cuentas.
 * Control positivo: un PNG válido 8x8 recibe 202 `{ status: 'RECEIVED' }`. Un fallo es un HALLAZGO con evidencia: no se corrige src/.
 *
 * @implements REQ-CHP12-003, REQ-CHP12-004, REQ-CHP12-008, REQ-SEC18-006, EDGE-018-011, INV-CHP12-003
 */
import { deflateSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { DeterministicMalwareScannerAdapter } from '../../src/infrastructure/adapters/deterministic-malware-scanner.adapter.ts';
import { ADMIN_EMAIL, ADMIN_EMAIL_2, adminKit, type AdminKit } from '../fixtures/admin-fixtures.ts';
import { canonicalState } from '../fixtures/application-harness.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../fixtures/media-harness.ts';
import { NEW_PET } from '../integration/api/api-fixtures.ts';
import { createApi, problemOf, type Api } from './exploits/security-harness.ts';

const CHIP = '985112345678901';
const NOW = '2026-11-05T12:00:00.000Z';
const BOUNDARY = 'argosboundary7MA4YWxk';
const MULTIPART = { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` };
const NC = { contract: false } as const;
const MiB = 1024 * 1024;
const PER_USER_PER_DAY = 10;
const PER_IP_PER_DAY = 30;

let api: Api | undefined;
let kit: AdminKit | undefined;
afterEach(async () => {
  await api?.close();
  api = undefined;
  kit = undefined;
});

/** Instancia limpia (contadores a cero) con el antimalware determinista y el almacenamiento controlado. */
async function setup(): Promise<void> {
  kit = adminKit([ADMIN_EMAIL, ADMIN_EMAIL_2]);
  api = await createApi(canonicalState(), { admin: kit.admin, media: { storage: new ControlledStorage(() => new Date(NOW)), limits: DEFAULT_LIMITS } });
  (api.deps as unknown as { malwareScanner: unknown }).malwareScanner = new DeterministicMalwareScannerAdapter();
  await api.call('POST', '/api/pets', { cookie: await api.login('andres'), body: { ...NEW_PET, name: 'Disputa 018 T2550' } });
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff;
  for (const x of bytes) crc = crcTable[(crc ^ x) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Uint8Array): Buffer => {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), Buffer.from(data)]);
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), 8 + data.length);
  return out;
};
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** PNG válido en escala de grises de `width` x `height` (datos de imagen reales solo si son pequeños). */
function png(width = 8, height = 8): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  const rows = Buffer.concat(Array.from({ length: height }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(width)])));
  return Buffer.concat([PNG_SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

type Part = { name: string; value?: string; file?: Uint8Array; type?: string; filename?: string | null; rawHeader?: string };

/** Cuerpo multipart. `filename: null` omite el nombre de archivo (parte de archivo mal formada). */
function form(parts: Part[], preamble = '', epilogue = ''): Buffer {
  const out: Buffer[] = [Buffer.from(preamble)];
  for (const part of parts) {
    out.push(Buffer.from(`--${BOUNDARY}\r\n`));
    if (part.rawHeader !== undefined) out.push(Buffer.from(`${part.rawHeader}\r\n\r\n`));
    else if (part.file === undefined) out.push(Buffer.from(`Content-Disposition: form-data; name="${part.name}"\r\n\r\n${part.value ?? ''}\r\n`));
    else {
      const filename = part.filename === null ? '' : `; filename="${part.filename ?? 'x'}"`;
      out.push(Buffer.from(`Content-Disposition: form-data; name="${part.name}"${filename}\r\nContent-Type: ${part.type ?? 'image/png'}\r\n\r\n`), Buffer.from(part.file), Buffer.from('\r\n'));
    }
  }
  out.push(Buffer.from(`--${BOUNDARY}--\r\n${epilogue}`));
  return Buffer.concat(out);
}

const evidence = (file: Uint8Array, type = 'image/png'): Part => ({ name: 'evidence', file, type, filename: 'prueba.png' });
const text = (s: string) => Buffer.from(s, 'latin1');

/** Envío de disputa como `cookie`, con cabeceras opcionales. Usa el mismo camino HTTP real (Fastify inject). */
const open = (cookie: string, body: Buffer, headers: Record<string, string> = MULTIPART) => api!.call('POST', '/api/chip-disputes', { cookie, raw: body, headers, ...NC });

describe('B6 multipart de disputas (T2550): contrato y vectores no cubiertos por chip-routes-012', () => {
  it('control positivo: PNG válido 8x8 con microchipId recibe 202 RECEIVED sin cabecera de error', async () => {
    await setup();
    const andres = await api!.login('andres');
    const r = await open(andres, form([{ name: 'microchipId', value: CHIP }, evidence(png())]));
    console.info('[sentinels-018 T2550 control] PNG válido ->', r.status, r.text.slice(0, 120));
    expect(r.status).toBe(202);
    expect(r.json).toEqual({ status: 'RECEIVED' });
  });

  it('firmas disfrazadas de imagen (HTML, SVG con onload, ELF, PE, PHP, PDF con JavaScript) no se aceptan como evidencia', async () => {
    await setup();
    const andres = await api!.login('andres');
    const disguised: Array<[string, Uint8Array]> = [
      ['HTML con cabecera de PNG', text('<!doctype html><script>fetch("/api/auth/me")</script>')],
      ['SVG con onload', text('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>')],
      ['ELF ejecutable', new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0])],
      ['PE ejecutable', new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0])],
      ['PHP', text('<?php system($_GET["c"]); ?>')],
      ['PDF con JavaScript', text('%PDF-1.4\n1 0 obj << /OpenAction 2 0 R >> endobj\n2 0 obj << /S /JavaScript /JS (app.alert(1)) >> endobj\n%%EOF')],
    ];
    const leaks: string[] = [];
    for (const [label, bytes] of disguised) {
      const r = await open(andres, form([{ name: 'microchipId', value: CHIP }, evidence(bytes)]));
      if (r.status !== 422) leaks.push(`${label} -> ${r.status} ${problemOf(r)?.code ?? '-'}`);
    }
    console.info('[sentinels-018 T2550 firmas] no aceptadas:', disguised.length - leaks.length, '/', disguised.length);
    expect(leaks, 'ninguna firma disfrazada debe aceptarse como evidencia').toEqual([]);
  });

  it('Content-Type declarado distinto de la firma (PNG declarado como JPEG) → 422', async () => {
    await setup();
    const andres = await api!.login('andres');
    const r = await open(andres, form([{ name: 'microchipId', value: CHIP }, evidence(png(), 'image/jpeg')]));
    expect(r.status).toBe(422);
  });

  it('archivo por encima de media.limits.maxBytes (10 MiB + 1) dentro de un cuerpo < 15 MiB → 413 ERR-MEDIA-TOO-LARGE, nunca 202', async () => {
    await setup();
    const andres = await api!.login('andres');
    const big = new Uint8Array(DEFAULT_LIMITS.maxBytes + 1);
    big.set(PNG_SIGNATURE, 0);
    const body = form([{ name: 'microchipId', value: CHIP }, evidence(big)]);
    expect(body.length).toBeLessThan(15 * MiB);
    const r = await open(andres, body);
    console.info('[sentinels-018 T2550 tope archivo] 10 MiB+1 ->', r.status, problemOf(r)?.code ?? '-');
    expect([r.status, problemOf(r)?.code]).toEqual([413, 'ERR-MEDIA-TOO-LARGE']);
  });

  it('imagen de 5000x4000 (20 MP, por encima de 16 MP) se rechaza por cabecera → 422, nunca 202', async () => {
    await setup();
    const andres = await api!.login('andres');
    const r = await open(andres, form([{ name: 'microchipId', value: CHIP }, evidence(png(5000, 4000))]));
    console.info('[sentinels-018 T2550 píxeles] 5000x4000 ->', r.status, problemOf(r)?.code ?? '-');
    expect(r.status).toBe(422);
  });

  it('separador de límite dentro del contenido de un archivo no crea una parte nueva que se acepte', async () => {
    await setup();
    const andres = await api!.login('andres');
    const smuggled = Buffer.concat([png(), text(`\r\n--${BOUNDARY}\r\nContent-Disposition: form-data; name="microchipId"\r\n\r\n${'999999999999999'}\r\n`)]);
    const r = await open(andres, form([{ name: 'microchipId', value: CHIP }, evidence(smuggled)]));
    expect(r.status).toBe(422);
  });

  it('cabecera de parte por encima de 2 KiB, microchipId de 65 bytes, parte sin filename, preámbulo y datos tras el cierre → 422', async () => {
    await setup();
    const andres = await api!.login('andres');
    const cases: Array<[string, Buffer]> = [
      ['cabecera de parte > 2 KiB', form([{ name: 'microchipId', value: CHIP }, { name: 'evidence', rawHeader: `Content-Disposition: form-data; name="evidence"; filename="${'a'.repeat(2100)}.png"\r\nContent-Type: image/png`, file: png() }])],
      ['microchipId de 65 bytes', form([{ name: 'microchipId', value: 'A'.repeat(65) }, evidence(png())])],
      ['archivo sin filename', form([{ name: 'microchipId', value: CHIP }, { name: 'evidence', file: png(), type: 'image/png', filename: null }])],
      ['preámbulo antes del primer delimitador', form([{ name: 'microchipId', value: CHIP }, evidence(png())], 'PREAMBULO ')],
      ['datos tras el delimitador de cierre', form([{ name: 'microchipId', value: CHIP }, evidence(png())], '', 'EXTRA')],
    ];
    const accepted: string[] = [];
    for (const [label, body] of cases) {
      const r = await open(andres, body);
      if (r.status !== 422) accepted.push(`${label} -> ${r.status} ${problemOf(r)?.code ?? '-'}`);
    }
    expect(accepted, 'forma mal formada debe ser 422 uniforme').toEqual([]);
  });

  it('origen ajeno se rechaza con 403 ERR-AUTH-CSRF-REJECTED antes de leer, y no consume el cupo multipart', async () => {
    await setup();
    const andres = await api!.login('andres');
    const foreign = await open(andres, form([{ name: 'microchipId', value: CHIP }, evidence(png())]), { ...MULTIPART, origin: 'https://atacante.example' });
    expect(foreign.status).toBe(403);
    expect(problemOf(foreign)?.code).toBe('ERR-AUTH-CSRF-REJECTED');
    // El rechazo por origen no cuenta: los diez envíos propios siguen siendo 202 o 422, y el undécimo es 429.
    const statuses: number[] = [];
    for (let i = 0; i < PER_USER_PER_DAY + 1; i += 1) statuses.push((await open(andres, form([{ name: 'microchipId', value: CHIP }]))).status);
    expect(statuses.slice(0, PER_USER_PER_DAY).every((s) => s === 422)).toBe(true);
    expect(statuses[PER_USER_PER_DAY]).toBe(429);
  });

  it('el cupo multipart es por usuario: agotado en andres, maria.v conserva el suyo', async () => {
    await setup();
    const andres = await api!.login('andres');
    const maria = await api!.login('maria.v');
    for (let i = 0; i < PER_USER_PER_DAY; i += 1) await open(andres, form([{ name: 'microchipId', value: CHIP }]));
    const blocked = await open(andres, form([{ name: 'microchipId', value: CHIP }]));
    const other = await open(maria, form([{ name: 'microchipId', value: CHIP }]));
    expect([blocked.status, other.status]).toEqual([429, 422]);
  });

  it('tope por IP (30 al día): cuatro cuentas desde la misma IP agotan 30 envíos y el 31.º recibe 429', async () => {
    await setup();
    const users = ['andres', 'maria.v', 'lucia.r', 'carlos_88'];
    const cookies = await Promise.all(users.map((u) => api!.login(u)));
    const statuses: number[] = [];
    for (let i = 0; i < PER_IP_PER_DAY + 1; i += 1) {
      const cookie = cookies[Math.floor(i / PER_USER_PER_DAY) % cookies.length]!;
      statuses.push((await open(cookie, form([{ name: 'microchipId', value: CHIP }]))).status);
    }
    console.info('[sentinels-018 T2550 tope IP] estados:', statuses.join(','));
    expect(statuses.slice(0, PER_IP_PER_DAY).every((s) => s === 422)).toBe(true);
    expect(statuses[PER_IP_PER_DAY]).toBe(429);
  });
});
