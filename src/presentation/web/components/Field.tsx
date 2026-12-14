/**
 * Campos de formulario accesibles: etiqueta asociada, error en `aria-describedby` y `aria-invalid`.
 *
 * @implements REQ-PAR17-005, REQ-UI-004, REQ-UI-005, REQ-RSP20-006
 */
import { forwardRef, useState, type ReactNode } from 'react';
import { DateField } from './DateField.tsx';
import { Icon, type IconName } from './icons.tsx';
import { FORM_ERROR_KEY, type FieldErrors } from '../validation.ts';
import { StatusBubble } from './StatusBubble.tsx';

interface FieldProps {
  readonly id: string;
  readonly label: string;
  readonly name: string;
  readonly value: string;
  readonly onChange: (name: string, value: string) => void;
  readonly errors: FieldErrors;
  readonly type?: string;
  readonly required?: boolean;
  readonly autoComplete?: string;
  readonly step?: string;
  readonly inputMode?: 'numeric' | 'decimal';
  readonly placeholder?: string;
  /** Estilo de los formularios de acceso (draft 2, 019): `login` = campos grandes con icono; `register` = campos compactos. Sin valor, el campo estándar. */
  readonly auth?: 'login' | 'register';
  readonly icon?: IconName;
  /** Draft 3 (019, T2641): `dark` = campo sobre tarjeta oscura (forest): etiqueta y texto claros, fondo `white/10`. */
  readonly tone?: 'dark';
  /** 021 (T3058): ayuda junto a la etiqueta (p. ej. un `InfoTip`); sin él el DOM no cambia. */
  readonly labelAddon?: ReactNode;
  /** 023 (T3518, prototipo T3511): ayuda bajo la etiqueta (`aria-describedby`); sin ella el DOM no cambia. */
  readonly hint?: string;
  /** 023 (T3518): error con icono ⚠ delante del texto (texto + icono, no solo color); sin ello el DOM no cambia. */
  readonly errorIcon?: boolean;
  /** 023 (T3518): con `type="date"`, usa el selector NATIVO del navegador (con `min`/`max`) en lugar del calendario propio `DateField`. */
  readonly nativeDate?: { readonly min: string; readonly max: string };
  /** 024 (T3977, prototipo aprobado): `false` = sin boton «Mostrar contrasena» (la contrasena nunca se muestra); por defecto `true`. */
  readonly revealable?: boolean;
  /** 024 (T3977): deshabilita el campo (formulario enviandose). */
  readonly disabled?: boolean;
}

const AUTH_LABEL = 'ml-1 text-[11px] font-semibold tracking-wider text-midnight/60';
const AUTH_INPUT = {
  login: 'w-full min-h-12 rounded-2xl border border-midnight/5 bg-clay/30 py-4 pl-12 pr-5 font-medium text-text-primary shadow-sm transition placeholder:text-slate-500 focus:border-forest/30 focus:bg-white focus:ring-4 focus:ring-forest/5',
  register: 'w-full min-h-12 rounded-xl border border-midnight/5 bg-clay/30 px-5 py-3 text-sm font-medium text-text-primary shadow-sm transition placeholder:text-slate-500 focus:border-forest/30 focus:bg-white',
} as const;
const AUTH_FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:opacity-60';
const AUTH_ICON = 'pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-midnight/20 transition-colors group-focus-within:text-forest';

export function TextField({ id, label, name, value, onChange, errors, type = 'text', required = false, autoComplete, step, inputMode, placeholder, auth, icon, tone, labelAddon, hint, errorIcon = false, nativeDate }: FieldProps): JSX.Element {
  if (type === 'date' && nativeDate === undefined) return <DateField id={id} label={label} name={name} value={value} onChange={onChange} errors={errors} required={required} />;
  const error = errors[name];
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [hint === undefined ? null : hintId, error === undefined ? null : errorId].filter((x): x is string => x !== null).join(' ');
  return (
    <div className="flex flex-col gap-1">
      {labelAddon === undefined ? (
        <label htmlFor={id} className={tone === 'dark' ? 'ml-1 text-[10px] font-semibold tracking-widest text-white/70' : auth === undefined ? 'text-sm font-semibold text-slate-800' : AUTH_LABEL}>
          {label}
          {required ? <span aria-hidden="true" className="text-danger"> *</span> : null}
        </label>
      ) : (
        <div className="flex items-center gap-3">
          <label htmlFor={id} className={tone === 'dark' ? 'ml-1 text-[10px] font-semibold tracking-widest text-white/70' : auth === undefined ? 'text-sm font-semibold text-slate-800' : AUTH_LABEL}>
            {label}
            {required ? <span aria-hidden="true" className="text-danger"> *</span> : null}
          </label>
          {labelAddon}
        </div>
      )}
      {hint === undefined ? null : (
        <p id={hintId} className="ml-1 text-sm text-slate-800">
          {hint}
        </p>
      )}
      <div className="group relative">
      {auth !== undefined && icon !== undefined ? <Icon name={icon} className={AUTH_ICON} /> : null}
      <input
        id={id}
        name={name}
        type={type}
        value={value}
        required={required}
        {...(autoComplete === undefined ? {} : { autoComplete })}
        {...(step === undefined ? {} : { step })}
        {...(inputMode === undefined ? {} : { inputMode })}
        {...(placeholder === undefined ? {} : { placeholder })}
        {...(nativeDate === undefined ? {} : { min: nativeDate.min, max: nativeDate.max })}
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={describedBy === '' ? undefined : describedBy}
        onChange={(e) => onChange(name, e.target.value)}
        className={tone === 'dark' ? 'min-h-12 w-full rounded-2xl border-none bg-white/10 px-5 py-4 text-white ring-1 ring-white/20 placeholder:text-white/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime' : auth === undefined ? 'min-h-12 w-full rounded-2xl border border-border-strong bg-clay/50 px-4 py-3 text-text-primary placeholder:text-slate-500 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:opacity-60' : `${AUTH_INPUT[auth]} ${AUTH_FOCUS}`}
      />
      </div>
      {error === undefined ? null : (
        <p id={errorId} className={tone === 'dark' ? 'text-sm text-red-200' : 'text-sm text-red-800'}>
          {errorIcon ? <span aria-hidden="true">⚠ </span> : null}
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Casilla de verificación accesible (010, REQ-MEN10-001): etiqueta asociada, error en `aria-describedby` y `aria-invalid`; objetivo táctil de 48 px.
 *
 * @implements REQ-UI-004, REQ-MEN10-001
 */
export function CheckboxField({ id, label, name, checked, onChange, errors, required = false, hint }: {
  readonly id: string;
  readonly label: string;
  readonly name: string;
  readonly checked: boolean;
  readonly onChange: (name: string, checked: boolean) => void;
  readonly errors: FieldErrors;
  readonly required?: boolean;
  /** Texto de apoyo FUERA de la etiqueta (p. ej. enlaces a los textos legales, 021 #149): un enlace dentro de la etiqueta competiría con la casilla. El input lo describe por `aria-describedby`. */
  readonly hint?: ReactNode;
}): JSX.Element {
  const error = errors[name];
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [hint === undefined ? null : hintId, error === undefined ? null : errorId].filter((x): x is string => x !== null).join(' ');
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="flex min-h-12 items-center gap-3 text-sm font-semibold text-slate-800">
        <input
          id={id}
          name={name}
          type="checkbox"
          checked={checked}
          required={required}
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={describedBy === '' ? undefined : describedBy}
          onChange={(e) => onChange(name, e.target.checked)}
          className="h-6 w-6 shrink-0 rounded border-border-strong accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
        />
        <span>
          {label}
          {required ? <span aria-hidden="true" className="text-danger"> *</span> : null}
        </span>
      </label>
      {hint === undefined ? null : (
        <p id={hintId} className="text-sm text-slate-800">
          {hint}
        </p>
      )}
      {error === undefined ? null : (
        <p id={errorId} role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Campo de contraseña con botón "Mostrar contraseña" (alterna `type`); el botón (nombre accesible visible
 * "Mostrar contraseña", estado en `aria-pressed`, sin `aria-label` para no duplicar el campo en `getByLabel`).
 *
 * @implements REQ-UI-005, REQ-UI-004
 */
export function PasswordField({ id, label, name, value, onChange, errors, required = false, autoComplete, auth, icon, placeholder, revealable = true, disabled = false, hint }: Omit<FieldProps, 'type' | 'step' | 'inputMode'>): JSX.Element {
  const [visible, setVisible] = useState(false);
  const error = errors[name];
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [hint === undefined ? null : hintId, error === undefined ? null : errorId].filter((x): x is string => x !== null).join(' ');
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className={auth === undefined ? 'text-sm font-semibold text-slate-800' : AUTH_LABEL}>
        {label}
        {required ? <span aria-hidden="true" className="text-danger"> *</span> : null}
      </label>
      <div className="flex flex-wrap gap-2">
        <div className="group relative min-w-0 flex-1 basis-56">
        {auth !== undefined && icon !== undefined ? <Icon name={icon} className={AUTH_ICON} /> : null}
        <input
          id={id}
          name={name}
          type={revealable && visible ? 'text' : 'password'}
          disabled={disabled}
          value={value}
          required={required}
          {...(autoComplete === undefined ? {} : { autoComplete })}
          {...(placeholder === undefined ? {} : { placeholder })}
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={describedBy === '' ? undefined : describedBy}
          onChange={(e) => onChange(name, e.target.value)}
          className={auth === undefined ? 'min-h-12 w-full min-w-0 rounded-2xl border border-border-strong bg-clay/50 px-4 py-3 text-text-primary placeholder:text-slate-500 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:opacity-60' : `${AUTH_INPUT[auth]} ${AUTH_FOCUS}`}
        />
        </div>
        {revealable ? (
        <button
          type="button"
          aria-pressed={visible}
          aria-controls={id}
          onClick={() => setVisible((v) => !v)}
          className="min-h-12 shrink-0 rounded-full border border-primary bg-white px-5 text-sm font-semibold text-primary shadow-sm hover:bg-meadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
        >
          Mostrar contraseña
        </button>
        ) : null}
      </div>
      {hint === undefined ? null : (
        <p id={hintId} className="text-sm text-text-muted">
          {hint}
        </p>
      )}
      {error === undefined ? null : (
        <p id={errorId} className="text-sm text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

interface SelectProps {
  readonly id: string;
  readonly label: string;
  readonly name: string;
  readonly value: string;
  readonly options: ReadonlyArray<{ readonly value: string; readonly label: string }>;
  readonly onChange: (name: string, value: string) => void;
  readonly errors: FieldErrors;
  /** Ayuda fija bajo el selector, asociada con `aria-describedby`. */
  readonly help?: ReactNode;
  /** Marcador deshabilitado de un select de alta (REQ-PAR17-005): se pinta como primera opción mientras el valor sea ''. */
  readonly placeholder?: string;
}

export function SelectField({ id, label, name, value, options, onChange, errors, help, placeholder }: SelectProps): JSX.Element {
  const error = errors[name];
  const errorId = `${id}-error`;
  const helpId = `${id}-help`;
  const describedBy = [help === undefined ? null : helpId, error === undefined ? null : errorId].filter((x) => x !== null).join(' ');
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-semibold text-slate-800">
        {label}
      </label>
      <select
        id={id}
        name={name}
        value={value}
        aria-invalid={error === undefined ? undefined : true}
        {...(describedBy === '' ? {} : { 'aria-describedby': describedBy })}
        onChange={(e) => onChange(name, e.target.value)}
        className="min-h-12 w-full rounded-2xl border border-border-strong bg-clay/50 px-4 py-3 text-text-primary placeholder:text-slate-500 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:opacity-60"
      >
        {placeholder !== undefined && value === '' ? (
          <option value="" disabled>
            {placeholder}
          </option>
        ) : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {help === undefined ? null : (
        <div id={helpId} className="text-sm text-text-muted">
          {help}
        </div>
      )}
      {error === undefined ? null : (
        <p id={errorId} className="text-sm text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

/** Mensaje de error general del formulario (catálogo), anunciado con `role="alert"`. */
export function FormError({ errors, message }: { readonly errors?: FieldErrors; readonly message?: string | null }): JSX.Element | null {
  const text = message ?? errors?.[FORM_ERROR_KEY] ?? null;
  if (text === null || text === undefined) return null;
  return (
    <StatusBubble variant="error">
      {text}
    </StatusBubble>
  );
}

/**
 * Escala de botones (020, T2738, AD-20-17): `md` = 48 px (estándar); `sm` = compacta (`text-sm`, `px-4`, `min-h-9` desde md) con alto mínimo de 44 px en móvil (`min-h-11`) para conservar el área táctil.
 * Exportada para que controles con estilo propio (p. ej. las acciones del encabezado de la ficha) compartan la misma escala.
 */
export const BUTTON_SIZE = {
  md: 'min-h-12 px-5 text-sm',
  sm: 'min-h-11 px-4 text-sm md:min-h-9',
} as const;
export type ButtonSize = keyof typeof BUTTON_SIZE;

export const Button = forwardRef<HTMLButtonElement, {
  readonly children: ReactNode;
  readonly type?: 'button' | 'submit';
  readonly onClick?: () => void;
  readonly variant?: 'primary' | 'secondary' | 'danger' | 'accent';
  /** Escala del botón (AD-20-17): `md` (por defecto) o `sm` compacta. */
  readonly size?: ButtonSize;
  readonly disabled?: boolean;
  /** Nombre accesible cuando el texto visible («Editar») no dice sobre qué registro actúa. */
  readonly ariaLabel?: string;
  /** Id del texto que explica por qué el botón está deshabilitado (WCAG 1.3.1, 3.3.2). */
  readonly describedBy?: string;
  /** Id estable para devolver el foco al disparador al cerrar un formulario inline (WCAG 2.4.3). */
  readonly id?: string;
}>(function Button({ children, type = 'button', onClick, variant = 'primary', size = 'md', disabled = false, ariaLabel, describedBy, id }, ref): JSX.Element {
  // Botones píldora de 48 px de alto (ui_blueprint §1.4). Contraste: blanco/midnight 17:1, blanco/forest 11:1; antes blanco/oliva 9.41:1, blanco/peligro 6.47:1, oliva/blanco 9.41:1.
  const styles = {
    // B1 (019, feedback de Neo): estándar único de botón = azul midnight en reposo, verde forest al pasar el cursor (el de «Entrar» y el de seleccionar archivo).
    primary: 'bg-midnight text-white shadow-lg shadow-midnight/10 hover:bg-forest',
    secondary: 'border border-primary bg-white text-primary shadow-sm hover:bg-meadow',
    danger: 'bg-danger text-white shadow-lg shadow-midnight/10 hover:bg-red-800',
    // Draft 3 (019): botón lime con texto forest, para tarjetas oscuras.
    accent: 'bg-lime text-forest shadow-lg shadow-lime/20 hover:bg-white',
  } as const;
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled}
      {...(id === undefined ? {} : { id })}
      {...(ariaLabel === undefined ? {} : { 'aria-label': ariaLabel })}
      {...(describedBy === undefined ? {} : { 'aria-describedby': describedBy })}
      {...(onClick === undefined ? {} : { onClick })}
      className={`${BUTTON_SIZE[size]} rounded-full font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none ${styles[variant]}`}
    >
      {children}
    </button>
  );
});
