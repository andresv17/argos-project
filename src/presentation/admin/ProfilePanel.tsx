/**
 * «Mi perfil» de /admin (021, I-bis, T3144; prototipo T3142 aprobado por Neo; REQ-ADM21-006, REQ-ADM21-008, REQ-ADM21-009, EDGE-021-018, NFR-021-007): foto propia con recortador, nombre visible, preferencias
 * (zona horaria con el mismo selector buscable de la app de usuarios, avisos, idioma), «Google vinculado» de solo lectura (con el correo, solo si la cuenta tiene Google: decisión 1b de Neo), «Cambiar contraseña» (el mismo `PasswordChangeLauncher` de O, solo con
 * contraseña) y «Cerrar mis otras sesiones». Todo mensaje va en `StatusBubble`; el foco va al primer campo con error; objetivos táctiles >= 44 px. La red vive en `profile-api.ts` (solo `/api/admin/*`,
 * sujeto = la sesión). `ProfilePanelView` es presentacional; `ProfilePanel` carga, guarda y relee.
 *
 * @implements REQ-ADM21-006, REQ-ADM21-008, REQ-ADM21-009, EDGE-021-018, NFR-021-007
 */
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { AdminImageViewer } from './AdminImageViewer.tsx';
import { AdminAvatarEditor } from './AvatarCropper.tsx';
import { PasswordChangeLauncher } from './PasswordChangeLauncher.tsx';
import { FIELD_CLASS, FOCUS_RING, PRIMARY_BUTTON, OUTLINE_BUTTON } from './PasswordField.tsx';
import { profileInitials } from './AdminProfileBadge.tsx';
import { TimeZoneSelect } from './TimeZoneSelect.tsx';
import { browserTimeZone } from './time-zone.ts';
import { StatusBubble, type StatusVariant } from './StatusBubble.tsx';
import { ROLE_LABEL } from './administrators-view.ts';
import { deleteOwnAvatar, getOwnProfile, ownAvatarUrl, revokeOtherSessions, uploadOwnAvatar, type ProfileSnapshot } from './profile-api.ts';
import {
  firstInvalidProfileFieldId,
  nextProfileTab,
  PROFILE_FIELD_IDS,
  PROFILE_TABS,
  PROFILE_LOAD_FAILED,
  PROFILE_NOTHING_TO_SAVE,
  PROFILE_SAVED,
  profileFailureText,
  profileTabOfField,
  revokeSummary,
  saveProfileDraft,
  type ProfileDraft,
  type ProfileFailureKind,
  type ProfileFieldErrors,
  type ProfileTabId,
} from './profile-panel-view.ts';
import { DISPLAY_NAME_MAX_LENGTH, type OwnProfile } from './profile-view.ts';

export interface PanelNotice {
  readonly variant: StatusVariant;
  readonly text: string;
}
export type PanelState = 'LOADING' | 'ERROR' | 'READY';

export interface ProfilePanelViewProps {
  readonly state: PanelState;
  /** Código de causa de la carga fallida (022, T3212): estable, sin datos personales. */
  readonly loadDiagnostic?: string | null;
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
  /** Grupo abierto (por defecto «Datos»); lo controla el contenedor para abrir el del primer error antes de enfocarlo. */
  readonly tab?: ProfileTabId;
  readonly onTab?: (tab: ProfileTabId) => void;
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

const PROFILE_FORM_ID = 'pf-form';
const TAB_BASE = 'inline-flex min-h-12 w-full items-center rounded-2xl border-l-4 px-4 py-2 text-left text-xs';
const PANEL_BASE = 'min-w-0';
const tabId = (value: string): string => `pf-tab-${value}`;
const panelId = (value: string): string => `pf-panel-${value}`;

/** «Guardar cambios» (y su aviso) de los dos grupos editables; ambos botones envían el mismo formulario (atributo `form`), así no hay formularios anidados con el lanzador de contraseña. */
function SaveBar({ busy, notice }: { readonly busy: boolean; readonly notice: PanelNotice | null }): JSX.Element {
  return (
    <>
      <Notice notice={notice} />
      <div>
        <button type="submit" form={PROFILE_FORM_ID} aria-disabled={busy ? 'true' : undefined} className={`${PRIMARY_BUTTON} ${busy ? 'opacity-70' : ''}`}>
          {busy ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </div>
    </>
  );
}

export function ProfilePanelView(props: ProfilePanelViewProps): JSX.Element {
  const { state, loadDiagnostic = null, profile, draft, fieldErrors, busy, tab = 'datos', onTab } = props;
  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    const to = nextProfileTab(event.key, tab);
    if (to === null) return;
    event.preventDefault();
    onTab?.(to);
    document.getElementById(tabId(to))?.focus();
  };
  return (
    <section aria-labelledby="profile-title" className="mt-2 grid max-w-4xl gap-4">
      <h2 id="profile-title" className="text-xl font-bold text-text-primary">
        Mi perfil
      </h2>
      {state === 'LOADING' ? <StatusBubble variant="guide">Cargando tu perfil…</StatusBubble> : null}
      {state === 'ERROR' ? (
        <div className="grid gap-3">
          <StatusBubble variant="error">{loadDiagnostic === null ? PROFILE_LOAD_FAILED : `${PROFILE_LOAD_FAILED} (${loadDiagnostic})`}</StatusBubble>
          <div>
            <button type="button" className={OUTLINE_BUTTON} onClick={props.onRetry}>
              Reintentar
            </button>
          </div>
        </div>
      ) : null}
      {state === 'READY' && profile !== null ? (
        <>
          {/* Un único formulario (vacío) que reciben los campos y los botones de «Datos» y «Preferencias» por el atributo `form`: el lanzador de contraseña de «Seguridad» lleva su propio formulario y no puede anidarse. */}
          <form
            id={PROFILE_FORM_ID}
            noValidate
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              props.onSave();
            }}
          />
          <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start">
            <div role="tablist" aria-label="Secciones del perfil" aria-orientation="vertical" className="grid gap-1 rounded-[2rem] bg-midnight/5 p-1">
              {PROFILE_TABS.map((group) => {
                const selected = group.value === tab;
                return (
                  <button
                    key={group.value}
                    type="button"
                    role="tab"
                    id={tabId(group.value)}
                    aria-selected={selected}
                    aria-controls={panelId(group.value)}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => onTab?.(group.value)}
                    onKeyDown={onTabKeyDown}
                    className={`${TAB_BASE} ${FOCUS_RING} ${selected ? 'border-lime bg-forest font-semibold text-lime' : 'border-transparent text-midnight/70 hover:bg-white'}`}
                  >
                    {group.label}
                  </button>
                );
              })}
            </div>
            <div className="min-w-0">
              <div role="tabpanel" id={panelId('datos')} aria-labelledby={tabId('datos')} tabIndex={0} hidden={tab !== 'datos'} className={`${PANEL_BASE} ${FOCUS_RING}`}>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
                  <Section title="Foto de perfil" id="pf-photo-title">
                    {props.photo}
                  </Section>
                  <Section title="Datos de perfil" id="pf-data-title">
                    <div className="grid gap-1">
                      <label htmlFor={PROFILE_FIELD_IDS.displayName} className="text-sm font-medium text-text-primary">
                        Nombre visible
                      </label>
                      <input
                        id={PROFILE_FIELD_IDS.displayName}
                        form={PROFILE_FORM_ID}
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
                    <SaveBar busy={busy} notice={props.notice} />
                  </Section>
                </div>
              </div>
              <div role="tabpanel" id={panelId('seguridad')} aria-labelledby={tabId('seguridad')} tabIndex={0} hidden={tab !== 'seguridad'} className={`${PANEL_BASE} ${FOCUS_RING}`}>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
                  {profile.authMethods.google ? (
                    <Section title="Google vinculado" id="pf-google-title">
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
                </div>
              </div>
              <div role="tabpanel" id={panelId('preferencias')} aria-labelledby={tabId('preferencias')} tabIndex={0} hidden={tab !== 'preferencias'} className={`${PANEL_BASE} ${FOCUS_RING}`}>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
                  <Section title="Preferencias" id="pf-prefs-title">
                    <div className="grid gap-1">
                      <TimeZoneSelect
                        id={PROFILE_FIELD_IDS.timeZone}
                        label="Zona horaria"
                        value={draft.timeZone === '' ? browserTimeZone().zone : draft.timeZone}
                        invalid={fieldErrors.timeZone !== undefined}
                        describedBy={`pf-tz-hint${fieldErrors.timeZone !== undefined ? ' pf-tz-error' : ''}`}
                        onChange={(zone) => props.onDraft({ timeZone: zone })}
                      />
                      <span id="pf-tz-hint" className="text-sm text-text-muted">
                        Busca por ciudad o país. Si no eliges una, se usa la de tu navegador.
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
                    <SaveBar busy={busy} notice={props.notice} />
                  </Section>
                </div>
              </div>
            </div>
          </div>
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

/** Foto actual (de la cuenta) o, sin foto o si no carga, las iniciales del nombre (o del rol). Con foto, el círculo es un botón que abre el visor completo (como en el portal web). */
export function CurrentPhoto({ profile }: { readonly profile: OwnProfile }): JSX.Element {
  const [failedVersion, setFailedVersion] = useState<number | null>(null);
  const version = profile.avatarVersion;
  const showPhoto = version !== null && failedVersion !== version;
  const circle = (
    <span aria-hidden="true" className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-forest text-xl font-semibold text-white">
      {showPhoto ? <img src={ownAvatarUrl(version)} alt="" width={80} height={80} className="h-full w-full object-cover" onError={() => setFailedVersion(version)} /> : profileInitials(profile.displayName, profile.role)}
    </span>
  );
  return (
    <div className="flex items-center gap-3">
      {showPhoto ? (
        <AdminImageViewer
          idPrefix="own-avatar-viewer"
          title="Tu foto de perfil"
          alt="Tu foto de perfil"
          src={ownAvatarUrl(version)}
          renderTrigger={({ ref, open }) => (
            <button type="button" ref={ref} aria-label="Ver tu foto de perfil completa" onClick={open} className={`inline-flex min-h-12 min-w-12 shrink-0 rounded-full ${FOCUS_RING}`}>
              {circle}
            </button>
          )}
        />
      ) : (
        circle
      )}
      <p className="text-sm text-text-primary">{showPhoto ? 'Esta es tu foto actual. Púlsala para verla completa.' : 'Aún no tienes foto: se ven tus iniciales.'}</p>
    </div>
  );
}

export function ProfilePanel({ onSessionLost, onProfileChanged }: { readonly onSessionLost: () => void; readonly onProfileChanged?: () => void }): JSX.Element {
  const [state, setState] = useState<PanelState>('LOADING');
  const [loadDiagnostic, setLoadDiagnostic] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<ProfileSnapshot | null>(null);
  const [draft, setDraft] = useState<ProfileDraft>(EMPTY_DRAFT);
  const [fieldErrors, setFieldErrors] = useState<ProfileFieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<PanelNotice | null>(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeNotice, setRevokeNotice] = useState<PanelNotice | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [tab, setTab] = useState<ProfileTabId>('datos');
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
    else {
      setLoadDiagnostic(result.kind === 'FAILED' ? `${result.cause}${result.status === null ? '' : ` ${String(result.status)}`}` : result.kind);
      setState('ERROR');
    }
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
      const first = firstInvalidProfileFieldId(result.errors);
      // El campo con error puede estar en un grupo oculto: se abre ese grupo y, ya montado visible, el efecto lo enfoca.
      const group = profileTabOfField(first);
      if (group !== null) setTab(group);
      setFocusId(first);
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
      loadDiagnostic={loadDiagnostic}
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
      tab={tab}
      onTab={setTab}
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
