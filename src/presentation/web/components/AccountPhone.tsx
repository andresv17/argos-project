/** @implements REQ-QR15-001, SC-015-004 */
/**
 * Campo «Teléfono de contacto» de «Mi cuenta» (Feature 012, Bloque D, #32; T1676; REQ-QR12-001): E.164, opcional, con consentimiento aparte (se muestra en la ficha QR solo si el titular lo
 * marca por mascota). La validación y la normalización son del servidor (`ERR-QR12-PHONE-INVALID`, sin eco del valor); aquí no hay regex de negocio. El teléfono no se registra ni se repite en errores.
 *
 * @implements REQ-QR12-001, REQ-QR12-006
 */
import { useEffect, useMemo, useState } from 'react';
import { Button } from './Field.tsx';
import { EmergencyApiError, createEmergencyApi, emergencyProblemMessage, type AccountPhoneView, type EmergencyApi } from '../emergency-api.ts';
import { EMERGENCY_UI } from '../emergency-texts.ts';
import { OTHER_COUNTRY_ID, PHONE_COUNTRIES, composeE164, splitE164, type ComposeFailure } from '../phone-e164.ts';

export interface AccountPhoneViewProps {
  /** Texto del número: local (sin código) para un país de la lista, o completo con `+` en «Otro país». */
  readonly value: string;
  /** Id del país elegido (`phone-e164.ts`). */
  readonly country: string;
  readonly busy: boolean;
  readonly error: string | null;
  /** Error del propio campo (prefijo repetido, letras): `role="alert"` asociado al número con `aria-invalid`. */
  readonly fieldError?: string | null;
  readonly saved: string | null;
  readonly onValue: (value: string) => void;
  readonly onCountry: (countryId: string) => void;
  readonly onSave: () => void;
  /** El teléfono vigente NO llegó del servidor (campo ausente, distinto de `null`): no hay campo ni guardado, para no borrar lo que no se pudo leer. */
  readonly unavailable?: boolean;
}

const CONTROL = 'min-h-12 rounded-2xl border border-slate-400 bg-white px-3 text-base';

export function AccountPhoneSectionView({ value, country, busy, error, fieldError = null, saved, onValue, onCountry, onSave, unavailable = false }: AccountPhoneViewProps): JSX.Element {
  const other = country === OTHER_COUNTRY_ID;
  const describedBy = fieldError === null ? 'phone-help phone-national-help' : 'phone-help phone-national-help phone-field-error';
  return (
    <section aria-labelledby="phone-title" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 id="phone-title" className="text-lg font-semibold">
        {EMERGENCY_UI.accountPhoneTitle}
      </h2>
      {unavailable ? (
        <p role="status" className="max-w-prose rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-900">
          {EMERGENCY_UI.accountPhoneUnavailable}
        </p>
      ) : (
      <form
        noValidate
        aria-label="Teléfono de contacto"
        onSubmit={(event) => {
          event.preventDefault();
          onSave();
        }}
        className="grid gap-3"
      >
        <p id="phone-help" className="max-w-prose text-sm text-text-muted">
          {EMERGENCY_UI.accountPhoneHelp}
        </p>
        <fieldset className="grid gap-3 border-0 p-0 lg:grid-cols-[auto_minmax(0,1fr)]">
          <legend className="mb-1 text-sm font-medium text-slate-800">Teléfono (opcional)</legend>
          <div className="flex flex-col gap-1">
            <label htmlFor="account-phone-country" className="text-sm font-medium text-slate-800">
              País o región
            </label>
            <select id="account-phone-country" name="phoneCountry" autoComplete="tel-country-code" value={country} onChange={(e) => onCountry(e.target.value)} className={`${CONTROL} w-full lg:w-44`}>
              {PHONE_COUNTRIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="account-phone-national" className="text-sm font-medium text-slate-800">
              {other ? 'Número completo con +' : 'Número, sin el código de país'}
            </label>
            <input
              id="account-phone-national"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete={other ? 'tel' : 'tel-national'}
              placeholder={other ? '+49 30 1234567' : undefined}
              value={value}
              aria-describedby={describedBy}
              aria-invalid={fieldError === null ? undefined : true}
              onChange={(e) => onValue(e.target.value)}
              className={CONTROL}
            />
            <p id="phone-national-help" className="text-sm text-text-muted">
              {EMERGENCY_UI.accountPhoneNationalHelp}
            </p>
          </div>
        </fieldset>
        {fieldError === null ? null : (
          <p id="phone-field-error" role="alert" className="rounded-2xl border border-danger bg-red-50 px-4 py-3 text-sm text-red-900">
            {fieldError}
          </p>
        )}
        {error === null ? null : (
          <p role="alert" className="rounded-2xl border border-danger bg-red-50 px-4 py-3 text-sm text-red-900">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy}>
            Guardar
          </Button>
          <div role="status" className="min-h-6 text-sm text-emerald-900">
            {saved}
          </div>
        </div>
      </form>
      )}
    </section>
  );
}

/** Guarda SOLO si el teléfono vigente llegó del servidor (`loaded`): con el campo ausente no hay PUT (devuelve `null`). Un texto vacío con el dato cargado borra el teléfono (`null` explícito). */
export async function updatePhoneIfLoaded(api: Pick<EmergencyApi, 'updatePhone'>, loaded: boolean, value: string): Promise<AccountPhoneView | null> {
  return loaded ? api.updatePhone(value.trim() === '' ? null : value.trim()) : null;
}

/** Resultado de `refresh()` de la sesión (`session-core.ts`): `ok: false` conserva la sesión y no impide que el guardado cuente. */
export type PhoneRefresh = () => Promise<{ readonly ok: boolean }>;

/**
 * Guarda (o borra) el teléfono y espera `refresh()` de la sesión para que la ficha QR lo vea sin recargar (REQ-QR15-001). Devuelve el valor guardado y el mensaje; si `refresh()` falla o lanza,
 * el guardado sigue siendo válido y el mensaje explica qué hacer. Sin dato cargado no hay PUT ni refresh (`null`).
 */
export async function savePhone(
  api: Pick<EmergencyApi, 'updatePhone'>,
  loaded: boolean,
  e164: string,
  refresh?: PhoneRefresh,
): Promise<{ readonly phone: string | null; readonly message: string } | null> {
  const view = await updatePhoneIfLoaded(api, loaded, e164);
  if (view === null) return null;
  const base = view.phone === null ? EMERGENCY_UI.accountPhoneRemoved : EMERGENCY_UI.accountPhoneSaved;
  let refreshed = true;
  if (refresh !== undefined) {
    try {
      refreshed = (await refresh()).ok;
    } catch {
      refreshed = false;
    }
  }
  return { phone: view.phone, message: refreshed ? base : `${base} ${EMERGENCY_UI.accountPhoneRefreshFailed}` };
}

const FIELD_ERRORS: Record<ComposeFailure, string> = {
  'repeated-prefix': EMERGENCY_UI.accountPhoneRepeatedPrefix,
  'not-digits': EMERGENCY_UI.accountPhoneNotDigits,
  'missing-plus': EMERGENCY_UI.accountPhoneMissingPlus,
};

/** `initial` AUSENTE (`undefined`) = el servidor no entregó el teléfono: no se muestra campo ni se guarda nada; `null` explícito = sin teléfono (campo vacío y editable). Con valor, se descompone en país + número local. */
export function AccountPhoneSection({ initial, api, refresh }: { readonly initial?: string | null | undefined; readonly api?: EmergencyApi; readonly refresh?: PhoneRefresh | undefined }): JSX.Element {
  const client = useMemo(() => api ?? createEmergencyApi(), [api]);
  const loaded = initial !== undefined;
  const start = splitE164(initial);
  const [country, setCountry] = useState(start.countryId);
  const [value, setValue] = useState(start.national);
  useEffect(() => {
    if (initial === undefined) return;
    const parts = splitE164(initial);
    setCountry(parts.countryId);
    setValue(parts.national);
  }, [initial]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const save = async (): Promise<void> => {
    if (!loaded) return;
    const composed = composeE164(country, value);
    if (!composed.ok) {
      setFieldError(FIELD_ERRORS[composed.reason]);
      setSaved(null);
      return;
    }
    setBusy(true);
    setError(null);
    setFieldError(null);
    setSaved(null);
    try {
      const done = await savePhone(client, loaded, composed.e164 ?? '', refresh);
      if (done === null) return;
      const parts = splitE164(done.phone);
      setCountry(parts.countryId);
      setValue(parts.national);
      setSaved(done.message);
    } catch (e) {
      setError(emergencyProblemMessage(e instanceof EmergencyApiError ? e : new EmergencyApiError('ERR-INTERNAL-UNEXPECTED', 0)));
    } finally {
      setBusy(false);
    }
  };
  const edit = (next: () => void): void => {
    next();
    setSaved(null);
    setFieldError(null);
  };
  return (
    <AccountPhoneSectionView
      value={value}
      country={country}
      busy={busy}
      error={error}
      fieldError={fieldError}
      saved={saved}
      onValue={(v) => edit(() => setValue(v))}
      onCountry={(id) => edit(() => setCountry(id))}
      onSave={() => void save()}
      unavailable={!loaded}
    />
  );
}
