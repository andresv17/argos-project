# Acta Keymaker — Feature 018, Bloque C `[GH:#30]` (cobertura global de ramas >= 95 %)

Fecha: 2026-12-02. Rama `018-seguridad-2-0`. Tareas: T2580 (medición base y ranking), T2581 (dominio), T2582 (application), T2586 (medición final), T2585 (umbral). T2587 (gates + validación de `/oracle`) queda para Morpheus/Oracle. Sin commit, sin `[x]`.

## Medición (`npx vitest run --coverage --coverage.reportOnFailure`, config de `vite.config.ts`, alcance `src/domain/**` + `src/application/**`, `ports/**` excluido como antes)

| | Ramas | Líneas |
|---|---|---|
| Antes (base) | 92,36 % (8575/9284) | 98,25 % (14904/15169) |
| Después (final) | **95,09 % (9125/9596)** | **98,83 % (14993/15169)** |

Por carpeta (ramas / líneas):

| Carpeta | Ramas antes | Ramas después | Líneas antes | Líneas después |
|---|---|---|---|---|
| `src/domain/**` | 96,35 % (3246/3369) | 98,61 % (3403/3451) | 99,34 % | 99,71 % |
| `src/application/**` | 90,09 % (5329/5915) | 93,12 % (5722/6145) | 97,65 % | 98,36 % |

Nota: el denominador de ramas de v8 crece al cubrir más código (v8 solo emite el bloque cuando hay diferencia de conteo); por eso 9284 → 9596. Margen sobre el umbral: 9125 frente a 9117 necesarias (95 % de 9596), es decir +8 ramas.

## Pruebas añadidas (solo `tests/unit/cov18-*.spec.ts`, 19 archivos, 94 pruebas; ningún cambio en `src/` de producción)

Cada prueba apunta a ramas concretas del ranking de T2580 y comprueba resultados observables (códigos de error con campo, filas persistidas, vistas, estados). `verify-oracles.sh`: 0 débiles (el primer intento tuvo 3 `toBeTruthy`, sustituidos por aserciones exactas).

- `src/domain/**`: `cov18-dominio-admin-auth`, `cov18-dominio-varios`, `cov18-dominio-resumen-y-red`, `cov18-dominio-escena-mascota`, `cov18-image-metadata-stripper`, `cov18-avatar-imagen`, `cov18-migracion-respaldo`.
- `src/application/**`: `cov18-chip-dispute-admin` (cola, expediente, prórroga, resolve/confirm/cancel/moot, `executeDecision`, temporizador), `cov18-chip-ip-y-avisos`, `cov18-co-propiedad`, `cov18-solicitudes-propietario`, `cov18-cuidado-validaciones`, `cov18-metricas-publicas`, `cov18-avisos-actividad`, `cov18-reclamo-y-evidencia`, `cov18-parametro-ausencia-admin`, `cov18-invitaciones-enviadas`, `cov18-limites-escena-admin`, `cov18-cupos-escena`.
- Las carreras se simulan sustituyendo un método del puerto en la transacción (`racing(...)`); no se toca producción.

## Umbral (T2585)

Solo cambió la línea del umbral de `vite.config.ts`: `thresholds: { lines: 95, branches: 95 }` (antes `branches: process.env['GITHUB_ACTIONS'] === 'true' ? 90 : 92`). `coverage.include` y `coverage.exclude` intactos. El comentario previo de las líneas 82-83 (dispensa 90/92) quedó obsoleto y no se tocó por la regla de «solo la línea del umbral»; conviene que Morpheus/Oracle decida si se retira en T2587.

## Lista de `v8 ignore` (M18-15)

**0 marcas** (`grep -rn "v8 ignore" src` = 0). No se excluyó código.

Ramas defensivas que parecen inalcanzables y NO se marcaron (no hizo falta; se dejan registradas por si Neo/Oracle quieren revisarlas): `src/domain/images/user-avatar-image.ts` líneas 38, 40, 42, 44, 55, 69, 75 (la entrada ya pasó por `stripImageMetadata`); `src/domain/emergency/token.ts:19` (`entropy[i+1] ?? 0` con 32 bytes); `src/domain/auth/one-time-token.ts:51` (`b1 ?? 0`); `src/application/use-cases/admin-parameter-use-cases.ts:134` (catálogo íntegramente `writable`).

## Gates de etapa 1

- `npx tsc --noEmit`: 0 errores (final).
- `vitest` dirigido a las 19 suites nuevas: 94/94.
- `bash scripts/verify-oracles.sh`: CUMPLE, 0 débiles.
- `bash scripts/verify-traceability.sh --feature 018`: CUMPLE.
- `test:gate` no se ejecutó (solo T2591).

## Hallazgos de entorno (no corregidos)

1. `tests/integration/contracts/t2319-contratos-propios-017.spec.ts` («el script es idempotente») falla en la corrida completa (ya fallaba en la medición base, antes de mis pruebas): recompila `src/generated/v41` y deja 9 archivos modificados. Restauré `src/generated/v41` con `git show HEAD:<archivo>` tras cada corrida; el árbol quedó sin cambios en `src/generated`. Debe revisarse antes de T2591 (puede fallar `test:gate`).
2. Durante una corrida apareció un `.git/index.lock` (no lo eliminé; es potestad de Neo). Ya no existe al cierre.
3. En dos corridas fallaron `gates-004` y `t796-compuerta-005` por mis 3 oráculos débiles iniciales; corregidos.
