// T2566: ¿las subidas con cuerpo detenido ocupan los slots de concurrencia? Solo 127.0.0.1:3299.
import http from 'node:http';
import { readFileSync } from 'node:fs';
const HOST = '127.0.0.1', PORT = 3299;
const cookie = readFileSync(process.argv[2], 'utf8').trim();
const path = '/api/pets/11111111-1111-4111-8111-111111111101/media';
const boundary = 'sentinelsb0undary';
const headers = (extra) => ({ Cookie: cookie, 'X-Argos-Request': '1', Origin: `http://${HOST}:${PORT}`, 'Content-Type': `multipart/form-data; boundary=${boundary}`, ...extra });
const stalled = [];
for (let i = 0; i < 4; i++) {
  const r = http.request({ host: HOST, port: PORT, method: 'POST', path, headers: headers({ 'Content-Length': String(5 * 1024 * 1024) }) });
  r.on('error', () => {}); r.on('response', (res) => res.resume());
  r.write(Buffer.alloc(1024, 0x41)); stalled.push(r);
}
await new Promise((z) => setTimeout(z, 3000));
// Subida legítima pequeña (cuerpo completo y bien formado).
const body = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.txt"\r\nContent-Type: text/plain\r\n\r\nhola\r\n--${boundary}--\r\n`;
const legit = await new Promise((resolve) => {
  const r = http.request({ host: HOST, port: PORT, method: 'POST', path, headers: headers({ 'Content-Length': String(Buffer.byteLength(body)) }) }, (res) => { let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => resolve({ status: res.statusCode, code: (() => { try { return JSON.parse(d).code; } catch { return undefined; } })() })); });
  r.on('error', (e) => resolve({ error: e.code || e.message })); r.end(body);
});
console.log(JSON.stringify({ variant: '4 cuerpos detenidos + 1 subida legitima', stalledSlots: 4, legit }));
stalled.forEach((r) => r.destroy());
