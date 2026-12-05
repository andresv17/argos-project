/**
 * Campos de texto y de contraseña de las vistas de /admin con usuario y contraseña (021, Bloque O, T3124; REQ-ADM21-011, REQ-ADM21-012, NFR-021-007). Etiqueta visible, ayuda y error descritos con
 * `aria-describedby`, `aria-invalid` en el campo con error, objetivo táctil >= 44 px y botón «Mostrar/Ocultar» con `aria-pressed`. El error por campo es un texto en línea (no un mensaje del
 * catálogo); los mensajes de la pantalla van en `StatusBubble`.
 *
 * @implements REQ-ADM21-011, REQ-ADM21-012, NFR-021-007
 */
import type { Ref } from 'react';

export const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
export const FIELD_CLASS = `min-h-12 w-full min-w-0 rounded-xl border border-slate-500 bg-slate-50 px-3 text-base text-text-primary ${FOCUS_RING}`;
export const BUTTON_BASE = `inline-flex min-h-12 min-w-12 items-center justify-center rounded-full border px-5 text-sm font-semibold ${FOCUS_RING}`;
export const PRIMARY_BUTTON = `${BUTTON_BASE} border-midnight bg-midnight text-cream shadow-sm hover:bg-forest`;
export const OUTLINE_BUTTON = `${BUTTON_BASE} border-midnight bg-white text-midnight hover:bg-admin-meadow`;

interface BaseProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly autoComplete: string;
  readonly error?: string | undefined;
  readonly hint?: string | undefined;
  readonly inputRef?: Ref<HTMLInputElement> | undefined;
}

function describedBy(id: string, hint: string | undefined, error: string | undefined): string | undefined {
  const ids = [hint !== undefined ? `${id}-hint` : '', error !== undefined ? `${id}-error` : ''].filter((v) => v !== '');
  return ids.length > 0 ? ids.join(' ') : undefined;
}

function Notes({ id, hint, error }: { readonly id: string; readonly hint: string | undefined; readonly error: string | undefined }): JSX.Element {
  return (
    <>
      {hint !== undefined ? (
        <span id={`${id}-hint`} className="text-sm text-text-muted">
          {hint}
        </span>
      ) : null}
      {error !== undefined ? (
        <span id={`${id}-error`} className="text-sm font-semibold text-danger">
          {error}
        </span>
      ) : null}
    </>
  );
}

export function TextField(props: BaseProps): JSX.Element {
  const { id, label, value, onChange, autoComplete, error, hint, inputRef } = props;
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-sm font-medium text-text-primary">
        {label}
      </label>
      <input
        id={id}
        ref={inputRef}
        type="text"
        value={value}
        autoComplete={autoComplete}
        autoCapitalize="none"
        spellCheck={false}
        aria-invalid={error !== undefined ? 'true' : undefined}
        aria-describedby={describedBy(id, hint, error)}
        onChange={(event) => onChange(event.target.value)}
        className={FIELD_CLASS}
      />
      <Notes id={id} hint={hint} error={error} />
    </div>
  );
}

export function PasswordField(props: BaseProps & { readonly show: boolean; readonly onToggle: () => void }): JSX.Element {
  const { id, label, value, onChange, autoComplete, error, hint, inputRef, show, onToggle } = props;
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-sm font-medium text-text-primary">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          ref={inputRef}
          type={show ? 'text' : 'password'}
          value={value}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={error !== undefined ? 'true' : undefined}
          aria-describedby={describedBy(id, hint, error)}
          onChange={(event) => onChange(event.target.value)}
          className={FIELD_CLASS}
        />
        <button type="button" aria-pressed={show ? 'true' : 'false'} aria-controls={id} onClick={onToggle} className={`${OUTLINE_BUTTON} shrink-0`}>
          {show ? 'Ocultar' : 'Mostrar'}
        </button>
      </div>
      <Notes id={id} hint={hint} error={error} />
    </div>
  );
}
