/**
 * Puertos de persistencia del asistente de IA (022, T3268; REQ-IAD22-004, REQ-IAD22-007, REQ-IAD22-010, REQ-IAD22-011, REQ-IAD22-012): `ai_usage` (SOLO contadores y costo, nunca texto: INV-022-004) y
 * `ai_consents` (version y fecha del consentimiento por usuario y proposito, D22-16). Todo es `Promise` (INV-ARCH-005). El dia es el dia civil `America/Bogota` (`YYYY-MM-DD`).
 *
 * @implements REQ-IAD22-004, REQ-IAD22-007, REQ-IAD22-010, REQ-IAD22-011, REQ-IAD22-012, INV-022-004, INV-022-009, INV-ARCH-005
 */

export type AiUsageScope = 'OWNER' | 'GLOBAL' | 'COST';
export type AiUsageKind = 'CALL' | 'REFUSAL';
/** Funciones que gastan (filas COST): `VET` se anade con el Bloque G. */
export type AiCostFunction = 'ASSISTANT' | 'SUGGESTIONS' | 'VET';

export interface AiUsageKey {
  readonly scope: AiUsageScope;
  /** OWNER: `user_id`; GLOBAL: `''`; COST: la funcion. */
  readonly subjectKey: string;
  readonly day: string;
  readonly kind: AiUsageKind;
}

export interface AiUsageRepository {
  used(key: AiUsageKey): Promise<number>;
  /** Consumo ATOMICO (`INSERT ... ON CONFLICT DO NOTHING` y `UPDATE ... WHERE count < max`): `true` si sumo una unidad, `false` si ya estaba en el tope. */
  consume(key: AiUsageKey, max: number): Promise<boolean>;
  /** Preguntas netas del mes `YYYY-MM` de un usuario del asistente (023, T3534; suma de sus dias CALL, scope OWNER, sin contar `sug:`/vet); lo cubre la retencion de 62 dias. */
  usedInMonth(userId: string, month: string): Promise<number>;
  /** Devuelve una unidad (fallo del proveedor o rechazo de dominio); nunca baja de 0. */
  release(key: AiUsageKey): Promise<void>;
  /** Suma el costo estimado (micro-USD) y una llamada a la fila COST de la funcion del dia. */
  addCost(fn: AiCostFunction, day: string, micros: number): Promise<void>;
  /** Micro-USD acumulados en el mes `YYYY-MM` por todas las funciones. */
  costOfMonth(month: string): Promise<number>;
  /** Borrado explicito del `scope='OWNER'` del usuario (sin FK) al eliminar la cuenta; devuelve el conteo. */
  deleteOwner(userId: string): Promise<number>;
  /** 023 (T3577, reinicio por usuario): borra los contadores OWNER de `subjectKey` (usuario o `sug:<usuario>`) desde `fromDay` (`YYYY-MM-DD`, inclusive); solo numeros. Devuelve el conteo. */
  resetOwner(subjectKey: string, fromDay: string): Promise<number>;
  /** 023 (T3577): fija el contador de la clave (upsert). Solo la linea base del reinicio de sugerencias la usa. */
  setCount(key: AiUsageKey, count: number): Promise<void>;
  /**
   * 023 (T3616/T3619, D23-25 a): contador de VIDA del enlace del veterinario (`share_link_ai_usage`, FK `ON DELETE CASCADE` a `share_links`: desaparece con el enlace, sin barrido de 35/62 dias).
   * `consumeLinkTotal` suma una unidad solo si `count < max` (atomico); `releaseLinkTotal` la devuelve (fallo del proveedor); `usedLinkTotal` lee sin escribir.
   */
  consumeLinkTotal(linkId: string, max: number): Promise<boolean>;
  releaseLinkTotal(linkId: string): Promise<void>;
  usedLinkTotal(linkId: string): Promise<number>;
  /** Retencion de 62 dias: borra los dias anteriores a `day` de cualquier ambito; devuelve el conteo. */
  purgeBefore(day: string): Promise<number>;
}

/** `AI` = consentimiento unico (E1, D22-19, `ai-1`); `ASSISTANT` y `SUGGESTIONS` son los antiguos por proposito (no se reutilizan; solo se borran al retirar). */
export type AiConsentPurpose = 'ASSISTANT' | 'SUGGESTIONS' | 'AI';

export interface AiConsentRepository {
  find(userId: string, purpose: AiConsentPurpose, noticeVersion: string): Promise<{ readonly grantedAt: string } | null>;
  /** Idempotente: repetir la misma version conserva el primer instante. */
  grant(userId: string, purpose: AiConsentPurpose, noticeVersion: string, grantedAt: string): Promise<void>;
  /** Retiro (ai-assistant 0.2.0, INV-022-009): borra TODAS las versiones del proposito para el usuario; idempotente; no toca contadores ni otros propositos. */
  withdraw(userId: string, purpose: AiConsentPurpose): Promise<void>;
}
