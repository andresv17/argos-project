/**
 * Personajes de presentación («operadores») y foto de cabecera de /admin (022, T3314 UI; contrato `suggestions` 0.1.0/0.2.0): alta, edición (nombre, mensaje, orden, activo), borrado con confirmación y
 * foto por personaje; foto de cabecera. Solo nombre de presentación, mensaje y foto: sin identidad real ni correo. Las fotos llegan como URLs FIRMADAS de lectura (vencen: no se guardan). Todo texto
 * se pinta como TEXTO. Los mensajes usan `StatusBubble`; el foco vuelve al control que originó la acción. El texto de la cabecera (clave `suggestions.header_text`) se edita aquí mismo con `HeaderTextEditor`.
 *
 * @implements REQ-SUG22-003, REQ-SUG22-011, REQ-SUG22-013, REQ-SUG22-014
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { StatusBubble } from "./StatusBubble.tsx";
import { HeaderTextEditor } from "./HeaderTextEditor.tsx";
import {
  createOperator,
  deleteOperator,
  fetchHeader,
  fetchOperators,
  putHeaderPhoto,
  putOperatorPhoto,
  updateOperator,
  type HeaderData,
  type OperatorData,
  type SuggestionsOutcome,
} from "./suggestions-api.ts";
import {
  FORBIDDEN,
  HEADER_HEADING,
  HEADER_TEXT_HELP,
  OPERATOR_ACTIVE_LABEL,
  OPERATOR_MESSAGE_LABEL,
  OPERATOR_NAME_LABEL,
  OPERATOR_POSITION_LABEL,
  TEAM_CREATED,
  TEAM_DELETE_QUESTION,
  TEAM_DELETED,
  TEAM_HEADING,
  TEAM_INVALID,
  TEAM_LOADING,
  TEAM_LOAD_FAILED,
  TEAM_NOT_FOUND,
  TEAM_PHOTO_SAVED,
  TEAM_PURPOSE,
  TEAM_SAVED,
  TEAM_SAVE_FAILED,
  checkOperatorDraft,
  checkPhotoFile,
} from "./suggestions-view.ts";

const FOCUS_RING =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2";
const BUTTON = `inline-flex min-h-12 w-full items-center justify-center rounded-xl border px-5 text-sm font-semibold sm:w-auto ${FOCUS_RING}`;
const PRIMARY = `${BUTTON} border-midnight bg-midnight text-cream shadow-sm hover:bg-forest`;
const OUTLINE = `${BUTTON} border-midnight bg-white text-midnight hover:bg-admin-meadow`;
const DANGER = `${BUTTON} border-red-800 bg-white text-red-900 hover:underline`;
const FIELD = `min-h-12 w-full rounded-xl border border-slate-400 bg-white px-3 text-base text-text-primary ${FOCUS_RING}`;
const LABEL = "text-sm font-semibold text-text-primary";

type Message = {
  readonly kind: "success" | "error";
  readonly text: string;
} | null;

function errorText(outcome: SuggestionsOutcome<unknown>): string {
  return outcome.kind === "INVALID"
    ? TEAM_INVALID
    : outcome.kind === "NOT_FOUND"
      ? TEAM_NOT_FOUND
      : outcome.kind === "FORBIDDEN"
        ? FORBIDDEN
        : TEAM_SAVE_FAILED;
}

const DEFAULT_HEADER_PHOTO = "/suggestions/header.jpeg";
const DEFAULT_OPERATOR_PHOTOS: Readonly<Record<string, string>> = {
  mara: "/suggestions/mara.jpeg",
  munchies: "/suggestions/munchies.jpeg",
  pancho: "/suggestions/pancho.jpeg",
  mota: "/suggestions/mota.jpeg",
};
const defaultOperatorPhoto = (name: string): string | null =>
  DEFAULT_OPERATOR_PHOTOS[name.trim().toLowerCase()] ?? null;

function Thumb({
  url,
  fallbackUrl = null,
  alt,
}: {
  readonly url: string | null;
  readonly fallbackUrl?: string | null;
  readonly alt: string;
}): JSX.Element {
  const [fails, setFails] = useState(0);
  const sources = [
    ...(url === null ? [] : [url]),
    ...(fallbackUrl === null ? [] : [fallbackUrl]),
  ];
  const src = sources[fails] ?? null;
  if (src === null)
    return <p className="text-sm text-text-muted">Sin foto.</p>;
  return (
    <img
      key={src}
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFails((n) => n + 1)}
      className="h-32 w-auto max-w-full rounded-xl border border-slate-300 object-cover"
    />
  );
}

function PhotoPicker({
  id,
  label,
  busy,
  onFile,
}: {
  readonly id: string;
  readonly label: string;
  readonly busy: boolean;
  readonly onFile: (file: File) => void;
}): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        ref={input}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file !== undefined) onFile(file);
          if (input.current !== null) input.current.value = "";
        }}
        className={`text-sm ${FOCUS_RING}`}
      />
    </div>
  );
}

interface FormState {
  name: string;
  message: string;
  position: string;
  active: boolean;
}
const EMPTY_FORM: FormState = {
  name: "",
  message: "",
  position: "0",
  active: true,
};

function OperatorForm({
  idPrefix,
  initial,
  submitLabel,
  busy,
  onSubmit,
  onCancel,
}: {
  readonly idPrefix: string;
  readonly initial: FormState;
  readonly submitLabel: string;
  readonly busy: boolean;
  readonly onSubmit: (form: FormState) => void;
  readonly onCancel?: () => void;
}): JSX.Element {
  const [form, setForm] = useState<FormState>(initial);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <form
      className="grid gap-3"
      aria-label={submitLabel}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const check = checkOperatorDraft(form);
        if (!check.ok) return setProblem(check.message);
        setProblem(null);
        onSubmit(form);
      }}
    >
      <div className="grid gap-1">
        <label htmlFor={`${idPrefix}-name`} className={LABEL}>
          {OPERATOR_NAME_LABEL}
        </label>
        <input
          id={`${idPrefix}-name`}
          type="text"
          maxLength={80}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className={FIELD}
        />
      </div>
      <div className="grid gap-1">
        <label htmlFor={`${idPrefix}-message`} className={LABEL}>
          {OPERATOR_MESSAGE_LABEL}
        </label>
        <textarea
          id={`${idPrefix}-message`}
          rows={4}
          maxLength={600}
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
          className={`${FIELD} py-2`}
        />
      </div>
      <div className="grid gap-1 sm:max-w-xs">
        <label htmlFor={`${idPrefix}-position`} className={LABEL}>
          {OPERATOR_POSITION_LABEL}
        </label>
        <input
          id={`${idPrefix}-position`}
          type="text"
          inputMode="numeric"
          value={form.position}
          onChange={(e) => setForm({ ...form, position: e.target.value })}
          className={FIELD}
        />
      </div>
      <label className="flex min-h-12 items-center gap-3 text-sm font-semibold text-text-primary">
        <input
          type="checkbox"
          checked={form.active}
          onChange={(e) => setForm({ ...form, active: e.target.checked })}
          className="h-5 w-5"
        />
        {OPERATOR_ACTIVE_LABEL}
      </label>
      {problem === null ? null : (
        <StatusBubble variant="error">{problem}</StatusBubble>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className={`${PRIMARY} disabled:opacity-60`}
        >
          {submitLabel}
        </button>
        {onCancel === undefined ? null : (
          <button type="button" onClick={onCancel} className={OUTLINE}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}

export function SuggestionsTeamPanel({
  onSessionLost,
}: {
  readonly onSessionLost: () => void;
}): JSX.Element {
  const [operators, setOperators] = useState<readonly OperatorData[]>([]);
  const [header, setHeader] = useState<HeaderData | null>(null);
  const [state, setState] = useState<
    "loading" | "ready" | "error" | "forbidden"
  >("loading");
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const lost = useRef(onSessionLost);
  lost.current = onSessionLost;
  const messageRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (): Promise<void> => {
    const [ops, head] = await Promise.all([fetchOperators(), fetchHeader()]);
    for (const outcome of [ops, head]) {
      if (outcome.kind === "SESSION_LOST" || outcome.kind === "NOT_FOUND")
        return lost.current();
      if (outcome.kind === "FORBIDDEN") return setState("forbidden");
    }
    if (ops.kind !== "OK" || head.kind !== "OK") return setState("error");
    setOperators(ops.value);
    setHeader(head.value);
    setState("ready");
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  /** Ejecuta una mutación: éxito = mensaje y recarga; fallo = mensaje por tipo (sin códigos). */
  const run = async <T,>(
    action: () => Promise<SuggestionsOutcome<T>>,
    success: string,
  ): Promise<boolean> => {
    setBusy(true);
    setMessage(null);
    const outcome = await action();
    setBusy(false);
    if (outcome.kind === "SESSION_LOST") {
      lost.current();
      return false;
    }
    if (outcome.kind !== "OK") {
      setMessage({ kind: "error", text: errorText(outcome) });
      if (outcome.kind === "NOT_FOUND") void load();
      return false;
    }
    setMessage({ kind: "success", text: success });
    await load();
    return true;
  };

  const onPhoto =
    (action: (file: File) => Promise<SuggestionsOutcome<unknown>>) =>
    (file: File) => {
      const problem = checkPhotoFile(file);
      if (problem !== null) return setMessage({ kind: "error", text: problem });
      void run(() => action(file), TEAM_PHOTO_SAVED);
    };

  return (
    <section
      aria-labelledby="suggestions-team-heading"
      data-testid="suggestions-team-panel"
      className="mt-6 max-w-3xl lg:max-w-none rounded-3xl border border-hairline bg-white p-6 shadow-sm md:p-8"
    >
      <h2
        id="suggestions-team-heading"
        className="break-words font-display text-2xl text-midnight"
      >
        {TEAM_HEADING}
      </h2>
      <p className="mt-2 text-base text-text-primary">{TEAM_PURPOSE}</p>
      <div
        ref={messageRef}
        tabIndex={-1}
        className="mt-4 grid gap-2 focus:outline-none"
      >
        {message === null ? null : (
          <StatusBubble variant={message.kind}>{message.text}</StatusBubble>
        )}
      </div>
      {state === "loading" ? (
        <p className="mt-4 text-sm text-text-muted">{TEAM_LOADING}</p>
      ) : null}
      {state === "error" ? (
        <StatusBubble variant="error">{TEAM_LOAD_FAILED}</StatusBubble>
      ) : null}
      {state === "forbidden" ? (
        <StatusBubble variant="error">{FORBIDDEN}</StatusBubble>
      ) : null}

      {state === "ready" ? (
        <>
          <ul className="mt-4 grid gap-3" data-testid="operators-list">
            {operators.map((op) => (
              <li
                key={op.id}
                className="min-w-0 rounded-2xl border border-slate-300 bg-white p-4 [overflow-wrap:anywhere]"
              >
                {editing === op.id ? (
                  <OperatorForm
                    idPrefix={`op-${op.id}`}
                    initial={{
                      name: op.name,
                      message: op.message,
                      position: String(op.position),
                      active: op.active,
                    }}
                    submitLabel="Guardar cambios"
                    busy={busy}
                    onCancel={() => setEditing(null)}
                    onSubmit={(f) =>
                      void run(
                        () =>
                          updateOperator(op.id, {
                            name: f.name.trim(),
                            message: f.message.trim(),
                            position: Number(f.position),
                            active: f.active,
                          }),
                        TEAM_SAVED,
                      ).then((ok) => ok && setEditing(null))
                    }
                  />
                ) : (
                  <div className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)]">
                    <Thumb
                      url={op.photoUrl}
                      fallbackUrl={defaultOperatorPhoto(op.name)}
                      alt={`Foto de ${op.name}`}
                    />
                    <div className="grid min-w-0 gap-2">
                      <h3 className="break-words text-base font-semibold text-text-primary">
                        {op.name}
                      </h3>
                      <p className="whitespace-pre-wrap break-words text-sm text-text-primary">
                        {op.message}
                      </p>
                      <p className="text-sm text-text-muted">
                        {op.active ? "Activo" : "Inactivo"} · orden{" "}
                        {op.position}
                      </p>
                      <PhotoPicker
                        id={`op-photo-${op.id}`}
                        label={`Foto de ${op.name} (JPEG, PNG o WebP, hasta 512 KiB)`}
                        busy={busy}
                        onFile={onPhoto((file) =>
                          putOperatorPhoto(op.id, file),
                        )}
                      />
                      {confirmDelete === op.id ? (
                        <div
                          role="group"
                          aria-label={`Confirmar eliminación de ${op.name}`}
                          className="grid gap-2 rounded-xl border-2 border-red-800 bg-white p-3"
                        >
                          <p className="text-sm font-semibold text-red-900">
                            {TEAM_DELETE_QUESTION(op.name)}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              className={DANGER}
                              onClick={() =>
                                void run(
                                  () => deleteOperator(op.id),
                                  TEAM_DELETED,
                                ).then(() => setConfirmDelete(null))
                              }
                            >
                              Sí, eliminar
                            </button>
                            <button
                              type="button"
                              className={OUTLINE}
                              onClick={() => setConfirmDelete(null)}
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className={OUTLINE}
                            onClick={() => setEditing(op.id)}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className={DANGER}
                            onClick={() => setConfirmDelete(op.id)}
                          >
                            Eliminar
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>

          {creating ? (
            <div className="mt-4 rounded-2xl border border-slate-300 p-4">
              <OperatorForm
                idPrefix="op-new"
                initial={EMPTY_FORM}
                submitLabel="Crear personaje"
                busy={busy}
                onCancel={() => setCreating(false)}
                onSubmit={(f) =>
                  void run(
                    () =>
                      createOperator({
                        name: f.name.trim(),
                        message: f.message.trim(),
                        position: Number(f.position),
                        active: f.active,
                      }),
                    TEAM_CREATED,
                  ).then((ok) => ok && setCreating(false))
                }
              />
            </div>
          ) : (
            <div className="mt-4">
              <button
                type="button"
                className={OUTLINE}
                onClick={() => setCreating(true)}
              >
                Añadir personaje
              </button>
            </div>
          )}

          <div className="mt-8 grid gap-3 border-t border-slate-200 pt-6">
            <h3 className="text-lg font-semibold text-text-primary">
              {HEADER_HEADING}
            </h3>
            <p className="text-sm text-text-muted">{HEADER_TEXT_HELP}</p>
            <HeaderTextEditor
              currentText={header?.headerText ?? ""}
              onSaved={() => void load()}
              onSessionLost={onSessionLost}
            />
            <Thumb
              url={header?.headerPhotoUrl ?? null}
              fallbackUrl={DEFAULT_HEADER_PHOTO}
              alt="Foto actual de la cabecera"
            />
            <PhotoPicker
              id="header-photo"
              label="Foto de la cabecera (JPEG, PNG o WebP, hasta 512 KiB)"
              busy={busy}
              onFile={onPhoto((file) => putHeaderPhoto(file))}
            />
          </div>
        </>
      ) : null}
    </section>
  );
}
