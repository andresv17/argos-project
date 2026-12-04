/**
 * Formulario de alta de un módulo de registros. Solo se monta si `canEdit` (REQ-UI-002). En «Parámetros», la categoría «Síntoma» añade
 * el tipo, la intensidad con su ayuda fija y la leyenda veterinaria (REQ-SIN-001, REQ-SIN-003); todo es presentación y el servidor valida.
 *
 * @implements REQ-UI-002, REQ-UI-004, REQ-SIN-001, REQ-SIN-003, INV-SIN-002, REQ-CAN-001, SC-005-012
 */
import { useId, useRef, useState } from 'react';
import { FormError, SelectField, TextField } from './Field.tsx';
import { FormActions, cancelForm } from './FormActions.tsx';
import { SymptomLegend } from './SymptomLegend.tsx';
import { TimeField } from './TimeField.tsx';
import { TimeZoneSelect } from './TimeZoneSelect.tsx';
import { browserTimeZone, isKnownTimeZone, SYMPTOM_TIME_ZONE_ACTIVE } from '../time-zone.ts';
import { initialRecordValues, type RecordModuleSpec } from '../records.ts';
import {
  NO_VOMIT_NOTICE,
  SEVERITY_LABEL,
  SYMPTOM_DESCRIPTION_PLACEHOLDER,
  SYMPTOM_FOOTER,
  SYMPTOM_LEVEL_HELP,
  SYMPTOM_SEVERITIES,
  SYMPTOM_TYPE_LABEL,
  hidesVomit,
  isSymptomType,
  symptomTypeOptions,
  syncSymptomTitle,
  clearAutoSymptomTitle,
} from '../symptoms.ts';
import type { FormBody } from '../validation.ts';
import { useContractForm } from '../use-contract-form.ts';
import type { Species } from '../view-model.ts';

/** Valores de un síntoma al elegir la categoría: primer tipo ofrecido para la especie, intensidad «Leve» y `title` con el rótulo del tipo. */
function symptomDefaults(species: Species, given: Readonly<Record<string, string>>): Record<string, string> {
  const type = given['symptomType'] ?? symptomTypeOptions(species)[0]!.value;
  const title = given['title'] ?? (isSymptomType(type) ? SYMPTOM_TYPE_LABEL[type] : '');
  return {
    symptomType: type,
    severity: given['severity'] ?? SYMPTOM_SEVERITIES[0]!,
    title,
  };
}

/** Al salir de la categoría «Síntoma», tipo, intensidad y hora se vacían para que no viajen en el cuerpo (el contrato exige hora `null` fuera de SYMPTOM). */
const NO_SYMPTOM_FIELDS: Readonly<Record<string, string>> = {
  symptomType: '',
  severity: '',
  occurredTime: '',
};

export function RecordForm({ spec, onSubmit, onCancel, species = 'CANINE', initial: givenWithZone = {}, mode = 'create' }: {
  readonly spec: RecordModuleSpec;
  readonly onSubmit: (body: FormBody) => Promise<void>;
  /** Solo en edición: cierra el formulario sin guardar ni pedir confirmación (REQ-CAN-001, D5-09). */
  readonly onCancel?: () => void;
  /** Especie de la mascota: decide si «Vómito» se ofrece en el tipo de síntoma (D-17 A). */
  readonly species?: Species;
  /** Valores iniciales que reemplazan a los de la primera opción de cada selector. */
  readonly initial?: Readonly<Record<string, string>>;
  /** `edit`: ids propios (`<módulo>-edit-<useId>`) para no repetir los del alta ni los de otra edición abierta (WCAG 1.3.1, 4.1.2). El alta conserva `<módulo>`. */
  readonly mode?: 'create' | 'edit';
}): JSX.Element {
  const uid = useId();
  const base = mode === 'edit' ? `${spec.id}-edit-${uid}` : spec.id;
  // 020 (T2801): la zona guardada del registro NO entra en los valores del formulario (el esquema es cerrado); solo inicializa el selector.
  const { occurredTimeZone: givenZone, ...given } = givenWithZone;
  const [saved, setSaved] = useState(false);
  // 020 (T2793/T2794): zona en que se anota la hora del síntoma; por defecto la del navegador (o la guardada del registro al editar).
  const [zone, setZone] = useState<string>(() => (isKnownTimeZone(givenZone) ? givenZone : browserTimeZone().zone));
  const isParameters = spec.id === 'customParameters';
  // 021 (T3049, DD-21-10): marca de edición manual del título; un título inicial (edición de un registro) se conserva siempre.
  const titleEdited = useRef((given['title'] ?? '') !== '');
  const initial = {
    ...initialRecordValues(spec),
    ...(isParameters && given['category'] === 'SYMPTOM' ? symptomDefaults(species, given) : {}),
    ...given,
  };
  const form = useContractForm({
    schema: spec.schema,
    initial,
    numeric: spec.numeric,
    resetOnSuccess: true,
    send: async (body) => {
      setSaved(false);
      // PATCH: omitir la hora = conservarla (AD-17-35). Si el registro tenía hora y ahora no hay (vaciada, o la categoría dejó de ser Síntoma) se envía `null` explícito para borrarla.
      const clearsTime = isParameters && mode === 'edit' && (given['occurredTime'] ?? '') !== '' && body['occurredTime'] === undefined;
      // 020 (T2801): la zona solo viaja con una hora y cuando la persistencia está activa; sin ella el cuerpo no cambia.
      const withZone = SYMPTOM_TIME_ZONE_ACTIVE && isParameters && typeof body['occurredTime'] === 'string' ? ({ ...body, occurredTimeZone: zone } as unknown as FormBody) : body;
      await onSubmit(clearsTime ? ({ ...withZone, occurredTime: null } as unknown as FormBody) : withZone);
      setSaved(true);
    },
  });
  const isSymptom = isParameters && form.values['category'] === 'SYMPTOM';
  const typeValue = form.values['symptomType'] ?? '';
  const type = isSymptomType(typeValue) ? typeValue : null;

  /** La categoría «Síntoma» precarga tipo, intensidad y título; salir de ella los vacía para que no viajen en el cuerpo. */
  const change = (name: string, value: string): void => {
    form.onChange(name, value);
    if (!isParameters) return;
    if (name === 'title') titleEdited.current = value !== '';
    if (name === 'category') {
      const typed = form.values['title'] ?? '';
      const leaving = form.values['category'] === 'SYMPTOM' && value !== 'SYMPTOM';
      const defaults = value === 'SYMPTOM' ? symptomDefaults(species, typed === '' ? {} : { title: typed }) : NO_SYMPTOM_FIELDS;
      for (const [key, next] of Object.entries(defaults)) form.onChange(key, next);
      if (leaving) form.onChange('title', clearAutoSymptomTitle(typed, titleEdited.current));
    }
    if (name === 'symptomType' && isSymptomType(value) && type !== null) form.onChange('title', syncSymptomTitle(type, value, form.values['title'] ?? ''));
  };

  return (
    <form noValidate aria-labelledby={`form-${base}-title`} onSubmit={(e) => void form.onSubmit(e)} className="mt-3 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2">
      <h3 id={`form-${base}-title`} className="text-base font-semibold sm:col-span-2">
        {spec.formTitle}
      </h3>
      {spec.fields.map((field) => [
        field.type === 'select' ? (
          <SelectField
            key={field.name}
            id={`${base}-${field.name}`}
            label={field.label}
            name={field.name}
            value={form.values[field.name] ?? ''}
            options={field.options ?? []}
            onChange={change}
            errors={form.errors}
            {...(field.placeholder === undefined ? {} : { placeholder: field.placeholder })}
          />
        ) : (
          <TextField
            key={field.name}
            id={`${base}-${field.name}`}
            label={field.label}
            name={field.name}
            type={field.type}
            required={field.required}
            {...(field.step === undefined ? {} : { step: field.step })}
            {...(field.inputMode === undefined ? {} : { inputMode: field.inputMode })}
            {...(isSymptom && field.name === 'description' ? { placeholder: SYMPTOM_DESCRIPTION_PLACEHOLDER } : {})}
            value={form.values[field.name] ?? ''}
            onChange={change}
            errors={form.errors}
          />
        ),
        isSymptom && field.name === 'category' ? (
          <div key="symptom-fields" className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
            {hidesVomit(species) ? <p className="text-sm text-text-muted sm:col-span-2">{NO_VOMIT_NOTICE}</p> : null}
            <SelectField
              id={`${base}-symptomType`}
              label="Tipo"
              name="symptomType"
              value={typeValue}
              options={symptomTypeOptions(species)}
              onChange={change}
              errors={form.errors}
            />
            <SelectField
              id={`${base}-severity`}
              label="Intensidad"
              name="severity"
              value={form.values['severity'] ?? ''}
              options={SYMPTOM_SEVERITIES.map((level) => ({ value: level, label: SEVERITY_LABEL[level] }))}
              onChange={change}
              errors={form.errors}
              help={
                <>
                  {type === null ? null : (
                    <ul className="grid gap-0.5">
                      {SYMPTOM_SEVERITIES.map((level) => (
                        <li key={level}>{`${SEVERITY_LABEL[level]}: ${SYMPTOM_LEVEL_HELP[type][level]}`}</li>
                      ))}
                    </ul>
                  )}
                  <p>{SYMPTOM_FOOTER}</p>
                </>
              }
            />
            <TimeField id={`${base}-occurredTime`} name="occurredTime" value={form.values['occurredTime'] ?? ''} onChange={change} errors={form.errors} timeZone={zone} />
            <TimeZoneSelect id={`${base}-occurredTimeZone`} label="Zona horaria de la hora" value={zone} onChange={setZone} />
          </div>
        ) : null,
      ])}
      {isSymptom ? (
        <div className="sm:col-span-2">
          <SymptomLegend />
        </div>
      ) : null}
      <div className="sm:col-span-2">
        <FormError errors={form.errors} message={form.message} />
      </div>
      <FormActions busy={form.busy} {...(onCancel === undefined ? {} : { onCancel: () => cancelForm(form.busy, onCancel) })}>
        {saved ? (
          <p role="status" className="rounded-2xl border border-emerald-700 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            Registro guardado.
          </p>
        ) : null}
      </FormActions>
    </form>
  );
}
