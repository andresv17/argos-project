import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * T4013 (024, Bloque F, REQ-PAR24-002, `DEUDA-023-VERIFICAR-COOLDOWN-UI`): la espera de «Verificar correo» decrementa cada segundo contra un instante absoluto (reloj simulado),
 * llega a cero y reactiva el boton, limpia el temporizador al desmontar y anuncia a lectores SOLO al empezar y al terminar. Sin DOM: mini-ejecutor de hooks (como t3811b)
 * con planificador y reloj simulados; el contenedor devuelve la vista, de la que se leen las propiedades.
 */
interface Runtime {
  slots: unknown[];
  index: number;
  effects: Array<() => void | (() => void)>;
  cleanups: Array<() => void>;
  dirty: boolean;
}
const rt: Runtime = { slots: [], index: 0, effects: [], cleanups: [], dirty: false };
const clock = { nowMs: 1_000_000 };
const timers: Array<{ run: () => void; cleared: boolean }> = [];
const outcome = { value: { kind: 'REQUESTED' } as { kind: string; retryAfterSeconds?: number } };

vi.mock('react', async (importOriginal) => {
  const real = await importOriginal<typeof import('react')>();
  return {
    ...real,
    useState: (init: unknown) => {
      const i = rt.index++;
      if (!(i in rt.slots)) rt.slots[i] = typeof init === 'function' ? (init as () => unknown)() : init;
      return [rt.slots[i], (next: unknown) => { rt.slots[i] = typeof next === 'function' ? (next as (p: unknown) => unknown)(rt.slots[i]) : next; rt.dirty = true; }];
    },
    useMemo: (factory: () => unknown) => {
      const i = rt.index++;
      if (!(i in rt.slots)) rt.slots[i] = factory();
      return rt.slots[i];
    },
    useEffect: (effect: () => void | (() => void)) => {
      rt.index++;
      rt.effects.push(effect);
    },
  };
});
vi.mock('../../../src/presentation/web/browser-scheduler.ts', () => ({
  browserRenewal: {
    now: () => clock.nowMs,
    scheduler: {
      after: (run: () => void) => {
        const timer = { run, cleared: false };
        timers.push(timer);
        return () => { timer.cleared = true; };
      },
    },
  },
}));
vi.mock('../../../src/presentation/web/session.tsx', () => ({ useSession: () => ({ user: { emails: { primarySource: 'LOCAL', local: { address: 'a@b.co', verified: false }, google: null } } }) }));
vi.mock('../../../src/presentation/web/api.ts', () => ({ createAccountApi: () => ({}) }));
vi.mock('../../../src/presentation/web/self-emails.ts', () => ({
  readSelfEmails: (user: { emails: unknown }) => user.emails,
  requestOwnEmailVerification: async () => outcome.value,
}));

const mod = await import('../../../src/presentation/web/components/AccountEmailVerification.tsx');

interface ViewProps { cooldownSeconds: number; busy: boolean; announcement: string | null; onRequest: () => void }
/** Un render: ejecuta primero las limpiezas del render anterior y luego los efectos nuevos (como React al cambiar las dependencias). */
function render(): ViewProps {
  for (const cleanup of rt.cleanups) cleanup();
  rt.cleanups = [];
  rt.index = 0;
  rt.effects = [];
  const element = (mod.AccountEmailVerificationSection as () => { props: ViewProps })();
  for (const effect of rt.effects) {
    const cleanup = effect();
    if (typeof cleanup === 'function') rt.cleanups.push(cleanup);
  }
  return element.props;
}
const settle = async (): Promise<ViewProps> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  let props = render();
  while (rt.dirty) {
    rt.dirty = false;
    props = render();
  }
  return props;
};
/** Avanza el reloj simulado un segundo y dispara el ultimo temporizador vivo. */
async function tick(): Promise<ViewProps> {
  clock.nowMs += 1000;
  const live = timers.filter((t) => !t.cleared).at(-1)!;
  live.run();
  rt.dirty = false;
  let props = render();
  while (rt.dirty) {
    rt.dirty = false;
    props = render();
  }
  return props;
}

beforeEach(() => {
  rt.slots = [];
  rt.cleanups = [];
  rt.dirty = false;
  timers.length = 0;
  clock.nowMs = 1_000_000;
  outcome.value = { kind: 'REQUESTED' };
});

describe('T4013 funciones puras', () => {
  it('calcula contra un instante absoluto, sin acumular y sin negativos', () => {
    expect(mod.cooldownRemaining(1_060_000, 1_000_000)).toBe(60);
    expect(mod.cooldownRemaining(1_060_000, 1_000_001)).toBe(60);
    expect(mod.cooldownRemaining(1_060_000, 1_059_001)).toBe(1);
    expect(mod.cooldownRemaining(1_060_000, 1_060_000)).toBe(0);
    expect(mod.cooldownRemaining(1_060_000, 2_000_000)).toBe(0);
    expect(mod.cooldownCountdownText(42)).toBe('Puedes pedir otro enlace en 42 s.');
  });
});

describe('T4013 cuenta atras del contenedor [REQ-PAR24-002]', () => {
  it('decrementa cada segundo, llega a cero y reactiva el boton; anuncia solo al empezar y al terminar [REQ-PAR24-002]', async () => {
    let props = render();
    expect(props.cooldownSeconds).toBe(0);
    expect(props.announcement).toBeNull();
    props.onRequest();
    props = await settle();
    expect(props.cooldownSeconds).toBe(60);
    expect(props.announcement).toBe(mod.VERIFICATION_COUNTDOWN_START_MESSAGE);
    const announced = new Set<string | null>([props.announcement]);
    for (let expected = 59; expected >= 1; expected--) {
      props = await tick();
      expect(props.cooldownSeconds).toBe(expected);
      announced.add(props.announcement);
    }
    expect([...announced]).toEqual([mod.VERIFICATION_COUNTDOWN_START_MESSAGE]); // nada nuevo cada segundo
    props = await tick();
    expect(props.cooldownSeconds).toBe(0); // boton reactivado
    expect(props.announcement).toBe(mod.VERIFICATION_READY_MESSAGE);
    expect(timers.filter((t) => !t.cleared).length).toBeLessThanOrEqual(1);
  });

  it('un reloj que salta (pestana dormida) no acumula: se recalcula contra el instante absoluto', async () => {
    let props = render();
    props.onRequest();
    props = await settle();
    clock.nowMs += 41_500;
    timers.filter((t) => !t.cleared).at(-1)!.run();
    props = render();
    expect(props.cooldownSeconds).toBe(19);
  });

  it('al desmontar se limpia el temporizador pendiente', async () => {
    let props = render();
    props.onRequest();
    props = await settle();
    expect(timers.some((t) => !t.cleared)).toBe(true);
    for (const cleanup of rt.cleanups) cleanup(); // desmontaje
    expect(timers.every((t) => t.cleared)).toBe(true);
  });

  it('429 con espera <= 60 s cuenta atras desde Retry-After; > 60 s (limite por IP) no cuenta atras ni arma temporizador', async () => {
    outcome.value = { kind: 'COOLDOWN', retryAfterSeconds: 30 };
    let props = render();
    props.onRequest();
    props = await settle();
    expect(props.cooldownSeconds).toBe(30);
    props = await tick();
    expect(props.cooldownSeconds).toBe(29);

    rt.slots = [];
    rt.cleanups = [];
    timers.length = 0;
    outcome.value = { kind: 'COOLDOWN', retryAfterSeconds: 600 };
    props = render();
    props.onRequest();
    props = await settle();
    expect(props.cooldownSeconds).toBeGreaterThan(mod.VERIFICATION_COOLDOWN_SECONDS);
    expect(timers.filter((t) => !t.cleared)).toHaveLength(0);
  });

  it('mientras cuenta atras, volver a pulsar no repite la peticion', async () => {
    let props = render();
    props.onRequest();
    props = await settle();
    const before = props.cooldownSeconds;
    props.onRequest();
    props = await settle();
    expect(props.cooldownSeconds).toBe(before);
  });
});
