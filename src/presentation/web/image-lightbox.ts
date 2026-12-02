/**
 * Lógica pura del `ImageLightbox` único (Feature 017, T2352; REQ-MED17-001, EDGE-017-006, SC-017-007; diseño de `/sati` en `claude/sati-017-T2350-2026-12-01.md` §2): máquina de estados de carga y
 * reintento, decisiones de cierre y devolución del foco, tipo de error, copy, mapa de superficies y nombres de los disparadores. Sin DOM, sin temporizadores y sin red: el componente
 * `components/ImageLightbox.tsx` solo aplica estas decisiones. No usa `blob:` ni URLs públicas nuevas.
 *
 * @implements REQ-MED17-001, EDGE-017-006, SC-017-007
 */
import { sceneAltText } from './scene-view.ts';

export type LightboxStatus = 'CLOSED' | 'LOADING' | 'READY' | 'ERROR';
export type LightboxErrorKind = 'LOAD' | 'GONE' | 'FORBIDDEN';

export interface LightboxState {
  readonly status: LightboxStatus;
  /** Intento vigente: un resultado de otro intento (obsoleto) se descarta. */
  readonly attempt: number;
  /** 1 si ya se usó el único reintento automático de esta apertura (URL firmada caducada). */
  readonly autoRetried: 0 | 1;
  readonly error: LightboxErrorKind | null;
}

export type LightboxEvent =
  | { readonly type: 'OPEN' }
  | { readonly type: 'LOADED'; readonly attempt: number }
  | { readonly type: 'FAILED'; readonly attempt: number; readonly kind: LightboxErrorKind }
  | { readonly type: 'RETRY' }
  | { readonly type: 'CLOSE' };

export const LIGHTBOX_CLOSED: LightboxState = { status: 'CLOSED', attempt: 0, autoRetried: 0, error: null };

export function lightboxReducer(state: LightboxState, event: LightboxEvent): LightboxState {
  switch (event.type) {
    case 'OPEN':
      return state.status === 'CLOSED' ? { status: 'LOADING', attempt: state.attempt + 1, autoRetried: 0, error: null } : state;
    case 'CLOSE':
      return { status: 'CLOSED', attempt: state.attempt, autoRetried: 0, error: null };
    case 'LOADED':
      return state.status === 'LOADING' && event.attempt === state.attempt ? { ...state, status: 'READY', error: null } : state;
    case 'FAILED': {
      if (state.status !== 'LOADING' || event.attempt !== state.attempt) return state;
      if (event.kind === 'LOAD' && state.autoRetried === 0) return { status: 'LOADING', attempt: state.attempt + 1, autoRetried: 1, error: null };
      return { ...state, status: 'ERROR', error: event.kind };
    }
    case 'RETRY':
      return state.status === 'ERROR' && state.error === 'LOAD' ? { status: 'LOADING', attempt: state.attempt + 1, autoRetried: 0, error: null } : state;
  }
}

/** Cierra por el fondo solo si el `pointerdown` y el `click` ocurrieron sobre el fondo (arrastrar para seleccionar texto y soltar fuera no cierra). */
export function decideBackdropClose(input: { readonly downOnStage: boolean; readonly clickOnStage: boolean }): boolean {
  return input.downOnStage && input.clickOnStage;
}

/** Al cerrar el foco vuelve al disparador si sigue conectado y, si no, al encabezado de la superficie: nunca a `body`. */
export function lightboxReturnTarget(input: { readonly triggerConnected: boolean }): 'TRIGGER' | 'FALLBACK' {
  return input.triggerConnected ? 'TRIGGER' : 'FALLBACK';
}

/** 404 o `ERR-MEDIA-NOT-FOUND` = ya no existe; 401/403 = sin permiso; cualquier otro (red, 5xx) = fallo de carga reintentable. */
export function lightboxErrorKind(input: { readonly status?: number; readonly code?: string }): LightboxErrorKind {
  if (input.status === 404 || input.code === 'ERR-MEDIA-NOT-FOUND') return 'GONE';
  if (input.status === 401 || input.status === 403) return 'FORBIDDEN';
  return 'LOAD';
}

export const LIGHTBOX_COPY = {
  close: 'Cerrar',
  loading: 'Cargando imagen…',
  refreshing: 'Actualizando el acceso a la imagen…',
  errorLoad: 'No pudimos cargar la imagen. Puede que el acceso haya caducado o que no haya conexión.',
  errorGone: 'Esta imagen ya no está disponible.',
  errorForbidden: 'No tienes permiso para ver esta imagen.',
  retry: 'Reintentar',
} as const;

export type LightboxSurfaceId = 'PET_PROFILE' | 'ACCOUNT_PROFILE' | 'ALBUM' | 'HOUSEHOLD' | 'SCENE' | 'FILES';

export interface LightboxSurface {
  readonly id: LightboxSurfaceId;
  /** Disparador (descripción del control que abre el lightbox). */
  readonly trigger: string;
  /** Origen de la imagen: función de ruta propia o acceso ya existente; nunca una URL pública nueva. */
  readonly source: string;
  /** Destino del foco si el disparador se desmontó durante la vista. */
  readonly fallback: string;
}

export const LIGHTBOX_SURFACES: readonly LightboxSurface[] = [
  { id: 'PET_PROFILE', trigger: 'botón sobre el avatar de la ficha', source: 'avatarImagePath', fallback: 'encabezado de la ficha de la mascota' },
  { id: 'ACCOUNT_PROFILE', trigger: 'botón sobre la foto de perfil de la cuenta', source: 'userAvatarImagePath', fallback: 'encabezado «Foto de perfil»' },
  { id: 'ALBUM', trigger: 'botón sobre cada foto del álbum', source: 'getMediaAccess', fallback: 'encabezado del álbum' },
  { id: 'HOUSEHOLD', trigger: 'botón «Ampliar» de la foto del hogar', source: 'householdPhotoPath', fallback: 'encabezado «Foto del Hogar»' },
  { id: 'SCENE', trigger: 'botón sobre la imagen de Mi Tipi', source: 'sceneImagePath', fallback: 'encabezado «Mi Tipi»' },
  { id: 'FILES', trigger: 'botón «Ver» de las imágenes de Archivos', source: 'getMediaAccess', fallback: 'encabezado «Archivos»' },
];

/** «Archivos»: las imágenes abren en el lightbox y el PDF conserva su visor; el resto de superficies siempre abre. */
export function opensInLightbox(surface: LightboxSurfaceId, mime?: string): boolean {
  return surface === 'FILES' ? mime !== undefined && mime.startsWith('image/') : true;
}

export interface LightboxLabelData {
  readonly name?: string;
  readonly petName?: string;
  readonly index?: number;
  readonly total?: number;
  readonly uploadedText?: string;
  readonly shown?: number;
  readonly originalName?: string;
}

/** Nombre accesible del disparador (sati §2.7). El del hogar es el texto visible «Ampliar»; el de «Archivos» conserva el de «Ver {nombre}» (sin cambio de copy). */
export function lightboxTriggerLabel(surface: LightboxSurfaceId, data: LightboxLabelData): string {
  switch (surface) {
    case 'PET_PROFILE':
      return `Ampliar foto de perfil de ${data.name ?? ''}`;
    case 'ACCOUNT_PROFILE':
      return 'Ampliar tu foto de perfil';
    case 'ALBUM':
      return `Ampliar foto ${data.index ?? 0} de ${data.total ?? 0} de ${data.petName ?? ''}`;
    case 'HOUSEHOLD':
      return 'Ampliar';
    case 'SCENE':
      return 'Ampliar la imagen de Mi Tipi';
    case 'FILES':
      return `Ver ${data.originalName ?? ''}`;
  }
}

/** `alt` heredado de la superficie (nunca vacío): el de la miniatura o, si era decorativa, uno compuesto. */
export function lightboxAlt(surface: LightboxSurfaceId, data: LightboxLabelData): string {
  switch (surface) {
    case 'PET_PROFILE':
      return `Foto de perfil de ${data.name ?? ''}`;
    case 'ACCOUNT_PROFILE':
      return 'Tu foto de perfil';
    case 'ALBUM':
      return `Foto ${data.index ?? 0} de ${data.total ?? 0} de ${data.petName ?? ''}, subida el ${data.uploadedText ?? ''}`;
    case 'HOUSEHOLD':
      return 'Foto de referencia de tu hogar';
    case 'SCENE':
      return sceneAltText(data.shown ?? 0);
    case 'FILES':
      return data.originalName ?? 'Imagen';
  }
}
