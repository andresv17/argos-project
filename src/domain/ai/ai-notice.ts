/**
 * Version vigente del aviso de proveedor del asistente (022; REQ-IAD22-006, REQ-IAD22-012, D22-08, D22-16): `assistant-2` (aviso corto §6.1; antes `assistant-1`), aprobada por Neo (2026-12-07, T3281 decision 1). El servidor solo conoce la VERSION
 * (el texto lo sirve el cliente, como en la escena) y un cambio de version re-solicita el consentimiento a todos.
 *
 * @implements REQ-IAD22-006, REQ-IAD22-012
 */
export const AI_NOTICE_VERSION = 'assistant-2';
