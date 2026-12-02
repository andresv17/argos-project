// Tercera pasada Sentinels (018 Bloque B): verificación en vivo solo contra 127.0.0.1:3599 (BD aislada).
// Uso: node tercera-live.mjs <scratchpad> <timeout-login|timeout-media|slots>
// Las cookies se leen de ficheros 0600 del scratchpad y nunca se imprimen.
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
const HOST = '127.0.0.1', PORT = 3599;
const S = process.argv[2], mode = process.argv[3];
const cookieA = readFileSync(`${S}/tercera/cookie-a.txt`, 'utf8').trim();
const cookieB = readFileSync(`${S}/tercera/cookie-b.txt`, 'utf8').trim();
const pets = JSON.parse(readFileSync(`${S}/tercera/pets.json`, 'utf8'));
const petA = pets.A.id, petB = pets.B.id;
const ts = () => new Date().toISOString();
const base = (cookie, extra = {}) => ({ Cookie: cookie, 'X-Argos-Request': '1', Origin: `http://${HOST}:${PORT}`, ...extra });

// PNG 1x1 válido (cuerpo legítimo de la subida).
function png1x1() {
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td) >>> 0); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 0; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.from([0, 0]))), chunk('IEND', Buffer.alloc(0))]);
}

// Abre una petición con cuerpo declarado de `total` bytes, envía `sent` bytes y NO termina el cuerpo.
// Devuelve el registro de su respuesta y su cierre (medido desde el envío de cabeceras).
function stalled({ path, headers, total, sent = 1024, label, maxWaitMs = 75000 }) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const rec = { label, startedAt: ts(), response: null, responseAfterMs: null, closedAfterMs: null, error: null };
    const req = http.request({ host: HOST, port: PORT, method: 'POST', path, headers: { ...headers, 'Content-Length': String(total) } });
    req.on('response', (res) => { rec.response = { status: res.statusCode, code: null }; rec.responseAfterMs = Date.now() - t0; let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => { try { rec.response.code = JSON.parse(d).code ?? null; } catch {} }); });
    req.on('error', (e) => { rec.error = e.code || e.message; });
    req.on('close', () => { if (rec.closedAfterMs === null) rec.closedAfterMs = Date.now() - t0; resolve(rec); });
    req.write(Buffer.alloc(sent, 0x41));
    setTimeout(() => { if (rec.closedAfterMs === null) { rec.closedAfterMs = `sin cierre a ${maxWaitMs} ms`; req.destroy(); resolve(rec); } }, maxWaitMs);
    rec._req = req;
  });
}

function legit({ path, headers, body }) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const req = http.request({ host: HOST, port: PORT, method: 'POST', path, headers: { ...headers, 'Content-Length': String(body.length) } }, (res) => {
      let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => { let code = null; try { code = JSON.parse(d).code ?? null; } catch {} resolve({ status: res.statusCode, code, ms: Date.now() - t0 }); });
    });
    req.on('error', (e) => resolve({ error: e.code || e.message, ms: Date.now() - t0 }));
    req.end(body);
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { mode, host: '127.0.0.1', port: PORT, startedAt: ts() };

if (mode === 'timeout-login') {
  // Cuerpo JSON detenido en una ruta sin guarda de inactividad propia: aísla requestTimeout (app.ts:96-99).
  const r = await stalled({ label: 'cuerpo-detenido-login-json', path: '/api/auth/login', headers: base(cookieA, { 'Content-Type': 'application/json' }), total: 4096, sent: 1024, maxWaitMs: 80000 });
  out.requestTimeoutMsConfigured = 60000;
  out.result = { ...r, _req: undefined };
  out.expectedWindowMs = '60000 a 65000 (requestTimeout 60 s + desfase de connectionsCheckingInterval <= 5 s)';
}

if (mode === 'timeout-media') {
  // Mismo cuerpo detenido sobre subida de medios: la guarda de inactividad (10 s) debe cortar antes que requestTimeout.
  const r = await stalled({ label: 'cuerpo-detenido-media', path: `/api/pets/${petA}/media?kind=PHOTO`, headers: base(cookieA, { 'Content-Type': 'image/png', 'X-Argos-Filename': 'sentinel-t.png' }), total: 5 * 1024 * 1024, sent: 1024, maxWaitMs: 80000 });
  out.result = { ...r, _req: undefined };
}

if (mode === 'slots') {
  const path = `/api/pets/${petA}/media?kind=PHOTO`;
  const hA = base(cookieA, { 'Content-Type': 'image/png', 'X-Argos-Filename': 'sentinel-a.png' });
  // Cuatro cuerpos detenidos del usuario A (cupo por usuario = 2 de 4).
  const held = [];
  for (let i = 0; i < 4; i++) held.push(stalled({ label: `A-detenida-${i + 1}`, path, headers: hA, total: 5 * 1024 * 1024, sent: 1024, maxWaitMs: 40000 }));
  await sleep(1500);
  // Subida legítima del usuario B mientras las de A siguen retenidas.
  const bodyB = png1x1();
  out.legitB_while_A_held = await legit({ path: `/api/pets/${petB}/media?kind=PHOTO`, headers: base(cookieB, { 'Content-Type': 'image/png', 'X-Argos-Filename': 'sentinel-b.png' }), body: bodyB });
  // Cuerpo legítimo de A con cupo agotado: debe rechazarse con 429 (control negativo).
  out.legitA_while_A_held = await legit({ path, headers: hA, body: bodyB });
  // Espera a los cortes de las cuatro retenidas (idle 10 s por cuerpo parado).
  const closed = await Promise.all(held);
  out.heldRecords = closed.map(({ _req, ...c }) => c);
  // Tras el corte, el cupo de A debe estar libre: subida legítima de A y de B.
  out.legitA_after_release = await legit({ path, headers: hA, body: bodyB });
  out.legitB_after_release = await legit({ path: `/api/pets/${petB}/media?kind=PHOTO`, headers: base(cookieB, { 'Content-Type': 'image/png', 'X-Argos-Filename': 'sentinel-b2.png' }), body: bodyB });
}

out.finishedAt = ts();
console.log(JSON.stringify(out, null, 2));
