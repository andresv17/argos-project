# Acta 021 D3 — Dry-run y apply (Bloque C, T2957..T2959)
Fuente: logs de GitHub Actions del workflow «Sanear fotos guardadas» (verificados con `gh run view --log`).

| Run | Modo | procesadas | ya_saneadas | saneadas | a_sanear | errores |
|---|---|---|---|---|---|---|
| 47592934724 | dry-run 1 | 39 | 2 | 0 | 37 | 0 |
| 47593204919 | apply (IRREVERSIBLE) | 39 | 2 | 37 | 0 | 0 |
| 47593325282 | dry-run 2 (idempotente) | 39 | 39 | 0 | 0 | 0 |

Todos los runs en `success`. Sin valores de objetos ni rutas en esta acta.
