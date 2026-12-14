import http from 'node:http';
import { createRequire } from 'node:module';
const require = createRequire('/Users/andresvalejo/argos-wt-024/package.json');
const { chromium, firefox, webkit, devices } = require('playwright');
const P1 = 18761, P2 = 18762;
let mode = 'A';
const seen = [];
const app = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/cb') {
    res.setHeader('Set-Cookie', 'sess=1; HttpOnly; SameSite=Strict; Path=/');
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('Referrer-Policy', 'no-referrer');
    if (mode === 'A') { res.statusCode = 302; res.setHeader('Location', '/final'); return res.end(); }
    res.setHeader('Content-Type', 'text/html'); return res.end('<!doctype html><meta http-equiv="refresh" content="0;url=/final"><p>x</p>');
  }
  if (u.pathname === '/final') { seen.push(!!(req.headers.cookie || '').includes('sess=1')); res.setHeader('Content-Type', 'text/html'); return res.end('<p>final</p>'); }
  res.end('ok');
});
const google = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/redir') { res.statusCode = 302; res.setHeader('Location', `http://127.0.0.1:${P1}/cb?code=c&state=s`); return res.end(); }
  res.setHeader('Content-Type', 'text/html');
  res.end(`<a id=go href="http://127.0.0.1:${P1}/cb?code=c&state=s">go</a>`);
});
await new Promise(r => app.listen(P1, '127.0.0.1', r)); await new Promise(r => google.listen(P2, '127.0.0.1', r));
const targets = [['chromium', chromium, null], ['chromium-mobile(Pixel 7)', chromium, 'Pixel 7'], ['firefox', firefox, null], ['webkit', webkit, null], ['webkit-mobile(iPhone 14)', webkit, 'iPhone 14']];
const rows = [];
for (const [name, type, dev] of targets) {
  for (const m of ['A', 'B']) for (const via of ['click', 'google302']) {
    mode = m; seen.length = 0;
    const b = await type.launch(); const ctx = await b.newContext(dev ? devices[dev] : {}); const p = await ctx.newPage();
    try {
      await p.goto(`http://localhost:${P2}/`);
      if (via === 'click') { await p.click('#go'); } else { await p.goto(`http://localhost:${P2}/redir`); }
      await p.waitForURL(/\/final/, { timeout: 8000 });
      await new Promise(r => setTimeout(r, 300));
      rows.push(`${name} | opcion ${m === 'A' ? 'A (302)' : 'B (meta refresh)'} | via ${via} | cookie enviada en /final: ${seen.at(-1) ? 'SI' : 'NO'}`);
    } catch (e) { rows.push(`${name} | ${m} | ${via} | ERROR ${String(e.message).split('\n')[0]}`); }
    await b.close();
  }
}
console.log(rows.join('\n')); app.close(); google.close(); process.exit(0);
