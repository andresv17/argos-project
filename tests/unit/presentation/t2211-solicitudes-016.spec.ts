/**
 * T2211 [TEST] [GH:#87] (Feature 016, Bloque A) PRUEBAS ROJAS de la sección «Solicitudes» (`/solicitudes`): ROJAS porque `SolicitudesPage.tsx`, `SolicitudCards.tsx` y `countPendingRequests` aún no existen
 * (T2212/T2213). Diseño fijado por el acta `.specify/memory/audits/sati-016-bloqueA-2026-11-30.md`: quinto enlace en el mismo `flex-wrap`, conteo único, insignia solo con n > 0 y sin `aria-live`,
 * cuatro grupos con anclas, y las tarjetas de 012/008 movidas a componentes compartidos. Render estático (sin DOM simulado) y lectura de fuente, como el resto de la capa de presentación.
 *
 * @implements REQ-SOL16-001, REQ-SOL16-002, REQ-SOL16-003, INV-NOT16-001, INV-AUTH2-002, SC-016-001, SC-016-002
 */
import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { ChipRequestView } from '../../../src/presentation/web/chip-api.ts';
import type { CoOwnerInvitationView, OwnerRequestItem } from '../../../src/presentation/web/co-ownership-api.ts';
import { ShellHeader } from '../../../src/presentation/web/pages/AppShell.tsx';
import * as vm from '../../../src/presentation/web/view-model.ts';
import { invitationView } from './presentation-fixtures.ts';

type SolicitudesModule = typeof import('../../../src/presentation/web/pages/SolicitudesPage.tsx');
type CoOwnersModule = typeof import('../../../src/presentation/web/components/CoOwners.tsx');
type HouseholdsModule = typeof import('../../../src/presentation/web/pages/HouseholdsPage.tsx');

// Importación diferida: mientras el módulo no exista, cada prueba falla por su aserción (no todo el archivo por resolución).
const page = (await import('../../../src/presentation/web/pages/SolicitudesPage.tsx').catch(() => ({}))) as Partial<SolicitudesModule>;
const coOwners = (await import('../../../src/presentation/web/components/CoOwners.tsx')) as Partial<CoOwnersModule>;
const households = (await import('../../../src/presentation/web/pages/HouseholdsPage.tsx')) as Partial<HouseholdsModule>;

const read = (path: string): string => readFileSync(path, 'utf8');
const noop = (): void => undefined;
const inRouter = (el: ReactElement, path = '/solicitudes'): string => {
  const warn = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const out = renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] }, el));
  warn.mockRestore();
  return out;
};

const REQUEST: OwnerRequestItem = {
  id: 'r-1',
  action: 'DELETE_PET',
  status: 'PENDING',
  role: 'APPROVER',
  createdAt: '2026-11-30T10:00:00.000Z',
  expiresAt: '2026-12-07T10:00:00.000Z',
  petId: 'p-1',
  petName: 'Luna',
  requesterUsername: 'ana',
  approvers: [{ username: 'beto', vote: 'PENDING' }],
  canVote: true,
};
const MINE: OwnerRequestItem = { ...REQUEST, id: 'r-2', role: 'REQUESTER', canVote: false, petName: 'Nube', requesterUsername: 'yo' };
const CO_INVITATION: CoOwnerInvitationView = { coOwnerId: 'c-1', petName: 'Luna', invitedByUsername: 'ana', expiresAt: '2026-12-07T10:00:00.000Z' };
const CHIP: ChipRequestView = { id: 'k-1', action: 'CHIP_DISPUTE', status: 'UNDER_REVIEW', chipLast4: '4821', createdAt: '2026-11-30T10:00:00.000Z', expiresAt: '2026-12-30T10:00:00.000Z', outcome: null, resolvedAt: null };

const ready = <T>(items: readonly T[]): { kind: 'ready'; items: readonly T[] } => ({ kind: 'ready', items });
function view(over: Record<string, unknown> = {}): string {
  const props = {
    aprobaciones: ready([REQUEST, MINE]),
    coPropiedad: ready([CO_INVITATION]),
    tipi: ready([invitationView()]),
    disputas: ready([CHIP]),
    atLimit: false,
    pendingCount: 3,
    busy: false,
    notice: null,
    actionError: null,
    onApprove: noop,
    onReject: noop,
    onCancelRequest: noop,
    onCoAccept: noop,
    onCoDecline: noop,
    onTipiAccept: noop,
    onTipiDecline: noop,
    onRetry: noop,
    ...over,
  };
  return inRouter(h(page.SolicitudesView as never, props as never));
}
const section = (html: string, id: string): string => new RegExp(`<section[^>]*id="${id}"[\\s\\S]*?</section>`).exec(html)?.[0] ?? '';
const header = (pendingRequests: number, path = '/'): string => inRouter(h(ShellHeader, { displayName: 'Ana Rivas', pendingRequests, onLogout: noop } as never), path);
const nav = (html: string): string => /<nav aria-label="Principal"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? '';

describe('T2211 (1) conteo único (REQ-SOL16-003, SC-016-002)', () => {
  const count = (vm as unknown as { countPendingRequests?: (s: { tipiInvitations: readonly unknown[]; coOwnerInvitations: readonly unknown[]; ownerRequests: readonly { canVote: boolean; status: string }[] }) => number }).countPendingRequests;

  it('[REQ-SOL16-003] countPendingRequests suma invitaciones de Manada, invitaciones de co-propiedad y solicitudes con canVote PENDING/UNDER_REVIEW', () => {
    expect(typeof count).toBe('function');
    expect(count!({ tipiInvitations: [1, 2], coOwnerInvitations: [1], ownerRequests: [{ canVote: true, status: 'PENDING' }, { canVote: true, status: 'UNDER_REVIEW' }] })).toBe(5);
  });

  it('[REQ-SOL16-003] no cuenta solicitudes propias que solo se cancelan, ni las ya resueltas, ni las disputas de microchip', () => {
    expect(typeof count).toBe('function');
    expect(count!({ tipiInvitations: [], coOwnerInvitations: [], ownerRequests: [{ canVote: false, status: 'PENDING' }, { canVote: true, status: 'APPROVED' }, { canVote: true, status: 'EXPIRED' }] })).toBe(0);
  });

  it('[REQ-SOL16-003] AppShell y SolicitudesPage importan la misma función (una sola fuente del conteo)', () => {
    const shell = read('src/presentation/web/pages/AppShell.tsx');
    const solicitudes = read('src/presentation/web/pages/SolicitudesPage.tsx');
    expect(shell).toMatch(/countPendingRequests/);
    expect(solicitudes).toMatch(/countPendingRequests/);
    expect(read('src/presentation/web/view-model.ts')).toMatch(/export function countPendingRequests/);
  });
});

describe('T2211 (6) insignias y navegación (REQ-SOL16-003, SC-016-002, acta §1 y §2)', () => {
  it('[REQ-SOL16-003] quinto NavLink en el mismo nav, en el orden Mascotas, Solicitudes, Manadas, Respaldo, Acerca de, hacia /solicitudes', () => {
    const n = nav(header(0));
    const labels = [...n.matchAll(/<a [^>]*href="([^"]+)"[^>]*>/g)].map((m) => m[1]);
    expect(labels).toEqual(['/', '/solicitudes', '/households', '/backup', '/acerca-de']);
    const positions = ['Mascotas', 'Solicitudes', 'Manadas', 'Respaldo', 'Acerca de'].map((t) => n.indexOf(t));
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(positions.every((p) => p >= 0)).toBe(true);
  });

  it('[REQ-SOL16-003] la insignia data-pending-requests solo se pinta con n > 0, con texto visible aria-hidden y texto sr-only', () => {
    expect(header(0)).not.toContain('data-pending-requests');
    const dos = header(2);
    expect(dos).toContain('data-pending-requests="2"');
    expect(dos).toMatch(/data-pending-requests="2"[^>]*>\s*<span aria-hidden="true">2<\/span>\s*<span class="sr-only">2 pendientes<\/span>/);
    expect(header(1)).toContain('<span class="sr-only">1 pendiente</span>');
    const muchos = header(120);
    expect(muchos).toContain('<span aria-hidden="true">99+</span>');
    expect(muchos).toContain('más de 99 pendientes');
  });

  it('[REQ-SOL16-003] se elimina la insignia ámbar data-pending-invitations de «Manadas»; data-household-count se conserva', () => {
    const html = header(3, '/households');
    expect(html).not.toContain('data-pending-invitations');
    expect(html).toContain('data-household-count');
  });

  it('[SC-016-002] ninguna insignia del marco usa aria-live, role=status ni role=alert', () => {
    const n = nav(header(5));
    for (const banned of ['aria-live', 'role="status"', 'role="alert"', 'aria-atomic']) expect(n).not.toContain(banned);
  });
});

describe('T2211 (1)(2) SolicitudesPage: cuatro grupos, anclas y foco (REQ-SOL16-001, REQ-SOL16-002, SC-016-001)', () => {
  it('[REQ-SOL16-001] SolicitudesView agrupa los cuatro tipos con ids de ancla y h2 enfocables por programa (tabindex -1)', () => {
    expect(typeof page.SolicitudesView).toBe('function');
    const html = view();
    for (const [id, title] of [
      ['aprobaciones', 'Aprobaciones y solicitudes de propiedad'],
      ['co-propiedad', 'Invitaciones de co-propiedad recibidas'],
      ['tipi', 'Invitaciones de Manada recibidas'],
      ['disputas', 'Reclamaciones y disputas'],
    ] as const) {
      const sec = section(html, id);
      expect(sec, id).toContain(`aria-labelledby="${id}-title"`);
      expect(sec, id).toMatch(new RegExp(`<h2[^>]*id="${id}-title"[^>]*tabindex="-1"[^>]*>${title}</h2>`));
    }
    // Orden DOM = orden visual de lectura.
    const order = ['aprobaciones', 'co-propiedad', 'tipi', 'disputas'].map((id) => html.indexOf(`id="${id}"`));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('[REQ-SOL16-001] los cuatro grupos se pintan siempre (también cargando o vacíos) y el texto «Cargando…» marca aria-busy', () => {
    const cargando = view({ aprobaciones: { kind: 'loading' }, coPropiedad: { kind: 'loading' }, tipi: { kind: 'loading' }, disputas: { kind: 'loading' } });
    for (const id of ['aprobaciones', 'co-propiedad', 'tipi', 'disputas']) {
      expect(section(cargando, id), id).toContain('aria-busy="true"');
      expect(section(cargando, id), id).toContain('Cargando…');
    }
    expect(cargando).not.toContain('aria-live');
  });

  it('[REQ-SOL16-001] «Aprobaciones»: Aprobar/Rechazar si canVote, «Cancelar mi solicitud» si es propia PENDING, con nombre accesible que incluye la mascota', () => {
    const sec = section(view(), 'aprobaciones');
    expect(sec).toContain('aria-label="Aprobar solicitud de propiedad de Luna"');
    expect(sec).toContain('aria-label="Rechazar solicitud de propiedad de Luna"');
    expect(sec).toContain('aria-label="Cancelar mi solicitud de propiedad de Nube"');
    expect(sec).toContain('>Aprobar<');
    expect(sec).toContain('>Cancelar mi solicitud<');
    expect(sec).toContain('Eliminar la mascota');
  });

  it('[REQ-SOL16-001] «Co-propiedad» y «Tipi» ofrecen Aceptar/Rechazar con nombre accesible; «Disputas» no ofrece acciones', () => {
    const html = view();
    expect(section(html, 'co-propiedad')).toContain('aria-label="Aceptar la invitación para Luna"');
    expect(section(html, 'co-propiedad')).toContain('aria-label="Rechazar la invitación para Luna"');
    expect(section(html, 'tipi')).toContain('aria-label="Aceptar la invitación a la Manada Casa"');
    expect(section(html, 'tipi')).toContain('aria-label="Rechazar la invitación a la Manada Casa"');
    // 020 (T2792): el botón de ayuda (InfoTip) no es una acción sobre la solicitud.
    expect(section(html, 'disputas').replace(/<button[^>]*aria-label="Ayuda: [^>]*>[\s\S]*?<\/button>/g, '')).not.toContain('<button');
  });

  it('[REQ-SOL16-001][EDGE-011-016] en el tope de manadas «Aceptar» de Tipi queda deshabilitado con aria-describedby hacia el aviso, que existe', () => {
    const sec = section(view({ atLimit: true }), 'tipi');
    const button = /<button[^>]*disabled=""[^>]*>/.exec(sec)?.[0] ?? '';
    const ref = /aria-describedby="([^"]+)"/.exec(button)?.[1];
    expect(ref).toBe('invitations-limit-notice');
    expect(sec).toContain(`id="${ref}"`);
  });

  it('[REQ-SOL16-002] estados vacíos accionables por grupo y estado vacío global con enlace «Ver mis mascotas»', () => {
    const vacio = view({ aprobaciones: ready([]), coPropiedad: ready([]), tipi: ready([]), disputas: ready([]) });
    expect(section(vacio, 'aprobaciones')).toContain('No tienes aprobaciones ni solicitudes de propiedad pendientes.');
    expect(section(vacio, 'co-propiedad')).toContain('No tienes invitaciones de co-propiedad pendientes.');
    expect(section(vacio, 'tipi')).toContain('No tienes invitaciones de Manada pendientes.');
    expect(section(vacio, 'tipi')).toMatch(/<a [^>]*href="\/households"[^>]*>Ver mis Manadas<\/a>/);
    expect(section(vacio, 'disputas')).toContain('No tienes reclamaciones ni disputas de microchip.');
    expect(vacio).toContain('No tienes solicitudes pendientes.');
    expect(vacio).toMatch(/<a [^>]*href="\/"[^>]*>Ver mis mascotas<\/a>/);
  });

  it('[REQ-SOL16-002] con datos pero sin pendientes de la persona (solo solicitudes propias o disputas) el texto guía no promete una acción', () => {
    const soloPropias = view({ aprobaciones: ready([MINE]), coPropiedad: ready([]), tipi: ready([]), pendingCount: 0 });
    expect(soloPropias).toContain('No tienes nada pendiente de tu respuesta.');
    expect(soloPropias).not.toContain('que esperan tu respuesta');
    expect(view()).toContain('Invitaciones y aprobaciones que esperan tu respuesta.');
  });

  it('[REQ-SOL16-002] un grupo con error no tumba la página: role=alert con «Reintentar» y mensaje por grupo', () => {
    const html = view({ tipi: { kind: 'error' } });
    const sec = section(html, 'tipi');
    expect(sec).toMatch(/<div role="alert"[^>]*>(?:<svg[\s\S]*?<\/svg><div[^>]*><span[^>]*>[^<]*<\/span>)No pudimos cargar las invitaciones de Manada\. Tus datos siguen intactos\.<\/div>/);
    expect(sec).toContain('>Reintentar<');
    expect(section(html, 'co-propiedad')).toContain('aria-label="Aceptar la invitación para Luna"');
  });

  it('[REQ-SOL16-002] una sola región role=status para el resultado de las acciones, montada vacía; ninguna aria-live explícita', () => {
    const html = view();
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html).toMatch(/<div role="status" class="sr-only"><\/div>/);
    expect(view({ notice: 'Invitación aceptada.' })).toMatch(/<div role="status" class="sr-only">Invitación aceptada\.<\/div>/);
    expect(html).not.toContain('aria-live');
  });

  it('[REQ-SOL16-002] el error de una acción se muestra dentro de su grupo con role=alert', () => {
    const sec = section(view({ actionError: { group: 'co-propiedad', message: 'Algo cambió mientras decidías.' } }), 'co-propiedad');
    expect(sec).toMatch(/<div role="alert"[^>]*>(?:<svg[\s\S]*?<\/svg><div[^>]*><span[^>]*>[^<]*<\/span>)Algo cambió mientras decidías\.<\/div>/);
  });

  it('[REQ-SOL16-002][INV-AUTH2-002] la página enfoca el h2 del hash sin listeners de focus/visibilitychange/pageshow', () => {
    const src = read('src/presentation/web/pages/SolicitudesPage.tsx');
    expect(src).toMatch(/useLocation\(\)/);
    expect(src).toMatch(/location\.hash/);
    expect(src).toMatch(/-title/);
    expect(src).not.toMatch(/addEventListener\(\s*['"](focus|visibilitychange|pageshow)['"]/);
    expect(src).not.toMatch(/onFocus=|onPageShow/);
    expect(src).not.toMatch(/behavior:\s*['"]smooth['"]/);
  });
});

describe('T2211 (4) privacidad (INV-NOT16-001, acta §5.2)', () => {
  it('[INV-NOT16-001] «Disputas» muestra solo los últimos 4 dígitos y el estado: nunca el microchip completo ni a la contraparte', () => {
    const html = view({ disputas: ready([CHIP, { ...CHIP, id: 'k-2', action: 'CLAIM_CO_OWNERSHIP', outcome: 'RESOLVED_REJECTED' }]) });
    const sec = section(html, 'disputas');
    expect(sec).toContain('microchip terminado en 4821');
    expect(sec).toContain('En revisión por administración');
    expect(sec).toContain('Resuelta sin cambios');
    expect(/\d{9,}/.test(html.replace(/\d{4}-\d{2}-\d{2}/g, ''))).toBe(false);
  });

  it('[INV-NOT16-001] una solicitud de disputa de microchip en «Aprobaciones» no revela ni al solicitante ni a los demás titulares', () => {
    const dispute: OwnerRequestItem = { ...REQUEST, id: 'r-9', action: 'CHIP_DISPUTE', requesterUsername: 'contraparte', targetUsername: 'otro', approvers: [{ username: 'tercero', vote: 'PENDING' }] };
    const sec = section(view({ aprobaciones: ready([dispute]) }), 'aprobaciones');
    expect(sec).toContain('Disputa de microchip');
    for (const identity of ['contraparte', 'otro', 'tercero']) expect(sec, identity).not.toContain(identity);
  });
});

describe('T2211 (3) tarjetas movidas a componentes compartidos y enlaces (REQ-SOL16-003, SC-016-001)', () => {
  it('[REQ-SOL16-003] CoOwners.tsx ya no pinta las tarjetas de solicitud ni de invitación; las usa SolicitudesPage desde un módulo compartido', () => {
    const co = read('src/presentation/web/components/CoOwners.tsx');
    for (const gone of ['Aprobar', 'Cancelar mi solicitud', 'Aceptar la invitación para', 'function RequestRow', 'ownership-inbox-title']) expect(co, gone).not.toContain(gone);
    const shared = read('src/presentation/web/components/SolicitudCards.tsx');
    for (const kept of ['Aprobar', 'Cancelar mi solicitud', 'Aceptar la invitación para', 'microchip terminado en']) expect(shared, kept).toContain(kept);
    expect(read('src/presentation/web/pages/SolicitudesPage.tsx')).toMatch(/from '\.\.\/components\/SolicitudCards\.tsx'/);
  });

  it('[REQ-SOL16-003] la ficha muestra «Ver solicitudes» por mascota con pendientes, hacia la ancla correcta; sin pendientes no pinta nada', () => {
    expect(typeof coOwners.PendingRequestsNotice).toBe('function');
    const html = inRouter(h(coOwners.PendingRequestsNotice as never, { items: [{ petName: 'Luna', anchor: 'aprobaciones' }, { petName: 'Nube', anchor: 'co-propiedad' }] } as never), '/');
    expect(html).toContain('Tienes solicitudes pendientes de Luna.');
    expect(html).toMatch(/<a [^>]*href="\/solicitudes#aprobaciones"[^>]*aria-label="Ver solicitudes de Luna"[^>]*>Ver solicitudes<\/a>|<a [^>]*aria-label="Ver solicitudes de Luna"[^>]*href="\/solicitudes#aprobaciones"[^>]*>Ver solicitudes<\/a>/);
    expect(html).toContain('href="/solicitudes#co-propiedad"');
    expect(html).not.toContain('aria-live');
    expect(inRouter(h(coOwners.PendingRequestsNotice as never, { items: [] } as never), '/')).toBe('');
  });

  it('[REQ-SOL16-003] pendingByPet agrupa por mascota y elige #aprobaciones si hay solicitud, #co-propiedad si solo hay invitación; ignora las ya resueltas', () => {
    const pendingByPet = (vm as unknown as { pendingByPet?: (i: readonly { petName: string }[], r: readonly { petName?: string | null; status: string }[]) => readonly { petName: string; anchor: string }[] }).pendingByPet;
    expect(typeof pendingByPet).toBe('function');
    expect(pendingByPet!([{ petName: 'Nube' }, { petName: 'Luna' }], [{ petName: 'Luna', status: 'PENDING' }, { petName: 'Rex', status: 'APPROVED' }])).toEqual([
      { petName: 'Nube', anchor: 'co-propiedad' },
      { petName: 'Luna', anchor: 'aprobaciones' },
    ]);
  });

  it('[REQ-SOL16-003] HouseholdsPage enlaza a /solicitudes#tipi solo si hay invitaciones y deja de pintar la lista', () => {
    expect(typeof households.TipiInvitationsNotice).toBe('function');
    const uno = inRouter(h(households.TipiInvitationsNotice as never, { count: 1 } as never), '/households');
    expect(uno).toContain('Tienes 1 invitación pendiente de Manada.');
    expect(uno).toMatch(/<a [^>]*href="\/solicitudes#tipi"[^>]*>Ver invitaciones<\/a>/);
    expect(inRouter(h(households.TipiInvitationsNotice as never, { count: 3 } as never), '/households')).toContain('Tienes 3 invitaciones pendientes de Manada.');
    expect(inRouter(h(households.TipiInvitationsNotice as never, { count: 0 } as never), '/households')).toBe('');
    const src = read('src/presentation/web/pages/HouseholdsPage.tsx');
    expect(src).not.toContain('export function InvitationList');
    expect(src).not.toMatch(/<InvitationList\b/);
  });

  it('[REQ-SOL16-001] App.tsx declara /solicitudes con Guard y AppShell antes de la ruta comodín', () => {
    const app = read('src/presentation/web/App.tsx');
    expect(app).toMatch(/<Route path="\/solicitudes" element=\{<Guard><SolicitudesPage \/><\/Guard>\} \/>/);
    // 023 (T3559): el marco AppShell lo pone el layout compartido PortalLayout, que cubre `/solicitudes`.
    expect(app).toContain("'/solicitudes'");
    expect(app).toMatch(/<Route element=\{<PortalLayout/);
    expect(app.indexOf('path="/solicitudes"')).toBeLessThan(app.indexOf('path="*" element={<Navigate'));
  });
});

describe('T2211 (5) sin api = create*Api() por defecto en props (lección PR #101)', () => {
  it('[NFR-016-001] los archivos nuevos y movidos no usan create*Api() como valor por defecto y memoizan el cliente con useMemo', () => {
    for (const file of ['pages/SolicitudesPage.tsx', 'components/SolicitudCards.tsx', 'components/CoOwners.tsx', 'pages/AppShell.tsx', 'pages/HouseholdsPage.tsx']) {
      const src = read(`src/presentation/web/${file}`);
      expect(/=\s*create[A-Za-z0-9]*Api\s*\(/.test(src), file).toBe(false);
    }
    const solicitudes = read('src/presentation/web/pages/SolicitudesPage.tsx');
    expect(solicitudes).toMatch(/useMemo\(\(\) => coApiProp \?\? createCoOwnershipApi\(\), \[coApiProp\]\)/);
    expect(solicitudes).toMatch(/useMemo\(\(\) => chipApiProp \?\? createChipApi\(\), \[chipApiProp\]\)/);
    expect(read('src/presentation/web/pages/AppShell.tsx')).toMatch(/useMemo\(\(\) => createCoOwnershipApi\(\), \[\]\)/);
  });
});
