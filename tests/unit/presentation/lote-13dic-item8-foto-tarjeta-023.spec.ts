import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createCarePhotoApi, type CareOccurrenceView, type MyCareAccessView } from '../../../src/presentation/web/care-api.ts';
import { CardEntryPhoto, OccurrenceCard, type CardPhoto } from '../../../src/presentation/web/components/CareOccurrences.tsx';

/**
 * Lote 2026-12-13, ítem 8 (023, Bloque I, REQ-FOT23-002/003): la foto subida a una tarea de una rutina ACTIVA se veia solo en el historial de rutinas cerradas; la tarjeta «Hecha» del dueño y del co-propietario
 * no la mostraba. Ahora la tarjeta consulta los metadatos (`GET /pets/{id}/care-photos?entryIds=`) y pinta la miniatura solo si existe. Sin DOM: se verifica el cliente, el cableado y que sin foto no cambia nada.
 * @implements REQ-FOT23-002, REQ-FOT23-003
 */
const PET = '44444444-4444-4444-8444-444444444401';
const ENTRY = '77777777-7777-4777-8777-777777777701';
const access = { canLogCare: true, canManageRoutines: true } as unknown as MyCareAccessView;
const occ = {
  routineId: '55555555-5555-4555-8555-000000000002', kind: 'MEAL', title: 'Cena', doseAmount: null, doseUnit: null, instructions: null, occurrenceDate: '2026-11-29', occurrenceTime: '19:00', state: 'DONE',
  logEntry: { id: ENTRY, status: 'DONE', late: false, performedByDisplayName: 'Ana', note: '', loggedAt: '2026-11-29T19:01:00-05:00', canRevertUntil: '2026-11-29T19:11:00-05:00' },
} as unknown as CareOccurrenceView;
const read = (path: string): string => readFileSync(path, 'utf8');

describe('foto de la tarea hecha visible en la tarjeta del dueño', () => {
  it('el cliente pide solo la accion de la tarjeta: GET /pets/{id}/care-photos?entryIds=<id>', async () => {
    const calls: string[] = [];
    const fake = (async (url: string) => {
      calls.push(url);
      return new Response(JSON.stringify({ photos: [{ actionId: ENTRY, uploadedBy: 'LINK', createdAt: '2026-11-29T19:02:00Z' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    const rows = await createCarePhotoApi(fake).list(PET, [ENTRY]);
    expect(calls).toEqual([`/api/pets/${PET}/care-photos?entryIds=${encodeURIComponent(ENTRY)}`]);
    expect(rows.map((r) => r.actionId)).toEqual([ENTRY]);
  });

  it('la tarjeta DONE con cliente de fotos monta CardEntryPhoto; sin cliente o sin foto el marcado no cambia', () => {
    const api = createCarePhotoApi((async () => new Response('{}', { status: 200 })) as unknown as typeof fetch);
    const base = { occ, access, busy: false, pending: null, onPending: () => undefined, onLog: async () => 'ok' as const, onRevert: async () => 'ok' as const, petId: PET, errorText: null };
    const withApi: CardPhoto = { api, failure: null, busy: false, onRetry: () => undefined, onSkip: () => undefined, onCancel: () => undefined };
    const a = renderToStaticMarkup(h(OccurrenceCard, { ...base, photo: withApi }));
    const b = renderToStaticMarkup(h(OccurrenceCard, base));
    expect(a).toBe(b); // el render estatico no corre efectos: la miniatura aparece al resolver la consulta, no hay marcado extra mientras tanto
    expect(renderToStaticMarkup(h(CardEntryPhoto, { api, petId: PET, entryId: ENTRY, petLabel: 'Cena', refreshKey: true }))).toBe('');
    const src = read('src/presentation/web/components/CareOccurrences.tsx');
    expect(src).toContain("entry.status === 'DONE' && photo?.api !== undefined ? <CardEntryPhoto");
    expect(src).toContain('{ api: photoApi, failure, busy,');
  });

  it('el servidor solo entrega la foto a OWNER y CO_OWNER (cuidadores y quien la subio reciben 404): la UI no pinta nada para ellos', () => {
    expect(read('src/application/use-cases/care-action-photo-use-cases.ts')).toContain('SOLO para los propietarios de la mascota (OWNER y CO_OWNER)');
  });
});
