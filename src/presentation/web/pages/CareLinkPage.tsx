/**
 * Pantalla PÚBLICA `/c/#token` del enlace temporal de cuidador (Feature 015, Bloque E, GH #90, T2058), fuera del `AppShell` y de la sesión (sin `/auth/me`, sin cookie). Lee el token del FRAGMENTO
 * al cargar, lo retiene solo en memoria (`care-link-token.ts`), limpia el hash del historial con `replaceState` y llama al servidor con el cliente público (`credentials: 'omit'`). Cualquier 404
 * es la MISMA pantalla «Este enlace ya no está activo» (D1A). Marcar como hecha reutiliza la regla `markableFromLink` (D5A, MAG-E-09); deshacer una toma de medicación exige el `alertdialog` con
 * la casilla (MAG-E-03). Añade `<meta robots noindex>` y `<meta referrer no-referrer>` mientras la pantalla está montada y nunca pone el token en el título.
 *
 * @implements REQ-ENL15-002, REQ-ENL15-003, REQ-ENL15-007, INV-ENL15-001, INV-ENL15-010, EDGE-015-045, EDGE-015-047, EDGE-015-048, NFR-015-004
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { browserRenewal } from '../browser-scheduler.ts';
import { CareLinkPublicError, createCareLinkPublicApi, type CareLinkPublicApi, type CareLinkPublicView } from '../care-link-public-api.ts';
import * as t from '../care-link-public-view.ts';
import { careProblemMessage } from '../care-api.ts';
import { CarePhotoPrepareError, prepareCarePhoto } from '../care-photo-reduce.ts';
import { CARE_PHOTO_RETENTION_LINK, CARE_PHOTO_TEXTS, CARE_PHOTO_UI_ENABLED } from '../care-photo-view.ts';
import { captureLinkToken, forgetLinkToken, MAX_TOKEN_CHARS, type TokenHistory, type TokenLocation } from '../care-link-token.ts';
import { PUBLIC_HEADING_ID, PUBLIC_TODAY_ID, PublicReady, type PublicCardPhoto, StatusScreen, UndoMedicationDialog, publicCardId, publicUndoId, type StatusScreenKind } from '../components/CareLinkPublic.tsx';

type Failure = { readonly kind: 'INACTIVE' | 'RATE_LIMITED' | 'ERROR'; readonly retryAfter?: number | null };
type Phase = { readonly kind: 'OPENING' | 'MISSING' | 'INACTIVE' | 'RATE_LIMITED' | 'ERROR'; readonly lostWork?: boolean; readonly retryAfter?: number | null } | { readonly kind: 'READY'; readonly view: CareLinkPublicView; readonly nowMs: number };

const setMeta = (name: string, content: string): (() => void) => {
  const meta = document.createElement('meta');
  meta.name = name;
  meta.content = content;
  document.head.appendChild(meta);
  return () => meta.remove();
};

export function CareLinkPage({ api, location: loc, history: hist }: { readonly api?: CareLinkPublicApi; readonly location?: TokenLocation; readonly history?: TokenHistory }): JSX.Element {
  const client = useRef<CareLinkPublicApi>(api ?? createCareLinkPublicApi(undefined, '/api', prepareCarePhoto));
  // 023 Bloque I: foto opcional. Un cliente inyectado (pruebas) la ofrece si trae `attachPhoto`; el real, solo con el interruptor de la interfaz encendido (APAGADO por defecto).
  const photosOn = api !== undefined ? api.attachPhoto !== undefined : CARE_PHOTO_UI_ENABLED;
  const [photos, setPhotos] = useState<Readonly<Record<string, File | null>>>({});
  const [photoFailure, setPhotoFailure] = useState<{ readonly key: string; readonly entryId: string; readonly file: File; readonly text: string } | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  // El token se lee una sola vez y vive en memoria: ni estado persistente, ni URL (INV-ENL15-010).
  const [token] = useState<string | null>(() => captureLinkToken(loc ?? window.location, hist ?? window.history));

  const [phase, setPhase] = useState<Phase>(() => (token === null ? { kind: 'MISSING' } : token.length > MAX_TOKEN_CHARS ? { kind: 'INACTIVE' } : { kind: 'OPENING' }));
  const [attempt, setAttempt] = useState(0);
  const [retryReady, setRetryReady] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [cardErrors, setCardErrors] = useState<Readonly<Record<string, string>>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [undoing, setUndoing] = useState<{ readonly key: string; readonly entryId: string; readonly title: string } | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<{ readonly id: string; readonly n: number } | null>(null);
  const focusN = useRef(0);
  const askFocus = (id: string): void => {
    focusN.current += 1;
    setFocusTarget({ id, n: focusN.current });
  };

  // Metaetiquetas y título: el título nunca lleva el token (INV-ENL15-010).
  useEffect(() => {
    const undo = [setMeta('robots', 'noindex'), setMeta('referrer', 'no-referrer')];
    return () => undo.forEach((fn) => fn());
  }, []);
  useEffect(() => {
    document.title = phase.kind === 'READY' ? t.publicTitle(phase.view.petName) : t.PUBLIC_TITLE_INITIAL;
  }, [phase]);

  const open = useCallback(async (): Promise<CareLinkPublicView | Failure> => {
    try {
      return await client.current.open(token ?? '');
    } catch (e) {
      const status = e instanceof CareLinkPublicError ? e.status : 0;
      if (status === 404) return { kind: 'INACTIVE' };
      return status === 429 ? { kind: 'RATE_LIMITED', retryAfter: e instanceof CareLinkPublicError ? e.retryAfterSeconds : null } : { kind: 'ERROR' };
    }
  }, [token]);

  useEffect(() => {
    if (token === null || token.length > MAX_TOKEN_CHARS) return;
    let active = true;
    void open().then((result) => {
      if (!active) return;
      setPhase('petName' in result ? { kind: 'READY', view: result, nowMs: browserRenewal.now() } : result);
    });
    return () => {
      active = false;
    };
  }, [open, attempt, token]);
  // Al desmontar la pantalla el token deja de vivir en la memoria del módulo (INV-ENL15-010).
  useEffect(() => () => forgetLinkToken(), []);

  // Foco al cambiar de pantalla: al `h1` (WCAG 2.4.3); en un error de red, al botón «Reintentar».
  useEffect(() => {
    if (phase.kind === 'OPENING') return;
    askFocus(phase.kind === 'ERROR' ? 'pub-retry' : PUBLIC_HEADING_ID);
  }, [phase.kind]);
  useEffect(() => {
    if (focusTarget === null) return;
    const el = document.getElementById(focusTarget.id) ?? document.getElementById(PUBLIC_HEADING_ID);
    el?.focus();
  }, [focusTarget]);

  // 429 de apertura: «Reintentar» se habilita al cumplir `Retry-After`, sin cuenta regresiva viva.
  const retryAfter = phase.kind === 'RATE_LIMITED' ? (phase.retryAfter ?? null) : null;
  useEffect(() => {
    if (phase.kind !== 'RATE_LIMITED') {
      setRetryReady(true);
      return;
    }
    if (retryAfter === null) return;
    setRetryReady(false);
    return browserRenewal.scheduler.after(() => setRetryReady(true), retryAfter * 1000);
  }, [phase.kind, retryAfter]);

  const cards = useMemo(() => (phase.kind === 'READY' ? t.publicCards(phase.view) : []), [phase]);

  const patchCard = (key: string, change: Partial<{ status: 'PENDING' | 'DONE' | 'OVERDUE'; loggedBy: string | null; loggedAt: string | null; entryId: string | null; canRevert: boolean }>): void => {
    setPhase((p) => {
      if (p.kind !== 'READY') return p;
      const today = p.view.today.map((o) => (`${o.routineId}|${o.date}|${o.time}` === key ? { ...o, ...change } : o));
      return { ...p, view: { ...p.view, today } };
    });
  };
  const reloadSilently = async (): Promise<void> => {
    const result = await open();
    if ('petName' in result) setPhase((p) => (p.kind === 'READY' ? { kind: 'READY', view: result, nowMs: p.nowMs } : p));
  };
  const fail = (error: unknown, key: string, onOther: (e: CareLinkPublicError | null) => string): void => {
    const e = error instanceof CareLinkPublicError ? error : null;
    if (e !== null && e.status === 404) {
      setUndoing(null);
      setNotice(null);
      setPhase({ kind: 'INACTIVE', lostWork: true });
      return;
    }
    setCardErrors((prev) => ({ ...prev, [key]: e !== null && e.status === 429 ? t.ACTION_RATE_LIMITED : onOther(e) }));
  };

  /** Reduce la foto en el cliente y la sube; `null` = guardada, texto = por que fallo (la tarea YA esta registrada). Un 404 es el fin del enlace: pantalla de enlace inactivo. */
  const uploadPhoto = async (entryId: string, file: File): Promise<string | null> => {
    const send = client.current.attachPhoto;
    if (send === undefined) return null;
    try {
      await send(token ?? '', entryId, client.current.prepare === undefined ? file : await client.current.prepare(file));
      return null;
    } catch (error) {
      if (error instanceof CarePhotoPrepareError) return error.message;
      if (error instanceof CareLinkPublicError) {
        if (error.status === 404) {
          setNotice(null);
          setPhase({ kind: 'INACTIVE', lostWork: true });
          return CARE_PHOTO_TEXTS.failedTitle;
        }
        return error.status === 0 ? t.PUBLIC_NETWORK_ERROR : careProblemMessage(error.code, null, error.retryAfterSeconds);
      }
      return t.PUBLIC_NETWORK_ERROR;
    }
  };

  const mark = async (card: t.PublicCard): Promise<void> => {
    setBusyKey(card.key);
    setNotice(null);
    setCardErrors((prev) => ({ ...prev, [card.key]: '' }));
    try {
      const entry = await client.current.log(token ?? '', { routineId: card.routineId, date: card.date, time: card.time });
      patchCard(card.key, { status: 'DONE', loggedBy: phase.kind === 'READY' ? phase.view.label : null, loggedAt: entry.loggedAt, entryId: entry.entryId, canRevert: true });
      setCardErrors((prev) => ({ ...prev, [card.key]: '' }));
      setNotice(t.markedNotice(card.title, entry.loggedAt, entry.canRevertUntil));
      askFocus(publicUndoId(card.key));
      const file = photosOn ? (photos[card.key] ?? null) : null;
      if (file !== null) {
        // Orden registro -> foto (B4): la tarea ya existe; si la foto falla NO se da por hecha en silencio: Reintentar, Marcar sin foto o Cancelar.
        const failure = await uploadPhoto(entry.entryId, file);
        setPhotos((prev) => ({ ...prev, [card.key]: null }));
        if (failure === null) setNotice(`${t.markedNotice(card.title, entry.loggedAt, entry.canRevertUntil)} ${CARE_PHOTO_TEXTS.doneWithPhoto} ${CARE_PHOTO_RETENTION_LINK}`);
        else setPhotoFailure({ key: card.key, entryId: entry.entryId, file, text: failure });
      }
    } catch (error) {
      fail(error, card.key, (e) => {
        const code = e?.code ?? '';
        if (code === 'ERR-CAR12-ALREADY-LOGGED') {
          patchCard(card.key, { status: 'DONE', loggedBy: 'Otra persona del hogar', loggedAt: e?.existingAt ?? null, entryId: null, canRevert: false });
          return t.conflictNotice(e?.existingAt ?? null);
        }
        if (code === 'ERR-CAR12-ROUTINE-STALE') {
          void reloadSilently();
          askFocus(PUBLIC_TODAY_ID);
          return t.ROUTINE_STALE;
        }
        if (code === 'ERR-CAR12-OUT-OF-WINDOW') return t.OUT_OF_WINDOW_MARK;
        return t.PUBLIC_NETWORK_ERROR;
      });
    } finally {
      setBusyKey(null);
    }
  };

  const revert = async (key: string, entryId: string, title: string, confirmNotGiven: boolean): Promise<boolean> => {
    setBusyKey(key);
    setNotice(null);
    setCardErrors((prev) => ({ ...prev, [key]: '' }));
    try {
      await client.current.revert(token ?? '', entryId, confirmNotGiven);
      patchCard(key, { status: 'PENDING', loggedBy: null, loggedAt: null, entryId: null, canRevert: false });
      setNotice(t.revertedNotice(title));
      askFocus(publicCardId(key));
      void reloadSilently();
      return true;
    } catch (error) {
      fail(error, key, (e) => {
        if (e?.code === 'ERR-CAR12-OUT-OF-WINDOW') {
          patchCard(key, { canRevert: false });
          return t.OUT_OF_WINDOW_UNDO;
        }
        return t.PUBLIC_NETWORK_ERROR;
      });
      return false;
    } finally {
      setBusyKey(null);
    }
  };

  const onUndo = (card: t.PublicCard): void => {
    if (card.entryId === null) return;
    if (card.kind === 'MEDICATION') {
      setConfirmed(false);
      setUndoError(null);
      setUndoing({ key: card.key, entryId: card.entryId, title: card.title });
      return;
    }
    void revert(card.key, card.entryId, card.title, false);
  };
  const cancelUndo = (): void => {
    const key = undoing?.key;
    setUndoing(null);
    if (key !== undefined) askFocus(publicUndoId(key));
  };
  const confirmUndo = (): void => {
    if (undoing === null) return;
    if (!confirmed) {
      setUndoError(t.UNDO_CHECK_ERROR);
      document.getElementById('pub-undo-check')?.focus();
      return;
    }
    const target = undoing;
    setUndoing(null);
    void revert(target.key, target.entryId, target.title, true);
  };

  const retry = (): void => {
    setPhase({ kind: 'OPENING' });
    setAttempt((n) => n + 1);
  };

  const retryPhoto = async (): Promise<void> => {
    if (photoFailure === null) return;
    setPhotoBusy(true);
    const failure = await uploadPhoto(photoFailure.entryId, photoFailure.file);
    if (failure === null) {
      setPhotoFailure(null);
      setNotice(`${CARE_PHOTO_TEXTS.doneWithPhoto} ${CARE_PHOTO_RETENTION_LINK}`);
    } else setPhotoFailure((prev) => (prev === null ? prev : { ...prev, text: failure }));
    setPhotoBusy(false);
  };
  const cancelPhotoAction = async (): Promise<void> => {
    if (photoFailure === null) return;
    const target = photoFailure;
    const title = cards.find((c) => c.key === target.key)?.title ?? '';
    setPhotoBusy(true);
    const ok = await revert(target.key, target.entryId, title, false); // la reversion existente, dentro de `canRevertUntil`
    if (ok) setPhotoFailure(null);
    else setPhotoFailure((prev) => (prev === null ? prev : { ...prev, text: CARE_PHOTO_TEXTS.cancelFailed }));
    setPhotoBusy(false);
  };
  const photoFor = !photosOn
    ? undefined
    : (card: t.PublicCard): PublicCardPhoto => ({
        file: photos[card.key] ?? null,
        onFile: (file) => setPhotos((prev) => ({ ...prev, [card.key]: file })),
        failure: photoFailure !== null && photoFailure.key === card.key ? { text: photoFailure.text } : null,
        busy: photoBusy,
        onRetry: () => void retryPhoto(),
        onSkip: () => {
          setPhotoFailure(null);
          setNotice(CARE_PHOTO_TEXTS.doneWithoutPhoto);
        },
        onCancel: () => void cancelPhotoAction(),
      });

  if (phase.kind !== 'READY') {
    const kind: StatusScreenKind = phase.kind;
    return <StatusScreen kind={kind} lostWork={phase.lostWork === true} retryReady={retryReady} {...(kind === 'ERROR' || kind === 'RATE_LIMITED' ? { onRetry: retry } : {})} />;
  }
  return (
    <>
      <PublicReady view={phase.view} cards={cards} nowMs={phase.nowMs} busyKey={busyKey} cardErrors={cardErrors} notice={notice} onMark={(card) => void mark(card)} onUndo={onUndo} photoFor={photoFor} />
      {undoing === null ? null : <UndoMedicationDialog checked={confirmed} error={undoError} busy={busyKey !== null} onChecked={(v) => { setConfirmed(v); if (v) setUndoError(null); }} onConfirm={confirmUndo} onCancel={cancelUndo} />}
    </>
  );
}
