/**
 * T3280 (022, Bloque E, #27): pruebas dirigidas de la Manada contra el CLIENTE real (`assistant-session.ts` + `assistant-api.ts` con `fetch` espiado, sin red): UN solo `petId` por petición (espía del
 * cuerpo y de la URL), cero cruce entre mascotas (turnos reiniciados, resumen/respuesta de otra mascota ausente de la carga útil, SC-022-008), mascota inaccesible → 404 uniforme y retorno al
 * selector, cero mascotas elegibles y cuota única por usuario (la misma cifra del servidor en ficha y Manada). El 404/IDOR del servidor ya lo cubre `tests/security/ai-assistant-022.security.spec.ts` (T3272).
 *
 * @implements REQ-IAD22-013, REQ-IAD22-014, INV-022-001, INV-022-002, EDGE-022-003, EDGE-022-017, SC-022-008
 */
import { describe, expect, it, vi } from 'vitest';
import { createAssistantApi } from '../../../src/presentation/web/assistant-api.ts';
import { askOnce, conversationFor, emptyConversation, type Conversation } from '../../../src/presentation/web/assistant-session.ts';

const LUNA = { id: '11111111-1111-4111-8111-111111111111', name: 'Luna' };
const TOBY = { id: '22222222-2222-4222-8222-222222222222', name: 'Toby' };
const problem = (code: string, status: number, extra: Record<string, unknown> = {}): Response => new Response(JSON.stringify({ code, ...extra }), { status, headers: { 'content-type': 'application/problem+json' } });
const answer = (text: string, remaining = 9): Response => new Response(JSON.stringify({ answer: text, refused: false, remainingQuota: remaining }), { status: 200, headers: { 'content-type': 'application/json' } });
const spyApi = (...responses: Response[]) => {
  const queue = [...responses];
  const spy = vi.fn(async () => queue.shift() ?? answer('sobra'));
  return { api: createAssistantApi(spy as unknown as typeof fetch), spy };
};
const sent = (spy: ReturnType<typeof vi.fn>, n = 0): { url: string; body: { question: string; turns?: Array<{ question: string; answer: string }> } } => {
  const [url, init] = spy.mock.calls[n] as [string, RequestInit];
  return { url, body: JSON.parse(String(init.body)) };
};
const withDraft = (conv: Conversation, draft: string): Conversation => ({ ...conv, draft });

describe('T3280 un solo petId por petición [REQ-IAD22-013]', () => {
  it('cada petición apunta a UNA mascota: un único UUID en la URL y ninguno en el cuerpo', async () => {
    const { api, spy } = spyApi(answer('uno'), answer('dos'));
    let conv = emptyConversation(LUNA.id);
    for (const [pet, q] of [[LUNA, 'peso?'], [LUNA, 'vacunas?']] as const) {
      const out = await askOnce(api, { pet, scope: 'HERD', conv: withDraft(conv, q), dailyLimit: 10, currentPetId: () => pet.id });
      if (out.kind === 'ANSWERED') conv = out.conv;
    }
    for (const n of [0, 1]) {
      const call = sent(spy, n);
      expect(call.url).toBe(`/api/pets/${LUNA.id}/assistant`);
      expect(JSON.stringify(call.body)).not.toContain(LUNA.id);
      expect(Object.keys(call.body).every((k) => k === 'question' || k === 'turns')).toBe(true);
    }
  });
});

describe('T3280 cero cruce entre mascotas [REQ-IAD22-014, SC-022-008, INV-022-001/002]', () => {
  it('al cambiar de mascota la conversación se ve vacía y NO viaja ningún turno de la anterior', async () => {
    const { api, spy } = spyApi(answer('Luna pesa 19 kg'), answer('Toby está al día'));
    let conv = emptyConversation(LUNA.id);
    const first = await askOnce(api, { pet: LUNA, scope: 'HERD', conv: withDraft(conv, '¿Peso de Luna?'), dailyLimit: 10, currentPetId: () => LUNA.id });
    expect(first.kind).toBe('ANSWERED');
    if (first.kind === 'ANSWERED') conv = first.conv;
    expect(conv.turns).toHaveLength(1);

    const forToby = conversationFor(conv, TOBY.id);
    expect(forToby.turns).toEqual([]);
    expect(forToby.draft).toBe('');
    const second = await askOnce(api, { pet: TOBY, scope: 'HERD', conv: withDraft(forToby, '¿Vacunas de Toby?'), dailyLimit: 10, currentPetId: () => TOBY.id });
    expect(second.kind).toBe('ANSWERED');
    const call = sent(spy, 1);
    expect(call.url).toBe(`/api/pets/${TOBY.id}/assistant`);
    expect(call.body.turns).toBeUndefined();
    expect(JSON.stringify(call.body)).not.toMatch(/Luna|19 kg|Peso de Luna/);
  });

  it('una respuesta que llega TRAS cambiar de mascota se descarta (STALE) y no entra en la conversación de la otra', async () => {
    const { api } = spyApi(answer('Luna pesa 19 kg'));
    let current: string = LUNA.id;
    const pending = askOnce(api, { pet: LUNA, scope: 'HERD', conv: withDraft(emptyConversation(LUNA.id), '¿Peso?'), dailyLimit: 10, currentPetId: () => current });
    current = TOBY.id; // el usuario cambió de mascota mientras respondía
    expect((await pending).kind).toBe('STALE');
  });

  it('[E1] el cliente NO envia turnos: solo { question } y UN petId (el servidor arma el contexto con el historial guardado de ESA mascota)', async () => {
    const { api, spy } = spyApi(answer('ok'));
    const turns = Array.from({ length: 8 }, (_, i) => ({ question: `p${i}`, answer: `r${i}`, refused: i === 3 }));
    await askOnce(api, { pet: LUNA, scope: 'HERD', conv: { petId: LUNA.id, turns, draft: 'siguiente', failure: null, fieldError: null }, dailyLimit: 10, currentPetId: () => LUNA.id });
    const body = sent(spy).body;
    expect(body).toEqual({ question: 'siguiente' });
    expect(JSON.stringify(spy.mock.calls)).not.toContain('p0');
  });
});

describe('T3280 mascota inaccesible → 404 uniforme y retorno al selector [EDGE-022-003, EDGE-022-017]', () => {
  it('[EDGE-022-017] ERR-PET-NOT-FOUND (mascota ajena, degradada o de hogar abandonado) es PET_GONE: vacía la conversación y pide elegir otra, sin código ni dato clínico', async () => {
    const { api } = spyApi(problem('ERR-PET-NOT-FOUND', 404));
    const out = await askOnce(api, { pet: TOBY, scope: 'HERD', conv: withDraft(emptyConversation(TOBY.id), 'hola'), dailyLimit: 10, currentPetId: () => TOBY.id });
    expect(out.kind).toBe('FAILED');
    if (out.kind !== 'FAILED') return;
    expect(out.failure.kind).toBe('PET_GONE');
    expect(out.failure.title).toBe('Ya no puedes ver el historial de Toby');
    expect(out.failure.body).toBe('Hemos vaciado la conversación. Elige otra mascota para seguir preguntando.');
    expect(JSON.stringify(out)).not.toContain('ERR-');
  });

  it('el 404 de «función apagada» (ERR-AI-DISABLED) NO se confunde con mascota inaccesible: pasa a gris', async () => {
    const { api } = spyApi(problem('ERR-AI-DISABLED', 404));
    const out = await askOnce(api, { pet: LUNA, scope: 'HERD', conv: withDraft(emptyConversation(LUNA.id), 'hola'), dailyLimit: 10, currentPetId: () => LUNA.id });
    expect(out.kind === 'FAILED' && out.failure.kind).toBe('DISABLED');
  });
});

describe('T3280 cuota única por usuario compartida con la ficha [INV-022-004, INV-022-005]', () => {
  it('la cifra que se muestra es la del servidor (remainingQuota), igual en ficha y Manada; no se calcula en el cliente', async () => {
    for (const scope of ['PET', 'HERD'] as const) {
      const { api } = spyApi(answer('ok', 7));
      const out = await askOnce(api, { pet: LUNA, scope, conv: withDraft(emptyConversation(LUNA.id), 'hola'), dailyLimit: 10, currentPetId: () => LUNA.id });
      expect(out.kind === 'ANSWERED' && out.remaining).toBe(7);
    }
  });

  it('el 429 de cuota (usuario o global) deja la cuota en 0 y conserva el historial de pantalla', async () => {
    const { api } = spyApi(problem('ERR-AI-QUOTA-EXCEEDED', 429, { scope: 'USER' }));
    const conv: Conversation = { petId: LUNA.id, turns: [{ question: 'a', answer: 'b', refused: false }], draft: 'otra', failure: null, fieldError: null };
    const out = await askOnce(api, { pet: LUNA, scope: 'HERD', conv, dailyLimit: 10, currentPetId: () => LUNA.id });
    expect(out.kind).toBe('FAILED');
    if (out.kind === 'FAILED') {
      expect(out.failure.kind).toBe('QUOTA');
      expect(out.remaining).toBe(0);
      expect(out.conv.turns).toHaveLength(1);
      expect(out.conv.draft).toBe('otra');
    }
  });

  it('el 503 conserva la pregunta en el campo y permite reintentar sin gastar cuota (remaining sin cambio)', async () => {
    const { api } = spyApi(problem('ERR-AI-UNAVAILABLE', 503));
    const out = await askOnce(api, { pet: LUNA, scope: 'PET', conv: withDraft(emptyConversation(LUNA.id), '¿Peso?'), dailyLimit: 10, currentPetId: () => LUNA.id });
    expect(out.kind === 'FAILED' && [out.failure.retry, out.conv.draft, out.remaining]).toEqual([true, '¿Peso?', null]);
  });
});

describe('T3280 pregunta inválida no llega al servidor', () => {
  it('vacía o de más de 500 caracteres: INVALID sin petición', async () => {
    const { api, spy } = spyApi();
    for (const bad of ['', '   ', 'x'.repeat(501)]) {
      const out = await askOnce(api, { pet: LUNA, scope: 'HERD', conv: withDraft(emptyConversation(LUNA.id), bad), dailyLimit: 10, currentPetId: () => LUNA.id });
      expect(out.kind).toBe('INVALID');
    }
    expect(spy).not.toHaveBeenCalled();
  });
});
