/**
 * Pantallas de registro e inicio de sesión con validación en cliente derivada de los contratos y mensajes
 * del catálogo. Tras registrarse, la sesión queda iniciada (REQ-AUTH2-001). El registro aplica la política de
 * contraseña nueva (INV-AUTH2-001) con confirmación y correo opcional; el inicio de sesión no la aplica (REQ-AUTH2-002). El campo de
 * inicio de sesión acepta usuario o correo (REQ-LOG-001); el usuario del registro admite mayúsculas y no exige dígitos (REQ-LOG-002).
 *
 * @implements REQ-SES15-002, EDGE-015-042, REQ-NAV14-001, REQ-MEN10-001, REQ-LEG10-004, SC-010-007, SC-010-008, REQ-UI-005, REQ-UI-004, REQ-SSO8-003, NFR-008-002, REQ-AUTH2-001, REQ-LOG-001, REQ-LOG-002, INV-AUTH2-001, ERR-AUTH-INVALID-CREDENTIALS, ERR-AUTH-USERNAME-TAKEN, ERR-AUTH-TOO-MANY-ATTEMPTS, ERR-AUTH-WEAK-PASSWORD
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode, type Ref } from 'react';
import { BackLink } from '../components/BackNav.tsx';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ACCOUNT_STATUS_ROUTE } from '../account-status.ts';
import { AppVersion } from '../components/AppVersion.tsx';
import { PublicStatsBlock } from '../components/PublicStatsBlock.tsx';
import { usePublicStats } from '../use-public-stats.ts';
import { Button, CheckboxField, FormError, PasswordField, TextField } from '../components/Field.tsx';
import { GOOGLE_START_PATH } from '../google-login.ts';
import { BRAND_NAME } from '../brand.ts';
import { useSession } from '../session.tsx';
import { useContractForm } from '../use-contract-form.ts';
import { formValues, validateInput, type FieldErrors } from '../validation.ts';
import type { Schemas } from '../view-model.ts';

/** Marco de autenticación. Con `titleId` el encabezado es enfocable por programa (`tabIndex=-1`): las pantallas que llegan por navegación del servidor llevan allí el foco. */
export function AuthLayout({ title, titleId, titleRef, notice, noticeId, aside, back, children }: { readonly aside?: ReactNode; /** «Volver» (REQ-VIS19-005): primer elemento del marco, arriba a la izquierda. */ readonly back?: { readonly to: string; readonly label: string }; readonly title: string; readonly titleId?: string; readonly titleRef?: Ref<HTMLHeadingElement>; readonly notice?: ReactNode; readonly noticeId?: string; readonly children: JSX.Element[] }): JSX.Element {
  // Marco L1 único de autenticación (blueprint §5.1): dos columnas desde 1024 px, apilado debajo; blur solo desde 640 px.
  return (
    <div className="min-h-screen bg-cream px-4 py-8 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-4xl rounded-3xl border border-white/40 bg-white/90 p-6 shadow-glass sm:bg-white/70 sm:supports-[backdrop-filter]:backdrop-blur-md">
        {back === undefined ? null : (
          <div className="mb-4">
            <BackLink to={back.to}>{back.label}</BackLink>
          </div>
        )}
        <main id="main-content" className="grid gap-6 lg:grid-cols-2 lg:items-center">
          <div>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-primary">
              {/* Decisión de Neo (T1434): símbolo Tipi + texto «Tipi» en Tipi Display. */}
              <span className="inline-flex items-center gap-3"><img src="/brand/tipi-simbolo.svg" alt="" aria-hidden="true" width={96} height={96} className="h-24 w-24" /><span className="font-display text-5xl font-extrabold tracking-tight text-primary">{BRAND_NAME.toLowerCase()}</span></span>
            </h1>
          </div>
          <div {...(aside === undefined ? {} : { className: 'lg:col-start-2 lg:row-span-2 lg:row-start-1' })}>
            <h2 {...(titleId === undefined ? {} : { id: titleId, tabIndex: -1 })} {...(titleRef === undefined ? {} : { ref: titleRef })} {...(notice === undefined || noticeId === undefined ? {} : { 'aria-describedby': noticeId })} className="mb-4 text-lg font-semibold text-text-primary focus:outline-none">
              {title}
            </h2>
            {notice}
            {children}
          </div>
          {aside}
        </main>
      </div>
      <footer className="mx-auto mt-4 max-w-4xl text-center text-sm text-text-muted">
        <nav aria-label="Información legal" className="flex flex-wrap justify-center gap-x-4 gap-y-1">
          <Link to="/privacidad" className="inline-flex min-h-8 items-center underline focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">
            Privacidad
          </Link>
          <Link to="/terminos" className="inline-flex min-h-8 items-center underline focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">
            Términos
          </Link>
          <Link to="/acerca-de" className="inline-flex min-h-8 items-center underline focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">
            Acerca de
          </Link>
        </nav>
        <AppVersion />
      </footer>
    </div>
  );
}

/**
 * «Continuar con Google»: es una navegación (`startGoogleLogin` responde 302 a Google), por eso es un enlace con aspecto de botón de 48 px y no un `button` con script. No guarda
 * nada en el cliente: el estado del flujo vive en el servidor (cookie `HttpOnly`).
 */
function GoogleAccess({ lead }: { readonly lead: string }): JSX.Element {
  return (
    <div className="mt-4 grid gap-2">
      <p className="text-sm text-slate-800">{lead}</p>
      <a
        href={GOOGLE_START_PATH}
        className="inline-flex min-h-12 items-center justify-center rounded-full border border-primary bg-white px-5 text-sm font-semibold text-primary hover:bg-meadow focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
      >
        Continuar con Google
      </a>
    </div>
  );
}

/** E3 (015, acta de /sati): aviso de sesión vencida entre el título y el formulario; icono + texto, sin cierre ni autocierre (WCAG 2.2.1). */
function ExpiredNotice(): JSX.Element {
  return (
    <div id="login-notice" role="status" className="mb-4 flex items-start gap-3 rounded-2xl border-l-4 border-terracota bg-meadow px-4 py-3 text-base font-medium text-text-primary">
      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="mt-0.5 h-6 w-6 shrink-0">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
      <p>Tu sesión venció. Vuelve a entrar.</p>
    </div>
  );
}

export function LoginPage(): JSX.Element {
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const titleRef = useRef<HTMLHeadingElement>(null);
  // El motivo llega por estado de navegación (no por query): se captura al montar y se limpia del historial para no repetirse al recargar.
  const [expired] = useState(() => (location.state as { readonly reason?: unknown } | null)?.reason === 'expired');
  useEffect(() => {
    if (!expired) return;
    titleRef.current?.focus();
    navigate(location.pathname, { replace: true, state: null });
    // Solo al montar con el aviso.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 015 (T2095): cifras públicas solo en /login (una consulta, sin cookie); sin cifras no se pinta nada.
  const stats = usePublicStats();
  const form = useContractForm({
    schema: 'LoginInput',
    initial: { username: '', password: '' },
    send: async (body) => {
      const pending = await session.login(body as Schemas['LoginInput']);
      navigate(pending === null ? '/' : ACCOUNT_STATUS_ROUTE[pending], { replace: true });
    },
  });
  return (
    <AuthLayout title="Iniciar sesión" titleId="login-title" titleRef={titleRef} {...(stats === null ? {} : { aside: <PublicStatsBlock stats={stats} /> })} {...(expired ? { notice: <ExpiredNotice />, noticeId: 'login-notice' } : {})}>
      <form noValidate aria-label="Iniciar sesión" onSubmit={(e) => void form.onSubmit(e)} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <TextField id="login-username" label="Usuario o correo" name="username" autoComplete="username" required value={form.values.username ?? ''} onChange={form.onChange} errors={form.errors} />
        <PasswordField id="login-password" label="Contraseña" name="password" autoComplete="current-password" required value={form.values.password ?? ''} onChange={form.onChange} errors={form.errors} />
        <FormError errors={form.errors} message={form.message} />
        <Button type="submit" disabled={form.busy}>
          Entrar
        </Button>
        <p className="text-sm text-text-muted">Si no puedes entrar con tu correo, usa tu usuario.</p>
      </form>
      <GoogleAccess lead="O entra con tu cuenta de Google, sin contraseña." />
      <p className="mt-4 text-sm text-slate-800">
        ¿No tienes cuenta?{' '}
        <Link to="/register" className="font-semibold text-primary underline">
          Regístrate
        </Link>
      </p>
    </AuthLayout>
  );
}

/** Texto de la casilla 18+ sin marcar (REQ-MEN10-001): igual al detalle del catálogo 010 (`ERR-MEN10-ADULT-DECLARATION-REQUIRED`); el servidor repite la exigencia. */
export const ADULT_DECLARATION_REQUIRED_MESSAGE = 'Para crear la cuenta debes declarar que eres mayor de edad.';

/** OBS-2 (T1424): una casilla ya marcada no conserva su error ni `aria-invalid` hasta el siguiente envío. */
export function adultErrorsFor(errors: FieldErrors, adult: boolean): FieldErrors {
  if (!adult || errors['adultDeclaration'] === undefined) return errors;
  const { adultDeclaration: _resolved, ...rest } = errors;
  return rest;
}

/** OBS-1 (T1424): el foco va a la casilla solo si es lo único que falta; con otros campos inválidos no se altera el foco. */
export function shouldFocusAdultCheckbox(schemaErrors: FieldErrors, adult: boolean): boolean {
  return !adult && Object.keys(schemaErrors).length === 0;
}

export function RegisterPage(): JSX.Element {
  const session = useSession();
  const navigate = useNavigate();
  // 010 (REQ-MEN10-001, REQ-MEN10-003): solo la casilla «Soy mayor de edad (18+)»; ni fecha de nacimiento ni documento. La versión del texto la fija el servidor.
  const [adult, setAdult] = useState(false);
  const form = useContractForm({
    schema: 'RegisterUserInput',
    initial: { username: '', displayName: '', email: '', password: '', confirmPassword: '' },
    extraErrors: () => (adult ? {} : { adultDeclaration: ADULT_DECLARATION_REQUIRED_MESSAGE }),
    send: async (body) => {
      const pending = await session.register({ ...(body as Schemas['RegisterUserInput']), adultDeclaration: true } as Schemas['RegisterUserInput']);
      navigate(pending === null ? '/' : ACCOUNT_STATUS_ROUTE[pending], { replace: true });
    },
  });
  const onSubmit = (e: FormEvent): void => {
    if (shouldFocusAdultCheckbox(validateInput('RegisterUserInput', formValues(form.values, [], [])), adult)) document.getElementById('register-adultDeclaration')?.focus();
    void form.onSubmit(e);
  };
  return (
    <AuthLayout title="Crear cuenta">
      <form noValidate aria-label="Crear cuenta" onSubmit={onSubmit} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <TextField id="register-username" label="Usuario (letras, números, . _ -)" name="username" autoComplete="username" required value={form.values.username ?? ''} onChange={form.onChange} errors={form.errors} />
        <TextField id="register-displayName" label="Nombre visible" name="displayName" autoComplete="name" required value={form.values.displayName ?? ''} onChange={form.onChange} errors={form.errors} />
        <TextField id="register-email" label="Correo (opcional)" name="email" type="email" autoComplete="email" value={form.values.email ?? ''} onChange={form.onChange} errors={form.errors} />
        <PasswordField id="register-password" label="Contraseña (10 a 128, con mayúscula, número y símbolo)" name="password" autoComplete="new-password" required value={form.values.password ?? ''} onChange={form.onChange} errors={form.errors} />
        <PasswordField id="register-confirmPassword" label="Confirmar contraseña" name="confirmPassword" autoComplete="new-password" required value={form.values.confirmPassword ?? ''} onChange={form.onChange} errors={form.errors} />
        <CheckboxField id="register-adultDeclaration" label="Soy mayor de edad (18+)" name="adultDeclaration" required checked={adult} onChange={(_name, checked) => setAdult(checked)} errors={adultErrorsFor(form.errors, adult)} />
        <FormError errors={form.errors} message={form.message} />
        <Button type="submit" disabled={form.busy}>
          Registrarme
        </Button>
      </form>
      <GoogleAccess lead="O crea tu cuenta con Google, sin contraseña." />
      <p className="mt-4 text-sm text-slate-800">
        ¿Ya tienes cuenta?{' '}
        <Link to="/login" className="font-semibold text-primary underline">
          Inicia sesión
        </Link>
      </p>
    </AuthLayout>
  );
}
