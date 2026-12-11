/**
 * T3656 (Feature 023, Bloque G, [GH:#141]): UI del contacto del lector del QR contra `emergency-finder-contact` 0.2.0 (APPROVED). Sin jsdom: marcado estatico del formulario y de la ficha publica,
 * validacion local, cliente HTTP con `fetch` simulado (envio publico sin cookie ni referente; listado `{contacts}`, leer y borrar con `X-Argos-Request`) y guardas de la fuente de la vista del titular.
 *
 * @implements REQ-QRC23-001, REQ-QRC23-002, REQ-QRC23-005, INV-023-005
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FinderContactForm, validateFinderForm } from '../../../src/presentation/web/components/FinderContactForm.tsx';
import { FinderContactsPanel } from '../../../src/presentation/web/components/FinderContactsPanel.tsx';
import { createFinderContactsApi, FinderContactsApiError, sendFinderContact } from '../../../src/presentation/web/finder-contact-api.ts';
import { LEGAL_DOCUMENTS } from '../../../src/domain/legal/legal-documents.ts';
import { FINDER_NOTICE } from '../../../src/presentation/web/finder-contact-texts.ts';
import { EmergencyPublicDocument } from '../../../src/presentation/web/pages/EmergencyPublicPage.tsx';
import { PRIVACY_CONTENT } from '../../../src/presentation/web/content/legal/privacy-content.ts';

const TOKEN = 'A'.repeat(43);
const VIEW = { petName: 'Luna', criticalAllergies: ['Penicilina'], contactPhones: [{ phone: '+573001234567' }], photoUrl: null };

const reply = (status: number, body?: unknown, headers: Record<string, string> = {}): Response => new Response(body === undefined ? null : JSON.stringify(body), { status, headers });

describe('T3656 formulario del lector (marcado)', () => {
  const markup = renderToStaticMarkup(h(FinderContactForm, { token: TOKEN, petName: 'Luna', onUnavailable: () => undefined }));
  it('[REQ-QRC23-001] tres campos con etiqueta, limites del contrato, aviso siempre visible y sin casilla legal', () => {
    expect(markup).toContain('¿Encontraste a Luna?');
    for (const id of ['finder-name', 'finder-contact', 'finder-note']) expect(markup).toContain(`for="${id}"`);
    expect(markup).toContain('maxLength="300"');
    expect(markup).toContain('0 de 300');
    expect(markup).not.toContain('type="checkbox"');
    expect(markup).toContain('aria-describedby="finder-notice"');
  });
  it('[REQ-QRC23-005] el aviso dice finalidad, 45 dias, quien lo ve, limite y como pedir el borrado; sin «terceros»', () => {
    const text = markup.replace(/<[^>]+>/g, ' ');
    for (const [term, detail] of FINDER_NOTICE.rows('Luna')) {
      expect(text).toContain(term);
      expect(text).toContain(detail.replace(/&/g, '&amp;'));
    }
    expect(text).toContain('45 días');
    expect(text).toContain(LEGAL_DOCUMENTS.privacy.contact); // B-3: el canal sale del mismo metadato que el marcador {contact} de la privacidad §13
    expect(readFileSync('src/presentation/web/finder-contact-texts.ts', 'utf8')).not.toContain('contacto@tipi.pet');
    expect(text).not.toContain('otras empresas'); // directiva 266: el detalle de proveedores vive en la Política §13
    expect(text).toContain('3 envíos por hora');
    expect(text).toContain('10 por día');
    expect(text).not.toMatch(/terceros/i);
  });
  it('[REQ-QRC23-001] la ficha publica pinta el formulario solo si la pagina aporta el token, y sin el no cambia', () => {
    const base = renderToStaticMarkup(h(EmergencyPublicDocument, { state: { kind: 'READY', view: VIEW } as never }));
    const withForm = renderToStaticMarkup(h(EmergencyPublicDocument, { state: { kind: 'READY', view: VIEW } as never, finderForm: { token: TOKEN, onUnavailable: () => undefined } }));
    expect(base).not.toContain('finder-contact-form');
    expect(withForm).toContain('finder-contact-form');
    expect(withForm).not.toContain(TOKEN); // el token solo viaja en la ruta del envio
  });
  it('[REQ-QRC23-001] la validacion local usa los limites del contrato y nombra el campo, nunca su valor', () => {
    expect(validateFinderForm('', 'ab', 'x'.repeat(301))).toEqual({ displayName: expect.any(String), contact: expect.any(String), note: expect.any(String) });
    expect(validateFinderForm('Marta', '3001234567', '')).toEqual({});
    expect(JSON.stringify(validateFinderForm('SECRETO'.repeat(20), 'ab', ''))).not.toContain('SECRETO');
  });
});

describe('T3656 cliente del envio publico', () => {
  it('[REQ-QRC23-001][INV-023-005] POST sin cookie ni referente ni cache, y traduce 202, 404, 422, 429 y fallos', async () => {
    let init: RequestInit | undefined;
    let url = '';
    const make = (status: number, body?: unknown) => async (u: RequestInfo | URL, i?: RequestInit) => {
      url = String(u);
      init = i;
      return reply(status, body);
    };
    expect(await sendFinderContact(TOKEN, { displayName: 'Marta', contact: '3001234567' }, make(202, { received: true }))).toEqual({ kind: 'OK' });
    expect(url).toBe(`/api/emergency/${TOKEN}/finder-contact`);
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    expect(await sendFinderContact(TOKEN, { displayName: 'a', contact: 'abc' }, make(404))).toEqual({ kind: 'NOT_FOUND' });
    expect(await sendFinderContact(TOKEN, { displayName: 'a', contact: 'abc' }, make(429))).toEqual({ kind: 'RATE_LIMITED' });
    expect(await sendFinderContact(TOKEN, { displayName: 'a', contact: 'abc' }, make(422, { code: 'ERR-SCHEMA-VALIDATION-FAILED' }))).toEqual({ kind: 'INVALID', field: null });
    expect(await sendFinderContact(TOKEN, { displayName: 'a', contact: 'abc' }, make(500))).toEqual({ kind: 'ERROR' });
    expect(await sendFinderContact(TOKEN, { displayName: 'a', contact: 'abc' }, async () => Promise.reject(new Error('red')))).toEqual({ kind: 'ERROR' });
  });
});

describe('T3656 vista del titular', () => {
  it('[REQ-QRC23-002] cliente: listado con envoltorio {contacts}, leer (POST) y borrar (DELETE) con X-Argos-Request', async () => {
    const calls: Array<{ url: string; method: string; csrf: string | undefined }> = [];
    const fetchImpl = async (u: RequestInfo | URL, i?: RequestInit): Promise<Response> => {
      calls.push({ url: String(u), method: String(i?.method), csrf: (i?.headers as Record<string, string> | undefined)?.['X-Argos-Request'] });
      if (i?.method === 'GET') return reply(200, { contacts: [{ id: 'fc_1', displayName: 'Marta', contact: '300', createdAt: '2026-12-11T15:20:00Z', readAt: null }] });
      if (i?.method === 'DELETE') return reply(204);
      return reply(200, { id: 'fc_1', readAt: '2026-12-11T16:00:00Z' });
    };
    const api = createFinderContactsApi(fetchImpl as typeof fetch);
    expect((await api.list('p1')).map((c) => c.id)).toEqual(['fc_1']);
    expect(await api.markRead('p1', 'fc_1')).toEqual({ id: 'fc_1', readAt: '2026-12-11T16:00:00Z' });
    await api.remove('p1', 'fc_1');
    expect(calls).toEqual([
      { url: '/api/pets/p1/finder-contacts', method: 'GET', csrf: '1' },
      { url: '/api/pets/p1/finder-contacts/fc_1/read', method: 'POST', csrf: '1' },
      { url: '/api/pets/p1/finder-contacts/fc_1', method: 'DELETE', csrf: '1' },
    ]);
    const denied = createFinderContactsApi((async () => reply(403)) as typeof fetch);
    await expect(denied.list('p1')).rejects.toMatchObject({ name: 'FinderContactsApiError', status: 403 });
    expect(new FinderContactsApiError(404).status).toBe(404);
  });
  it('[REQ-QRC23-002] el panel arranca cargando, con titulo propio y sin datos del lector', () => {
    const markup = renderToStaticMarkup(h(FinderContactsPanel, { petId: 'p1', petName: 'Luna' }));
    expect(markup).toContain('Contactos del QR');
    expect(markup).toContain('Cargando contactos');
  });
  it('[REQ-QRC23-005] fuente: contacto y nota como texto plano (sin enlaces ni HTML crudo), confirmacion con foco en «Cancelar» y Escape, borrado sin deshacer', () => {
    const src = readFileSync('src/presentation/web/components/FinderContactsPanel.tsx', 'utf8');
    expect(src).not.toMatch(/dangerouslySetInnerHTML|href=|<a /);
    expect(src).toContain("role=\"alertdialog\"");
    expect(src).toContain("event.key === 'Escape'");
    expect(src).toContain('cancelRef.current?.focus()');
    expect(readFileSync('src/presentation/web/finder-contact-texts.ts', 'utf8')).toContain('No se puede deshacer.');
  });
});

describe('T3656 politica de privacidad con QR y lector (condicion C-2 de /rama T3659)', () => {
  it('[REQ-QRC23-004] hay una seccion propia con finalidad, plazo de 45 dias, destinatarios, derechos y canal de supresion', () => {
    const section = PRIVACY_CONTENT.sections.find((s) => /QR/.test(s.heading) && /contacto/.test(s.heading));
    const text = JSON.stringify(section ?? null);
    expect(text).not.toBe('null');
    for (const needle of ['45 días', 'co-propietarios', '{contact}', 'otras empresas', 'proveedores que alojan', '3 envíos por hora', '10 por día']) expect(text).toContain(needle);
    expect(text).not.toMatch(/terceros/i);
    expect(PRIVACY_CONTENT.sections.map((s) => s.heading.split('.')[0])).toEqual(PRIVACY_CONTENT.sections.map((_, i) => String(i + 1)));
  });
});

describe('T3656 textos del formulario del lector (directiva 266 de Neo)', () => {
  it('sub sin «No necesitas cuenta», boton «Enviar» y aviso de «Para qué» sin la frase de proveedores (el detalle vive en la Política §13)', async () => {
    const { FINDER_FORM_TEXTS, FINDER_NOTICE } = await import('../../../src/presentation/web/finder-contact-texts.ts');
    expect(FINDER_FORM_TEXTS.sub).toBe('Deja cómo contactarte y avisamos a su familia.');
    expect(FINDER_FORM_TEXTS.submit).toBe('Enviar');
    const why = FINDER_NOTICE.rows('Luna').find(([term]) => term === 'Para qué');
    expect(why?.[1]).toBe('Solo para que el dueño de Luna pueda contactarte.');
  });
});
