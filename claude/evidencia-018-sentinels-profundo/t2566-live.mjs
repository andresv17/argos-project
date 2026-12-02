// T2566 variantes en vivo (127.0.0.1:3299 solo). Cookie leída de fichero; nunca impresa.
import http from 'node:http';
import { readFileSync } from 'node:fs';
const HOST = '127.0.0.1', PORT = 3299;
const cookie = readFileSync(process.argv[2], 'utf8').trim();
const path = '/api/pets/11111111-1111-4111-8111-111111111101/media';
const boundary = 'sentinelsb0undary';
const head = (extra) => ({ Cookie: cookie, 'X-Argos-Request': '1', Origin: `http://${HOST}:${PORT}`, 'Content-Type': `multipart/form-data; boundary=${boundary}`, ...extra });

// (1) chunked sin Content-Length, 11 MiB (tope 10 MiB + 1 en PHOTO): debe cortar con 413 antes de leer todo.
function chunked() {
  return new Promise((resolve) => {
    const total = 11 * 1024 * 1024, piece = Buffer.alloc(64 * 1024, 0x41);
    let sent = 0; const t0 = Date.now();
    const req = http.request({ host: HOST, port: PORT, method: 'POST', path, headers: head({ 'Transfer-Encoding': 'chunked' }) });
    let status = null; let done = false;
    const finish = (extra) => { if (done) return; done = true; resolve({ variant: 'chunked-11MiB-sin-content-length', status, bytesSentBeforeResponse: sent, ms: Date.now() - t0, ...extra }); };
    req.on('response', (res) => { status = res.statusCode; res.resume(); res.on('end', () => finish({ closedByServer: true })); });
    req.on('error', (e) => finish({ error: e.code || e.message }));
    const pump = () => {
      while (sent < total) {
        if (done) return;
        const ok = req.write(piece); sent += piece.length;
        if (!ok) { req.once('drain', pump); return; }
      }
      req.end();
    };
    pump();
    setTimeout(() => finish({ timeout30s: true }), 30000);
  });
}

// (2) cuerpo que no termina: Content-Length de 5 MiB, se envían 1 KiB y se espera al cierre del servidor (máx. 70 s).
function stalled() {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const req = http.request({ host: HOST, port: PORT, method: 'POST', path, headers: head({ 'Content-Length': String(5 * 1024 * 1024) }) });
    let status = null;
    req.on('response', (res) => { status = res.statusCode; res.resume(); });
    req.on('close', () => resolve({ variant: 'cuerpo-detenido-content-length-5MiB', status, closedAfterMs: Date.now() - t0 }));
    req.on('error', (e) => resolve({ variant: 'cuerpo-detenido-content-length-5MiB', status, error: e.code || e.message, closedAfterMs: Date.now() - t0 }));
    req.write(Buffer.alloc(1024, 0x41));
    setTimeout(() => { if (status === null) { resolve({ variant: 'cuerpo-detenido-content-length-5MiB', status: null, closedAfterMs: '>70000 (sin cierre)' }); req.destroy(); } }, 70000);
  });
}

const which = process.argv[3];
const out = which === 'chunked' ? await chunked() : await stalled();
console.log(JSON.stringify(out));
