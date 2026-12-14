/**
 * «Notificaciones» en Mi cuenta (Feature 016, Bloque E, T2254, GH #96; acta `sati-016-bloqueE-2026-11-30.md`): tres casillas nativas (Modo cuidador, Actividad de co-propietarios y Tipi, Salud y QR) con guardado
 * optimista y reversión, y «Acción requerida» como texto «Siempre activa» (grupo con `aria-describedby`, sin control ni `disabled`: `INV-NOT16-005`). La vista (`NotificationPreferencesView`) es pura; el
 * guardado (`savePreferenceChange`) es una función pura con la API inyectada; el contenedor solo orquesta. Sin `<form>` ni «Guardar», sin listeners de foco/visibilidad (`INV-AUTH2-002`), sin
 * temporizadores. El `PUT` lleva SIEMPRE las tres claves y omite `actionRequired`. Los controles no se deshabilitan al guardar (perderían el foco del teclado): la sección marca `aria-busy`.
 *
 * @implements REQ-PRE16-001, REQ-PRE16-002, REQ-PRE16-004, NFR-016-001, INV-NOT16-005, EDGE-016-024
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NotificationApiError, createNotificationPreferencesApi, type NotificationPreferences, type NotificationPreferencesUpdate } from '../notifications-api.ts';
import { Button } from './Field.tsx';
import { StatusBubble } from './StatusBubble.tsx';
import { HOUSEHOLD_PHRASE as HP } from '../terms.ts';

export type PreferenceKey = 'caregiver' | 'activity' | 'healthQr';
export type PreferenceValues = NotificationPreferencesUpdate;
export interface PreferencesApiLike {
  get(): Promise<NotificationPreferences>;
  put(update: NotificationPreferencesUpdate): Promise<NotificationPreferences>;
}
export interface PreferenceStatus {
  readonly kind: 'saved' | 'error';
  readonly text: string;
}

export const PREF_SAVE_ERROR = 'No se pudo guardar. Tu ajuste anterior sigue activo.';
export const PREF_RATE_LIMITED_SUFFIX = 'Espera un momento y vuelve a intentarlo.';
export const PREF_LOAD_ERROR = 'No pudimos cargar tus ajustes de avisos. No cambió nada.';

const ROWS: ReadonlyArray<{ readonly key: PreferenceKey; readonly label: string; readonly description: string }> = [
  {
    key: 'caregiver',
    label: 'Modo cuidador',
    description: 'Avisos cuando alguien registra o deshace una toma o una rutina de tus mascotas, cuando una rutina se pasa de hora y cuando se usa o está por vencer un enlace de cuidador temporal.',
  },
  {
    key: 'activity',
    label: `Actividad de co-propietarios y ${HP.del}`,
    description: `Avisos de lo que hacen otras personas: registros nuevos en tus mascotas, fotos en el álbum, cambios en la escena ${HP.del}, invitaciones aceptadas, personas que salen y decisiones sobre tus solicitudes.`,
  },
  {
    key: 'healthQr',
    label: 'Salud y QR',
    description: 'Avisos de vacunas y desparasitaciones que se acercan, y del código QR de emergencia: cuando alguien lo escanea o se desactiva solo.',
  },
];

const INTRO = 'Elige qué avisos informativos quieres recibir. Si apagas uno, dejas de recibir los avisos nuevos de ese tipo. Los que ya llegaron se conservan y, al volver a activarlo, no se recuperan los que pasaron mientras estuvo apagado.';
const ACTION_EXPLANATION = 'Son los avisos que esperan una respuesta tuya, como una invitación o una aprobación. No se pueden apagar para que no se te pase ninguna.';

const CARD = 'grid scroll-mt-6 lg:scroll-mt-24 gap-4 rounded-panel border border-white/80 bg-white/70 p-card shadow-sm supports-[backdrop-filter]:backdrop-blur-md sm:p-10';
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

export type SaveOutcome =
  | { readonly ok: true; readonly preferences: PreferenceValues; readonly message: string }
  | { readonly ok: false; readonly preferences: PreferenceValues; readonly message: string };

const valuesOf = (p: PreferenceValues): PreferenceValues => ({ caregiver: p.caregiver, activity: p.activity, healthQr: p.healthQr });

/**
 * Guarda UN cambio sobre el último estado confirmado: `PUT` con las tres claves (sin `actionRequired`). Éxito = lo que el servidor devolvió y «{Categoría}: guardado.»; cualquier fallo (red, 4xx, 5xx, 429)
 * revierte al estado confirmado con el mensaje exacto (el `429` añade «Espera un momento…»); nunca repite datos del servidor.
 */
export async function savePreferenceChange({ api, confirmed, key, next }: { readonly api: PreferencesApiLike; readonly confirmed: PreferenceValues; readonly key: PreferenceKey; readonly next: boolean }): Promise<SaveOutcome> {
  const wanted: PreferenceValues = { ...valuesOf(confirmed), [key]: next };
  try {
    const saved = await api.put(wanted);
    const label = ROWS.find((row) => row.key === key)?.label ?? '';
    return { ok: true, preferences: valuesOf(saved), message: `${label}: guardado.` };
  } catch (error) {
    const limited = error instanceof NotificationApiError && error.status === 429;
    return { ok: false, preferences: valuesOf(confirmed), message: limited ? `${PREF_SAVE_ERROR} ${PREF_RATE_LIMITED_SUFFIX}` : PREF_SAVE_ERROR };
  }
}

export interface NotificationPreferencesViewProps {
  /** `null` = todavía no se conocen (cargando o `GET` fallido): no se pinta ninguna casilla ni se supone «activo». */
  readonly preferences: PreferenceValues | null;
  readonly loadFailed: boolean;
  readonly saving: boolean;
  readonly status: PreferenceStatus | null;
  readonly onToggle: (key: PreferenceKey, checked: boolean) => void;
  readonly onRetry: () => void;
}

/** Presentación pura (render estático en las pruebas). */
export function NotificationPreferencesView({ preferences, loadFailed, saving, status, onToggle, onRetry }: NotificationPreferencesViewProps): JSX.Element {
  const loading = preferences === null && !loadFailed;
  return (
    <section id="notificaciones" aria-labelledby="notificaciones-title" {...(loading ? { 'aria-busy': true } : {})} className={CARD}>
      <h2 id="notificaciones-title" tabIndex={-1} className={`scroll-mt-6 lg:scroll-mt-24 font-display text-2xl tracking-tight text-midnight ${FOCUS_RING}`}>
        Notificaciones
      </h2>
      <p className="max-w-prose text-sm text-slate-700">{INTRO}</p>
      {loading ? <p className="text-sm text-slate-700">Cargando tus ajustes…</p> : null}
      {loadFailed ? (
        <div className="grid gap-2">
          <StatusBubble variant="error">{PREF_LOAD_ERROR}</StatusBubble>
          <div>
            <Button onClick={onRetry} variant="secondary">Reintentar</Button>
          </div>
        </div>
      ) : null}
      {preferences === null ? null : (
        <fieldset {...(saving ? { 'aria-busy': true } : {})} className="m-0 grid min-w-0 gap-3 border-0 p-0">
          <legend className="mb-1 text-sm font-semibold text-slate-900">Avisos que puedes elegir</legend>
          {ROWS.map(({ key, label, description }) => (
            <div key={key} className="min-w-0 rounded-xl border border-border-strong p-3">
              <label htmlFor={`pref-${key}`} className="flex min-h-12 w-full cursor-pointer items-start gap-3 break-words text-sm font-medium text-slate-900">
                <input
                  id={`pref-${key}`}
                  name={key}
                  type="checkbox"
                  checked={preferences[key]}
                  aria-describedby={`pref-${key}-desc`}
                  onChange={(event) => onToggle(key, event.target.checked)}
                  className={`mt-3 h-6 w-6 shrink-0 rounded border-border-strong accent-primary ${FOCUS_RING}`}
                />
                <span className="min-w-0 self-center">{label}</span>
              </label>
              <p id={`pref-${key}-desc`} className="max-w-prose pl-9 text-sm text-slate-700">{description}</p>
            </div>
          ))}
        </fieldset>
      )}
      <p
        id="notificaciones-status"
        role="status"
        className={status === null ? 'min-h-6' : status.kind === 'saved' ? 'rounded-2xl border border-emerald-700 bg-emerald-50 px-4 py-3 text-sm text-emerald-900' : 'rounded-2xl border border-danger bg-red-50 px-4 py-3 text-sm text-red-900'}
      >
        {status === null ? '' : status.text}
      </p>
      <div role="group" aria-labelledby="pref-action-title" aria-describedby="pref-action-desc" className="grid min-w-0 gap-1 rounded-xl border border-border-strong bg-slate-50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <p id="pref-action-title" className="text-sm font-medium text-slate-900">Acción requerida</p>
          <span className="inline-flex items-center gap-1 rounded-full bg-meadow px-3 py-1 text-sm font-semibold text-primary">
            <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 8.5l3.2 3L13 4.5" />
            </svg>
            Siempre activa
          </span>
        </div>
        <p id="pref-action-desc" className="max-w-prose text-sm text-slate-700">{ACTION_EXPLANATION}</p>
      </div>
    </section>
  );
}

/** Contenedor: carga con `GET`, guardado optimista con una sola petición en vuelo (los cambios rápidos se encolan y se envían en orden; un fallo descarta la cola y revierte). */
export function NotificationPreferences({ api: apiProp, onSettled }: { readonly api?: PreferencesApiLike; readonly onSettled?: () => void }): JSX.Element {
  const api = useMemo(() => apiProp ?? createNotificationPreferencesApi(), [apiProp]);
  const [shown, setShown] = useState<PreferenceValues | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<PreferenceStatus | null>(null);
  const confirmed = useRef<PreferenceValues | null>(null);
  const queue = useRef<Array<{ key: PreferenceKey; next: boolean }>>([]);
  const running = useRef(false);
  const alive = useRef(true);
  const settled = useRef(onSettled);
  settled.current = onSettled;

  const load = useCallback(async (): Promise<void> => {
    setLoadFailed(false);
    try {
      const got = await api.get();
      if (!alive.current) return;
      confirmed.current = valuesOf(got);
      setShown(valuesOf(got));
    } catch {
      if (!alive.current) return;
      setLoadFailed(true);
    }
    settled.current?.();
  }, [api]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  const drain = async (): Promise<void> => {
    running.current = true;
    setSaving(true);
    for (let change = queue.current.shift(); change !== undefined && confirmed.current !== null; change = queue.current.shift()) {
      const outcome = await savePreferenceChange({ api, confirmed: confirmed.current, key: change.key, next: change.next });
      if (!alive.current) return;
      if (outcome.ok) {
        confirmed.current = outcome.preferences;
        if (queue.current.length === 0) setShown(outcome.preferences);
        setStatus({ kind: 'saved', text: outcome.message });
      } else {
        queue.current = [];
        confirmed.current = outcome.preferences;
        setShown(outcome.preferences);
        setStatus({ kind: 'error', text: outcome.message });
      }
    }
    running.current = false;
    setSaving(false);
  };

  const onToggle = (key: PreferenceKey, checked: boolean): void => {
    setShown((current) => (current === null ? current : { ...current, [key]: checked }));
    setStatus(null);
    queue.current.push({ key, next: checked });
    if (!running.current) void drain();
  };

  return <NotificationPreferencesView preferences={shown} loadFailed={loadFailed} saving={saving} status={status} onToggle={onToggle} onRetry={() => void load()} />;
}
