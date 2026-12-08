/**
 * Semilla de los personajes de presentacion («operadores») de Sugerencias (022, T3314; REQ-SUG22-003): los 4 mensajes del inbox (Mara, Munchies, Pancho y Mota), SIN foto (los binarios no se versionan,
 * D22-12; las fotos se suben desde `/admin`). Texto de cara al usuario, no personas reales. Identificadores FIJOS (UUID v4) para que la semilla sea idempotente y verificable. Dominio puro.
 *
 * @implements REQ-SUG22-003, REQ-SUG22-011, EDGE-022-008
 */
export interface SeedOperator {
  readonly id: string;
  readonly name: string;
  readonly message: string;
  readonly position: number;
}

export const DEFAULT_SUGGESTION_OPERATORS: readonly SeedOperator[] = [
  { id: 'a1b2c3d4-0001-4000-8000-000000000001', name: 'Mara', position: 1, message: '¡Tienes suerte! Mara tomó tu requerimiento. Es la más juiciosa del equipo y lleva todos sus deberes al día. Tu idea ya está anotada en su libreta y priorizada para revisión inmediata.' },
  { id: 'a1b2c3d4-0002-4000-8000-000000000002', name: 'Munchies', position: 2, message: '¡Ups! Tu requerimiento cayó en manos de Munchies. El pillo oficial de la oficina. Entre lanzar bolas de papel y sabotear teclados, promete revisar tu sugerencia… en cuanto termine su ronda de travesuras.' },
  { id: 'a1b2c3d4-0003-4000-8000-000000000003', name: 'Pancho', position: 3, message: '¡Genial! Pancho recibió tu requerimiento. Tiene toda la actitud del mundo para ayudarte, pero tenle paciencia: si pasa alguien a saludarlo o ve otro perrito, tu idea quedará en pausa unos minutos.' },
  { id: 'a1b2c3d4-0004-4000-8000-000000000004', name: 'Mota', position: 4, message: '¡Listo! Mota (y su humano) tienen tu requerimiento. Es algo tímida con los extraños y solo atiende desde su puesto favorito: las piernas de su papá. Ya está maullando las instrucciones para procesarlo.' },
];
