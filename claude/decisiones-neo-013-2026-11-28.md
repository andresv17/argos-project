# Acta de decisiones de Neo — Feature 013 (Portal /admin modular, Tipis y Legal)

**Fecha**: 2026-11-28 · **Autor**: Neo (Level 2) · **Redactada por**: `/architect` · **Estado de la spec**: `DRAFT` (pasa a `APPROVED` solo por firma de Neo).

| # | Decisión (vinculante) | Artefactos afectados |
|---|---|---|
| 1 | `Q13-01` = **B**: contenido legal en `src/presentation/web/content/legal/`; solo la versión y los metadatos en `src/domain/legal/legal-documents.ts` como única fuente de verdad. Neo resuelve la interpretación de `INV-ARCH-004`: presentación puede importar de dominio (precedente `scene-notice.ts`). | spec (`REQ-LEG13-001`, `INV-LEG13-001`, Q13-01), plan (`D13-01`, Constitution Check, Project Structure), tasks (Bloque A: T1803, T1811..T1815), quickstart §A |
| 2 | `Q13-02`: solo `ADULT_NOTICE_VERSION` deriva de la versión de Términos de uso. `EMERGENCY_NOTICE_VERSION` y los avisos de escena NO se tocan (versionado independiente). | spec (`REQ-LEG13-005`, `INV-LEG13-001`, Q13-02), plan (`D13-02`), tasks (T1810, T1814) |
| 3 | `Q13-03`: (1) se conserva `0.1.0` y los placeholders actuales, sin bloquear el cierre técnico (texto sujeto a revisión legal final, `T1803`); (2) SÍ se alinea «hogar/hogares» → «Tipi/Tipis» en los textos legales tras la migración: `REQ-LEG13-006` y `T1826` pasan a obligatorios. | spec (`REQ-LEG13-006`, Q13-03, deudas 012), plan (R5), tasks (T1826) |
| 4 | `Q13-04`: se conserva la URL `/households`; no se renombra a `/tipis` y se elimina la redirección propuesta. | spec (`REQ-TIP13-005`, Q13-04), plan (`D13-05`), tasks (T1821, T1825, T1834), quickstart §B/§C |
| 5 | `T1801` = opción **(b)**: eximir a 013 del requisito de catálogo de errores propio (`contracts/errors/error-catalog.json`) en `scripts/verify-traceability.sh`; lo ejecuta `/keymaker`. Criterio: `verify-traceability.sh --feature 013` con rc=0. | tasks (T1801, T1802) |
| 6 | `Q13-05` a `Q13-09`: aceptadas las propuestas originales del borrador (deuda `DEUDA-013-HOGAR-COPY-SERVIDOR`; sin Auditoría/Límites; Sugerencias como estado vacío; orden A→B→C→D; copy del pie delegado a `/sati`). | spec (Q13-05..09) |

## Correcciones del oracle aplicadas
- **N-01**: eliminada la dependencia circular T1801 ↔ T1802: T1801 es la primera tarea de la Fase 0 (sin dependencias); T1802 pasa a ser solo la firma de Neo; T1810 depende de T1801.
- **N-02**: `plan.md` (Project Structure) y `quickstart.md` reajustados a las rutas de la opción B.
