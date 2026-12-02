# Acta /oracle — Revalidacion corta MEDIA-1 y MEDIA-2, Feature 017 A2 (2026-11-30)

Alcance: 839def9 (spec/plan) y c4ba15c (t2403, t2404, t2406 servidor). Rama 017-pulido-post-pruebas-reales. Sin stash, push, commits ni [x].

## Veredicto: MEDIA-1 CUMPLE; MEDIA-2 CUMPLE. T2410 puede arrancar.

## MEDIA-1 (regla del techo)
- spec.md REQ-BUG17-004: "se RECHAZAN si gasto_acumulado + costo_por_imagen_vigente > techo_usd" (frontera exacta acepta), EDGE-017-010 y AD-17-13 alineados; plan.md ADR-017-14 repite la regla en `isSpendCapReached` y ratifica las firmas (cierra BAJA-3).
- t2403: titulo EDGE-017-010 ya dice "gasto + costo > techo"; nueva prueba de frontera con `isSpendCapReached(gasto, techo, costo)`: 45 000/90 000/45 000 false; 45 001 true; 4 955 000/5 000 000 false; 4 955 001 true. Oraculos exactos (toBe), fronteras == y +1.
- t2404: techo 44 000 y 89 999 bloquean con ERR-SCENE-SPEND-CAP-REACHED; 90 000 acepta (gasto 45 000 + costo 45 000 == techo). Oraculo exacto por codigo y `accepted`.
- t2405: EDGE-017-010 por API con gasto 4 000 000 y techo 3 600 000 -> 200 (cierra BAJA-2).
- Nota: spec.md EDGE-017-010 aun dice que el cuerpo API "se anadira en t2405"; ya existe (linea 119). INFO, texto desactualizado, no reabre ronda.

## MEDIA-2 (getSceneAllowances servidor)
t2406.security.spec.ts (5 pruebas): 401 ERR-AUTH-UNAUTHENTICATED sin sesion; 200 con `Cache-Control: private, no-store`, claves exactas [antiAbuse, period, platformQuota, userQuota], MONTH max 5 remaining 5, platformQuota.max 80, contadores por escena null sin sceneId; sin USD/costos (regex MONEY) ni id de MARIA; aislamiento ANDRES 5 / MARIA 0; escena ajena == inexistente (404, cuerpo identico tras normalizar id, sin MARIA). Los tests "sin USD" y "escena ajena" exigen primero `status 200` de la ruta base (lineas 51 y 68), asi que un 404 de ruta ausente falla ahi y no se confunde con el 404 de escena. Sin oraculo debil.

## Causa real del rojo
t2403: "Failed to load url" de modulos inexistentes (import dinamico); t2404: comportamiento ausente (ERR-RATE-LIMITED, costo no leido); t2406: "expected 404 to be 200" por ruta ausente; unico verde: t2404 ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED (regresion legitima, INFO-1 previa).

## Gates (etapa 1)
- `npx tsc --noEmit`: rc 0.
- vitest 3 suites: 3 archivos rojos, `Tests 42 failed | 1 passed (43)` (t2403 19, t2404 18 con 1 verde, t2406 5; la 2406 incluye el 401).
- verify-oracles.sh: 826 archivos, 0 debiles, CUMPLE.
- verify-traceability.sh --feature 017: CUMPLE (92/92; 40/127 con codigo informativo; pureza 0).
- Sin `test:gate` (CLAUDE.md 7).

## Siguiente
T2410 puede arrancar (dominio `scene-limits.ts` + `isSpendCapReached`). Sin nuevas rondas por BAJA/INFO.
