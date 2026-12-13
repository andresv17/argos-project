/* Prototipo del carné PNG 1080x1440 (rehecho 2026-12-11). Porta drawPetCard de pet-card-render.ts con la identidad del ADN de Superdesign.
   Cada color sale de un token de tailwind.config.ts (columna «origen» de cumplimiento-adn.md). Cero hex fuera de TOKENS. */
const TOKENS = {
  midnight: '#121623',   // colors.midnight
  forest: '#1F3D36',     // colors.forest
  hairline: '#E2E8F0',   // colors.hairline
  terracota: '#C4552D',  // colors.terracota (acento decorativo)
  lime: '#C5F35A',       // colors.lime
  text: '#14231F',       // colors['text-primary']
  muted: '#475569',      // colors['text-muted']
  white: '#ffffff',      // colors['surface-solid']
  terracotaSoft: '#D97757', // colors['terracota-soft']
  slate50: '#F8FAFC', // ADN: slate-50 (fondo frío)
};
const T = TOKENS;
const W = 1080, H = 1440, U = W / 100;
const DISPLAY = '"Tipi Display", Inter, sans-serif', BODY = 'Inter, ui-sans-serif, system-ui, sans-serif';
const SYMBOL = 'M60 26 L102 104 L18 104 Z M47 90 a13 9.5 0 1 0 26 0 a13 9.5 0 1 0 -26 0 Z M41.8 77 a4.2 4.2 0 1 0 8.4 0 a4.2 4.2 0 1 0 -8.4 0 Z M49.8 67 a4.2 4.2 0 1 0 8.4 0 a4.2 4.2 0 1 0 -8.4 0 Z M61.8 67 a4.2 4.2 0 1 0 8.4 0 a4.2 4.2 0 1 0 -8.4 0 Z M69.8 77 a4.2 4.2 0 1 0 8.4 0 a4.2 4.2 0 1 0 -8.4 0 Z';
const caps = (s) => s.toLocaleUpperCase('es');

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function wrap(ctx, text, max) {
  const lines = []; let cur = '';
  const push = () => { if (cur) lines.push(cur); cur = ''; };
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const cand = cur ? cur + ' ' + w : w;
    if (ctx.measureText(cand).width <= max) { cur = cand; continue; }
    push();
    if (ctx.measureText(w).width <= max) { cur = w; continue; }
    for (const c of [...w]) { if (cur && ctx.measureText(cur + c).width > max) push(); cur += c; }
  }
  push(); return lines.length ? lines : [''];
}
function fit(ctx, text, weight, fam, start, min, max) { let px = start; ctx.font = `${weight} ${px}px ${fam}`; while (px > min && ctx.measureText(text).width > max) { px -= 2; ctx.font = `${weight} ${px}px ${fam}`; } return px; }

/* Mascota de ejemplo dibujada con primitivas (no es una foto real). */
function drawPetStandIn(ctx, x, y, s, th) {
  ctx.fillStyle = T.hairline; ctx.fillRect(x, y, s, s);
  ctx.fillStyle = T.white; ctx.fillRect(x, y + s * 0.68, s, s * 0.32);
  ctx.fillStyle = th.body; ctx.beginPath(); ctx.ellipse(x + s / 2, y + s * 0.8, s * 0.28, s * 0.2, 0, 0, 7); ctx.fill();
  ctx.fillStyle = T.terracotaSoft; ctx.beginPath(); ctx.arc(x + s / 2, y + s * 0.5, s * 0.22, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + s * 0.31, y + s * 0.38); ctx.lineTo(x + s * 0.26, y + s * 0.18); ctx.lineTo(x + s * 0.44, y + s * 0.3); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + s * 0.69, y + s * 0.38); ctx.lineTo(x + s * 0.74, y + s * 0.18); ctx.lineTo(x + s * 0.56, y + s * 0.3); ctx.fill();
  ctx.fillStyle = T.midnight;
  ctx.beginPath(); ctx.arc(x + s * 0.42, y + s * 0.5, s * 0.03, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(x + s * 0.58, y + s * 0.5, s * 0.03, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + s / 2, y + s * 0.59, s * 0.06, s * 0.045, 0, 0, 7); ctx.fill();
}

/* QR decorativo NO escaneable (solo maqueta): 29x29. */
function fakeQr() {
  const n = 29, mods = []; let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const finder = (ox, oy) => { for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const edge = i === 0 || j === 0 || i === 6 || j === 6, core = i >= 2 && i <= 4 && j >= 2 && j <= 4; if (edge || core) mods.push([ox + i, oy + j]); } };
  finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const inF = (i < 8 && j < 8) || (i >= n - 8 && j < 8) || (i < 8 && j >= n - 8); if (!inF && rnd() > 0.52) mods.push([i, j]); }
  return { dim: n, modules: mods };
}

function drawCard(ctx, m, theme = 'a') {
  // A = familia midnight (cabecera sólida, acento terracota). B = familia forest (degradado hero, acento forest/lime). Cuerpo siempre blanco / slate-50.
  const th = theme === 'b' ? { grad: true, accent: T.forest, title: T.forest, body: T.forest, pillText: T.forest } : { grad: false, accent: T.terracota, title: T.midnight, body: T.midnight, pillText: T.midnight };
  const pad = 4 * U;
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  // Fondo frío (slate-50), sin crema, sin marco ni barras.
  ctx.fillStyle = T.slate50; ctx.fillRect(0, 0, W, H);

  // Cabecera: panel hero con degradado midnight -> forest a 135 grados (bg-hero-gradient) y sombra hero.
  const hx = pad, hy = pad, hw = W - 2 * pad, hh = 14 * U;
  ctx.save(); ctx.shadowColor = 'rgba(18,22,35,0.2)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 20;
  const g = ctx.createLinearGradient(hx, hy, hx + hw, hy + hh); g.addColorStop(0, T.midnight); g.addColorStop(1, th.grad ? T.forest : T.midnight);
  rr(ctx, hx, hy, hw, hh, 4 * U); ctx.fillStyle = g; ctx.fill(); ctx.restore();
  const sym = 8 * U, sx = hx + 3.5 * U, sy = hy + (hh - sym) / 2;
  ctx.save(); ctx.translate(sx, sy); ctx.scale(sym / 120, sym / 120); ctx.fillStyle = T.white; ctx.fill(new Path2D(SYMBOL), 'evenodd');
  ctx.strokeStyle = T.white; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke(new Path2D('M50 6 L61 30 M70 6 L59 30')); ctx.restore();
  ctx.fillStyle = T.white; ctx.font = `800 ${6.6 * U}px ${DISPLAY}`; ctx.fillText('Tipi', sx + sym + 2.4 * U, hy + hh / 2 + 2.3 * U);
  // Pastilla del tipo de carné: lime (vivo) o blanca (en memoria), texto de la paleta.
  ctx.font = `600 ${3.2 * U}px ${BODY}`;
  const kind = caps(m.kindLabel), kw = ctx.measureText(kind).width + 4.4 * U, kh = 6.4 * U, kx = hx + hw - 3.5 * U - kw, ky = hy + (hh - kh) / 2;
  rr(ctx, kx, ky, kw, kh, kh / 2); ctx.fillStyle = m.memorial ? T.white : T.lime; ctx.fill();
  ctx.fillStyle = m.memorial ? T.midnight : th.pillText; ctx.textAlign = 'center'; ctx.fillText(kind, kx + kw / 2, ky + kh / 2 + 1.15 * U); ctx.textAlign = 'left';

  // Tarjeta de identidad.
  const photo = 27 * U, cp = 3 * U, cy = hy + hh + 3 * U, ch = photo + 2 * cp;
  ctx.save(); ctx.shadowColor = 'rgba(15,23,42,0.1)'; ctx.shadowBlur = 32; ctx.shadowOffsetY = 8;
  rr(ctx, pad, cy, W - 2 * pad, ch, 4 * U); ctx.fillStyle = T.white; ctx.fill(); ctx.restore();
  rr(ctx, pad, cy, W - 2 * pad, ch, 4 * U); ctx.strokeStyle = T.hairline; ctx.lineWidth = 2; ctx.stroke();
  const px = pad + cp, py = cy + cp;
  ctx.save(); rr(ctx, px, py, photo, photo, 3 * U); ctx.clip();
  if (m.photo) drawPetStandIn(ctx, px, py, photo, th); else { ctx.fillStyle = T.hairline; ctx.fillRect(px, py, photo, photo); ctx.fillStyle = th.title; ctx.font = `800 ${16 * U}px ${DISPLAY}`; ctx.textAlign = 'center'; ctx.fillText(caps(m.name[0] || '?'), px + photo / 2, py + photo / 2 + 5.6 * U); ctx.textAlign = 'left'; }
  ctx.restore();
  rr(ctx, px, py, photo, photo, 3 * U); ctx.strokeStyle = T.hairline; ctx.lineWidth = 2; ctx.stroke();

  const tx = px + photo + 3.5 * U, tw = W - pad - cp - tx;
  const subLead = 4.1 * U * 1.3; ctx.font = `600 ${4.1 * U}px ${BODY}`;
  const sub = m.subtitle ? wrap(ctx, m.subtitle, tw) : [];
  const budget = photo - 4 * U - sub.length * subLead;
  let npx = m.nameFontPx, lines;
  for (;;) { ctx.font = `800 ${npx}px ${DISPLAY}`; lines = wrap(ctx, m.name, tw); if (lines.length * npx * 1.1 <= budget || npx - 2 < 20) break; npx -= 2; }
  let y = py; ctx.fillStyle = T.midnight;
  for (const l of lines) { y += npx * 1.1; ctx.fillText(l, tx, y - npx * 0.15); }
  y += 1.2 * U;
  ctx.fillStyle = T.muted; ctx.font = `600 ${4.1 * U}px ${BODY}`;
  for (const l of sub) { y += subLead; ctx.fillText(l, tx, y - 4.1 * U * 0.2); }
  // Acento terracota (decorativo): pastilla redondeada, no barra rígida.
  rr(ctx, tx, y + 2.2 * U, 6 * U, 1.1 * U, 0.55 * U); ctx.fillStyle = th.accent; ctx.fill();
  let cursor = cy + ch + 3 * U;

  // Mosaicos de datos: blancos, borde hairline, radio amplio.
  const gap = 2.6 * U, colW = (W - 2 * pad - gap) / 2, tileH = 13 * U;
  m.rows.forEach((row, i) => {
    const x = pad + (i % 2) * (colW + gap), top = cursor + Math.floor(i / 2) * (tileH + gap);
    rr(ctx, x, top, colW, tileH, 3 * U); ctx.fillStyle = T.white; ctx.fill(); ctx.strokeStyle = T.hairline; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = T.muted; ctx.font = `600 ${2.9 * U}px ${BODY}`; ctx.fillText(caps(row.label), x + 2.6 * U, top + 5.6 * U);
    ctx.fillStyle = T.midnight; const f = fit(ctx, row.value, 600, BODY, 4.3 * U, 2.6 * U, colW - 5.2 * U); ctx.fillText(row.value, x + 2.6 * U, top + tileH - 3 * U);
  });

  // Pie.
  const footY = H - 3.6 * U;
  ctx.fillStyle = T.muted; ctx.font = `600 ${3.3 * U}px ${BODY}`; ctx.fillText(m.footLeft, pad, footY);
  ctx.textAlign = 'right'; ctx.fillText(m.footRight, W - pad, footY); ctx.textAlign = 'left';

  // QR (solo vivo y con módulos): tarjeta blanca; módulos en midnight sobre blanco.
  if (m.qr) {
    const q = 22 * U, bp = 3 * U, bh = q + 2 * bp, by = footY - 3.3 * U - 2.4 * U - bh;
    ctx.save(); ctx.shadowColor = 'rgba(15,23,42,0.1)'; ctx.shadowBlur = 32; ctx.shadowOffsetY = 8; rr(ctx, pad, by, W - 2 * pad, bh, 4 * U); ctx.fillStyle = T.white; ctx.fill(); ctx.restore();
    rr(ctx, pad, by, W - 2 * pad, bh, 4 * U); ctx.strokeStyle = T.hairline; ctx.lineWidth = 2; ctx.stroke();
    const sc = Math.floor(q / m.qr.dim), dr = sc * m.qr.dim, qx = pad + bp + (q - dr) / 2, qy = by + bp + (q - dr) / 2;
    ctx.fillStyle = T.midnight; for (const [a, b] of m.qr.modules) ctx.fillRect(qx + a * sc, qy + b * sc, sc, sc);
    const qtx = pad + bp + q + 4 * U, qtw = W - pad - bp - qtx; let ty = by + bp + 3.5 * U;
    ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(qtx + 0.9 * U, ty + 0.2 * U, 0.9 * U, 0, 7); ctx.fill();
    ctx.fillStyle = th.title; ctx.font = `800 ${4.4 * U}px ${DISPLAY}`; ty += 2.2 * U; ctx.fillText(m.qr.title, qtx + 2.8 * U, ty + 0.6 * U);
    ctx.fillStyle = T.text; ctx.font = `400 ${3.8 * U}px ${BODY}`;
    for (const l of wrap(ctx, m.qr.text, qtw)) { ty += 3.8 * U * 1.4; ctx.fillText(l, qtx, ty); }
  }
}

const NAME_PX = (n) => { const l = [...n].length; return l > 28 ? 53 : l > 14 ? 67 : 89; };
const QR = fakeQr();
const mk = (o) => ({ memorial: false, footLeft: 'tipi.pet', footRight: 'Carné digital', ...o, nameFontPx: NAME_PX(o.name), kindLabel: o.memorial ? 'En memoria' : 'Carné de mascota', qr: o.qr ? { ...QR, title: 'Ficha de emergencia', text: `Si encuentras a ${[...o.name].length > 20 ? 'esta mascota' : o.name}, escanea el código` } : null });
const VARIANTS = {
  luna: mk({ name: 'Luna', subtitle: 'Perro · Criollo', photo: true, qr: true, rows: [{ label: 'Edad', value: '3 años y 4 meses' }, { label: 'Nació', value: '12 ago 2023' }, { label: 'Sexo', value: 'Hembra' }, { label: 'Microchip', value: '985 112 004 558 213' }] }),
  milo: mk({ name: 'Milo', subtitle: 'Gato · Mestizo', photo: false, qr: false, rows: [{ label: 'Edad', value: '1 año y 2 meses' }, { label: 'Sexo', value: 'Macho' }] }),
  largo: mk({ name: 'Sir Bartholomew Fernández de la Vega', subtitle: 'Perro · Pastor belga malinois', photo: true, qr: true, rows: [{ label: 'Edad', value: '7 años' }, { label: 'Nació', value: '1 mar 2019' }, { label: 'Sexo', value: 'Macho' }] }),
  memoria: mk({ name: 'Nube', subtitle: 'Conejo · Cabeza de león', photo: true, qr: false, memorial: true, rows: [{ label: 'Vivió', value: '6 años y 8 meses' }, { label: 'Sexo', value: 'Hembra' }] }),
};
window.ARGOS_PROTO = { VARIANTS, render(key, theme) { const c = document.createElement('canvas'); c.width = W; c.height = H; drawCard(c.getContext('2d'), VARIANTS[key], theme || document.body.dataset.theme || 'a'); return c.toDataURL('image/png'); } };
