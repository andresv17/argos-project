/**
 * T3538 (023, simplificacion M1 de /mifune): el cupo mensual del asistente lo da el servidor. Tras una respuesta se relee `GET /api/assistant/status` (`refreshStatus`); si la reconsulta falla se conserva el ultimo estado conocido
 * (quien llama recibe `null`); tras un rechazo del turno no se decrementa nada en el cliente. Sin jsdom: se prueba el helper y se fija por fuente que el contenedor ya no copia la regla del servidor.
 *
 * @implements REQ-IAD22-001
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createAssistantApi } from '../../../src/presentation/web/assistant-api.ts';
import { refreshStatus } from '../../../src/presentation/web/assistant-session.ts';

const STATUS = { enabled: true, consentRequired: false, noticeVersion: 'ai-1', quota: { dailyLimit: 20, remaining: 17, resetsAt: '2026-12-08T05:00:00.000Z' }, globalCapReached: false, monthlyQuota: 200, monthlyRemaining: 148, limits: { maxQuestionChars: 500, maxOutputTokens: 512, maxTurns: 6 } };
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' } });

describe('T3538 refreshStatus (M1)', () => {
  it('SC-023-002: relee GET /api/assistant/status y devuelve el valor del servidor (mensual incluido)', async () => {
    const spy = vi.fn(async () => json({ ...STATUS, monthlyRemaining: 147 }));
    const fresh = await refreshStatus(createAssistantApi(spy as unknown as typeof fetch));
    expect(fresh?.monthlyRemaining).toBe(147);
    expect((spy.mock.calls[0] as unknown as [string, RequestInit])[0]).toBe('/api/assistant/status');
  });
  it('tras un rechazo el servidor no gasta el mensual: el valor releido es el mismo (no se decrementa)', async () => {
    const fresh = await refreshStatus(createAssistantApi((async () => json(STATUS)) as unknown as typeof fetch));
    expect(fresh?.monthlyRemaining).toBe(148);
  });
  it('si la reconsulta falla (red, 502 o forma invalida) devuelve null y no lanza', async () => {
    const bad = async (): Promise<Response> => { throw new TypeError('network'); };
    expect(await refreshStatus(createAssistantApi(bad as unknown as typeof fetch))).toBeNull();
    expect(await refreshStatus(createAssistantApi((async () => new Response('<html>', { status: 502 })) as unknown as typeof fetch))).toBeNull();
    expect(await refreshStatus(createAssistantApi((async () => json({ enabled: true })) as unknown as typeof fetch))).toBeNull();
  });
});

describe('T3538 contenedor AssistantChat', () => {
  const src = readFileSync('src/presentation/web/components/AssistantChat.tsx', 'utf8');
  it('ya no recalcula monthlyRemaining con la regla del servidor y reconsulta tras ANSWERED, conservando el estado si falla', () => {
    expect(src).not.toContain('s.monthlyRemaining - 1');
    expect(src).toMatch(/const fresh = await refreshStatus\(api\);\s*if \(fresh !== null\) setStatus\(fresh\);/);
  });
});
