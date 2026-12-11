/**
 * «Preferencias de correo» en Mi cuenta (Feature 023, Bloque F, R3, T3754; prototipo aprobado `claude/prototipos-023-r3/preferencias-correo.html`; contrato `notification-email-preferences` 0.1.0, D23-26, REQ-INV23-018).
 * Cinco temas (sin `ACTIVITY`), un interruptor por tema con guardado inmediato (`PUT` parcial) y reversión si falla. Con `emailStatus` distinto de `VERIFIED` los interruptores se ven pero NO se pueden cambiar y la pantalla
 * avisa por qué (sin «Reenviar confirmación» en 023, decisión 3b de Neo). Son correos ADICIONALES a los avisos dentro de la app (preferencias de 016 aparte). La vista es pura; el contenedor solo orquesta. Sin
 * `<form>`, sin listeners de foco/visibilidad ni temporizadores. Nunca muestra ni recibe correos.
 *
 * @implements REQ-INV23-018, EDGE-023-026
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createNotificationEmailPreferencesApi, type EmailStatus, type EmailTopic, type NotificationEmailPreferences, type NotificationEmailPreferencesApi } from '../notifications-api.ts';
import { Button } from './Field.tsx';
import { StatusBubble } from './StatusBubble.tsx';

export const EMAIL_PREF_INTRO = 'Son correos adicionales a los avisos dentro de la app. Apagar un tema no borra tus avisos: seguirás viéndolos en Tipi.';
export const EMAIL_PREF_LOAD_ERROR = 'No pudimos cargar tus preferencias de correo. No cambió nada.';
export const EMAIL_PREF_UNVERIFIED = 'Confirma tu correo para recibir correos. Mientras tanto no enviaremos ninguno, aunque un tema esté activado. Esto se gestiona desde tu cuenta.';
export const EMAIL_PREF_NO_EMAIL = 'No tienes un correo principal. Agrégalo en «Mi cuenta» para recibir correos de Tipi.';
export const EMAIL_PREF_FOOT = 'Los correos salen de Tipi <no-responder@tipi.pet>. Cada cambio se guarda al instante.';

export const EMAIL_TOPIC_ROWS: ReadonlyArray<{ readonly topic: EmailTopic; readonly label: string; readonly coverage: string; readonly defaultOn: boolean }> = [
  { topic: 'QR_CONTACT_LEFT', label: 'Alguien dejó un mensaje sobre tu mascota', coverage: 'Cuando alguien que escaneó el QR de tu mascota te deja un mensaje de contacto.', defaultOn: true },
  { topic: 'QR_SCANNED', label: 'Se escaneó el QR de tu mascota', coverage: 'Avisos de lectura del QR y de desactivación automática del QR.', defaultOn: false },
  { topic: 'ACTION_REQUIRED', label: 'Acciones que esperan tu respuesta', coverage: 'Invitaciones de copropietario u hogar, reclamos de chip y disputas.', defaultOn: false },
  { topic: 'HEALTH_REMINDERS', label: 'Recordatorios de salud', coverage: 'Vacunas y desparasitaciones próximas a vencer.', defaultOn: false },
  { topic: 'CAREGIVER', label: 'Cuidadores', coverage: 'Rutinas de cuidado atrasadas y enlaces de cuidador por vencer.', defaultOn: false },
];

export type TopicState = 'idle' | 'saving' | 'saved' | 'error';

const labelOf = (topic: EmailTopic): string => EMAIL_TOPIC_ROWS.find((row) => row.topic === topic)?.label ?? '';

/** Guarda UN tema (`PUT` parcial). Éxito = lo que devolvió el servidor; fallo = el valor confirmado anterior. */
export async function saveEmailTopic({ api, confirmed, topic, next }: { readonly api: NotificationEmailPreferencesApi; readonly confirmed: NotificationEmailPreferences; readonly topic: EmailTopic; readonly next: boolean }): Promise<{ readonly ok: boolean; readonly preferences: NotificationEmailPreferences }> {
  try {
    return { ok: true, preferences: await api.put({ [topic]: next }) };
  } catch {
    return { ok: false, preferences: confirmed };
  }
}

const CARD = 'grid scroll-mt-6 gap-4 rounded-panel border border-white/80 bg-white/70 p-card shadow-sm supports-[backdrop-filter]:backdrop-blur-md sm:p-10';
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const SWITCH_BASE = `inline-flex min-h-12 min-w-[5.5rem] items-center gap-2 rounded-full border-2 px-1 py-1 text-sm font-bold ${FOCUS_RING}`;

export interface NotificationEmailPreferencesViewProps {
  /** `null` = todavía no se conocen (cargando o `GET` fallido): no se pinta ningún interruptor ni se supone «activo». */
  readonly preferences: NotificationEmailPreferences | null;
  readonly loadFailed: boolean;
  readonly states: Readonly<Partial<Record<EmailTopic, TopicState>>>;
  readonly failedTopic: EmailTopic | null;
  readonly onToggle: (topic: EmailTopic, next: boolean) => void;
  readonly onRetry: () => void;
}

function StatusNotice({ status }: { readonly status: EmailStatus }): JSX.Element | null {
  if (status === 'VERIFIED') return null;
  return (
    <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-900">
      ⚠ {status === 'UNVERIFIED' ? EMAIL_PREF_UNVERIFIED : EMAIL_PREF_NO_EMAIL}{' '}
      {status === 'NO_PRIMARY_EMAIL' ? (
        <a href="/cuenta?tab=datos" className="inline-flex min-h-11 items-center underline">
          Ir a Mi cuenta
        </a>
      ) : null}
    </p>
  );
}

/** Presentación pura (render estático en las pruebas). */
export function NotificationEmailPreferencesView({ preferences, loadFailed, states, failedTopic, onToggle, onRetry }: NotificationEmailPreferencesViewProps): JSX.Element {
  const loading = preferences === null && !loadFailed;
  const blocked = preferences !== null && preferences.emailStatus !== 'VERIFIED';
  return (
    <section id="preferencias-correo" aria-labelledby="preferencias-correo-title" {...(loading ? { 'aria-busy': true } : {})} className={CARD}>
      <h2 id="preferencias-correo-title" tabIndex={-1} className={`scroll-mt-6 font-display text-2xl tracking-tight text-midnight ${FOCUS_RING}`}>
        Preferencias de correo
      </h2>
      <p className="max-w-prose text-sm text-slate-700">{EMAIL_PREF_INTRO}</p>
      {loading ? <p role="status" className="text-sm text-slate-700">Cargando tus preferencias de correo…</p> : null}
      {loadFailed ? (
        <div className="grid gap-2">
          <StatusBubble variant="error">{EMAIL_PREF_LOAD_ERROR}</StatusBubble>
          <div>
            <Button onClick={onRetry} variant="secondary">Reintentar</Button>
          </div>
        </div>
      ) : null}
      {preferences === null ? null : <StatusNotice status={preferences.emailStatus} />}
      {failedTopic === null ? null : (
        <p role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-800">
          No pudimos guardar «{labelOf(failedTopic)}». Se mantiene como estaba.
        </p>
      )}
      {preferences === null ? null : (
        <ul className="m-0 grid list-none gap-0 p-0">
          {EMAIL_TOPIC_ROWS.map(({ topic, label, coverage, defaultOn }) => {
            const on = preferences.topics[topic];
            const state = states[topic] ?? 'idle';
            const stateText = state === 'saving' ? 'Guardando…' : state === 'saved' ? '✓ Guardado' : state === 'error' ? '⚠ No se guardó. Reintenta.' : '';
            return (
              <li key={topic} className="flex min-w-0 items-start justify-between gap-3 border-t border-slate-200 py-4 first:border-t-0">
                <div className="min-w-0 flex-1">
                  <span id={`email-${topic}-l`} className="block text-base font-bold text-slate-900">{label}</span>
                  <span id={`email-${topic}-d`} className="mt-1 block text-sm text-slate-700">{coverage}</span>
                  {defaultOn ? <span className="mt-1.5 inline-block rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-800">Activado por defecto</span> : null}
                  <span id={`email-${topic}-st`} role="status" className={`mt-1.5 block min-h-5 text-xs font-semibold ${state === 'error' ? 'text-red-800' : 'text-emerald-900'}`}>{stateText}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-labelledby={`email-${topic}-l`}
                  aria-describedby={`email-${topic}-d email-${topic}-st`}
                  disabled={blocked}
                  onClick={() => onToggle(topic, !on)}
                  className={`${SWITCH_BASE} ${blocked ? 'cursor-not-allowed border-slate-400 bg-slate-100 text-slate-600' : on ? 'flex-row-reverse border-primary bg-meadow text-slate-900' : 'border-slate-600 bg-white text-slate-800'}`}
                >
                  <span aria-hidden="true" className={`grid h-8 w-8 place-items-center rounded-full text-white ${blocked ? 'bg-slate-500' : on ? 'bg-primary' : 'bg-slate-600'}`}>{on ? '✓' : '✕'}</span>
                  <span className="px-1">{on ? 'Sí' : 'No'}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-slate-700">{EMAIL_PREF_FOOT}</p>
    </section>
  );
}

/** Contenedor: carga con `GET` y guarda por tema con una sola petición por cambio; un fallo revierte al último estado confirmado. */
export function NotificationEmailPreferencesSection({ api: apiProp }: { readonly api?: NotificationEmailPreferencesApi }): JSX.Element {
  const api = useMemo(() => apiProp ?? createNotificationEmailPreferencesApi(), [apiProp]);
  const [shown, setShown] = useState<NotificationEmailPreferences | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [states, setStates] = useState<Partial<Record<EmailTopic, TopicState>>>({});
  const [failedTopic, setFailedTopic] = useState<EmailTopic | null>(null);
  const confirmed = useRef<NotificationEmailPreferences | null>(null);
  const alive = useRef(true);

  const load = useCallback(async (): Promise<void> => {
    setLoadFailed(false);
    try {
      const got = await api.get();
      if (!alive.current) return;
      confirmed.current = got;
      setShown(got);
    } catch {
      if (!alive.current) return;
      setLoadFailed(true);
    }
  }, [api]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  const onToggle = (topic: EmailTopic, next: boolean): void => {
    const base = confirmed.current;
    if (base === null || base.emailStatus !== 'VERIFIED') return;
    setFailedTopic(null);
    setShown({ ...base, topics: { ...base.topics, [topic]: next } });
    setStates((s) => ({ ...s, [topic]: 'saving' }));
    void saveEmailTopic({ api, confirmed: base, topic, next }).then((outcome) => {
      if (!alive.current) return;
      confirmed.current = outcome.preferences;
      setShown(outcome.preferences);
      setStates((s) => ({ ...s, [topic]: outcome.ok ? 'saved' : 'error' }));
      setFailedTopic(outcome.ok ? null : topic);
    });
  };

  return <NotificationEmailPreferencesView preferences={shown} loadFailed={loadFailed} states={states} failedTopic={failedTopic} onToggle={onToggle} onRetry={() => void load()} />;
}
