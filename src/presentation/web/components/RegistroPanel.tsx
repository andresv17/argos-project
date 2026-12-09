/**
 * Sección «Registro» de la ficha (Feature 014, Bloque B, `[GH:#92]`): subnavegación de 7 entradas (`tablist` «Tipo de registro», roving tabindex) con el contenido de cada módulo
 * movido sin cambios desde `PetDashboard` (`RecordForm`, `details` de alta, `ModuleContent`, `mediaSlot`). Regla D2: el `open` del bloque de alta es estado del dashboard (`frozenOpen`).
 *
 * @implements REQ-REG14-002, REQ-REG14-003, REQ-REG14-004, REQ-REG14-005, REQ-UI-002, REQ-UI-003, REQ-UI-004, REQ-PES7-002, REQ-BOR-002, STATE-ALERT-001
 */
import { useRef, type KeyboardEvent, type MutableRefObject, type ReactNode } from 'react';
import { AlertBadge } from './AlertBadge.tsx';
import { RecordForm } from './RecordForm.tsx';
import { SymptomLegend } from './SymptomLegend.tsx';
import { WeightChart, WeightTable } from './WeightChart.tsx';
import { browserTimeZone, convertWallTime } from '../time-zone.ts';
import { symptomSummary, type SymptomSeverity, type SymptomType } from '../symptoms.ts';
import type { FormBody } from '../validation.ts';
import { OPTION_B_MODULES, RECORD_MODULES, RECORD_SUMMARY, RECORD_WRITE_PERMISSION, showsBareForm, showsFormOpenByDefault, type RecordModule } from '../records.ts';
import { canSeeAlerts, nextFocusIndex, type CustomParameterView, type PetDashboardView } from '../view-model.ts';
import { visibleSubTabs, type RecordSubTab, type SectionFlags } from '../pet-sections.ts';

const CATEGORY_LABEL = Object.fromEntries(
  (RECORD_MODULES.find((m) => m.id === 'customParameters')?.fields.find((f) => f.name === 'category')?.options ?? []).map((o) => [o.value, o.label]),
);
const DEWORMING_LABEL: Readonly<Record<'INTERNAL' | 'EXTERNAL', string>> = { INTERNAL: 'Interna', EXTERNAL: 'Externa' };
export const RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 focus-visible:ring-offset-white';

/** Tipo e intensidad de un síntoma como texto neutro: mismo estilo con cualquier intensidad (INV-SIN-002). */
function SymptomSummary({ record }: { readonly record: { readonly category: string; readonly symptomType?: SymptomType | null; readonly severity?: SymptomSeverity | null } }): JSX.Element | null {
  const summary = symptomSummary(record);
  return summary === null ? null : <p className="text-sm text-text-muted">{summary}</p>;
}

function Empty({ canWrite }: { readonly canWrite: boolean }): JSX.Element {
  return (
    <div className="text-sm text-slate-800">
      <p className="font-semibold">Sin registros.</p>
      {canWrite ? <p className="text-text-muted">Registra el primero con el formulario de arriba.</p> : null}
    </div>
  );
}

function ItemList({ children }: { readonly children: ReactNode }): JSX.Element {
  return <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">{children}</ul>;
}

/** Acciones de edición y borrado de un registro vigente; los reemplazados (SUPERSEDED) se listan sin ellas (REQ-BOR-002). */
/** `editOnly` (T2812, REQ-CLI20-001): los registros reemplazados se editan pero no se eliminan. */
export type ActionsFor = (module: RecordModule, record: object, options?: { readonly editOnly?: boolean }) => ReactNode;

type Vaccination = PetDashboardView['vaccinations'][number];
type Deworming = PetDashboardView['dewormings'][number];

function VaccinationItems({ items, actions, editOnly = false, showAlerts = true }: { readonly items: readonly Vaccination[]; readonly actions?: ActionsFor; readonly editOnly?: boolean; /** T2721: sin READ_ALERTS no hay semáforo (ni «Sin próxima fecha»). */ readonly showAlerts?: boolean }): JSX.Element {
  return (
    <ItemList>
      {items.map(({ record, alert }) => (
        <li key={record.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
          <span className="text-sm tabular-nums">
            <strong>{record.vaccineName}</strong> · aplicada {record.appliedAt}{record.nextBoosterAt === null ? '' : ` · refuerzo ${record.nextBoosterAt}`}
          </span>
          {showAlerts ? <AlertBadge alert={alert} /> : null}
          {actions?.('vaccinations', record, editOnly ? { editOnly: true } : undefined)}
        </li>
      ))}
    </ItemList>
  );
}

function DewormingItems({ items, actions, editOnly = false, showAlerts = true }: { readonly items: readonly Deworming[]; readonly actions?: ActionsFor; readonly editOnly?: boolean; readonly showAlerts?: boolean }): JSX.Element {
  return (
    <ItemList>
      {items.map(({ record, alert }) => (
        <li key={record.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
          <span className="text-sm tabular-nums">
            <strong>{record.productBrand}</strong> ({DEWORMING_LABEL[record.dewormingType]}) · aplicada {record.appliedAt} · próxima {record.nextSuggestedDoseAt}
          </span>
          {showAlerts ? <AlertBadge alert={alert} /> : null}
          {actions?.('dewormings', record, editOnly ? { editOnly: true } : undefined)}
        </li>
      ))}
    </ItemList>
  );
}

/** Acordeón de registros reemplazados (editables, sin eliminar; T2812): el semáforo dice «Reemplazada por registro posterior». */
function Superseded({ children, count }: { readonly children: ReactNode; readonly count: number }): JSX.Element | null {
  if (count === 0) return null;
  return (
    <details className="mt-3 rounded-2xl border border-slate-200 bg-white p-3">
      <summary className={`min-h-12 cursor-pointer rounded-full px-2 py-3 text-sm font-semibold text-primary ${RING}`}>{`Registros anteriores (${count})`}</summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

function ModuleContent({ module, dashboard, canWrite, actions }: { readonly module: RecordModule; readonly dashboard: PetDashboardView; readonly canWrite: boolean; readonly actions?: ActionsFor }): JSX.Element {
  switch (module) {
    case 'weights':
      return (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <WeightChart entries={dashboard.weights} />
          {dashboard.weights.length === 0 ? null : <WeightTable entries={dashboard.weights} {...(actions === undefined ? {} : { actionsFor: (entry) => actions('weights', entry.record) })} />}
        </div>
      );
    case 'measurements':
      return dashboard.bodyMeasurements.length === 0 ? (
        <Empty canWrite={canWrite} />
      ) : (
        <div role="region" aria-label="Medidas corporales (desplazable)" tabIndex={0} className={`overflow-x-auto rounded-xl ${RING}`}>
          <table className="min-w-full text-left text-sm tabular-nums">
            <caption className="sr-only">Medidas corporales</caption>
            <thead>
              <tr className="border-b border-slate-400">
                <th scope="col" className="px-2 py-1 font-semibold">Fecha</th>
                <th scope="col" className="px-2 py-1 font-semibold">Cuello</th>
                <th scope="col" className="px-2 py-1 font-semibold">Pecho</th>
                <th scope="col" className="px-2 py-1 font-semibold">Lomo</th>
                <th scope="col" className="px-2 py-1 font-semibold">Cintura</th>
                {actions === undefined ? null : <th scope="col" className="px-2 py-1 font-semibold">Acciones</th>}
              </tr>
            </thead>
            <tbody>
              {dashboard.bodyMeasurements.map((m) => (
                <tr key={m.id} className="border-b border-slate-200">
                  <td className="px-2 py-1">{m.recordedAt}</td>
                  <td className="whitespace-nowrap px-2 py-1">{m.neckCm.toFixed(2)} cm</td>
                  <td className="whitespace-nowrap px-2 py-1">{m.chestCm.toFixed(2)} cm</td>
                  <td className="whitespace-nowrap px-2 py-1">{m.backLengthCm.toFixed(2)} cm</td>
                  <td className="whitespace-nowrap px-2 py-1">{m.waistCm.toFixed(2)} cm</td>
                  {actions === undefined ? null : <td className="px-2 py-1">{actions('measurements', m)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'vaccinations':
      return (
        <>
          {dashboard.vaccinations.length === 0 ? <Empty canWrite={canWrite} /> : <VaccinationItems items={dashboard.vaccinations} showAlerts={canSeeAlerts(dashboard.myRole)} {...(actions === undefined ? {} : { actions })} />}
          <Superseded count={dashboard.supersededVaccinations.length}>
            <VaccinationItems items={dashboard.supersededVaccinations} showAlerts={canSeeAlerts(dashboard.myRole)} editOnly {...(actions === undefined ? {} : { actions })} />
          </Superseded>
        </>
      );
    case 'dewormings':
      return (
        <>
          {dashboard.dewormings.length === 0 ? <Empty canWrite={canWrite} /> : <DewormingItems items={dashboard.dewormings} showAlerts={canSeeAlerts(dashboard.myRole)} {...(actions === undefined ? {} : { actions })} />}
          <Superseded count={dashboard.supersededDewormings.length}>
            <DewormingItems items={dashboard.supersededDewormings} showAlerts={canSeeAlerts(dashboard.myRole)} editOnly {...(actions === undefined ? {} : { actions })} />
          </Superseded>
        </>
      );
    case 'visits':
      return dashboard.medicalVisits.length === 0 ? (
        <Empty canWrite={canWrite} />
      ) : (
        <ItemList>
          {dashboard.medicalVisits.map((v) => (
            <li key={v.id} className="p-3">
              <p className="text-sm tabular-nums">
                <strong>{v.visitDate}</strong> · {v.reason} · {v.clinicOrVet}
              </p>
              <p className="text-sm text-text-muted">
                Diagnóstico: {v.diagnosis}. Tratamiento: {v.treatment}.
              </p>
              {actions?.('visits', v)}
            </li>
          ))}
        </ItemList>
      );
    case 'customParameters': {
      const parameters = dashboard.customParameters as readonly CustomParameterView[];
      return parameters.length === 0 ? (
        <Empty canWrite={canWrite} />
      ) : (
        <>
          <ItemList>
            {parameters.map((c) => (
              <li key={c.id} className="p-3">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="rounded-full bg-pastel-mint px-2 text-xs font-semibold text-emerald-900">{CATEGORY_LABEL[c.category] ?? c.category}</span>
                  <strong>{c.title}</strong>
                  <span className="tabular-nums text-text-muted">
                    {c.recordedAt}
                    {c.category === 'SYMPTOM' && typeof c.occurredTime === 'string' && c.occurredTime !== '' ? (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="sr-only">a las </span>
                        {symptomClock(c)}
                      </>
                    ) : null}
                  </span>
                </p>
                <SymptomSummary record={c} />
                <p className="text-sm text-text-muted">{c.description}</p>
                {actions?.('customParameters', c)}
              </li>
            ))}
          </ItemList>
          {parameters.some((c) => c.category === 'SYMPTOM') ? <SymptomLegend /> : null}
        </>
      );
    }
  }
}

/** Subnavegación y subpanel de «Registro». El bloque de formulario y `ModuleContent` es el de `PetDashboard` antes de 014, movido sin cambios. */
/** 020 (T2793): la hora del síntoma se muestra en la zona del navegador; solo se convierte si el registro trae su zona (los previos conservan la hora de pared tal cual). */
function symptomClock(c: CustomParameterView): string {
  const time = c.occurredTime ?? '';
  const zone = c.occurredTimeZone ?? null;
  if (zone === null) return time;
  const shown = convertWallTime(c.recordedAt, time, zone, browserTimeZone().zone);
  return shown.date === c.recordedAt ? shown.time : `${shown.time} (${shown.date})`;
}

export function RegistroPanel({ dashboard, sub, flags, onSubChange, onAddRecord, recordActions, mediaSlot, assistantSlot, frozenOpen, rerender, readOnly = false }: {
  readonly dashboard: PetDashboardView;
  readonly sub: RecordSubTab;
  readonly flags: SectionFlags;
  readonly onSubChange: (sub: RecordSubTab) => void;
  readonly onAddRecord: (module: RecordModule, body: FormBody) => Promise<void>;
  readonly recordActions: ActionsFor | undefined;
  readonly mediaSlot: ReactNode;
  /** 022 (T3270): contenido de la pestaña «Asistente»; ausente = sin pestaña. */
  readonly assistantSlot?: ReactNode;
  readonly frozenOpen: MutableRefObject<Partial<Record<RecordModule, boolean>>>;
  readonly rerender: () => void;
  /** Modo consulta del titular (014, Bloque D): sin formularios de alta; se suma a `permissions`, nunca los amplía. */
  readonly readOnly?: boolean;
}): JSX.Element {
  const { profile, permissions } = dashboard;
  const subRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const subs = visibleSubTabs(flags);
  const activeSpec = RECORD_MODULES.find((m) => m.id === sub) ?? null;
  const canWrite = activeSpec === null || readOnly ? false : permissions[RECORD_WRITE_PERMISSION[activeSpec.id]];
  const recordCounts = {
    weights: dashboard.weights,
    measurements: dashboard.bodyMeasurements,
    vaccinations: dashboard.vaccinations,
    dewormings: dashboard.dewormings,
    visits: dashboard.medicalVisits,
    customParameters: dashboard.customParameters,
  };
  const records: readonly unknown[] = activeSpec === null ? [] : recordCounts[activeSpec.id];
  // D2: se fija al montar el panel del módulo y no se recalcula; solo lo cambia el usuario. Opción B (`[GH:#14]`): en sus cuatro módulos el formulario sin registros va descubierto
  // (sin `<details>`), así que el `<details>` que aparece con el primer registro nace plegado; en Consultas y Parámetros el `<details>` nace abierto si no hay registros.
  if (activeSpec !== null) frozenOpen.current[activeSpec.id] ??= !OPTION_B_MODULES.includes(activeSpec.id) && showsFormOpenByDefault(activeSpec.id, records, canWrite);
  const formOpen = activeSpec !== null && frozenOpen.current[activeSpec.id] === true;
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const next = nextFocusIndex(event.key, index, subs.length);
    if (next === null) return;
    event.preventDefault();
    subRefs.current[next]?.focus();
    const tab = subs[next];
    if (tab !== undefined) onSubChange(tab.id);
  };
  return (
    <>
      <div role="tablist" aria-label="Tipo de registro" className="flex flex-wrap gap-1 border-b border-slate-200 p-1">
        {subs.map((tab, index) => {
          const selected = tab.id === sub;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                subRefs.current[index] = el;
              }}
              id={`module-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`module-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onSubChange(tab.id)}
              onKeyDown={(e) => onKeyDown(e, index)}
              className={`min-h-11 rounded-lg px-3 text-sm ${RING} ${selected ? 'border-b-2 border-primary bg-white font-semibold text-primary' : 'font-medium text-text-muted hover:bg-white'}`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {readOnly ? <p className="text-sm text-slate-800">Para agregar o corregir registros, usa Gestionar en Mis mascotas.</p> : null}
      <div id={`module-panel-${sub}`} role="tabpanel" aria-labelledby={`module-tab-${sub}`} tabIndex={0} className={`grid min-w-0 gap-3 rounded-2xl ${RING}`}>
        {activeSpec === null ? (
          sub === 'assistant' ? assistantSlot : mediaSlot
        ) : (
          <>
            {showsBareForm(activeSpec.id, records, canWrite) ? (
              <RecordForm key={`${profile.id}-${activeSpec.id}`} spec={activeSpec} species={profile.species} onSubmit={(body) => onAddRecord(activeSpec.id, body)} />
            ) : canWrite ? (
              <details
                open={formOpen}
                onToggle={(e) => {
                  const open = (e.currentTarget as HTMLDetailsElement).open;
                  if (frozenOpen.current[activeSpec.id] !== open) {
                    frozenOpen.current[activeSpec.id] = open;
                    rerender();
                  }
                }}
              >
                <summary className={`inline-flex min-h-12 cursor-pointer items-center rounded-full bg-midnight px-5 text-sm font-semibold text-white hover:bg-forest ${RING}`}>{RECORD_SUMMARY[activeSpec.id]}</summary>
                <RecordForm key={`${profile.id}-${activeSpec.id}`} spec={activeSpec} species={profile.species} onSubmit={(body) => onAddRecord(activeSpec.id, body)} />
              </details>
            ) : null}
            <ModuleContent module={activeSpec.id} dashboard={dashboard} canWrite={canWrite} {...(recordActions === undefined ? {} : { actions: recordActions })} />
          </>
        )}
      </div>
    </>
  );
}
