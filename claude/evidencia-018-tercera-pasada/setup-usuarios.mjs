// Preparación del entorno de la tercera pasada (127.0.0.1:3599, BD aislada en scratchpad). Nunca imprime cookies ni contraseñas.
import { readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
const S = process.argv[2];           // scratchpad
const PORT = 3599, BASE = `http://127.0.0.1:${PORT}`;
const DB = `${S}/tercera/argos-018-tercera.sqlite`;
const H = (cookie) => ({ 'Content-Type': 'application/json', Origin: BASE, 'X-Argos-Request': '1', ...(cookie ? { Cookie: cookie } : {}) });
const cookieOf = (res) => (res.headers.get('set-cookie') ?? '').split(';')[0];
async function login(username, password) {
  const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: H(), body: JSON.stringify({ username, password }) });
  return { status: r.status, cookie: cookieOf(r) };
}
const pw = readFileSync(`${S}/deep/.dast-pw`, 'utf8').trim();
const a = await login('dast-local-018', pw);
const userB = 'tercera-usr-b-018';
const pwB = randomBytes(12).toString('hex') + 'Aa1!';
const reg = await fetch(`${BASE}/api/auth/register`, { method: 'POST', headers: H(), body: JSON.stringify({ username: userB, displayName: 'Tercera B', password: pwB, confirmPassword: pwB, adultDeclaration: true }) });
const regBody = await reg.text(); let regDetail = null; try { regDetail = JSON.parse(regBody).detail ?? null; } catch {}
execFileSync('sqlite3', [DB, `update users set account_status='ACTIVE' where username='${userB}';`]);
const b = await login(userB, pwB);
writeFileSync(`${S}/tercera/cookie-a.txt`, a.cookie); chmodSync(`${S}/tercera/cookie-a.txt`, 0o600);
writeFileSync(`${S}/tercera/cookie-b.txt`, b.cookie); chmodSync(`${S}/tercera/cookie-b.txt`, 0o600);
const pets = {};
for (const [k, c] of [['A', a.cookie], ['B', b.cookie]]) {
  const r = await fetch(`${BASE}/api/pets`, { method: 'POST', headers: H(c), body: JSON.stringify({ name: `Mascota${k}`, species: 'CANINE', breed: 'Mestizo', birthDate: '2020-01-01', sex: 'FEMALE' }) });
  const t = await r.text();
  let id = null; try { id = JSON.parse(t).id ?? null; } catch {}
  pets[k] = { status: r.status, id, bodyHead: id ? undefined : t.slice(0, 200) };
}
writeFileSync(`${S}/tercera/pets.json`, JSON.stringify(pets));
console.log(JSON.stringify({ loginA: { status: a.status, cookie: a.cookie ? 'presente (no impresa)' : 'ausente' }, registerB: { status: reg.status, detail: regDetail }, loginB: { status: b.status, cookie: b.cookie ? 'presente (no impresa)' : 'ausente' }, pets }));
