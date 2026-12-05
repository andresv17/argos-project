/**
 * Lógica pura del `InfoTip` (020, T2791; REQ-LOC20-001, AD-20-12): ids de los elementos enlazados por ARIA, decisión de cierre por tecla o por clic fuera y colocación del panel dentro del
 * viewport (320 px). Sin DOM, sin temporizadores y sin red.
 */

export const INFO_TIP_MARGIN = 16;
export const INFO_TIP_MAX_WIDTH = 288;
export const INFO_TIP_GAP = 8;

export interface InfoTipIds {
  readonly button: string;
  readonly panel: string;
}

export const infoTipIds = (id: string): InfoTipIds => ({ button: `${id}-button`, panel: `${id}-panel` });

/** `Esc` cierra el panel abierto; cualquier otra tecla se ignora. */
export function infoTipKeyCloses(key: string, open: boolean): boolean {
  return open && key === 'Escape';
}

/** Un clic fuera (ni en el botón ni en el panel) cierra el panel abierto. */
export function infoTipOutsideCloses(input: { readonly open: boolean; readonly insideButton: boolean; readonly insidePanel: boolean }): boolean {
  return input.open && !input.insideButton && !input.insidePanel;
}

export interface Rect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface InfoTipPlacement {
  readonly left: number;
  readonly top: number;
  readonly width: number;
}

/**
 * Posición fija del panel: ancho `min(288, viewport − 2×16)`, borde izquierdo alineado con el botón pero recortado para que el panel nunca salga del viewport; debajo del botón o, si no cabe,
 * encima de él.
 */
export function placeInfoTip(trigger: Rect, viewport: { readonly width: number; readonly height: number }, panelHeight: number): InfoTipPlacement {
  const width = Math.max(0, Math.min(INFO_TIP_MAX_WIDTH, viewport.width - 2 * INFO_TIP_MARGIN));
  const left = Math.min(Math.max(trigger.left, INFO_TIP_MARGIN), Math.max(INFO_TIP_MARGIN, viewport.width - INFO_TIP_MARGIN - width));
  const below = trigger.bottom + INFO_TIP_GAP;
  const fitsBelow = below + panelHeight <= viewport.height - INFO_TIP_MARGIN;
  const above = trigger.top - INFO_TIP_GAP - panelHeight;
  return { left, width, top: fitsBelow || above < INFO_TIP_MARGIN ? below : above };
}

/** El hover abre el tooltip solo con ratón (`pointerType === 'mouse'`); en toque o lápiz no, para que no quede abierto en móvil. */
export function infoTipHoverOpens(pointerType: string): boolean {
  return pointerType === 'mouse';
}

/** Estado del tooltip: abierto y, además, fijado por un clic (sobrevive a salir del puntero y a perder el foco). */
export interface InfoTipState {
  readonly open: boolean;
  readonly pinned: boolean;
}
export type InfoTipEvent = 'enter' | 'leave' | 'focus-in' | 'focus-out' | 'click' | 'escape' | 'outside';

/**
 * Transición pura (021, T3058; REQ-PRF21-003): hover y foco abren; el clic sobre lo que ya abrieron lo FIJA en vez de cerrarlo (lección H-1 de T3078) y un segundo clic lo suelta;
 * salir del puntero o perder el foco cierran solo si no está fijado; `Esc` y el clic fuera siempre cierran.
 */
export function nextInfoTipState(state: InfoTipState, event: InfoTipEvent): InfoTipState {
  switch (event) {
    case 'enter':
    case 'focus-in':
      return { open: true, pinned: state.pinned };
    case 'leave':
    case 'focus-out':
      return state.pinned ? state : { open: false, pinned: false };
    case 'click':
      return state.pinned ? { open: false, pinned: false } : { open: true, pinned: true };
    case 'escape':
    case 'outside':
      return { open: false, pinned: false };
  }
}
