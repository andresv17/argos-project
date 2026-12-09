/**
 * Centro de Respaldos (T292, REQ-UI2-007): descarga del respaldo del usuario y subida de un archivo (con arrastre) con
 * previsualización y barra de fases «Validando, Previsualizando, Aplicando, Terminada» (o «Revertida»), sin porcentaje: el
 * servidor no informa progreso. El resultado o el error (`finalState` incluido) llegan de la API (STATE-BACKUP-001).
 *
 * @implements REQ-UI-004, REQ-UI2-007, REQ-BACKUP-001, REQ-BACKUP-002, REQ-BACKUP2-001, REQ-BACKUP2-002, STATE-BACKUP-001, ERR-BACKUP-PAYLOAD-TOO-LARGE, ERR-BACKUP-MALFORMED-JSON
 */
import { useState, type ChangeEvent, type DragEvent } from 'react';
import { FormError } from '../components/Field.tsx';
import { SymptomLegend } from '../components/SymptomLegend.tsx';
import { BackLink } from '../components/BackNav.tsx';
import { Icon } from '../components/icons.tsx';
import { GLASS_CARD, HERO_BUBBLE, HERO_TITLE, PortalHero, SECTION_LABEL } from '../components/PortalHero.tsx';
import { ApiProblem, attachmentFileName, type ApiClient, CSRF_PARAMS, catalogProblem, problemMessage, unwrap, type ProblemDetails } from '../api.ts';
import { useSession } from '../session.tsx';
import { plural, type Schemas } from '../view-model.ts';
import { StatusBubble } from '../components/StatusBubble.tsx';
import { HOUSEHOLD_PHRASE as HP } from '../terms.ts';

type ImportBackupResult = Schemas['ImportBackupResult'];

/** Texto del resultado de una importación completada. */
export function importResultText(result: ImportBackupResult): string {
  return `Importación completada (versión ${result.sourceSchemaVersion}): ${result.importedPetsCount} mascotas y ${result.importedRecordsCount} registros.`;
}

/** Texto de un error de importación: mensaje del catálogo y estado final de la máquina. */
export function importProblemText(problem: ProblemDetails): string {
  const state = problem.finalState === 'UNKNOWN' ? ' Estado final desconocido: revisa tus datos.' : problem.finalState === 'ROLLED_BACK' ? ' No se modificó ningún dato.' : '';
  return `${problemMessage(problem)}${state}`;
}

/** SHA-256 hexadecimal en minúsculas de los bytes (mismo `fileDigest` que calcula el servidor; Web Crypto, sin importar domain). */
export async function fileDigestOf(bytes: ArrayBuffer): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Exportación: POST /backup/export con X-Argos-Request; el token de confirmación llega en X-Argos-Confirmation-Token (T271). */
export async function requestBackupExport(api: ApiClient): Promise<{ blob: Blob; fileName: string; token: string }> {
  const { data, error: problem, response } = await api.POST('/backup/export', { params: { header: CSRF_PARAMS.header }, parseAs: 'blob' });
  const token = response.headers.get('X-Argos-Confirmation-Token');
  if (problem !== undefined || data === undefined || !response.ok || token === null) throw new ApiProblem(catalogProblem('ERR-INTERNAL-UNEXPECTED'));
  return { blob: data as unknown as Blob, fileName: attachmentFileName(response.headers.get('Content-Disposition')), token };
}

/** Importación: bytes crudos con X-Argos-Import-Confirm = SHA-256 hexadecimal en minúsculas de esos bytes (T272). */
export async function importBackupFile(api: ApiClient, file: Blob): Promise<ImportBackupResult> {
  const bytes = await file.arrayBuffer();
  const digest = await fileDigestOf(bytes);
  return unwrap(
    api.POST('/backup/import', {
      params: { header: { ...CSRF_PARAMS.header, 'X-Argos-Import-Confirm': digest } },
      body: bytes as unknown as string,
      bodySerializer: (body: unknown) => body as BodyInit,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

/** El cliente aún está tipado con la 002; la 004 (3.1.0) añade `mediaToDeleteCount` a la vista previa (D-15 A, REQ-IMP-001). */
type ImportPreviewResult = Schemas['ImportPreviewResult'] & { readonly mediaToDeleteCount?: number };

/** Previsualización: bytes crudos a `POST /backup/import/preview`; no persiste nada (REQ-BACKUP2-002). */
export async function previewBackupFile(api: ApiClient, file: Blob): Promise<ImportPreviewResult> {
  const bytes = await file.arrayBuffer();
  return unwrap(
    api.POST('/backup/import/preview', {
      params: { header: CSRF_PARAMS.header },
      body: bytes as unknown as string,
      bodySerializer: (body: unknown) => body as BodyInit,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

/** Descarga un blob como archivo (el nombre lo decide la API). */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Fases de la importación en el orden en que la persona las ve; la última cambia a «Revertida» si el servidor revierte. */
type Phase = 'IDLE' | 'VALIDATING' | 'PREVIEWING' | 'APPLYING' | 'DONE' | 'ROLLED_BACK';
const PHASE_LABELS = ['Validando', 'Previsualizando', 'Aplicando', 'Terminada'] as const;
const CURRENT_STEP: Readonly<Record<Phase, number | null>> = { IDLE: null, VALIDATING: 0, PREVIEWING: 1, APPLYING: 2, DONE: 3, ROLLED_BACK: 3 };

function PhaseBar({ phase, stalled = false }: { readonly phase: Phase; readonly stalled?: boolean }): JSX.Element {
  const current = CURRENT_STEP[phase];
  return (
    <ol aria-label="Fases de la importación" className="mb-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {PHASE_LABELS.map((label, index) => {
        // Error sin reversión confirmada: «Aplicando» deja de marcarse como paso activo (el role="alert" comunica el fallo).
        const isCurrent = current === index && !stalled;
        const reached = current !== null && index <= current;
        const text = index === 3 && phase === 'ROLLED_BACK' ? 'Revertida' : label;
        const tone = isCurrent ? (phase === 'ROLLED_BACK' ? 'border-2 border-danger bg-red-50 text-red-900' : 'border-2 border-forest bg-lime/20 text-forest') : reached ? 'border border-forest bg-white/70 text-forest' : 'border border-border-strong bg-white text-text-muted';
        return (
          <li key={label} {...(isCurrent ? { 'aria-current': 'step' as const } : {})} className={`rounded-full px-4 py-2.5 text-center text-xs font-semibold ${tone}`}>
            {text}
          </li>
        );
      })}
    </ol>
  );
}

/** Archivos, fotos y avatares que el reemplazo elimina; las respuestas anteriores a la 004 no traen el campo (0). @implements REQ-IMP-001 */
function mediaToDelete(preview: ImportPreviewResult | null): number {
  const count: unknown = preview?.mediaToDeleteCount;
  return typeof count === 'number' && count > 0 ? count : 0;
}

/** Fichas fallecidas que el reemplazo devolvería a Vivo (007, REQ-FAL7-009); una vista previa anterior a la 007 no trae la lista (0). @implements REQ-FAL7-009 */
function revivedCount(preview: ImportPreviewResult | null): number {
  return (preview?.lifeStatusChanges ?? []).filter((change) => change.from === 'DECEASED' && change.to === 'ALIVE').length;
}

/**
 * «Importar respaldo» se habilita con archivo, sin operación en curso y, si la vista previa informa medios por eliminar, solo tras la
 * confirmación explícita (D-15 A, SC-CAT-031).
 * @implements REQ-IMP-001
 */
export function canImportBackup({ file, busy, preview, mediaConfirmed, lifeConfirmed = false }: { readonly file: Blob | null; readonly busy: boolean; readonly preview: ImportPreviewResult | null; readonly mediaConfirmed: boolean; readonly lifeConfirmed?: boolean }): boolean {
  return file !== null && !busy && (mediaToDelete(preview) === 0 || mediaConfirmed) && (revivedCount(preview) === 0 || lifeConfirmed);
}

/** Casilla de confirmación de las fichas fallecidas que volverían a Vivo (T1022, REQ-FAL7-009, EDGE-007-004); no se pinta con 0. @implements REQ-FAL7-009 */
export function LifeRevivalConfirm({ count, checked, onChange }: { readonly count: number; readonly checked: boolean; readonly onChange: (checked: boolean) => void }): JSX.Element | null {
  if (count <= 0) return null;
  return (
    <label className="flex min-h-12 items-start gap-3 rounded-2xl border border-amber-700 bg-amber-50 p-4 text-sm font-semibold text-amber-950">
      <input type="checkbox" checked={checked} onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.checked)} className="mt-1 h-5 w-5" />
      {`Confirmo que ${plural(count, 'mascota fallecida', 'mascotas fallecidas')} ${count === 1 ? 'volverá' : 'volverán'} a Vivo. Al volver a Vivo se reactivarán las alertas.`}
    </label>
  );
}

/** Casilla de confirmación adicional del aviso de medios; no se pinta con 0 elementos. @implements REQ-IMP-001 */
export function MediaDeletionConfirm({ count, checked, onChange }: { readonly count: number; readonly checked: boolean; readonly onChange: (checked: boolean) => void }): JSX.Element | null {
  if (count <= 0) return null;
  return (
    <label className="flex min-h-12 items-start gap-3 rounded-2xl border border-danger bg-red-50 p-4 text-sm font-semibold text-red-900">
      <input type="checkbox" checked={checked} onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.checked)} className="mt-1 h-5 w-5" />
      {`Entiendo que se eliminarán ${plural(count, 'elemento', 'elementos')} (archivos, fotos y avatares) y que el respaldo no los incluye.`}
    </label>
  );
}

export function PreviewSummary({ preview }: { readonly preview: ImportPreviewResult }): JSX.Element {
  const { counts, collisions, affectedSharedPets } = preview;
  const media = mediaToDelete(preview);
  const revived = revivedCount(preview);
  return (
    <div role="status" className="grid gap-1 rounded-block border border-midnight/5 bg-white/60 p-6 text-sm text-midnight/80">
      <p className="font-semibold">{`Previsualización (versión ${preview.sourceSchemaVersion}): el archivo trae ${plural(counts.pets, 'mascota', 'mascotas')}.`}</p>
      <p className="tabular-nums text-text-muted">{`Pesos: ${counts.weights} · Medidas: ${counts.bodyMeasurements} · Vacunas: ${counts.vaccinations} · Desparasitaciones: ${counts.dewormings} · Consultas: ${counts.medicalVisits} · Parámetros: ${counts.customParameters}`}</p>
      <p>{`Se reemplazarán ${plural(collisions.petsReplacedCount, 'mascota propia actual', 'mascotas propias actuales')}; ${collisions.sameIdPetsCount} ${collisions.sameIdPetsCount === 1 ? 'coincide' : 'coinciden'} por identificador.`}</p>
      {affectedSharedPets.petsCount > 0 ? <p>{`${plural(affectedSharedPets.petsCount, 'mascota compartida perderá', 'mascotas compartidas perderán')} su asignación en ${plural(affectedSharedPets.householdsCount, HP.s, HP.p)}.`}</p> : null}
      {revived > 0 ? <p className="font-semibold text-amber-950">{`${plural(revived, 'mascota fallecida', 'mascotas fallecidas')} ${revived === 1 ? 'volverá' : 'volverán'} a figurar como ${revived === 1 ? 'viva' : 'vivas'} con este archivo.`}</p> : null}
      {media > 0 ? <p className="font-semibold text-red-900">{`Los archivos y fotos no van en el respaldo y se eliminarán: ${plural(media, 'elemento', 'elementos')}`}</p> : null}
    </div>
  );
}

/** Sección de exportación; lleva la leyenda fija de los síntomas porque el respaldo incluye esos registros (REQ-SIN-003). */
export function ExportSection({ onDownload }: { readonly onDownload: () => void }): JSX.Element {
  return (
    <section aria-labelledby="export-title" className={`${GLASS_CARD} grid content-between gap-6 rounded-panel p-card shadow-sm sm:p-10`}>
      <div className="grid gap-4">
        <div className="flex items-start justify-between gap-3">
          <span className={SECTION_LABEL}>Exportación</span>
          <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-forest text-lime">
            <Icon name="download" className="h-6 w-6" />
          </span>
        </div>
        <h2 id="export-title" className="font-display text-3xl tracking-tight text-midnight">
          Exportar
        </h2>
        <p className="max-w-prose text-sm leading-relaxed text-midnight/70">Descarga un archivo JSON con tus mascotas y sus registros. No incluye datos de otros usuarios ni de tus {HP.p}.</p>
        <div className="rounded-2xl border border-white bg-white/50 p-4">
          <h3 className={`mb-3 ${SECTION_LABEL}`}>Incluye en el respaldo</h3>
          <ul className="grid gap-2">
            {['Perfiles de mascotas', 'Registros clínicos', 'Parámetros personalizados'].map((item) => (
              <li key={item} className="flex items-center gap-2 text-xs font-semibold text-midnight/80">
                <Icon name="check" className="h-4 w-4 text-forest" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <SymptomLegend />
      </div>
      <button
        type="button"
        onClick={onDownload}
        className="group flex min-h-12 w-full items-center justify-center gap-3 rounded-2xl bg-midnight px-5 py-4 text-sm font-semibold text-white shadow-xl shadow-midnight/10 transition-all hover:bg-forest focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
      >
        Descargar respaldo
        <Icon name="file-json" className="h-5 w-5 transition-transform group-hover:scale-110" />
      </button>
    </section>
  );
}

export function BackupPage(): JSX.Element {
  const { api } = useSession();
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>('IDLE');
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [mediaConfirmed, setMediaConfirmed] = useState(false);
  const [lifeConfirmed, setLifeConfirmed] = useState(false);

  const download = async (): Promise<void> => {
    setError(null);
    try {
      const { blob, fileName } = await requestBackupExport(api);
      downloadBlob(blob, fileName);
    } catch (e) {
      setError(problemMessage(e instanceof ApiProblem ? e.problem : catalogProblem('ERR-INTERNAL-UNEXPECTED')));
    }
  };

  /** Elegir o soltar un archivo lo valida y previsualiza; la importación solo la dispara la persona. */
  const choose = async (next: File | null): Promise<void> => {
    setFile(next);
    setPreview(null);
    setMediaConfirmed(false);
    setLifeConfirmed(false);
    setResult(null);
    setError(null);
    if (next === null) {
      setPhase('IDLE');
      return;
    }
    setPhase('VALIDATING');
    try {
      setPreview(await previewBackupFile(api, next));
      setPhase('PREVIEWING');
    } catch (e) {
      setError(importProblemText(e instanceof ApiProblem ? e.problem : catalogProblem('ERR-INTERNAL-UNEXPECTED')));
    }
  };

  const upload = async (): Promise<void> => {
    if (file === null) return;
    setBusy(true);
    setError(null);
    setResult(null);
    setPhase('APPLYING');
    try {
      setResult(importResultText(await importBackupFile(api, file)));
      setPhase('DONE');
    } catch (e) {
      const problem = e instanceof ApiProblem ? e.problem : catalogProblem('ERR-INTERNAL-UNEXPECTED');
      setError(importProblemText(problem));
      // «Revertida» solo si el servidor confirma la reversión; con UNKNOWN o sin finalState la barra se queda en «Aplicando».
      setPhase(problem.finalState === 'ROLLED_BACK' ? 'ROLLED_BACK' : 'APPLYING');
    } finally {
      setBusy(false);
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragging(false);
    void choose(event.dataTransfer.files[0] ?? null);
  };

  return (
    <div className="grid min-w-0 gap-4">
      <BackLink to="/">Volver a Mascotas</BackLink>
      <PortalHero
        heading={<h1 className={HERO_TITLE}>Respaldo</h1>}
        bubble={
          <span className={`${HERO_BUBBLE} inline-flex items-center gap-1.5`}>
            <Icon name="shield-check" className="h-3.5 w-3.5" />
            Seguridad
          </span>
        }
        description="Exporta tus registros a un archivo JSON o restaura una copia de seguridad previa."
      />
      <div className="grid min-w-0 gap-8 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
          <ExportSection onDownload={() => void download()} />
        </div>
        <section aria-labelledby="import-title" className={`${GLASS_CARD} grid min-w-0 content-start gap-4 rounded-hero p-6 shadow-sm sm:p-10 lg:col-span-7`}>
          <div className="mb-2">
            <h2 id="import-title" className="font-display text-3xl tracking-tight text-midnight">
              Importar
            </h2>
            <p className="mt-2 max-w-prose text-midnight/70">Reemplaza todos tus datos por los del archivo (máximo 10 MB). Si el archivo no es válido, no se cambia nada.</p>
          </div>
          <PhaseBar phase={phase} stalled={phase === 'APPLYING' && error !== null} />
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`grid justify-items-center gap-3 rounded-block border-2 border-dashed p-6 text-center transition-all sm:p-12 ${dragging ? 'border-forest bg-forest/5' : 'border-midnight/10 bg-white/20 hover:border-forest'}`}
          >
            <span aria-hidden="true" className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-forest shadow-sm">
              <Icon name="upload-cloud" className="h-9 w-9" />
            </span>
            <p className="text-sm text-midnight/70">Arrastra aquí el archivo de respaldo o elígelo con el botón.</p>
            <label className="flex flex-col items-center gap-1 text-sm font-semibold text-midnight">
              Archivo de respaldo (.json)
              <input
                type="file"
                accept="application/json,.json"
                onChange={(e: ChangeEvent<HTMLInputElement>) => void choose(e.target.files?.[0] ?? null)}
                className="w-full max-w-full text-sm text-slate-800 file:mr-2 file:min-h-12 file:rounded-full file:border-0 file:bg-midnight file:px-4 sm:file:mr-3 sm:file:px-6 file:font-semibold file:text-white hover:file:bg-forest"
              />
            </label>
            {file === null ? null : <p className="break-all text-sm text-slate-800">{`Archivo seleccionado: ${file.name}`}</p>}
          </div>
          {preview === null ? null : <PreviewSummary preview={preview} />}
          <MediaDeletionConfirm count={mediaToDelete(preview)} checked={mediaConfirmed} onChange={setMediaConfirmed} />
          <LifeRevivalConfirm count={revivedCount(preview)} checked={lifeConfirmed} onChange={setLifeConfirmed} />
          <button
            type="button"
            disabled={!canImportBackup({ file, busy, preview, mediaConfirmed, lifeConfirmed })}
            onClick={() => void upload()}
            className="flex min-h-12 w-full items-center justify-center gap-3 rounded-2xl bg-midnight px-5 py-5 text-sm font-semibold text-white shadow-xl shadow-midnight/10 transition-all hover:bg-forest focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-midnight/5 disabled:text-midnight/60 disabled:shadow-none"
          >
            Importar respaldo
            <Icon name="lock" className="h-4 w-4" />
          </button>
          {result === null ? null : (
            <StatusBubble variant="success">
              {result}
            </StatusBubble>
          )}
          <FormError message={error} />
        </section>
      </div>
    </div>
  );
}
