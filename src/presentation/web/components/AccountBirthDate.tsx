/**
 * Campo «Fecha de nacimiento (opcional)» de «Mi cuenta» (Feature 023, Bloque A, E2, T3815; REQ-AUT23-014, INV-023-001, NFR-023-004).
 * - Ingresar, cambiar o borrar la fecha; si se ingresa se valida >= 18 en el cliente (`birthDateError`, mismo criterio del servidor) y el servidor repite la validacion (422).
 * - E3 (D23-24, contrato 0.4.0): el perfil propio trae SOLO `emails.birthDateSet`. Al recargar, si es true se muestra «Fecha guardada» con «Cambiar fecha» y «Borrar fecha», SIN el valor; si es false, el campo vacio.
 *   El valor escrito se vacia al guardar y no se guarda en ningun almacenamiento del navegador ni se repite en mensajes.
 *
 * @implements REQ-AUT23-014, INV-023-001
 */
import { useMemo, useState, type FormEvent } from 'react';
import { ApiProblem, createAccountApi } from '../api.ts';
import { readBirthDateSet, setBirthDate } from '../birth-date-api.ts';
import { browserEntropy } from '../browser-scheduler.ts';
import { BIRTH_DATE_ERASED_MESSAGE, BIRTH_DATE_FAILED_MESSAGE, BIRTH_DATE_HINT, BIRTH_DATE_MIN, BIRTH_DATE_OPTIONAL_LABEL, BIRTH_DATE_SAVED_MESSAGE, birthDateError, todayCivil } from '../birth-date.ts';
import { useSession } from '../session.tsx';
import { Button, TextField } from './Field.tsx';
import { StatusBubble } from './StatusBubble.tsx';

export interface AccountBirthDateViewProps {
  readonly value: string;
  readonly today: string;
  readonly busy: boolean;
  /** Error del campo (menor de 18, futura, vacia al guardar o rechazo del servidor); `role="alert"` por `TextField`. */
  readonly error?: string | undefined;
  /** Hay fecha guardada (`birthDateSet` del perfil propio o resultado de guardar/borrar). */
  readonly registered: boolean;
  /** Con fecha guardada: el titular pidio cambiarla (se muestra el campo vacio; la guardada nunca se precarga). */
  readonly editing?: boolean;
  readonly onStartEdit?: () => void;
  readonly onCancelEdit?: () => void;
  readonly notice: string | null;
  readonly onChange: (value: string) => void;
  readonly onSave: () => void;
  readonly onErase: () => void;
}

/** Presentacion pura (render estatico en las pruebas). */
export function AccountBirthDateView({ value, today, busy, error, registered, editing = false, notice, onChange, onSave, onErase, onStartEdit, onCancelEdit }: AccountBirthDateViewProps): JSX.Element {
  if (registered && !editing) {
    return (
      <div role="group" aria-labelledby="profile-birthDate-title" className="mt-4 grid gap-3 border-t border-slate-200 pt-4">
        <p id="profile-birthDate-title" className="text-sm font-semibold text-slate-800">
          {BIRTH_DATE_OPTIONAL_LABEL}
        </p>
        <p className="text-sm font-semibold text-slate-800">Fecha guardada.</p>
        <p className="text-xs text-slate-600">Por tu privacidad no la mostramos.</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="secondary" disabled={busy} onClick={() => onStartEdit?.()}>
            Cambiar fecha
          </Button>
          <Button type="button" variant="secondary" disabled={busy} onClick={onErase}>
            Borrar fecha
          </Button>
          {notice === null ? null : <StatusBubble variant="success">{notice}</StatusBubble>}
        </div>
      </div>
    );
  }
  return (
    <form
      noValidate
      aria-label="Fecha de nacimiento"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        onSave();
      }}
      className="mt-4 grid gap-3 border-t border-slate-200 pt-4"
    >
      <TextField
        id="profile-birthDate"
        label={BIRTH_DATE_OPTIONAL_LABEL}
        name="birthDate"
        type="date"
        nativeDate={{ min: BIRTH_DATE_MIN, max: today }}
        hint={BIRTH_DATE_HINT}
        errorIcon
        autoComplete="off"
        value={value}
        onChange={(_name, next) => onChange(next)}
        errors={error === undefined ? {} : { birthDate: error }}
      />
      {registered ? <p className="text-sm font-semibold text-slate-800">Fecha guardada.</p> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>
          Guardar fecha
        </Button>
        {registered ? (
          <Button type="button" variant="secondary" disabled={busy} onClick={() => onCancelEdit?.()}>
            Cancelar
          </Button>
        ) : null}
        <Button type="button" variant="secondary" disabled={busy} onClick={onErase}>
          Borrar fecha
        </Button>
        {notice === null ? null : <StatusBubble variant="success">{notice}</StatusBubble>}
      </div>
    </form>
  );
}

export function AccountBirthDateSection(): JSX.Element {
  const { user, refresh } = useSession();
  const api = useMemo(() => createAccountApi(), []); // cliente tipado v45 (T3820); referencia estable (lección PR #101)
  const today = useMemo(() => todayCivil(browserEntropy.nowIso()), []);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const [registered, setRegistered] = useState(readBirthDateSet(user));
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  const send = (birthDate: string | null): void => {
    setBusy(true);
    setError(undefined);
    setNotice(null);
    setBirthDate(api, birthDate)
      .then((set) => {
        setRegistered(set);
        setEditing(false);
        // BAJA /oracle 5b25104: el cliente guarda solo el flag local; la sesion se relee del servidor (GET /auth/me) en vez de fabricar `emails` con `local: null`.
        void refresh?.().catch(() => undefined);
        setValue('');
        setNotice(set ? BIRTH_DATE_SAVED_MESSAGE : BIRTH_DATE_ERASED_MESSAGE);
      })
      .catch((cause: unknown) => setError(cause instanceof ApiProblem && cause.problem.status === 422 ? BIRTH_DATE_FAILED_MESSAGE : 'No se pudo guardar la fecha de nacimiento. Intenta de nuevo.'))
      .finally(() => setBusy(false));
  };
  const onSave = (): void => {
    const invalid = birthDateError(value, today);
    if (invalid !== undefined) {
      setError(invalid);
      setNotice(null);
      document.getElementById('profile-birthDate')?.focus();
      return;
    }
    send(value);
  };
  return <AccountBirthDateView value={value} today={today} busy={busy} error={error} registered={registered} editing={editing} notice={notice} onChange={(next) => { setValue(next); setError(undefined); }} onSave={onSave} onErase={() => send(null)} onStartEdit={() => { setEditing(true); setNotice(null); }} onCancelEdit={() => { setEditing(false); setValue(''); setError(undefined); }} />;
}
