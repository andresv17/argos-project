import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { visibleSections } from '../../../src/presentation/admin/admin-sections.ts';
import type { SelfView } from '../../../src/presentation/admin/administrators-view.ts';
import { AcceptedHistory } from '../../../src/presentation/admin/AcceptedHistory.tsx';
import { UserDetail, UsersPanel } from '../../../src/presentation/admin/UsersPanel.tsx';
import { deactivateUser, fetchUsers, issueTemporaryPassword, parseAccepted, parseUserPage, requestDeactivationGrant, resetQuota } from '../../../src/presentation/admin/users-api.ts';
import { FILTER_OPTIONS, NO_APPROVAL_FLOW, REASON_OPTIONS, acceptedText, countText } from '../../../src/presentation/admin/users-view.ts';

/**
 * T3580 / T3576 (Feature 023, Bloque C, [GH:#164]; prototipo T3571 firmado por Neo): interfaz de «Gestión de usuarios» y del historial de aceptados. Patron del repo: vistas con `renderToStaticMarkup`, cliente con `fetch` inyectado
 * y escaneo de fuentes para lo que no es observable sin DOM. El recorrido a 320 y 1280 px es de Neo ([HUM]/[LOCAL]).
 * REQ-USR23-001, REQ-USR23-002, REQ-USR23-003, REQ-USR23-006, REQ-USR23-008, D23-23, INV-023-001.
 */
const REF = 'a0000000-0000-4000-8000-0000000000a1';
const self = (role: SelfView['role']): SelfView => ({ role, isRoot: role === 'SUPER_ADMIN', delegateId: 'd1' }) as SelfView;
const page = {
  items: [
    { userRef: REF, username: 'marcela_r', status: 'ACTIVE', requestedAt: '2026-11-02T14:14:00.000Z', acceptedAt: null, deletedAt: null, deletionChannel: null, locked: false, quota: { scenes: { used: 1, limit: 10 }, assistant: { used: 2, limit: 200 }, suggestions: { used: 0, limit: 3 } } },
    { userRef: 'a0000000-0000-4000-8000-0000000000a2', username: 'carlos_m', status: 'INACTIVE', requestedAt: '2026-06-03T15:00:00.000Z', acceptedAt: '2026-06-03T21:30:00.000Z', deletedAt: '2026-10-14T15:00:00.000Z', deletionChannel: 'ADMIN_BAJA' },
  ],
  nextCursor: null,
  total: 2,
};

afterEach(() => vi.unstubAllGlobals());

describe('T3580 secciones y roles [REQ-USR23-011]', () => {
  it('REQ-USR23-011: «Gestion de usuarios» la ven SUPER_ADMIN y OPERATOR, no SUPPORT; va tras Solicitudes', () => {
    const ids = (role: SelfView['role']): string[] => visibleSections(self(role)).map((s) => s.id);
    expect(ids('SUPER_ADMIN').slice(0, 2)).toEqual(['solicitudes', 'usuarios']);
    expect(ids('OPERATOR')).toContain('usuarios');
    expect(ids('SUPPORT')).not.toContain('usuarios');
  });
});

describe('T3580 vista: filtro, textos y estados [REQ-USR23-001, REQ-USR23-002, REQ-USR23-003]', () => {
  it('REQ-USR23-001, REQ-USR23-002, REQ-USR23-003: filtro solo Todos, Activos e Inactivos (sin «Pendiente»); motivos codificados del contrato [REQ-USR24-006]', () => {
    expect(FILTER_OPTIONS.map((o) => [o.value, o.label])).toEqual([['ALL', 'Todos'], ['ACTIVE', 'Activos'], ['INACTIVE', 'Inactivos']]);
    expect(REASON_OPTIONS.map((o) => o.value)).toEqual(['ABUSE', 'DUPLICATE_ACCOUNT', 'OWNER_REQUEST', 'LEGAL_REQUEST', 'TEST_ACCOUNT', 'OTHER']); // admin-users 0.1.3
    expect(REASON_OPTIONS.find((o) => o.value === 'TEST_ACCOUNT')?.label).toBe('Usuario de prueba');
  });
  it('la aceptacion nula se muestra «Anterior al flujo de aprobación» y el conteo va al final con total y mostrados', () => {
    expect(acceptedText(null)).toBe(NO_APPROVAL_FLOW);
    expect(NO_APPROVAL_FLOW).toBe('Anterior al flujo de aprobación');
    expect(countText(35, 20)).toBe('Mostrando 20 de 35 usuarios'); // 024: «Mostrando N de TOTAL»
    expect(countText(1, 1)).toBe('Mostrando 1 de 1 usuario');
  });
  it('el panel renderiza el buscador, el filtro y el estado inicial, sin edad ni correo', () => {
    const html = renderToStaticMarkup(h(UsersPanel, { self: self('SUPER_ADMIN'), onSessionLost: () => undefined }));
    expect(html).toContain('Gestión de usuarios');
    expect(html).toContain('Buscar por nombre de usuario');
    expect(html).toContain('<option value="ALL" selected="">Todos</option>');
    expect(html).not.toMatch(/Pendiente|edad|correo|nacimiento/i);
    expect(renderToStaticMarkup(h(AcceptedHistory, { onSessionLost: () => undefined }))).toContain('Últimos 10 aceptados');
  });
  it('«Desbloquear cuenta» aparece solo si la cuenta esta bloqueada (locked, contrato admin-users 0.1.1) [REQ-USR23-008]', () => {
    const render = (locked: boolean): string => renderToStaticMarkup(h(UserDetail, { item: parseUserPage({ ...page, items: [{ ...page.items[0], locked }] })!.items[0]!, canAct: true, onSessionLost: () => undefined, onChanged: () => undefined, onRemoved: () => undefined }));
    expect(render(true)).toContain('Desbloquear cuenta');
    expect(render(false)).not.toContain('Desbloquear cuenta');
    expect(render(false)).toContain('Cerrar sesión en todo dispositivo');
  });
});

describe('T3832 motivo de la baja en el detalle de un usuario dado de baja [admin-users 0.1.3, REQ-USR23-004]', () => {
  const inactive = (extra: Record<string, unknown>) => parseUserPage({ ...page, items: [{ ...page.items[1], ...extra }] })!.items[0]!;
  const detail = (item: ReturnType<typeof inactive>): string => renderToStaticMarkup(h(UserDetail, { item, canAct: true, onSessionLost: () => undefined, onChanged: () => undefined, onRemoved: () => undefined }));
  it('SIEMPRE muestra «Motivo de la baja»: el codigo traducido (TEST_ACCOUNT = «Usuario de prueba»), o por que no hay codigo', () => {
    expect(detail(inactive({ deletionReason: 'TEST_ACCOUNT' }))).toMatch(/Motivo de la baja<\/dt><dd[^>]*>Usuario de prueba</);
    expect(detail(inactive({ deletionReason: 'ABUSE' }))).toMatch(/Motivo de la baja<\/dt><dd[^>]*>Abuso de la plataforma</);
    expect(detail(inactive({ deletionReason: null }))).toMatch(/Motivo de la baja<\/dt><dd[^>]*>Sin motivo registrado</); // baja historica sin dato
    expect(detail(inactive({}))).toMatch(/Motivo de la baja<\/dt><dd[^>]*>Sin motivo registrado</); // campo ausente (respuesta anterior a 0.1.3)
    expect(detail(inactive({ deletionChannel: 'SELF_PORTAL', deletionReason: null }))).toMatch(/Motivo de la baja<\/dt><dd[^>]*>No aplica: eliminación voluntaria</);
  });
  it('una cuenta ACTIVA no muestra el motivo; un codigo fuera del enum invalida la fila (la lista la descarta)', () => {
    expect(renderToStaticMarkup(h(UserDetail, { item: parseUserPage(page)!.items[0]!, canAct: true, onSessionLost: () => undefined, onChanged: () => undefined, onRemoved: () => undefined }))).not.toContain('Motivo de la baja');
    expect(parseUserPage({ ...page, items: [{ ...page.items[1], deletionReason: 'NO_EXISTE' }], total: 1 })).toBeNull();
    expect(inactive({ deletionReason: 'TEST_ACCOUNT' }).deletionReason).toBe('TEST_ACCOUNT');
  });
});

describe('T3580 cliente: formas del contrato y peticiones [REQ-USR23-001, REQ-USR23-008, INV-023-001]', () => {
  it('parseUserPage acepta la forma del contrato y rechaza referencias o estados fuera de contrato', () => {
    expect(parseUserPage(page)?.items.map((i) => i.username)).toEqual(['marcela_r', 'carlos_m']);
    expect(parseUserPage(page)?.items[0]?.quota?.ASSISTANT).toEqual({ used: 2, limit: 200 });
    expect(parseUserPage({ ...page, items: [{ ...page.items[0], userRef: 'no-uuid' }] })).toBeNull();
    expect(parseUserPage({ ...page, items: [{ ...page.items[0], status: 'PENDING' }] })).toBeNull();
    expect(parseUserPage({ ...page, total: -1 })).toBeNull();
    expect(parseAccepted({ items: [{ username: 'a', requestedAt: '2026-01-01T00:00:00.000Z', acceptedAt: '2026-01-02T00:00:00.000Z' }] })).toHaveLength(1);
    expect(parseAccepted({ items: [{ username: 'a', requestedAt: 'x', acceptedAt: 'y' }] })).toBeNull();
  });

  it('las peticiones llevan la cabecera de escritura, el cuerpo cerrado y nunca datos personales', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const ok = url.includes('/password-reset') ? { temporaryPassword: 'Tm7k-Qx2p' } : url.includes('/governance/step-up') ? { grantId: 'grant-12345678', expiresAt: '2026-12-10T12:05:00.000Z' } : url.includes('/users?') ? page : {};
      return new Response(JSON.stringify(ok), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    expect((await fetchUsers({ q: ' marcela ', status: 'ACTIVE', cursor: 'abc' })).kind).toBe('OK');
    expect((await resetQuota(REF, 'ASSISTANT')).kind).toBe('OK');
    expect(await issueTemporaryPassword(REF)).toEqual({ kind: 'OK', value: 'Tm7k-Qx2p' });
    expect(await requestDeactivationGrant(REF)).toEqual({ kind: 'OK', value: 'grant-12345678' });
    expect((await deactivateUser(REF, { stepUpGrantId: 'grant-12345678', confirmUsername: 'marcela_r', reason: 'ABUSE' })).kind).toBe('OK');
    expect(calls[0]!.url).toBe('/api/admin/users?status=ACTIVE&limit=20&q=marcela&cursor=abc');
    expect(new Headers(calls[0]!.init.headers).has('x-argos-request')).toBe(false);
    const bodies = calls.slice(1).map((c) => ({ url: c.url, method: c.init.method, csrf: new Headers(c.init.headers).get('x-argos-request'), body: JSON.parse(String(c.init.body ?? '{}')) as Record<string, unknown> }));
    expect(bodies.map((b) => b.csrf)).toEqual(['1', '1', '1', '1', '1']);
    expect(bodies[0]).toMatchObject({ url: `/api/admin/users/${REF}/quota/reset`, body: { feature: 'ASSISTANT', confirm: true } });
    // 0.1.2: el restablecimiento pide antes el grant `reset_password` y lo envia como stepUpGrantId.
    expect(bodies[1]).toMatchObject({ url: '/api/admin/governance/step-up', body: { action: 'reset_password', targetId: REF } });
    expect(bodies[2]).toMatchObject({ url: `/api/admin/users/${REF}/password-reset`, body: { stepUpGrantId: 'grant-12345678' } });
    expect(bodies[3]).toMatchObject({ url: '/api/admin/governance/step-up', body: { action: 'deactivate_user', targetId: REF } });
    expect(Object.keys(bodies[4]!.body).sort()).toEqual(['confirm', 'confirmUsername', 'reason', 'stepUpGrantId']);
  });

  it('traduce 401/404 de texto plano, 403, 409 con codigo, 422 y 429', async () => {
    const answer = (status: number, type: string, body = '{}') => vi.stubGlobal('fetch', async () => new Response(body, { status, headers: { 'content-type': type } }));
    answer(404, 'text/plain', 'Not Found');
    expect((await fetchUsers({ q: '', status: 'ALL', cursor: null })).kind).toBe('SESSION_LOST');
    answer(404, 'application/problem+json', '{"code":"ERR-USR23-NOT-FOUND"}');
    expect((await resetQuota(REF, 'SCENES')).kind).toBe('NOT_FOUND');
    answer(403, 'application/problem+json');
    expect((await requestDeactivationGrant(REF)).kind).toBe('FORBIDDEN');
    answer(409, 'application/problem+json', '{"code":"ERR-USR24-LAST-SUPER-ADMIN"}');
    expect(await deactivateUser(REF, { stepUpGrantId: 'grant-12345678', confirmUsername: 'x', reason: 'OTHER' })).toEqual({ kind: 'CONFLICT', code: 'ERR-USR24-LAST-SUPER-ADMIN' });
    answer(422, 'application/problem+json');
    expect((await resetQuota(REF, 'SCENES')).kind).toBe('INVALID');
    answer(429, 'application/problem+json');
    expect((await deactivateUser(REF, { stepUpGrantId: 'grant-12345678', confirmUsername: 'x', reason: 'OTHER' })).kind).toBe('RATE_LIMITED');
  });
});

describe('T3580 fuentes: sin edad, correo, fecha de nacimiento ni almacenamiento [INV-023-001, D23-23]', () => {
  const strip = (file: string): string => readFileSync(`src/presentation/admin/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  it.each(['users-api.ts', 'UsersPanel.tsx', 'AcceptedHistory.tsx'])('%s no maneja edad, correo ni fecha de nacimiento y no usa localStorage/sessionStorage', (file) => {
    expect(strip(file)).not.toMatch(/\bageYears\b|\bemail\b|birth|nacimiento|localStorage|sessionStorage/i);
  });
  it('users-view.ts no calcula ni muestra edad y no usa almacenamiento del navegador', () => {
    expect(strip('users-view.ts')).not.toMatch(/\bageYears\b|birthDate|localStorage|sessionStorage/i);
  });
  it('el cliente solo habla con /api/admin/* (usuarios, historial de aceptados y step-up)', () => {
    const api = strip('users-api.ts');
    expect(api).toContain("const BASE = '/api/admin';");
    expect(api).not.toMatch(/\/api\/(?!admin)/);
    expect([...api.matchAll(/call(?:<[^>]*>)?\(\s*[`']([^`'$?]*)/g)].map((m) => m[1]).filter((p) => p !== '').sort()).toEqual(['/governance/step-up', '/signup-requests/accepted', '/users']);
  });
});
