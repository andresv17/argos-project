import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * T3811 (023, ajuste tras [HUM]): en React StrictMode (doble montaje en dev) `VerifyEmailPage` debe leer el token del fragmento UNA vez y llamar `verifyEmail` UNA vez;
 * el estado final es «Listo. Tu correo quedó confirmado.». Sin DOM en este entorno: un mini-ejecutor de hooks reproduce el ciclo de StrictMode
 * (doble render inicial, efectos, limpieza, efectos de nuevo, con estado y refs conservados). REQ-AUT23-010, EDGE-023-021.
 */
const TOKEN = 'tokenSecretoDeVerificacion_0123456789-abcdef';

interface Runtime {
  slots: unknown[];
  index: number;
  effects: Array<() => void | (() => void)>;
  rerender: boolean;
}
const rt: Runtime = { slots: [], index: 0, effects: [], rerender: false };
const verifyEmail = vi.fn<(token: string) => Promise<void>>();

vi.mock('react', async (importOriginal) => {
  const real = await importOriginal<typeof import('react')>();
  return {
    ...real,
    useState: (init: unknown) => {
      const i = rt.index++;
      if (!(i in rt.slots)) rt.slots[i] = typeof init === 'function' ? (init as () => unknown)() : init;
      return [rt.slots[i], (next: unknown) => { rt.slots[i] = next; rt.rerender = true; }];
    },
    useRef: (init: unknown) => {
      const i = rt.index++;
      if (!(i in rt.slots)) rt.slots[i] = { current: init };
      return rt.slots[i];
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
vi.mock('../../../src/presentation/web/email-invitations-api.ts', () => ({
  createEmailInvitationsApi: () => ({ verifyEmail, resendVerification: vi.fn() }),
}));

const { VerifyEmailPage, VERIFY_OK_MESSAGE, VERIFY_INVALID_MESSAGE } = await import('../../../src/presentation/web/pages/VerifyEmailPage.tsx');

function textOf(node: unknown): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  const props = (node as { props?: { children?: unknown } }).props;
  return textOf(props?.children);
}
function render(): unknown {
  rt.index = 0;
  rt.effects = [];
  return (VerifyEmailPage as () => unknown)();
}
/** Monta como StrictMode: render doble, efectos, limpieza simulada y efectos otra vez; luego deja resolver las promesas y re-renderiza. */
async function mountStrict(): Promise<string> {
  render();
  rt.slots = []; // el primer render de StrictMode se descarta (los inicializadores corren dos veces)
  render();
  const first = rt.effects.map((effect) => effect());
  for (const cleanup of first) if (typeof cleanup === 'function') cleanup();
  render();
  for (const effect of rt.effects) effect();
  for (let n = 0; n < 5; n += 1) await Promise.resolve();
  return textOf(render());
}

beforeEach(() => {
  rt.slots = [];
  verifyEmail.mockReset();
  const location = { hash: `#token=${TOKEN}`, pathname: '/verificar-correo' };
  vi.stubGlobal('window', {
    location,
    history: { replaceState: vi.fn((_s: unknown, _t: string, url: string) => { location.hash = url.includes('#') ? location.hash : ''; }) },
  });
});

describe('T3811 StrictMode: verificación única', () => {
  it('doble montaje: verifyEmail se llama UNA vez con el token y el estado final es el de éxito', async () => {
    verifyEmail.mockResolvedValue(undefined);
    const text = await mountStrict();
    expect(verifyEmail).toHaveBeenCalledTimes(1);
    expect(verifyEmail).toHaveBeenCalledWith(TOKEN);
    expect(text).toContain(VERIFY_OK_MESSAGE);
    expect(text).toContain('Listo. Tu correo quedó confirmado.');
    expect(text).not.toContain('Reenviar enlace');
    expect((window as unknown as { location: { hash: string } }).location.hash).toBe('');
  });
  it('token rechazado: una sola llamada y el mensaje de enlace inválido con el reenvío', async () => {
    verifyEmail.mockRejectedValue(new Error('410'));
    const text = await mountStrict();
    expect(verifyEmail).toHaveBeenCalledTimes(1);
    expect(text).toContain(VERIFY_INVALID_MESSAGE);
    expect(text).not.toContain(VERIFY_OK_MESSAGE);
  });
  it('sin token en el fragmento: no llama al servidor y ofrece pedir un enlace nuevo', async () => {
    (window as unknown as { location: { hash: string } }).location.hash = '';
    const text = await mountStrict();
    expect(verifyEmail).not.toHaveBeenCalled();
    expect(text).toContain('pide uno nuevo');
  });
});
