/**
 * T2681 + T2682 (019, Keymaker): responsividad (320/768/1024/1280) y accesibilidad (axe-core WCAG 2.1 A/AA, foco visible, prefers-reduced-motion)
 * sobre las pantallas redisenadas, web y /admin. Local, Google simulado, puertos aislados (user sim 3500/5500, admin sim 3600/5600).
 * Ejecutar: E2E_API_PORT=3400 E2E_WEB_PORT=5400 npx tsx claude/evidencia-019-oracle-axe/responsive-a11y.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, type BrowserContext, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { apiPost } from '../../tests/e2e/visual/e2e-support.ts';
import { ADMIN_EMAIL, ADMIN_SIM_WEB_URL, startAdminGoogleSim } from '../../tests/e2e/admin/admin-google-sim-support.ts';

const R = 'claude/evidencia-019-oracle-axe/responsive';
const A = 'claude/evidencia-019-oracle-axe/a11y';
mkdirSync(R, { recursive: true });
mkdirSync(A, { recursive: true });
const WIDTHS = [320, 768, 1024, 1280] as const;
const rlog: string[] = [`## Responsividad 320/768/1024/1280 (${process.env['MODE'] ?? 'web'})`];
const alog: string[] = [`## axe-core WCAG 2.1 A/AA a 320 y 1280 + foco visible + reduced-motion (${process.env['MODE'] ?? 'web'})`];
const rl = (s: string): void => { rlog.push(s); console.log(s); };
const al = (s: string): void => { alog.push(s); console.log(s); };

interface Screen { name: string; ctx: BrowserContext; go: (p: Page) => Promise<void>; }

const METRICS = (): { overflow: number; offenders: string[]; clipped: string[]; headings: string[] } => {
  const vw = document.documentElement.clientWidth;
  const offenders: string[] = [];
  const clipped: string[] = [];
  const desc = (e: Element): string => `${e.tagName.toLowerCase()}.${String((e as HTMLElement).className).split(/\s+/).slice(0, 3).join('.')}`;
  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (r.right > vw + 1 || r.left < -1) {
      let a = el.parentElement; let isClipped = false;
      while (a && a !== document.body) { if (getComputedStyle(a).overflowX !== 'visible') { isClipped = true; break; } a = a.parentElement; }
      if (!isClipped && !(cs.position === 'absolute' && r.width <= 2)) offenders.push(desc(el));
    }
    if ((cs.overflowX === 'hidden' || cs.overflowX === 'clip') && el.scrollWidth > el.clientWidth + 1 && cs.textOverflow !== 'ellipsis' && (el.textContent ?? '').trim() !== '' && el.clientWidth > 0 && r.width > 2 && r.height > 2) clipped.push(desc(el));
  }
  const headings = Array.from(document.querySelectorAll('h1,h2,h3')).filter((h) => h.getBoundingClientRect().width > 2 && (h.scrollWidth > h.clientWidth + 1 || h.getBoundingClientRect().right > vw + 1)).map((h) => `${h.tagName}:${(h.textContent ?? '').trim().slice(0, 30)}`);
  return { overflow: document.documentElement.scrollWidth - vw, offenders: offenders.slice(0, 5), clipped: clipped.slice(0, 5), headings };
};

const FOCUS_CHECK = async (page: Page): Promise<{ checked: number; bad: string[] }> => {
  await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); window.scrollTo(0, 0); });
  const bad: string[] = [];
  let checked = 0;
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement | null;
      if (!e || e === document.body) return null;
      const cs = getComputedStyle(e);
      const outline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
      const shadow = cs.boxShadow !== 'none';
      const bw = e.matches(':focus-visible');
      return { visible: outline || shadow, fv: bw, d: `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}[${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 24)}]` };
    });
    if (!r) continue;
    checked++;
    if (!r.visible) bad.push(r.d);
  }
  return { checked, bad };
};

const MOTION_CHECK = async (page: Page): Promise<{ infinite: string[]; longTransitions: number }> => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const infinite: string[] = [];
    let longTransitions = 0;
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      const cs = getComputedStyle(el);
      if (cs.animationName !== 'none' && cs.animationIterationCount === 'infinite' && parseFloat(cs.animationDuration) > 0.01) infinite.push(`${el.tagName.toLowerCase()}.${String((el as HTMLElement).className).split(/\s+/).slice(0, 3).join('.')}:${cs.animationName}`);
      const td = cs.transitionDuration.split(',').map((x) => parseFloat(x));
      if (cs.transitionProperty !== 'none' && Math.max(...td) > 0.01 && /transform|all/.test(cs.transitionProperty)) longTransitions++;
    }
    return { infinite: infinite.slice(0, 5), longTransitions };
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  return r;
};

const totals = { screens: 0, overflowFail: 0, headingFail: 0, clipFail: 0, axeSeriousCritical: 0, axeModerateMinor: 0, focusBad: 0, motionInfinite: 0 };

async function run(screens: Screen[]): Promise<void> {
  for (const s of screens) {
    totals.screens++;
    const page = await s.ctx.newPage();
    const slug = s.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    for (const w of WIDTHS) {
      await page.setViewportSize({ width: w, height: 900 });
      try { await s.go(page); await page.waitForTimeout(500); } catch (e) { rl(`  FALLO ${s.name}@${w}: navegacion ${String(e).split('\n')[0]?.slice(0, 160)}`); continue; }
      await page.evaluate('globalThis.__name = (f) => f');
      const m = await page.evaluate(METRICS);
      await page.screenshot({ path: `${R}/${slug}-${w}.jpg`, type: 'jpeg', quality: 55, fullPage: false });
      const fail = m.overflow > 0 || m.offenders.length > 0 || m.headings.length > 0;
      if (m.overflow > 0 || m.offenders.length > 0) totals.overflowFail++;
      if (m.headings.length > 0) totals.headingFail++;
      if (m.clipped.length > 0) totals.clipFail++;
      rl(`  ${fail ? 'FALLO' : 'OK   '} ${s.name}@${w}: overflowX=${m.overflow} fuera=${m.offenders.length}${m.offenders.length ? ' ' + m.offenders.join('|') : ''} titulos_desbordados=${m.headings.length}${m.headings.length ? ' ' + m.headings.join('|') : ''} recortes_no_ellipsis=${m.clipped.length}${m.clipped.length ? ' ' + m.clipped.join('|') : ''}`);
      if (w === 320 || w === 1280) {
        const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
        const sc = res.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
        const mn = res.violations.filter((v) => !(v.impact === 'critical' || v.impact === 'serious'));
        totals.axeSeriousCritical += sc.length; totals.axeModerateMinor += mn.length;
        al(`  ${sc.length ? 'FALLO' : 'OK   '} axe ${s.name}@${w}: serias/criticas=${sc.length} moderadas/menores=${mn.length} reglas_pasadas=${res.passes.length}`);
        for (const v of sc) al(`      ${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(', ')}`);
        for (const v of mn) al(`      (${v.impact}) ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`);
      }
      if (w === 1280) {
        const f = await FOCUS_CHECK(page);
        totals.focusBad += f.bad.length;
        al(`  ${f.bad.length ? 'FALLO' : 'OK   '} foco ${s.name}: ${f.checked} elementos recorridos con Tab, sin indicador=${f.bad.length}${f.bad.length ? ' ' + f.bad.join('|') : ''}`);
        const mo = await MOTION_CHECK(page);
        totals.motionInfinite += mo.infinite.length;
        al(`  ${mo.infinite.length ? 'FALLO' : 'OK   '} reduced-motion ${s.name}: animaciones infinitas activas=${mo.infinite.length}${mo.infinite.length ? ' ' + mo.infinite.join('|') : ''} transiciones transform/all=${mo.longTransitions} (informativo)`);
      }
    }
    await page.close();
  }
}

const MODE = process.env['MODE'] ?? 'web';
const lib = MODE === 'web' ? await import('../evidencia-019-bloqueB-baseline/lib.ts') : (undefined as never);
const SIM_WEB_URL = lib?.SIM_WEB_URL ?? '';
const seedAndLogin = lib?.seedAndLogin;
const startHarness = lib?.startHarness;
const sim = MODE === 'web' ? await startHarness() : (undefined as never);
const asim = MODE === 'admin' ? await startAdminGoogleSim() : (undefined as never);
const browser = await chromium.launch();
try {
  const gotoUrl = (u: string) => async (p: Page): Promise<void> => { await p.goto(u); await p.waitForLoadState('networkidle'); };
  const mk = (base: string): Promise<BrowserContext> => browser.newContext({ baseURL: base, viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
  if (MODE === 'web') {
  const s = await seedAndLogin(browser, sim, 'resp019');
  const user = s.ctx;
  await apiPost(user.request, '/households', { name: 'Casa Central' }, 201).catch((e) => rl(`  (hogar: ${String(e).slice(0, 80)})`));
  const anon = await mk(SIM_WEB_URL);
  // cuenta para onboarding (/elige-usuario)
  const gctx = await mk(SIM_WEB_URL);
  sim.next = { kind: 'login', sub: 'google-sub-resp019', email: 'resp019@example.com' };
  const gp = await gctx.newPage();
  await gp.goto('/login');
  await gp.getByRole('link', { name: /Google/ }).first().click();
  await gp.waitForURL(/elige-usuario/, { timeout: 15000 });
  const eligeUrl = gp.url().replace(SIM_WEB_URL, '');
  await gp.close();

  const tab = (name: string) => async (p: Page): Promise<void> => { await p.goto('/households'); await p.waitForLoadState('networkidle'); await p.getByRole('tab', { name, exact: true }).click(); await p.waitForTimeout(400); };
  const web: Screen[] = [
    { name: 'web login', ctx: anon, go: gotoUrl('/login') },
    { name: 'web register', ctx: anon, go: gotoUrl('/register') },
    { name: 'web elige-usuario', ctx: gctx, go: gotoUrl(eligeUrl) },
    { name: 'web estado pendiente', ctx: anon, go: gotoUrl('/solicitud-en-revision') },
    { name: 'web estado rechazada', ctx: anon, go: gotoUrl('/solicitud-no-aprobada') },
    { name: 'web terminos', ctx: anon, go: gotoUrl('/terminos') },
    { name: 'web privacidad', ctx: anon, go: gotoUrl('/privacidad') },
    { name: 'web acerca-de', ctx: anon, go: gotoUrl('/acerca-de') },
    { name: 'web publico emergencia QR', ctx: anon, go: gotoUrl(s.emergencyUrl) },
    { name: 'web publico cuidador', ctx: anon, go: gotoUrl(s.careUrl) },
    { name: 'web publico ficha compartida', ctx: anon, go: gotoUrl(s.sharedUrl) },
    { name: 'web mascotas', ctx: user, go: gotoUrl('/') },
    { name: 'web alta mascota', ctx: user, go: async (p) => { await p.goto('/'); await p.waitForLoadState('networkidle'); const b = p.getByRole('button', { name: /Agregar|Nueva|Añadir/ }).first(); if (await b.count()) { await b.click(); await p.waitForTimeout(400); } } },
    { name: 'web album', ctx: user, go: gotoUrl(`/mascotas/${s.petId}/album`) },
    { name: 'web resumen clinico', ctx: user, go: gotoUrl(`/mascotas/${s.petId}/resumen`) },
    { name: 'web tipis resumen', ctx: user, go: tab('Resumen') },
    { name: 'web tipis mascotas', ctx: user, go: tab('Mascotas') },
    { name: 'web tipis compartir', ctx: user, go: tab('Compartir') },
    { name: 'web tipis modo cuidador', ctx: user, go: tab('Modo cuidador') },
    { name: 'web tipis album', ctx: user, go: tab('Álbum') },
    { name: 'web tipis escena', ctx: user, go: tab('Escena') },
    { name: 'web tipis miembros', ctx: user, go: tab('Miembros') },
    { name: 'web respaldo', ctx: user, go: gotoUrl('/backup') },
    { name: 'web perfil', ctx: user, go: gotoUrl('/cuenta') },
    { name: 'web solicitudes', ctx: user, go: gotoUrl('/solicitudes') },
  ];

  await run(web);
  } else {
  // Admin: contexto autenticado con Google simulado
  const actx = await mk(ADMIN_SIM_WEB_URL);
  for (const [u, n] of [['pendiente1', 'Persona Pendiente Uno'], ['pendiente2', 'Persona Pendiente Dos']] as const) {
    await actx.request.post('/api/auth/register', { headers: { 'X-Argos-Request': '1' }, data: { adultDeclaration: true, username: u, displayName: n, password: 'Clave-Segura-2026!', confirmPassword: 'Clave-Segura-2026!' } });
  }
  const actxAnon = await mk(ADMIN_SIM_WEB_URL);
  const ap = await actx.newPage();
  asim.next = { kind: 'login', sub: 'google-sub-resp019', email: ADMIN_EMAIL };
  await ap.goto('/admin');
  await ap.getByRole('link', { name: 'Entrar con Google' }).click();
  await ap.getByRole('heading', { level: 1, name: 'Administración' }).waitFor({ timeout: 15000 });
  await ap.close();
  const atab = (label: string) => async (p: Page): Promise<void> => { await p.goto('/admin'); await p.getByRole('heading', { level: 1, name: 'Administración' }).waitFor({ timeout: 15000 }); await p.getByRole('navigation', { name: 'Secciones de administración' }).getByRole('link', { name: label, exact: true }).click(); await p.waitForLoadState('networkidle'); await p.waitForTimeout(400); };
  const admin: Screen[] = [
    { name: 'admin acceso', ctx: actxAnon, go: gotoUrl('/admin') },
    ...['Solicitudes', 'Parámetros', 'Visitas y QR', 'Perfiles y roles', 'Sugerencias', 'Términos y privacidad', 'Acerca de'].map((l) => ({ name: `admin ${l}`, ctx: actx, go: atab(l) })),
  ];

  await run(admin);
  }
  rl(`## Resumen: pantallas=${totals.screens} con_desborde=${totals.overflowFail} con_titulo_desbordado=${totals.headingFail} con_recortes_no_ellipsis=${totals.clipFail}`);
  al(`## Resumen: pantallas=${totals.screens} axe_serias_criticas=${totals.axeSeriousCritical} axe_moderadas_menores=${totals.axeModerateMinor} foco_sin_indicador=${totals.focusBad} reduced_motion_infinitas=${totals.motionInfinite}`);
} finally {
  await browser.close();
  await sim?.stop();
  await asim?.stop();
  writeFileSync(`${R}/resultado-${MODE}.txt`, rlog.join('\n') + '\n');
  writeFileSync(`${A}/resultado-${MODE}.txt`, alog.join('\n') + '\n');
}
process.exit(0);
