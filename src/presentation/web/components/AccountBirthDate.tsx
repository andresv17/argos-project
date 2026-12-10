/**
 * Campo «Fecha de nacimiento (opcional)» de «Mi cuenta» (Feature 023, Bloque A, E2, T3815; REQ-AUT23-014, INV-023-001, NFR-023-004).
 * - Ingresar, cambiar o borrar la fecha; si se ingresa se valida >= 18 en el cliente (`birthDateError`, mismo criterio del servidor) y el servidor repite la validacion (422).
 * - La sesion no trae la fecha ni su existencia (el contrato nunca la devuelve): solo se muestra «Fecha registrada» tras guardar en esta sesion. El valor escrito se vacia al guardar y no se guarda
 *   en ningun almacenamiento del navegador ni se repite en mensajes.
 *
 * @implements REQ-AUT23-014, INV-023-001
 */
import { useMemo, useState, type FormEvent } from 'react';
import { ApiProblem } from '../api.ts';
import { setBirthDate } from '../birth-date-api.ts';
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
  /** Hay fecha registrada (solo se sabe tras guardar o borrar en esta sesion). */
  readonly registered: boolean;
  readonly notice: string | null;
  readonly onChange: (value: string) => void;
  readonly onSave: () => void;
  readonly onErase: () => void;
}

/** Presentacion pura (render estatico en las pruebas). */
export function AccountBirthDateView({ value, today, busy, error, registered, notice, onChange, onSave, onErase }: AccountBirthDateViewProps): JSX.Element {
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
      {registered ? <p className="text-sm font-semibold text-slate-800">Fecha registrada.</p> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>
          Guardar fecha
        </Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={onErase}>
          Borrar fecha
        </Button>
        {notice === null ? null : <StatusBubble variant="success">{notice}</StatusBubble>}
      </div>
    </form>
  );
}

export function AccountBirthDateSection(): JSX.Element {
  const { api } = useSession();
  const today = useMemo(() => todayCivil(browserEntropy.nowIso()), []);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const [registered, setRegistered] = useState(false);
  const [busy, setBusy] = useState(false);

  const send = (birthDate: string | null): void => {
    setBusy(true);
    setError(undefined);
    setNotice(null);
    setBirthDate(api, birthDate)
      .then((set) => {
        setRegistered(set);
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
  return <AccountBirthDateView value={value} today={today} busy={busy} error={error} registered={registered} notice={notice} onChange={(next) => { setValue(next); setError(undefined); }} onSave={onSave} onErase={() => send(null)} />;
}
