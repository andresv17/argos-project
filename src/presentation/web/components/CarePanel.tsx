/** @implements INV-CUI15-002, REQ-CLI20-007 */
/**
 * Pestaña «Modo cuidador» de la ficha (Feature 012, Bloque C, #26; T1656; REQ-CAR12-001, REQ-CAR12-003, REQ-CAR12-004, REQ-CAR12-005, REQ-CAR12-008). Tres bloques: (1) «Hoy» para todo el que puede ver
 * el cuidado: pendientes del día, instrucciones, registrar y revertir, conflicto visible, advertencia de doble toma y aviso de límites; (2) «Rutinas» y (3) «Niveles de cuidadores»
 * solo para titulares (propietario principal y co-propietario ACTIVE). La interfaz usa `access/me` para mostrar u ocultar acciones, pero el servidor decide en cada escritura; los códigos de error se
 * traducen a texto sin repetir datos del servidor. `VIEW_ONLY` no se presenta como «solo lectura» general (EDGE-012-049).
 */
import { useCallback, useMemo, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CareApiError,
  createCareApi,
  type CareApi,
  type CareKind,
  type CareRoutineView,
  type CareTodayView,
  type CaregiverAccessView,
  type CaregiverLevel,
  type CarePhotoApi,
  type DoseUnit,
  type MyCareAccessView,
  type RoutineInput,
} from '../care-api.ts';
import {
  CARE_ACCESS_INFOTIP,
  CARE_ACCESS_REQUIREMENT,
  CARE_ACCESS_SUBTITLE,
  CARE_ACCESS_TITLE,
  CARE_LEVEL_LINES,
  CARE_LIMITS_NOTICE,
  HCARE_NO_NEXT,
  CARE_NO_REMINDERS_NOTICE,
  HCARE_BLOCK_TODAY_TITLE,
  careBlockRoutinesLine,
  careBlockTodayLine,
  DOSE_DISCLAIMER,
  KIND_LABEL,
  LEVEL_LABEL,
  UNIT_LABEL,
  WEEKDAYS,
  doseText,
  groupByTime,
  levelDescription,
  nextCareOccurrence,
  nextRoutineText,
  parseTimes,
  routineLimitErrorText,
  routineQuota,
} from '../care-view.ts';
import { LiveRegions, OccurrenceCard, TEXTAREA_CLASS, focusId, messageOf, useCareActions } from './CareOccurrences.tsx';
import { useCarePhotoApi } from './CarePhoto.tsx';
import { createCareLinkApi, type CareLinkOptInView } from '../care-link-api.ts';
import { optInBadge, optInVersionedNotice } from '../care-link-view.ts';
import { browserRenewal } from '../browser-scheduler.ts';
import { useSession } from '../session.tsx';
import type { FieldErrors } from '../validation.ts';
import { Button, CheckboxField, TextField } from './Field.tsx';
import { CarePurpose } from './CarePurpose.tsx';
import { CARE_BLOCKS_GAP, CareBlock } from './CareBlock.tsx';
import { InfoTip } from './InfoTip.tsx';
import { RoutineHistoryBlock, useRoutineHistory } from './RoutineHistoryBlock.tsx';
import { CareLinksSection, focusOptIn, useCareLinkOptIns } from './CareLinksPanel.tsx';
import { StatusBubble } from './StatusBubble.tsx';

/** Campos del editor de rutinas que el servidor puede señalar (`field` del 422): el error llega al campo y el foco lo sigue. */
const ROUTINE_FIELD_ID: Readonly<Record<string, string>> = {
  title: 'care-title',
  doseAmount: 'care-dose',
  timesOfDay: 'care-times',
  startDate: 'care-start',
  endDate: 'care-end',
  confirmHighDose: 'care-confirm-dose',
};
/** Campos del formulario de niveles que el servidor puede señalar. */
const ACCESS_FIELD_ID: Readonly<Record<string, string>> = { userId: 'care-target', level: 'care-level', careUntil: 'care-until' };
/** Nombre del campo del servidor para cada campo del formulario de rutina. */
const SERVER_FIELD: Readonly<Record<string, string>> = { times: 'timesOfDay' };
/** Error de un campo suelto (selector) enlazado con `aria-describedby`. */
function FieldNote({ id, text }: { readonly id: string; readonly text: string | undefined }): JSX.Element | null {
  return text === undefined ? null : <p id={`${id}-error`} className="text-sm text-red-800">{text}</p>;
}
const SELECT_CLASS = 'min-h-12 w-full rounded-xl border border-border-strong bg-white px-3 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota';
/** «Próxima: …» del Modo cuidador: usa la fuente única `nextCareOccurrence` de `care-view.ts` (INV-CUI15-002); sin rutinas en 7 días, el estado vacío. */
export function NextRoutineLine({ routines, nowMs }: { readonly routines: readonly CareRoutineView[]; readonly nowMs: number }): JSX.Element {
  const next = nextCareOccurrence(routines, nowMs);
  return <p className="break-words text-sm text-slate-800">{next === null ? HCARE_NO_NEXT : nextRoutineText(next)}</p>;
}

/** Contador, aviso de cupo y nota de historial de las rutinas (REQ-CUI15-001): región `status` siempre montada (WCAG 4.1.3); el ámbar acompaña al texto, no lo sustituye. */
export function RoutineLimits({ routines, id }: { readonly routines: readonly CareRoutineView[]; readonly id?: string }): JSX.Element {
  const quota = routineQuota(routines);
  const warn = quota.active >= 18 || quota.historyWarning !== null;
  return (
    <div id={id} role="status" className="grid min-w-0 gap-1">
      <p className={`text-sm ${warn ? 'rounded-xl border border-amber-700 bg-amber-50 px-3 py-2 font-semibold text-amber-900' : 'text-slate-800'}`}>{quota.text}</p>
      {quota.historyWarning === null ? null : <p className="rounded-xl border border-amber-700 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">{quota.historyWarning}</p>}
      {quota.historyNote === null ? null : <p className="text-sm text-slate-700">{quota.historyNote}</p>}
    </div>
  );
}

/** «Hoy»: pendientes del día. */
function TodaySection({ api, photoApi, petId, petName, access, refreshKey, onDate }: { readonly api: CareApi; /** 023 Bloque I: cliente de fotos o `null` (sin foto). */ readonly photoApi: CarePhotoApi | null; readonly petId: string; readonly petName: string; readonly access: MyCareAccessView; readonly refreshKey: number; /** Fecha civil de hoy (Bogotá) al cargarla: alimenta la nota de hora de la finalidad y el historial. */ readonly onDate: (date: string) => void }): JSX.Element {
  const [today, setToday] = useState<CareTodayView | null>(null);
  const [routines, setRoutines] = useState<readonly CareRoutineView[] | null>(null);
  const load = useCallback(async (onError: (message: string) => void): Promise<void> => {
    try {
      setToday(await api.today(petId));
    } catch (e) {
      onError(messageOf(e));
    }
    try {
      // `today` del contrato no trae la próxima: el cuidador lee GET routines (permiso de lectura de rutinas) y se calcula con la fuente única.
      setRoutines(await api.listRoutines(petId, true));
    } catch {
      setRoutines(null); // sin la línea «Próxima»: los pendientes de hoy siguen funcionando
    }
  }, [api, petId]);
  const { error, setError, notice, busy, pending, setPending, actionError, onLog, onRevert, photoFailure, cardPhoto } = useCareActions(api, load, photoApi);
  useEffect(() => {
    void load(setError);
  }, [load, setError, refreshKey]);
  const todayDate = today === null ? null : today.date;
  useEffect(() => {
    if (todayDate !== null) onDate(todayDate);
  }, [todayDate, onDate]);

  const description = levelDescription(access);
  return (
    <CareBlock titleId={`care-today-${petId}`} title={HCARE_BLOCK_TODAY_TITLE} line={careBlockTodayLine(petName)}>
      {description === null ? null : <p className="text-sm text-slate-800">{description}</p>}
      <LiveRegions error={error} notice={notice} />
      {today === null ? (
        <p className="text-sm text-slate-700">Cargando pendientes…</p>
      ) : today.items.length === 0 ? (
        <>
          <p className="text-sm text-slate-700">No hay tareas de cuidado para hoy.</p>
          {routines === null ? null : <NextRoutineLine routines={routines} nowMs={browserRenewal.now()} />}
        </>
      ) : (
        <div className="grid min-w-0 gap-3">
          {groupByTime(today.items).map((group) => (
            <div key={group.time} className="grid min-w-0 gap-2">
              <h4 className="text-sm font-semibold tabular-nums text-slate-900">{group.time}</h4>
              <ul className="grid min-w-0 gap-2">
                {group.items.map((occ) => (
                  <OccurrenceCard key={`${occ.routineId}|${occ.occurrenceTime}`} occ={occ} access={access} busy={busy} pending={pending} onPending={setPending} onLog={(o, status, note, photo) => onLog(petId, o, status, note, photo)} onRevert={(o, reason) => onRevert(petId, o, reason)} photo={cardPhoto(photoFailure)} petId={petId} errorText={actionError !== null && actionError.key === `${occ.routineId}|${occ.occurrenceTime}` ? actionError.text : null} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </CareBlock>
  );
}

interface RoutineForm {
  readonly kind: CareKind;
  readonly title: string;
  readonly instructions: string;
  readonly doseAmount: string;
  readonly doseUnit: DoseUnit;
  readonly times: string;
  readonly days: readonly number[];
  readonly startDate: string;
  readonly endDate: string;
  readonly ongoing: boolean;
}
const EMPTY_FORM: RoutineForm = { kind: 'MEAL', title: '', instructions: '', doseAmount: '', doseUnit: 'MG', times: '', days: [1, 2, 3, 4, 5, 6, 7], startDate: '', endDate: '', ongoing: true };
const formOf = (r: CareRoutineView): RoutineForm => ({
  kind: r.kind,
  title: r.title,
  instructions: r.instructions,
  doseAmount: r.doseAmount === null ? '' : String(r.doseAmount),
  doseUnit: r.doseUnit ?? 'MG',
  times: r.timesOfDay.join(', '),
  days: r.daysOfWeek,
  startDate: r.startDate,
  endDate: r.endDate ?? '',
  ongoing: r.ongoing,
});

/** Editor de rutinas (solo titulares): crear, editar (la dosis, la unidad o el horario crean versión nueva) y desactivar. */
function RoutinesSection({ api, petId, petName, onChanged, optIns }: { readonly api: CareApi; readonly petId: string; readonly petName: string; readonly onChanged: () => void; readonly optIns: readonly CareLinkOptInView[] | null }): JSX.Element {
  const [routines, setRoutines] = useState<readonly CareRoutineView[] | null>(null);
  const [form, setForm] = useState<RoutineForm | null>(null);
  const [editing, setEditing] = useState<CareRoutineView | null>(null);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmOff, setConfirmOff] = useState<CareRoutineView | null>(null);
  const [offError, setOffError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  const load = useCallback(async (): Promise<void> => {
    try {
      setRoutines(await api.listRoutines(petId));
    } catch (e) {
      setError(messageOf(e));
    }
  }, [api, petId]);
  useEffect(() => {
    void load();
  }, [load]);

  // WCAG 2.4.3: al abrir el formulario el foco entra en su primer campo (el selector de tipo al crear, el nombre al editar).
  const formOpenKey = form === null ? null : editing === null ? 'new' : editing.id;
  useEffect(() => {
    if (formOpenKey !== null) focusId(formOpenKey === 'new' ? 'care-kind' : 'care-title');
  }, [formOpenKey]);
  // WCAG 3.3.1: ante un error de campo del servidor el foco va al campo afectado (la casilla de dosis alta aparece con el 422 y recibe el foco).
  useEffect(() => {
    const first = Object.keys(fieldErrors)[0];
    const id = first === undefined ? undefined : ROUTINE_FIELD_ID[first];
    if (id !== undefined) focusId(id);
  }, [fieldErrors]);
  useEffect(() => {
    if (confirmOff !== null) focusId(`care-off-${confirmOff.id}`);
  }, [confirmOff]);

  const close = (): void => {
    setFieldErrors({});
    setForm(null);
    setEditing(null);
    setNeedsConfirm(false);
    setConfirmed(false);
    headingRef.current?.focus();
  };
  const clearFieldError = (name: string): void =>
    setFieldErrors((current) => {
      if (!(name in current)) return current;
      const { [name]: _removed, ...rest } = current;
      return rest;
    });
  const set = <K extends keyof RoutineForm>(key: K, value: RoutineForm[K]): void => {
    clearFieldError(SERVER_FIELD[key] ?? key);
    setForm((f) => (f === null ? f : { ...f, [key]: value }));
  };

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (form === null) return;
    const isMed = form.kind === 'MEDICATION';
    const input: RoutineInput = {
      ...(editing === null ? { kind: form.kind } : { expectedVersion: editing.version }),
      title: form.title.trim(),
      instructions: form.instructions.trim(),
      doseAmount: isMed && form.doseAmount.trim() !== '' ? Number(form.doseAmount.replace(',', '.')) : null,
      doseUnit: isMed ? form.doseUnit : null,
      timesOfDay: parseTimes(form.times),
      daysOfWeek: form.days,
      startDate: form.startDate,
      endDate: form.ongoing || form.endDate === '' ? null : form.endDate,
      ongoing: form.ongoing,
      ...(confirmed ? { confirmHighDose: true } : {}),
    };
    setBusy(true);
    setError(null);
    setNotice(null);
    setFieldErrors({});
    try {
      if (editing === null) {
        await api.createRoutine(petId, input);
        setNotice('Rutina creada.');
      } else {
        const result = await api.updateRoutine(petId, editing.id, input);
        // MAG-E-01 (acta /sati §3.4): una versión nueva nace sin opt-in; si la anterior estaba visible en enlaces, se avisa.
        const wasInLinks = result.versioned && editing.kind === 'MEDICATION' && optIns?.some((o) => o.routineId === editing.id && o.enabled) === true;
        setNotice(result.versioned ? `Rutina actualizada. El cambio rige desde ahora: las tomas anteriores conservan la dosis que tenían.${wasInLinks ? ` ${optInVersionedNotice(editing.title)}` : ''}` : 'Rutina actualizada.');
      }
      close();
      onChanged();
    } catch (e) {
      const field = e instanceof CareApiError && e.code === 'ERR-SCHEMA-VALIDATION-FAILED' ? e.field : null;
      if (field !== null && field in ROUTINE_FIELD_ID) {
        // El error llega al campo afectado (aria-invalid + aria-describedby) y el formulario conserva lo escrito.
        if (field === 'confirmHighDose') setNeedsConfirm(true);
        setFieldErrors({ [field]: messageOf(e) });
      } else {
        if (e instanceof CareApiError && e.code === 'ERR-CAR12-ROUTINE-STALE') close();
        setError(e instanceof CareApiError && e.code === 'ERR-CAR12-ROUTINE-LIMIT' ? routineLimitErrorText(routineQuota(routines ?? []).active) : messageOf(e));
      }
    } finally {
      setBusy(false);
      await load();
    }
  };

  const deactivate = async (routine: CareRoutineView): Promise<void> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    setOffError(null);
    try {
      await api.deactivateRoutine(petId, routine.id, routine.version);
      setNotice(`Rutina «${routine.title}» desactivada. Las tomas anteriores se conservan en el registro.`);
      setConfirmOff(null);
      headingRef.current?.focus(); // la fila desaparece con su botón: el foco queda en el encabezado de la sección
      onChanged();
    } catch (e) {
      // El error aparece dentro de la confirmación, junto al botón que falló, y la confirmación sigue abierta.
      setOffError(messageOf(e));
    } finally {
      setBusy(false);
      await load();
    }
  };

  const errors: FieldErrors = fieldErrors;
  const quota = routineQuota(routines ?? []);
  const visible = (routines ?? []).filter((r) => r.active && r.effectiveTo === null);
  return (
    <CareBlock titleId={`care-routines-${petId}`} title="Rutinas de cuidado" line={careBlockRoutinesLine(petName)} headingRef={headingRef}>
      <LiveRegions error={form === null ? error : null} notice={notice} />
      {routines === null ? null : <RoutineLimits routines={routines} id={`care-limits-${petId}`} />}
      {routines === null ? (
        <p className="text-sm text-slate-700">Cargando rutinas…</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-slate-700">Todavía no hay rutinas. Crea la primera: una medicina, una comida o un paseo.</p>
      ) : (
        <ul className="grid min-w-0 gap-2">
          {visible.map((r) => (
            <li key={r.id} className="grid min-w-0 gap-2 rounded-xl border border-border-strong p-3">
              <p className="text-sm font-semibold text-slate-900">
                {`${KIND_LABEL[r.kind]}: ${r.title}`}
                {doseText(r.doseAmount, r.doseUnit) === null ? '' : ` · ${doseText(r.doseAmount, r.doseUnit)}`}
              </p>
              <p className="text-sm tabular-nums text-slate-800">{`${r.timesOfDay.join(', ')} · ${r.daysOfWeek.length === 7 ? 'todos los días' : r.daysOfWeek.map((d) => WEEKDAYS[d - 1]?.label.slice(0, 3)).join(', ')}`}</p>
              {r.kind !== 'MEDICATION' || optIns === null ? null : (
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900">{optInBadge(optIns.find((o) => o.routineId === r.id)?.enabled === true)}</p>
                  <Button variant="secondary" ariaLabel={`Cambiar si ${r.title} se muestra en enlaces temporales`} onClick={() => focusOptIn(r.id)}>Cambiar</Button>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" disabled={busy} ariaLabel={`Editar la rutina ${r.title}`} onClick={() => { setError(null); setNotice(null); setEditing(r); setForm(formOf(r)); setNeedsConfirm(false); setConfirmed(false); setFieldErrors({}); }}>
                  Editar
                </Button>
                <Button id={`care-off-btn-${r.id}`} variant="secondary" disabled={busy} ariaLabel={`Desactivar la rutina ${r.title}`} onClick={() => { setOffError(null); setConfirmOff(r); }}>
                  Desactivar
                </Button>
              </div>
              {confirmOff?.id === r.id ? (
                <div id={`care-off-${r.id}`} tabIndex={-1} role="group" aria-label={`Confirmar la desactivación de ${r.title}`} className="grid gap-2 rounded-xl border border-danger bg-red-50 p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
                  <p className="text-sm text-red-900">{`¿Desactivar «${r.title}»? Dejará de aparecer en los pendientes; los registros anteriores se conservan.`}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="danger" disabled={busy} onClick={() => void deactivate(r)}>Confirmar</Button>
                    <Button variant="secondary" onClick={() => { focusId(`care-off-btn-${r.id}`); setConfirmOff(null); setOffError(null); }}>Cancelar</Button>
                  </div>
                  <div role="alert">{offError === null ? null : <p className="text-sm font-semibold text-red-900">{offError}</p>}</div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {form === null ? (
        <div>
          <Button disabled={busy || routines === null || !quota.canCreate} describedBy={`care-limits-${petId}`} onClick={() => { setError(null); setNotice(null); setEditing(null); setForm(EMPTY_FORM); setNeedsConfirm(false); setConfirmed(false); setFieldErrors({}); }}>Nueva rutina</Button>
        </div>
      ) : (
        <form className="grid min-w-0 gap-3 rounded-xl border border-border-strong p-3" onSubmit={(e) => void submit(e)} aria-label={editing === null ? 'Nueva rutina' : `Editar ${editing.title}`}>
          {editing === null ? (
            <div className="flex flex-col gap-1">
              <label htmlFor="care-kind" className="text-sm font-medium text-slate-800">Tipo</label>
              <select id="care-kind" value={form.kind} onChange={(e) => set('kind', e.target.value as CareKind)} className={SELECT_CLASS}>
                {(Object.keys(KIND_LABEL) as CareKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
              </select>
            </div>
          ) : null}
          <TextField id="care-title" label="Nombre" name="title" value={form.title} onChange={(_n, v) => set('title', v)} errors={errors} required />
          <div className="flex flex-col gap-1">
            <label htmlFor="care-instructions" className="text-sm font-medium text-slate-800">Instrucciones (opcional)</label>
            <textarea id="care-instructions" value={form.instructions} maxLength={300} rows={3} onChange={(e) => set('instructions', e.target.value)} className={TEXTAREA_CLASS} />
          </div>
          {form.kind === 'MEDICATION' ? (
            <fieldset className="grid min-w-0 gap-2 rounded-xl border border-border-strong p-3">
              <legend className="px-1 text-sm font-semibold text-slate-900">Dosis</legend>
              <p id="care-dose-disclaimer" className="text-sm font-semibold text-slate-900">{DOSE_DISCLAIMER}</p>
              <TextField id="care-dose" label="Cantidad" name="doseAmount" value={form.doseAmount} onChange={(_n, v) => set('doseAmount', v)} errors={errors} inputMode="decimal" required />
              <div className="flex flex-col gap-1">
                <label htmlFor="care-unit" className="text-sm font-medium text-slate-800">Unidad</label>
                <select id="care-unit" value={form.doseUnit} aria-describedby="care-dose-disclaimer" onChange={(e) => set('doseUnit', e.target.value as DoseUnit)} className={SELECT_CLASS}>
                  {(Object.keys(UNIT_LABEL) as DoseUnit[]).map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}
                </select>
              </div>
              {needsConfirm ? (
                <CheckboxField id="care-confirm-dose" label="Confirmo que esta dosis es la indicada por mi veterinario" name="confirmHighDose" checked={confirmed} onChange={(_n, v) => { clearFieldError('confirmHighDose'); setConfirmed(v); }} errors={errors} required />
              ) : null}
            </fieldset>
          ) : null}
          <TextField id="care-times" label="Horas (separadas por coma, ej. 08:00, 20:00)" name="timesOfDay" value={form.times} onChange={(_n, v) => set('times', v)} errors={errors} required />
          <fieldset className="grid min-w-0 gap-1">
            <legend className="text-sm font-medium text-slate-800">Días</legend>
            <div className="flex flex-wrap gap-x-4">
              {WEEKDAYS.map((d) => (
                <CheckboxField key={d.n} id={`care-day-${d.n}`} label={d.label} name={`day${d.n}`} checked={form.days.includes(d.n)} onChange={(_n, v) => set('days', v ? [...form.days, d.n].sort() : form.days.filter((x) => x !== d.n))} errors={errors} />
              ))}
            </div>
          </fieldset>
          <TextField id="care-start" label="Desde" name="startDate" type="date" value={form.startDate} onChange={(_n, v) => set('startDate', v)} errors={errors} required />
          <CheckboxField id="care-ongoing" label="Sin fecha de fin (continua)" name="ongoing" checked={form.ongoing} onChange={(_n, v) => set('ongoing', v)} errors={errors} />
          {form.ongoing ? null : <TextField id="care-end" label="Hasta" name="endDate" type="date" value={form.endDate} onChange={(_n, v) => set('endDate', v)} errors={errors} required={form.kind === 'MEDICATION'} />}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>{editing === null ? 'Crear rutina' : 'Guardar cambios'}</Button>
            <Button variant="secondary" onClick={close}>Cancelar</Button>
          </div>
          {/* El error de guardado aparece junto al botón que lo provocó (WCAG 3.3.1, 4.1.3). */}
          <div role="alert">{error === null ? null : <p className="rounded-2xl border border-danger bg-red-50 px-4 py-3 text-sm text-red-900">{error}</p>}</div>
        </form>
      )}
    </CareBlock>
  );
}

interface Candidate {
  readonly userId: string;
  readonly username: string;
}

/** Niveles de cuidadores (solo titulares): conceder o cambiar el nivel por mascota y retirarlo. */
function AccessSection({ api, petId }: { readonly api: CareApi; readonly petId: string }): JSX.Element {
  const { api: client } = useSession();
  const [rows, setRows] = useState<readonly CaregiverAccessView[] | null>(null);
  const [candidates, setCandidates] = useState<readonly Candidate[]>([]);
  const [target, setTarget] = useState('');
  const [level, setLevel] = useState<CaregiverLevel>('VIEW_ONLY');
  const [until, setUntil] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    try {
      setRows(await api.listAccess(petId));
    } catch (e) {
      setError(messageOf(e));
    }
  }, [api, petId]);
  useEffect(() => {
    void load();
  }, [load]);

  // Candidatos: cuidadores ACTIVE de los hogares del usuario donde la mascota está asignada (el servidor revalida el destino).
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [households, assignments] = await Promise.all([client.GET('/households'), client.GET('/pets/{petId}/assignments', { params: { path: { petId } } })]);
        const assigned = new Set((assignments.data ?? []).map((a) => a.householdId));
        const found = new Map<string, Candidate>();
        for (const view of households.data ?? []) {
          if (!assigned.has(view.household.id)) continue;
          for (const m of view.members) if (m.membership.role === 'CAREGIVER' && m.membership.status === 'ACTIVE') found.set(m.membership.userId, { userId: m.membership.userId, username: m.membership.username });
        }
        if (alive) setCandidates([...found.values()].sort((a, b) => a.username.localeCompare(b.username)));
      } catch {
        // sin candidatos: la lista de niveles ya concedidos sigue funcionando
      }
    })();
    return () => {
      alive = false;
    };
  }, [client, petId]);

  useEffect(() => {
    const first = Object.keys(fieldErrors)[0];
    const id = first === undefined ? undefined : ACCESS_FIELD_ID[first];
    if (id !== undefined) focusId(id);
  }, [fieldErrors]);

  /** `fromForm`: el error de un campo llega al campo y el resto aparece dentro del formulario; el de una fila (retirar) queda arriba, junto a la lista. */
  const run = async (work: () => Promise<string>, fromForm = false): Promise<void> => {
    setBusy(true);
    setError(null);
    setFormError(null);
    setFieldErrors({});
    setNotice(null);
    try {
      setNotice(await work());
    } catch (e) {
      const field = fromForm && e instanceof CareApiError && e.code === 'ERR-SCHEMA-VALIDATION-FAILED' ? e.field : null;
      if (field !== null && field in ACCESS_FIELD_ID) setFieldErrors({ [field]: messageOf(e) });
      else if (fromForm) setFormError(messageOf(e));
      else setError(messageOf(e));
    } finally {
      setBusy(false);
      await load();
    }
  };

  const existing = rows?.find((r) => r.userId === target);
  return (
    <CareBlock titleId={`care-access-${petId}`} title={CARE_ACCESS_TITLE} line={CARE_ACCESS_SUBTITLE}>
      <ul className="grid min-w-0 gap-1 text-sm text-slate-800">
        {CARE_LEVEL_LINES.map((line) => <li key={line}>{line}</li>)}
      </ul>
      <LiveRegions error={error} notice={notice} />
      {rows === null ? (
        <p className="text-sm text-slate-700">Cargando permisos…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-700">Aún no elegiste qué puede hacer ningún cuidador: por ahora solo pueden ver.</p>
      ) : (
        <ul className="grid min-w-0 gap-2">
          {rows.map((r) => (
            <li key={r.userId} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border-strong p-3">
              <p className="text-sm text-slate-900">
                <span className="font-semibold">{`@${r.username}`}</span>
                {` · ${LEVEL_LABEL[r.level]}${r.careUntil === null ? '' : ` hasta el ${r.careUntil} (inclusive)`}${r.expired ? ' · vencido' : ''}`}
              </p>
              <Button variant="secondary" disabled={busy} ariaLabel={`Quitar la elección de @${r.username}`} onClick={() => void run(async () => { await api.removeAccess(petId, r.userId); return `Elección de @${r.username} quitada: ahora solo puede ver.`; })}>
                Quitar elección
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="grid min-w-0 gap-2 rounded-xl border border-border-strong p-3"
        aria-label="Elegir qué puede hacer un cuidador"
        onSubmit={(event) => {
          event.preventDefault();
          if (target === '') return;
          void run(async () => {
            await api.setAccess(petId, target, { level, careUntil: until === '' ? null : until, ...(existing === undefined ? {} : { expectedVersion: existing.version }) });
            return 'Elección guardada. Rige desde la siguiente petición del cuidador.';
          }, true);
        }}
      >
        {candidates.length === 0 && rows?.length === 0 ? <div className="flex min-w-0 items-start gap-2"><p className="min-w-0 text-sm text-slate-700">{CARE_ACCESS_REQUIREMENT}</p><InfoTip id={`care-access-tip-${petId}`} label="Cómo dar acceso a un cuidador">{CARE_ACCESS_INFOTIP}</InfoTip></div> : null}
        <div className="flex flex-col gap-1">
          <label htmlFor="care-target" className="text-sm font-medium text-slate-800">Cuidador</label>
          <select id="care-target" value={target} aria-invalid={fieldErrors['userId'] === undefined ? undefined : true} aria-describedby={fieldErrors['userId'] === undefined ? undefined : 'care-target-error'} onChange={(e) => { setTarget(e.target.value); setFieldErrors({}); }} className={SELECT_CLASS}>
            <option value="">Elige un cuidador</option>
            {[...candidates, ...(rows ?? []).filter((r) => !candidates.some((c) => c.userId === r.userId)).map((r) => ({ userId: r.userId, username: r.username }))].map((c) => (
              <option key={c.userId} value={c.userId}>{`@${c.username}`}</option>
            ))}
          </select>
          <FieldNote id="care-target" text={fieldErrors['userId']} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="care-level" className="text-sm font-medium text-slate-800">Qué puede hacer</label>
          <select id="care-level" value={level} aria-invalid={fieldErrors['level'] === undefined ? undefined : true} aria-describedby={fieldErrors['level'] === undefined ? undefined : 'care-level-error'} onChange={(e) => { setLevel(e.target.value as CaregiverLevel); setFieldErrors({}); }} className={SELECT_CLASS}>
            {(Object.keys(LEVEL_LABEL) as CaregiverLevel[]).map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
          </select>
          <FieldNote id="care-level" text={fieldErrors['level']} />
        </div>
        <TextField id="care-until" label="Vigente hasta (opcional, inclusive)" name="careUntil" type="date" value={until} onChange={(_n, v) => { setUntil(v); setFieldErrors({}); }} errors={fieldErrors} />
        <div>
          <Button type="submit" disabled={busy || target === ''}>Guardar elección</Button>
        </div>
        <div role="alert">{formError === null ? null : <p className="rounded-2xl border border-danger bg-red-50 px-4 py-3 text-sm text-red-900">{formError}</p>}</div>
      </form>
    </CareBlock>
  );
}

/** Pestaña «Modo cuidador» de una mascota. */
export function CarePanel({ petId, petName, photoApi: photoApiProp }: { readonly petId: string; readonly petName: string; /** 023 Bloque I: cliente de fotos inyectado (pruebas); sin el, solo con el interruptor de la interfaz encendido (apagado por defecto). */ readonly photoApi?: CarePhotoApi | null }): JSX.Element {
  const api = useMemo(() => createCareApi(), []);
  const photoApi = useCarePhotoApi(photoApiProp);
  const linkApi = useMemo(() => createCareLinkApi(), []);
  const [access, setAccess] = useState<MyCareAccessView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let alive = true;
    api
      .myAccess(petId)
      .then((view) => {
        if (alive) setAccess(view);
      })
      .catch((e: unknown) => {
        if (alive) setError(messageOf(e));
      });
    return () => {
      alive = false;
    };
  }, [api, petId]);

  const isTitular = access?.canManageRoutines === true;
  const { optIns, reload: reloadOptIns } = useCareLinkOptIns(linkApi, petId, isTitular, refreshKey);
  // J5 (T2470): fecha civil de hoy (la entrega TodaySection) para la nota de hora de la finalidad y para el historial; el aviso de «Más tomas» va a una región de estado propia.
  const [todayDate, setTodayDate] = useState<string | null>(null);
  const [historyNotice, setHistoryNotice] = useState<string | null>(null);
  const routineHistory = useRoutineHistory(api, [petId], todayDate, setHistoryNotice, () => petName);
  const resetHistory = routineHistory.reset;
  const firstKey = useRef(true);
  useEffect(() => {
    // Un cambio de rutinas (crear, editar, desactivar) vuelve a leer el historial si está abierto.
    if (firstKey.current) firstKey.current = false;
    else resetHistory();
  }, [refreshKey, resetHistory]);

  return (
    <section aria-labelledby={`care-title-${petId}`} className={`grid min-w-0 ${CARE_BLOCKS_GAP}`}>
      <h2 id={`care-title-${petId}`} className="text-lg font-semibold text-slate-900">{`Modo cuidador de ${petName}`}</h2>
      {error === null ? null : <StatusBubble variant="error">{error}</StatusBubble>}
      {access === null ? (
        error === null ? <p className="text-sm text-slate-700">Cargando…</p> : null
      ) : !access.canViewRoutines ? (
        <p className="text-sm text-slate-800">No tienes acceso al Modo cuidador de esta mascota. Pídele al propietario que revise tu acceso.</p>
      ) : (
        <>
          <CarePurpose audience={access.canManageRoutines ? 'OWNER' : 'CAREGIVER'} idPrefix={`care-${petId}`}>
            <p>{`${CARE_LIMITS_NOTICE}.`}</p>
            <p>{CARE_NO_REMINDERS_NOTICE}</p>
          </CarePurpose>
          <TodaySection api={api} photoApi={photoApi} petId={petId} petName={petName} access={access} refreshKey={refreshKey} onDate={setTodayDate} />
          <RoutineHistoryBlock idPrefix={`care-history-${petId}`} groups={[{ petId, petName }]} history={routineHistory.history} onToggleHistory={routineHistory.onToggleHistory} onToggleSeries={routineHistory.onToggleSeries} onRetryHistory={routineHistory.onRetryHistory} onMoreHistory={routineHistory.onMoreHistory} photoApi={photoApi} />
          {/* T2818 (REQ-CLI20-007): sin mensaje, las regiones vivas quedan fuera del flujo (`sr-only`) para no añadir huecos entre tarjetas (cada hijo de la rejilla suma un `gap`). */}
          <div className={historyNotice === null ? 'sr-only' : 'grid min-w-0'}>
            <LiveRegions error={null} notice={historyNotice} />
          </div>
          {access.canManageRoutines ? (
            <>
              <RoutinesSection api={api} petId={petId} petName={petName} onChanged={() => setRefreshKey((k) => k + 1)} optIns={optIns} />
              <AccessSection api={api} petId={petId} />
              <CareLinksSection api={linkApi} careApi={api} petId={petId} petName={petName} optIns={optIns} onOptInsChanged={reloadOptIns} refreshKey={refreshKey} />
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
