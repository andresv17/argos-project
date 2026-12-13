# Veredicto /oracle — S-R1-02 y borrador de Política §12 (feature 023) — 2026-12-11

Alcance: commits c0f3687 (S-R1-02), 6405690 y cd4d88e (Política §12 borrador, fixture legal-013, huella t3519). Revalidación corta, sin modificar código.

## Veredicto: PASS (0 CRIT, 0 ALTA, 0 MEDIA, 1 BAJA, 2 INFO)

## Verificaciones
1. deleteFailures en la misma transacción: CUMPLE. `src/application/use-cases/password-reset-use-cases.ts:127` (por `account.username`) y `:128` (por `account.email` si existe), ambos dentro del `uow.runInTransaction` que consume el token (`:119`), antes de `recordAudit` y de revocar sesiones.
2. 204 y orden de comprobaciones intactos: CUMPLE. La diff solo añade 2 líneas y un comentario de cabecera (`:9`); validación de política, `findByTokenHash`, `consume` CAS, `users.update`, `setTemporaryPasswordState`, `invalidateForUser` y el aviso conservan su orden; `execute` sigue devolviendo `void`.
3. Mutación: CUMPLE. En copia temporal se comentaron las líneas 127-128; `t3738 api` falló exactamente en `tests/integration/api/t3738-restablecer-clave-023.api.spec.ts:146` (S-R1-02), 15 pasaron, 1 omitida. Archivo restaurado byte a byte; `git status --short src tests` y `git diff --stat -- src tests` vacíos. La prueba verifica 6 fallos -> 429, reset 204, `login_attempts` vacío y login con clave nueva 200.
4. Aviso de borrador: CUMPLE PARCIAL (ver B-1). Existe el ítem visible «Borrador pendiente de revisión» (`privacy-content.ts:310`) y comentario `:309`.
5. Versión legal: CUMPLE. `src/domain/legal/legal-documents.ts:25` y `:33` siguen en `0.2.0`; la huella t3519 se actualizó (c863c2c7...) con comentario que lo declara borrador.
6. Contratos: CUMPLE. `git diff --stat c0f3687~1 cd4d88e -- 'specs/**' 'src/generated/**'` vacío; los tres commits tocan solo `src/application/use-cases/password-reset-use-cases.ts`, `privacy-content.ts`, dos tests y el fixture.

## Hallazgos
- BAJA B-1 — `src/presentation/web/content/legal/privacy-content.ts:309-310`: el aviso y el comentario dicen «revisión de cierre de 023 (antes de T3624)»; no nombran T3808 (`specs/023-.../tasks.md:73`, [HUM] validación del texto final de Política). Riesgo: el aviso visible podría sobrevivir a T3808. Sugerencia: añadir «retirar en T3808» al comentario y al texto (cambia la huella t3519, una línea). No bloquea.
- INFO I-1 — El aviso visible y los 4 puntos son texto de borrador sin firma de Neo (C1 de /rama sigue abierto hasta T3808); correcto que no se suba la versión legal.
- INFO I-2 — `deleteFailures` por correo solo cubre el identificador normalizado actual; intentos previos con un correo anterior de la cuenta no se borran (límite aceptable, fuera de S-R1-02). PostgreSQL (`postgres-repositories.ts:361`) no se ejecutó (sin TEST_DATABASE_URL), mismo caveat de INFO-3 de /seraph.

## Gates (etapa intermedia, sin test:gate)
- `npx tsc --noEmit`: 0.
- vitest dirigido (t3738 api, t3738 CAS, t3740, t3747, t1810, t3519): 6 archivos, 53 pasaron, 1 omitida.
- `verify-oracles.sh`: CUMPLE (1218 archivos, 0 débiles).
- `verify-traceability.sh --feature 023`: CUMPLE.
