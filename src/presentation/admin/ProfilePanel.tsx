/**
 * «Mi perfil» de /admin (021, I-bis, T3144; prototipo T3142 aprobado por Neo; REQ-ADM21-006, REQ-ADM21-008, REQ-ADM21-009, EDGE-021-018, NFR-021-007): foto propia con recortador, nombre visible, preferencias
 * (zona horaria, avisos, idioma), «Cuenta de Google» de solo lectura (con el correo, solo si la cuenta tiene Google: decisión 1b de Neo), «Cambiar contraseña» (el mismo `PasswordChangeLauncher` de O, solo con
 * contraseña) y «Cerrar mis otras sesiones». Todo mensaje va en `StatusBubble`; el foco va al primer campo con error; objetivos táctiles >= 44 px. La red vive en `profile-api.ts` (solo `/api/admin/*`,
 * sujeto = la sesión). `ProfilePanelView` es presentacional; `ProfilePanel` carga, guarda y relee.
 *
 * @implements REQ-ADM21-006, REQ-ADM21-008, REQ-ADM21-009, EDGE-021-018, NFR-021-007
 */
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AdminAvatarEditor } from './AvatarCropper.tsx';
import { PasswordChangeLauncher } from './PasswordChangeLauncher.tsx';
import { FIELD_CLASS, FOCUS_RING, PRIMARY_BUTTON, OUTLINE_BUTTON } from './PasswordField.tsx';
import { profileInitials } from './AdminProfileBadge.tsx';
import { StatusBubble, type StatusVariant } from './StatusBubble.tsx';
import { ROLE_LABEL } from './administrators-view.ts';
import { deleteOwnAvatar, getOwnProfile, ownAvatarUrl, revokeOtherSessions, uploadOwnAvatar, type ProfileSnapshot } from './profile-api.ts';
import {
  firstInvalidProfileFieldId,
  PROFILE_FIELD_IDS,
  PROFILE_LOAD_FAILED,
  PROFILE_NOTHING_TO_SAVE,
  PROFILE_SAVED,
  profileFailureText,
  revokeSummary,
  saveProfileDraft,
  type ProfileDraft,
  type ProfileFailureKind,
  type ProfileFieldErrors,
} from './profile-panel-view.ts';
import { DISPLAY_NAME_MAX_LENGTH, type OwnProfile } from './profile-view.ts';

export interface PanelNotice {
  readonly variant: StatusVariant;
  readonly text: string;
}
export type PanelState = 'LOADING' | 'ERROR' | 'READY';

export interface ProfilePanelViewProps {
  readonly state: PanelState;
  readonly profile: OwnProfile | null;
  readonly draft: ProfileDraft;
  readonly fieldErrors: ProfileFieldErrors;
  readonly busy: boolean;
  readonly notice: PanelNotice | null;
  readonly revokeBusy: boolean;
  readonly revokeNotice: PanelNotice | null;
  /** Foto actual y recortador (ranura: la pone el contenedor). */
  readonly photo: ReactNode;
  /** «Cambiar contraseña» (el lanzador de O; ranura). */
  readonly password: ReactNode;
  readonly onDraft: (patch: Partial<ProfileDraft>) => void;
  readonly onSave: () => void;
  readonly onRetry: () => void;
  readonly onRevoke: () => void;
}

const CARD = 'rounded-2xl border border-hairline bg-white p-5';
const H3 = 'text-base font-semibold text-text-primary';
const CHECK_ROW = 'flex items-center gap-1';

function Section({ title, id, children }: { readonly title: string; readonly id: string; readonly children: ReactNode }): JSX.Element {
  return (
    <section aria-labelledby={id} className={`${CARD} grid gap-3`}>
      <h3 id={id} className={H3}>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Notice({ notice }: { readonly notice: PanelNotice | null }): JSX.Element | null {
  return notice === null ? null : <StatusBubble variant={notice.variant}>{notice.text}</StatusBubble>;
}

function CheckField({ id, label, checked, onChange }: { readonly id: string; readonly label: string; readonly checked: boolean; readonly onChange: (value: boolean) => void }): JSX.Element {
  return (
    <div className={CHECK_ROW}>
      <input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className={`h-11 w-11 shrink-0 accent-forest ${FOCUS_RING}`} />
      <label htmlFor={id} className="flex min-h-11 flex-1 items-center text-sm font-medium text-text-primary">
        {label}
      </label>
    </div>
  );
}

export function ProfilePanelView(props: ProfilePanelViewProps): JSX.Element {
  const { state, profile, draft, fieldErrors, busy } = props;
  return (
    <section aria-labelledby="profile-title" className="mt-2 grid max-w-xl gap-4">
      <h2 id="profile-title" className="text-xl font-bold text-text-primary">
        Mi perfil
      </h2>
      {state === 'LOADING' ? <StatusBubble variant="guide">Cargando tu perfil…</StatusBubble> : null}
      {state === 'ERROR' ? (
        <div className="grid gap-3">
          <StatusBubble variant="error">{PROFILE_LOAD_FAILED}</StatusBubble>
          <div>
            <button type="button" className={OUTLINE_BUTTON} onClick={props.onRetry}>
              Reintentar
            </button>
          </div>
        </div>
      ) : null}
      {state === 'READY' && profile !== null ? (
        <>
          <Section title="Foto" id="pf-photo-title">
            {props.photo}
          </Section>
          <form
            noValidate
            aria-label="Datos y preferencias de tu perfil"
            className="grid gap-4"
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              props.onSave();
            }}
          >
            <Section title="Datos" id="pf-data-title">
              <div className="grid gap-1">
                <label htmlFor={PROFILE_FIELD_IDS.displayName} className="text-sm font-medium text-text-primary">
                  Nombre visible
                </label>
                <input
                  id={PROFILE_FIELD_IDS.displayName}
                  type="text"
                  value={draft.displayName}
                  maxLength={DISPLAY_NAME_MAX_LENGTH}
                  autoComplete="name"
                  aria-invalid={fieldErrors.displayName !== undefined ? 'true' : undefined}
                  aria-describedby={`pf-name-hint${fieldErrors.displayName !== undefined ? ' pf-name-error' : ''}`}
                  onChange={(event) => props.onDraft({ displayName: event.target.value })}
                  className={FIELD_CLASS}
                />
                <span id="pf-name-hint" className="text-sm text-text-muted">
                  Es el nombre que ven los demás administradores. Hasta {DISPLAY_NAME_MAX_LENGTH} caracteres.
                </span>
                {fieldErrors.displayName !== undefined ? (
                  <span id="pf-name-error" className="text-sm font-semibold text-danger">
                    {fieldErrors.displayName}
                  </span>
                ) : null}
              </div>
              <p className="text-sm text-text-primary">
                <span className="font-medium">Rol: </span>
                {ROLE_LABEL[profile.role]}
              </p>
            </Section>
            <Section title="Preferencias" id="pf-prefs-title">
              <div className="grid gap-1">
                <label htmlFor={PROFILE_FIELD_IDS.timeZone} className="text-sm font-medium text-text-primary">
                  Zona horaria
                </label>
                <input
                  id={PROFILE_FIELD_IDS.timeZone}
                  type="text"
                  value={draft.timeZone}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-invalid={fieldErrors.timeZone !== undefined ? 'true' : undefined}
                  aria-describedby={`pf-tz-hint${fieldErrors.timeZone !== undefined ? ' pf-tz-error' : ''}`}
                  onChange={(event) => props.onDraft({ timeZone: event.target.value })}
                  className={FIELD_CLASS}
                />
                <span id="pf-tz-hint" className="text-sm text-text-muted">
                  Por ejemplo America/Bogota. Déjala vacía para usar la de tu navegador.
                </span>
                {fieldErrors.timeZone !== undefined ? (
                  <span id="pf-tz-error" className="text-sm font-semibold text-danger">
                    {fieldErrors.timeZone}
                  </span>
                ) : null}
              </div>
              <fieldset className="grid gap-1 border-0 p-0">
                <legend className="mb-1 text-sm font-medium text-text-primary">Avisos de la campana</legend>
                <CheckField id="pf-notify-reg" label="Avisarme de registros pendientes" checked={draft.notifyPendingRegistrations} onChange={(value) => props.onDraft({ notifyPendingRegistrations: value })} />
                <CheckField id="pf-notify-disp" label="Avisarme de disputas abiertas" checked={draft.notifyOpenDisputes} onChange={(value) => props.onDraft({ notifyOpenDisputes: value })} />
              </fieldset>
              <p className="text-sm text-text-primary">
                <span className="font-medium">Idioma: </span>
                Español
              </p>
            </Section>
            <Notice notice={props.notice} />
            <div>
              <button type="submit" aria-disabled={busy ? 'true' : undefined} className={`${PRIMARY_BUTTON} ${busy ? 'opacity-70' : ''}`}>
                {busy ? 'Guardando…' : 'Guardar cambios'}
              </button>
            </div>
          </form>
          {profile.authMethods.google ? (
            <Section title="Cuenta de Google" id="pf-google-title">
              <p className="text-sm text-text-primary">Tu cuenta tiene acceso con Google. El correo no se puede cambiar desde aquí.</p>
              <p className="text-sm text-text-primary">
                <span className="font-medium">Correo: </span>
                {profile.email}
              </p>
            </Section>
          ) : null}
          {props.password}
          <Section title="Sesiones" id="pf-sessions-title">
            <p className="text-sm text-text-primary">Cierra tu sesión en otros navegadores o equipos. Esta sesión sigue abierta.</p>
            <Notice notice={props.revokeNotice} />
            <div>
              <button type="button" aria-disabled={props.revokeBusy ? 'true' : undefined} className={`${OUTLINE_BUTTON} ${props.revokeBusy ? 'opacity-70' : ''}`} onClick={props.onRevoke}>
                {props.revokeBusy ? 'Cerrando…' : 'Cerrar mis otras sesiones'}
              </button>
            </div>
          </Section>
        </>
      ) : null}
    </section>
  );
}

const draftOf = (profile: OwnProfile): ProfileDraft => ({
  displayName: profile.displayName ?? '',
  timeZone: profile.preferences.timeZone ?? '',
  notifyPendingRegistrations: profile.preferences.notifyPendingRegistrations,
  notifyOpenDisputes: profile.preferences.notifyOpenDisputes,
});
const EMPTY_DRAFT: ProfileDraft = { displayName: '', timeZone: '', notifyPendingRegistrations: true, notifyOpenDisputes: true };

/** Foto actual (de la cuenta) o, sin foto o si no carga, las iniciales del nombre (o del rol). */
function CurrentPhoto({ profile }: { readonly profile: OwnProfile }): JSX.Element {
  const [failedVersion, setFailedVersion] = useState<number | null>(null);
  const version = profile.avatarVersion;
  const showPhoto = version !== null && failedVersion !== version;
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-forest text-xl font-semibold text-white">
        {showPhoto ? <img src={ownAvatarUrl(version)} alt="" width={80} height={80} className="h-full w-full object-cover" onError={() => setFailedVersion(version)} /> : profileInitials(profile.displayName, profile.role)}
      </span>
      <p className="text-sm text-text-primary">{showPhoto ? 'Esta es tu foto actual.' : 'Aún no tienes foto: se ven tus iniciales.'}</p>
    </div>
  );
}

export function ProfilePanel({ onSessionLost, onProfileChanged }: { readonly onSessionLost: () => void; readonly onProfileChanged?: () => void }): JSX.Element {
  const [state, setState] = useState<PanelState>('LOADING');
  const [snapshot, setSnapshot] = useState<ProfileSnapshot | null>(null);
  const [draft, setDraft] = useState<ProfileDraft>(EMPTY_DRAFT);
  const [fieldErrors, setFieldErrors] = useState<ProfileFieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<PanelNotice | null>(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeNotice, setRevokeNotice] = useState<PanelNotice | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const alive = useRef(true);
  const lostRef = useRef(onSessionLost);
  lostRef.current = onSessionLost;
  const changedRef = useRef(onProfileChanged);
  changedRef.current = onProfileChanged;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (focusId === null) return;
    document.getElementById(focusId)?.focus();
    setFocusId(null);
  }, [focusId]);

  /** Lee el perfil; `keepDraft` conserva lo escrito (tras un 412) y solo renueva el ETag y los datos guardados. */
  const load = useCallback(async (keepDraft: boolean): Promise<boolean> => {
    const result = await getOwnProfile();
    if (!alive.current) return false;
    if (result.kind === 'OK') {
      setSnapshot(result.value);
      if (!keepDraft) setDraft(draftOf(result.value.profile));
      setState('READY');
      return true;
    }
    if (result.kind === 'SESSION_LOST' || result.kind === 'PASSWORD_CHANGE_REQUIRED') lostRef.current();
    else setState('ERROR');
    return false;
  }, []);
  useEffect(() => {
    void load(false);
  }, [load]);

  const save = async (): Promise<void> => {
    if (snapshot === null || busy) return;
    setBusy(true);
    setNotice(null);
    setFieldErrors({});
    const result = await saveProfileDraft(snapshot, draft);
    if (!alive.current) return;
    setBusy(false);
    if (result.kind === 'INVALID') {
      setFieldErrors(result.errors);
      setFocusId(firstInvalidProfileFieldId(result.errors));
      return;
    }
    if (result.kind === 'NOTHING') {
      setNotice({ variant: 'guide', text: PROFILE_NOTHING_TO_SAVE });
      return;
    }
    if (result.kind === 'SAVED') {
      setSnapshot(result.snapshot);
      setDraft(draftOf(result.snapshot.profile));
      setNotice({ variant: 'success', text: PROFILE_SAVED });
      changedRef.current?.();
      return;
    }
    handleFailure(result.failure, setNotice);
    if (result.failure === 'STALE') void load(true);
  };

  /** SESSION_LOST y cambio obligatorio los resuelve el portal; el resto se muestra. */
  const handleFailure = (failure: ProfileFailureKind, show: (notice: PanelNotice) => void): void => {
    if (failure === 'SESSION_LOST' || failure === 'PASSWORD_CHANGE_REQUIRED') lostRef.current();
    else show({ variant: failure === 'STALE' ? 'warning' : 'error', text: profileFailureText(failure) });
  };

  const refreshAfterPhoto = async (): Promise<void> => {
    await load(true);
    changedRef.current?.();
  };
  const upload = async (blob: Blob): Promise<string | null> => {
    const result = await uploadOwnAvatar(blob);
    if (result.kind === 'OK') return null;
    if (result.kind === 'SESSION_LOST' || result.kind === 'PASSWORD_CHANGE_REQUIRED') lostRef.current();
    return profileFailureText(result.kind);
  };
  const remove = async (): Promise<string | null> => {
    const result = await deleteOwnAvatar();
    if (result.kind === 'OK') return null;
    if (result.kind === 'SESSION_LOST' || result.kind === 'PASSWORD_CHANGE_REQUIRED') lostRef.current();
    return profileFailureText(result.kind);
  };

  const revoke = async (): Promise<void> => {
    if (revokeBusy) return;
    setRevokeBusy(true);
    setRevokeNotice(null);
    const result = await revokeOtherSessions();
    if (!alive.current) return;
    setRevokeBusy(false);
    if (result.kind === 'OK') setRevokeNotice({ variant: 'success', text: revokeSummary(result.value) });
    else handleFailure(result.kind, setRevokeNotice);
  };

  const profile = snapshot?.profile ?? null;
  return (
    <ProfilePanelView
      state={state}
      profile={profile}
      draft={draft}
      fieldErrors={fieldErrors}
      busy={busy}
      notice={notice}
      revokeBusy={revokeBusy}
      revokeNotice={revokeNotice}
      photo={
        profile === null ? null : (
          <>
            <CurrentPhoto profile={profile} />
            <AdminAvatarEditor avatarVersion={profile.avatarVersion} upload={upload} remove={remove} onChanged={refreshAfterPhoto} />
          </>
        )
      }
      password={profile === null ? null : <PasswordChangeLauncher onSessionLost={onSessionLost} hasPassword={profile.authMethods.password} headingLevel="h3" />}
      onDraft={(patch) => setDraft((current) => ({ ...current, ...patch }))}
      onSave={() => void save()}
      onRetry={() => {
        setState('LOADING');
        void load(false);
      }}
      onRevoke={() => void revoke()}
    />
  );
}
