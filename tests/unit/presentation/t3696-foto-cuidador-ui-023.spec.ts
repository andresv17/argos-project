/**
 * T3696/T3697 (023, Bloque I, [GH:#112]; `care-action-photo` 0.1.0 APPROVED; prototipo T3691; B4 de Neo): UI opcional de la foto del cuidador. Sin jsdom (`renderToStaticMarkup`): selector (camara directa y galeria),
 * aviso de retencion junto a la foto (textos de retencion aprobados por Neo), panel de fallo (Reintentar, Marcar sin foto, Cancelar), tarjeta de la ficha y del enlace SIN foto igual que antes, clientes HTTP (token en el cuerpo,
 * multipart sin Content-Type propio, sin cookies), reduccion en el cliente a 2 MiB y el interruptor APAGADO por defecto.
 *
 * @implements REQ-FOT23-001, REQ-FOT23-002, REQ-FOT23-003, REQ-FOT23-004, REQ-FOT23-005, NFR-023-004
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { careProblemMessage, createCareApi, createCarePhotoApi, type CareOccurrenceView, type MyCareAccessView } from '../../../src/presentation/web/care-api.ts';
import { createCareLinkPublicApi, type CareLinkPublicView } from '../../../src/presentation/web/care-link-public-api.ts';
import * as v from '../../../src/presentation/web/care-link-public-view.ts';
import { CarePhotoPrepareError, prepareCarePhoto, type CarePhotoDecoder } from '../../../src/presentation/web/care-photo-reduce.ts';
import {
  CARE_PHOTO_OWNER_NOTICE,
  CARE_PHOTO_RETENTION_ACCOUNT,
  CARE_PHOTO_RETENTION_LINK,
  CARE_PHOTO_RETENTION_OWNER,
  CARE_PHOTO_VISIBILITY,
  CARE_PHOTO_TEXTS,
  CARE_PHOTO_UI_ENABLED,
  isAcceptedPhotoType,
  photoSizeText,
  purgeDateText,
} from '../../../src/presentation/web/care-photo-view.ts';
import { CarePhotoFailure, CarePhotoPicker, CarePhotoThumb } from '../../../src/presentation/web/components/CarePhoto.tsx';
import { OccurrenceCard } from '../../../src/presentation/web/components/CareOccurrences.tsx';
import { PublicReady } from '../../../src/presentation/web/components/CareLinkPublic.tsx';

const read = (path: string): string => readFileSync(path, 'utf8');
const noop = (): void => undefined;
const asyncNoop = async (): Promise<'ok'> => 'ok';
const ACTION = '77777777-7777-4777-8777-777777777701';
const PET = '44444444-4444-4444-8444-444444444401';
const TOKEN = 'Zq3-_kT9Lw0aB5nVx7YcD2eFhJ4mP6rS8uWgXiA1oQy';
const R_MEAL = '55555555-5555-4555-8555-000000000002';
const NOW = Date.parse('2026-11-29T10:00:00-05:00');

interface Call { readonly url: string; readonly init: RequestInit }
function fakeFetch(status: number, body: unknown, calls: Call[] = []): typeof fetch {
  return (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' } });
  }) as unknown as typeof fetch;
}

describe('interruptor: la interfaz esta ACTIVADA por orden de Neo (2026-12-11); el servidor sigue fail-closed', () => {
  it('CARE_PHOTO_UI_ENABLED es true y las pantallas crean el cliente real solo a traves de el (un carePhotoApi inyectado manda)', () => {
    expect(CARE_PHOTO_UI_ENABLED).toBe(true);
    expect(read('src/presentation/web/components/CarePhoto.tsx')).toMatch(/injected !== undefined \? injected : CARE_PHOTO_UI_ENABLED \?/);
    expect(read('src/presentation/web/pages/CareLinkPage.tsx')).toMatch(/api !== undefined \? api\.attachPhoto !== undefined : CARE_PHOTO_UI_ENABLED/);
  });

  it('los textos de retencion aprobados por Neo ya no llevan marcador PENDIENTE y la Politica de Privacidad no se toco', () => {
    const view = read('src/presentation/web/care-photo-view.ts');
    expect(view).not.toMatch(/PENDIENTE DE APROBACION DE NEO|_PENDING/);
    for (const name of ['CARE_PHOTO_RETENTION_ACCOUNT', 'CARE_PHOTO_RETENTION_OWNER', 'CARE_PHOTO_OWNER_NOTICE']) expect(view, name).toContain(`export const ${name} `);
    expect(CARE_PHOTO_RETENTION_ACCOUNT).toBe('Se borra sola cuando termine tu acceso de cuidador a esta mascota o en 90 días, lo que pase primero.');
    expect(CARE_PHOTO_RETENTION_ACCOUNT).toContain('lo que pase primero');
    expect(CARE_PHOTO_RETENTION_LINK).toBe('Se borra sola cuando termine tu enlace o en 90 días.');
    expect(CARE_PHOTO_RETENTION_OWNER).toContain('90 días');
    expect(CARE_PHOTO_OWNER_NOTICE('10 de marzo de 2027')).toContain('10 de marzo de 2027');
    expect(CARE_PHOTO_VISIBILITY).toBe('La ven el titular o co-propietario de la mascota y quien la subió.');
    expect(read('src/presentation/web/content/legal/privacy-content.ts')).not.toMatch(/foto del cuidador|care-action-photo/i);
  });

  it('se llama «foto», nunca «evidencia», en lo que ve el usuario', () => {
    const shown = Object.values(CARE_PHOTO_TEXTS).join(' ') + careProblemMessage('ERR-FOT23-TOO-LARGE') + careProblemMessage('ERR-FOT23-UNSUPPORTED-TYPE') + careProblemMessage('ERR-FOT23-DAILY-LIMIT') + careProblemMessage('ERR-FOT23-ALREADY-ATTACHED');
    expect(shown.toLowerCase()).not.toContain('evidencia');
    expect(shown).toContain('foto');
  });
});

describe('selector del cuidador: camara directa y galeria, opcional, retencion visible', () => {
  const picker = (file: File | null = null): string => renderToStaticMarkup(h(CarePhotoPicker, { idPrefix: 'p', file, onFile: noop, retention: CARE_PHOTO_RETENTION_LINK }));

  it('sin foto: «Foto (opcional)», ayuda, una entrada con capture=environment y otra de galeria, tipos JPEG/PNG/WebP', () => {
    const html = picker();
    expect(html).toContain('Foto');
    expect(html).toContain('(opcional)');
    expect(html).toContain(CARE_PHOTO_TEXTS.camera);
    expect(html).toContain(CARE_PHOTO_TEXTS.gallery);
    expect(html.match(/capture="environment"/g)).toHaveLength(1);
    expect(html.match(/accept="image\/jpeg,image\/png,image\/webp"/g)).toHaveLength(2);
    expect(html).toContain('aria-describedby="p-photo-help"');
    expect(html).not.toContain('Quitar foto');
    expect(html).not.toContain(CARE_PHOTO_RETENTION_LINK); // el aviso aparece junto a la foto elegida
  });

  it('con foto: nombre y peso, «Quitar foto» con nombre accesible y el aviso de retencion visible; sin blob: ni estilos manuales de mensaje', () => {
    const html = picker(new File([new Uint8Array(1_400_000)], 'plato-luna.jpg', { type: 'image/jpeg' }));
    expect(html).toContain('plato-luna.jpg · 1,4 MB');
    expect(html).toContain('aria-label="Quitar foto plato-luna.jpg"');
    expect(html).toContain(CARE_PHOTO_RETENTION_LINK);
    expect(html).toContain(CARE_PHOTO_VISIBILITY); // H-CONS-01: quien la ve, junto al aviso de retencion
    expect(html).not.toContain('blob:');
    expect(html).not.toMatch(/role="alert"|role="status"/); // los avisos solo salen por StatusBubble (T3014) y aqui no hay ninguno
  });

  it('tipos y pesos legibles; fecha de purga en dia civil de Bogota', () => {
    expect(['image/jpeg', 'image/png', 'image/webp'].every(isAcceptedPhotoType)).toBe(true);
    expect(['application/pdf', 'image/gif', 'image/heic', ''].some(isAcceptedPhotoType)).toBe(false);
    expect([photoSizeText(1_400_000), photoSizeText(320_000), photoSizeText(100)]).toEqual(['1,4 MB', '320 KB', '1 KB']);
    expect(purgeDateText('2027-03-10T04:00:00.000Z')).toBe('9 de marzo de 2027');
    expect(purgeDateText('no-fecha')).toBe('');
  });
});

describe('fallo de la foto con la tarea ya registrada: Reintentar, Marcar sin foto o Cancelar', () => {
  const panel = (canCancel: boolean): string => renderToStaticMarkup(h(CarePhotoFailure, { idPrefix: 'p', text: 'No pudimos subirla.', busy: false, canCancel, onRetry: noop, onSkip: noop, onCancel: noop }));
  it('tres salidas con la tarea registrada; sin «Cancelar» si ya no se puede revertir', () => {
    const html = panel(true);
    for (const text of [CARE_PHOTO_TEXTS.failedTitle, 'No pudimos subirla.', CARE_PHOTO_TEXTS.retry, CARE_PHOTO_TEXTS.markWithoutPhoto, CARE_PHOTO_TEXTS.cancelAction]) expect(html).toContain(text);
    expect(html).toContain('tabindex="-1"');
    expect(panel(false)).not.toContain(CARE_PHOTO_TEXTS.cancelAction);
    expect(panel(false)).toContain(CARE_PHOTO_TEXTS.retry);
  });
});

describe('tarjeta de la ficha (cuenta): sin foto identica a antes; con foto, selector y fallo', () => {
  const occ: CareOccurrenceView = { routineId: R_MEAL, kind: 'MEAL', title: 'Cena', doseAmount: null, doseUnit: null, instructions: null, occurrenceDate: '2026-11-29', occurrenceTime: '18:00', state: 'PENDING', logEntry: null };
  const access: MyCareAccessView = { petId: PET, caregiver: true, level: 'BASIC_LOG', defaultedToViewOnly: false, careUntil: null, canViewRoutines: true, canLogCare: true, canManageRoutines: false, clinicalPermissionsUnchanged: true };
  const card = (over: Partial<Parameters<typeof OccurrenceCard>[0]> = {}): string =>
    renderToStaticMarkup(h('ul', null, h(OccurrenceCard, { occ, access, busy: false, pending: null, onPending: noop, onLog: asyncNoop, onRevert: asyncNoop, petId: PET, errorText: null, ...over })));

  it('sin `photo` no hay ningun control de foto (flujo de siempre, REQ-FOT23-005)', () => {
    const html = card();
    expect(html).not.toContain('Foto');
    expect(html).not.toContain('capture=');
    expect(html).toContain('Marcar como hecho');
  });

  it('con `photo` aparece el selector opcional y el boton sigue siendo «Marcar como hecho» (sin foto elegida)', () => {
    const html = card({ photo: { failure: null, busy: false, onRetry: noop, onSkip: noop, onCancel: noop } });
    expect(html).toContain('(opcional)');
    expect(html).toContain(CARE_PHOTO_TEXTS.camera);
    expect(html).toContain('Marcar como hecho');
    expect(html).not.toContain(CARE_PHOTO_TEXTS.markWithPhoto);
  });

  it('tras registrar y fallar la foto, la tarjeta de ESA ocurrencia muestra el panel con las tres salidas (cancelar solo si se puede deshacer)', () => {
    const done: CareOccurrenceView = { ...occ, state: 'DONE', logEntry: { id: ACTION, status: 'DONE', late: false, performedAt: new Date(NOW).toISOString(), performedByDisplayName: null, performedByMe: true, note: '', revertedAt: null } };
    const photo = { failure: { key: `${R_MEAL}|18:00`, petId: PET, entryId: ACTION, file: new File([new Uint8Array(1)], 'a.jpg'), text: 'Se cortó la conexión.' }, busy: false, onRetry: noop, onSkip: noop, onCancel: noop };
    const html = card({ occ: done, photo });
    expect(html).toContain('Se cortó la conexión.');
    expect(html).toContain(CARE_PHOTO_TEXTS.retry);
    expect(html).toContain(CARE_PHOTO_TEXTS.markWithoutPhoto);
    const other = card({ occ: done, photo: { ...photo, failure: { ...photo.failure, key: 'otra|09:00' } } });
    expect(other).not.toContain('Se cortó la conexión.');
  });
});

describe('pantalla publica del enlace: foto opcional solo si se ofrece', () => {
  const view: CareLinkPublicView = {
    petName: 'Luna', label: 'María', expiresAt: '2026-12-01T20:00:00-05:00', next: null,
    routines: [{ routineId: R_MEAL, seriesId: R_MEAL, title: 'Cena', kind: 'MEAL', dose: null, unit: null, times: ['18:00'], instructions: null }],
    today: [{ routineId: R_MEAL, seriesId: R_MEAL, date: '2026-11-29', time: '18:00', status: 'OVERDUE', loggedBy: null, loggedAt: null, entryId: null, canRevert: false }],
  };
  const page = (photoFor?: Parameters<typeof PublicReady>[0]['photoFor']): string =>
    renderToStaticMarkup(h(PublicReady, { view, cards: v.publicCards(view), nowMs: NOW, busyKey: null, cardErrors: {}, notice: null, onMark: noop, onUndo: noop, photoFor }));

  it('sin photoFor no hay selector; con photoFor aparece con el aviso de retencion del enlace al elegir la foto y el boton cambia a «con foto»', () => {
    expect(page()).not.toContain('capture=');
    expect(page()).toContain('Marcar como hecha');
    const empty = page(() => ({ file: null, onFile: noop, failure: null, busy: false, onRetry: noop, onSkip: noop, onCancel: noop }));
    expect(empty).toContain(CARE_PHOTO_TEXTS.camera);
    expect(empty).toContain('Marcar como hecha');
    const chosen = page(() => ({ file: new File([new Uint8Array(10)], 'plato.jpg', { type: 'image/jpeg' }), onFile: noop, failure: null, busy: false, onRetry: noop, onSkip: noop, onCancel: noop }));
    expect(chosen).toContain(CARE_PHOTO_RETENTION_LINK);
    expect(chosen).toContain(CARE_PHOTO_TEXTS.markWithPhotoFem);
  });
});

describe('vista del dueno: miniatura de 80 px con aviso de retencion pendiente', () => {
  it('pinta el disparador accesible y el aviso con la fecha de purga', () => {
    const api = createCarePhotoApi(fakeFetch(200, {}));
    const html = renderToStaticMarkup(h(CarePhotoThumb, { api, meta: { actionId: ACTION, uploadedBy: 'LINK', createdAt: '2026-11-29T15:00:00.000Z', purgeAfter: '2027-02-27T15:00:00.000Z' }, title: '29/11 18:00' }));
    expect(html).toContain(`aria-label="${CARE_PHOTO_TEXTS.ownerOpen}: 29/11 18:00"`);
    expect(html).toContain(CARE_PHOTO_OWNER_NOTICE(purgeDateText('2027-02-27T15:00:00.000Z')));
    expect(html).toContain(CARE_PHOTO_VISIBILITY);
    expect(html).not.toMatch(/Camilo|María|enlace temporal/); // rotulo generico, sin nombres (INV-ENL15-009)
  });
});

describe('clientes HTTP', () => {
  it('cuenta: PUT crudo del Blob con X-Argos-Request, GET de la URL firmada y listado de metadatos por entryIds', async () => {
    const calls: Call[] = [];
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
    expect(await createCarePhotoApi(fakeFetch(200, { actionId: ACTION, purgeAfter: '2027-02-24T15:00:00.000Z' }, calls)).attach(ACTION, blob)).toEqual({ actionId: ACTION, purgeAfter: '2027-02-24T15:00:00.000Z' });
    expect(await createCarePhotoApi(fakeFetch(200, { url: 'https://media/x', expiresAt: 'z', purgeAfter: 'z' }, calls)).readUrl(ACTION)).toBe('https://media/x');
    expect(await createCarePhotoApi(fakeFetch(200, { photos: [{ actionId: ACTION, uploadedBy: 'ACCOUNT', createdAt: 'a', purgeAfter: 'b' }] }, calls)).list(PET, [ACTION, 'x'])).toHaveLength(1);
    expect(calls.map((c) => `${c.init.method} ${c.url}`)).toEqual([`PUT /api/care-actions/${ACTION}/photo`, `GET /api/care-actions/${ACTION}/photo`, `GET /api/pets/${PET}/care-photos?entryIds=${encodeURIComponent(`${ACTION},x`)}`]);
    expect(calls[0]!.init.body).toBe(blob);
    expect(new Headers(calls[0]!.init.headers).get('x-argos-request')).toBe('1');
    expect(new Headers(calls[0]!.init.headers).get('content-type')).toBe('image/jpeg');
    expect(createCareApi).toBeTypeOf('function');
  });

  it('cuenta: los errores del servidor salen por codigo (ERR-FOT23-*), sin datos del servidor', async () => {
    const api = createCarePhotoApi(fakeFetch(413, { code: 'ERR-FOT23-TOO-LARGE' }));
    await expect(api.attach(ACTION, new Blob([new Uint8Array(1)]))).rejects.toMatchObject({ code: 'ERR-FOT23-TOO-LARGE', status: 413 });
    expect(careProblemMessage('ERR-FOT23-DAILY-LIMIT')).toContain('límite de fotos de hoy');
  });

  it('enlace: multipart con token, actionId y photo en el CUERPO (nunca en la ruta), credentials omit, sin Content-Type propio y sin cookies', async () => {
    const calls: Call[] = [];
    const api = createCareLinkPublicApi(fakeFetch(200, { actionId: ACTION, purgeAfter: '2026-12-02T15:00:00.000Z' }, calls));
    expect(api.attachPhoto).toBeTypeOf('function');
    await api.attachPhoto!(TOKEN, ACTION, new Blob([new Uint8Array([9])], { type: 'image/jpeg' }));
    const [call] = calls;
    expect(call!.url).toBe('/api/care-links/photo');
    expect(call!.url).not.toContain(TOKEN);
    expect(call!.init.method).toBe('POST');
    expect(call!.init.credentials).toBe('omit');
    expect(call!.init.referrerPolicy).toBe('no-referrer');
    const headers = new Headers(call!.init.headers);
    expect([headers.get('x-argos-request'), headers.get('content-type'), headers.get('cookie')]).toEqual(['1', null, null]);
    const form = call!.init.body as FormData;
    expect([form.get('token'), form.get('actionId'), form.get('photo') instanceof Blob, [...form.keys()].sort()]).toEqual([TOKEN, ACTION, true, ['actionId', 'photo', 'token']]);
  });

  it('enlace: los errores del multipart llegan como CareLinkPublicError con el codigo del catalogo', async () => {
    const api = createCareLinkPublicApi(fakeFetch(429, { code: 'ERR-FOT23-DAILY-LIMIT' }));
    await expect(api.attachPhoto!(TOKEN, ACTION, new Blob([new Uint8Array(1)]))).rejects.toMatchObject({ code: 'ERR-FOT23-DAILY-LIMIT', status: 429 });
  });
});

describe('el cliente reduce a 2 MiB (B1: el servidor no recomprime)', () => {
  const decoder = (size: { width: number; height: number }, sizes: number[]): CarePhotoDecoder => async () => {
    const drawn: Array<[number, number]> = [];
    let n = 0;
    return {
      size,
      canvas: {
        drawScaled: (w, h2) => void drawn.push([w, h2]),
        toBlob: async (type) => new Blob([new Uint8Array(sizes[Math.min(n++, sizes.length - 1)]!)], { type }),
      },
    };
  };
  const file = new File([new Uint8Array(5_000_000)], 'grande.jpg', { type: 'image/jpeg' });

  it('una foto de 5 MB cabe tras bajar calidad; entrega un Blob <= 2 MiB y nunca el original', async () => {
    const out = await prepareCarePhoto(file, decoder({ width: 4000, height: 3000 }, [3_000_000, 2_500_000, 1_200_000]));
    expect(out.size).toBeLessThanOrEqual(2_097_152);
    expect(out).not.toBe(file);
  });
  it('lo que no cabe, no se lee o es demasiado pequeno lanza CarePhotoPrepareError y no se sube nada', async () => {
    await expect(prepareCarePhoto(file, decoder({ width: 4000, height: 3000 }, [9_000_000]))).rejects.toMatchObject({ reason: 'TOO_HEAVY' });
    await expect(prepareCarePhoto(file, async () => null)).rejects.toMatchObject({ reason: 'DECODE' });
    await expect(prepareCarePhoto(file, decoder({ width: 32, height: 32 }, [1000]))).rejects.toBeInstanceOf(CarePhotoPrepareError);
    await expect(prepareCarePhoto(file, decoder({ width: 32, height: 32 }, [1000]))).rejects.toMatchObject({ reason: 'TOO_SMALL' });
  });
});
