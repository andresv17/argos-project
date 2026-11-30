# Acta Oracle — Feature 016, Bloque B (GH #95), T2220..T2225 — 2026-11-30

Rama `016-centro-notificaciones-tipi` @ `c207976` (HEAD sin commits nuevos; todo el bloque está sin commit). Auditoría de solo lectura.

## Veredicto: CUMPLE (sin CRIT, ALTA ni MEDIA; 2 BAJA y 4 INFO)

## Compuertas de etapa 1 (ejecutadas por Oracle en disco)
| Compuerta | Resultado |
|---|---|
| `npx tsc --noEmit` | rc=0 |
| `vitest run` (4 archivos nuevos + tests/integration/persistence, emergency-012, contracts) | rc=0; 109 archivos pasan, 3 omitidos; 1692 pasan, 352 omitidos |
| `bash scripts/verify-oracles.sh` | rc=0, 793 archivos, 0 débiles |
| `bash scripts/verify-traceability.sh --feature 016` | rc=0, CUMPLE, pureza 0 violaciones |
| `compile-contracts.sh --feature 016 --out <scratchpad>/g/out-v40-oracle` | rc=0; `diff -r` contra `src/generated/v40` sin diferencias |
| PostgreSQL | NO EJECUTADO (sin `TEST_DATABASE_URL`). Pendiente de CI; no se marca verde. Las 18 pruebas PG y el EXPLAIN PG siguen pendientes. |
No se corrió `npm run test:gate` ni la suite completa (§7).

## Puntos pedidos
- (a) Paridad de migraciones: `0047` (SQLite) y `0043` (PG) tienen las mismas columnas, los mismos CHECK (categoría, target_kind, longitudes, coherencia pet/household) y los 7 índices idénticos. Únicas diferencias: `STRICT` y `INTEGER` en SQLite frente a `SMALLINT` en PG para booleanos de preferencias (convención declarada). CUMPLE.
- (b) `node:` en `src/domain`: 0 usos (solo aparece la palabra en un comentario de `notification-policy.ts:3`); sin `new Date`, `Date.now` ni `Math.random` en los archivos de dominio nuevos; purity gate 0. CUMPLE.
- (c) Privacidad: `NotificationView` solo expone id, category, type, target, params, createdAt, readAt; sin `dedupe_key`, `source_id`, `pet_id`, destinatario ni actor (prueba lo verifica). El resumen devuelve solo tres enteros. `params` es tabla cerrada por type, sin microchip ni teléfono (≥7 dígitos rechazado, URL rechazada). 404 uniforme con un solo `DomainError('ERR-NOT16-NOT-FOUND')`, `instance` = plantilla de ruta (nunca el id); `Cache-Control: private, no-store` vía `onSend` y `nosniff` de la capa de seguridad; sin ETag/Last-Modified/304 (prueba en `notifications-016.api.spec.ts:247`). Keymaker reportó md5 igual en quickstart. CUMPLE.
- (d) Orden 403→401→429→404→422: guarda CSRF global; `onRequest` autentica (cuentas no ACTIVE = 401 uniforme); `limiter.consume` antes de resolver el id; `assertNotFoundBudget` antes del use case; 422 se evalúa dentro del use case tras consumir cuota. Pruebas lo cubren (líneas 217-308). CUMPLE con la salvedad H-B-01.
- (e) Predicado único: `ACCESS_PREDICATE` y `alivePredicate` se definen una sola vez en `notification-sql.ts` y se usan en `listSql`, `summarySql`, `markReadSql` y `markAllReadSql`, en la misma sentencia (EXISTS). CUMPLE. El repo en memoria replica la lógica (paridad probada por la suite compartida).
- (f) `src/generated`: solo aparece `src/generated/v40/` nuevo (untracked); ningún archivo rastreado de `src/generated` cambió; v40 reproducible sin deriva. CUMPLE.
- (g) Sin commit (HEAD `c207976`); `git status` sin cambios en `contracts/` ni en `specs/016-*`. Cambios rastreados fuera del bloque (`specs/005.../tasks.md`, logs, etc.) preexistentes al encargo y no tocados por el Bloque B; los ajustes a pruebas de persistencia/codegen-drift son de conteos y última migración, como declaró Keymaker. CUMPLE.

## Hallazgos
- **H-B-01 (BAJA)** `notifications.routes.ts:42-56`: un `notificationId` con >100 caracteres o `%` inválido lo rechaza el router antes de los ganchos; responde 404 sin pasar por CSRF (403), sesión (401) ni cuota (429). Un cliente sin sesión o sin `X-Argos-Request` recibe 404 en vez de 403/401, y esos intentos no consumen cuota. Sin fuga de datos (el 404 es el uniforme) y declarado por Keymaker; el cuerpo no distingue. Recomendación: documentarlo en el contrato como excepción o aceptarlo.
- **H-B-02 (BAJA)** La misma ruta de `frameworkErrors` omite CSP y `Referrer-Policy` (declarado en el docblock). Aceptable para JSON `no-store` + `nosniff`.
- **H-B-03 (INFO)** `params.actorLabel` y `petName` son texto libre de terceros (actor) que el contrato permite en la respuesta; pasan `TEXT_POLICY`, sin dígitos largos ni URL; el sustituto «Un miembro de tu Tipi» al borrar actor queda para T2282. No es incumplimiento en este bloque.
- **H-B-04 (INFO)** PostgreSQL sin verificar en este entorno: pruebas de paridad PG omitidas y EXPLAIN PG pendiente; exigir CI con `TEST_DATABASE_URL` antes de T2226.
- **H-B-05 (INFO)** El índice `notifications_inbox (recipient, read_at, created_at DESC, id)` no sirve el `ORDER BY created_at DESC, id DESC` (ver opinión 6).
- **H-B-06 (INFO)** `limiter.live()` re-escribe el mapa en cada consulta de cuota; el costo es O(eventos por ventana ≤120) y acotado por `setBounded`; sin acción.

## Opinión para /architect (recomendación, no decisión)
- **Punto 5, acceso por categoría.** El predicado actual da acceso a la mascota por titular o co-propietario ACTIVE para todas las categorías, y añade miembro ACTIVE del hogar asignado solo para `ACTIVITY`. Lo considero coherente con la minimización (CAREGIVER y HEALTH_QR son potestad de cuidado). Recomiendo: (i) escribir la regla por categoría literalmente en `REQ-NOT16-010` y en `data-model.md` para que no dependa de la implementación; (ii) añadir una prueba por cada type de la matriz de destinatarios (hoy la regla se ejerce por categoría, no por type); (iii) confirmar que `ACTION_REQUIRED` con `pet_id` (p. ej. `PROMOTED_TO_PRINCIPAL`, `DISPUTE_*`) debe seguir exigiendo acceso a la mascota, y que las contrapartes sin acceso usan `pet_id` nulo (clase DIRECTED), pues si un emisor del Bloque C guardara `pet_id` para ellas la fila quedaría oculta.
- **Punto 6, orden de índices.** El EXPLAIN de Keymaker muestra que el planner usa `notifications_recipient_household` más un TEMP B-TREE, porque `read_at` es la 2.ª columna de `notifications_inbox`. Con el tope por destinatario el costo es mínimo (0,21 ms con 24 000 filas), así que no es urgente. Recomiendo que /architect decida entre (A) mantener el índice del data-model y aceptar el sort acotado por el tope, o (B) cambiar a `(recipient_user_id, created_at DESC, id DESC)` más el parcial de pendientes, que sirve lista y paginación por cursor; (B) es barato ahora porque la migración aún no está fusionada (después sería otra migración). Decidir con el EXPLAIN de PostgreSQL de CI delante, no solo el de SQLite.
- **Punto 7, renovación de sesión en summary frente a INV-AUTH2-002.** Hoy las cuatro rutas llaman `authenticate.execute(token)` sin `renew:false`, así que `GET /summary` renueva `lastActivityAt`. Si la SPA refresca el resumen de forma automática (REQ-NOT16-004: al cargar, al abrir el panel, tras acciones, y la parte de Q16-07), un refresco no iniciado por la persona prolongaría la sesión y chocaría con `noPollingInUi` y la excepción E-12. Recomiendo: que el contrato de `summary` admita `X-Argos-Renewal: 1` con `renew:false` (precedente `media/access`), que la SPA lo envíe solo en refrescos pasivos (foco, temporizador) y no en los provocados por una acción de la persona, y que la 016 lo declare como excepción nueva firmada por Neo. Esto requiere cambio de contrato (nivel /architect + Neo); Keymaker no debe implementarlo antes. No es bloqueante para T2226 si ningún refresco pasivo existe todavía en el Bloque B (no existe: no hay UI de insignia en este bloque), pero sí lo es para el Bloque que añada el refresco.

## Trazabilidad
Bitácora Oracle: `claude/log-oracle.md`; bus: `claude/registro-proceso-argos.md`.
