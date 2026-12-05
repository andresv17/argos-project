/**
 * Bloque «Identificador de persona» de cada administrador en `#perfiles` (feature 015, Bloque F, T2078, REQ-ADM15-002; acta `claude/sati-015-blocF-2026-11-29.md` §5). Solo lo monta la
 * persona administradora raíz. Asignar o cambiar abre una confirmación en línea (sin ventana modal) con el campo, el botón «Generar» (24 caracteres aleatorios del navegador) y, si ya
 * hay un valor, el motivo del cambio. Un clic en «Guardar identificador» pide el step-up de la acción y luego guarda. El valor completo se muestra UNA sola vez, en la respuesta de la
 * asignación, y solo vive en la memoria del bloque; toda lectura posterior llega enmascarada (INV-ADM15-006).
 *
 * @implements REQ-ADM15-002, INV-ADM15-002, INV-ADM15-004, INV-ADM15-006
 */
import { useEffect, useRef, useState } from 'react';
import { AdminInfoTip } from './AdminInfoTip.tsx';
import { generatePersonId, setAdministratorPersonId, type PersonView } from './governance-api.ts';
import {
  PERSON_ID_AUTO_LABEL,
  PERSON_ID_CONTEXT,
  PERSON_ID_MANUAL_LABEL,
  PERSON_ID_GENERATED,
  PERSON_ID_HEADING,
  PERSON_ID_HELP,
  PERSON_ID_INVALID,
  PERSON_ID_ONCE,
  PERSON_ID_REASON_LABEL,
  PERSON_ID_REASON_REQUIRED,
  PERSON_ID_SAVED,
  PERSON_ID_TIP,
  REASON_MAX,
  isValidPersonId,
  personActionLabel,
  personFailureText,
  personStatusText,
} from './governance-view.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON = `inline-flex min-h-12 min-w-12 w-full items-center justify-center rounded-full border px-5 text-sm font-semibold sm:w-auto ${FOCUS_RING}`;
const PRIMARY = `${BUTTON} border-midnight bg-midnight text-cream shadow-sm hover:bg-forest`;
const OUTLINE = `${BUTTON} border-midnight bg-white text-midnight hover:bg-admin-meadow`;
const FIELD = `w-full rounded-xl border border-slate-500 bg-slate-50 px-3 text-base text-text-primary ${FOCUS_RING}`;

export interface PersonIdViewProps {
  readonly idSuffix: string;
  /** Nombre ya visible de la fila («tu cuenta» o el correo de la fila), solo para el nombre accesible del botón (WCAG 2.5.3). */
  readonly label: string;
  readonly person: PersonView | null;
  readonly open: boolean;
  readonly draft: string;
  readonly reason: string;
  readonly busy: boolean;
  readonly message: { readonly kind: 'ok' | 'error'; readonly text: string } | null;
  /** Valor completo recién guardado; se descarta con «Entendido» y no se vuelve a mostrar. */
  readonly revealed: string | null;
  readonly onOpen: () => void;
  readonly onDraft: (value: string) => void;
  readonly onReason: (value: string) => void;
  readonly onGenerate: () => void;
  /** Un solo clic: genera el valor con el mismo generador de «Generar» y lo guarda. */
  readonly onCreateAuto: () => void;
  readonly onSave: () => void;
  readonly onCancel: () => void;
  readonly onDismiss: () => void;
  readonly triggerRef?: React.RefObject<HTMLButtonElement>;
  readonly fieldRef?: React.RefObject<HTMLInputElement>;
  readonly groupRef?: React.RefObject<HTMLDivElement>;
  readonly noticeRef?: React.RefObject<HTMLDivElement>;
}

/** Vista pura (sin efectos) del bloque de una persona administradora. */
export function PersonIdView(props: PersonIdViewProps): JSX.Element {
  const { idSuffix, label, person, open, draft, reason, busy, message, revealed } = props;
  const has = person !== null && person.hasPersonId;
  const field = `pid-field-${idSuffix}`;
  const help = `pid-help-${idSuffix}`;
  const error = `pid-error-${idSuffix}`;
  const failed = message !== null && message.kind === 'error';
  return (
    <div data-testid="person-id-block" className="mt-3 rounded-2xl border border-slate-300 bg-admin-cream p-4">
      <dl className="grid gap-1 text-sm text-text-primary">
        <dt className="flex items-center gap-3 font-semibold">
          {PERSON_ID_HEADING}
          <AdminInfoTip id={`pid-tip-${idSuffix}`} label={PERSON_ID_HEADING}>
            {PERSON_ID_TIP}
          </AdminInfoTip>
        </dt>
        <dd data-testid="person-id-status">{personStatusText(person)}</dd>
      </dl>
      <div role="status" className="mt-2 text-sm font-medium text-text-primary">
        {message !== null && message.kind === 'ok' ? message.text : ''}
      </div>
      {revealed !== null ? (
        <div ref={props.noticeRef} tabIndex={-1} data-testid="person-id-revealed" className={`mt-2 rounded-lg border border-amber-500 bg-amber-50 p-3 text-sm text-text-primary ${FOCUS_RING}`}>
          <p>
            Valor guardado: <code className="break-all font-mono font-semibold">{revealed}</code>
          </p>
          <p className="mt-1">{PERSON_ID_ONCE}</p>
          <div className="mt-2">
            <button type="button" className={OUTLINE} onClick={props.onDismiss}>
              Entendido
            </button>
          </div>
        </div>
      ) : null}
      {open ? (
        <div
          role="group"
          ref={props.groupRef}
          tabIndex={-1}
          aria-labelledby={`pid-context-${idSuffix}`}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !busy) props.onCancel();
          }}
          className={`mt-3 grid gap-3 rounded-lg border border-slate-300 bg-white p-3 ${FOCUS_RING}`}
        >
          <p id={`pid-context-${idSuffix}`} className="text-sm text-text-primary">
            {PERSON_ID_CONTEXT}
          </p>
          {has ? (
            <div className="grid gap-1">
              <label htmlFor={`pid-reason-${idSuffix}`} className="text-sm font-semibold text-text-primary">
                {PERSON_ID_REASON_LABEL}
              </label>
              <textarea id={`pid-reason-${idSuffix}`} value={reason} maxLength={REASON_MAX} rows={3} onChange={(event) => props.onReason(event.target.value)} className={`min-h-20 py-2 ${FIELD}`} />
            </div>
          ) : null}
          <div>
            <button type="button" aria-disabled={busy ? 'true' : undefined} className={`${PRIMARY} ${busy ? 'opacity-70' : ''}`} onClick={props.onCreateAuto}>
              {busy ? 'Guardando…' : PERSON_ID_AUTO_LABEL}
            </button>
          </div>
          <details open={!has} className="grid gap-3">
            <summary className={`inline-flex min-h-12 cursor-pointer items-center text-sm font-semibold text-midnight underline ${FOCUS_RING}`}>{PERSON_ID_MANUAL_LABEL}</summary>
            <div className="grid gap-1">
              <label htmlFor={field} className="text-sm font-semibold text-text-primary">
                {PERSON_ID_HEADING}
              </label>
              <input
                id={field}
                ref={props.fieldRef}
                type="text"
                maxLength={64}
                autoComplete="off"
                spellCheck={false}
                value={draft}
                aria-invalid={failed ? 'true' : undefined}
                aria-describedby={failed ? `${help} ${error}` : help}
                onChange={(event) => props.onDraft(event.target.value)}
                className={`min-h-12 break-all font-mono ${FIELD}`}
              />
              <p id={help} className="text-sm text-text-muted">
                {PERSON_ID_HELP}
              </p>
              <div>
                <button type="button" aria-disabled={busy ? 'true' : undefined} className={OUTLINE} onClick={props.onGenerate}>
                  Generar
                </button>
              </div>
            </div>
            <div className="mt-3">
              <button type="button" aria-disabled={busy ? 'true' : undefined} className={`${PRIMARY} ${busy ? 'opacity-70' : ''}`} onClick={props.onSave}>
                {busy ? 'Guardando…' : 'Guardar identificador'}
              </button>
            </div>
          </details>
          {failed ? (
            <p id={error} role="alert" className="text-sm font-semibold text-danger">
              {message.text}
            </p>
          ) : null}
          <div>
            <button type="button" aria-disabled={busy ? 'true' : undefined} className={OUTLINE} onClick={props.onCancel}>
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
          {has ? null : (
            <button type="button" aria-disabled={busy ? 'true' : undefined} className={`${PRIMARY} ${busy ? 'opacity-70' : ''}`} onClick={props.onCreateAuto}>
              {busy ? 'Guardando…' : PERSON_ID_AUTO_LABEL}
            </button>
          )}
          <button type="button" ref={props.triggerRef} aria-label={has ? `${personActionLabel(true)} de ${label}` : `${PERSON_ID_MANUAL_LABEL} (${label})`} className={OUTLINE} onClick={props.onOpen}>
            {has ? personActionLabel(true) : PERSON_ID_MANUAL_LABEL}
          </button>
        </div>
      )}
    </div>
  );
}

export function PersonIdBlock({
  delegateId,
  label,
  person,
  onSaved,
  onSessionLost,
}: {
  readonly delegateId: string;
  readonly label: string;
  readonly person: PersonView | null;
  readonly onSaved: () => void;
  readonly onSessionLost: () => void;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ readonly kind: 'ok' | 'error'; readonly text: string } | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const restoreTrigger = useRef(false);
  const lostRef = useRef(onSessionLost);
  lostRef.current = onSessionLost;
  const has = person !== null && person.hasPersonId;

  useEffect(() => {
    if (open) (has ? groupRef.current : fieldRef.current)?.focus();
    else if (restoreTrigger.current) {
      restoreTrigger.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  const close = (): void => {
    if (busy) return;
    restoreTrigger.current = true;
    setOpen(false);
    setDraft('');
    setReason('');
    setMessage(null);
  };

  const save = async (given?: string): Promise<void> => {
    if (busy) return;
    const value = (given ?? draft).trim();
    if (!isValidPersonId(value)) {
      setMessage({ kind: 'error', text: PERSON_ID_INVALID });
      fieldRef.current?.focus();
      return;
    }
    if (has && reason.trim() === '') {
      setMessage({ kind: 'error', text: PERSON_ID_REASON_REQUIRED });
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await setAdministratorPersonId(delegateId, value, has ? reason.trim() : null);
    setBusy(false);
    if (result.kind === 'SESSION_LOST') return lostRef.current();
    if (result.kind !== 'OK') {
      setMessage({ kind: 'error', text: personFailureText(result) });
      return;
    }
    setRevealed(result.value.personId);
    setOpen(false);
    setDraft('');
    setReason('');
    setMessage({ kind: 'ok', text: PERSON_ID_SAVED });
    onSaved();
    setTimeout(() => noticeRef.current?.focus(), 0);
  };

  return (
    <PersonIdView
      idSuffix={delegateId}
      label={label}
      person={person}
      open={open}
      draft={draft}
      reason={reason}
      busy={busy}
      message={message}
      revealed={revealed}
      onOpen={() => {
        setMessage(null);
        setRevealed(null);
        setOpen(true);
      }}
      onDraft={(value) => {
        setDraft(value);
        setMessage(null);
      }}
      onReason={setReason}
      onGenerate={() => {
        setDraft(generatePersonId());
        setMessage({ kind: 'ok', text: PERSON_ID_GENERATED });
      }}
      onCreateAuto={() => void save(generatePersonId())}
      onSave={() => void save()}
      onCancel={close}
      onDismiss={() => {
        setRevealed(null);
        setMessage(null);
        setOpen(false);
        setTimeout(() => triggerRef.current?.focus(), 0);
      }}
      triggerRef={triggerRef}
      fieldRef={fieldRef}
      groupRef={groupRef}
      noticeRef={noticeRef}
    />
  );
}
