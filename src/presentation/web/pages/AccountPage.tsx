/**
 * Pantalla `/cuenta` (T290, blueprint §5.4): perfil editable, cambio de contraseña y zona de peligro con el flujo de
 * eliminación de la cuenta en dos pasos visibles (REQ-ACC-002): primero se descarga el respaldo, que entrega un token efímero
 * guardado solo en memoria, y después se confirma con la frase literal y la contraseña. Solo campos y acciones del contrato 002;
 * la verificación real (frase, contraseña, token, propiedad compartida) es del servidor y sus errores salen del catálogo.
 *
 * Cuenta sin contraseña (009, T1220, REQ-DEL9-001/002): el aviso de T1122 se retira y se ofrece la eliminación con la prueba de titularidad (reautenticación con Google) y el listado de hogares bloqueantes del 409.
 *
 * Vincular Google (T1131, REQ-VIN8-002): con contraseña y sin Google se pide la contraseña actual y la SPA navega a la URL de autorización; con Google vinculado se muestra el estado (de `authMethods`).
 *
 * Foto de perfil (011, #78, T1556): panel «Foto de perfil» con el recortador de avatar reutilizado; solo subida propia, sin leer fotos de fuentes externas.
 *
 * Mi perfil en subsecciones (017, Bloque G, T2372, AD-17-08): 3 grupos en tablist vertical con `?tab=` (datos|seguridad|preferencias); paneles inactivos montados con `hidden`. J4 (T2469, REQ-PRF17-004..006): se retira «Legal y acerca de»; `?tab=legal` se normaliza a Datos con `replace` (valor fuera de la lista); Términos y Privacidad siguen en el pie (`LegalFooter`) y «Acerca de» en la barra (D-J6).
 *
 * Notificaciones (016, Bloque E, #96, T2254): sección entre «Teléfono» y «Vincular Google» (ancla `#notificaciones`); la lógica vive en `components/NotificationPreferences.tsx`.
 *
 * @implements REQ-CTA24-001, REQ-CTA24-002, REQ-CTA24-003, EDGE-024-019, INV-024-001, REQ-PRF17-001, REQ-PRF17-004, REQ-PRF17-005, REQ-PRF17-006, EDGE-017-030, SC-017-031, REQ-PRF17-002, REQ-PRF17-003, REQ-TAB17-001, REQ-PRE16-001, REQ-PRE16-002, REQ-PRE16-004, REQ-NAV13-002, REQ-PRF11-001, REQ-PRF11-002, INV-PRF11-001, REQ-DEL9-001, REQ-DEL9-002, INV-DEL9-001, EDGE-009-049, REQ-VIN8-001, REQ-VIN8-002, NFR-008-002, REQ-UI2-004, REQ-ACC-001, REQ-ACC-002, REQ-AUTH2-003, REQ-AUTH2-001, ERR-ACCOUNT-OWNS-SHARED-HOUSEHOLD, ERR-ACCOUNT-OWNS-SHARED-PETS, ERR-ACCOUNT-CONFIRMATION-MISMATCH, REQ-CLI20-005, REQ-MED20-002, EDGE-024-001, SC-024-001
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { UserAvatarEditor } from '../components/AvatarFramer.tsx';
import { Button, FormError, PasswordField, SelectField, TextField } from '../components/Field.tsx';
import { ImageLightbox } from '../components/ImageLightbox.tsx';
import { TimeZoneSelect } from '../components/TimeZoneSelect.tsx';
import { UserAvatar } from '../components/UserAvatar.tsx';
import { lightboxAlt, lightboxTriggerLabel } from '../image-lightbox.ts';
import { AccountBirthDateSection } from '../components/AccountBirthDate.tsx';
import { AccountEmailVerificationSection } from '../components/AccountEmailVerification.tsx';
import { AccountCredentialsSection } from '../components/AccountCredentials.tsx';
import { AccountPhoneSection } from '../components/AccountPhone.tsx';
import { EmailInvitationsSection } from '../components/EmailInvitations.tsx';
import { NotificationPreferences } from '../components/NotificationPreferences.tsx';
import { NotificationEmailPreferencesSection } from '../components/NotificationEmailPreferences.tsx';
import { AiConsentProfile } from '../components/AiConsentProfile.tsx';
import { ApiProblem, CSRF_PARAMS, catalogProblem, createAccountApi, problemMessage, unwrap } from '../api.ts';
import { DeletionApiError, createAccountDeletionApi, deletionFeedback, type AffectedHousehold, type DeletionFeedback } from '../account-deletion-google.ts';
import { humanSchemaMessage } from '../schema-messages.ts';
import { createUserAvatarApi } from '../user-avatar-api.ts';
import { GOOGLE_LINK_FIELD, googleLinkFeedback, startGoogleLink } from '../google-login.ts';
import { useSession } from '../session.tsx';
import { EMAIL_FORMAT_MESSAGE, EMAIL_LABEL, isEmailShaped } from '../birth-date.ts';
import { readSelfEmails, resolvePrimaryEmail, setPrimaryEmail, type PrimaryEmailSource } from '../self-emails.ts';
import { BACKUP_PERMISSION_TTL_MS, backupExpiresAt, deletionReadiness, type DeletionReadiness } from '../account-deletion-readiness.ts';
import { useContractForm } from '../use-contract-form.ts';
import { formValues, validateInput, type FieldErrors } from '../validation.ts';
import { nextFocusIndex, type Schemas } from '../view-model.ts';
import { ACCOUNT_TABS, useUrlTabState, type TabAllowance } from '../use-url-tab-state.ts';
import { downloadBlob, requestBackupExport } from './BackupPage.tsx';
import { useUserAvatar } from './AppShell.tsx';
import { BackLink } from '../components/BackNav.tsx';
import { Icon } from '../components/icons.tsx';
import { GLASS_CARD, HERO_BUBBLE, HERO_TITLE, PortalHero } from '../components/PortalHero.tsx';
import { StatusBubble } from '../components/StatusBubble.tsx';
import { HOUSEHOLD_PHRASE as HP } from '../terms.ts';
import { browserRenewal } from '../browser-scheduler.ts';

const LANGUAGES = [
  { value: 'es', label: 'Español' },
  { value: 'en', label: 'Inglés' },
  { value: 'pt', label: 'Portugués' },
] as const;

/** Frase literal de `DeleteAccountWithGoogleInput` (REQ-ACC-002 (3)); el servidor la vuelve a verificar. */
const DELETE_PHRASE = 'ELIMINAR MI CUENTA';

const CARD = `${GLASS_CARD} grid gap-4 rounded-panel p-card shadow-sm sm:p-10`;
const H2 = 'font-display text-2xl tracking-tight text-midnight';
const DANGER = 'grid gap-4 rounded-panel border-2 border-red-100 bg-red-50 p-card text-red-900 shadow-sm sm:p-8';

/** T2817 (REQ-CLI20-005): el texto auxiliar de la contraseña nueva va FUERA de la etiqueta para que las dos cajas queden alineadas a la misma altura. */
export const PASSWORD_RULES_HELP = 'La contraseña nueva debe tener de 10 a 128 caracteres, con mayúscula, número y símbolo.';

/** Cabecera de las zonas de peligro (draft 5): icono alert-triangle en caja roja + título. */
function DangerHeading({ children }: { readonly children: JSX.Element }): JSX.Element {
  return (
    <div className="flex items-center gap-4">
      <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-100 text-red-700">
        <Icon name="alert-triangle" className="h-7 w-7" />
      </span>
      {children}
    </div>
  );
}

function SavedNotice({ text }: { readonly text: string | null }): JSX.Element | null {
  if (text === null) return null;
  return (
    <StatusBubble variant="success">
      {text}
    </StatusBubble>
  );
}

/** Panel «Foto de perfil»: la foto actual (o iniciales), elegir y encuadrar una foto nueva, reemplazar y quitar. Quitar la foto devuelve las iniciales; no hay fotos de fuentes externas. */
function AvatarSection(): JSX.Element {
  const { user } = useSession();
  const { avatarVersion, avatarFocus, setAvatarVersion, setAvatarFocus } = useUserAvatar();
  const api = useMemo(() => createUserAvatarApi(), []);
  const titleRef = useRef<HTMLHeadingElement>(null);
  return (
    <section aria-labelledby="avatar-title" className={`${CARD} min-w-0 grid-cols-[minmax(0,1fr)]`}>
      <h2 id="avatar-title" tabIndex={-1} ref={titleRef} className={`${H2} focus-visible:outline-none`}>
        Foto de perfil
      </h2>
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
        <span className="inline-flex rounded-full border-4 border-white shadow-md">
        <UserAvatar displayName={user?.displayName ?? ''} avatarVersion={avatarVersion} avatarFocus={avatarFocus} size={128}
          wrapImage={({ imagePath, image }) => (
            <ImageLightbox
              idPrefix="account-avatar-lightbox"
              title={lightboxAlt('ACCOUNT_PROFILE', {})}
              alt={lightboxAlt('ACCOUNT_PROFILE', {})}
              src={imagePath}
              fallbackRef={titleRef}
              renderTrigger={({ ref, open }) => (
                <button type="button" ref={ref} aria-label={lightboxTriggerLabel('ACCOUNT_PROFILE', {})} onClick={open} className="inline-flex h-full w-full rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-terracota">
                  {image}
                </button>
              )}
            />
          )}
        />
        </span>
        <button type="button" aria-label="Elegir una foto nueva de perfil" onClick={() => document.getElementById('avatar-file')?.click()} className="absolute bottom-1 right-1 inline-flex h-12 w-12 items-center justify-center rounded-full border-2 border-white bg-forest text-lime shadow-md transition-colors hover:bg-midnight focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">
          <Icon name="camera" className="h-5 w-5" />
        </button>
        </div>
        <span className="sr-only">{avatarVersion === null ? 'Sin foto: se muestran tus iniciales.' : 'Tienes una foto de perfil.'}</span>
        <p className="max-w-prose text-sm text-text-muted">Solo tú ves esta foto. Sube una imagen y elige qué parte se ve en el círculo; al pulsar la foto se ve completa. Con «Eliminar foto» vuelven tus iniciales.</p>
      </div>
      <UserAvatarEditor
        api={api}
        avatarVersion={avatarVersion}
        avatarFocus={avatarFocus}
        onChanged={(version, focus) => {
          setAvatarVersion(version);
          setAvatarFocus(focus);
        }}
      />
    </section>
  );
}

/**
 * Correos de la cuenta (023, T3803, REQ-AUT23-011, REQ-AUT23-012): con un correo de Google vinculado se muestran el local (con su estado de verificación) y el de Google, y el titular elige cuál es el
 * principal (notificaciones y actividad). Si el elegido falta, el principal efectivo vuelve al local. Nada se borra ni se sobrescribe (INV-023-009). Sin correo de Google no se muestra.
 */
export function EmailsBlock(): JSX.Element | null {
  const { user, setUser } = useSession();
  const api = useMemo(() => createAccountApi(), []); // cliente tipado v45 (T3820); referencia estable (lección PR #101)
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ readonly variant: 'success' | 'error'; readonly text: string } | null>(null);
  const emails = readSelfEmails(user);
  if (user === null || emails === null || emails.google === null) return null; // sin correo de Google no hay nada que elegir (`emails` siempre existe desde 0.4.0 por `birthDateSet`)
  const effective = resolvePrimaryEmail(emails);
  const choose = (source: PrimaryEmailSource): void => {
    if (busy || effective?.source === source) return;
    setBusy(true);
    setNotice(null);
    setPrimaryEmail(api, source)
      .then((next) => {
        setUser({ ...user, emails: { ...(user as { emails?: object }).emails, ...next } } as unknown as typeof user); // conserva `birthDateSet`
        setNotice({ variant: 'success', text: 'Correo principal actualizado.' });
      })
      .catch(() => setNotice({ variant: 'error', text: 'No se pudo cambiar el correo principal. Intenta de nuevo.' }))
      .finally(() => setBusy(false));
  };
  const OPTIONS: ReadonlyArray<readonly [PrimaryEmailSource, string, string | null]> = [
    ['LOCAL', 'Correo de tu cuenta', emails.local === null ? null : `${emails.local.address}${emails.local.verified ? ' (verificado)' : ' (sin verificar)'}`],
    ['GOOGLE', 'Correo de Google', emails.google === null ? null : emails.google.address],
  ];
  return (
    <fieldset aria-labelledby="primary-email-legend" className="mt-4 grid gap-2 border-t border-slate-200 pt-4">
      <legend id="primary-email-legend" className="text-sm font-semibold text-slate-800">
        Correo principal
      </legend>
      <p className="text-sm text-text-muted">Es el correo para tus notificaciones y actividad. Puedes iniciar sesión con cualquiera de los dos y no se borra ninguno.</p>
      {OPTIONS.map(([source, label, value]) => (
        <label key={source} className={`flex min-h-12 items-center gap-3 text-sm ${value === null ? 'text-slate-500' : 'font-semibold text-slate-800'}`}>
          <input type="radio" name="primary-email" value={source} checked={effective?.source === source} disabled={value === null || busy} onChange={() => choose(source)} className="h-6 w-6 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2" />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {label}: {value ?? 'sin correo'}
          </span>
        </label>
      ))}
      <StatusBubble variant={notice?.variant ?? 'success'}>{notice?.text}</StatusBubble>
    </fieldset>
  );
}

function ProfileSection(): JSX.Element {
  const { api, user, setUser } = useSession();
  const [saved, setSaved] = useState<string | null>(null);
  const hadEmail = user?.email !== null && user?.email !== undefined && user.email !== '';
  const form = useContractForm({
    schema: 'UpdateProfileInput',
    // 023 (T3520): un correo con formato inválido muestra el mensaje del prototipo; vacío sigue permitido (cuentas previas sin correo no se bloquean).
    validateOverride: (body) => {
      const { email: _email, ...rest } = validateInput('UpdateProfileInput', body);
      const email = typeof body['email'] === 'string' && !isEmailShaped(body['email']) ? EMAIL_FORMAT_MESSAGE : undefined;
      return { ...rest, ...(email === undefined ? {} : { email }) };
    },
    initial: {
      displayName: user?.displayName ?? '',
      email: user?.email ?? '',
      preferredLanguage: user?.preferredLanguage ?? 'es',
      timezone: user?.timezone ?? '',
    },
    send: async (body) => {
      setSaved(null);
      // Un correo vacío sobre un perfil que tenía correo lo borra (el contrato admite `null`).
      const payload = body.email === undefined && user?.email !== null && user?.email !== undefined ? { ...body, email: null } : body;
      setUser(await unwrap(api.PATCH('/account/profile', { params: CSRF_PARAMS, body: payload as Schemas['UpdateProfileInput'] })));
      setSaved(hadEmail || body.email === undefined ? 'Perfil actualizado.' : 'Correo guardado.');
    },
  });
  return (
    <section aria-labelledby="profile-title" className={`${CARD} relative z-20`}>
      <h2 id="profile-title" className={H2}>
        Datos de perfil
      </h2>
      <form noValidate aria-label="Perfil" onSubmit={(e) => void form.onSubmit(e)} className="grid gap-3">
        <p className="text-sm text-text-muted">{`Usuario: ${user?.username ?? ''} (no editable)`}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField id="profile-displayName" label="Nombre visible" name="displayName" required value={form.values.displayName ?? ''} onChange={form.onChange} errors={form.errors} />
          <TextField id="profile-email" label={EMAIL_LABEL} errorIcon name="email" type="email" autoComplete="email" placeholder="hola@ejemplo.com" value={form.values.email ?? ''} onChange={form.onChange} errors={form.errors} />
          <SelectField id="profile-preferredLanguage" label="Idioma" name="preferredLanguage" value={form.values.preferredLanguage ?? 'es'} options={LANGUAGES} onChange={form.onChange} errors={form.errors} />
          <TimeZoneSelect id="profile-timezone" label="Zona horaria" value={form.values.timezone ?? ''} onChange={(zone) => form.onChange('timezone', zone)} />
        </div>
        <FormError errors={form.errors} message={form.message} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={form.busy}>
            Guardar cambios
          </Button>
          <SavedNotice text={saved} />
        </div>
      </form>
      <AccountBirthDateSection />
      <AccountEmailVerificationSection />
      <EmailsBlock />
    </section>
  );
}

function PasswordSection(): JSX.Element {
  const { api } = useSession();
  const [saved, setSaved] = useState<string | null>(null);
  const form = useContractForm({
    schema: 'ChangePasswordInput',
    initial: { currentPassword: '', newPassword: '' },
    resetOnSuccess: true,
    send: async (body) => {
      setSaved(null);
      await unwrap(api.POST('/account/password', { params: CSRF_PARAMS, body: body as Schemas['ChangePasswordInput'] }));
      setSaved('Contraseña cambiada.');
    },
  });
  return (
    <section aria-labelledby="password-title" className={CARD}>
      <h2 id="password-title" className={H2}>
        Cambiar contraseña
      </h2>
      <form noValidate aria-label="Cambiar contraseña" onSubmit={(e) => void form.onSubmit(e)} className="grid gap-3">
        <div data-testid="password-fields" className="grid items-start gap-3 sm:grid-cols-2">
          <PasswordField id="password-currentPassword" label="Contraseña actual" name="currentPassword" autoComplete="current-password" required value={form.values.currentPassword ?? ''} onChange={form.onChange} errors={form.errors} />
          <PasswordField id="password-newPassword" label="Contraseña nueva" name="newPassword" autoComplete="new-password" required value={form.values.newPassword ?? ''} onChange={form.onChange} errors={form.errors} />
        </div>
        <p className="text-sm text-text-muted">{PASSWORD_RULES_HELP} Las demás sesiones se cierran; esta se conserva.</p>
        <FormError errors={form.errors} message={form.message} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={form.busy}>
            Cambiar contraseña
          </Button>
          <SavedNotice text={saved} />
        </div>
      </form>
    </section>
  );
}

export interface DeleteAccountViewProps {
  readonly values: Readonly<Record<string, string>>;
  readonly errors: FieldErrors;
  readonly message: string | null;
  readonly busy: boolean;
  /** Descarga del respaldo en curso (se libera siempre en el bloque de cierre, EDGE-024-019). */
  readonly downloading: boolean;
  readonly backupReady: boolean;
  readonly exportError: string | null;
  readonly readiness: DeletionReadiness;
  readonly onChange: (name: string, value: string) => void;
  readonly onDownload: () => void;
  readonly onSubmit: (event: FormEvent) => void;
}

/** Vista pura de la zona de peligro con contraseña (024, T3912): el botón dice qué requisito falta y el error de descarga se anuncia. @implements REQ-CTA24-001, REQ-CTA24-002, EDGE-024-019 */
export function DeleteAccountView(props: DeleteAccountViewProps): JSX.Element {
  const { values, errors, message, busy, downloading, backupReady, exportError, readiness, onChange, onDownload, onSubmit } = props;
  return (
    <section aria-labelledby="danger-title" className={DANGER}>
      <DangerHeading>
        <h2 id="danger-title" className="font-display text-2xl tracking-tight text-red-900">
          Zona de peligro: eliminar la cuenta
        </h2>
      </DangerHeading>
      <p className="max-w-prose text-sm">Se eliminan tu cuenta y todos tus datos: perderás todo y no se puede deshacer. Te sugerimos descargar un respaldo antes de continuar.</p>
      <div className="grid gap-2">
        <p className="text-sm font-semibold">Paso 1 (recomendado): descarga tu respaldo</p>
        <div>
          <Button variant="secondary" onClick={onDownload} disabled={downloading}>
            {downloading ? 'Descargando…' : 'Descargar respaldo'}
          </Button>
        </div>
        <FormError message={exportError} />
        {backupReady ? <StatusBubble variant="success">Respaldo descargado. Guárdalo en un lugar seguro antes de eliminar tu cuenta.</StatusBubble> : null}
      </div>
      <form noValidate aria-label="Eliminar cuenta" onSubmit={onSubmit} className="grid gap-3">
        <p className="text-sm font-semibold">Paso 2: confirma</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField id="deletion-confirmationPhrase" label="Escribe ELIMINAR MI CUENTA" name="confirmationPhrase" required value={values.confirmationPhrase ?? ''} onChange={onChange} errors={errors} />
          <PasswordField id="deletion-password" label="Contraseña actual" name="password" autoComplete="current-password" required value={values.password ?? ''} onChange={onChange} errors={errors} />
        </div>
        <FormError errors={errors} message={message} />
        <p id="deletion-submit-help" data-deletion-hint aria-live="polite" className="max-w-prose text-sm">
          {readiness.hint}
        </p>
        <div>
          <Button type="submit" variant="danger" disabled={busy || !readiness.ready} describedBy="deletion-submit-help">
            Eliminar mi cuenta
          </Button>
        </div>
      </form>
    </section>
  );
}

function DangerZone(): JSX.Element {
  const { api, dropSession } = useSession();
  const navigate = useNavigate();
  // El token efímero de la exportación vive solo en memoria: nunca en localStorage ni en la URL (REQ-ACC-002).
  const [token, setToken] = useState<string | null>(null);
  const [issuedAt, setIssuedAt] = useState<number | null>(null);
  const [now, setNow] = useState<number>(() => browserRenewal.now());
  const [downloading, setDownloading] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const form = useContractForm({
    schema: 'DeleteAccountInput',
    initial: { confirmationPhrase: '', password: '' },
    send: async (body) => {
      // El servidor exige el token efímero del respaldo (INV-024-001): si la persona no descargó el respaldo (o venció), se pide uno al enviar y se descarta el archivo.
      const vigente = token !== null && issuedAt !== null && browserRenewal.now() < issuedAt + BACKUP_PERMISSION_TTL_MS;
      const permission = vigente ? token : (await requestBackupExport(api)).token;
      await unwrap(api.POST('/account/deletion', { params: CSRF_PARAMS, body: { ...body, backupConfirmationToken: permission } as Schemas['DeleteAccountInput'] }));
      dropSession();
      navigate('/login', { replace: true, state: { reason: 'deleted' } });
    },
  });
  // 024 (T3912): al vencer el permiso de 10 minutos se descarta el token y se avisa; el servidor sigue siendo quien decide (INV-024-001).
  useEffect(() => {
    const expiresAt = backupExpiresAt(issuedAt);
    if (expiresAt === null) return undefined;
    return browserRenewal.scheduler.after(() => setNow(browserRenewal.now()), Math.max(0, expiresAt - browserRenewal.now()));
  }, [issuedAt]);
  const readiness = deletionReadiness({ phrase: form.values.confirmationPhrase ?? '', password: form.values.password ?? '' });
  const expired = token !== null && issuedAt !== null && now >= issuedAt + BACKUP_PERMISSION_TTL_MS;
  const download = async (): Promise<void> => {
    setExportError(null);
    setDownloading(true);
    try {
      const exported = await requestBackupExport(api);
      downloadBlob(exported.blob, exported.fileName);
      const issued = browserRenewal.now();
      setToken(exported.token);
      setIssuedAt(issued);
      setNow(issued);
    } catch (e) {
      setExportError(problemMessage(e instanceof ApiProblem ? e.problem : catalogProblem('ERR-INTERNAL-UNEXPECTED')));
    } finally {
      setDownloading(false);
    }
  };
  return (
    <DeleteAccountView
      values={form.values}
      errors={form.errors}
      message={form.message}
      busy={form.busy}
      downloading={downloading}
      backupReady={token !== null && !expired}
      exportError={exportError}
      readiness={readiness}
      onChange={form.onChange}
      onDownload={() => void download()}
      onSubmit={(e) => void form.onSubmit(e)}
    />
  );
}

export interface DeleteGoogleViewProps {
  readonly phrase: string;
  readonly errors: FieldErrors;
  /** Mensaje global (hogares activos u otro error del catálogo). */
  readonly message: string | null;
  /** Falta la prueba de titularidad (EDGE-009-031): se muestra junto al botón de Google. */
  readonly reauthMessage: string | null;
  /** Hogares bloqueantes del 409 (EDGE-009-049). */
  readonly households: readonly AffectedHousehold[];
  /** El respaldo ya se descargó y su token está en memoria. */
  readonly backupReady: boolean;
  readonly backupError: string | null;
  readonly busy: boolean;
  readonly reauthBusy: boolean;
  readonly onChange: (name: string, value: string) => void;
  readonly onReauth: () => void;
  readonly onDownload: () => void;
  readonly onSubmit: (event: FormEvent) => void;
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/**
 * Eliminación de una cuenta sin contraseña (REQ-DEL9-001, REQ-DEL9-002; sustituye al aviso informativo de T1122). Tres pasos: confirmar con Google (prueba de titularidad, D9-17 = A;
 * la SPA navega a Google y vuelve a este perfil), descargar el respaldo y escribir la frase literal. No hay campo de contraseña. Presentación pura (render estático en las pruebas).
 */
export function DeleteGoogleView(props: DeleteGoogleViewProps): JSX.Element {
  const { phrase, errors, message, reauthMessage, households, backupReady, backupError, busy, reauthBusy, onChange, onReauth, onDownload, onSubmit } = props;
  const showResult = message !== null || households.length > 0;
  return (
    <section aria-labelledby="delete-google-title" data-account-delete-google className={DANGER}>
      <DangerHeading>
        <h2 id="delete-google-title" tabIndex={-1} className="font-display text-2xl tracking-tight text-red-900">
          Zona de peligro: eliminar la cuenta
        </h2>
      </DangerHeading>
      <p className="max-w-prose text-sm">Tu cuenta se creó con Google, por eso entras con Google y no tienes una contraseña en Tipi.</p>
      <p className="max-w-prose text-sm">Se eliminan tu cuenta y todos tus datos: perderás todo y no se puede deshacer. Te sugerimos descargar un respaldo antes de continuar.</p>
      <div className="grid gap-2">
        <p className="text-sm font-semibold">Paso 1: confirma que eres tú con Google</p>
        <p id="delete-google-reauth-help" className="max-w-prose text-sm">
          Google te pedirá volver a confirmar tu identidad y regresarás a esta pantalla.
        </p>
        <div>
          <Button variant="secondary" onClick={onReauth} disabled={reauthBusy} describedBy="delete-google-reauth-help">
            Confirmar con Google
          </Button>
        </div>
        {reauthMessage === null ? null : (
          <StatusBubble variant="error">{reauthMessage}</StatusBubble>
        )}
      </div>
      <div className="grid gap-2">
        <p className="text-sm font-semibold">Paso 2 (recomendado): descarga tu respaldo</p>
        <div>
          <Button variant="secondary" onClick={onDownload}>
            Descargar respaldo
          </Button>
        </div>
        <FormError message={backupError} />
        {backupReady ? (
          <StatusBubble variant="success">Respaldo descargado. Guárdalo en un lugar seguro antes de eliminar tu cuenta.</StatusBubble>
        ) : null}
      </div>
      <form noValidate aria-label="Eliminar cuenta con Google" onSubmit={onSubmit} className="grid gap-3">
        <p className="text-sm font-semibold">Paso 3: escribe la frase para eliminar</p>
        <TextField id="delete-google-confirmationPhrase" label="Escribe ELIMINAR MI CUENTA" name="confirmationPhrase" required value={phrase} onChange={onChange} errors={errors} />
        {showResult ? (
          <div id="delete-google-result" tabIndex={-1} className="grid gap-3">
            <FormError message={message} />
            {households.length === 0 ? null : (
              <div data-delete-households className="grid gap-2 rounded-2xl border border-danger bg-white p-4">
                <h3 id="delete-google-households-title" className="text-base font-semibold">
                  {HP.p} afectadas
                </h3>
                <ul aria-labelledby="delete-google-households-title" className="grid gap-2">
                  {households.map((household) => (
                    <li key={household.householdId} className="min-w-0 break-words text-sm">
                      <span className="font-semibold">{household.name}</span>
                      {`: ${plural(household.activeMembers, 'miembro activo', 'miembros activos')} y ${plural(household.sharedPets, 'mascota compartida', 'mascotas compartidas')}`}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : null}
        <p id="delete-google-submit-help" className="max-w-prose text-sm">
          {backupReady ? 'La eliminación es definitiva.' : 'La eliminación es definitiva y perderás todo. Si aún no descargaste el respaldo, hazlo antes de continuar.'}
        </p>
        <div>
          <Button type="submit" variant="danger" disabled={busy} describedBy="delete-google-submit-help">
            Eliminar mi cuenta
          </Button>
        </div>
      </form>
    </section>
  );
}

function DeleteGoogleSection(): JSX.Element {
  const { api, dropSession } = useSession();
  const navigate = useNavigate();
  const deletion = useMemo(() => createAccountDeletionApi(), []);
  // El token efímero del respaldo vive solo en memoria: nunca en localStorage ni en la URL (REQ-ACC-002).
  const [token, setToken] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [phrase, setPhrase] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [feedback, setFeedback] = useState<DeletionFeedback>({ message: null, reauthMessage: null, households: [] });
  const [busy, setBusy] = useState(false);
  const [reauthBusy, setReauthBusy] = useState(false);
  /** Peticiones de foco al resultado o al campo con error (WCAG 3.3.1): el efecto actúa tras el render. Sin temporizadores (REQ-UI-002). */
  const [focusTarget, setFocusTarget] = useState<{ readonly id: string; readonly n: number } | null>(null);
  useEffect(() => {
    if (focusTarget !== null) document.getElementById(focusTarget.id)?.focus();
  }, [focusTarget]);
  const focus = (id: string): void => setFocusTarget((t) => ({ id, n: (t?.n ?? 0) + 1 }));

  const fail = (error: unknown): DeletionFeedback => (error instanceof DeletionApiError ? deletionFeedback(error) : deletionFeedback(new DeletionApiError('ERR-INTERNAL-UNEXPECTED', 0)));

  const reauth = (): void => {
    setReauthBusy(true);
    setFeedback({ message: null, reauthMessage: null, households: [] });
    deletion
      .startReauth()
      .then((url) => window.location.assign(url))
      .catch((error: unknown) => {
        const failed = fail(error);
        setFeedback({ message: null, reauthMessage: failed.message ?? failed.reauthMessage, households: [] });
        setReauthBusy(false);
      });
  };
  const download = (): void => {
    setBackupError(null);
    requestBackupExport(api)
      .then((exported) => {
        downloadBlob(exported.blob, exported.fileName);
        setToken(exported.token);
      })
      .catch((e: unknown) => setBackupError(problemMessage(e instanceof ApiProblem ? e.problem : catalogProblem('ERR-INTERNAL-UNEXPECTED'))));
  };
  const onSubmit = (event: FormEvent): void => {
    event.preventDefault();
    setFeedback({ message: null, reauthMessage: null, households: [] });
    if (phrase !== DELETE_PHRASE) {
      setErrors({ confirmationPhrase: humanSchemaMessage('confirmationPhrase') });
      focus('delete-google-confirmationPhrase');
      return;
    }
    setErrors({});
    setBusy(true);
    deletion
      .deleteAccount({ confirmationPhrase: phrase, ...(token === null ? {} : { backupConfirmationToken: token }) })
      .then(() => {
        dropSession();
        navigate('/login', { replace: true, state: { reason: 'deleted' } });
      })
      .catch((error: unknown) => {
        const next = fail(error);
        setFeedback(next);
        focus(next.reauthMessage === null ? 'delete-google-result' : 'delete-google-title');
        setBusy(false);
      });
  };

  return (
    <DeleteGoogleView
      phrase={phrase}
      errors={errors}
      message={feedback.message}
      reauthMessage={feedback.reauthMessage}
      households={feedback.households}
      backupReady={token !== null}
      backupError={backupError}
      busy={busy}
      reauthBusy={reauthBusy}
      onChange={(_name, value) => setPhrase(value)}
      onReauth={reauth}
      onDownload={download}
      onSubmit={onSubmit}
    />
  );
}

interface GoogleLinkViewProps {
  readonly values: Readonly<Record<string, string>>;
  readonly errors: FieldErrors;
  readonly message: string | null;
  readonly busy: boolean;
  readonly onChange: (name: string, value: string) => void;
  readonly onSubmit: (event: FormEvent) => void;
}

/** Presentación pura del formulario «Vincular Google» (render estático en las pruebas). Mismos controles de 48 px y tarjeta neutra que el resto del perfil (T1122). */
export function GoogleLinkView({ values, errors, message, busy, onChange, onSubmit }: GoogleLinkViewProps): JSX.Element {
  return (
    <section aria-labelledby="google-link-title" data-google-link className={CARD}>
      <h2 id="google-link-title" className={H2}>
        Vincular Google
      </h2>
      <p className="max-w-prose text-sm">Vincula tu cuenta de Google para poder entrar también con ella. Te pedimos tu contraseña actual para confirmar que eres tú, y las demás sesiones se cierran al terminar.</p>
      <form noValidate aria-label="Vincular Google" onSubmit={onSubmit} className="grid gap-3">
        <PasswordField id="google-link-currentPassword" label="Contraseña actual" name={GOOGLE_LINK_FIELD} autoComplete="current-password" required value={values[GOOGLE_LINK_FIELD] ?? ''} onChange={onChange} errors={errors} />
        <FormError message={message} />
        <div>
          <Button type="submit" variant="secondary" disabled={busy}>
            Vincular Google
          </Button>
        </div>
      </form>
    </section>
  );
}

function GoogleLinkSection(): JSX.Element {
  const { api } = useSession();
  const [values, setValues] = useState<Readonly<Record<string, string>>>({ [GOOGLE_LINK_FIELD]: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Peticiones de foco al campo con error (H-T1122-S1): el efecto actúa tras el render, cuando el campo ya muestra `aria-describedby`. Sin temporizadores (REQ-UI-002). */
  const [errorFocus, setErrorFocus] = useState(0);
  useEffect(() => {
    if (errorFocus > 0) document.getElementById('google-link-currentPassword')?.focus();
  }, [errorFocus]);

  const onSubmit = (event: FormEvent): void => {
    event.preventDefault();
    const body = formValues(values, [], []);
    const clientErrors = validateInput('GoogleLinkStartInput', body);
    setErrors(clientErrors);
    setMessage(null);
    if (Object.keys(clientErrors).length > 0) {
      setErrorFocus((n) => n + 1);
      return;
    }
    setBusy(true);
    startGoogleLink(api, body as Schemas['GoogleLinkStartInput'])
      .then((view) => {
        // La contraseña ya cumplió su función: no se conserva en el estado mientras el navegador sale hacia Google.
        setValues({ [GOOGLE_LINK_FIELD]: '' });
        window.location.assign(view.authorizationUrl);
      })
      .catch((error: unknown) => {
        const feedback = googleLinkFeedback(error instanceof ApiProblem ? error.problem : catalogProblem('ERR-INTERNAL-UNEXPECTED'));
        setErrors(feedback.errors);
        setMessage(feedback.message);
        if (feedback.focusField) setErrorFocus((n) => n + 1);
      })
      .finally(() => setBusy(false));
  };

  return <GoogleLinkView values={values} errors={errors} message={message} busy={busy} onChange={(name, value) => setValues((v) => ({ ...v, [name]: value }))} onSubmit={onSubmit} />;
}

/** Ancla `#notificaciones` (016, Bloque E; acta §4.3): enfoca el `h2` de la sección y la lleva a la vista sin animación; sin listeners de foco/visibilidad (INV-AUTH2-002). */
const NOTIFICATIONS_ANCHOR = '#notificaciones';
function showNotificationsTitle(): void {
  const title = document.getElementById('notificaciones-title');
  title?.focus();
  title?.scrollIntoView({ block: 'start' });
}

/** Grupos de Mi perfil (017, T2372, AD-17-08): orden y etiquetas fijos; el valor viaja en `?tab=`. */
const ACCOUNT_GROUPS: ReadonlyArray<{ readonly value: (typeof ACCOUNT_TABS)[number]; readonly label: string }> = [
  { value: 'datos', label: 'Datos personales y contacto' },
  { value: 'seguridad', label: 'Seguridad y sesión' },
  { value: 'preferencias', label: 'Preferencias' },
];
const ACCOUNT_ALLOWANCE: TabAllowance = { tabs: ACCOUNT_TABS, subs: [] };
const accountTabId = (value: string): string => `account-tab-${value}`;
const accountPanelId = (value: string): string => `account-panel-${value}`;
const TAB_BASE = 'inline-flex min-h-12 w-full items-center rounded-2xl border-l-4 px-4 py-2 text-left text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const PANEL_BASE = 'min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

export function AccountPage(): JSX.Element {
  const { user, refresh } = useSession();
  const { hash } = useLocation();
  const urlTab = useUrlTabState('account', ACCOUNT_ALLOWANCE, (prev, next) => {
    if (prev.tab !== next.tab) document.getElementById(accountTabId(next.tab))?.focus();
  });
  const active = urlTab.tab;
  useEffect(() => {
    if (hash === NOTIFICATIONS_ANCHOR && active === 'preferencias') showNotificationsTitle();
  }, [hash, active]);
  /** Reenfoque único al terminar de cargar la sección (otras secciones empujan el contenido): solo si el foco sigue en el `h2` o en `body`. */
  const onNotificationsSettled = useCallback((): void => {
    if (hash !== NOTIFICATIONS_ANCHOR) return;
    const current = document.activeElement;
    if (current === null || current === document.body || current.id === 'notificaciones-title') showNotificationsTitle();
  }, [hash]);
  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const to = nextFocusIndex(event.key, index, ACCOUNT_GROUPS.length);
    if (to === null) return;
    event.preventDefault();
    const target = ACCOUNT_GROUPS[to];
    if (target === undefined) return;
    urlTab.selectTab(target.value);
    document.getElementById(accountTabId(target.value))?.focus();
  };
  // Una respuesta sin `authMethods` (opcional en el contrato) se trata como cuenta con contraseña.
  const hasPassword = user?.authMethods?.password !== false;
  const hasGoogle = user?.authMethods?.google === true;
  const panels: Record<(typeof ACCOUNT_TABS)[number], JSX.Element> = {
    datos: (
      <>
        <AvatarSection />
        <ProfileSection />
        <AccountPhoneSection initial={(user as { readonly phone?: string | null } | null)?.phone} refresh={refresh} />
        <EmailInvitationsSection />
      </>
    ),
    seguridad: (
      <>
        <AccountCredentialsSection hasPassword={hasPassword} hasGoogle={hasGoogle} />
        {hasGoogle ? null : hasPassword ? <GoogleLinkSection /> : null}
        {hasPassword ? (
          <>
            <PasswordSection />
            <DangerZone />
          </>
        ) : (
          <DeleteGoogleSection />
        )}
      </>
    ),
    preferencias: (
      <>
        <NotificationPreferences onSettled={onNotificationsSettled} />
        <NotificationEmailPreferencesSection />
        <AiConsentProfile />
      </>
    ),
  };
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      <BackLink to="/">Volver a Mascotas</BackLink>
      <PortalHero
        heading={<h1 className={HERO_TITLE}>Perfil</h1>}
        bubble={
          <>
            <span className={HERO_BUBBLE}>Ajustes</span>
            <span className="text-sm text-white/70">Configuración de cuenta</span>
          </>
        }
        description="Gestiona tus datos personales, preferencias de idioma y seguridad para mantener tu experiencia en Tipi siempre protegida."
      />
      <div className="mx-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)] gap-8 lg:max-w-5xl lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start">
        <div role="tablist" aria-label="Secciones del perfil" aria-orientation="vertical" className="grid gap-1 rounded-[2rem] bg-midnight/5 p-1 lg:sticky lg:top-4">
          {ACCOUNT_GROUPS.map((group, index) => {
            const selected = group.value === active;
            return (
              <button
                key={group.value}
                type="button"
                role="tab"
                id={accountTabId(group.value)}
                aria-selected={selected}
                aria-controls={accountPanelId(group.value)}
                tabIndex={selected ? 0 : -1}
                onClick={() => urlTab.selectTab(group.value)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
                className={`${TAB_BASE} ${selected ? 'border-lime bg-forest font-semibold text-lime' : 'border-transparent text-midnight/70 hover:bg-white'}`}
              >
                {group.label}
              </button>
            );
          })}
        </div>
        <div className="min-w-0">
          {ACCOUNT_GROUPS.map((group) => (
            <div key={group.value} role="tabpanel" id={accountPanelId(group.value)} aria-labelledby={accountTabId(group.value)} tabIndex={0} hidden={group.value !== active} className={PANEL_BASE}>
              <div className="grid grid-cols-[minmax(0,1fr)] gap-4">{panels[group.value]}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
