/**
 * Vista del resumen clínico de solo lectura (S5 de `/sati`, T775, T777, T779; REQ-SUM-004, REQ-SUM-005, REQ-SUM-007, REQ-SUM-008, REQ-VET-009; SC-005-031, SC-005-032,
 * SC-005-035, SC-005-047; T1535: REQ-VET11-001, REQ-VET11-002, REQ-VET11-003): UNA pieza con dos puertas, la página pública `/shared/{token}` (`mode = PUBLIC`) y la vista previa autenticada del propietario
 * (`mode = PREVIEW`, D5-15). Cero formularios y cero campos editables: el único control es «Imprimir / Guardar como PDF». Cada módulo siempre aparece (vacío dice
 * «Sin registros.»). Sin gráficos, `<iframe>`, scripts ni recursos de terceros (CSP `default-src 'none'`, `style-src 'self'`): no hay estilos en línea. Informe: una tarjeta por mascota con su
 * `<h2>`; la ÚNICA imagen posible es el avatar de la mascota en el encabezado de su sección (D11-09 = A, ENM-005-3.5.0), que el contenedor pide a la ruta dedicada del enlace
 * mediante `avatarHref`; sin esa función (vista previa) o sin imagen no se emite `<img>`; si la carga falla, la imagen se retira sin dejar hueco.
 * El nombre original del archivo (`fileLabels`) es contenido del cuidador SIN verificar: se muestra SIEMPRE como nodo de texto (React lo escapa), con `translate="no"`,
 * nunca en el título ni en la URL, y se oculta en papel. El resumen no trae interpretación automática (REQ-SUM-008).
 *
 * `SharedSummaryDocument` es presentacional; el contenedor que pide los datos es `SharedPage`/`SummaryPreviewPage`.
 *
 * @implements REQ-VET11-001, REQ-VET11-002, REQ-VET11-003, INV-VET11-001, REQ-SUM-004, REQ-SUM-005, REQ-SUM-007, REQ-SUM-008, REQ-VET-009, INV-005-009, SC-005-031, SC-005-032, SC-005-035, SC-005-047
 */
import { useState } from 'react';
import { BRAND_NAME } from '../brand.ts';
import { NEUTRAL_SCOPE_LABEL, type ClinicalPetView, type ShareScopeName, type SharedSummaryViewModel } from '../share-api.ts';
import { SEVERITY_LABEL, SYMPTOM_TYPE_LABEL } from '../symptoms.ts';
import { decimalEs, DEWORMING_TYPE_LABEL, formatCalendarDate, formatUtcStamp, labelOf, PARAMETER_CATEGORY_LABEL, SEX_LABEL, SPECIES_LABEL } from '../share-view.ts';
import { HOUSEHOLD_PHRASE as HP } from '../terms.ts';

export type { SharedSummaryViewModel };
export { formatUtcStamp };

export interface SharedSummaryDocumentProps {
  readonly view: SharedSummaryViewModel;
  readonly mode: 'PUBLIC' | 'PREVIEW';
  /** Ruta de descarga de un archivo clínico (solo la página pública; la vista previa no descarga). */
  readonly downloadHref: ((fileId: string) => string) | null;
  readonly onPrint: () => void;
  /** URL del avatar de la mascota en la posición `petIndex` (ruta dedicada del enlace); ausente o `null` = sin imagen (vista previa, mascota sin foto). */
  readonly avatarHref?: ((petIndex: number) => string | null) | null;
}

/** Avatar de la mascota (80 px, encabezado de su sección); sin `srcset`, sin credenciales cruzadas ni referente; si falla la carga se retira. */
function PetAvatar({ href, name }: { readonly href: string; readonly name: string }): JSX.Element | null {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <img
      src={href}
      alt={`Foto de perfil de ${name}`}
      width={80}
      height={80}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="h-20 w-20 shrink-0 rounded-3xl border border-slate-200 object-cover"
    />
  );
}

const NONE = <p className="text-sm text-slate-700">Sin registros.</p>;
// Draft 7 (019 feedback E1): tarjetas con borde fino y esquinas amplias; títulos de sección con glifo terracota decorativo.
const ROW = 'grid min-w-0 gap-1 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-900 break-inside-avoid print:rounded-none print:border-x-0 print:border-t-0 print:px-0 print:py-2';
const H3 = 'flex items-center gap-2 font-display text-xl text-midnight break-after-avoid print:border-b print:border-slate-300 print:pb-1';
const SECTION = 'grid min-w-0 content-start gap-4';
const LABEL = 'text-xs font-semibold text-slate-600';

/** Glifo decorativo de título (máscara terracota sobre el SVG local). */
function Glyph({ name }: { readonly name: string }): JSX.Element {
  return <span aria-hidden="true" className={`mask-icon mi-${name} print-hide h-5 w-5 shrink-0`} />;
}

const extra = (label: string, value: string | null): JSX.Element | null =>
  value === null || value === '' ? null : (
    <span className="min-w-0 break-words text-slate-800">
      {label}: {value}
    </span>
  );

function Rows({ children }: { readonly children: JSX.Element[] }): JSX.Element {
  return children.length === 0 ? NONE : <ul className="grid min-w-0 gap-3 print:gap-0">{children}</ul>;
}

const sizeText = (bytes: number): string => (bytes < 1024 ? `${bytes} B` : bytes < 1_048_576 ? `${decimalEs(Math.round(bytes / 102.4) / 10)} KB` : `${decimalEs(Math.round(bytes / 104_857.6) / 10)} MB`);

function PetSection({
  pet,
  index,
  props,
  names,
  boxed,
}: {
  readonly pet: ClinicalPetView;
  readonly index: number;
  readonly props: SharedSummaryDocumentProps;
  readonly names: ReadonlyMap<string, string>;
  readonly boxed: boolean;
}): JSX.Element {
  const { profile } = pet;
  const disclosure = props.view.summary.disclosure;
  const avatar = props.avatarHref == null ? null : props.avatarHref(index);
  const lastWeight = pet.weights.reduce<(typeof pet.weights)[number] | null>((acc, w) => (acc === null || w.recordedAt > acc.recordedAt ? w : acc), null);
  const allergies = pet.otherParameters.filter((p) => p.category === 'ALLERGY');
  const others = pet.otherParameters.filter((p) => p.category !== 'ALLERGY');
  const field = (label: string, value: string): JSX.Element => (
    <div key={label} className="min-w-0">
      <dt className={`${LABEL} mb-1`}>{label}</dt>
      <dd className="min-w-0 break-words font-semibold text-midnight">{value}</dd>
    </div>
  );
  return (
    <section
      id={`pet-${index + 1}`}
      aria-labelledby={`pet-${index + 1}-title`}
      className={`grid min-w-0 gap-10 ${boxed ? 'rounded-3xl border border-slate-100 p-6 sm:p-8 print:rounded-none print:border-0 print:p-0' : ''} ${index === 0 ? '' : 'pet-break'}`}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-4 break-after-avoid">
        {avatar === null ? null : <PetAvatar href={avatar} name={profile.name} />}
        <h2 id={`pet-${index + 1}-title`} className="min-w-0 break-words font-display text-3xl tracking-tight text-midnight">
          {profile.name}
        </h2>
      </div>

      <div className={SECTION}>
        <h3 id={`pet-${index + 1}-general`} className={H3}>
          <Glyph name="info" />
          Información general
        </h3>
        <dl className="grid min-w-0 grid-cols-2 gap-x-6 gap-y-6 text-sm text-slate-900 md:grid-cols-4">
          {field('Especie', profile.species === 'OTHER' && profile.speciesOther !== null ? profile.speciesOther : (SPECIES_LABEL[profile.species] ?? profile.species))}
          {field('Raza', profile.breed)}
          {field('Sexo', SEX_LABEL[profile.sex] ?? profile.sex)}
          {lastWeight === null ? null : field('Peso', `${decimalEs(lastWeight.weightKg)} kg`)}
          {field('Nacimiento', `${formatCalendarDate(profile.birthDate)}${profile.birthDateIsEstimate ? ' (estimada)' : ''}`)}
          {field('Edad', `${profile.age.years} años y ${profile.age.months} meses al ${formatCalendarDate(props.view.summary.generatedAt)}`)}
          {profile.lifeStatus === 'DECEASED' ? field('Estado', disclosure.deceasedAtIncluded === true && typeof profile.deceasedAt === 'string' ? `Fallecido el ${formatCalendarDate(profile.deceasedAt)}` : 'Fallecido') : null}
        </dl>
      </div>

      <div className="grid min-w-0 gap-10 md:grid-cols-2 md:gap-12">
        <div className={SECTION}>
          <h3 id={`pet-${index + 1}-alerts`} className={H3}>
            <Glyph name="alert-circle" />
            Alergias
          </h3>
          {allergies.length === 0 ? (
            <p className="text-sm text-slate-700">Sin alergias registradas.</p>
          ) : (
            <ul className="grid min-w-0 gap-3 print:gap-0">
              {allergies.map((p, i) => (
                <li key={`al-${i}`} className="grid min-w-0 gap-1 rounded-xl bg-red-50 p-3 text-sm text-red-900 break-inside-avoid print:rounded-none print:bg-white print:px-0 print:text-slate-900">
                  <span className="font-semibold">{`${formatCalendarDate(p.recordedAt)} · ${p.title}`}</span>
                  {extra('Descripción', p.description)}
                  {extra('Notas', p.notes)}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={SECTION}>
          <h3 id={`pet-${index + 1}-chip`} className={H3}>
            <Glyph name="cpu" />
            Microchip e identificación
          </h3>
          <div className="min-w-0 rounded-2xl border border-slate-100 bg-slate-50 p-6 print:rounded-none print:border-x-0 print:bg-white print:px-0">
            <p className={`${LABEL} mb-2`}>Microchip</p>
            {disclosure.microchipIncluded && profile.microchipId !== undefined ? (
              <p className="break-all font-mono text-lg font-semibold tracking-wider text-midnight">{profile.microchipId}</p>
            ) : (
              <p className="text-sm text-slate-800">Microchip no compartido por el cuidador</p>
            )}
          </div>
        </div>
      </div>

      <div className={SECTION}>
        <h3 className={H3}>
          <Glyph name="scale" />
          Peso
        </h3>
        <Rows>
          {pet.weights.map((w, i) => (
            <li key={`w-${i}`} className={ROW}>
              <span className="font-semibold tabular-nums">{`${formatCalendarDate(w.recordedAt)} · ${decimalEs(w.weightKg)} kg`}</span>
              {extra('Notas', w.notes)}
            </li>
          ))}
        </Rows>
      </div>

      <div className={SECTION}>
        <h3 className={H3}>
          <Glyph name="ruler" />
          Medidas
        </h3>
        <Rows>
          {pet.bodyMeasurements.map((m, i) => (
            <li key={`m-${i}`} className={ROW}>
              <span className="font-semibold tabular-nums">{formatCalendarDate(m.recordedAt)}</span>
              <span className="tabular-nums">{`Cuello ${decimalEs(m.neckCm)} cm · Pecho ${decimalEs(m.chestCm)} cm · Largo de espalda ${decimalEs(m.backLengthCm)} cm · Cintura ${decimalEs(m.waistCm)} cm`}</span>
              {extra('Notas', m.notes)}
            </li>
          ))}
        </Rows>
      </div>

      <div className={SECTION}>
        <h3 className={H3}>
          <Glyph name="syringe" />
          Vacunas
        </h3>
        <Rows>
          {pet.vaccinations.map((v, i) => (
            <li key={`v-${i}`} className={ROW}>
              <span className="font-semibold">{`${v.vaccineName} · aplicada el ${formatCalendarDate(v.appliedAt)}`}</span>
              {v.nextBoosterAt === null ? null : <span className="tabular-nums">{`Próximo refuerzo: ${formatCalendarDate(v.nextBoosterAt)}`}</span>}
              {extra('Lote o clínica', v.batchOrClinic)}
              {extra('Veterinario', v.veterinarianName)}
              {extra('Notas', v.notes)}
            </li>
          ))}
        </Rows>
      </div>

      <div className={SECTION}>
        <h3 className={H3}>
          <Glyph name="pill" />
          Desparasitaciones
        </h3>
        <Rows>
          {pet.dewormings.map((d, i) => (
            <li key={`d-${i}`} className={ROW}>
              <span className="font-semibold">{`${d.productBrand} (${DEWORMING_TYPE_LABEL[d.dewormingType]}) · aplicada el ${formatCalendarDate(d.appliedAt)}`}</span>
              {d.nextSuggestedDoseAt === null ? null : <span className="tabular-nums">{`Próxima dosis sugerida: ${formatCalendarDate(d.nextSuggestedDoseAt)}`}</span>}
              {extra('Lote o clínica', d.batchOrClinic)}
              {extra('Veterinario', d.veterinarianName)}
              {extra('Notas', d.notes)}
            </li>
          ))}
        </Rows>
      </div>

      <div className={SECTION}>
        <h3 className={H3}>
          <Glyph name="stethoscope" />
          Consultas
        </h3>
        <Rows>
          {pet.medicalVisits.map((v, i) => (
            <li key={`c-${i}`} className={ROW}>
              <span className="font-semibold tabular-nums">{`${formatCalendarDate(v.visitDate)} · ${v.reason}`}</span>
              {extra('Diagnóstico', v.diagnosis)}
              {extra('Tratamiento', v.treatment)}
              {extra('Clínica o veterinario', v.clinicOrVet)}
              {extra('Observaciones', v.observations)}
            </li>
          ))}
        </Rows>
      </div>

      <div className={SECTION}>
        <h3 className={H3}>
          <Glyph name="activity" />
          Síntomas
        </h3>
        <Rows>
          {pet.symptoms.map((s, i) => (
            <li key={`s-${i}`} className={ROW}>
              <span className="font-semibold">{`${formatCalendarDate(s.recordedAt)} · ${s.title}`}</span>
              {extra('Tipo', labelOf(SYMPTOM_TYPE_LABEL, s.symptomType))}
              {extra('Intensidad reportada', labelOf(SEVERITY_LABEL, s.severity))}
              {extra('Descripción', s.description)}
              {extra('Notas', s.notes)}
            </li>
          ))}
        </Rows>
      </div>

      <div className={SECTION}>
        <h3 className={H3}>
          <Glyph name="clipboard" />
          Otros parámetros
        </h3>
        <Rows>
          {others.map((p, i) => (
            <li key={`o-${i}`} className={ROW}>
              <span className="font-semibold">{`${formatCalendarDate(p.recordedAt)} · ${PARAMETER_CATEGORY_LABEL[p.category]} · ${p.title}`}</span>
              {extra('Descripción', p.description)}
              {extra('Notas', p.notes)}
            </li>
          ))}
        </Rows>
      </div>

      <div className={SECTION}>
        <h3 className={H3}>
          <Glyph name="file-text" />
          Archivos clínicos
        </h3>
        {pet.clinicalFiles.length === 0 ? (
          NONE
        ) : (
          <ul className="grid min-w-0 gap-4 md:grid-cols-2 print:gap-0">
            {pet.clinicalFiles.map((f) => {
              const name = names.get(f.id) ?? 'Archivo';
              const href = props.downloadHref === null ? null : props.downloadHref(f.id);
              return (
                <li
                  key={f.id}
                  className="flex min-w-0 items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-900 break-inside-avoid print:rounded-none print:border-x-0 print:border-t-0 print:px-0 print:py-2"
                >
                  <span aria-hidden="true" className="print-hide flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-midnight/5">
                    <span className="mask-icon mi-file-text !bg-forest h-6 w-6" />
                  </span>
                  <span className="grid min-w-0 gap-1">
                    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                      <span className="font-semibold">{f.mime === 'application/pdf' ? 'PDF' : 'Imagen'}</span>
                      <span translate="no" className="file-name min-w-0 [overflow-wrap:anywhere]">
                        {name}
                      </span>
                    </span>
                    <span className="tabular-nums text-slate-800">{`Subido el ${formatCalendarDate(f.createdAt)} · ${sizeText(f.sizeBytes)}`}</span>
                    {href === null ? null : (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Descargar ${name}`}
                        className="print-hide w-fit min-h-11 font-semibold text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota"
                      >
                        Descargar
                      </a>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

/**
 * Título y modo de lista del resumen por alcance, con `switch` exhaustivo y caso neutro (ENM-005-E §8.3): un `scope` desconocido NUNCA se trata como `HOUSEHOLD` («Hogar compartido») ni como mascota
 * única; se rotula «Compartido» y, si trae varias mascotas, se lista sin nombrar un alcance que no se conoce.
 */
export function summaryHeading(scope: ShareScopeName, pets: ReadonlyArray<{ readonly profile: { readonly name: string } }>): { readonly multi: boolean; readonly title: string } {
  switch (scope) {
    case 'PET':
      return {
        multi: false,
        title: `Resumen clínico de ${pets[0]?.profile.name ?? ''}`,
      };
    case 'HOUSEHOLD':
      return {
        multi: true,
        title: `Resumen clínico · ${HP.s} compartida · ${pets.length} mascotas`,
      };
    case 'PETS':
      return {
        multi: true,
        title: `Resumen clínico · ${pets.length} ${pets.length === 1 ? 'mascota' : 'mascotas'}`,
      };
    default:
      return {
        multi: pets.length > 1,
        title: `Resumen clínico · ${NEUTRAL_SCOPE_LABEL}`,
      };
  }
}

/** Draft 9 (019 feedback G1), solo en la página pública con una mascota: último diagnóstico registrado y baldosas Peso y Edad dentro de la tarjeta forest (datos ya presentes en el resumen). */
function PublicHighlights({ pet }: { readonly pet: ClinicalPetView }): JSX.Element {
  const lastWeight = pet.weights.reduce<(typeof pet.weights)[number] | null>((acc, w) => (acc === null || w.recordedAt > acc.recordedAt ? w : acc), null);
  const lastVisit = pet.medicalVisits.reduce<(typeof pet.medicalVisits)[number] | null>((acc, v) => (acc === null || v.visitDate > acc.visitDate ? v : acc), null);
  const tile = 'rounded-2xl border border-white/10 bg-white/5 p-4';
  return (
    <div className="print-hide mt-2 grid min-w-0 gap-4">
      {lastVisit === null || lastVisit.diagnosis === '' ? null : (
        <div className="flex min-w-0 items-center gap-4 rounded-2xl bg-white/10 p-4">
          <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/20">
            <span className="mask-icon mi-clipboard !bg-white h-6 w-6" />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-white/70">Último diagnóstico</p>
            <p className="break-words font-semibold text-white">{lastVisit.diagnosis}</p>
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-4">
        <div className={tile}>
          <p className="text-xs font-semibold text-white/70">Peso</p>
          <p className="font-display text-xl text-white tabular-nums">{lastWeight === null ? 'Sin registros' : `${decimalEs(lastWeight.weightKg)} kg`}</p>
        </div>
        <div className={tile}>
          <p className="text-xs font-semibold text-white/70">Edad</p>
          <p className="font-display text-xl text-white">{`${pet.profile.age.years} años`}</p>
        </div>
      </div>
    </div>
  );
}

export function SharedSummaryDocument(props: SharedSummaryDocumentProps): JSX.Element {
  const { view, mode } = props;
  const { summary } = view;
  const names = new Map(view.fileLabels.map((l) => [l.fileId, l.displayName] as const));
  const { multi, title } = summaryHeading(summary.scope, summary.pets);
  const household = multi;
  const isPublic = mode === 'PUBLIC';
  const firstPet = summary.pets[0];
  return (
    <article aria-labelledby="summary-title" className="mx-auto grid w-full min-w-0 max-w-4xl gap-6 bg-transparent p-4 text-slate-900 sm:p-6 print:bg-white print-sheet">
      {mode === 'PREVIEW' ? (
        <p role="note" className="print-hide rounded-full border border-forest/20 bg-lime/30 px-5 py-2.5 text-xs font-semibold text-forest">
          Vista previa — así lo verá tu veterinario. Aún no se ha compartido nada.
        </p>
      ) : null}
      <div className="min-w-0 overflow-hidden rounded-[2rem] border border-slate-100 bg-white shadow-xl print:overflow-visible print:rounded-none print:border-0 print:shadow-none">
        <header className="relative isolate min-w-0 overflow-hidden bg-forest p-8 text-white lg:p-12 print:overflow-visible print:bg-white print:p-0 print:text-slate-900">
          <div aria-hidden="true" className="print-hide pointer-events-none absolute -bottom-10 -right-10 -z-10 h-64 w-64 bg-[url('/brand/tipi-simbolo.svg')] bg-contain bg-no-repeat opacity-5" />
          <span className="sr-only">{BRAND_NAME}</span>
          <div className="flex min-w-0 flex-col items-start justify-between gap-8 md:flex-row">
            <div className="relative grid min-w-0 max-w-3xl gap-3 md:w-full">
              <p className="print-hide w-fit rounded-full border border-lime/30 bg-lime/20 px-3 py-1 text-xs font-semibold text-lime">{mode === 'PREVIEW' ? 'Vista previa del propietario' : 'Compartido con veterinario'}</p>
              <h1 id="summary-title" className={`break-after-avoid font-display text-3xl leading-tight text-white lg:text-4xl print:text-xl print:font-semibold print:text-slate-900 ${isPublic ? 'pr-14' : ''}`}>
                {title}
              </h1>
              <p className="text-sm tabular-nums text-white/80 print:text-slate-800">{`Generado el ${formatUtcStamp(summary.generatedAt)}`}</p>
              {view.validUntil === null ? null : <p className="text-sm tabular-nums text-white/80 print:text-slate-800">{`Enlace vigente hasta ${formatUtcStamp(view.validUntil)}`}</p>}
              <p className="text-sm font-semibold text-white print:text-slate-900">Este resumen no sustituye la consulta veterinaria.</p>
              <p className="text-sm text-white/80 print:text-slate-800">Datos registrados por el cuidador; no verificados por un profesional.</p>
              <p className="print-only text-sm text-slate-900">Datos al momento de esta consulta; pueden cambiar</p>
              {isPublic ? (
                <button
                  type="button"
                  onClick={props.onPrint}
                  title="Imprimir / Guardar como PDF"
                  className="print-hide absolute right-0 top-0 inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-forest"
                >
                  <span aria-hidden="true" className="mask-icon mi-printer !bg-white h-5 w-5" />
                  <span className="sr-only">Imprimir / Guardar como PDF</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={props.onPrint}
                  className="print-hide mt-2 inline-flex min-h-11 w-fit items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-forest"
                >
                  {/* Glifo como fondo CSS local (el documento compartido no admite `<svg>`/`<img>` salvo la foto de la mascota, INV-VET11-001). */}
                  <span aria-hidden="true" className="mask-icon mi-printer !bg-white h-4 w-4" />
                  Imprimir / Guardar como PDF
                </button>
              )}
              {household ? (
                <nav aria-label="Mascotas del resumen" className="print-hide min-w-0 break-words text-sm text-white [overflow-wrap:anywhere]">
                  Mascotas:{' '}
                  {summary.pets.map((pet, i) => (
                    <span key={`nav-${i}`} className="min-w-0 break-words [overflow-wrap:anywhere]">
                      {i === 0 ? '' : ' · '}
                      <a href={`#pet-${i + 1}`} className="min-w-0 break-words [overflow-wrap:anywhere] rounded-sm font-semibold text-lime underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime">
                        {pet.profile.name}
                      </a>
                    </span>
                  ))}
                </nav>
              ) : null}
              {isPublic && !household && firstPet !== undefined ? <PublicHighlights pet={firstPet} /> : null}
            </div>
          </div>
        </header>
        <div className="grid min-w-0 gap-12 p-8 lg:p-12 print:p-0 print:pt-4">
          {summary.pets.map((pet, index) => (
            <PetSection key={`pet-${index}`} pet={pet} index={index} props={props} names={names} boxed={household} />
          ))}
        </div>
        <footer className="print-hide flex items-center gap-3 border-t border-slate-100 bg-slate-50 p-8">
          <div aria-hidden="true" className="h-8 w-8 shrink-0 bg-[url('/brand/tipi-simbolo.svg')] bg-contain bg-center bg-no-repeat opacity-40" />
          <p className="text-xs font-semibold text-slate-600">{`Generado automáticamente por ${BRAND_NAME}`}</p>
        </footer>
      </div>
      {mode === 'PREVIEW' ? (
        <div role="note" className="print-hide flex gap-4 rounded-2xl border border-terracota/10 bg-terracota/5 p-6">
          <span aria-hidden="true" className="mask-icon mi-info mt-1 h-5 w-5 shrink-0" />
          <p className="text-sm text-midnight/80">
            <strong className="text-midnight">Aviso de privacidad:</strong> lo que ves es un reflejo exacto de lo que compartirás. Puedes cambiar la visibilidad del microchip y de los archivos clínicos en la pantalla anterior.
          </p>
        </div>
      ) : null}
    </article>
  );
}

/** Página S7: un único mensaje para inexistente, vencido, revocado, creador sin autoridad y mascota inaccesible (no diagnostica la causa), o el límite de tasa. */
export function SharedUnavailable({ reason }: { readonly reason: 'NOT_FOUND' | 'RATE_LIMITED' }): JSX.Element {
  return (
    <main className="mx-auto grid max-w-xl gap-3 bg-white p-6 text-slate-900">
      <h1 id="shared-unavailable-title" tabIndex={-1} className="text-xl font-semibold">
        {reason === 'NOT_FOUND' ? 'Este enlace no está disponible' : 'Demasiados intentos'}
      </h1>
      <p className="text-sm text-slate-800">{reason === 'NOT_FOUND' ? 'El enlace no existe, venció o fue revocado. Pide a quien te lo compartió que genere uno nuevo.' : 'Espera unos minutos y vuelve a abrir el enlace.'}</p>
    </main>
  );
}
