/**
 * Panel «Enlaces temporales» del Modo Cuidador (solo titulares; Feature 015, Bloque E, GH #90, T2057; acta /sati 3370ae2 §2-§3 con D1A..D6A de Neo): crear un enlace (nombre, vigencia de 72 h por
 * defecto con «Vence el …», avisos previos), mostrar el token UNA sola vez con «Copiar» y aviso si se cierra sin copiar, listar y revocar en 1 clic sin diálogo (D4A) y el opt-in por rutina de
 * medicación (un solo fieldset, apagado por defecto, motivo visible en las no elegibles, confirmación en línea con las instrucciones actuales; desactivar es inmediato). El token vive solo en el
 * estado del diálogo: nunca `localStorage`, URL ni historial; se descarta al cerrar. El servidor decide en cada escritura (tope, titularidad, elegibilidad). Vistas puras exportadas para probarlas
 * sin DOM; los contenedores solo cablean estado y llamadas.
 *
 * @implements REQ-ENL15-001, REQ-ENL15-005, REQ-ENL15-008, INV-ENL15-010, MAG-E-01, MAG-E-05, MAG-E-06, MAG-E-07
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { CareApi, CareRoutineView } from '../care-api.ts';
import { careLinkProblemMessage, type CareLinkApi, type CareLinkCreatedView, type CareLinkOptInView, type CareLinkTtlHours, type CareLinkView } from '../care-link-api.ts';
import * as t from '../care-link-view.ts';
import { browserRenewal } from '../browser-scheduler.ts';
import { LiveRegions, focusId } from './CareOccurrences.tsx';
import { Button } from './Field.tsx';

const INPUT_CLASS = 'min-h-12 w-full rounded-xl border border-border-strong bg-white px-3 py-3 text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota';
const WARNING_BOX = 'grid gap-2 rounded-xl border border-amber-700 bg-amber-50 p-3 text-sm text-amber-900';
export const OPTIN_FIELDSET_ID = 'care-optin-fieldset';
const optInBoxId = (routineId: string): string => `care-optin-${routineId}`;

/** Lleva el foco a la casilla de la rutina en «Enlaces temporales»; si está bloqueada (no elegible) un `disabled` ignora `.focus()`, así que cae al fieldset. */
export function focusOptIn(routineId: string): void {
  const box = document.getElementById(optInBoxId(routineId));
  if (box instanceof HTMLInputElement && !box.disabled) box.focus();
  else focusId(OPTIN_FIELDSET_ID);
}

/** Opt-in por rutina de la mascota (lo comparten el fieldset y la insignia de la lista de rutinas); `null` mientras carga o si falla (sin insignia). */
export function useCareLinkOptIns(api: CareLinkApi, petId: string, enabled: boolean, refreshKey: number): { readonly optIns: readonly CareLinkOptInView[] | null; readonly reload: () => Promise<void> } {
  const [optIns, setOptIns] = useState<readonly CareLinkOptInView[] | null>(null);
  const reload = useCallback(async (): Promise<void> => {
    if (!enabled) return;
    try {
      setOptIns(await api.listOptIns(petId));
    } catch {
      setOptIns(null);
    }
  }, [api, petId, enabled]);
  useEffect(() => {
    void reload();
  }, [reload, refreshKey]);
  return { optIns, reload };
}

/* ------------------------------------------------------------------ Diálogo ------------------------------------------------------------------ */

/** Diálogo modal con trampa de foco y Escape (WCAG 2.1.2, 2.4.3); `alertdialog` para confirmaciones (T2058, pantalla pública); en 320 ocupa casi toda la pantalla. El foco inicial lo decide quien lo usa con `initialId`. */
export function ModalShell({ labelId, initialId, onEscape, children, role = 'dialog', describedBy }: { readonly labelId: string; readonly initialId: string; readonly onEscape: () => void; readonly children: ReactNode; readonly role?: 'dialog' | 'alertdialog'; readonly describedBy?: string }): JSX.Element {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    focusId(initialId);
  }, [initialId]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onEscape();
      return;
    }
    if (event.key !== 'Tab' || ref.current === null) return;
    const items = Array.from(ref.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'));
    const first = items[0];
    const last = items[items.length - 1];
    if (first === undefined || last === undefined) return;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !ref.current.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !ref.current.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60" onKeyDown={onKeyDown}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={labelId} {...(role === 'alertdialog' ? ({ role } as { role?: string }) : {})} {...(describedBy === undefined ? {} : { 'aria-describedby': describedBy })} className="mx-auto grid min-h-full w-full max-w-lg content-start gap-4 bg-white p-4 sm:my-8 sm:min-h-0 sm:rounded-2xl sm:p-6">
        {children}
      </div>
    </div>
  );
}

export interface CreateLinkFormProps {
  readonly petName: string;
  readonly name: string;
  readonly ttl: CareLinkTtlHours;
  readonly nowMs: number;
  readonly nameError: string | null;
  readonly formError: string | null;
  readonly busy: boolean;
  readonly onName: (value: string) => void;
  readonly onTtl: (hours: CareLinkTtlHours) => void;
  readonly onSubmit: () => void;
  readonly onCancel: () => void;
}
/** Formulario de creación: nombre (1..60), vigencia con 72 h por defecto y «Vence el …» viva, avisos previos (MAG-E-05..07, D6A). */
export function CreateLinkForm(p: CreateLinkFormProps): JSX.Element {
  return (
    <form
      className="grid min-w-0 gap-4"
      aria-labelledby="care-link-form-title"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        p.onSubmit();
      }}
    >
      <h2 id="care-link-form-title" className="text-lg font-semibold text-slate-900">{t.CARE_LINK_CREATE_BUTTON}</h2>
      <div className="flex flex-col gap-1">
        <label htmlFor="care-link-name" className="text-sm font-medium text-slate-800">
          {t.CARE_LINK_NAME_LABEL}
          <span aria-hidden="true"> *</span>
        </label>
        <input
          id="care-link-name"
          type="text"
          value={p.name}
          maxLength={t.CARE_LINK_LABEL_MAX}
          required
          autoComplete="off"
          aria-invalid={p.nameError === null ? undefined : true}
          aria-describedby={p.nameError === null ? 'care-link-name-help' : 'care-link-name-help care-link-name-error'}
          onChange={(e) => p.onName(e.target.value)}
          className={INPUT_CLASS}
        />
        <p id="care-link-name-help" className="text-sm text-slate-700">{t.CARE_LINK_NAME_HELP}</p>
        <div role="alert">{p.nameError === null ? null : <p id="care-link-name-error" className="text-sm text-red-800">{p.nameError}</p>}</div>
      </div>
      <fieldset className="grid min-w-0 gap-1">
        <legend className="text-sm font-medium text-slate-800">{t.CARE_LINK_TTL_LEGEND}</legend>
        {t.CARE_LINK_TTL_OPTIONS.map((option) => (
          <label key={option.hours} htmlFor={`care-link-ttl-${option.hours}`} className="flex min-h-12 items-center gap-3 text-sm font-medium text-slate-800">
            <input id={`care-link-ttl-${option.hours}`} type="radio" name="care-link-ttl" value={option.hours} checked={p.ttl === option.hours} onChange={() => p.onTtl(option.hours)} className="h-6 w-6 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2" />
            <span>{option.label}</span>
          </label>
        ))}
      </fieldset>
      <div role="status" aria-live="polite"><p className="text-sm font-semibold text-slate-900">{t.expiryPreviewText(p.nowMs, p.ttl)}</p></div>
      <div className={WARNING_BOX}>
        <h3 className="text-sm font-semibold text-amber-900">{t.CARE_LINK_BEFORE_TITLE}</h3>
        <ul className="grid list-disc gap-1 pl-5">
          {t.careLinkBeforeLines(p.petName).map((line) => <li key={line} className="break-words">{line}</li>)}
        </ul>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" disabled={p.busy}>{p.busy ? t.CARE_LINK_CREATING : t.CARE_LINK_CREATE_SUBMIT}</Button>
        <Button variant="secondary" onClick={p.onCancel}>{t.CARE_LINK_CANCEL}</Button>
      </div>
      <div role="status" aria-live="polite">{p.busy ? <p className="text-sm text-slate-800">{t.CARE_LINK_CREATING}</p> : null}</div>
      <div role="alert">{p.formError === null ? null : <p className="rounded-2xl border border-danger bg-red-50 px-4 py-3 text-sm text-red-900">{p.formError}</p>}</div>
    </form>
  );
}

export interface CreatedLinkProps {
  readonly label: string;
  readonly petName: string;
  readonly url: string;
  readonly expiresAt: string;
  readonly copyMessage: string | null;
  readonly confirmClose: boolean;
  readonly onCopy: () => void;
  readonly onDone: () => void;
  readonly onCloseAnyway: () => void;
  readonly onBack: () => void;
}
/** Resultado de la creación: el token se ve esta única vez (INV-ENL15-010); cerrar sin copiar pide confirmación en línea. */
export function CreatedLink(p: CreatedLinkProps): JSX.Element {
  return (
    <div className="grid min-w-0 gap-4">
      <h2 id="care-link-created-title" tabIndex={-1} className={`break-words text-lg font-semibold text-slate-900 ${FOCUS_RING}`}>{t.careLinkCreatedTitle(p.label)}</h2>
      <p className="text-sm text-slate-800">{t.CARE_LINK_ONCE_NOTICE}</p>
      <div className="flex flex-col gap-1">
        <label htmlFor="care-link-url" className="text-sm font-medium text-slate-800">{t.CARE_LINK_URL_LABEL}</label>
        <textarea id="care-link-url" readOnly rows={3} value={p.url} onFocus={(e) => e.currentTarget.select()} className="w-full break-all rounded-xl border border-border-strong bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota" />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button id="care-link-copy" onClick={p.onCopy}>{t.CARE_LINK_COPY}</Button>
        <Button id="care-link-done" variant="secondary" onClick={p.onDone}>{t.CARE_LINK_DONE}</Button>
      </div>
      <div role="status" aria-live="polite">{p.copyMessage === null ? null : <p className="text-sm font-semibold text-slate-900">{p.copyMessage}</p>}</div>
      <p className="text-sm text-slate-800">{t.expiryText(p.expiresAt)}</p>
      <p className="text-sm text-slate-800">{t.careLinkCapability(p.petName)}</p>
      <div role="alert">
        {p.confirmClose ? (
          <div role="group" aria-label={t.CARE_LINK_CLOSE_ANYWAY} className={WARNING_BOX}>
            <p className="font-semibold">{t.CARE_LINK_UNCOPIED_WARNING}</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button id="care-link-back" onClick={p.onBack}>{t.CARE_LINK_BACK}</Button>
              <Button variant="secondary" onClick={p.onCloseAnyway}>{t.CARE_LINK_CLOSE_ANYWAY}</Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Lista ------------------------------------------------------------------ */

function LinkRow({ link, busy, onRevoke }: { readonly link: CareLinkView; readonly busy: boolean; readonly onRevoke: (link: CareLinkView) => void }): JSX.Element {
  const text = t.careLinkRowText(link);
  return (
    <li id={`care-link-row-${link.id}`} tabIndex={-1} className={`grid min-w-0 gap-2 rounded-xl border border-border-strong p-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.2fr)_auto] lg:items-center ${FOCUS_RING}`}>
      <p className="break-words text-sm font-semibold text-slate-900">{link.label}</p>
      <p className="text-sm font-semibold text-slate-900">
        <span aria-hidden="true">{link.state === 'ACTIVE' ? '● ' : link.state === 'REVOKED' ? '⊘ ' : '○ '}</span>
        {t.CARE_LINK_STATE_LABEL[link.state]}
      </p>
      <p className="text-sm tabular-nums text-slate-800">{`${text.created} · ${text.end}`}</p>
      {link.state === 'ACTIVE' ? (
        <Button variant="secondary" disabled={busy} ariaLabel={t.careLinkRevokeLabel(link.label)} onClick={() => onRevoke(link)}>{t.CARE_LINK_REVOKE}</Button>
      ) : null}
    </li>
  );
}

export interface CareLinkListProps {
  readonly links: readonly CareLinkView[];
  readonly busy: boolean;
  readonly onRevoke: (link: CareLinkView) => void;
}
/** Lista de enlaces: «Activos» y, aparte, «Vencidos y revocados · últimos 30 días» (plegado si pasa de 3). Sin token, sin hash, sin URL: no se pueden recuperar. */
export function CareLinkList({ links, busy, onRevoke }: CareLinkListProps): JSX.Element {
  const { active, history } = t.groupCareLinks(links);
  const rows = (items: readonly CareLinkView[]): JSX.Element => (
    <ul className="grid min-w-0 gap-2">{items.map((l) => <LinkRow key={l.id} link={l} busy={busy} onRevoke={onRevoke} />)}</ul>
  );
  return (
    <div className="grid min-w-0 gap-3">
      <h4 className="text-sm font-semibold text-slate-900">{t.CARE_LINK_ACTIVE_HEADING}</h4>
      {active.length === 0 ? <p className="text-sm text-slate-700">{t.CARE_LINK_EMPTY}</p> : rows(active)}
      {history.length === 0 ? null : history.length > t.HISTORY_COLLAPSE_FROM ? (
        <details className="grid min-w-0 gap-2">
          <summary className={`flex min-h-12 cursor-pointer items-center text-sm font-semibold text-slate-900 ${FOCUS_RING}`}>{t.CARE_LINK_HISTORY_HEADING}</summary>
          {rows(history)}
        </details>
      ) : (
        <>
          <h4 className="text-sm font-semibold text-slate-900">{t.CARE_LINK_HISTORY_HEADING}</h4>
          {rows(history)}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Opt-in ------------------------------------------------------------------ */

export interface OptInFieldsetProps {
  readonly routines: readonly CareRoutineView[];
  readonly optIns: readonly CareLinkOptInView[] | null;
  readonly confirming: string | null;
  readonly busy: boolean;
  readonly onToggle: (routine: CareRoutineView, next: boolean) => void;
  readonly onConfirm: (routine: CareRoutineView) => void;
  readonly onCancel: (routine: CareRoutineView) => void;
}
/** Un solo fieldset con una casilla por rutina de medicación activa (apagada por defecto); las no elegibles quedan bloqueadas con su motivo visible; activar pide confirmación en línea. */
export function OptInFieldset({ routines, optIns, confirming, busy, onToggle, onConfirm, onCancel }: OptInFieldsetProps): JSX.Element {
  const meds = t.optInRoutines(routines);
  return (
    <fieldset id={OPTIN_FIELDSET_ID} tabIndex={-1} className={`grid min-w-0 gap-3 rounded-xl border border-border-strong p-3 ${FOCUS_RING}`}>
      <legend className="px-1 text-sm font-semibold text-slate-900">{t.OPTIN_LEGEND}</legend>
      <p className="text-sm text-slate-800">{t.OPTIN_INTRO}</p>
      <p className="text-sm font-semibold text-slate-900">{t.OPTIN_WARNING}</p>
      {meds.length === 0 ? (
        <p className="text-sm text-slate-700">{t.OPTIN_NONE}</p>
      ) : (
        <ul className="grid min-w-0 gap-3">
          {meds.map((r) => {
            const opt = optIns?.find((o) => o.routineId === r.id) ?? null;
            const enabled = opt?.enabled ?? false;
            const reason = opt === null ? null : t.optInReasonText(opt.ineligibleReason);
            const blocked = opt === null ? true : t.optInDisabled(opt);
            const statusId = `${optInBoxId(r.id)}-status`;
            const open = confirming === r.id;
            return (
              <li key={r.id} className="grid min-w-0 gap-2">
                <label htmlFor={optInBoxId(r.id)} className="flex min-h-12 items-start gap-3 text-sm font-medium text-slate-800">
                  <input
                    id={optInBoxId(r.id)}
                    type="checkbox"
                    checked={enabled || open}
                    disabled={busy || blocked}
                    aria-describedby={statusId}
                    onChange={(e) => onToggle(r, e.target.checked)}
                    className="mt-3 h-6 w-6 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
                  />
                  <span className="min-w-0 break-words pt-3">{t.optInRoutineLabel(r)}</span>
                </label>
                <p id={statusId} className="break-words pl-9 text-sm text-slate-800">
                  {enabled ? t.optInOnSince(opt?.enabledAt ?? null) : t.OPTIN_OFF}
                  {reason === null ? null : <span className="mt-1 block font-semibold text-amber-900">{reason}</span>}
                </p>
                {open ? (
                  <div
                    id={`${optInBoxId(r.id)}-confirm`}
                    role="group"
                    aria-label={t.optInConfirmTitle(r.title)}
                    className={WARNING_BOX}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') onCancel(r);
                    }}
                  >
                    <h4 className="break-words text-sm font-semibold text-amber-900">{t.optInConfirmTitle(r.title)}</h4>
                    <p>{t.OPTIN_CONFIRM_BODY}</p>
                    <blockquote className="break-words border-l-4 border-amber-700 pl-3 text-slate-900">{t.optInInstructions(r.instructions)}</blockquote>
                    <p>{t.OPTIN_CONFIRM_REVIEW}</p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Button id={`${optInBoxId(r.id)}-cancel`} variant="secondary" onClick={() => onCancel(r)}>{t.CARE_LINK_CANCEL}</Button>
                      <Button disabled={busy} onClick={() => onConfirm(r)}>{t.OPTIN_PERMIT}</Button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </fieldset>
  );
}

/* ------------------------------------------------------------------ Contenedor ------------------------------------------------------------------ */

type Dialog =
  | { readonly kind: 'form' }
  | { readonly kind: 'created'; readonly created: CareLinkCreatedView; readonly url: string; readonly copied: boolean; readonly copyMessage: string | null; readonly confirmClose: boolean };

/** Sección «Enlaces temporales» de la pestaña (solo titulares: el padre ya filtra por `canManageRoutines`). */
export function CareLinksSection({ api, careApi, petId, petName, optIns, onOptInsChanged, refreshKey }: {
  readonly api: CareLinkApi;
  readonly careApi: CareApi;
  readonly petId: string;
  readonly petName: string;
  readonly optIns: readonly CareLinkOptInView[] | null;
  readonly onOptInsChanged: () => Promise<void>;
  readonly refreshKey: number;
}): JSX.Element {
  const [links, setLinks] = useState<readonly CareLinkView[] | null>(null);
  const [routines, setRoutines] = useState<readonly CareRoutineView[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [name, setName] = useState('');
  const [ttl, setTtl] = useState<CareLinkTtlHours>(t.CARE_LINK_DEFAULT_TTL);
  const [nowMs, setNowMs] = useState(0);
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const wasOpen = useRef(false);

  const loadLinks = useCallback(async (): Promise<void> => {
    try {
      setLinks(await api.list(petId));
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, [api, petId]);
  const loadRoutines = useCallback(async (): Promise<void> => {
    try {
      setRoutines(await careApi.listRoutines(petId));
    } catch {
      setRoutines([]);
    }
  }, [careApi, petId]);
  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);
  useEffect(() => {
    void loadRoutines();
  }, [loadRoutines, refreshKey]);
  // WCAG 2.4.3: al cerrar el diálogo el foco vuelve al botón que lo abrió.
  useEffect(() => {
    if (wasOpen.current && dialog === null) focusId('care-link-create-btn');
    wasOpen.current = dialog !== null;
  }, [dialog]);

  // El foco entra en «Cancelar» solo cuando la confirmación ya está en el DOM.
  useEffect(() => {
    if (confirming !== null) focusId(`${optInBoxId(confirming)}-cancel`);
  }, [confirming]);
  // Y en «Volver» cuando aparece el aviso de cierre sin copiar.
  const confirmingClose = dialog !== null && dialog.kind === 'created' && dialog.confirmClose;
  useEffect(() => {
    if (confirmingClose) focusId('care-link-back');
  }, [confirmingClose]);

  const active = (links ?? []).filter((l) => l.state === 'ACTIVE').length;
  const full = active >= t.CARE_LINK_MAX_ACTIVE;

  const openForm = (): void => {
    setError(null);
    setNotice(null);
    setName('');
    setTtl(t.CARE_LINK_DEFAULT_TTL);
    setNowMs(browserRenewal.now());
    setNameError(null);
    setFormError(null);
    setDialog({ kind: 'form' });
  };
  const submit = async (): Promise<void> => {
    const clean = t.cleanLinkLabel(name);
    if (!t.isValidLinkLabel(clean)) {
      setNameError(t.CARE_LINK_NAME_ERROR);
      focusId('care-link-name');
      return;
    }
    setNameError(null);
    setFormError(null);
    setBusy(true);
    try {
      const created = await api.create(petId, { label: clean, ttlHours: ttl });
      setDialog({ kind: 'created', created, url: t.absoluteLinkUrl(window.location.origin, created.path), copied: false, copyMessage: null, confirmClose: false });
      setName('');
    } catch (e) {
      const message = careLinkProblemMessage(e, 'create');
      if (message === t.CARE_LINK_NAME_ERROR) {
        setNameError(message);
        focusId('care-link-name');
      } else setFormError(message);
    } finally {
      setBusy(false);
      await loadLinks();
    }
  };
  const copy = async (): Promise<void> => {
    if (dialog === null || dialog.kind !== 'created') return;
    const url = dialog.url;
    try {
      await navigator.clipboard.writeText(url);
      setDialog((d) => (d !== null && d.kind === 'created' ? { ...d, copied: true, copyMessage: t.CARE_LINK_COPIED } : d));
    } catch {
      setDialog((d) => (d !== null && d.kind === 'created' ? { ...d, copyMessage: t.CARE_LINK_COPY_FAILED } : d));
      focusId('care-link-url');
    }
  };
  const requestClose = (): void => {
    if (dialog === null) return;
    if (dialog.kind === 'form') {
      setDialog(null);
      return;
    }
    if (t.closeNeedsConfirmation(dialog.copied)) {
      setDialog({ ...dialog, confirmClose: true });
    } else setDialog(null); // el token se descarta con el estado del diálogo
  };

  const revoke = async (link: CareLinkView): Promise<void> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api.revoke(petId, link.id);
      setNotice(t.careLinkRevoked(link.label));
    } catch (e) {
      setError(careLinkProblemMessage(e, 'revoke'));
    } finally {
      await loadLinks();
      setBusy(false);
      const row = document.getElementById(`care-link-row-${link.id}`);
      if (row !== null && row.offsetParent !== null) row.focus();
      else headingRef.current?.focus(); // la fila quedó en un grupo plegado: el foco no se pierde en `body`
    }
  };

  const changeOptIn = async (routine: CareRoutineView, enabled: boolean): Promise<void> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api.setOptIn(petId, routine.id, enabled);
      setConfirming(null);
      setNotice(enabled ? t.optInEnabledNotice(routine.title) : t.optInDisabledNotice(routine.title));
    } catch {
      setConfirming(null);
      setError(t.OPTIN_FAILED);
    } finally {
      await onOptInsChanged();
      await loadRoutines();
      setBusy(false);
      focusOptIn(routine.id);
    }
  };

  return (
    <section aria-labelledby={`care-links-${petId}`} className="grid min-w-0 gap-3">
      <h3 id={`care-links-${petId}`} ref={headingRef} tabIndex={-1} className={`text-base font-semibold text-slate-900 ${FOCUS_RING}`}>{t.CARE_LINKS_TITLE}</h3>
      <p className="text-sm text-slate-800">{t.careLinksIntro(petName)}</p>
      <div id={`care-links-count-${petId}`} role="status" aria-live="polite"><p className={`text-sm ${full ? 'rounded-xl border border-amber-700 bg-amber-50 px-3 py-2 font-semibold text-amber-900' : 'text-slate-800'}`}>{links === null ? '' : t.careLinkCounter(active)}</p></div>
      <LiveRegions error={error} notice={notice} />
      <div>
        <Button id="care-link-create-btn" disabled={busy || links === null || full} {...(full ? { describedBy: `care-links-count-${petId}` } : {})} onClick={openForm}>{t.CARE_LINK_CREATE_BUTTON}</Button>
      </div>
      {loadError ? (
        <div className="grid gap-2">
          <p role="alert" className="rounded-2xl border border-danger bg-red-50 px-4 py-3 text-sm text-red-900">{careLinkProblemMessage(null, 'list')}</p>
          <div><Button variant="secondary" onClick={() => void loadLinks()}>{t.CARE_LINK_LOAD_RETRY}</Button></div>
        </div>
      ) : links === null ? (
        <p className="text-sm text-slate-700">Cargando enlaces…</p>
      ) : (
        <CareLinkList links={links} busy={busy} onRevoke={(l) => void revoke(l)} />
      )}
      <OptInFieldset
        routines={routines}
        optIns={optIns}
        confirming={confirming}
        busy={busy}
        onToggle={(r, next) => {
          if (next) {
            setError(null);
            setNotice(null);
            setConfirming(r.id);
          } else void changeOptIn(r, false);
        }}
        onConfirm={(r) => void changeOptIn(r, true)}
        onCancel={(r) => {
          setConfirming(null);
          focusId(optInBoxId(r.id));
        }}
      />
      {dialog === null ? null : dialog.kind === 'form' ? (
        <ModalShell labelId="care-link-form-title" initialId="care-link-name" onEscape={requestClose}>
          <CreateLinkForm
            petName={petName}
            name={name}
            ttl={ttl}
            nowMs={nowMs}
            nameError={nameError}
            formError={formError}
            busy={busy}
            onName={(v) => { setName(v); setNameError(null); }}
            onTtl={(h) => { setTtl(h); setNowMs(browserRenewal.now()); }}
            onSubmit={() => void submit()}
            onCancel={requestClose}
          />
        </ModalShell>
      ) : (
        <ModalShell labelId="care-link-created-title" initialId="care-link-created-title" onEscape={requestClose}>
          <CreatedLink
            label={dialog.created.link.label}
            petName={petName}
            url={dialog.url}
            expiresAt={dialog.created.link.expiresAt}
            copyMessage={dialog.copyMessage}
            confirmClose={dialog.confirmClose}
            onCopy={() => void copy()}
            onDone={requestClose}
            onCloseAnyway={() => setDialog(null)}
            onBack={() => {
              setDialog({ ...dialog, confirmClose: false });
              focusId('care-link-done');
            }}
          />
        </ModalShell>
      )}
    </section>
  );
}
