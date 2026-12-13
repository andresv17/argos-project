# Diseño: motivo de baja TEST_ACCOUNT y reserva de username a 30 días (Feature 023, #164)

Autor: Architect. Fecha: 2026-12-13. Orden: Neo vía Morpheus. Solo documentación y borrador de contrato; sin código, sin commit, sin push.

## (a) Cambios exactos a spec y data-model (aplicados, no firmados)

`specs/023-invitaciones-carne-novedades-pulido/spec.md`
- Tabla D23-05 (línea 38): la reserva pasa a 30 días desde la baja; el historial de la traza sigue en 36 meses.
- D23-22 (línea 55) y REQ-AUT23-013 (línea 122): «reserva del username por 30 días».
- Detalle D23-05 (b): plazo 30 días (`reserved_until` = `removed_at` + 30 días); ya no comparte reloj con `purge_after`. Se sustituyó la frase de la alternativa de 12 meses por el registro de la decisión de Neo.
- Detalle D23-05 (c) NUEVO: reserva e historial separados; varias filas históricas por `username`, cada una con `id` de traza propio generado por la plataforma; /admin las lista todas; la traza sigue sin guardar el id de la cuenta (INV-023-002).
- REQ-USR23-013: «30 días desde la baja».
- REQ-USR23-008: enum de `reason` añade TEST_ACCOUNT «Usuario de prueba».
- EDGE-023-017: 30 días; pasado el plazo el nombre queda libre y /admin muestra la fila histórica Inactivo y la viva con ids distintos.
- Sin cambio (a propósito): REQ-USR23-005 e INV-023-002 mantienen «36 meses» porque hablan del historial.

`data-model.md` (sección `user_existence_trace`): nueva columna `reserved_until NULL`; índice único de `username_key` solo entre filas vivas; varias filas dadas de baja con el mismo `username_key`; la reserva se evalúa por `reserved_until > ahora` (sin barrido); numeración 0077/0081.

`plan.md` (líneas 12/28/34): menciones de 36 meses ajustadas a «historial 36 meses, reserva 30 días» y a la migración.

`tasks.md`: T3586 reescrita a 30 días (no toca su casilla). Nuevas tareas (sin marcar): T3830 [IMPL] migración y reserva, T3831 [CONTRACT] firma de Neo de admin-users 0.1.3, T3832 [IMPL] motivo TEST_ACCOUNT, T3833 [AUDIT] `/rama`. T3572 (firmada, histórica) y T3573/T3574 no se tocaron: T3573 sigue describiendo la migración original 0059/0063; T3830 es su delta.

`contracts/README.md`: fila nueva de admin-users 0.1.3 DRAFT.

## (b) Contratos afectados y firma

- Motivo: el enum `reason` vive SOLO en `deactivateUser` de admin-users (`admin-users-0.1.2.openapi.yaml:96`, copia en 0.1.0 y 0.1.1). Código que lo replica: `src/domain/account/user-existence-trace.ts:17-18` (`DEACTIVATION_REASONS`, validado en `admin-user-deactivation-use-case.ts:38`), `src/presentation/admin/users-api.ts:13`, `src/presentation/admin/users-view.ts:29` (etiquetas) y los tipos generados `src/generated/v45|v46/api/openapi-types.ts`. La auditoría guarda el código en `metadata.reason`, sin esquema de contrato propio. El esquema de errores no cambia.
- admin-users 0.1.2 está APPROVED (firmado 2026-12-10, T3827): NO se editó. Se creó `contracts/openapi/admin-users-0.1.3.openapi.yaml` (copia de 0.1.2, versión 0.1.3, `x-sdd-status: DRAFT`, `amends` 0.1.2). Cambios: enum con TEST_ACCOUNT; x-sdd-derived (b) y (d) con reserva 30 días e historial de varias filas por username. Sin cambio de rutas ni de formas de respuesta (`userRef` ya era el id propio de la fila de traza, así que soporta varias filas por username). YAML parsea (`ruby -ryaml`). REQUIERE FIRMA NUEVA DE NEO (T3831); además hay que compilar contratos (`bash scripts/compile-contracts.sh --feature 023`) antes de que `/keymaker` use el tipo generado.
- auth-registration 0.1.0 (APPROVED) tiene en x-sdd-derived (e) el texto «reservado 36 meses» (línea 202). Es solo texto descriptivo: el comportamiento (error uniforme) no cambia. Para no abrir un auth-registration 0.6.1 solo por un texto, el 0.1.3 DRAFT declara que Neo, al firmarlo, también actualiza esa regla. Alternativa más estricta: borrador `auth-registration-0.6.1` solo con la corrección de texto. Decisión de Neo (ver abajo).
- Sin cambio de contrato: la tabla `user_existence_trace` (no está en OpenAPI), la validación de registro (el mismo error uniforme), el barrido de purga.

## (c) Migración propuesta (aditiva, siguiente número libre)

Última existente: PG `0076_email_invitations_ciphertext_023.sql`, SQLite `0080_email_invitations_ciphertext_023.sql` (verificado en disco). Propuestas: PG `0077_user_existence_trace_reserva_30d_023.sql`, SQLite `0081_user_existence_trace_reserva_30d_023.sql`.

```sql
-- SQLite 0081 (PG 0077 equivalente; PG usa el interval nativo)
ALTER TABLE user_existence_trace ADD COLUMN reserved_until TEXT;
UPDATE user_existence_trace SET reserved_until = <removed_at + 30 días, mismo formato ISO> WHERE removed_at IS NOT NULL;
DROP INDEX user_existence_trace_username_key;
CREATE UNIQUE INDEX user_existence_trace_username_key_live ON user_existence_trace (username_key) WHERE removed_at IS NULL;
CREATE INDEX user_existence_trace_reserved ON user_existence_trace (username_key, reserved_until) WHERE removed_at IS NOT NULL;
```
- SQLite: `datetime`/`strftime(..., removed_at, '+30 days')` conservando el sufijo `Z` y milisegundos; PG: `to_char((removed_at::timestamptz + interval '30 days') AT TIME ZONE 'UTC', ...)` o columna ya TEXT con el mismo formato que `removed_at` (comprobar en el keymaker, es el patrón de la 0059). Las `CHECK` existentes no se rehacen (SQLite no permite alterarlas sin reconstruir la tabla); la coherencia `removed_at` vs `reserved_until` se asegura en el código.
- Código que cambia (para `/keymaker`, T3830): constante de plazo de reserva 30 días junto a `TRACE_RETENTION_MONTHS` y `reservedUntilOf()` en `user-existence-trace.ts`; `complete`/`insertDeleted` escriben `reserved_until`; `isUsernameReserved(key, now)` consulta `removed_at IS NOT NULL AND reserved_until > now` (puerto + sqlite, postgres, memory). IMPORTANTE: los `ON CONFLICT (username_key) DO NOTHING` de `recordAcceptance` e `insertDeleted` dejan de resolver con el índice parcial; deben pasar a `ON CONFLICT (username_key) WHERE removed_at IS NULL DO NOTHING` y la idempotencia de `insertDeleted` se resuelve en código. El directorio de /admin (`DIRECTORY`, hoy `WHERE removed_at IS NOT NULL`) ya lista todas las filas dadas de baja; el orden `k, ref` es estable con duplicados de `username_key`.
- El `id` generado por la plataforma es el de la fila de traza (UUID); la cuenta nueva con el mismo username tiene su propio `users.id`. La traza no vincula ambos ids (INV-023-002 intacto).

## (d) Riesgos y decisiones

1. Registros ya dados de baja con reserva de 36 meses vigente: el relleno propuesto fija `reserved_until` = `removed_at` + 30 días. Todos los nombres con baja de más de 30 días quedan LIBRES al migrar (efecto inmediato y no reversible); los demás conservan el resto de sus 30 días. Alternativa más conservadora: para filas anteriores a la migración, `reserved_until` = `purge_after` (36 meses) y el recorte aplica solo a bajas nuevas. Recomendado: la primera (coherente con lo que Neo ordenó; los datos de 023 son de desarrollo y las bajas reales son pocas), pero es decisión de Neo.
2. Suplantación: 30 días reduce la protección que D23-05 b buscaba (otra persona toma el nombre y se hace pasar por la cuenta eliminada). Riesgo aceptado por Neo; la baja ya desvincula Manada, hogares y cuidadores. Documentado en D23-05 (b).
3. Historial: la propuesta mantiene 36 meses de retención de las filas históricas (`purge_after` intacto). Si Neo quiere otro plazo de historial, es otra decisión (afecta Política de Datos T3809, que ya dice 36 meses; T3809 debe decir además 30 días de reserva).
4. Privacidad: una fila nueva con el mismo `username` puede confundirse con la cuenta anterior en /admin (mismo nombre, otra persona). Mitigación en UI: mostrar fecha de baja y estado; sin cruzar ids. Revisión de `/rama` en T3833.
5. Carrera: dos registros simultáneos del mismo nombre recién liberado; sigue cubierta por la unicidad `users_username_lower` y el índice único parcial de filas vivas.
6. Compuertas de etapa 1 para T3830/T3832: `tsc`, vitest dirigido a las suites de traza, reserva y baja admin, `verify-oracles.sh`, `verify-traceability.sh --feature 023`. Sin `test:gate`.

Decisiones para Neo: (1) firmar admin-users 0.1.3 (T3831); (2) relleno de reservas existentes (libera las de más de 30 días vs conservar 36 meses para las ya vigentes); (3) confirmar que el historial sigue 36 meses; (4) cómo cubrir el texto de auth-registration 0.1.0 (e): firma conjunta o borrador 0.6.1.

- 2026-12-13 (Architect): admin-users-0.1.3 DRAFT anade `AdminUserSummary.deletionReason` (nullable, mismo enum que `deactivateUser.reason`: ABUSE, DUPLICATE_ACCOUNT, OWNER_REQUEST, LEGAL_REQUEST, TEST_ACCOUNT, OTHER; null en SELF_PORTAL y bajas historicas). Sigue 0.1.3 DRAFT; firma de T3831 pendiente de Neo.
