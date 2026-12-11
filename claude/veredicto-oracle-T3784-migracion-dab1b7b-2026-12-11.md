# Veredicto /oracle — T3784 migración de imports v45 -> v46 (dab1b7b) — 2026-12-11

HEAD auditado: dab1b7bd54fd94e098a07a73792f5a1e351dc80d. Solo lectura; sin [x], sin push; los 5 archivos de Neo sin tocar.

## Veredicto: PASS CON CONDICIONES (0 CRIT, 0 ALTA, 0 MEDIA, 0 BAJA, 3 INFO)

## Verificación
- Alcance: 23 archivos de src/tests + 2 bitácoras (63 inserciones, 56 eliminaciones). Todas las líneas cambiadas difieren solo por el token v45/V45 -> v46/V46 (rutas de import, alias de tipos, `DomainErrorV45` -> `DomainErrorV46`, `ERROR_CATALOG_V45` -> `_V46`, comentarios). Sin cambio de lógica ni de literales.
- `class DomainError` de v45 y v46: cuerpo idéntico (md5 4ea7359c...); el catálogo de códigos de v45 está contenido en v46 (diff de `ERR-*` sin faltantes). Las clases locales (`AiMonthlyQuotaExceededError`, `VetLinkCapReachedError`) pasan a extender el `DomainError` de v46 con la misma forma.
- problem-details.ts: cambio aditivo. `DomainErrorV46` se añade a las uniones de tipo y al `instanceof` de `toDomainError`; `DomainErrorV45` se conserva (import en línea 37) por compatibilidad. Nada se elimina de lo que ya se aceptaba.
- shared.routes.ts: `AnyDomainError` y su `instanceof` pasan de V45 a V46 (reemplazo, no suma). Seguro porque ningún sitio de `src` lanza ya `DomainErrorV45` (grep de V45 en src/tests). INFO-1.
- presentation-architecture.spec: la lista permitida se amplía con v46 (aditiva).
- Intactos: `git diff dab1b7b~1 dab1b7b -- contracts specs src/generated` vacío; v45 congelado; sin [x]; tasks.md sin cambios.
- Refs v45 restantes (solo las 2 intencionales): problem-details.ts:37 (import V45) y la lista de rutas permitidas de presentation-architecture.spec.ts:29.

## Gates de etapa 1 (maxForks 2, dirigidos, sin test:gate)
- `npx tsc --noEmit`: rc 0.
- vitest: 15 archivos (t3633 x5, t3607, t3818, presentation-architecture, t3738 x2, t3752, t3767 x2, t3768 x2), 87 verdes, 1 omitido previo, 0 fallos.
- `verify-oracles.sh`: 1233 archivos, 0 débiles, CUMPLE. `verify-traceability.sh --feature 023`: CUMPLE (pureza 0).

## Hallazgos
- INFO-1: shared.routes.ts ya no captura `DomainErrorV45`; aceptable hoy, pero si en el futuro se reintroduce un throw V45 caería a la rama genérica.
- INFO-2: estado T3784 — el retiro de declaraciones manuales equivalentes a R1..R6 sigue PENDIENTE (el keymaker reporta no haber duplicado identificable sin riesgo). No se exige en este veredicto; T3784 permanece en REVIEW y T3776 bloqueado hasta resolverlo.
- INFO-3: registro-proceso-argos.md y log-* ajenos figuran modificados sin commitear (fuera de alcance; no tocados salvo mi línea).

## Condiciones
1. Tarea separada para el retiro manual (INFO-2) y, tras ello, decidir si se elimina el import V45 de problem-details.
2. Cierre `[x]` solo por Neo.
