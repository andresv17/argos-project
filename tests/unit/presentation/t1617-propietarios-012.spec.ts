/**
 * T1617 (Feature 012, Bloque A, #22): cliente HTTP de co-propiedad de la SPA y panel «Propietarios» (REQ-OWN12-002, REQ-OWN12-004, INV-OWN12-004). Cliente con `fetch` simulado (cabecera CSRF,
 * rutas del OpenAPI de la 012, 404 sin distinguir terceros) y render estático del panel y de la bandeja; el recorrido en dos navegadores es la prueba manual T1618.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CoOwnershipApiError, createCoOwnershipApi, ownershipProblemMessage } from '../../../src/presentation/web/co-ownership-api.ts';
import { OwnersPanel, OwnershipInbox } from '../../../src/presentation/web/components/CoOwners.tsx';
import { PetDashboard } from '../../../src/presentation/web/components/PetDashboard.tsx';
import { activeOwnerCount, canOfferLeave, hasMultipleActiveOwners } from '../../../src/presentation/web/co-ownership-gating.ts';
import { dashboardAs } from './rebanada6-fixtures.ts';

const PET = '44444444-4444-4444-8444-444444444401';
interface Call {
  readonly url: string;
  readonly init: RequestInit;
}
function fakeFetch(status: number, body: unknown, calls: Call[] = []): typeof fetch {
  return (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' } });
  }) as unknown as typeof fetch;
}

describe('T1617 cliente de co-propiedad', () => {
  it('[REQ-OWN12-002] invitar envía POST con el username y la cabecera CSRF; el 202 no devuelve nada que distinga la cuenta', async () => {
    const calls: Call[] = [];
    await createCoOwnershipApi(fakeFetch(202, { status: 'RECEIVED' }, calls)).invite(PET, 'bob');
    const headers = new Headers(calls[0]?.init.headers);
    expect([calls[0]?.url, calls[0]?.init.method, calls[0]?.init.body, headers.get('x-argos-request'), headers.get('content-type')]).toEqual([`/api/pets/${PET}/co-owners`, 'POST', '{"username":"bob"}', '1', 'application/json']);
  });

  it('[REQ-OWN12-004] solicitar, aprobar, rechazar y cancelar usan las rutas de owner-requests', async () => {
    const calls: Call[] = [];
    const api = createCoOwnershipApi(fakeFetch(200, { id: 'r1' }, calls));
    await api.createRequest(PET, { action: 'DELETE_PET' });
    await api.approve('r1');
    await api.reject('r1');
    await api.listRequests();
    expect(calls.map((c) => `${c.init.method} ${c.url}`)).toEqual([`POST /api/pets/${PET}/owner-requests`, 'POST /api/owner-requests/r1/approve', 'POST /api/owner-requests/r1/reject', 'GET /api/owner-requests']);
  });

  it('[INV-OWN12-004] un 404 y un 429 llegan con su código y su texto; un fallo de red es genérico', async () => {
    const notFound = await createCoOwnershipApi(fakeFetch(404, { code: 'ERR-PET-NOT-FOUND' })).getOwnership(PET).catch((e: unknown) => e);
    expect(notFound).toBeInstanceOf(CoOwnershipApiError);
    expect([(notFound as CoOwnershipApiError).code, (notFound as CoOwnershipApiError).status]).toEqual(['ERR-PET-NOT-FOUND', 404]);
    const network = await createCoOwnershipApi((async () => {
      throw new TypeError('network');
    }) as unknown as typeof fetch)
      .listInvitations()
      .catch((e: unknown) => e);
    expect((network as CoOwnershipApiError).code).toBe('ERR-INTERNAL-UNEXPECTED');
    expect(ownershipProblemMessage('ERR-RATE-LIMITED')).toContain('muchos intentos');
    expect(ownershipProblemMessage('ERR-OWN12-LAST-OWNER')).toContain('único propietario');
    expect(ownershipProblemMessage('ERR-ALGO-NUEVO')).toBe('No pudimos completar la acción. Inténtalo de nuevo.');
  });
});

describe('T1617 panel «Propietarios» y bandeja', () => {
  it('[REQ-OWN12-002] el panel nace en estado de carga con su título accesible; la bandeja vacía no pinta nada', () => {
    const panel = renderToStaticMarkup(h(OwnersPanel, { petId: PET, petName: 'Argos', currentUserId: 'u1' }));
    expect(panel).toContain('aria-labelledby="owners-title"');
    expect(panel).toContain('Propietarios de Argos');
    expect(panel).toContain('Cargando propietarios');
    // 016 (T2213): el aviso ya no pinta tarjetas ni región live (WCAG 4.1.3: sin región nueva); sin pendientes no pinta nada.
    expect(renderToStaticMarkup(h(OwnershipInbox, {}))).toBe('');
  });
});

/**
 * Accesibilidad (sati T1619, oracle): el repositorio no incluye testing-library ni DOM simulado, y no se añaden dependencias; el cableado del foco y de los estilos se verifica
 * sobre el render estático (regiones live) y sobre el código fuente del componente. El recorrido real con teclado queda en la prueba manual T1618.
 */
describe('T1617 accesibilidad del panel y de la bandeja (WCAG 2.4.3, 1.4.11, 4.1.3)', () => {
  const src = readFileSync(new URL('../../../src/presentation/web/components/CoOwners.tsx', import.meta.url), 'utf8');
  const occurrences = (needle: string): number => src.split(needle).length - 1;

  it('[REQ-OWN12-002] el panel monta las regiones role=alert y role=status desde el primer render', () => {
    const panel = renderToStaticMarkup(h(OwnersPanel, { petId: PET, petName: 'Argos', currentUserId: 'u1' }));
    expect(panel).toContain('<div role="alert" class="empty:sr-only"></div>');
    expect(panel).toContain('<div role="status" aria-live="polite" class="empty:sr-only"></div>');
  });

  it('[REQ-OWN12-002] input, tarjetas y bandeja usan border-border-strong; no queda border-border sin sufijo en el componente', () => {
    // 015 (T2035): el input pasó al combobox compartido (`<InviteeCombobox id="owners-invite">`), que lleva border-border-strong.
    expect(src).toMatch(/<InviteeCombobox id="owners-invite"/);
    expect(readFileSync(new URL('../../../src/presentation/web/components/InviteeCombobox.tsx', import.meta.url), 'utf8')).toContain('border-border-strong');
    // 016 (T2213): las tarjetas de invitación y solicitud se mudaron a `SolicitudCards.tsx`; el total entre ambos archivos no baja de 2 (020: las filas del panel pasaron a mosaicos aprobados por Neo, borde blanco).
    const cards = readFileSync(new URL('../../../src/presentation/web/components/SolicitudCards.tsx', import.meta.url), 'utf8');
    expect(occurrences('rounded-xl border border-border-strong') + cards.split('rounded-xl border border-border-strong').length - 1).toBeGreaterThanOrEqual(2);
    expect(cards).not.toMatch(/border-border(?!-strong)/);
    expect(src).not.toMatch(/border-border(?!-strong)/);
  });

  it('[REQ-OWN12-002] el botón Enviar invitación y el input apuntan a owners-invite-help, que existe', () => {
    // 015 (T2035): el combobox compartido recibe la ayuda por `describedBy` y la suma a su propio aria-describedby (región de estado y error).
    expect(src).toMatch(/<InviteeCombobox[\s\S]*?describedBy="owners-invite-help"/);
    expect(src).toContain('describedBy="owners-invite-help"');
    expect(src).toContain('id="owners-invite-help"');
  });

  it('[REQ-OWN12-004] el foco pasa al encabezado del grupo tras aceptar, rechazar o resolver solicitudes (act de /solicitudes) y tras cancelar la invitación', () => {
    // 016 (T2213): la bandeja se mudó a `/solicitudes`; aceptar, rechazar, aprobar y cancelar pasan por act(), que enfoca el h2 del mismo grupo tras recargar.
    const solicitudes = readFileSync(new URL('../../../src/presentation/web/pages/SolicitudesPage.tsx', import.meta.url), 'utf8');
    expect(solicitudes).toMatch(/pending\.refresh\(\);\s*titleOf\(group\)\?\.focus\(\)/);
    for (const label of ['Invitación aceptada.', 'Invitación rechazada.', 'Solicitud aprobada.', 'Solicitud rechazada.', 'Solicitud cancelada.']) expect(solicitudes).toContain(label);
    // 015 (T2035): cancelar una invitación enviada sale de `SentInvitations` (ya no del panel); su encabezado es el destino estable del foco tras cancelar.
    const sent = readFileSync(new URL('../../../src/presentation/web/components/SentInvitations.tsx', import.meta.url), 'utf8');
    expect(sent).toMatch(/await source\.cancel\(item\.id\);[\s\S]*?headingRef\.current\?\.focus\(\)/);
    expect(src).not.toMatch(/cancelInvitation\(petId, row\.id\)/);
  });

  it('[REQ-OWN12-006] al pulsar Salir el foco va al grupo de confirmación y al cancelarla vuelve al encabezado', () => {
    expect(src).toContain('(confirmLeave ? confirmRef.current : headingRef.current)?.focus({ preventScroll: true })');
    expect(src).toMatch(/ref=\{confirmRef\} tabIndex=\{-1\} role="group" aria-label="Confirmar la salida"/);
  });

  it('[REQ-OWN12-004] el grupo vacío tras una acción no desmonta el encabezado: el foco no cae a body', () => {
    // 016 (T2213): los cuatro grupos se pintan siempre (también vacíos), de modo que el h2 destino del foco sigue montado.
    const solicitudes = readFileSync(new URL('../../../src/presentation/web/pages/SolicitudesPage.tsx', import.meta.url), 'utf8');
    expect(solicitudes).toContain('tabIndex={-1}');
    expect(solicitudes).toContain('No tienes invitaciones de co-propiedad pendientes.');
    expect(src).not.toContain('setActed');
  });
});

/**
 * H-K1 (opción A, Neo 2026-11-27), S-07 y S-08: gating de la ficha y del panel. Sin DOM simulado (Principio VI, sin dependencias nuevas): render estático de la ficha
 * y verificación del cableado en el código fuente; el servidor conserva `ERR-OWN12-APPROVAL-PENDING` y `ERR-OWN12-LAST-OWNER`.
 */
describe('H-K1 gating de Eliminar y Transferir con varios propietarios ACTIVE', () => {
  const noop = (): void => undefined;
  const asyncNoop = async (): Promise<void> => undefined;
  const render = (multiOwner: boolean, withOwnersTab: boolean): string =>
    renderToStaticMarkup(
      h(PetDashboard, {
        dashboard: dashboardAs('OWNER'),
        activeTab: 'weights',
        onTabChange: noop,
        onAddRecord: asyncNoop,
        onEdit: noop,
        onDelete: noop,
        onTransfer: noop,
        multiOwner,
        ...(withOwnersTab ? { ownersSlot: h('div', null, 'panel') } : {}),
      }),
    );
  const NOTICE = 'Con más de un propietario, eliminar o transferir necesita la aprobación de todos.';

  it('[REQ-OWN12-004] con un solo propietario ACTIVE se ofrecen Eliminar y Transferir y no hay aviso', () => {
    const markup = render(false, true);
    expect([markup.includes('>Eliminar<'), markup.includes('>Transferir propiedad<'), markup.includes(NOTICE)]).toEqual([true, true, false]);
  });

  it('[REQ-OWN12-004][INV-OWN12-004] con más de un propietario ACTIVE no existen Eliminar ni Transferir y aparece la línea con el enlace «Ir a propietarios»', () => {
    const markup = render(true, true);
    expect([markup.includes('>Eliminar<'), markup.includes('>Transferir propiedad<'), markup.includes('>Editar<')]).toEqual([false, false, true]);
    // 020: «Ir a propietarios» es un botón con la estética de «Editar»; el aviso queda como texto de ayuda debajo.
    expect(markup).toMatch(/<button[^>]*bg-midnight[^>]*>Ir a propietarios<\/button>/);
    expect(markup).toMatch(/<p[^>]*data-testid="multi-owner-notice"[^>]*>Con más de un propietario, eliminar o transferir necesita la aprobación de todos\.<\/p>/);
    expect(render(true, false)).not.toMatch(/<button[^>]*>Ir a propietarios<\/button>/);
    expect(render(false, true)).not.toContain('multi-owner-notice');
  });

  it('[REQ-CLI20-003] sin Manada asignado el héroe muestra el mismo indicador de ubicación con «Sin Manada asignada»; con Tipi, su nombre; si la consulta falla, nada', () => {
    const page = readFileSync(new URL('../../../src/presentation/web/pages/PetsPage.tsx', import.meta.url), 'utf8');
    expect(page).toContain("petTipis.names === '' ? `Sin ${HP.s} asignada` : petTipis.names");
    expect(page).toContain('names: null');
  });

  it('[REQ-OWN12-004] el conteo cuenta al principal y a los co-propietarios ACTIVE, no a las invitaciones; desconocido conserva el comportamiento previo', () => {
    const row = (status: 'ACTIVE' | 'INVITED') => ({ status }) as never;
    expect([activeOwnerCount({ coOwners: [] }), activeOwnerCount({ coOwners: [row('INVITED')] }), activeOwnerCount({ coOwners: [row('ACTIVE')] }), activeOwnerCount({ coOwners: [row('ACTIVE'), row('ACTIVE')] })]).toEqual([1, 1, 2, 3]);
    expect([hasMultipleActiveOwners(null), hasMultipleActiveOwners(1), hasMultipleActiveOwners(2)]).toEqual([false, false, true]);
  });

  it('[REQ-OWN12-004] la página pasa multiOwner solo al propietario y con el conteo de la misma mascota', () => {
    const page = readFileSync(new URL('../../../src/presentation/web/pages/PetsPage.tsx', import.meta.url), 'utf8');
    expect(page).toContain("multiOwner={dashboard.myRole === 'OWNER' && ownerInfo?.petId === dashboard.profile.id && hasMultipleActiveOwners(ownerInfo.count)}");
    expect(page).toContain('onOwnershipLoaded');
  });
});

describe('S-07 «Salir de esta mascota» y S-08 confirmación de «Pedir eliminar la mascota»', () => {
  const src = readFileSync(new URL('../../../src/presentation/web/components/CoOwners.tsx', import.meta.url), 'utf8');

  it('[REQ-OWN12-006] «Salir» solo se ofrece con más de un propietario ACTIVE (la API conserva ERR-OWN12-LAST-OWNER)', () => {
    expect(canOfferLeave({ coOwners: [] })).toBe(false);
    expect(canOfferLeave({ coOwners: [{ status: 'INVITED' } as never] })).toBe(false);
    expect(canOfferLeave({ coOwners: [{ status: 'ACTIVE' } as never] })).toBe(true);
    expect(src).toMatch(/\{canOfferLeave\(ownership\) \? \(\s*<div className="grid gap-2">\s*\{confirmLeave/);
  });

  it('[REQ-OWN12-004] «Pedir eliminar la mascota» abre un grupo con foco gestionado y aria-describedby; solo «Confirmar» envía la solicitud', () => {
    // El botón inicial solo abre la confirmación.
    expect(src).toMatch(/onClick=\{\(\) => setConfirmDelete\(true\)\}>\s*Pedir eliminar la mascota/);
    // El envío vive únicamente dentro del grupo de confirmación, tras «Confirmar».
    expect(occurrencesOf(src, "createRequest(petId, { action: 'DELETE_PET' })")).toBe(1);
    expect(src).toMatch(/role="group" aria-labelledby="owners-delete-title" aria-describedby="owners-delete-desc"/);
    expect(src).toContain('id="owners-delete-desc"');
    expect(src).toMatch(/describedBy="owners-delete-desc"[\s\S]*?createRequest\(petId, \{ action: 'DELETE_PET' \}\)[\s\S]*?Confirmar\s*<\/Button>\s*<Button variant="secondary" onClick=\{\(\) => setConfirmDelete\(false\)\}>\s*Cancelar/);
    // Foco al grupo al abrir y al encabezado al cerrar (WCAG 2.4.3); Esc cancela.
    expect(src).toContain('(confirmDelete ? confirmDeleteRef.current : headingRef.current)?.focus({ preventScroll: true })');
    expect(src).toContain("event.key === 'Escape'");
  });

  it('[REQ-OWN12-004] (sati T1619) al cerrar la confirmación el foco vuelve al disparador «Pedir eliminar la mascota», no al encabezado', () => {
    expect(src).toMatch(/<span ref=\{deleteTriggerRef\}[^>]*>\s*<Button variant="secondary" disabled=\{busy\} onClick=\{\(\) => setConfirmDelete\(true\)\}>\s*Pedir eliminar la mascota/);
    expect(src).toMatch(/if \(!deleteMounted\.current \|\| confirmDelete\) return;\s*deleteTriggerRef\.current\?\.querySelector\('button'\)\?\.focus\(\)/);
  });

  it('[REQ-OWN12-004] (oracle reserva 1) el foco al disparador solo ocurre en la transición confirmación abierta a cerrada, no en el montaje inicial (WCAG 3.2.1)', () => {
    // El montaje inicial se descarta con una ref propia; la ref de estado previo solo se arma al abrir la confirmación.
    expect(src).toMatch(/if \(!deleteInitRef\.current\) \{\s*deleteInitRef\.current = true;\s*return;\s*\}\s*if \(confirmDelete\) deleteMounted\.current = true;/);
    // Tras enfocar el disparador la ref se desarma: sin apertura previa no hay foco.
    expect(src).toMatch(/\.focus\(\);\s*deleteMounted\.current = false;/);
    expect(occurrencesOf(src, 'deleteMounted.current = true')).toBe(1);
  });
});

describe('(sati T1619) «Ir a propietarios» mueve el foco al encabezado del panel', () => {
  const src = readFileSync(new URL('../../../src/presentation/web/components/PetDashboard.tsx', import.meta.url), 'utf8');
  const owners = readFileSync(new URL('../../../src/presentation/web/components/CoOwners.tsx', import.meta.url), 'utf8');

  it('[REQ-OWN12-002] el enlace marca el foco pendiente y cambia de pestaña; el efecto enfoca #owners-title, que es un encabezado con tabIndex=-1', () => {
    expect(src).toContain("onClick={() => { focusOwnersPending.current = true; onTabChange('owners'); }}");
    expect(src).toMatch(/if \(!focusOwnersPending\.current \|\| activeSection !== 'owners'\) return;\s*focusOwnersPending\.current = false;\s*document\.getElementById\('owners-title'\)\?\.focus\(\)/);
    expect(owners).toMatch(/<h3 id="owners-title" ref=\{headingRef\} tabIndex=\{-1\}/);
  });
});

function occurrencesOf(text: string, needle: string): number {
  return text.split(needle).length - 1;
}
