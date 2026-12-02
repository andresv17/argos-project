/**
 * T2621 + T2622 + T2623 (019, Keymaker): Mascotas (riel, hero con foto y sin foto, CarePanel, EmergencyCard, escena oculta).
 * Ejecutar: E2E_API_PORT=3400 E2E_WEB_PORT=5400 npx tsx claude/evidencia-019-bloqueB-impl/T2621-23.ts
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { isoDateFromToday, typeDate } from '../../tests/e2e/visual/e2e-support.ts';
import { seedAndLogin, shot, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';

const OUT = 'claude/evidencia-019-bloqueB-impl';
const results: string[] = [];
const log = (s: string): void => { results.push(s); console.log(s); };
const sim = await startHarness();
const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'bloqueb2');
  const page = s.page;
  await page.goto('/'); await page.waitForLoadState('networkidle');
  log('## T2621 riel y selector de contexto');
  const rail = await page.getByRole('listbox', { name: 'Mascotas' }).evaluate((e) => { const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return { flexDir: c.flexDirection, radius: c.borderTopLeftRadius, h: Math.round(r.height), w: Math.round(r.width) }; });
  log(`  riel: ${JSON.stringify(rail)}`);
  log(`  botones «Nueva mascota» en el DOM: ${await page.getByRole('button', { name: 'Nueva mascota' }).count()}`);
  log(`  contexto: tablist=${await page.getByRole('tablist', { name: 'Contexto de mascotas' }).count()} activo=${await page.getByRole('tab', { selected: true }).first().textContent()}`);
  log('## T2622 hero CON foto');
  const hero = async (): Promise<unknown> => page.getByTestId('pet-hero').evaluate((e) => {
    const c = getComputedStyle(e); const bd = e.querySelector('[data-testid="pet-hero-backdrop"]') as HTMLImageElement | null;
    const imgs = [...e.querySelectorAll('img')].map((i) => ({ alt: i.alt, src: i.getAttribute('src'), ext: /^https?:/.test(i.getAttribute('src') ?? ''), ok: i.complete && i.naturalWidth > 0 }));
    const h2 = e.querySelector('h2')!;
    return { radius: c.borderTopLeftRadius, bg: c.backgroundImage.slice(0, 40), backdrop: bd === null ? null : { filter: getComputedStyle(bd).filter, opacity: getComputedStyle(bd).opacity }, imgs, h2: { font: getComputedStyle(h2).fontFamily.slice(0, 20), color: getComputedStyle(h2).color, size: getComputedStyle(h2).fontSize }, w: Math.round(e.getBoundingClientRect().width) };
  });
  log(`  ${JSON.stringify(await hero())}`);
  await shot(page, OUT, 'mascotas-hero-con-foto', log);
  log('## T2623 escena oculta');
  log(`  elementos de escena en Mascotas: ${await page.locator('[data-testid*="scene" i], img[alt*="scena" i], [aria-label*="scena" i]').count()}`);
  log('## T2621 pestanas y paneles');
  const tabs = await page.getByRole('tablist', { name: 'Secciones de la ficha' }).evaluate((e) => ({ radius: getComputedStyle(e).borderTopLeftRadius, bg: getComputedStyle(e).backgroundColor }));
  log(`  tablist: ${JSON.stringify(tabs)} pestanas=${JSON.stringify(await page.getByRole('tab').allTextContents())}`);
  log('## Registrar cuidado (CarePanel)');
  await page.getByRole('tab', { name: 'Modo cuidador', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Modo cuidador de Luna' });
  await panel.getByRole('button', { name: 'Nueva rutina' }).click();
  await page.locator('#care-title').fill('Paseo de la tarde');
  await page.locator('#care-times').fill('17:00');
  await page.locator('#care-ongoing').check();
  await typeDate(page, page.locator('#care-start'), isoDateFromToday(0));
  await page.getByRole('button', { name: 'Crear rutina' }).click();
  await page.waitForTimeout(1200);
  log(`  rutina creada visible=${await panel.getByText('Paseo de la tarde').first().isVisible()}`);
  await shot(page, OUT, 'mascotas-carepanel', log);
  log('## Ver emergencia (EmergencyCard)');
  await page.getByRole('tab', { name: 'Compartir', exact: true }).click(); await page.waitForTimeout(800);
  log(`  ficha QR: ${(await page.getByRole('region', { name: /emergencia/i }).first().innerText().catch(() => '(sin region)')).replace(/\n+/g, ' | ').slice(0, 200)}`);
  await shot(page, OUT, 'mascotas-emergencia', log);
  log('## T2621 editar mascota');
  await page.getByRole('tab', { name: 'Registro', exact: true }).click();
  await page.getByRole('button', { name: 'Editar', exact: true }).click();
  await page.getByLabel(/^Nombre/).first().fill('Luna Editada');
  await shot(page, OUT, 'mascotas-edicion', log);
  await page.getByRole('button', { name: /^Guardar/ }).first().click();
  await page.waitForTimeout(1500);
  log(`  tras editar: titulo=${await page.locator('#pet-title').textContent()} (foto en hero=${await page.getByTestId('pet-hero-backdrop').count()})`);
  log('## T2621 crear mascota (sin foto) y T2622 hero SIN foto');
  await page.getByRole('button', { name: 'Nueva mascota' }).click();
  await page.getByLabel(/^Nombre/).fill('Toby');
  await page.locator('#new-pet-species').selectOption('CANINE');
  await typeDate(page, page.locator('#new-pet-birthDate'), '2021-03-04');
  await page.locator('#new-pet-sex').selectOption('FEMALE').catch(() => undefined);
  await page.locator('#new-pet-breedCode').selectOption({ index: 1 }).catch(() => undefined);
  await page.getByRole('button', { name: /^Guardar|^Crear|^Registrar/ }).first().click();
  await page.waitForTimeout(1500);
  log(`  riel opciones=${await page.getByRole('listbox', { name: 'Mascotas' }).getByRole('option').allTextContents().then((a) => a.map((t) => t.slice(0, 30)).join(' || '))}`);
  await page.getByRole('listbox', { name: 'Mascotas' }).getByRole('option').filter({ hasText: 'Toby' }).click();
  await page.waitForTimeout(600);
  log(`  Toby (sin foto): ${JSON.stringify(await hero())}`);
  log(`  iniciales visibles: ${await page.getByTestId('pet-hero').locator('span', { hasText: /^T/ }).first().textContent().catch(() => null)}`);
  await shot(page, OUT, 'mascotas-hero-sin-foto', log);
  log('## Hogares conserva escena (revision de codigo)');
  await page.goto('/households'); await page.waitForLoadState('networkidle');
  log(`  /households titulo=${(await page.locator('h1').first().textContent())?.trim()}`);
  log(`## Errores de consola: ${s.errs.length}`);
  for (const e of s.errs.slice(0, 15)) log(`  ${e.slice(0, 200)}`);
} finally {
  await browser.close();
  await sim.stop();
  writeFileSync(`${OUT}/resultado-T2621-23.txt`, results.join('\n') + '\n');
}
process.exit(0);
