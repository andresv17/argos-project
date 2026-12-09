/**
 * Configuracion del driver del asistente de IA (022, T3269; D22-11, D22-15): `ARGOS_AI_DRIVER` = `fake` (defecto, desarrollo, CI y produccion mientras no haya acta) o `real` (Vertex AI REST, region `global` por `AI_VERTEX_LOCATION`; en
 * `ai-provider.ts`). `real` solo arranca con `AI_REAL_DRIVER_ACTIVATED = true` (activado por orden de Neo, 2026-12-08) Y `ARGOS_AI_DRIVER=real` explicito; sin la variable, tambien con `NODE_ENV=production`, el driver es `fake` (T3275). Los
 * mensajes de error nunca incluyen el valor recibido. Lee el entorno solo aqui (INV-ARCH-006).
 *
 * @implements REQ-IAD22-008, NFR-022-006, D22-11, D22-15, NFR-022-001, NFR-022-002, NFR-022-003, REQ-VER22-001, SC-022-010
 */

/** Orden de Neo (2026-12-08): activado. Esto solo PERMITE `ARGOS_AI_DRIVER=real`; el defecto sigue siendo `fake` y los interruptores `ai.owner.enabled`/`ai.vet.enabled` nacen en `false`. */
export const AI_REAL_DRIVER_ACTIVATED: boolean = true;

export interface AiConfig {
  readonly driver: 'fake' | 'real';
  readonly projectId: string | null;
  readonly timeoutSeconds: number;
}

const PROJECT_PATTERN = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const DEFAULT_TIMEOUT_SECONDS = 20;

export function loadAiConfig(env: Readonly<Record<string, string | undefined>> = process.env, activated: boolean = AI_REAL_DRIVER_ACTIVATED): AiConfig {
  const driver = env['ARGOS_AI_DRIVER'] ?? 'fake';
  if (driver !== 'fake' && driver !== 'real') throw new Error('ARGOS_AI_DRIVER inválido: use fake o real.');
  const rawTimeout = env['ARGOS_AI_TIMEOUT_SECONDS'];
  const timeoutSeconds = rawTimeout === undefined ? DEFAULT_TIMEOUT_SECONDS : /^[0-9]{1,3}$/.test(rawTimeout) ? Number(rawTimeout) : Number.NaN;
  if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > 60) throw new Error('ARGOS_AI_TIMEOUT_SECONDS inválido: entero de 1 a 60.');
  if (driver === 'fake') return { driver, projectId: null, timeoutSeconds };
  if (!activated) throw new Error('ARGOS_AI_DRIVER=real no arranca: el driver real del asistente no está activado (acta de Neo, T3275).');
  const projectId = env['ARGOS_AI_PROJECT_ID'];
  if (projectId === undefined || !PROJECT_PATTERN.test(projectId) || projectId.includes('..')) throw new Error('ARGOS_AI_PROJECT_ID inválido o ausente.');
  return { driver, projectId, timeoutSeconds };
}

/**
 * Respaldo de DESARROLLO del token de acceso a Vertex AI (orden de Neo 2026-12-08): `ARGOS_AI_LOCAL_ACCESS_TOKEN`, leido SOLO del entorno y SOLO si `NODE_ENV` NO es `production` (en produccion se ignora siempre y se
 * usa el servidor de metadatos). Nunca se persiste, se registra ni se incluye en mensajes de error; un valor con forma invalida (vacio, espacios, > 4096 o con caracteres no imprimibles) se descarta (`null`).
 * Se devuelve aparte de `AiConfig` para que ninguna serializacion de la configuracion pueda arrastrarlo.
 */
export function loadLocalAiAccessToken(env: Readonly<Record<string, string | undefined>> = process.env): string | null {
  if (env['NODE_ENV'] === 'production') return null;
  const raw = env['ARGOS_AI_LOCAL_ACCESS_TOKEN'];
  return typeof raw === 'string' && /^[\x21-\x7e]{8,4096}$/.test(raw) ? raw : null;
}
