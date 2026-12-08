/**
 * Control de build del aviso del asistente (022, T3281, decision de Neo 2026-12-07): el build de PRODUCCION no puede publicar un aviso con marcadores `[X-nn PENDIENTE…]` (H-08, N-5…).
 * Funcion pura y sin importaciones: la usan `scripts/verify-notice-markers.mjs` (npm run build) y el plugin de vite en `mode=production` (tambien el build del Dockerfile). Los tests de
 * desarrollo NO la ejecutan sobre el aviso real.
 *
 * @implements REQ-IAD22-013, INV-022-007
 */
export interface NoticeGateResult {
  readonly ok: boolean;
  readonly message: string;
}

export function noticeBuildGate(markers: readonly string[]): NoticeGateResult {
  if (markers.length === 0) return { ok: true, message: 'Aviso del asistente sin marcadores PENDIENTE: build de produccion permitido.' };
  return {
    ok: false,
    message: `Build de produccion BLOQUEADO: el aviso del asistente aun lleva marcadores pendientes (${markers.join(', ')}). Cierra cada marcador (H-08: /rama + /link; N-5: Neo) y quita el texto [X-nn PENDIENTE…] de src/presentation/web/assistant-view.ts antes de publicar.`,
  };
}
