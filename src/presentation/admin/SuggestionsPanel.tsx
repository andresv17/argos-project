/**
 * Seccion «Sugerencias» de /admin (022, T3313; sustituye a `SuggestionsPlaceholder`): bandeja por grupo con filtros (estado, categoria, prioridad, clasificacion y antiguedad), detalle con los textos
 * originales SIN autor ni correo, edicion de estado/prioridad/categoria/titulo publico, fusion con destino y mover un texto a otro grupo (clasificacion manual de las «Sin clasificar»; no hay
 * boton «Reclasificar»). Todo texto del usuario se pinta como TEXTO. Los mensajes usan `StatusBubble`; el foco vuelve al control que origino la accion.
 *
 * @implements REQ-SUG22-006, REQ-SUG22-007, REQ-SUG22-012, REQ-SUG22-013
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { canSeeAdministrators, type SelfView } from './administrators-view.ts';
import { StatusBubble } from './StatusBubble.tsx';
import { GroupDeleteButton } from './GroupDeleteButton.tsx';
import { SuggestionsCleanup } from './SuggestionsCleanup.tsx';
import { SuggestionsTeamPanel } from './SuggestionsTeamPanel.tsx';
import {
  SUGGESTION_CATEGORIES,
  SUGGESTION_PRIORITIES,
  SUGGESTION_STATUSES,
  fetchGroup,
  fetchGroups,
  mergeGroup,
  moveSuggestion,
  patchGroup,
  type ClassificationStatus,
  type GroupDetail,
  type GroupSummary,
  type SuggestionCategory,
  type SuggestionPriority,
  type SuggestionStatus,
  type SuggestionsOutcome,
} from './suggestions-api.ts';
import {
  AGE_OPTIONS,
  CATEGORY_LABEL,
  CLASSIFICATION_LABEL,
  EDITABLE_STATUSES,
  EMPTY,
  FORBIDDEN,
  LOADING,
  LOAD_FAILED,
  MERGE_HELP,
  MOVE_HELP,
  NOT_FOUND,
  PRIORITY_LABEL,
  PUBLIC_DESCRIPTION_HELP,
  PUBLIC_DESCRIPTION_MAX,
  PUBLIC_TITLE_HELP,
  SAVE_FAILED,
  SAVE_INVALID,
  STATUS_LABEL,
  SUGGESTIONS_HEADING,
  SUGGESTIONS_PURPOSE,
  ageFilter,
  demandText,
  displayTitle,
  groupOptionLabel,
  validatePublicDescriptionDraft,
  validatePublicTitleDraft,
  type AgeId,
} from './suggestions-view.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON = `inline-flex min-h-12 w-full items-center justify-center rounded-xl border px-5 text-sm font-semibold sm:w-auto ${FOCUS_RING}`;
const PRIMARY = `${BUTTON} border-midnight bg-midnight text-cream shadow-sm hover:bg-forest`;
const OUTLINE = `${BUTTON} border-midnight bg-white text-midnight hover:bg-admin-meadow`;
const FIELD = `min-h-12 w-full rounded-xl border border-slate-400 bg-white px-3 text-base text-text-primary ${FOCUS_RING}`;
const LABEL = 'text-sm font-semibold text-text-primary';

type Message = { readonly kind: 'ok' | 'error'; readonly text: string } | null;

/** Mensaje de error comun a las acciones de escritura (la sesion perdida la maneja el llamador). */
function errorText(outcome: SuggestionsOutcome<unknown>): string {
  return outcome.kind === 'INVALID' ? SAVE_INVALID : outcome.kind === 'NOT_FOUND' ? NOT_FOUND : outcome.kind === 'FORBIDDEN' ? FORBIDDEN : SAVE_FAILED;
}

function Select<T extends string>({ id, label, value, options, onChange, any }: { readonly id: string; readonly label: string; readonly value: T | ''; readonly options: ReadonlyArray<{ readonly id: T; readonly label: string }>; readonly onChange: (v: T | '') => void; readonly any?: string }): JSX.Element {
  return (
    <div className="grid min-w-0 gap-1">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <select id={id} className={FIELD} value={value} onChange={(e) => onChange(e.target.value as T | '')}>
        {any === undefined ? null : <option value="">{any}</option>}
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

const STATUS_OPTIONS = SUGGESTION_STATUSES.map((id) => ({ id, label: STATUS_LABEL[id] }));
const PRIORITY_OPTIONS = SUGGESTION_PRIORITIES.map((id) => ({ id, label: PRIORITY_LABEL[id] }));
const CATEGORY_OPTIONS = SUGGESTION_CATEGORIES.map((id) => ({ id, label: CATEGORY_LABEL[id] }));
const CLASSIFICATION_OPTIONS = (['UNCLASSIFIED', 'DONE'] as const).map((id) => ({ id, label: CLASSIFICATION_LABEL[id] }));
const EDITABLE_OPTIONS = EDITABLE_STATUSES.map((id) => ({ id, label: STATUS_LABEL[id] }));

interface DetailProps {
  readonly detail: GroupDetail;
  readonly others: readonly GroupSummary[];
  readonly onChanged: () => void;
  /** Tras guardar los cambios del grupo: el panel cierra la edicion y muestra la confirmacion (la tarjeta se cierra, asi que el aviso vive fuera del detalle). */
  readonly onSaved?: (text: string) => void;
  readonly onSessionLost: () => void;
}

export function GroupDetailView({ detail, others, onChanged, onSaved, onSessionLost }: DetailProps): JSX.Element {
  const [status, setStatus] = useState<SuggestionStatus>(detail.status === 'Duplicate / Grouped' ? 'Pending Review' : detail.status);
  const [priority, setPriority] = useState<SuggestionPriority | ''>(detail.priority ?? '');
  const [category, setCategory] = useState<SuggestionCategory>(detail.category);
  const [publicTitle, setPublicTitle] = useState(detail.publicTitle ?? '');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [publicDescription, setPublicDescription] = useState(detail.publicDescription ?? '');
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const descriptionRef = useRef<HTMLInputElement>(null);
  const [mergeTarget, setMergeTarget] = useState('');
  const [moveTargets, setMoveTargets] = useState<Readonly<Record<string, string>>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const lost = useRef(onSessionLost);
  lost.current = onSessionLost;
  const alreadyMerged = detail.status === 'Duplicate / Grouped';
  const targets = others.filter((g) => g.id !== detail.id);
  const finish = (outcome: SuggestionsOutcome<unknown>, ok: string, closeOnOk = false): void => {
    setBusy(false);
    if (outcome.kind === 'SESSION_LOST') return lost.current();
    if (outcome.kind !== 'OK') {
      setMessage({ kind: 'error', text: errorText(outcome) });
      if (outcome.kind === 'NOT_FOUND') onChanged();
      return;
    }
    if (closeOnOk && onSaved !== undefined) return onSaved(ok);
    setMessage({ kind: 'ok', text: ok });
    onChanged();
  };
  const save = async (): Promise<void> => {
    if (busy) return;
    setMessage(null);
    const title = validatePublicTitleDraft(publicTitle);
    if (!title.ok) {
      setTitleError(title.message);
      titleRef.current?.focus();
      return;
    }
    setTitleError(null);
    const description = validatePublicDescriptionDraft(publicDescription);
    if (!description.ok) {
      setDescriptionError(description.message);
      descriptionRef.current?.focus();
      return;
    }
    setDescriptionError(null);
    setBusy(true);
    finish(
      await patchGroup(detail.id, {
        ...(alreadyMerged ? {} : { status }),
        priority: priority === '' ? null : priority,
        category,
        publicTitle: title.value,
        publicDescription: description.value,
      }),
      'Cambios guardados.',
      true,
    );
  };
  const merge = async (): Promise<void> => {
    if (busy || mergeTarget === '') return;
    setMessage(null);
    setBusy(true);
    finish(await mergeGroup(detail.id, mergeTarget), 'Grupo fusionado.');
  };
  const move = async (suggestionId: string): Promise<void> => {
    const target = moveTargets[suggestionId];
    if (busy || target === undefined || target === '') return;
    setMessage(null);
    setBusy(true);
    finish(await moveSuggestion(suggestionId, target), 'Texto movido.');
  };
  const options = (list: readonly GroupSummary[]): JSX.Element[] => list.map((g) => <option key={g.id} value={g.id}>{groupOptionLabel(g)}</option>);
  return (
    <div data-testid="suggestion-detail" className="mt-3 grid min-w-0 gap-4 rounded-xl border border-slate-300 bg-cream p-4">
      <section aria-labelledby={`texts-${detail.id}`}>
        <h4 id={`texts-${detail.id}`} className="text-base font-semibold text-text-primary">
          Textos originales ({detail.items.length})
        </h4>
        <p className="mt-1 text-sm text-text-muted">{MOVE_HELP}</p>
        <ul className="mt-2 grid gap-3">
          {detail.items.map((item) => (
            <li key={item.id} className="min-w-0 rounded-lg border border-slate-300 bg-white p-3">
              <p className="whitespace-pre-wrap break-words text-base text-text-primary [overflow-wrap:anywhere]">{item.text}</p>
              <p className="mt-1 text-xs text-text-muted">{new Date(item.createdAt).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' })}</p>
              {targets.length > 0 ? (
                <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                  <div className="grid gap-1">
                    <label htmlFor={`move-${item.id}`} className={LABEL}>
                      Mover este texto a
                    </label>
                    <select id={`move-${item.id}`} className={FIELD} value={moveTargets[item.id] ?? ''} onChange={(e) => setMoveTargets({ ...moveTargets, [item.id]: e.target.value })}>
                      <option value="">Elige un grupo</option>
                      {options(targets)}
                    </select>
                  </div>
                  <button type="button" className={OUTLINE} aria-disabled={busy || (moveTargets[item.id] ?? '') === '' ? 'true' : undefined} onClick={() => void move(item.id)}>
                    Mover
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <form
        noValidate
        className="grid min-w-0 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        aria-label="Editar grupo"
      >
        {alreadyMerged ? (
          <p className="text-sm text-text-muted">Este grupo está fusionado en otro. Para devolverlo a la bandeja cambia su estado aquí.</p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-3">
          <Select id={`status-${detail.id}`} label="Estado" value={alreadyMerged ? '' : status} options={EDITABLE_OPTIONS} {...(alreadyMerged ? { any: 'Duplicada (elige para desfusionar)' } : {})} onChange={(v) => v !== '' && setStatus(v)} />
          <Select id={`priority-${detail.id}`} label="Prioridad" value={priority} options={PRIORITY_OPTIONS} any="Sin prioridad" onChange={setPriority} />
          <Select id={`category-${detail.id}`} label="Categoría" value={category} options={CATEGORY_OPTIONS} onChange={(v) => v !== '' && setCategory(v)} />
        </div>
        <div className="grid gap-1">
          <label htmlFor={`public-title-${detail.id}`} className={LABEL}>
            Título público
          </label>
          <p id={`public-title-help-${detail.id}`} className="text-sm text-text-muted">
            {PUBLIC_TITLE_HELP}
          </p>
          <input
            id={`public-title-${detail.id}`}
            ref={titleRef}
            type="text"
            autoComplete="off"
            value={publicTitle}
            aria-invalid={titleError !== null ? 'true' : undefined}
            aria-describedby={titleError !== null ? `public-title-help-${detail.id} public-title-error-${detail.id}` : `public-title-help-${detail.id}`}
            onChange={(e) => {
              setPublicTitle(e.target.value);
              setTitleError(null);
            }}
            className={FIELD}
          />
          {titleError !== null ? (
            <div id={`public-title-error-${detail.id}`}>
              <StatusBubble variant="error">{titleError}</StatusBubble>
            </div>
          ) : null}
        </div>
        <div className="grid gap-1">
          <label htmlFor={`public-description-${detail.id}`} className={LABEL}>
            Descripción pública
          </label>
          <p id={`public-description-help-${detail.id}`} className="text-sm text-text-muted">
            {PUBLIC_DESCRIPTION_HELP}
          </p>
          <input
            id={`public-description-${detail.id}`}
            ref={descriptionRef}
            type="text"
            autoComplete="off"
            value={publicDescription}
            maxLength={PUBLIC_DESCRIPTION_MAX + 50}
            aria-invalid={descriptionError !== null ? 'true' : undefined}
            aria-describedby={descriptionError !== null ? `public-description-help-${detail.id} public-description-count-${detail.id} public-description-error-${detail.id}` : `public-description-help-${detail.id} public-description-count-${detail.id}`}
            onChange={(e) => {
              setPublicDescription(e.target.value.replace(/[\r\n]+/g, ' '));
              setDescriptionError(null);
            }}
            className={FIELD}
          />
          <p id={`public-description-count-${detail.id}`} className="text-sm text-text-muted" aria-live="polite">
            {`${publicDescription.trim().length}/${PUBLIC_DESCRIPTION_MAX}`}
          </p>
          {descriptionError !== null ? (
            <div id={`public-description-error-${detail.id}`}>
              <StatusBubble variant="error">{descriptionError}</StatusBubble>
            </div>
          ) : null}
        </div>
        <div>
          <button type="submit" className={PRIMARY} aria-disabled={busy ? 'true' : undefined}>
            {busy ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </form>

      {targets.length > 0 && !alreadyMerged ? (
        <section aria-labelledby={`merge-${detail.id}`} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div className="grid gap-1">
            <h4 id={`merge-${detail.id}`} className="text-base font-semibold text-text-primary">
              Fusionar con otro grupo
            </h4>
            <p className="text-sm text-text-muted">{MERGE_HELP}</p>
            <label htmlFor={`merge-target-${detail.id}`} className={LABEL}>
              Grupo destino
            </label>
            <select id={`merge-target-${detail.id}`} className={FIELD} value={mergeTarget} onChange={(e) => setMergeTarget(e.target.value)}>
              <option value="">Elige un grupo</option>
              {options(targets.filter((g) => g.status !== 'Duplicate / Grouped'))}
            </select>
          </div>
          <button type="button" className={OUTLINE} aria-disabled={busy || mergeTarget === '' ? 'true' : undefined} onClick={() => void merge()}>
            Fusionar
          </button>
        </section>
      ) : null}
      {message === null ? null : <StatusBubble variant={message.kind === 'ok' ? 'success' : 'error'}>{message.text}</StatusBubble>}
    </div>
  );
}

export function SuggestionsPanel({ onSessionLost, self = null }: { readonly onSessionLost: () => void; readonly self?: SelfView | null }): JSX.Element {
  const [status, setStatus] = useState<SuggestionStatus | ''>('');
  const [category, setCategory] = useState<SuggestionCategory | ''>('');
  const [priority, setPriority] = useState<SuggestionPriority | ''>('');
  const [classification, setClassification] = useState<ClassificationStatus | ''>('');
  const [age, setAge] = useState<AgeId>('all');
  const [groups, setGroups] = useState<readonly GroupSummary[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'forbidden'>('loading');
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<GroupDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  /** Confirmacion de «Guardar cambios»: sobrevive al cierre de la tarjeta editada. */
  const [saved, setSaved] = useState<{ readonly id: string; readonly text: string } | null>(null);
  const lost = useRef(onSessionLost);
  lost.current = onSessionLost;
  const requestId = useRef(0);

  const load = useCallback(
    async (append: boolean, from: string | null): Promise<void> => {
      const id = ++requestId.current;
      if (!append) setState('loading');
      const outcome = await fetchGroups(
        {
          ...(status === '' ? {} : { status }),
          ...(category === '' ? {} : { category }),
          ...(priority === '' ? {} : { priority }),
          ...(classification === '' ? {} : { classification }),
          ...ageFilter(age),
        },
        from,
      );
      if (id !== requestId.current) return;
      if (outcome.kind === 'SESSION_LOST' || outcome.kind === 'NOT_FOUND') return lost.current();
      if (outcome.kind === 'FORBIDDEN') return setState('forbidden');
      if (outcome.kind !== 'OK') return setState('error');
      setGroups((prev) => (append ? [...prev, ...outcome.value.items] : outcome.value.items));
      setCursor(outcome.value.nextCursor);
      setState('ready');
    },
    [status, category, priority, classification, age],
  );
  useEffect(() => {
    void load(false, null);
  }, [load]);

  const open = async (id: string): Promise<void> => {
    setSaved(null);
    if (openId === id) {
      setOpenId(null);
      setDetail(null);
      return;
    }
    setOpenId(id);
    setDetail(null);
    setDetailError(null);
    const outcome = await fetchGroup(id);
    if (outcome.kind === 'SESSION_LOST') return lost.current();
    if (outcome.kind !== 'OK') return setDetailError(errorText(outcome));
    setDetail(outcome.value);
  };
  const refresh = (): void => {
    void load(false, null);
    if (openId !== null) {
      void fetchGroup(openId).then((outcome) => {
        if (outcome.kind === 'OK') setDetail(outcome.value);
        else {
          setOpenId(null);
          setDetail(null);
        }
      });
    }
  };

  return (
    <>
    <section aria-labelledby="suggestions-heading" data-testid="suggestions-panel" className="mt-6 max-w-3xl lg:max-w-none rounded-3xl border border-hairline bg-white p-6 shadow-sm md:p-8">
      <h2 id="suggestions-heading" tabIndex={-1} className="break-words font-display text-2xl text-midnight focus:outline-none">
        {SUGGESTIONS_HEADING}
      </h2>
      <p className="mt-2 text-base text-text-primary">{SUGGESTIONS_PURPOSE}</p>

      <form className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label="Filtros de la bandeja" onSubmit={(e) => e.preventDefault()}>
        <Select id="f-status" label="Estado" value={status} options={STATUS_OPTIONS} any="Todos los estados" onChange={setStatus} />
        <Select id="f-category" label="Categoría" value={category} options={CATEGORY_OPTIONS} any="Todas las categorías" onChange={setCategory} />
        <Select id="f-priority" label="Prioridad" value={priority} options={PRIORITY_OPTIONS} any="Cualquier prioridad" onChange={setPriority} />
        <Select id="f-classification" label="Clasificación" value={classification} options={CLASSIFICATION_OPTIONS} any="Todas" onChange={setClassification} />
        <Select id="f-age" label="Antigüedad" value={age} options={AGE_OPTIONS.map((o) => ({ id: o.id, label: o.label }))} onChange={(v) => setAge(v === '' ? 'all' : v)} />
      </form>

      <div aria-live="polite" className="mt-4 text-sm text-text-muted">
        {state === 'loading' ? LOADING : ''}
      </div>
      {state === 'error' ? <StatusBubble variant="error">{LOAD_FAILED}</StatusBubble> : null}
      {state === 'forbidden' ? <StatusBubble variant="error">{FORBIDDEN}</StatusBubble> : null}
      {state === 'ready' && groups.length === 0 ? <p className="mt-4 text-base text-text-primary">{EMPTY}</p> : null}

      {state === 'ready' && groups.length > 0 ? (
        <ul className="mt-4 grid gap-3" data-testid="suggestions-list">
          {groups.map((g) => (
            <li key={g.id} data-open={openId === g.id ? 'true' : undefined} className={`min-w-0 rounded-2xl p-4 [overflow-wrap:anywhere] ${openId === g.id ? 'border-2 border-forest bg-admin-meadow shadow-md' : 'border border-slate-300 bg-white'}`}>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                <div className="min-w-0">
                  <h3 className="break-words text-base font-semibold text-text-primary">{displayTitle(g)}</h3>
                  <p className="mt-1 text-sm text-text-muted">
                    {STATUS_LABEL[g.status]} · {CATEGORY_LABEL[g.category]} · {g.priority === null ? 'Sin prioridad' : PRIORITY_LABEL[g.priority]} · {CLASSIFICATION_LABEL[g.classificationStatus]}
                  </p>
                  <p className="mt-1 text-sm text-text-primary">{demandText(g)}</p>
                </div>
                <button type="button" className={OUTLINE} aria-expanded={openId === g.id} aria-controls={`detail-${g.id}`} onClick={() => void open(g.id)}>
                  {openId === g.id ? 'Cerrar' : 'Abrir'}
                </button>
              </div>
              {saved !== null && saved.id === g.id ? (
                <div className="mt-3" data-testid="suggestion-saved">
                  <StatusBubble variant="success">{saved.text}</StatusBubble>
                </div>
              ) : null}
              <div className="mt-3">
                <GroupDeleteButton groupId={g.id} onSessionLost={onSessionLost} onDone={() => { setOpenId(null); setDetail(null); refresh(); }} />
              </div>
              {openId === g.id ? (
                <div id={`detail-${g.id}`}>
                  {detail === null && detailError === null ? <p className="mt-3 text-sm text-text-muted">{LOADING}</p> : null}
                  {detailError !== null ? <StatusBubble variant="error">{detailError}</StatusBubble> : null}
                  {detail !== null && detail.id === g.id ? <GroupDetailView key={`${detail.id}-${detail.updatedAt}`} detail={detail} others={groups} onChanged={refresh} onSaved={(text) => { setSaved({ id: g.id, text }); setOpenId(null); setDetail(null); void load(false, null); }} onSessionLost={onSessionLost} /> : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {state === 'ready' && cursor !== null ? (
        <div className="mt-4">
          <button type="button" className={OUTLINE} onClick={() => void load(true, cursor)}>
            Ver más
          </button>
        </div>
      ) : null}
    </section>
    <SuggestionsTeamPanel onSessionLost={onSessionLost} />
    {canSeeAdministrators(self) ? <SuggestionsCleanup onSessionLost={onSessionLost} onDone={refresh} /> : null}
    </>
  );
}
