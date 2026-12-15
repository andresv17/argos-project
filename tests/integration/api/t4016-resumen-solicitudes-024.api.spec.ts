import { afterEach, describe, expect, it } from 'vitest';
import { runNotificationSweep } from '../../../src/application/use-cases/notification-sweep.ts';
import { runRegistrationSummary } from '../../../src/application/use-cases/admin-pending-notice.ts';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { createApi, type Api } from './api-harness.ts';

/**
 * T4016 (024, Bloque F, #188; D24-12 = A; REQ-PAR24-004, EDGE-024-014): una solicitud que llega dentro del intervalo NO se pierde; el barrido envia UN resumen al vencer, no duplica con dos barridos
 * y no envia si no hubo solicitudes retenidas (o si ya no hay pendientes). Solo conteo y enlace (INV-023-011).
 */
let api: Api | undefined;
afterEach(async () => {
  await api?.close();
  api = undefined;
});
const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const PASSWORD = 'Clave2026x!';
const registration = (username: string) => ({ username, displayName: 'Ana', password: PASSWORD, confirmPassword: PASSWORD, email: `${username}@ejemplo.com`, adultDeclaration: true, termsAccepted: true });
const setParam = (a: Api, key: string, value: string): void => {
  a.db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at) VALUES (?, ?, 'prueba', '2026-11-20T00:00:00.000Z') ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, value);
};
const state = (a: Api): { next_due_at: string | null; pending_count: number } | undefined => a.db.prepare('SELECT next_due_at, pending_count FROM registration_summary_state WHERE id = 1').get() as never;

async function boot(): Promise<{ a: Api; sender: MemoryEmailSender }> {
  const sender = new MemoryEmailSender();
  const a = await createApi(undefined, { email: { sender, publicBaseUrl: 'https://tipi.pet', adminNoticeRecipients: ['admin.uno@example.test'] } });
  api = a;
  setParam(a, 'email.admin_notice.enabled', 'true');
  setParam(a, 'email.admin_notice.min_interval_minutes', '60');
  return { a, sender };
}
const register = async (a: Api, username: string): Promise<void> => {
  await a.call('POST', '/api/auth/register', { body: registration(username), contract: false });
  await flush();
  await flush();
};

describe('T4016 resumen de solicitudes al vencer el intervalo [REQ-PAR24-004, EDGE-024-014]', () => {
  it('dos solicitudes dentro del intervalo: la primera avisa al instante, la segunda se retiene y el barrido envia el resumen al vencer, sin otro registro [EDGE-024-014, REQ-PAR24-004]', async () => {
    const { a, sender } = await boot();
    await register(a, 'ana.ruiz');
    expect(sender.sent).toHaveLength(1);
    await register(a, 'beto.b');
    expect(sender.sent).toHaveLength(1); // retenida
    expect(state(a)?.next_due_at).toBe('2026-11-05T13:00:00.000Z'); // primer aviso (12:00) + 60 min
    expect(state(a)?.pending_count).toBe(1);

    await runNotificationSweep(a.deps); // antes de vencer: nada
    await flush();
    expect(sender.sent).toHaveLength(1);

    a.clock.setClock('2026-11-05', '2026-11-05T13:01:00.000Z'); // pasa el intervalo de 60 min, sin otro registro
    await runNotificationSweep(a.deps);
    await flush();
    await flush();
    expect(sender.sent).toHaveLength(2);
    expect(sender.sent[1]!.text).toContain('2 solicitudes de cuenta esperan revisión');
    expect(sender.sent[1]!.text).toContain('https://tipi.pet/admin');
    for (const leaked of ['ana.ruiz', 'beto.b', '@ejemplo.com']) expect(sender.sent[1]!.text + sender.sent[1]!.html).not.toContain(leaked);
    expect(state(a)).toEqual({ next_due_at: null, pending_count: 0 });
  });

  it('no duplica: dos barridos seguidos (o simultaneos) al vencer envian un solo resumen', async () => {
    const { a, sender } = await boot();
    await register(a, 'ana.ruiz');
    await register(a, 'beto.b');
    a.clock.setClock('2026-11-05', '2026-11-05T13:01:00.000Z');
    const [first, second] = await Promise.all([runRegistrationSummary(a.deps), runRegistrationSummary(a.deps)]);
    await runNotificationSweep(a.deps);
    await flush();
    await flush();
    expect([first, second].filter(Boolean)).toHaveLength(1);
    expect(sender.sent).toHaveLength(2); // el aviso inmediato + UN resumen
  });

  it('no envia si no hubo solicitudes retenidas', async () => {
    const { a, sender } = await boot();
    await register(a, 'ana.ruiz');
    expect(state(a)).toBeUndefined();
    a.clock.setClock('2026-11-05', '2026-11-05T14:30:00.000Z');
    await runNotificationSweep(a.deps);
    await flush();
    expect(sender.sent).toHaveLength(1);
  });

  it('si al vencer ya no quedan pendientes (se decidieron), la reserva se consume y no sale nada', async () => {
    const { a, sender } = await boot();
    await register(a, 'ana.ruiz');
    await register(a, 'beto.b');
    a.db.prepare("UPDATE users SET account_status = 'REJECTED', decided_at = '2026-11-05T12:30:00.000Z' WHERE username IN ('ana.ruiz', 'beto.b')").run();
    a.clock.setClock('2026-11-05', '2026-11-05T13:01:00.000Z');
    expect(await runRegistrationSummary(a.deps)).toBe(false);
    expect(state(a)).toEqual({ next_due_at: null, pending_count: 0 });
    expect(sender.sent).toHaveLength(1);
  });

  it('una solicitud que llega ya vencido el intervalo envia el aviso normal y cubre lo retenido (sin resumen aparte)', async () => {
    const { a, sender } = await boot();
    await register(a, 'ana.ruiz');
    await register(a, 'beto.b');
    a.clock.setClock('2026-11-05', '2026-11-05T13:01:00.000Z');
    await register(a, 'caro.c');
    expect(sender.sent).toHaveLength(2);
    expect(sender.sent[1]!.text).toContain('3 solicitudes de cuenta esperan revisión');
    expect(state(a)).toEqual({ next_due_at: null, pending_count: 0 });
    await runNotificationSweep(a.deps);
    await flush();
    expect(sender.sent).toHaveLength(2);
  });
});
