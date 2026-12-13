# Acta /seraph — R1 restablecimiento de contraseña (T3742, feature 023, ampliación #76) — 2026-12-11

Alcance: 873f560 y ca5b3c9 (HEAD d418c2d). Sin cambios en src/, tests/ ni contracts/. Las mutaciones se hicieron en un worktree desechable (ya eliminado); el árbol real queda intacto.
Pruebas ejecutadas (solo las tocadas, maxForks 2): t3738 API 14/14 y t3740 UI 6/6 = 20/20 verdes. Sin test:gate.

## Veredicto: CUMPLE CON OBSERVACIONES — 0 CRIT, 0 ALTA, 2 MEDIA, 2 BAJA, 3 INFO

## Qué se verificó y cumple
- Sesiones tras el reset: `revokeOthersByTokenHash(id, '', now)` revoca TODAS y no abre ninguna; la respuesta es 204 sin Set-Cookie y la cookie previa da 401 (probado). Mutación sin revocación: la prueba rompe.
- Reuso: segundo uso del mismo token = 404 uniforme `ERR-AUTH23-RESET-TOKEN-INVALID` (probado); la clave vieja deja de servir y la nueva sirve.
- Política antes de consumir: la validación del esquema precede a toda lectura del token; clave débil = 422 y `consumed_at` queda NULL, luego una válida da 204 (probado).
- EDGE-023-025: limpia `must_change_password` y la fecha de clave temporal (probado; mutación sin limpiar rompe).
- EDGE-023-024: vencido, mal formado, inexistente, cuenta eliminada, y "solo vale el último" (mutación sin invalidar anteriores rompe).
- 202 neutro idéntico (estado, cuerpo, cabeceras) para local, solo-Google, no ACTIVE e inexistente; token y correo no quedan en claro en base ni auditoría; límites por correo e IP con 429 + Retry-After.

## Hallazgos
- **S-R1-01 (MEDIA)** La prueba de la carrera es un oráculo DÉBIL. `SqliteUnitOfWork.runInTransaction` serializa con una cola (una sola conexión), así que la segunda confirmación ve `consumed_at` ya escrito en `findByTokenHash` y nunca llega al compare-and-set. Mutación M1 (quitar el CAS: `consume()` sin comprobar su retorno) SOBREVIVE: 14/14 verdes. Solo cae si además se quita el chequeo `row.consumedAt !== null` (M5, 3 fallos). Es decir, el CAS (la guarda real en PostgreSQL con conexiones concurrentes) no tiene prueba que lo proteja. Corrección sugerida (para /keymaker): prueba unitaria determinista con un puerto falso cuyo `findByTokenHash` devuelva la fila sin consumir y cuyo `consume` devuelva `false`, esperando 404 sin cambio de hash ni revocación; y, si hay TEST_DATABASE_URL, una carrera real con dos conexiones en PG.
- **S-R1-02 (MEDIA)** El reset NO limpia el bloqueo por intentos fallidos. Reproducido: 6 logins fallidos, reset por correo 204, login con la clave nueva = **429** hasta que venza la ventana de 15 min (`login_attempts` intacto). Quien se bloquea por olvidar la clave y usa "Recuperar acceso" sigue bloqueado; el correo ya probó la titularidad, así que `loginAttempts.deleteFailures(normalizeLoginIdentifier(username))` en la misma transacción es seguro (precedente: la baja de cuenta en account-use-cases.ts l.384 y el desbloqueo de admin). El spec no lo cubre: decisión de Neo/architect si es regla o EDGE nuevo. Sin esa decisión, al menos una prueba de caracterización.
- **S-R1-03 (BAJA)** Sin prueba de cuenta no ACTIVE en `confirm` (mutación M6 sobrevive). Hoy es inalcanzable (el token solo se emite a cuentas ACTIVE y ACTIVE es terminal; REJECTED solo viene de PENDING), pero la guarda es defensa en profundidad sin oráculo.
- **S-R1-04 (BAJA)** La expiración tiene doble guarda (app y `expires_at > ?` en el UPDATE); la prueba de vencido pasa con cualquiera de las dos (M9 sobrevive). Aceptable; solo documentarlo.
- **INFO-1** M3 (conservar un hash de sesión inexistente) y M7 (quitar `invalidateForUser` tras consumir) son mutantes equivalentes hoy: el compare-and-set ya impide reuso y solo existe un token vivo por usuario.
- **INFO-2** Orden de errores: con token inválido y clave débil a la vez responde 422 (política primero), sin filtrar si el token existe; coherente con el contrato.
- **INFO-3** PostgreSQL (`postgres-password-reset-repository.ts`) no se ejecutó (sin TEST_DATABASE_URL); la carrera real solo se prueba allí.

## Tabla de mutaciones (en worktree, prueba t3738, 14 casos)
| Mutación | Resultado |
|---|---|
| M1 sin compare-and-set | SOBREVIVE (S-R1-01) |
| M2 sin revocar sesiones | MUERE (1) |
| M3 revocar conservando hash 'zz' | sobrevive (equivalente) |
| M4 sin limpiar clave temporal | MUERE (1) |
| M5 sin chequeo consumedAt ni CAS | MUERE (3, incluida la carrera) |
| M6 sin chequeo ACTIVE | SOBREVIVE (S-R1-03) |
| M7 sin invalidateForUser en confirm | sobrevive (equivalente) |
| M8 política tras la búsqueda del token | sobrevive (equivalente: sigue antes de consumir) |
| M9 sin chequeo de vencimiento en app | sobrevive (S-R1-04) |
| M10 sin aviso PASSWORD_CHANGED | MUERE (1) |
| M11 request sin invalidar anteriores | MUERE (1) |
7 de 11 muertas o equivalentes justificadas; 3 sobrevivientes reales (M1, M6, M9), la grave es M1.

## Recomendación
No bloquea el oracle. Pasar S-R1-01 y S-R1-02 a /keymaker (S-R1-02 con decisión previa de Neo/architect). Sin [x], sin push.
