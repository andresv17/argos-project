/**
 * Pantallas de registro e inicio de sesión con validación en cliente derivada de los contratos y mensajes
 * del catálogo. Tras registrarse, la sesión queda iniciada (REQ-AUTH2-001). El registro aplica la política de
 * contraseña nueva (INV-AUTH2-001) con confirmación, correo obligatorio (023) y solo la declaración «Soy mayor de edad (18+)» (D23-23: sin fecha de nacimiento en el registro; es opcional en «Mi cuenta»); el inicio de sesión no la aplica (REQ-AUTH2-002). El campo de
 * inicio de sesión acepta usuario o correo (REQ-LOG-001); el usuario del registro admite mayúsculas y no exige dígitos (REQ-LOG-002).
 *
 * @implements REQ-REG21-001, REQ-ACC19-001, SC-019-005, REQ-SES15-002, EDGE-015-042, REQ-NAV14-001, REQ-MEN10-001, REQ-LEG10-004, SC-010-007, SC-010-008, REQ-UI-005, REQ-UI-004, REQ-SSO8-003, NFR-008-002, REQ-AUTH2-001, REQ-LOG-001, REQ-LOG-002, INV-AUTH2-001, ERR-AUTH-INVALID-CREDENTIALS, ERR-AUTH-USERNAME-TAKEN, ERR-AUTH-TOO-MANY-ATTEMPTS, ERR-AUTH-WEAK-PASSWORD, REQ-PUL22-001
 */
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode, type Ref } from 'react';
import { BackLink } from '../components/BackNav.tsx';
import { Icon } from '../components/icons.tsx';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ACCOUNT_STATUS_ROUTE } from '../account-status.ts';
import { AppVersion } from '../components/AppVersion.tsx';
import { PublicStatsBlock } from '../components/PublicStatsBlock.tsx';
import { usePublicStats } from '../use-public-stats.ts';
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter.tsx';
import { CheckboxField, FormError, PasswordField, TextField } from '../components/Field.tsx';
import { AiNoticeText } from '../components/AiNoticePanel.tsx';
import { AI_CHECKBOX_LABEL, AI_CHECKBOX_LINK, registerAiFields } from '../ai-consent-view.ts';
import { GOOGLE_START_PATH } from '../google-login.ts';
import { BRAND_NAME } from '../brand.ts';
import { BetaBadge } from '../components/BetaBadge.tsx';
import { StatusBubble } from '../components/StatusBubble.tsx';
import { useSession } from '../session.tsx';
import { createEmailInvitationsApi, type ValidatedInvitationView } from '../email-invitations-api.ts';
import { INVITE_INVALID_MESSAGE, INVITE_MISMATCH_MESSAGE, inviteFragmentPath, readInviteToken } from '../invite-link.ts';
import { useContractForm } from '../use-contract-form.ts';
import { ApiProblem, EMAIL_IN_USE_MESSAGE } from '../api.ts';
import { reloadAtTop } from '../reload-at-top.ts';
import { EMAIL_LABEL, registrationEmailError } from '../birth-date.ts';
import { formValues, validateInput, type FieldErrors, type FormBody } from '../validation.ts';
import type { Schemas } from '../view-model.ts';

/** Marco de autenticación (draft 2, 019, D-B de Neo). Con `titleId` el encabezado es enfocable por programa (`tabIndex=-1`): las pantallas que llegan por navegación del servidor llevan allí el foco. */
export function AuthLayout({ title, subtitle, titleId, titleRef, notice, noticeId, aside, back, tabs, googleLead, googleInviteToken, children }: { readonly googleInviteToken?: string | null; /* 023 F (4B): con una invitacion vigente, «Continuar con Google» inicia el alta con ese token (POST con el token en el cuerpo). */ readonly aside?: ReactNode; /** «Volver» (REQ-VIS19-005): primer elemento del marco, arriba a la izquierda. */ readonly back?: { readonly to: string; readonly label: string }; /** Control segmentado del draft 2 (019): enlaza las rutas existentes `/login` y `/register`. */ readonly tabs?: 'login' | 'register'; /** Texto de ayuda bajo el título (draft 2). */ readonly subtitle?: string; /** Con valor, el pie del formulario ofrece «Acceso rápido» con Google (el texto va como ayuda oculta visualmente). */ readonly googleLead?: string; readonly title: string; readonly titleId?: string; readonly titleRef?: Ref<HTMLHeadingElement>; readonly notice?: ReactNode; readonly noticeId?: string; readonly children: ReactNode }): JSX.Element {
  // Draft 2 (019, REQ-ACC19-001): tarjeta de dos mitades. La mitad oscura (solo desde 1024 px, como el draft) lleva la foto local de Neo (`/brand/tipi-login.jpg`, sin recursos externos por la CSP de 018),
  // el logo Tipi (imagen), la insignia, el titular y las cifras públicas. El orden del DOM es: mitad oscura, formulario.
  return (
    <div className="flex min-h-screen flex-col bg-clay p-4 lg:p-8">
      <div className="flex flex-1 items-center justify-center">
      <main id="main-content" className="flex min-h-[800px] w-full max-w-[1280px] flex-col overflow-hidden rounded-[3rem] border border-white/80 bg-white/50 shadow-2xl lg:flex-row">
        <div className="relative hidden overflow-hidden bg-hero-gradient-radial lg:flex lg:w-1/2">
          <div className="absolute inset-0">
            <img src="/brand/tipi-login.jpg" alt="Un perro y un gato corriendo felices sobre el pasto" loading="lazy" decoding="async" className="h-full w-full object-cover opacity-60 mix-blend-overlay" />
          </div>
          <div className="relative z-10 flex w-full flex-col justify-start p-16">
            <div className="flex items-center gap-2">
              <h1 className="flex items-center">
                {/* D-A de Neo: el logo Tipi es siempre la imagen SVG (nombre accesible «Tipi», T1911). */}
                <img src="/brand/tipi-logo-horizontal-crema.svg" alt={BRAND_NAME} width={266} height={150} className="h-12 w-auto min-w-[6rem] shrink-0" />
              </h1>
              <BetaBadge tone="dark" />
            </div>
            <div className="mt-24 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 backdrop-blur-md">
                <Icon name="stars" className="h-5 w-5 text-lime" />
                <span className="text-xs font-semibold tracking-widest text-white/80">Seguimiento y bienestar animal</span>
              </div>
              {/* El draft pone el titular como h1; aquí es un párrafo con la misma tipografía porque el h1 de la página es el logo Tipi (prueba T1911). */}
              <p className="font-display text-6xl font-extrabold leading-tight tracking-tight text-white">
                Donde el cuidado <br />
                <span className="italic text-lime">se encuentra</span> con la tecnología.
              </p>
              <p className="max-w-md text-lg font-medium leading-relaxed text-white/60">Únete a la plataforma de seguimiento y bienestar de tus mascotas</p>
            </div>
            <div className="mt-auto flex items-center gap-4 pt-8">{aside}</div>
          </div>
          <div className="absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-lime/10 blur-[100px]" />
        </div>
        <div className="relative flex w-full flex-col bg-white p-8 lg:w-1/2 lg:p-20">
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
            {back === undefined ? null : (
              <div className="mb-6">
                <BackLink to={back.to}>{back.label}</BackLink>
              </div>
            )}
            {tabs === undefined ? null : (
              <nav aria-label="Acceso" className="mb-10 flex rounded-2xl bg-midnight/5 p-1">
                {([['login', '/login', 'Iniciar sesión'], ['register', '/register', 'Crear cuenta']] as const).map(([key, to, label]) => (
                  <Link
                    key={key}
                    to={to}
                    {...(tabs === key ? { 'aria-current': 'page' as const, onClick: (event: { preventDefault(): void }) => { event.preventDefault(); reloadAtTop(to); } } : {})}
                    className={`inline-flex min-h-12 flex-1 items-center justify-center rounded-xl px-6 py-3 text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 ${tabs === key ? 'bg-white text-midnight shadow-sm' : 'text-midnight/60 hover:text-midnight'}`}
                  >
                    {label}
                  </Link>
                ))}
              </nav>
            )}
            <div className="motion-safe:animate-fade-in">
              <div className="mb-8">
                <h2 {...(titleId === undefined ? {} : { id: titleId, tabIndex: -1 })} {...(titleRef === undefined ? {} : { ref: titleRef })} {...(notice === undefined || noticeId === undefined ? {} : { 'aria-describedby': noticeId })} className="font-display text-3xl font-extrabold tracking-tight text-midnight focus:outline-none">
                  {title}
                </h2>
                {subtitle === undefined ? null : <p className="mt-2 text-midnight/60">{subtitle}</p>}
              </div>
              {notice}
              {children}
            </div>
          </div>
          <div className="mt-10 flex flex-col items-center gap-6">
            {googleLead === undefined ? null : (
              <>
                <div className="flex w-full max-w-xs items-center gap-4">
                  <div className="h-px flex-1 bg-midnight/5" />
                  <span className="text-[10px] font-bold tracking-widest text-midnight/60">Acceso rápido</span>
                  <div className="h-px flex-1 bg-midnight/5" />
                </div>
                <GoogleAccess lead={googleLead} inviteToken={googleInviteToken ?? null} />
              </>
            )}
            {/* REQ-ACC19-001 y D-B: logo Tipi gris centrado debajo de Google (imagen; es el nombre accesible de la marca en móvil, donde la mitad oscura no se muestra). */}
            <div className="mt-8 flex w-full justify-center border-t border-midnight/5 pt-8 opacity-40 grayscale transition-all duration-500 hover:grayscale-0">
              <img src="/brand/tipi-logo-horizontal.svg" alt="" aria-hidden="true" data-testid="auth-logo-footer" width={266} height={150} className="h-10 w-auto min-w-[4.5rem] shrink-0" />
            </div>
            {/* T2715 (020): en móvil la mitad oscura no se muestra; la insignia Beta va aquí (en 1024+ va junto al logo de la mitad oscura). */}
            <div className="mt-3 flex w-full justify-center lg:hidden">
              <BetaBadge />
            </div>
          </div>
        </div>
      </main>
      </div>
      <footer className="mx-auto mt-4 w-full max-w-5xl text-center text-sm text-text-muted">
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
 * «Continuar con Google»: es una navegación (`startGoogleLogin` responde 302 a Google), por eso es un enlace con aspecto de botón y no un `button` con script. No guarda
 * nada en el cliente: el estado del flujo vive en el servidor (cookie `HttpOnly`). Botón h-14 centrado del draft 2; `lead` queda como texto de ayuda para lectores de pantalla.
 */
function GoogleAccess({ lead, inviteToken = null }: { readonly lead: string; readonly inviteToken?: string | null }): JSX.Element {
  const [inviteFailed, setInviteFailed] = useState(false);
  const startWithInvite = (): void => {
    createEmailInvitationsApi()
      .startGoogleInvite(inviteToken!)
      .then((url) => window.location.assign(url))
      .catch(() => setInviteFailed(true));
  };
  return (
    <>
      <p className="sr-only">{lead}</p>
      {inviteFailed ? <StatusBubble variant="warning">{INVITE_INVALID_MESSAGE}</StatusBubble> : null}
      <a
        href={GOOGLE_START_PATH}
        {...(inviteToken === null ? {} : { href: '#google-invite', role: 'button', onClick: (event: { preventDefault(): void }) => { event.preventDefault(); startWithInvite(); } })}
        className="inline-flex h-14 items-center justify-center gap-3 rounded-2xl border border-midnight/10 bg-white px-8 text-sm font-semibold text-midnight shadow-sm transition hover:bg-admin-meadow focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
      >
        {/* Icono de Google local (SVG en línea, decorativo): sin CDN (DIF-19-25, CSP 018). */}
        <svg aria-hidden="true" viewBox="0 0 48 48" width="20" height="20" className="h-5 w-5">
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
          <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
        </svg>
        Continuar con Google
      </a>
    </>
  );
}

/** E3 (015, acta de /sati): aviso de sesión vencida entre el título y el formulario; icono + texto, sin cierre ni autocierre (WCAG 2.2.1). */
function ExpiredNotice(): JSX.Element {
  return (
    <div className="mb-4">
      <StatusBubble variant="warning" id="login-notice">
        Tu sesión venció. Vuelve a entrar.
      </StatusBubble>
    </div>
  );
}

function ApprovedNotice(): JSX.Element {
  return (
    <div className="mb-4">
      <StatusBubble variant="success" id="login-notice">
        Tu cuenta ya fue aprobada. Inicia sesión para entrar.
      </StatusBubble>
    </div>
  );
}

/** Orden de Neo (HUM 024): al terminar de eliminar la cuenta se confirma con un aviso claro en vez de redirigir en silencio. */
function DeletedNotice(): JSX.Element {
  return (
    <div className="mb-4">
      <StatusBubble variant="success" id="login-notice">
        Tu cuenta fue eliminada. Se borraron tu cuenta y tus datos.
      </StatusBubble>
    </div>
  );
}

export function LoginPage(): JSX.Element {
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const titleRef = useRef<HTMLHeadingElement>(null);
  // El motivo llega por estado de navegación (no por query): se captura al montar y se limpia del historial para no repetirse al recargar.
  const [reason] = useState(() => (location.state as { readonly reason?: unknown } | null)?.reason);
  const expired = reason === 'expired';
  const approved = reason === 'approved'; // 024-02: llega de «en revisión» con la cuenta ya aprobada (estado en memoria, sin identidad)
  const deleted = reason === 'deleted';
  useEffect(() => {
    if (!expired && !approved && !deleted) return;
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
    <AuthLayout tabs="login" title="Iniciar sesión" subtitle="Accede a tu panel de salud animal." googleLead="O entra con tu cuenta de Google, sin contraseña." titleId="login-title" titleRef={titleRef} {...(stats === null ? {} : { aside: <PublicStatsBlock stats={stats} /> })} {...(expired ? { notice: <ExpiredNotice />, noticeId: 'login-notice' } : approved ? { notice: <ApprovedNotice />, noticeId: 'login-notice' } : deleted ? { notice: <DeletedNotice />, noticeId: 'login-notice' } : {})}>
      <form noValidate aria-label="Iniciar sesión" onSubmit={(e) => void form.onSubmit(e)} className="grid gap-4">
        <TextField auth="login" icon="user" id="login-username" label="Usuario o correo" name="username" autoComplete="username" placeholder="usuario" required value={form.values.username ?? ''} onChange={form.onChange} errors={form.errors} />
        <PasswordField auth="login" icon="lock" placeholder="••••••••••••" id="login-password" label="Contraseña" name="password" autoComplete="current-password" required value={form.values.password ?? ''} onChange={form.onChange} errors={form.errors} />
        <FormError errors={form.errors} message={form.message} />
        <button type="submit" disabled={form.busy} className="group mt-4 flex min-h-12 w-full items-center justify-center gap-3 rounded-[2rem] bg-midnight py-5 text-lg font-bold text-white shadow-xl shadow-midnight/20 transition-all hover:bg-forest focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60">
          Entrar
          <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-full bg-lime text-forest transition-transform group-hover:translate-x-1">
            <Icon name="arrow-right" className="h-4 w-4" />
          </span>
        </button>
        <p className="text-center text-xs leading-relaxed text-midnight/60">Si no puedes entrar con tu correo, usa tu usuario.</p>
        <p className="text-center text-sm">
          <Link to="/restablecer-clave" className="inline-flex min-h-12 items-center font-semibold text-primary underline">
            Olvidé mi contraseña
          </Link>
        </p>
      </form>
      <p className="mt-6 text-center text-sm text-slate-800">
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

/** Texto de la casilla de Términos sin marcar (REQ-REG21-001): igual al detalle de `ERR-REG21-TERMS-REQUIRED`; el servidor repite la exigencia. */
export const TERMS_REQUIRED_MESSAGE = 'Para crear la cuenta debes aceptar los Términos y Condiciones.';

/** Una casilla de Términos ya marcada no conserva su error ni `aria-invalid` hasta el siguiente envío. */
export function termsErrorsFor(errors: FieldErrors, accepted: boolean): FieldErrors {
  if (!accepted || errors['termsAccepted'] === undefined) return errors;
  const { termsAccepted: _resolved, ...rest } = errors;
  return rest;
}

/** Primera casilla que falta (18+ antes que Términos, igual que el servidor); solo si no hay otros campos inválidos, para no alterar el foco de los demás. */
export function firstMissingCheckbox(schemaErrors: FieldErrors, adult: boolean, terms: boolean): 'adult' | 'terms' | null {
  if (Object.keys(schemaErrors).length > 0) return null;
  if (!adult) return 'adult';
  return terms ? null : 'terms';
}

/**
 * Casilla obligatoria de Términos y Condiciones (021, REQ-REG21-001): enlaces a `/terminos` y `/privacidad` en una pestaña nueva y con `rel="noopener"`, fuera de la etiqueta.
 * La versión aceptada la fija el servidor; aquí solo viaja `termsAccepted: true`.
 */
export function TermsAcceptanceField({ id, checked, onChange, errors }: { readonly id: string; readonly checked: boolean; readonly onChange: (checked: boolean) => void; readonly errors: FieldErrors }): JSX.Element {
  const link = 'font-semibold text-primary underline';
  return (
    <CheckboxField
      id={id}
      label="Acepto los Términos y Condiciones y la Política de privacidad"
      name="termsAccepted"
      required
      checked={checked}
      onChange={(_name, value) => onChange(value)}
      errors={termsErrorsFor(errors, checked)}
      hint={
        <>
          Lee los{' '}
          <a href="/terminos" target="_blank" rel="noopener" className={link}>
            Términos y Condiciones
          </a>{' '}
          y la{' '}
          <a href="/privacidad" target="_blank" rel="noopener" className={link}>
            Política de privacidad
          </a>
          .
        </>
      }
    />
  );
}

/** Casilla de Novedades del registro (023 R4, T3764; prototipo aprobado `registro-novedades.html`): texto exacto de REQ-INV23-021; separada de los Terminos y de la Politica; no condiciona el registro. */
export const NEWSLETTER_CHECKBOX_LABEL = 'Quiero recibir las novedades de Tipi';

/** Leyenda de campos obligatorios (Neo, 022): explica el asterisco «*» de las etiquetas. */
export const REQUIRED_LEGEND = 'Los campos marcados con * son obligatorios.';
export function RequiredLegend(): JSX.Element {
  return <p className="text-sm text-slate-700">{REQUIRED_LEGEND}</p>;
}

/**
 * Casilla ÚNICA de IA del alta (022, E1, T3441; `ai-notice-unified.md` §2): nunca premarcada, separada de Términos y Condiciones; no marcarla NO impide registrarse. «Ver aviso» muestra el aviso `ai-1` en el mismo formulario.
 * Solo viaja `aiConsentAccepted: true` + `aiNoticeVersion` cuando está marcada.
 */
export function AiConsentField({ id, checked, onChange }: { readonly id: string; readonly checked: boolean; readonly onChange: (checked: boolean) => void }): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-2">
      <CheckboxField
        id={id}
        label={AI_CHECKBOX_LABEL}
        name="aiConsentAccepted"
        checked={checked}
        onChange={(_name, value) => onChange(value)}
        errors={{}}
        hint={
          <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="font-semibold text-primary underline">
            {AI_CHECKBOX_LINK}
          </button>
        }
      />
      {open ? <AiNoticeText /> : null}
    </div>
  );
}

/** 023 (T3803, REQ-AUT23-009; R1 T3740): con «El correo seleccionado ya está en uso» se ofrece iniciar sesión y «Olvidé mi contraseña» (el flujo de restablecimiento ya existe). */
export function EmailInUseLink({ message }: { readonly message: string | null | undefined }): JSX.Element | null {
  if (message !== EMAIL_IN_USE_MESSAGE) return null;
  return (
    <p className="text-sm text-slate-800">
      <Link to="/login" className="inline-flex min-h-12 items-center font-semibold text-primary underline">
        Iniciar sesión
      </Link>
      {' · '}
      <Link to="/restablecer-clave" className="inline-flex min-h-12 items-center font-semibold text-primary underline">
        Olvidé mi contraseña
      </Link>
    </p>
  );
}

/** Errores del alta que el esquema no cubre (023): correo obligatorio con su formato. Sin fecha de nacimiento (E2, D23-23: es opcional en «Mi cuenta»). Los del esquema (sin `email`) se conservan. */
export function registrationErrors(body: FormBody): FieldErrors {
  const schemaErrors = validateInput('RegisterUserInput', body);
  const { email: _schemaEmail, ...rest } = schemaErrors;
  const email = registrationEmailError(typeof body['email'] === 'string' ? body['email'] : undefined);
  return { ...rest, ...(email === undefined ? {} : { email }) };
}

export function RegisterPage(): JSX.Element {
  const session = useSession();
  const navigate = useNavigate();
  // 010 (REQ-MEN10-001): casilla «Soy mayor de edad (18+)» (023 E2, D23-23: sin fecha de nacimiento; es opcional en «Mi cuenta»). La versión del texto la fija el servidor.
  const [adult, setAdult] = useState(false);
  // 021 (REQ-REG21-001): casilla de Términos y Condiciones; la versión aceptada la fija el servidor.
  const [terms, setTerms] = useState(false);
  // 022 (E1, D22-19): casilla única de IA; opcional y nunca premarcada.
  const [ai, setAi] = useState(false);
  // 023 F R4 (T3764, auth-registration 0.6.0): casilla de Novedades; opcional, NUNCA premarcada; solo viaja `newsletterOptIn: true` cuando se marca.
  const [newsletter, setNewsletter] = useState(false);
  // 023 F (T3631, REQ-INV23-006): `/register?invite=<token>`. El token se lee una vez, pasa al fragmento y vive solo en memoria; el correo NO se precarga (la persona lo escribe y el servidor valida contra el hash).
  const location = useLocation();
  const invitesApi = useMemo(() => createEmailInvitationsApi(), []);
  const [inviteToken, setInviteToken] = useState<string | null>(() => readInviteToken(location.search, location.hash));
  const [invite, setInvite] = useState<{ readonly state: 'none' } | { readonly state: 'checking' } | { readonly state: 'valid'; readonly view: ValidatedInvitationView } | { readonly state: 'invalid' }>(() => (inviteToken === null ? { state: 'none' } : { state: 'checking' }));
  const [inviteMessage, setInviteMessage] = useState<string | null>(null);
  useEffect(() => {
    if (inviteToken === null) return;
    if (location.search !== '') navigate(inviteFragmentPath(location.pathname, inviteToken), { replace: true });
    let live = true;
    invitesApi
      .validate(inviteToken)
      .then((view) => live && setInvite({ state: 'valid', view }))
      .catch(() => live && setInvite({ state: 'invalid' }));
    return () => {
      live = false;
    };
  }, [inviteToken]); // eslint-disable-line react-hooks/exhaustive-deps
  const dropInvite = (): void => {
    setInviteToken(null);
    setInvite({ state: 'none' });
    setInviteMessage(null);
    navigate(location.pathname, { replace: true });
  };
  const form = useContractForm({
    schema: 'RegisterUserInput',
    initial: { username: '', displayName: '', email: '', password: '', confirmPassword: '' },
    validateOverride: (body) => registrationErrors(body),
    extraErrors: () => ({ ...(adult ? {} : { adultDeclaration: ADULT_DECLARATION_REQUIRED_MESSAGE }), ...(terms ? {} : { termsAccepted: TERMS_REQUIRED_MESSAGE }) }),
    send: async (body) => {
      const withInvite = invite.state === 'valid' && inviteToken !== null ? { inviteToken } : {};
      try {
        const pending = await session.register({ ...(body as Schemas['RegisterUserInput']), adultDeclaration: true, termsAccepted: true, ...registerAiFields(ai), ...(newsletter ? { newsletterOptIn: true } : {}), ...withInvite } as unknown as Schemas['RegisterUserInput']);
        navigate(pending === null ? '/' : ACCOUNT_STATUS_ROUTE[pending], { replace: true });
      } catch (cause) {
        // 404 uniforme: enlace inservible o correo distinto del invitado (no se distingue cual); el usuario puede corregir el correo o seguir sin invitacion.
        if (cause instanceof ApiProblem && cause.problem.code === 'ERR-INV23-NOT-FOUND') {
          setInviteMessage(INVITE_MISMATCH_MESSAGE);
          return;
        }
        throw cause;
      }
    },
  });
  const onSubmit = (e: FormEvent): void => {
    const body = formValues(form.values, [], []);
    const fieldErrors = registrationErrors(body);
    // 023: el foco va primero al correo (error propio del Bloque A); las casillas conservan su regla.
    const missing = firstMissingCheckbox(validateInput('RegisterUserInput', body), adult, terms);
    if (fieldErrors['email'] !== undefined) document.getElementById('register-email')?.focus();
    else if (missing === 'adult') document.getElementById('register-adultDeclaration')?.focus();
    else if (missing === 'terms') document.getElementById('register-termsAccepted')?.focus();
    void form.onSubmit(e);
  };
  return (
    <AuthLayout tabs="register" googleInviteToken={invite.state === 'valid' ? inviteToken : null} title="Crear cuenta" subtitle="Comienza a trackear la salud de tus mascotas." googleLead="O crea tu cuenta con Google, sin contraseña.">
      {invite.state === 'valid' ? (
        <div className="mb-3 grid gap-1">
          <p className="font-semibold text-slate-900">
            {invite.view.inviter.displayName} (@{invite.view.inviter.username}) te invitó a Tipi
          </p>
          <p className="text-sm text-slate-800">Crea tu cuenta con el correo al que llegó la invitación.</p>
        </div>
      ) : null}
      {invite.state === 'invalid' ? (
        <div className="mb-3 grid gap-2">
          <StatusBubble variant="warning">{INVITE_INVALID_MESSAGE}</StatusBubble>
          <button type="button" onClick={dropInvite} className="justify-self-start text-sm font-semibold text-primary underline">
            Crear cuenta sin invitación
          </button>
        </div>
      ) : null}
      {inviteMessage === null ? null : (
        <div className="mb-3 grid gap-2">
          <StatusBubble variant="error">{inviteMessage}</StatusBubble>
          <button type="button" onClick={dropInvite} className="justify-self-start text-sm font-semibold text-primary underline">
            Crear cuenta sin invitación
          </button>
        </div>
      )}
      <form noValidate aria-label="Crear cuenta" onSubmit={onSubmit} className="grid gap-3">
        <RequiredLegend />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField auth="register" id="register-username" label="Usuario (letras, números, . _ -)" name="username" autoComplete="username" placeholder="user.name" required value={form.values.username ?? ''} onChange={form.onChange} errors={form.errors} />
          <TextField auth="register" id="register-displayName" label="Nombre visible" name="displayName" autoComplete="off" placeholder="Tu nombre" required value={form.values.displayName ?? ''} onChange={form.onChange} errors={form.errors} />
        </div>
        <TextField auth="register" id="register-email" label={EMAIL_LABEL} errorIcon required name="email" type="email" autoComplete="email" placeholder="hola@ejemplo.com" value={form.values.email ?? ''} onChange={form.onChange} errors={form.errors} />
        <EmailInUseLink message={form.errors['email']} />
        <PasswordField auth="register" placeholder="Mínimo 10 caracteres" id="register-password" label="Contraseña (10 a 128, con mayúscula, número y símbolo)" name="password" autoComplete="new-password" required value={form.values.password ?? ''} onChange={form.onChange} errors={form.errors} />
        <PasswordStrengthMeter id="register-password" value={form.values.password ?? ''} />
        <PasswordField auth="register" placeholder="Repite tu contraseña" id="register-confirmPassword" label="Confirmar contraseña" name="confirmPassword" autoComplete="new-password" required value={form.values.confirmPassword ?? ''} onChange={form.onChange} errors={form.errors} />
        <CheckboxField id="register-adultDeclaration" label="Soy mayor de edad (18+)" name="adultDeclaration" required checked={adult} onChange={(_name, checked) => setAdult(checked)} errors={adultErrorsFor(form.errors, adult)} />
        <TermsAcceptanceField id="register-termsAccepted" checked={terms} onChange={setTerms} errors={form.errors} />
        <AiConsentField id="register-aiConsentAccepted" checked={ai} onChange={setAi} />
        <CheckboxField id="register-newsletterOptIn" label={NEWSLETTER_CHECKBOX_LABEL} name="newsletterOptIn" checked={newsletter} onChange={(_name, checked) => setNewsletter(checked)} errors={{}} />
        <FormError errors={form.errors} message={form.message} />
        <button type="submit" disabled={form.busy} className="group mt-2 flex min-h-12 w-full items-center justify-center gap-3 rounded-[2rem] bg-midnight py-4 text-lg font-bold text-white shadow-xl shadow-midnight/20 transition-all hover:bg-forest focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60">
          Registrarme
          <Icon name="user-plus" className="h-6 w-6" />
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-800">
        ¿Ya tienes cuenta?{' '}
        <Link to="/login" className="font-semibold text-primary underline">
          Inicia sesión
        </Link>
      </p>
    </AuthLayout>
  );
}
