/**
 * Aviso contextual de espera (021, T3030; GH:#138; REQ-PER21-005, DD-21-07): si una carga sigue pendiente a los 4 s se muestra una sola vez el texto amable, sin mencionar el nivel
 * gratuito ni alarmar. Este módulo es puro: el temporizador lo entrega el planificador autorizado de la interfaz (`browser-scheduler.ts`) y aquí solo se fija la regla.
 *
 * @implements REQ-PER21-005
 */
export const WAIT_NOTICE_DELAY_MS = 4000;
export const WAIT_NOTICE_TEXT = 'Conectando con el servidor, esto puede tardar unos segundos...';

/** Agenda el aviso a los 4 s y devuelve la función que lo cancela (la carga terminó antes). */
export function scheduleWaitNotice(after: (run: () => void, ms: number) => () => void, show: () => void): () => void {
  return after(show, WAIT_NOTICE_DELAY_MS);
}
