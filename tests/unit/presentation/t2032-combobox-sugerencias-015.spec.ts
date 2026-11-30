import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { InviteeComboboxView } from '../../../src/presentation/web/components/InviteeCombobox.tsx';
import {
  INITIAL_INVITEE_STATE,
  INVITEE_NEUTRAL_INVITE_NOTICE,
  INVITEE_RATE_LIMITED_MESSAGE,
  createInviteeSearchRunner,
  inviteeAnnouncement,
  inviteeReducer,
  type InviteeAction,
  type InviteeState,
} from '../../../src/presentation/web/invitee-search.ts';
import { searchHouseholdInvitees, searchPetCoOwnerInvitees } from '../../../src/presentation/web/invitee-search-adapters.ts';
import { SEARCH_DEBOUNCE_MS } from '../../../src/presentation/web/use-debounced-value.ts';

/**
 * T2032 (4), (8 UI) y (21) (015, Bloque C, GH #88) pruebas ROJAS del combobox compartido (ADR-015-04): adaptador de búsqueda por alcance, cancelación de la petición previa,
 * anuncio y teclado con 8 sugerencias, mensaje neutro tras el 202 (EDGE-015-057) y texto único de 429 «Demasiadas búsquedas, prueba más tarde» (C8). Sin DOM simulado
 * (no hay dependencia nueva): render estático, reductor puro y lectura del código fuente. Los NOMBRES de los exports nuevos son la API SUPUESTA de la prueba (T2035).
 *
 * @implements REQ-INV15-003, REQ-INV15-005, EDGE-015-057; SC-015-009, SC-015-012
 */
const PET = '44444444-4444-4444-8444-444444444401';
const HOUSE = '33333333-3333-4333-8333-333333333301';
const SRC = (path: string): string => readFileSync(new URL(`../../../src/presentation/web/${path}`, import.meta.url), 'utf8');
const run = (actions: readonly InviteeAction[], from: InviteeState = INITIAL_INVITEE_STATE): InviteeState => actions.reduce(inviteeReducer, from);
const noop = (): void => undefined;
const view = (state: InviteeState): string =>
  renderToStaticMarkup(h(InviteeComboboxView, { id: 'invite-pet', label: 'Invitar por nombre de usuario', name: 'username', errors: {}, state, onType: noop, onKey: () => false, onPick: noop }));
const ready = (items: readonly string[], query = 'sug'): InviteeState => run([{ type: 'TYPE', query }, { type: 'REQUEST', requestId: 1 }, { type: 'RESULTS', requestId: 1, items }]);
const EIGHT = ['sug.01', 'sug.02', 'sug.03', 'sug.04', 'sug.05', 'sug.06', 'sug.07', 'sug.08'];

describe('T2032 (4) InviteeCombobox ARIA con 8 sugerencias (co-propiedad)', () => {
  it('[REQ-INV15-003][SC-015-009] cada sugerencia es role=option con id propio; ArrowDown recorre las 8 de forma circular y aria-activedescendant apunta a la activa; Escape cierra', () => {
    const down = { type: 'KEY', key: 'ArrowDown' } as const;
    const seven = run(Array(8).fill(down), ready(EIGHT));
    expect(seven.activeIndex).toBe(7);
    expect(run(Array(9).fill(down), ready(EIGHT)).activeIndex).toBe(0);
    const markup = view(seven);
    expect(markup).toMatch(/aria-activedescendant="invite-pet-option-7"/);
    expect((markup.match(/role="option"/g) ?? []).length).toBe(8);
    expect(markup).toMatch(/<li[^>]*id="invite-pet-option-7"[^>]*aria-selected="true"/);
    expect(run([{ type: 'KEY', key: 'Escape' }], seven)).toMatchObject({ open: false, activeIndex: -1 });
  });

  it('[REQ-INV15-003][NFR-015-001] el anuncio cuenta las sugerencias y la espera de escritura sigue en 300 ms (antirrebote)', () => {
    expect(inviteeAnnouncement(ready(EIGHT))).toBe('8 usuarios disponibles. Usa las flechas para elegir.');
    expect(SEARCH_DEBOUNCE_MS).toBe(300);
  });
});

describe('T2032 (4) adaptador de búsqueda por alcance y cancelación de la petición previa (ADR-015-04)', () => {
  it('[REQ-INV15-003] el adaptador de co-propiedad consulta GET /pets/{petId}/co-owner-invitees con q recortado, pasa la señal y devuelve solo los usernames', async () => {
    const calls: Array<{ path: string; init: { params: { path: Record<string, string>; query: { q: string } }; signal?: AbortSignal } }> = [];
    const api = {
      GET: async (path: string, init: (typeof calls)[number]['init']) => {
        calls.push({ path, init });
        return { data: [{ username: 'ana' }, { username: 'ben' }], response: new Response(null, { status: 200 }) };
      },
    };
    const controller = new AbortController();
    const names = await searchPetCoOwnerInvitees(api as unknown as Parameters<typeof searchPetCoOwnerInvitees>[0], PET)('  ped ', controller.signal);
    expect(names).toEqual(['ana', 'ben']);
    expect(calls).toHaveLength(1);
    expect([calls[0]!.path, calls[0]!.init.params.path['petId'], calls[0]!.init.params.query.q, calls[0]!.init.signal]).toEqual(['/pets/{petId}/co-owner-invitees', PET, 'ped', controller.signal]);
  });

  it('[REQ-INV15-003] el adaptador del Tipi conserva GET /households/{householdId}/invitees y su forma {items:[{username}]}', async () => {
    const api = { GET: async () => ({ data: { items: [{ username: 'ana' }] }, response: new Response(null, { status: 200 }) }) };
    const names = await searchHouseholdInvitees(api as unknown as Parameters<typeof searchHouseholdInvitees>[0], HOUSE)('ped', new AbortController().signal);
    expect(names).toEqual(['ana']);
  });

  it('[EDGE-015-009] [REQ-INV15-003] una consulta nueva cancela la anterior: su señal queda abortada y su resultado, aunque llegue, se descarta (null); solo la última se entrega', async () => {
    const pending: Array<{ q: string; signal: AbortSignal; resolve: (names: string[]) => void }> = [];
    const runner = createInviteeSearchRunner((q, signal) => new Promise<string[]>((resolve) => pending.push({ q, signal, resolve })));
    const first = runner.run('ped');
    const second = runner.run('pedr');
    expect([pending[0]!.signal.aborted, pending[1]!.signal.aborted]).toEqual([true, false]);
    pending[1]!.resolve(['pedro.a']);
    pending[0]!.resolve(['pedro.viejo']);
    expect([await first, await second]).toEqual([null, ['pedro.a']]);
  });

  it('[REQ-INV15-003] cancel() aborta la petición en vuelo; un AbortError de la petición obsoleta no se propaga y cualquier otro error sí', async () => {
    const signals: AbortSignal[] = [];
    const runner = createInviteeSearchRunner((_q, signal) => {
      signals.push(signal);
      return new Promise<string[]>((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))));
    });
    const inFlight = runner.run('ped');
    runner.cancel();
    expect(signals[0]!.aborted).toBe(true);
    expect(await inFlight).toBeNull();
    const failing = createInviteeSearchRunner(async () => {
      throw new Error('red');
    });
    await expect(failing.run('ped')).rejects.toThrow('red');
  });
});

describe('T2032 (21) C8 texto único de 429 en ambos combobox', () => {
  it('[EDGE-015-010] [REQ-INV15-005][C8] el texto de 429 es «Demasiadas búsquedas, prueba más tarde», se anuncia en la región status y se muestra visible; el literal antiguo ya no existe', () => {
    const limited = run([{ type: 'TYPE', query: 'ped' }, { type: 'REQUEST', requestId: 1 }, { type: 'FAILED', requestId: 1, rateLimited: true }]);
    expect(INVITEE_RATE_LIMITED_MESSAGE).toBe('Demasiadas búsquedas, prueba más tarde');
    expect(inviteeAnnouncement(limited)).toBe('Demasiadas búsquedas, prueba más tarde');
    const markup = view(limited);
    expect(markup).toMatch(/<p[^>]*role="status"[^>]*>Demasiadas búsquedas, prueba más tarde<\/p>/);
    expect(markup).toMatch(/<p class="text-sm text-red-800">Demasiadas búsquedas, prueba más tarde<\/p>/);
    expect(markup).not.toContain('Hiciste muchas búsquedas');
  });

  it('[REQ-INV15-005][C8] un solo componente sirve a co-propiedad y al Tipi: ninguno de los dos fija otro texto de 429', () => {
    for (const file of ['components/InviteeCombobox.tsx', 'components/CoOwners.tsx', 'pages/HouseholdsPage.tsx', 'invitee-search.ts']) expect(SRC(file)).not.toMatch(/Hiciste muchas|búsquedas seguidas/);
    expect(SRC('components/CoOwners.tsx')).toContain('<InviteeCombobox');
    expect(SRC('pages/HouseholdsPage.tsx')).toContain('<InviteeCombobox');
  });
});

describe('T2032 (8 UI) EDGE-015-057 mensaje neutro tras el 202', () => {
  it('[EDGE-015-057] el mensaje es «Si la cuenta puede recibir la invitación, aparecerá en la lista» y los dos flujos lo usan, sin confirmar existencia', () => {
    expect(INVITEE_NEUTRAL_INVITE_NOTICE).toBe('Si la cuenta puede recibir la invitación, aparecerá en la lista');
    expect(SRC('components/CoOwners.tsx')).toContain('INVITEE_NEUTRAL_INVITE_NOTICE');
    expect(SRC('pages/HouseholdsPage.tsx')).toContain('INVITEE_NEUTRAL_INVITE_NOTICE');
    expect(SRC('components/CoOwners.tsx')).not.toContain('Si ese nombre de usuario puede recibir la invitación');
  });
});
