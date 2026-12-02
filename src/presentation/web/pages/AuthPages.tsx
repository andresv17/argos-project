/**
 * Pantallas de registro e inicio de sesión con validación en cliente derivada de los contratos y mensajes
 * del catálogo. Tras registrarse, la sesión queda iniciada (REQ-AUTH2-001). El registro aplica la política de
 * contraseña nueva (INV-AUTH2-001) con confirmación y correo opcional; el inicio de sesión no la aplica (REQ-AUTH2-002). El campo de
 * inicio de sesión acepta usuario o correo (REQ-LOG-001); el usuario del registro admite mayúsculas y no exige dígitos (REQ-LOG-002).
 *
 * @implements REQ-ACC19-001, REQ-SES15-002, EDGE-015-042, REQ-NAV14-001, REQ-MEN10-001, REQ-LEG10-004, SC-010-007, SC-010-008, REQ-UI-005, REQ-UI-004, REQ-SSO8-003, NFR-008-002, REQ-AUTH2-001, REQ-LOG-001, REQ-LOG-002, INV-AUTH2-001, ERR-AUTH-INVALID-CREDENTIALS, ERR-AUTH-USERNAME-TAKEN, ERR-AUTH-TOO-MANY-ATTEMPTS, ERR-AUTH-WEAK-PASSWORD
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
export function AuthLayout({ title, titleId, titleRef, notice, noticeId, aside, back, tabs, children }: { readonly aside?: ReactNode; /** «Volver» (REQ-VIS19-005): primer elemento del marco, arriba a la izquierda. */ readonly back?: { readonly to: string; readonly label: string }; /** Control segmentado del draft 2 (019): enlaza las rutas existentes `/login` y `/register`. */ readonly tabs?: 'login' | 'register'; readonly title: string; readonly titleId?: string; readonly titleRef?: Ref<HTMLHeadingElement>; readonly notice?: ReactNode; readonly noticeId?: string; readonly children: JSX.Element[] }): JSX.Element {
  // Draft 2 (019, REQ-ACC19-001): tarjeta de dos mitades. La mitad oscura lleva el logo Tipi y las cifras públicas; en móvil queda al FINAL (logo abajo) y desde 1024 px a la izquierda.
  // El orden del DOM (logo, cifras, formulario) no cambia: solo el orden visual (`order`).
  return (
    <div className="min-h-screen bg-cream px-4 py-8 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-5xl overflow-hidden rounded-hero border border-white bg-white shadow-hero">
        <main id="main-content" className="grid lg:grid-cols-2">
          <div className={`order-last flex-col justify-between gap-8 bg-hero-gradient p-8 text-white lg:order-none lg:flex lg:p-12 ${aside === undefined ? 'hidden' : 'flex'}`}>
            <h1 className="sr-only lg:not-sr-only">
              {/* Decisión de Neo (T1434) y 019 (V11): logo horizontal crema sin fondo; el nombre accesible es «Tipi». Visible en la mitad oscura desde 1024 px; en móvil el logo va al final del formulario. */}
              <img src="/brand/tipi-logo-horizontal-crema.svg" alt={BRAND_NAME} width={200} height={64} className="h-14 w-auto lg:h-16" />
            </h1>
            {aside}
          </div>
          <div className="grid content-start gap-4 p-6 sm:p-8 lg:p-12">
            {back === undefined ? null : (
              <div>
                <BackLink to={back.to}>{back.label}</BackLink>
              </div>
            )}
            {tabs === undefined ? null : (
              <nav aria-label="Acceso" className="inline-flex w-full rounded-2xl bg-midnight/5 p-1">
                {([['login', '/login', 'Iniciar sesión'], ['register', '/register', 'Crear cuenta']] as const).map(([key, to, label]) => (
                  <Link
                    key={key}
                    to={to}
                    {...(tabs === key ? { 'aria-current': 'page' as const } : {})}
                    className={`inline-flex min-h-12 flex-1 items-center justify-center rounded-xl px-4 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 ${tabs === key ? 'bg-white font-bold text-midnight shadow-sm' : 'font-semibold text-midnight/70 hover:bg-white/50'}`}
                  >
                    {label}
                  </Link>
                ))}
              </nav>
            )}
            <div>
              <h2 {...(titleId === undefined ? {} : { id: titleId, tabIndex: -1 })} {...(titleRef === undefined ? {} : { ref: titleRef })} {...(notice === undefined || noticeId === undefined ? {} : { 'aria-describedby': noticeId })} className="mb-4 font-display text-3xl font-extrabold tracking-tight text-midnight focus:outline-none">
                {title}
              </h2>
              {notice}
              {children}
            </div>
            {/* REQ-ACC19-001: logo Tipi al final de la columna del formulario (decorativo: el nombre accesible lo da el h1). */}
            <img src="/brand/tipi-logo-horizontal.svg" alt="" aria-hidden="true" data-testid="auth-logo-footer" width={160} height={48} className="mt-4 h-10 w-auto" />
          </div>
        </main>
      </div>
      <footer className="mx-auto mt-4 max-w-5xl text-center text-sm text-text-muted">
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
        className="inline-flex min-h-12 items-center justify-center gap-3 rounded-2xl border border-primary bg-white px-5 text-sm font-semibold text-primary shadow-sm hover:bg-meadow focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
      >
        {/* Icono de Google local (SVG en línea, decorativo): sin CDN (DIF-19-25, CSP 018). */}
        <svg aria-hidden="true" viewBox="0 0 48 48" width="20" height="20">
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
          <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
        </svg>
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
    <AuthLayout tabs="login" title="Iniciar sesión" titleId="login-title" titleRef={titleRef} {...(stats === null ? {} : { aside: <PublicStatsBlock stats={stats} /> })} {...(expired ? { notice: <ExpiredNotice />, noticeId: 'login-notice' } : {})}>
      <form noValidate aria-label="Iniciar sesión" onSubmit={(e) => void form.onSubmit(e)} className="grid gap-3 rounded-block border border-hairline bg-white p-5 shadow-sm">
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
    <AuthLayout tabs="register" title="Crear cuenta">
      <form noValidate aria-label="Crear cuenta" onSubmit={onSubmit} className="grid gap-3 rounded-block border border-hairline bg-white p-5 shadow-sm">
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
