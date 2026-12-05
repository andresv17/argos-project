/**
 * Cambio de contraseña de /admin (021, Bloque O, T3124; REQ-ADM21-012, INV-021-011, DD-21-23): una sola vista para el cambio OBLIGATORIO (la «actual» es la temporal; pantalla propia con «Cerrar sesión»)
 * y el VOLUNTARIO (dentro del portal). Los requisitos se nombran con texto «Cumple»/«Falta», no solo con color. «Repetir» se valida solo aquí y no viaja. Errores y éxito con `StatusBubble`; el foco
 * va al primer campo con error. Las contraseñas viven solo en el estado del formulario y se borran al terminar; nunca en almacenamiento del navegador.
 *
 * @implements REQ-ADM21-012, INV-021-011
 */
import { useRef, useState, type FormEvent, type RefObject } from 'react';
import { changePassword } from './admin-password-api.ts';
import { CHANGE_FAILURE, RULE_TEXT, firstInvalidFieldId, passwordRules, validateChangeForm, type ChangeFailure, type FieldErrors } from './admin-password-view.ts';
import { OUTLINE_BUTTON, PasswordField, PRIMARY_BUTTON } from './PasswordField.tsx';
import { StatusBubble } from './StatusBubble.tsx';

type Field = 'current' | 'next' | 'repeat';
const ORDER: readonly Field[] = ['current', 'next', 'repeat'];
const IDS: Readonly<Record<Field, string>> = { current: 'ch-cur', next: 'ch-new', repeat: 'ch-rep' };

export interface ChangePasswordViewProps {
  readonly mode: 'forced' | 'voluntary';
  readonly values: Readonly<Record<Field, string>>;
  readonly show: Readonly<Record<Field, boolean>>;
  readonly busy: boolean;
  readonly fieldErrors: FieldErrors<Field>;
  readonly failure: ChangeFailure | null;
  readonly done: boolean;
  readonly refs?: Readonly<Record<Field, RefObject<HTMLInputElement>>> | undefined;
  readonly onChange: (field: Field, value: string) => void;
  readonly onToggle: (field: Field) => void;
  readonly onSubmit: () => void;
  readonly onSignOut?: (() => void) | undefined;
  readonly onDone?: (() => void) | undefined;
}

export function ChangePasswordView(props: ChangePasswordViewProps): JSX.Element {
  const { mode, values, show, busy, fieldErrors, failure, done } = props;
  const forced = mode === 'forced';
  const rules = passwordRules(values.next);
  const ruleKeys = ['length', 'upper', 'number', 'symbol'] as const;
  if (done) {
    return (
      <section aria-labelledby="ch-title" className="grid gap-4 text-left">
        <h2 id="ch-title" className="font-display text-xl font-bold text-midnight">
          {forced ? 'Crea tu contraseña' : 'Cambiar contraseña'}
        </h2>
        <StatusBubble variant="success">
          <span className="block font-semibold">Contraseña cambiada</span>
          {forced ? 'Ya puedes usar el portal. Cerramos tus otras sesiones.' : 'Cerramos tus otras sesiones.'}
        </StatusBubble>
        {forced ? (
          <button type="button" className={PRIMARY_BUTTON} onClick={props.onDone}>
            Ir al portal
          </button>
        ) : null}
      </section>
    );
  }
  return (
    <form
      noValidate
      aria-labelledby="ch-title"
      className="grid gap-4 text-left"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        props.onSubmit();
      }}
    >
      <h2 id="ch-title" className="font-display text-xl font-bold text-midnight">
        {forced ? 'Crea tu contraseña' : 'Cambiar contraseña'}
      </h2>
      {forced ? (
        <StatusBubble variant="guide">
          <span className="block font-semibold">Tu contraseña es temporal</span>
          Cámbiala para poder usar el portal. Mientras tanto solo puedes cambiarla o cerrar sesión.
        </StatusBubble>
      ) : null}
      {failure !== null ? <StatusBubble variant={failure === 'LOCKED' || failure === 'NOT_PASSWORD_SESSION' ? 'warning' : 'error'}>{CHANGE_FAILURE[failure]}</StatusBubble> : null}
      <PasswordField
        id={IDS.current}
        label={forced ? 'Contraseña temporal' : 'Contraseña actual'}
        value={values.current}
        onChange={(v) => props.onChange('current', v)}
        autoComplete="current-password"
        hint={forced ? 'Es la que te entregó quien creó tu cuenta.' : undefined}
        error={fieldErrors.current}
        show={show.current}
        onToggle={() => props.onToggle('current')}
        inputRef={props.refs?.current}
      />
      <PasswordField
        id={IDS.next}
        label="Contraseña nueva"
        value={values.next}
        onChange={(v) => props.onChange('next', v)}
        autoComplete="new-password"
        error={fieldErrors.next}
        show={show.next}
        onToggle={() => props.onToggle('next')}
        inputRef={props.refs?.next}
      />
      <ul id="ch-rules" aria-label="Requisitos de la nueva contraseña" className="grid gap-1 text-sm">
        {ruleKeys.map((key) => (
          <li key={key} className="flex gap-2">
            <span className={`min-w-[3.4em] font-bold ${rules[key] ? 'text-green-900' : 'text-red-900'}`}>{rules[key] ? 'Cumple' : 'Falta'}</span>
            <span>{RULE_TEXT[key]}</span>
          </li>
        ))}
      </ul>
      <PasswordField
        id={IDS.repeat}
        label="Repite la contraseña nueva"
        value={values.repeat}
        onChange={(v) => props.onChange('repeat', v)}
        autoComplete="new-password"
        error={fieldErrors.repeat}
        show={show.repeat}
        onToggle={() => props.onToggle('repeat')}
        inputRef={props.refs?.repeat}
      />
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <button type="submit" aria-disabled={busy ? 'true' : undefined} className={`${PRIMARY_BUTTON} ${busy ? 'opacity-70' : ''}`}>
          {busy ? 'Guardando…' : 'Guardar contraseña'}
        </button>
        {forced && props.onSignOut !== undefined ? (
          <button type="button" className={OUTLINE_BUTTON} onClick={props.onSignOut}>
            Cerrar sesión
          </button>
        ) : null}
      </div>
    </form>
  );
}

interface FormProps {
  readonly mode: 'forced' | 'voluntary';
  /** Cambio obligatorio: «Ir al portal». */
  readonly onDone?: (() => void) | undefined;
  readonly onSignOut?: (() => void) | undefined;
  /** Sesión perdida (404 uniforme): el portal vuelve a leer la sesión. */
  readonly onSessionLost: () => void;
}

const EMPTY: Readonly<Record<Field, string>> = { current: '', next: '', repeat: '' };

export function ChangePasswordForm({ mode, onDone, onSignOut, onSessionLost }: FormProps): JSX.Element {
  const [values, setValues] = useState<Readonly<Record<Field, string>>>(EMPTY);
  const [show, setShow] = useState<Readonly<Record<Field, boolean>>>({ current: false, next: false, repeat: false });
  const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<Field>>({});
  const [failure, setFailure] = useState<ChangeFailure | null>(null);
  const [done, setDone] = useState(false);
  const refs: Readonly<Record<Field, RefObject<HTMLInputElement>>> = { current: useRef<HTMLInputElement>(null), next: useRef<HTMLInputElement>(null), repeat: useRef<HTMLInputElement>(null) };

  const submit = async (): Promise<void> => {
    if (busy) return;
    setFailure(null);
    const errors = validateChangeForm(values);
    setFieldErrors(errors);
    const first = firstInvalidFieldId(ORDER, errors);
    if (first !== null) {
      refs[first].current?.focus();
      return;
    }
    setBusy(true);
    const result = await changePassword(values.current, values.next);
    setBusy(false);
    if (result.kind === 'OK') {
      setValues(EMPTY);
      setDone(true);
      return;
    }
    if (result.kind === 'SESSION_LOST') {
      // Una sesión de Google (sin contraseña) o una sesión vencida dan el mismo 404: se avisa y el portal relee la sesión.
      setFailure(mode === 'voluntary' ? 'NOT_PASSWORD_SESSION' : 'FAILED');
      onSessionLost();
      return;
    }
    setFailure(result.kind);
    if (result.kind === 'WRONG_CURRENT' || result.kind === 'LOCKED') {
      setValues((v) => ({ ...v, current: '' }));
      refs.current.current?.focus();
    } else if (result.kind === 'WEAK') refs.next.current?.focus();
  };

  return (
    <ChangePasswordView
      mode={mode}
      values={values}
      show={show}
      busy={busy}
      fieldErrors={fieldErrors}
      failure={failure}
      done={done}
      refs={refs}
      onChange={(field, value) => setValues((v) => ({ ...v, [field]: value }))}
      onToggle={(field) => setShow((s) => ({ ...s, [field]: !s[field] }))}
      onSubmit={() => void submit()}
      onSignOut={onSignOut}
      onDone={onDone}
    />
  );
}
