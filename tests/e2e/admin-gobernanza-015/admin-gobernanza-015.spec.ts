import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openParameterBlocks } from '../admin/parameters-blocks.ts';

/**
 * T2081 (Feature 015, Bloque F, `[GH:#91]`): e2e de la gobernanza de `/admin` a 320, 1024 y 1280 px. La sesión de administración y la API se simulan en el navegador con `page.route`
 * (mismo método que T1250/T1847: no hay Google real aquí); el servidor real lo cubren las pruebas T2073/T2075/T2077 y la auditoría T2079. Lo que se prueba es la interfaz y su protocolo con
 * la API: panel de arbitraje solitario (desenlace sellado, cuenta atrás estática, cancelar sin step-up, ejecutar con confirmación), un grant de un solo uso por acción, `person_id` visible una
 * sola vez, editor de ausencias 14–180 con motivo al bajar, la vía invisible para quien no es raíz, foco, teclado, objetivos de 48 px y reflow. Capturas fuera del repositorio.
 * @implements REQ-ADM15-001, REQ-ADM15-002, REQ-ADM15-003, REQ-ADM15-004, INV-ADM15-002, INV-ADM15-003, INV-ADM15-004, INV-ADM15-005, INV-ADM15-006, NFR-015-001; SC-015-031..045
 */
const SHOTS = process.env['E2E_SHOTS_015_GOV'] ?? join(tmpdir(), 'argos-e2e-015-gobernanza');
mkdirSync(SHOTS, { recursive: true });

const WIDTHS = [320, 1024, 1280] as const;
const ME = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';
const DID = '11111111-1111-4111-8111-111111111111';
const ISO = '2026-11-20T12:00:00.000Z';
const OUTCOME_REJECT = 'Rechazar (sin cambios)';
const OUTCOMES = [OUTCOME_REJECT, 'Agregar al reclamante como copropietario', 'Cambiar el propietario principal'];

type Role = 'SUPER_ADMIN' | 'OPERATOR';
interface Fake {
  readonly calls: string[];
  readonly bodies: Map<string, unknown[]>;
  readonly solo: { state: string; version: number; outcome: string | null; enabledAt: string | null; executesAfter: string | null; enableCount: number };
  readonly grants: Map<string, { action: string; targetId: string; used: boolean }>;
  readonly governanceCalls: () => string[];
  personId: string | null;
  absence: { value: string; etag: number };
  makeExecutable: () => void;
}

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const forbidden = () => ({ status: 403, contentType: 'application/problem+json', body: JSON.stringify({ type: 'about:blank', title: 'Forbidden', status: 403, instance: '/problems/forbidden' }) });
const param = (o: Record<string, unknown>) => ({ valueType: 'INTEGER', value: '10', default: '10', source: 'DATABASE', constraints: {}, writable: true, lastEditedAt: null, lastEditedBy: null, etag: '"etag0000000000aa"', ...o });
const BLOCKS = { STYLE_BASE_TEXT: 'Estilo base.', HOUSEHOLD_WITH_PHOTO: 'Hogar {photoRef}.', HOUSEHOLD_GENERIC: 'Tipi.', PRESERVATION_BLOCK: 'Preservar.', PIXEL_REDRAW_RULE: 'Pixeles.', STYLE_CLOSING: 'Cierre.' };
const delegate = (id: string, email: string, role: string) => ({ adminId: id, email, role, status: 'ACTIVE', isAnchored: true, invitedAt: ISO, invitedExpiresAt: null, anchoredAt: ISO, disabledAt: null, createdAt: ISO, updatedAt: ISO, etag: '"etag-del-0000001"' });
const fileView = { disputeId: DID, kind: 'CHIP_APPROPRIATION', status: 'OPEN', chipLast4: '8901', createdAt: ISO, slaDueAt: '2026-11-30T12:00:00.000Z', slaOverdue: false, decisionPhase: 'NONE', parties: [{ alias: 'Parte A', role: 'OWNER' }, { alias: 'Parte B', role: 'CLAIMANT' }], evidence: [], actors: [] };

/** API de administración simulada con estado: grants de un solo uso ligados a acción y objetivo, máquina del arbitraje solitario y parámetro de ausencia. */
async function installAdmin(page: Page, role: Role, isRoot: boolean): Promise<Fake> {
  const fake: Fake = {
    calls: [],
    bodies: new Map(),
    solo: { state: 'BLOCKED', version: 1, outcome: null, enabledAt: null, executesAfter: null, enableCount: 0 },
    grants: new Map(),
    governanceCalls: () => fake.calls.filter((c) => /solo-arbitration|governance\/step-up|administrators\/persons|person-id/.test(c)),
    personId: null,
    absence: { value: '30', etag: 0 },
    makeExecutable: () => {
      fake.solo.state = 'SOLO_EXECUTABLE';
      fake.solo.executesAfter = new Date(Date.now() - 60_000).toISOString();
    },
  };
  let grantSeq = 0;
  const soloView = () => ({ disputeId: DID, state: fake.solo.state, activeAdminsWithPersonId: 1, dualControlRequired: false, outcome: fake.solo.outcome, enabledAt: fake.solo.enabledAt, executesAfter: fake.solo.executesAfter, enableCount: fake.solo.enableCount, version: fake.solo.version });
  const absenceView = () => param({ key: 'care.absence_min_inactive_days', value: fake.absence.value, default: '30', constraints: { min: 14, max: 180 }, etag: `"etag-absence-${String(fake.absence.etag).padStart(4, '0')}"` });
  const catalog = () => [
    param({ key: 'album.max_photos_per_pet', constraints: { min: 1, max: 50 } }),
    param({ key: 'scene.enabled', valueType: 'BOOLEAN', value: 'true', default: 'true', constraints: { allowed: ['true', 'false'] } }),
    param({ key: 'scene.global_quota_max', value: '50', default: '50', constraints: { min: 1, max: 111 } }),
    param({ key: 'scene.provider_model', valueType: 'STRING', value: 'gemini-2.5-flash-image', default: 'gemini-2.5-flash-image', constraints: { allowed: ['gemini-2.5-flash-image', 'gemini-3.1-flash-image'] } }),
    param({ key: 'scene.provider_driver', valueType: 'STRING', value: 'vertex', default: 'vertex', constraints: { allowed: ['vertex'] } }),
    param({ key: 'scene.prompt.blocks', valueType: 'JSON_BLOCKS', value: JSON.stringify(BLOCKS), default: JSON.stringify(BLOCKS), constraints: { maxBlockLength: 1000 } }),
    absenceView(),
  ];
  const claim = (grantId: unknown, action: string, targetId: string): boolean => {
    const grant = typeof grantId === 'string' ? fake.grants.get(grantId) : undefined;
    if (grant === undefined || grant.used || grant.action !== action || grant.targetId !== targetId) return false;
    grant.used = true;
    return true;
  };

  await page.route('**/api/admin/**', async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    fake.calls.push(`${method} ${path.replace('/api/admin', '')}`);
    const body: unknown = method === 'GET' || method === 'DELETE' ? null : (request.postDataJSON() as unknown);
    if (body !== null) {
      const key = `${method} ${path.replace('/api/admin', '')}`;
      fake.bodies.set(key, [...(fake.bodies.get(key) ?? []), body]);
    }
    const sub = path.replace('/api/admin', '');
    if (sub === '/session') return route.fulfill(json({ authenticated: true, adminId: ME, expiresAt: '2030-01-01T00:30:00Z', idleExpiresAt: '2030-01-01T00:10:00Z' }));
    if (sub === '/me') return route.fulfill(json({ adminId: ME, role, isRoot }));
    if (sub === '/pending-count') return route.fulfill(json({ pending: 0, warning: false }));
    // Vía solitaria y person_id: solo la raíz; el resto recibe un 403 genérico (sin revelar que existe).
    if (/\/solo-arbitration|\/governance\/|\/administrators\/persons|\/person-id$/.test(sub) && !isRoot) return route.fulfill(forbidden());
    if (sub === '/governance/step-up') {
      const input = body as { action?: string; targetId?: string };
      grantSeq += 1;
      const id = `grant-${String(grantSeq).padStart(4, '0')}-abcdefgh`;
      fake.grants.set(id, { action: String(input.action), targetId: String(input.targetId), used: false });
      return route.fulfill(json({ grantId: id }));
    }
    if (sub === '/administrators/persons') {
      const masked = fake.personId === null ? null : `${fake.personId.slice(0, 8)}…`;
      return route.fulfill(json([{ adminId: ME, hasPersonId: fake.personId !== null, personIdMasked: masked }, { adminId: OTHER, hasPersonId: false, personIdMasked: null }]));
    }
    if (sub === `/administrators/${ME}/person-id` && method === 'PUT') {
      const input = body as { personId: string; stepUpGrantId: string; reason?: string };
      if (!claim(input.stepUpGrantId, 'set_person_id', ME)) return route.fulfill(forbidden());
      fake.personId = input.personId;
      return route.fulfill(json({ adminId: ME, hasPersonId: true, personIdMasked: `${input.personId.slice(0, 8)}…`, personId: input.personId }));
    }
    if (sub === '/administrators') return route.fulfill(json({ items: [delegate(ME, 'raiz@example.com', 'SUPER_ADMIN'), delegate(OTHER, 'otro@example.com', 'OPERATOR')], activeCount: 2, activeLimit: 10 }));
    if (sub === '/parameters') return route.fulfill(json({ items: catalog() }));
    if (sub === '/parameters/care.absence_min_inactive_days' && method === 'PUT') {
      const input = body as { value: number };
      fake.absence = { value: String(input.value), etag: fake.absence.etag + 1 };
      return route.fulfill(json(absenceView()));
    }
    if (sub.includes('images')) return route.fulfill(json({ imagesFit: [] }));
    if (sub === `/disputes/${DID}/solo-arbitration`) {
      if (method === 'GET') return route.fulfill(json(soloView()));
      if (method === 'DELETE') {
        fake.solo.state = 'CANCELLED';
        fake.solo.version += 1;
        return route.fulfill({ status: 204 });
      }
      const input = body as { reason?: string; outcome?: string; stepUpGrantId?: string };
      if (!claim(input.stepUpGrantId, 'enable_solo', DID)) return route.fulfill(forbidden());
      fake.solo.state = 'SOLO_ENABLED';
      fake.solo.outcome = String(input.outcome);
      fake.solo.enabledAt = new Date().toISOString();
      fake.solo.executesAfter = new Date(Date.now() + 120 * 3_600_000).toISOString();
      fake.solo.enableCount += 1;
      fake.solo.version += 1;
      return route.fulfill(json(soloView()));
    }
    if (sub === `/disputes/${DID}/solo-arbitration/execute`) {
      const input = body as { stepUpGrantId?: string };
      if (!claim(input.stepUpGrantId, 'execute_solo', DID)) return route.fulfill(forbidden());
      fake.solo.state = 'EXECUTED';
      fake.solo.version += 1;
      return route.fulfill(json(soloView()));
    }
    if (sub === `/disputes/${DID}`) return route.fulfill(json(fileView));
    if (sub === '/disputes') return route.fulfill(json({ items: [{ disputeId: DID, kind: 'CHIP_APPROPRIATION', chipLast4: '8901', createdAt: ISO, slaDueAt: fileView.slaDueAt, slaOverdue: false, decisionPhase: 'NONE', iAmParty: false }] }));
    return route.fulfill(json({ items: [], nextCursor: null }));
  });
  return fake;
}

async function noOverflow(page: Page, where: string): Promise<void> {
  const m = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth, b: document.body.scrollWidth }));
  expect(m.s, `${where}: scrollWidth html`).toBeLessThanOrEqual(m.c);
  expect(m.b, `${where}: scrollWidth body`).toBeLessThanOrEqual(m.c);
}

/** Altura mínima de 48 px (NFR-015-001): se mide el control o, para radios, su etiqueta. */
async function expectTarget48(locator: Locator, name: string): Promise<void> {
  const box = await locator.boundingBox();
  expect(box !== null, `${name}: visible`).toBe(true);
  expect(box?.height ?? 0, `${name}: alto >= 48`).toBeGreaterThanOrEqual(47.5);
  expect(box?.width ?? 0, `${name}: ancho >= 48`).toBeGreaterThanOrEqual(47.5);
}

const focusedText = (page: Page): Promise<string> => page.evaluate(() => ((document.activeElement as HTMLElement | null)?.textContent ?? '').trim());
const shot = (page: Page, name: string, width: number) => page.screenshot({ path: join(SHOTS, `${name}-${width}.png`), fullPage: true });

async function openDispute(page: Page): Promise<void> {
  await page.goto('about:blank'); // una navegación solo de hash no recarga: se parte de cero para releer el estado del servidor
  await page.goto('/admin#solicitudes');
  await page.getByRole('button', { name: /Abrir expediente: .*8901/ }).click();
  await expect(page.getByTestId('solo-panel')).toBeVisible();
}

for (const width of WIDTHS) {
  test.describe(`gobernanza /admin a ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test(`[REQ-ADM15-003, REQ-ADM15-004] raíz: panel de arbitraje, habilitar sellado, cuenta atrás estática, cancelar sin step-up y ejecutar con confirmación y un grant por acción (${width})`, async ({ page }) => {
      const fake = await installAdmin(page, 'SUPER_ADMIN', true);
      await openDispute(page);
      const panel = page.getByTestId('solo-panel');
      await expect(panel.getByRole('heading', { name: 'Arbitraje por administrador único' })).toBeVisible();
      await expect(panel.getByTestId('solo-badge')).toBeVisible();
      await noOverflow(page, `panel ${width}`);
      await shot(page, 'solicitudes-panel', width);

      // Habilitar: desenlace sellado sin valor por defecto + motivo; el botón no actúa hasta tener ambos.
      await panel.getByText('Habilitar arbitraje por administrador único').click();
      for (const label of OUTCOMES) await expect(panel.getByRole('radio', { name: label })).not.toBeChecked();
      const enable = panel.getByRole('button', { name: 'Habilitar y sellar decisión' });
      await expect(enable).toBeDisabled();
      await panel.getByRole('radio', { name: OUTCOME_REJECT }).check();
      await expect(enable).toBeDisabled();
      await panel.getByLabel(/^Motivo \(obligatorio/).fill('Disputa sin segundo administrador; verificada fuera del portal.');
      await expect(enable).toBeEnabled();
      for (const label of OUTCOMES) await expectTarget48(panel.locator('label', { hasText: label }), `radio ${label}`);
      await expectTarget48(enable, 'Habilitar y sellar decisión');
      await noOverflow(page, `formulario ${width}`);
      await shot(page, 'solicitudes-formulario', width);

      // Un clic = grant de la acción y luego la acción (y en ese orden).
      const before = fake.calls.length;
      await enable.click();
      await expect(panel.getByTestId('solo-countdown')).toBeVisible();
      const enableCalls = fake.calls.slice(before).filter((c) => !c.startsWith('GET'));
      expect(enableCalls).toEqual(['POST /governance/step-up', `POST /disputes/${DID}/solo-arbitration`]);
      expect(fake.bodies.get('POST /governance/step-up')?.[0]).toEqual({ action: 'enable_solo', targetId: DID });
      const enableBody = fake.bodies.get(`POST /disputes/${DID}/solo-arbitration`)?.[0] as { outcome: string; stepUpGrantId: string; reason: string };
      expect(enableBody.outcome).toBe('REJECT');
      expect(enableBody.stepUpGrantId).toMatch(/^grant-0001-/);

      // Cuenta atrás: texto estático con fecha absoluta, sin región viva ni temporizador accesible.
      const countdown = panel.getByTestId('solo-countdown');
      const text = await countdown.innerText();
      expect(text.length).toBeGreaterThan(0);
      await page.waitForTimeout(1500);
      expect(await countdown.innerText()).toBe(text);
      expect(await countdown.evaluate((el) => el.closest('[aria-live],[role="timer"],[role="status"],[role="alert"]') === null)).toBe(true);
      await expect(countdown).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}T/);
      await noOverflow(page, `habilitado ${width}`);
      await shot(page, 'solicitudes-habilitado', width);

      // Cancelar: un clic, sin step-up ni confirmación.
      const cancel = panel.getByRole('button', { name: /Cancelar habilitación/ });
      await expectTarget48(cancel, 'Cancelar habilitación');
      const beforeCancel = fake.calls.length;
      await cancel.click();
      await expect(panel.getByTestId('solo-countdown')).toHaveCount(0);
      const cancelCalls = fake.calls.slice(beforeCancel).filter((c) => !c.startsWith('GET'));
      expect(cancelCalls).toEqual([`DELETE /disputes/${DID}/solo-arbitration`]);
      expect(fake.grants.size).toBe(1);
      await expect.poll(() => focusedText(page)).toBe('Arbitraje por administrador único');

      // Habilitar de nuevo (segundo grant distinto) y llevar al servidor a EXECUTABLE.
      await panel.getByText('Habilitar arbitraje por administrador único').click();
      await panel.getByRole('radio', { name: OUTCOMES[1] as string }).check();
      await panel.getByLabel(/^Motivo \(obligatorio/).fill('Segunda habilitación tras cancelar.');
      await panel.getByRole('button', { name: 'Habilitar y sellar decisión' }).click();
      await expect(panel.getByTestId('solo-countdown')).toBeVisible();
      expect([...fake.grants.keys()]).toEqual(['grant-0001-abcdefgh', 'grant-0002-abcdefgh']);
      expect([...fake.grants.values()].every((g) => g.used && g.action === 'enable_solo')).toBe(true);
      fake.makeExecutable();
      await openDispute(page);

      // Ejecutar: confirmación en línea con foco inicial en «Volver»; Escape vuelve y el foco regresa al disparador.
      const askExecute = page.getByTestId('solo-panel').getByRole('button', { name: 'Ejecutar decisión' });
      await expectTarget48(askExecute, 'Ejecutar decisión');
      await askExecute.click();
      const group = page.getByTestId('solo-panel').getByRole('group');
      await expect(group).toBeVisible();
      await expect.poll(() => focusedText(page)).toBe('Volver');
      await expectTarget48(page.getByTestId('solo-panel').getByRole('button', { name: 'Volver' }), 'Volver');
      await noOverflow(page, `confirmación ${width}`);
      await shot(page, 'solicitudes-confirmacion', width);
      await page.keyboard.press('Escape');
      await expect(group).toHaveCount(0);
      await expect.poll(() => focusedText(page)).toBe('Ejecutar decisión');
      await page.getByTestId('solo-panel').getByRole('button', { name: 'Volver' }).count().then((n) => expect(n).toBe(0));
      expect(fake.grants.size).toBe(2); // volver no emite grant

      // «Volver» con clic también cancela la confirmación; luego se ejecuta de verdad.
      await page.getByTestId('solo-panel').getByRole('button', { name: 'Ejecutar decisión' }).click();
      await page.getByTestId('solo-panel').getByRole('button', { name: 'Volver' }).click();
      await expect(page.getByTestId('solo-panel').getByRole('group')).toHaveCount(0);
      await page.getByTestId('solo-panel').getByRole('button', { name: 'Ejecutar decisión' }).click();
      const beforeExec = fake.calls.length;
      await page.getByTestId('solo-panel').getByRole('group').getByRole('button', { name: 'Ejecutar decisión' }).click();
      await expect(page.getByTestId('solo-panel').getByText(/Decisión ejecutada:/).first()).toBeVisible();
      const execCalls = fake.calls.slice(beforeExec).filter((c) => !c.startsWith('GET'));
      expect(execCalls).toEqual(['POST /governance/step-up', `POST /disputes/${DID}/solo-arbitration/execute`]);
      expect(fake.bodies.get('POST /governance/step-up')?.[2]).toEqual({ action: 'execute_solo', targetId: DID });

      // El grant no se reutiliza entre acciones: ids distintos, de acción distinta, todos consumidos; reutilizar el de enable_solo para ejecutar es 403 sin cambiar el estado.
      expect([...fake.grants.values()].map((g) => g.action)).toEqual(['enable_solo', 'enable_solo', 'execute_solo']);
      expect([...fake.grants.values()].every((g) => g.used)).toBe(true);
      const ids = [...fake.grants.keys()];
      expect(new Set(ids).size).toBe(3);
      const reuse = await page.evaluate(async ({ did, grant }) => {
        const r = await fetch(`/api/admin/disputes/${did}/solo-arbitration/execute`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Argos-Request': '1' }, body: JSON.stringify({ stepUpGrantId: grant, expectedVersion: 1 }) });
        return r.status;
      }, { did: DID, grant: ids[0] as string });
      expect(reuse).toBe(403);
      expect(fake.solo.state).toBe('EXECUTED');
      await noOverflow(page, `ejecutado ${width}`);
      await shot(page, 'solicitudes-ejecutado', width);
    });

    test(`[REQ-ADM15-002, INV-ADM15-006] #perfiles: «Generar» da un identificador, el valor completo se ve una sola vez y luego solo la máscara (${width})`, async ({ page }) => {
      const fake = await installAdmin(page, 'SUPER_ADMIN', true);
      await page.goto('/admin#perfiles');
      const block = page.getByTestId('own-person-id');
      await expect(block.getByRole('heading', { name: 'Tu identificador de persona' })).toBeVisible();
      const trigger = block.getByRole('button', { name: 'Asignar identificador de tu cuenta' });
      await expectTarget48(trigger, 'Asignar identificador');
      await trigger.click();

      // Diálogo en línea: foco inicial en el campo; Escape cierra y el foco vuelve al disparador.
      const field = block.getByLabel('Identificador de persona', { exact: true });
      await expect(field).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(field).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await trigger.click();
      await expect(field).toBeFocused();

      const generate = block.getByRole('button', { name: 'Generar' });
      await expectTarget48(generate, 'Generar');
      await expectTarget48(field, 'campo identificador');
      await generate.click();
      const generated = await field.inputValue();
      expect(generated).toMatch(/^[A-Za-z0-9_-]{24}$/);
      await generate.click();
      expect(await field.inputValue()).not.toBe(generated); // CSPRNG: cada clic da otro valor
      const value = await field.inputValue();
      const save = block.getByRole('button', { name: 'Guardar identificador' });
      await expectTarget48(save, 'Guardar identificador');
      await noOverflow(page, `perfiles abierto ${width}`);
      await shot(page, 'perfiles-generar', width);
      const before = fake.calls.length;
      await save.click();

      // Un clic = step-up de set_person_id y luego la asignación; el valor completo aparece una vez.
      const revealed = block.getByTestId('person-id-revealed');
      await expect(revealed).toBeVisible();
      await expect(revealed).toContainText(value);
      await expect(revealed).toBeFocused();
      expect(fake.calls.slice(before).filter((c) => !c.startsWith('GET'))).toEqual(['POST /governance/step-up', `PUT /administrators/${ME}/person-id`]);
      expect(fake.bodies.get('POST /governance/step-up')?.[0]).toEqual({ action: 'set_person_id', targetId: ME });
      await noOverflow(page, `perfiles revelado ${width}`);
      await shot(page, 'perfiles-revelado', width);
      await revealed.getByRole('button', { name: 'Entendido' }).click();
      await expect(revealed).toHaveCount(0);
      expect(await page.locator('body').innerText()).not.toContain(value);
      await expect(block.getByTestId('person-id-status')).toContainText('…');
      await expect(block.getByTestId('person-id-status')).not.toContainText(value);

      // Tras recargar solo llega la máscara (8 caracteres + «…»), nunca el valor completo.
      await page.reload();
      const status = page.getByTestId('own-person-id').getByTestId('person-id-status');
      await expect(status).toContainText(`${value.slice(0, 8)}…`);
      expect(await page.locator('body').innerText()).not.toContain(value);
      expect(await page.content()).not.toContain(value);

      // Cambiar un identificador existente exige motivo.
      await page.getByTestId('own-person-id').getByRole('button', { name: 'Cambiar identificador de tu cuenta' }).click();
      const again = page.getByTestId('own-person-id');
      await again.getByRole('button', { name: 'Generar' }).click();
      await again.getByRole('button', { name: 'Guardar identificador' }).click();
      await expect(again.getByRole('alert')).toContainText('motivo');
      expect(fake.grants.size).toBe(1); // sin motivo no hay segundo step-up
    });

    test(`[REQ-ADM15-001, INV-ADM15-001] #parametros: ausencias con rango 14-180 y motivo obligatorio solo al bajar (${width})`, async ({ page }) => {
      const fake = await installAdmin(page, 'SUPER_ADMIN', true);
      await page.goto('/admin#parametros');
      await openParameterBlocks(page);
      const editor = page.getByTestId('param-care.absence_min_inactive_days');
      await expect(editor).toBeVisible();
      await expect(editor).toContainText('14');
      await expect(editor).toContainText('180');
      const input = editor.getByLabel('Días de inactividad mínimos');
      await expect(input).toHaveValue('30');
      await expect(input).toHaveAttribute('min', '14');
      await expect(input).toHaveAttribute('max', '180');
      await expectTarget48(input, 'campo de días');
      const save = editor.getByRole('button', { name: 'Guardar' });
      await expectTarget48(save, 'Guardar parámetro');
      await expect(editor.getByLabel(/^Motivo/)).toHaveCount(0); // sin cambio no hay motivo
      await noOverflow(page, `parametros ${width}`);
      await shot(page, 'parametros', width);

      for (const bad of ['13', '181']) {
        await input.fill(bad);
        await save.click();
        await expect(editor.getByRole('alert')).toContainText('rango permitido');
        await expect(input).toHaveAttribute('aria-invalid', 'true');
      }
      expect(fake.bodies.get('PUT /parameters/care.absence_min_inactive_days')).toBeUndefined();

      // Subir no pide motivo.
      await input.fill('60');
      await expect(editor.getByLabel(/^Motivo/)).toHaveCount(0);
      await save.click();
      await expect(editor.getByText(/60/).first()).toBeVisible();
      expect(fake.bodies.get('PUT /parameters/care.absence_min_inactive_days')?.[0]).toEqual({ value: 60 });

      // Bajar exige motivo: sin él no se envía; con él, sí.
      await input.fill('20');
      const reason = editor.getByLabel(/^Motivo/);
      await expect(reason).toBeVisible();
      await save.click();
      await expect(editor.getByRole('alert')).toContainText('motivo');
      expect(fake.bodies.get('PUT /parameters/care.absence_min_inactive_days')).toHaveLength(1);
      await expect(reason).toBeFocused();
      await reason.fill('Se baja el umbral por revisión de casos de ausencia.');
      await noOverflow(page, `parametros motivo ${width}`);
      await shot(page, 'parametros-motivo', width);
      await save.click();
      await expect.poll(() => fake.bodies.get('PUT /parameters/care.absence_min_inactive_days')?.length).toBe(2);
      expect(fake.bodies.get('PUT /parameters/care.absence_min_inactive_days')?.[1]).toEqual({ value: 20, reason: 'Se baja el umbral por revisión de casos de ausencia.' });
      expect(fake.absence.value).toBe('20');
    });

    test(`[INV-ADM15-002] SUPER_ADMIN no raíz y OPERATOR no ven ni usan la vía solitaria; el 403 es genérico (${width})`, async ({ browser, baseURL }) => {
      for (const [role, isRoot] of [['SUPER_ADMIN', false], ['OPERATOR', false]] as const) {
        const context = await browser.newContext({ baseURL: baseURL ?? '', locale: 'es-CO', viewport: { width, height: 900 } });
        const page = await context.newPage();
        const fake = await installAdmin(page, role, isRoot);
        await page.goto('/admin#solicitudes');
        await page.getByRole('button', { name: /Abrir expediente: .*8901/ }).click();
        await expect(page.getByRole('heading', { level: 2, name: /Solicitudes|Disputas/ }).first()).toBeVisible();
        await page.waitForTimeout(600);
        await expect(page.getByTestId('solo-panel')).toHaveCount(0);
        await expect(page.getByTestId('solo-indicator')).toHaveCount(0);
        await expect(page.getByTestId('solo-badge')).toHaveCount(0);
        expect(await page.locator('body').innerText()).not.toMatch(/administrador único|Control dual|arbitraje por/i);
        await noOverflow(page, `${role} solicitudes ${width}`);
        for (const hash of ['#perfiles', '#parametros']) {
          await page.goto(`/admin${hash}`);
          await page.waitForTimeout(500);
          expect(await page.locator('body').innerText()).not.toMatch(/identificador de persona|administrador único|Control dual/i);
          await noOverflow(page, `${role} ${hash} ${width}`);
        }
        // La interfaz nunca toca la vía de gobernanza si no es raíz: ni lecturas ni step-up.
        expect(fake.governanceCalls(), `${role}: sin llamadas de gobernanza`).toEqual([]);
        // Si el servidor igualmente negara (403 genérico), el cuerpo no revela que la vía existe.
        const probe = await page.evaluate(async (did) => {
          const r = await fetch(`/api/admin/disputes/${did}/solo-arbitration`, { headers: { Accept: 'application/json' } });
          return { status: r.status, body: await r.text() };
        }, DID);
        expect(probe.status).toBe(403);
        expect(probe.body).not.toMatch(/solo|raíz|root|existe|arbitraje/i);
        if (role === 'OPERATOR') {
          // OPERATOR sí ve el editor de ausencias, pero no la vía solitaria.
          await page.goto('/admin#parametros');
          await openParameterBlocks(page);
          await expect(page.getByTestId('param-care.absence_min_inactive_days')).toBeVisible();
        }
        await context.close();
      }
    });

    test(`[INV-ADM15-002] raíz con 403 del servidor en la vía solitaria: el panel no se monta ni revela nada (${width})`, async ({ page }) => {
      const fake = await installAdmin(page, 'SUPER_ADMIN', true);
      await page.route(`**/api/admin/disputes/${DID}/solo-arbitration`, (route) => route.fulfill(forbidden()));
      await page.goto('/admin#solicitudes');
      await page.getByRole('button', { name: /Abrir expediente/ }).click();
      await expect(page.getByText(/Evidencia|Parte A|8901/).first()).toBeVisible();
      await page.waitForTimeout(600);
      await expect(page.getByTestId('solo-panel')).toHaveCount(0);
      await noOverflow(page, `403 raíz ${width}`);
      expect(fake.grants.size).toBe(0);
    });
  });
}
