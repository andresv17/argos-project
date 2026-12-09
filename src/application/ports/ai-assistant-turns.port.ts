/**
 * Puerto de persistencia del historial del asistente del dueno (022, Bloque I, enmienda E1; T3435; D22-17, D22-20; REQ-IAD22-016, REQ-IAD22-017, REQ-IAD22-018, REQ-IAD22-024, INV-022-012, INV-022-013):
 * tabla `ai_assistant_turns`, UNICO lugar donde vive el texto de preguntas y respuestas (nunca en `ai_usage`, auditoria ni logs). Una lista por (usuario, mascota); retencion N turnos O D dias, lo primero.
 * Todo es `Promise` (INV-ARCH-005) y corre dentro de la transaccion de la unidad de trabajo.
 *
 * @implements REQ-IAD22-016, REQ-IAD22-017, REQ-IAD22-018, REQ-IAD22-024, INV-022-012, INV-022-013, INV-ARCH-005
 */

export interface AssistantTurnRow {
  readonly id: string;
  readonly userId: string;
  readonly petId: string;
  readonly question: string;
  readonly answer: string;
  readonly refused: boolean;
  /** ISO 8601 UTC con milisegundos (orden lexicografico = orden cronologico). */
  readonly createdAt: string;
}

export interface AssistantTurnRepository {
  insert(row: AssistantTurnRow): Promise<void>;
  /** Los ultimos `limit` turnos del par (usuario, mascota) con `createdAt >= sinceIso`, del mas antiguo al mas reciente (la lectura NUNCA sirve vencidos). */
  listRecent(userId: string, petId: string, sinceIso: string, limit: number): Promise<AssistantTurnRow[]>;
  /** Retencion al insertar: borra del par los vencidos (`createdAt < sinceIso`) y los que excedan los `keep` mas recientes; devuelve el conteo. */
  trimPair(userId: string, petId: string, sinceIso: string, keep: number): Promise<number>;
  /** Borrado a peticion o por perdida de acceso: todas las filas del par; devuelve el conteo. */
  deleteByUserPet(userId: string, petId: string): Promise<number>;
  /** Retiro del consentimiento o baja: todas las filas del usuario; devuelve el conteo. */
  deleteByUser(userId: string): Promise<number>;
  /** Baja de la mascota: todas las filas de la mascota; devuelve el conteo. */
  deleteByPet(petId: string): Promise<number>;
  /** Barrido diario (<= 24 h): borra todo lo anterior a `sinceIso`; devuelve el conteo. */
  purgeBefore(sinceIso: string): Promise<number>;
  /** Mascotas con turnos del usuario (para recomprobar el acceso tras un cambio de hogar/titularidad). */
  listPetIdsOfUser(userId: string): Promise<string[]>;
  /** Usuarios con turnos sobre la mascota. */
  listUserIdsOfPet(petId: string): Promise<string[]>;
}
