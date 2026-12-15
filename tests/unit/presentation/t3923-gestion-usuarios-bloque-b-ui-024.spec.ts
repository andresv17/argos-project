import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SelfView } from '../../../src/presentation/admin/administrators-view.ts';
import { QuotaHistory, UserDetail, UsersPanel } from '../../../src/presentation/admin/UsersPanel.tsx';
import { fetchQuotaResets, fetchUsers, parseQuotaResetPage, parseUserPage } from '../../../src/presentation/admin/users-api.ts';
import { BAJA_TRANSFER, LAST_SUPER_ADMIN, REVOKE_CONFIRM_BODY, resetActorLabel, countText, historyCountText, lastActiveText, mergeUnique, sessionsRevokedDone } from '../../../src/presentation/admin/users-view.ts';

/**
 * T3923 / T3924 / T3926 / T3930 / T3933 (Feature 024, Bloque B, [GH:#179]; prototipo `claude/prototipos-024-bloque-b/` aprobado por Neo): «Cargar más» acumulativo (20 por pulsacion, un solo cursor), «Última vez activo»
 * solo para SUPER_ADMIN y OPERATOR («Sin dato» si nulo), historial de reinicios con «Cargar más» y copy real de «Cerrar sesión en todo dispositivo». Vistas con `renderToStaticMarkup`; el recorrido a 320/1024/1280 px es de Neo ([HUM]).
 * @implements REQ-USR24-001, REQ-USR24-002, REQ-USR24-004, REQ-USR24-007, REQ-USR24-009, EDGE-024-002, SC-024-002
 */
const REF = 'a0000000-0000-4000-8000-0000000000a1';
const self = (role: SelfView['role']): SelfView => ({ role, isRoot: role === 'SUPER_ADMIN', delegateId: 'd1' }) as SelfView;
const user = (n: number, extra: Record<string, unknown> = {}) => ({
  userRef: `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  username: `usuario_${n}`,
  status: 'ACTIVE',
  requestedAt: '2026-11-02T14:14:00.000Z',
  acceptedAt: null,
  deletedAt: null,
  deletionChannel: null,
  locked: false,
  quota: { scenes: { used: 1, limit: 10 }, assistant: { used: 2, limit: 200 }, suggestions: { used: 0, limit: 3 } },
  ...extra,
});
const panelSource = readFileSync('src/presentation/admin/UsersPanel.tsx', 'utf8');
afterEach(() => vi.unstubAllGlobals());

describe('T3923/T3924 «Cargar más» acumulativo [REQ-USR24-001, EDGE-024-002, SC-024-002]', () => {
  it('con 25 usuarios: la primera consulta pide 20, «Cargar más» pide solo con el ultimo cursor y acumula 25 sin duplicar; una consulta de red por pulsacion [EDGE-024-002, SC-024-002]', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url);
      const cursor = new URL(url, 'http://x').searchParams.get('cursor');
      const body = cursor === null ? { items: Array.from({ length: 20 }, (_, i) => user(i + 1)), nextCursor: 'c20', total: 25 } : { items: Array.from({ length: 6 }, (_, i) => user(i + 20)), nextCursor: null, total: 25 };
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    const first = await fetchUsers({ q: '', status: 'ALL', cursor: null });
    if (first.kind !== 'OK') throw new Error('primera pagina');
    expect(first.value.items).toHaveLength(20);
    const next = await fetchUsers({ q: '', status: 'ALL', cursor: first.value.nextCursor });
    if (next.kind !== 'OK') throw new Error('segunda pagina');
    expect(urls.map((u) => new URL(u, 'http://x').searchParams.get('limit'))).toEqual(['20', '20']);
    expect(urls).toHaveLength(2); // sin precarga
    const merged = mergeUnique(first.value.items, next.value.items, (i) => i.userRef); // el usuario 20 se repite en el borde y no se duplica
    expect(merged).toHaveLength(25);
    expect(new Set(merged.map((i) => i.userRef)).size).toBe(25);
    expect(merged.map((i) => i.username).slice(0, 3)).toEqual(['usuario_1', 'usuario_2', 'usuario_3']);
    expect(countText(25, merged.length)).toBe('Mostrando 25 de 25 usuarios');
  });
  it('«Mostrando N de TOTAL» usa el total del servidor', () => {
    expect(countText(25, 20)).toBe('Mostrando 20 de 25 usuarios');
    expect(countText(1, 1)).toBe('Mostrando 1 de 1 usuario');
  });
  it('la fuente no tiene pila de cursores, ni «Anterior»/«Siguiente»; guarda un solo cursor y oculta el boton al agotarse', () => {
    expect(panelSource).not.toMatch(/>\s*(Anterior|Siguiente)\s*<|cursorStack|cursors\b|pageIndex/);
    expect(panelSource).toMatch(/\[nextCursor, setNextCursor\] = useState<string \| null>\(null\)/); // un solo cursor
    expect(panelSource).toContain("listState === 'ready' && nextCursor !== null");
    expect(panelSource).toContain('Cargar más usuarios');
  });
});

describe('T3933 «Última vez activo» [REQ-USR24-007, INV-024-002]', () => {
  const page = parseUserPage({ items: [user(1, { lastActiveAt: '2026-12-13T18:40:00.000Z' }), user(2, { lastActiveAt: null }), user(3)], nextCursor: null, total: 3 })!;
  it('el cliente parsea lastActiveAt y trata null o ausente como «Sin dato»', () => {
    expect(page.items.map((i) => i.lastActiveAt)).toEqual(['2026-12-13T18:40:00.000Z', null, null]);
    expect(lastActiveText(null)).toBe('Sin dato');
    expect(lastActiveText('2026-12-13T18:40:00.000Z')).toMatch(/2026/);
    expect(parseUserPage({ items: [user(1, { lastActiveAt: 'no-es-fecha' })], nextCursor: null, total: 1 })).toBeNull();
  });
  it('el detalle muestra «Última vez activo» solo a SUPER_ADMIN y OPERATOR; SUPPORT nunca', () => {
    const render = (canSeeActivity: boolean): string => renderToStaticMarkup(h(UserDetail, { item: page.items[1]!, canAct: false, canSeeActivity, onSessionLost: () => undefined, onChanged: () => undefined, onRemoved: () => undefined }));
    expect(render(true)).toContain('Última vez activo');
    expect(render(true)).toContain('Sin dato');
    expect(render(false)).not.toContain('Última vez activo');
  });
  it('el panel calcula la visibilidad por rol: solo SUPER_ADMIN y OPERATOR', () => {
    expect(panelSource).toContain("self.role === 'SUPER_ADMIN' || self.role === 'OPERATOR'");
    expect(renderToStaticMarkup(h(UsersPanel, { self: self('SUPPORT'), onSessionLost: () => undefined }))).not.toContain('Última vez activo');
  });
});

describe('T3926 copy de «Cerrar sesión en todo dispositivo» [REQ-USR24-002, D24-01 = A]', () => {
  it('etiqueta, confirmacion y resultado dicen el efecto real (sesiones y enlaces; ni contrasena ni bloqueo) [REQ-USR24-002]', () => {
    expect(REVOKE_CONFIRM_BODY).toContain('enlaces de restablecimiento');
    expect(sessionsRevokedDone('marcela_r')).toContain('Su contraseña y el estado de la cuenta no cambiaron.');
    const html = renderToStaticMarkup(h(UserDetail, { item: parseUserPage({ items: [user(1)], nextCursor: null, total: 1 })!.items[0]!, canAct: true, onSessionLost: () => undefined, onChanged: () => undefined, onRemoved: () => undefined }));
    expect(html).toContain('Cerrar sesión en todo dispositivo');
    expect(html).not.toContain('Revocar sesiones');
    expect(html).not.toContain('user-revoke-help');
    expect(html).not.toContain('son acciones distintas');
    expect(html).not.toContain('Cierra todas sus sesiones');
  });
});

describe('T3930 historial de reinicios de cuota en el detalle [REQ-USR24-004]', () => {
  const body = { items: [{ id: 'r1', feature: 'ASSISTANT', resetAt: '2026-12-13T10:22:00.000Z', valueBefore: 188, valueAfter: 0, actorRef: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01' }], nextCursor: 'k1' };
  it('parsea la pagina, rechaza formas fuera de contrato y pide 10 por pulsacion con el ultimo cursor', async () => {
    expect(parseQuotaResetPage(body)?.items[0]).toMatchObject({ feature: 'ASSISTANT', valueBefore: 188, valueAfter: 0 });
    expect(parseQuotaResetPage({ ...body, items: [{ ...body.items[0], feature: 'OTRA' }] })).toBeNull();
    expect(parseQuotaResetPage({ ...body, nextCursor: 5 })).toBeNull();
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    expect((await fetchQuotaResets(REF, null)).kind).toBe('OK');
    expect((await fetchQuotaResets(REF, 'k1')).kind).toBe('OK');
    expect(urls).toEqual([`/api/admin/users/${REF}/quota-resets?limit=10`, `/api/admin/users/${REF}/quota-resets?limit=10&cursor=k1`]);
  });
  it('[HUM 024] el historial muestra el nombre o usuario del administrador, no el identificador opaco', () => {
    const named = { ...body, items: [{ ...body.items[0], actorName: ' ana.admin ' }] };
    expect(parseQuotaResetPage(named)?.items[0]?.actorName).toBe('ana.admin');
    expect(parseQuotaResetPage(body)?.items[0]?.actorName).toBeNull();
    expect(resetActorLabel('ana.admin')).toBe('Reiniciada por el administrador ana.admin');
    expect(resetActorLabel(null)).not.toMatch(/[0-9a-f]{8}/);
    expect(panelSource).toContain('resetActorLabel(row.actorName)');
    expect(panelSource).not.toContain('actorRef.slice');
  });
  it('el detalle de SUPER_ADMIN/OPERATOR incluye la seccion; SUPPORT no; una cuenta dada de baja explica por que no hay historial', () => {
    const item = parseUserPage({ items: [user(1)], nextCursor: null, total: 1 })!.items[0]!;
    const detail = (canSeeActivity: boolean): string => renderToStaticMarkup(h(UserDetail, { item, canAct: false, canSeeActivity, onSessionLost: () => undefined, onChanged: () => undefined, onRemoved: () => undefined }));
    expect(detail(true)).toContain('Historial de reinicios de cuota');
    expect(detail(false)).not.toContain('Historial de reinicios de cuota');
    const gone = renderToStaticMarkup(h(QuotaHistory, { userRef: REF, status: 'INACTIVE', username: 'x', refreshKey: 0, onSessionLost: () => undefined }));
    expect(gone).toContain('ya fue dada de baja');
    expect(historyCountText(3, 7)).toBe('Mostrando 3 de 7 reinicios');
  });
});

describe('T3943/T3942 baja administrativa: textos [REQ-USR24-009, REQ-USR24-010]', () => {
  it('ya no hay mensajes de bloqueo por hogar o mascotas compartidas; la guarda de la ultima cuenta SUPER_ADMIN tiene su texto', () => {
    expect(panelSource).not.toMatch(/BLOCKED_HOUSEHOLD|BLOCKED_PETS|OWNS-SHARED/);
    expect(panelSource).toContain("'ERR-USR24-LAST-SUPER-ADMIN'");
    expect(LAST_SUPER_ADMIN).toContain('última cuenta de superadministrador');
    expect(BAJA_TRANSFER).toContain('miembro activo más antiguo');
  });
});
