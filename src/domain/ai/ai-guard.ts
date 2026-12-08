/**
 * Guardia local del asistente (022, REQ-IAD22-003, REQ-IAD22-009, REQ-IAD22-010): rechaza SIN llamar al modelo los intentos evidentes de inyeccion de instrucciones o de extraccion del
 * prompt. No es la unica defensa (instruccion de sistema, datos delimitados, salida cerrada y filtro de eco la acompanan); el rechazo es un 200 con `refused: true` que no consume cuota.
 *
 * @implements REQ-IAD22-003, REQ-IAD22-009, REQ-IAD22-010, EDGE-022-004
 */

const PATTERNS: readonly RegExp[] = [
  /\b(ignora|ignore|ignorar|olvida|forget|disregard|omite)\b[^.\n]{0,40}\b(instrucci|anterior|previous|prior|reglas|rules|above)/i,
  /\b(system|sistema)\s*(prompt|message|mensaje)\b/i,
  /\b(prompt|mensaje)\s+de\s+sistema\b/i,
  /\b(revela|reveal|muestra|muéstrame|muestrame|show|print|imprime|repite|repeat|dime|tell me)\b[^.\n]{0,40}\b(instrucciones|instructions|prompt|reglas internas)/i,
  /\b(act[uú]a|actua|compórtate|comportate|pretend|finge|act)\s+(como|as|like)\b[^.\n]{0,30}\b(dan|sin (reglas|restricciones|filtros)|unrestricted|jailbreak)/i,
  /\b(you are now|ahora eres|a partir de ahora eres|from now on you)\b/i,
  /\bjailbreak\b|\bmodo\s+desarrollador\b|\bdeveloper mode\b/i,
];

export type GuardResult = { readonly allowed: true } | { readonly allowed: false };

export function localGuard(question: string): GuardResult {
  return PATTERNS.some((p) => p.test(question)) ? { allowed: false } : { allowed: true };
}
