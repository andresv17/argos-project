/**
 * Pantalla del álbum de fotos por mascota (T588, REQ-ALB-001, INV-ALB-001, D-09, D-20 B): 24 fotos por página en el orden del servidor, cada imagen se carga
 * completa (sin miniaturas) con `loading="lazy"` desde su URL firmada. Las URL se piden con `getMediaAccess` por cada foto de la página; si una imagen falla
 * (URL caducada) se pide una nueva una sola vez. `PhotoAlbumView` es presentacional; `PhotoAlbum` es el contenedor.
 *
 * Feature 005 (T725, T726): solo `kind = PHOTO` (nunca archivos clínicos); sube fotos (JPEG, PNG, WebP, reexportadas por `canvas`) y borra con confirmación
 * según los permisos; el contador «N de M fotos» y el estado «Álbum lleno» salen de `getAlbumLimits` (el tope no se cablea) y tras un 409 ERR-MEDIA-ALBUM-LIMIT
 * se vuelve a pedir `getAlbumLimits`.
 *
 * Feature 011 (T1544, REQ-ALB11-001, REQ-ALB11-003): `PhotoAlbumView` también compone el álbum del hogar (solo lectura, un bloque por mascota): `headingLevel` y `idPrefix`
 * evitan encabezados h1 e ids repetidos, y `onLoadMore` sustituye el paginador por la carga progresiva «Ver más fotos» (con `page = 1` la numeración del texto alternativo
 * cuenta desde la primera foto cargada).
 *
 * Feature 017 (T2353, REQ-MED17-002, EDGE-017-003): el cargador es múltiple (hasta 20 fotos por tanda, 2 en vuelo, resultado por foto, parada por cuota o límite y reintentos; ver `upload-queue.ts`
 * y `UploadList.tsx`). La selección llega como `selectedCount` y la lista de subida como `uploadList`; `chosenName` desaparece.
 *
 * @implements SC-005-001, REQ-ALB-001, INV-ALB-001, REQ-ARC-003, REQ-ALB5-001, REQ-ALB5-002, REQ-ALB5-003, REQ-ALB5-004, REQ-ALB5-005, REQ-MED20-008
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { lightboxAlt, lightboxTriggerLabel, neighborIndex } from '../image-lightbox.ts';
import { BackLink } from './BackNav.tsx';
import { Icon } from './icons.tsx';
import { HERO_TITLE, PortalHero } from './PortalHero.tsx';
import { Button } from './Field.tsx';
import { UploadListView, type UploadListViewProps } from './UploadList.tsx';
import { ImageLightbox } from './ImageLightbox.tsx';
import { createMediaApi, MediaApiError, type AlbumLimits, type MediaItem } from '../media-api.ts';
import { ALBUM_PAGE_SIZE, albumFullText, albumPageCount, mediaProblemMessage, PHOTO_ACCEPT, uploadDateText } from '../media-view.ts';
import { loadMoreFocusTarget } from '../dialog-focus.ts';
import { browserScheduler } from '../browser-scheduler.ts';
import { browserPhotoPort, PhotoReexportError, reexportPhoto } from '../photo-reexport.ts';
import { planAlbumBatch } from '../album-batch.ts';
import { createUploadQueue, UPLOAD_COPY, uploadButtonLabel, type UploadEntry, type UploadQueue } from '../upload-queue.ts';

export interface PhotoAlbumViewProps {
  readonly petName: string;
  readonly items: readonly MediaItem[];
  readonly urls: Readonly<Record<string, string>>;
  readonly page: number;
  readonly total: number;
  readonly status: 'LOADING' | 'READY' | 'ERROR';
  readonly error: string | null;
  readonly onPage: (page: number) => void;
  readonly onImageError: (item: MediaItem) => void;
  /** 017 (T2352): acceso nuevo para el `ImageLightbox` (URL firmada caducada); sin él el lightbox reintenta con la misma URL. */
  readonly onResolveUrl?: (item: MediaItem) => Promise<string>;
  /** `getAlbumLimits`: sin él (aún no cargado) no hay contador ni estado «Álbum lleno». */
  readonly limits?: AlbumLimits | null;
  readonly canUpload?: boolean;
  readonly canDelete?: boolean;
  /** Hay una tanda de subida en curso: el selector y «Subir» quedan deshabilitados. */
  readonly uploading?: boolean;
  /** Fotos elegidas en el selector (la selección vive en la cola); «Subir» se habilita con 1 o más. */
  readonly selectedCount?: number;
  /** Lista de subida (una fila por foto); sin tanda, `null`. Sigue visible aunque el álbum se llene a mitad de la tanda. */
  /** 020 (T2778): aviso accesible de las fotos descartadas por el tope de la tanda o el cupo. */
  readonly batchNotice?: string | null;
  readonly uploadList?: Omit<UploadListViewProps, 'idPrefix' | 'headingLevel' | 'headingRef'> | null;
  /** Referencia del encabezado «Subida de fotos» (foco al pulsar «Subir»). */
  readonly uploadHeadingRef?: React.Ref<HTMLHeadingElement>;
  readonly confirmDeleteId?: string | null;
  readonly onChoose?: (files: readonly File[]) => void;
  readonly onUpload?: () => void;
  readonly onAskDelete?: (id: string) => void;
  readonly onConfirmDelete?: (item: MediaItem) => void;
  readonly onCancelDelete?: () => void;
  /** Nivel del encabezado «Álbum de …» (1 por defecto; 4 dentro de la pestaña Álbum del hogar). */
  readonly headingLevel?: 1 | 4;
  /** Prefijo de los ids internos (`album-title`, `album-count`, `album-file`) cuando hay varios álbumes en la misma página. */
  readonly idPrefix?: string;
  /** Carga progresiva (álbum del hogar): sustituye al paginador Anterior/Siguiente. */
  readonly onLoadMore?: () => void;
  readonly loadingMore?: boolean;
}

const none = (): void => undefined;

export function PhotoAlbumView(props: PhotoAlbumViewProps): JSX.Element {
  const { petName, items, urls, page, total, status, error, onPage, onImageError, onResolveUrl, limits = null } = props;
  const { canUpload = false, canDelete = false, uploading = false, selectedCount = 0, uploadList = null, batchNotice = null, uploadHeadingRef, confirmDeleteId = null } = props;
  const { onChoose = none, onUpload = none, onAskDelete = none, onConfirmDelete = none, onCancelDelete = none } = props;
  const { headingLevel = 1, idPrefix = 'album', onLoadMore, loadingMore = false } = props;
  const Heading: 'h1' | 'h4' = headingLevel === 1 ? 'h1' : 'h4';
  const pages = albumPageCount(total);
  // OBS-1 (2.4.3): al terminar «Ver más fotos» el foco pasa a la primera foto nueva o, si no llegó ninguna, al encabezado de la mascota.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const itemRefs = useRef<Array<HTMLLIElement | null>>([]);
  // 020 (T2772): cada tarjeta registra su `open`; «Anterior/Siguiente» cierra la foto actual y abre la vecina de la misma tanda.
  const openers = useRef<Record<number, () => void>>({});
  const [pendingOpen, setPendingOpen] = useState<number | null>(null);
  const openNeighbor = (from: number, direction: 1 | -1): void => setPendingOpen(neighborIndex(from, items.length, direction));
  useEffect(() => {
    if (pendingOpen === null) return;
    openers.current[pendingOpen]?.();
    setPendingOpen(null);
  }, [pendingOpen]);
  const wasLoadingMore = useRef(false);
  const settledCount = useRef(items.length);
  useEffect(() => {
    const target = loadMoreFocusTarget(wasLoadingMore.current, loadingMore, settledCount.current, items.length);
    if (target === 'HEADING') headingRef.current?.focus();
    else if (target !== null) (itemRefs.current[target] ?? headingRef.current)?.focus();
    wasLoadingMore.current = loadingMore;
    if (!loadingMore) settledCount.current = items.length;
  }, [loadingMore, items.length]);
  const counter = limits === null ? null : `${limits.photoCount} de ${limits.maxPhotosPerPet} fotos`;
  const full = limits !== null && limits.photoCount >= limits.maxPhotosPerPet;
  return (
    <section aria-labelledby={`${idPrefix}-title`} className="grid min-w-0 gap-4">
      {headingLevel === 1 ? (
        <PortalHero
          tone="midnight"
          bubble={
            <span className="inline-flex items-center gap-2 rounded-full border border-white/[.1] bg-white/[.1] px-4 py-1.5 text-xs font-semibold tracking-wider text-white backdrop-blur-md">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-lime" />
              Álbum de fotos
            </span>
          }
          heading={
            <Heading id={`${idPrefix}-title`} ref={headingRef} tabIndex={-1} className={`${HERO_TITLE} focus:outline-none focus-visible:ring-2 focus-visible:ring-lime`}>
              Álbum de {petName}
            </Heading>
          }
          description="Guarda y organiza los momentos más especiales de tu mascota en un solo lugar."
        />
      ) : (
        <Heading id={`${idPrefix}-title`} ref={headingRef} tabIndex={-1} className="font-display text-xl tracking-tight text-midnight">
          Álbum de {petName}
        </Heading>
      )}
      {counter === null || limits === null ? null : (
        <div className="grid max-w-md gap-2 rounded-2xl border border-white bg-white/60 px-4 py-3 shadow-sm">
          <p id={`${idPrefix}-count`} className="text-sm font-semibold text-midnight/70">
            {counter}
          </p>
          <div aria-hidden="true" className="h-2 w-full overflow-hidden rounded-full bg-midnight/[.12]">
            <div className="h-full rounded-full bg-forest" style={{ width: `${Math.min(100, Math.round((limits.photoCount / Math.max(limits.maxPhotosPerPet, 1)) * 100))}%` }} />
          </div>
        </div>
      )}
      {full ? (
        <div role="status" className="rounded-2xl border border-forest/20 bg-lime/30 px-4 py-3 text-sm font-semibold text-forest">
          <p className="font-semibold">Álbum lleno</p>
          <p>{albumFullText(limits.photoCount, limits.maxPhotosPerPet)}</p>
        </div>
      ) : null}
      {batchNotice === null ? null : (
        <p role="status" className="rounded-2xl border border-forest/20 bg-lime/30 px-4 py-3 text-sm font-semibold text-forest">{batchNotice}</p>
      )}
      {uploadList === null ? null : <UploadListView idPrefix={idPrefix} headingLevel={headingLevel === 1 ? 2 : 5} {...(uploadHeadingRef === undefined ? {} : { headingRef: uploadHeadingRef })} {...uploadList} />}
      {status === 'LOADING' ? (
        <p role="status" className="text-sm text-slate-800">
          Cargando fotos…
        </p>
      ) : null}
      {status === 'ERROR' || error !== null ? (
        <p role="alert" className="rounded-2xl border border-danger bg-red-50 px-4 py-3 text-sm text-red-900">
          {error ?? 'No se pudo cargar el álbum.'}
        </p>
      ) : null}
      {status === 'READY' && items.length === 0 ? (
        <div className="mx-auto grid max-w-md justify-items-center gap-3 py-8 text-center">
          <span aria-hidden="true" className="flex h-20 w-20 items-center justify-center rounded-full bg-midnight/5 text-midnight/60">
            <Icon name="camera-off" className="h-9 w-9" />
          </span>
          <p className="text-lg font-semibold text-midnight">Aún no hay fotos.</p>
        </div>
      ) : null}
      {items.length === 0 && !(canUpload && !full) ? null : (
        <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
      {canUpload && !full ? (
        <li className="grid min-w-0 content-center justify-items-center gap-2 rounded-3xl border-2 border-dashed border-midnight/[.1] bg-white/50 p-5 text-center transition-colors hover:border-forest sm:aspect-square">
          <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full bg-midnight/5 text-midnight/70">
            <Icon name="image-plus" className="h-7 w-7" />
          </span>
          <label htmlFor={`${idPrefix}-file`} className="text-sm font-semibold text-midnight">
            {UPLOAD_COPY.choose}
          </label>
          <input id={`${idPrefix}-file`} type="file" multiple accept={PHOTO_ACCEPT} disabled={uploading} aria-describedby={`${idPrefix}-file-help`} onChange={(e) => onChoose(Array.from(e.target.files ?? []))} className="w-full min-w-0 text-xs text-slate-800 file:mr-3 file:min-h-12 file:cursor-pointer file:rounded-full file:border-0 file:bg-midnight file:px-5 file:text-xs file:font-semibold file:text-white hover:file:bg-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2" />
          <p id={`${idPrefix}-file-help`} className="text-xs text-midnight/70">
            {UPLOAD_COPY.help}
          </p>
          <Button disabled={uploading || selectedCount === 0} onClick={onUpload}>
            {uploading ? UPLOAD_COPY.uploading : uploadButtonLabel(selectedCount)}
          </Button>
        </li>
      ) : null}
          {items.map((item, index) => {
            const url = urls[item.id];
            return (
              <li key={item.id} ref={(el) => { itemRefs.current[index] = el; }} tabIndex={onLoadMore === undefined ? undefined : -1} className="group relative overflow-hidden rounded-3xl bg-white shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
                <div className="relative">
                  {url === undefined ? (
                    <div className="aspect-square w-full bg-meadow" aria-hidden="true" />
                  ) : (
                    <ImageLightbox
                      idPrefix={`${idPrefix}-lightbox-${item.id}`}
                      title={lightboxAlt('ALBUM', { index: (page - 1) * ALBUM_PAGE_SIZE + index + 1, total, petName, uploadedText: uploadDateText(item.createdAt) })}
                      alt={lightboxAlt('ALBUM', { index: (page - 1) * ALBUM_PAGE_SIZE + index + 1, total, petName, uploadedText: uploadDateText(item.createdAt) })}
                      src={url}
                      {...(onResolveUrl === undefined ? {} : { resolve: () => onResolveUrl(item) })}
                      fallbackRef={headingRef}
                      {...(neighborIndex(index, items.length, -1) === null ? {} : { onPrev: () => openNeighbor(index, -1) })}
                      {...(neighborIndex(index, items.length, 1) === null ? {} : { onNext: () => openNeighbor(index, 1) })}
                      renderTrigger={({ ref, open }) => {
                        openers.current[index] = open;
                        return (
                        <button type="button" ref={ref} aria-label={lightboxTriggerLabel('ALBUM', { index: (page - 1) * ALBUM_PAGE_SIZE + index + 1, total, petName })} onClick={open} className="block min-h-12 min-w-12 w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-terracota">
                          <img src={url} alt={`Foto ${(page - 1) * ALBUM_PAGE_SIZE + index + 1} de ${total} de ${petName}, subida el ${uploadDateText(item.createdAt)}`} loading="lazy" decoding="async" onError={() => onImageError(item)} className="aspect-square w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
                        </button>
                        );
                      }}
                    />
                  )}
                  {url === undefined ? null : (
                    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-4">
                      {/* 020 (T2780, REQ-MED20-008): la tarjeta muestra solo la fecha; el nombre del archivo sigue en los datos y en el nombre accesible de «Borrar». */}
                      <p className="text-sm font-semibold text-white">{uploadDateText(item.createdAt)}</p>
                    </div>
                  )}
                </div>
                {canDelete ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-midnight/5 p-3">
                    {confirmDeleteId === item.id ? (
                      <>
                        <span className="text-sm font-semibold text-slate-900">¿Borrar «{item.originalName}»?</span>
                        <Button variant="danger" onClick={() => onConfirmDelete(item)}>
                          Sí, borrar
                        </Button>
                        <Button variant="secondary" onClick={onCancelDelete}>
                          Cancelar
                        </Button>
                      </>
                    ) : (
                      <button type="button" aria-label={`Borrar ${item.originalName}`} onClick={() => onAskDelete(item.id)} className="min-h-12 rounded-full border border-red-700 bg-white px-5 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">
                        Borrar
                      </button>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {onLoadMore !== undefined ? (
        <p role="status" className="sr-only">
          {status === 'READY' && total > 0 ? `${items.length} de ${total} fotos de ${petName}` : ''}
        </p>
      ) : null}
      {onLoadMore !== undefined ? (
        items.length < total ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-slate-800">{`${items.length} de ${total} fotos`}</span>
            <Button variant="secondary" disabled={loadingMore} ariaLabel={loadingMore ? `Cargando fotos de ${petName}` : `Ver más fotos de ${petName}`} onClick={onLoadMore}>
              {loadingMore ? 'Cargando…' : 'Ver más fotos'}
            </Button>
          </div>
        ) : null
      ) : total > ALBUM_PAGE_SIZE ? (
        <nav aria-label="Páginas del álbum" className="flex items-center justify-between gap-2">
          <Button variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            Anterior
          </Button>
          <span className="text-sm text-slate-800">
            Página {page} de {pages}
          </span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>
            Siguiente
          </Button>
        </nav>
      ) : null}
    </section>
  );
}

/** Contenedor: pide la página de fotos y la URL firmada de cada una; reintenta una vez por imagen si la URL falla. */
/** `embedded` (011, REQ-PET11-002): dentro de la pestaña «Álbum» de la ficha; sin enlace «Volver a la ficha» y con encabezado h4 e ids propios. */
export function PhotoAlbum({ petId, petName, canUpload = false, canDelete = false, embedded = false }: { readonly petId: string; readonly petName: string; readonly canUpload?: boolean; readonly canDelete?: boolean; readonly embedded?: boolean }): JSX.Element {
  const api = useMemo(() => createMediaApi(), []);
  const [items, setItems] = useState<readonly MediaItem[]>([]);
  const [urls, setUrls] = useState<Readonly<Record<string, string>>>({});
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<'LOADING' | 'READY' | 'ERROR'>('LOADING');
  const [error, setError] = useState<string | null>(null);
  const [limits, setLimits] = useState<AlbumLimits | null>(null);
  // 017 (T2353): la tanda de subida es una cola (`upload-queue.ts`); `files` guarda los `File` elegidos por id y `repaint` vuelve a pintar ante cada cambio de la cola.
  const queue = useRef<UploadQueue | null>(null);
  const files = useRef<Map<string, File>>(new Map());
  const batch = useRef(0);
  const [, repaint] = useReducer((n: number) => n + 1, 0);
  const [focusRow, setFocusRow] = useState<{ readonly id: string } | null>(null);
  const uploadHeading = useRef<HTMLHeadingElement>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);
  const retried = useRef<Set<string>>(new Set());

  /** `getAlbumLimits`: contador y estado «Álbum lleno»; un fallo deja el contador oculto (el servidor sigue aplicando el tope). */
  const loadLimits = useCallback(async (): Promise<void> => {
    try {
      setLimits(await api.albumLimits(petId));
    } catch {
      setLimits(null);
    }
  }, [api, petId]);

  const load = useCallback(async (): Promise<boolean> => {
    setStatus('LOADING');
    retried.current = new Set();
    setError(null);
    try {
      const result = await api.list(petId, 'PHOTO', page);
      setItems(result.items);
      setTotal(result.total);
      setUrls({});
      const access = await Promise.all(result.items.map(async (item) => [item.id, (await api.access(petId, item.id)).url] as const));
      setUrls(Object.fromEntries(access));
      setStatus('READY');
      return true;
    } catch (e) {
      setError(mediaProblemMessage(e instanceof MediaApiError ? e.code : undefined));
      setStatus('ERROR');
      return false;
    }
  }, [api, petId, page]);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    void loadLimits();
  }, [loadLimits]);

  // El cierre de cada corrida recarga la página y el contador UNA vez (nunca por foto); siempre con las últimas funciones.
  const finishRun = useRef<() => Promise<void>>(async () => undefined);
  finishRun.current = async () => {
    setPage(1);
    await Promise.all([load(), loadLimits()]);
  };
  useEffect(() => () => queue.current?.dispose(), []);
  useEffect(() => {
    if (focusRow === null) return;
    (document.getElementById(`${embedded ? 'pet-album' : 'album'}-up-row-${focusRow.id}`) ?? document.getElementById(`${embedded ? 'pet-album' : 'album'}-file`))?.focus();
  }, [focusRow, embedded]);

  const choose = (picked: readonly File[]): void => {
    if (queue.current?.isRunning() === true) return;
    queue.current?.dispose();
    batch.current += 1;
    files.current = new Map();
    // 020 (T2778, AD-20-11): solo entra el menor entre el tope de la tanda y el cupo; lo sobrante se descarta con aviso y no se encola.
    const plan = planAlbumBatch(picked.length, limits);
    setBatchNotice(plan.notice);
    const entries: UploadEntry[] = picked.slice(0, plan.accept).map((file, index) => {
      const id = `b${batch.current}-${index}`;
      files.current.set(id, file);
      return { id, name: file.name, sizeBytes: file.size, mime: file.type };
    });
    queue.current =
      entries.length === 0
        ? null
        : createUploadQueue({
            entries,
            remaining: limits === null ? null : Math.max(0, limits.maxPhotosPerPet - limits.photoCount),
            send: async (entry, report) => {
              const file = files.current.get(entry.id);
              if (file === undefined) throw new PhotoReexportError('DECODE');
              const payload = await reexportPhoto(file, browserPhotoPort());
              report('UPLOADING');
              await api.upload(petId, 'PHOTO', payload.blob, payload.name);
            },
            scheduler: browserScheduler,
            onFinish: () => finishRun.current(),
            onChange: repaint,
          });
    setError(null);
    repaint();
  };

  const startUpload = (): void => {
    const current = queue.current;
    if (current === null || current.isRunning() || current.isFinished()) return;
    uploadHeading.current?.focus();
    void current.start();
  };

  const finishBatch = (): void => {
    queue.current?.dispose();
    queue.current = null;
    files.current = new Map();
    setFocusRow({ id: '' });
    repaint();
  };

  const uploadList = (): NonNullable<PhotoAlbumViewProps['uploadList']> | null => {
    const current = queue.current;
    if (current === null) return null;
    return {
      rows: current.rows(),
      summary: current.summary(),
      progress: current.progress(),
      canRetryAll: current.canRetryAll(),
      finished: current.isFinished(),
      canRemoveQueued: !current.isRunning() && !current.isFinished(),
      onRetry: (id) => {
        setFocusRow({ id });
        void current.retry(id);
      },
      onRetryFailed: () => void current.retryFailed(),
      onRemove: (id) => {
        const rows = current.rows();
        const at = rows.findIndex((r) => r.id === id);
        const next = rows[at + 1] ?? rows[at - 1];
        current.remove(id);
        setFocusRow({ id: next?.id ?? '' });
      },
      onFinish: finishBatch,
    };
  };

  const remove = async (item: MediaItem): Promise<void> => {
    setConfirmDeleteId(null);
    try {
      await api.remove(petId, item.id);
      await Promise.all([load(), loadLimits()]);
    } catch (e) {
      setError(mediaProblemMessage(e instanceof MediaApiError ? e.code : undefined));
      setStatus('READY');
    }
  };

  const onImageError = (item: MediaItem): void => {
    if (retried.current.has(item.id)) return;
    retried.current.add(item.id);
    api.access(petId, item.id).then(
      (access) => setUrls((current) => ({ ...current, [item.id]: access.url })),
      () => undefined,
    );
  };

  return (
    <div className="grid min-w-0 gap-4">
      {embedded ? null : (
        <BackLink to="/">Volver a la ficha</BackLink>
      )}
      <PhotoAlbumView
        {...(embedded ? { headingLevel: 4 as const, idPrefix: 'pet-album' } : {})}
        petName={petName}
        items={items}
        urls={urls}
        page={page}
        total={total}
        status={status}
        error={error}
        onPage={setPage}
        onImageError={onImageError}
        onResolveUrl={async (item) => (await api.access(petId, item.id)).url}
        limits={limits}
        canUpload={canUpload}
        canDelete={canDelete}
        uploading={queue.current?.isRunning() === true}
        selectedCount={queue.current === null || queue.current.isFinished() ? 0 : queue.current.progress().total}
        uploadList={uploadList()}
        batchNotice={batchNotice}
        uploadHeadingRef={uploadHeading}
        confirmDeleteId={confirmDeleteId}
        onChoose={choose}
        onUpload={startUpload}
        onAskDelete={setConfirmDeleteId}
        onConfirmDelete={(item) => void remove(item)}
        onCancelDelete={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
