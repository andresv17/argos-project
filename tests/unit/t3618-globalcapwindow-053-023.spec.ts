/**
 * T3618 MEDIA-1 y BAJA-1 (023, ai-assistant 0.5.3 (i)): `globalCapWindow` del estado del Asistente y aviso de tope global por la ventana que bloquea.
 *
 * @implements REQ-CUP23-003, REQ-CUP23-004
 */
import { describe, expect, it } from 'vitest';
import { GetAssistantStatusUseCase, globalMonthlyKey, globalWindowKey } from '../../src/application/use-cases/ai-assistant-use-cases.ts';
import { globalCapNoticeFor, type QuotaView } from '../../src/presentation/web/assistant-view.ts';
import { createAssistantApi } from '../../src/presentation/web/assistant-api.ts';

type Key = { scope: string; subjectKey: string; day: string; kind: string };
const id = (k: Key): string => `${k.scope}|${k.subjectKey}|${k.day}|${k.kind}`;

function status(opts: { params?: Record<string, string>; counters?: (today: string) => Array<[Key, number]> }) {
  const today = '2026-12-10';
  const used = new Map<string, number>();
  for (const [k, n] of opts.counters?.(today) ?? []) used.set(id(k), n);
  const r = {
    adminParameters: { find: async (key: string) => (opts.params?.[key] === undefined ? null : { value: opts.params[key] }) },
    aiUsage: { used: async (k: Key) => used.get(id(k)) ?? 0, usedInMonth: async () => 0 },
    aiConsents: { find: async () => null },
  };
  const deps = { clock: { todayIsoDate: () => today }, ai: undefined, uow: { runInTransaction: async (fn: (x: unknown) => unknown) => fn(r) } };
  return new GetAssistantStatusUseCase(deps as never).execute("u1") as unknown as Promise<{ globalCapReached: boolean; globalCapWindow: string | null }>;
}
const P = { 'ai.global_quota_max': '10', 'ai.global_monthly_quota_max': '50', 'ai.global_quota_period': 'WEEK' };
const periodKey = (today: string) => globalWindowKey({ globalQuotaPeriod: 'WEEK' }, today);

describe('T3618 MEDIA-1: globalCapWindow en GetAssistantStatusUseCase', () => {
  it('REQ-CUP23-003: sin tope alcanzado: null y globalCapReached false (valor-1 en ambos)', async () => {
    const s = await status({ params: P, counters: (t) => [[periodKey(t), 9], [globalMonthlyKey(t), 49]] });
    expect(s).toMatchObject({ globalCapReached: false, globalCapWindow: null });
  });
  it('solo el global del periodo agotado (valor y valor+1): vale el periodo', async () => {
    for (const n of [10, 11]) expect(await status({ params: P, counters: (t) => [[periodKey(t), n]] })).toMatchObject({ globalCapReached: true, globalCapWindow: 'WEEK' });
  });
  it('solo el mensual global agotado (valor y valor+1): vale MONTH aunque el del periodo este libre', async () => {
    for (const n of [50, 51]) expect(await status({ params: P, counters: (t) => [[globalMonthlyKey(t), n]] })).toMatchObject({ globalCapReached: true, globalCapWindow: 'MONTH' });
  });
  it('ambos agotados: MONTH', async () => {
    expect(await status({ params: P, counters: (t) => [[periodKey(t), 10], [globalMonthlyKey(t), 50]] })).toMatchObject({ globalCapReached: true, globalCapWindow: 'MONTH' });
  });
});

describe('T3618 BAJA-1: el aviso usa globalCapWindow y no quota.period', () => {
  const q: QuotaView = { dailyLimit: 20, remaining: 6, monthlyLimit: 200, monthlyRemaining: 150, monthResetsLabel: 'el 1 de enero', period: 'DAY', periodResetsLabel: 'mañana' };
  it('MONTH con quota.period DAY: este mes y el 1 de enero, sin hoy ni mañana', () => {
    const text = globalCapNoticeFor('MONTH', q);
    expect(text).toBe('El asistente llegó este mes a su límite de consultas para todos. Vuelve el 1 de enero a las 00:00.');
    expect(text).not.toMatch(/hoy|mañana/);
  });
  it('WEEK usa la fecha del periodo; sin ventana (servidor 0.5.2) cae al periodo de la cuota', () => {
    expect(globalCapNoticeFor('WEEK', { ...q, period: 'WEEK', periodResetsLabel: 'el lunes' })).toBe('El asistente llegó esta semana a su límite de consultas para todos. Vuelve el lunes a las 00:00.');
    expect(globalCapNoticeFor(undefined, q)).toBe('El asistente llegó hoy a su límite de consultas para todos. Vuelve mañana a las 00:00.');
  });
  it('el cliente conserva globalCapWindow del estado y tolera su ausencia', async () => {
    const base = { enabled: true, consentRequired: false, noticeVersion: 'a', quota: { dailyLimit: 1, remaining: 1, resetsAt: 'x' }, globalCapReached: true, monthlyQuota: 1, monthlyRemaining: 1, limits: { maxQuestionChars: 1, maxOutputTokens: 1, maxTurns: 1 } };
    const get = async (extra: object) => createAssistantApi((async () => new Response(JSON.stringify({ ...base, ...extra }), { status: 200, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch).status();
    expect((await get({ globalCapWindow: 'MONTH' })).globalCapWindow).toBe('MONTH');
    expect((await get({})).globalCapWindow).toBeUndefined();
  });
});
