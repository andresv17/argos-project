# Acta /oracle — Feature 016, Bloque D (GH #95): T2240..T2245 — 2026-11-30

Auditoría forense en disco, solo lectura y compuertas de etapa 1 (CLAUDE.md §7). HEAD `4705c9b`, cambios sin commit. Sin PostgreSQL, sin `test:gate`, sin repetir el e2e.

## Veredicto: CUMPLE (sin CRIT, ALTA ni MEDIA; 4 BAJA y 3 INFO)

## Compuertas (corridas por /oracle)
| Compuerta | Resultado |
|---|---|
| `npx tsc --noEmit` (incluye `tests/`, por tanto el e2e compila) | rc=0 |
| vitest dirigido (activity, health-qr, due-soon-threshold, emission-016, emission-care-016, repository-parity-016, policy-016) | 7 archivos, 147 passed, 63 skipped (PostgreSQL sin `TEST_DATABASE_URL`), 0 failed |
| `verify-oracles.sh` | 800 archivos, 0 oráculos débiles: CUMPLE; purity 0 violaciones |
| `verify-traceability.sh --feature 016` | CUMPLE |
| `compile-contracts.sh --feature 016 --out <scratchpad>` | rc=0 |
| e2e T2245 | no repetido; reportado 2/2 (puertos 3981/5981); existe y compila |

## Verificación por punto
- (a) Privacidad QR: CUMPLE. `qr-notifications.ts` solo emite `params {petName, occurredAt}`; `dedupeKey` = `QR_SCANNED:<petId interno>:<bucket>`; `sourceId` null; `target.ref` = petId. La programación ocurre en `GetEmergencyCardPublicUseCase` tras cerrar la transacción de lectura y solo si `view !== null`, así que un intento inválido no programa tarea ni escribe. Fallo de emisión: `emitAfterResponse` captura y registra `notification.best_effort_failed` sin identificadores; probado (respuesta intacta, logs sin token ni petId).
- (b) CUMPLE. Los `params` de `QR_SCANNED`/`QR_AUTO_DEACTIVATED` son `P_O` (validación cerrada, `actorLabel` rechazado) y `actorUserId: null`. `MEMBER_LEFT` solo en salida voluntaria (`endMembership`: actor = objetivo; `applyLeave` excluye `accountDeletion`). `OWNER_REQUEST_DECIDED` filtra a los titulares vigentes y no emite si la mascota ya no existe.
- (c) CUMPLE. Paso 4 del barrido: ventana `[hoy, hoy+15 d]` (SQL de repos y evaluador), `NOTIFICATION_DUE_SOON_THRESHOLD_DAYS` = 15 igualado al evaluador por prueba unitaria, sin job nuevo (mismo `runNotificationSweep`), UoW por lote con `lockTimeoutMs: NOTIFICATION_SWEEP_LOCK_TIMEOUT_MS`, presupuesto y keyset por mascota, fallo de lote no aborta. Tope: `evictionCandidateSql` y repo en memoria excluyen tipos de barrido con `created_at >= createdAt − 29 d`; `NOTIFICATION_SWEEP_PROTECT_DAYS` = 14 + 15 = 29 < 30. Clave `<tipo>:<id>:<fecha>:15`.
- (d) CUMPLE. `scene-run-use-case.ts` emite solo con `current.householdId !== null`, dentro de la transacción de publicación.
- (e) CUMPLE. Cambios de T2241 justificados: filtro `petId === PET` en DEWORMING (la fixture trae una 2.ª mascota con vencimiento 2026-12-01; el barrido la avisa correctamente); EDGE-016-030 con `recipientUserId|dedupeKey` (REQ-EMI16-011: `UNIQUE (recipient_user_id, dedupe_key)`), conservando los conteos por fecha; `toBeDefined()` reemplazados por aserciones fuertes (`petName`, `criticalAllergies`, error uniforme). Ninguna aserción de comportamiento debilitada; el discriminante `collection: 'vaccinations'` corrige el INPUT, no el oráculo. 0 `toBeDefined/toBeTruthy` en las 5 specs del bloque.
- (f) CUMPLE. Guardas de regresión (purga a vencimiento+15 d, reclamación >14 d, token inválido sin escritura, tope pasado 29 d) verdes en memoria y SQLite.
- (g) CUMPLE. El e2e no depende de código defectuoso (log: «Sin defecto de src/»; los 2 errores fueron del propio test). Cubre SC-016-011 (RECORD_CREATED y ALBUM_PHOTO_ADDED a la cotitular, autora excluida, sin dato clínico) y SC-016-012 (QR_SCANNED ≤2 por bucket, token inválido sin escritura, sin IP/agente/token). SCENE_CHANGED, DUE_SOON y QR_AUTO_DEACTIVATED quedan cubiertos solo por integración.
- (h) PostgreSQL: SIN VERIFICAR (CI). SQL del tope (`evictionCandidateSql` con `type IN (...) AND created_at >= $n`) y `sweepPetIdsWithDueRecords` (UNION con subconsulta con alias `due`, `pet_id > $3`, columnas generadas TEXT) revisados por lectura, coherentes con SQLite; sin ejecución real.

## Hallazgos
- BAJA-1: faltan pruebas de los negativos (escena personal `householdId` nulo no avisa; expulsión no emite `MEMBER_LEFT`; `OWNER_REQUEST_DECIDED` no llega a quien perdió acceso). El código los cumple; no hay guarda de regresión.
- BAJA-2: el e2e necesita `PHONE_HMAC_KEY` y `ARGOS_PUBLIC_BASE_URL` por entorno del comando (sin ellas las rutas de la ficha no se registran); en CI `playwright.config.ts` debe aportarlas o la prueba fallará allí.
- BAJA-3: `lastBucketByScope` solo poda buckets pasados al llegar a 1000 fichas; con más de 1000 fichas escaneadas en un mismo bucket el mapa crece (acotado por fichas activas por hora).
- BAJA-4: `MEMBER_LEFT` de titular usa `dedupeKey` con `now` (`MEMBER_LEFT:<petId>:<now>`); válido por bloqueo de mascota, pero no es idempotente ante reintento con otro reloj.
- INFO-1: interpretaciones de Neo pendientes de firma (declaradas en `activity-notifications.ts`): SCENE_CHANGED solo de hogar, INVITE_ACCEPTED solo de hogar, MEMBER_LEFT solo voluntaria.
- INFO-2: `QR_AUTO_DEACTIVATED` no excluye al titular que provocó la desactivación (automática, `actorUserId` null): coherente con la spec.
- INFO-3: quickstart §D por HTTP no recorrido; T2244 `[LOCAL]` cerrada salvo ese punto.

## Preconditions
T2240: verificación ligera registrada en `claude/log-trinity.md` y `claude/log-rama.md` (sin acta nueva, Q16-14 = A). Sin cambio de contrato.

Sin [x]; las firmas de T2240..T2246 son de Neo.
