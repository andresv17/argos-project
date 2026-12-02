# Acta /mouse — Gate estructural única de la Feature 018 (T2592)

- Fecha: 2026-12-02 · Rama: main (feature 018 aún sin rama; paquete DRAFT) · Misión: Morpheus → /mouse
- Alcance: solo estructura SDD. Sin lógica de negocio, sin tests, sin escritura en specs/ ni contratos, sin [x], sin commit ni push.
- Archivos leídos: specs/018-seguridad-2-0/{spec,plan,tasks,research,quickstart}.md; referencia de formato specs/017-pulido-post-pruebas-reales/tasks.md.

## Gate automático
- `bash scripts/verify-traceability.sh --feature 018`: **RC=2** — `[SDD Traceability Gate] Fuente ausente: specs/018-seguridad-2-0/contracts`. El gate no corre. Defecto estructural (no corregido, según misión).
  - Causa 1: `scripts/verify-traceability.sh:181` exige `contracts/` aunque la 018 no tenga contratos (spec: contratos solo si un hallazgo lo exige).
  - Causa 2: `scripts/verify-traceability.sh:57` (mensaje de uso) lista features hasta la 017; 018 no está soportada (T2501 la añade).

## Veredicto: BLOCKED (corrección por /architect y /keymaker; no bloquea la estructura de bloques)

## Defectos estructurales

| ID | Severidad | Ubicación | Descripción | Corrección sugerida |
|---|---|---|---|---|
| D-1 | ALTA | `scripts/verify-traceability.sh:181` y `:57` | Gate `--feature 018` no ejecutable: RC=2 por `contracts/` ausente; 018 no soportada. Bloquea la compuerta de etapa 1 de A, B y C. | Adelantar soporte 018 (T2501) o eximir `contracts/` cuando la feature no tiene contratos, con precedente de 013 (exención documentada). Decisión de Morpheus. |
| D-2 | RESUELTO en revalidación (spec:30 y :69 y T2517 ya dicen «EXISTE») | `specs/018-seguridad-2-0/spec.md:30` y `:69`; `specs/018-seguridad-2-0/tasks.md:50` (T2517) | Baseline falso: afirma que `feature-012-limits.ts` «ya no existe en src/». **Existe**: `src/domain/platform/feature-012-limits.ts` (147 líneas; constantes de co-propiedad) y lo importa `src/application/use-cases/owner-request-use-cases.ts`. T2517 cierra con «confirmar que no existe» y cerraría mal. | Reescribir como «verificar ubicación y reubicar/inventariar constantes», no como inexistencia. Corregir spec:30, spec:69 y T2517. |
| D-3 | MEDIA | `specs/018-seguridad-2-0/tasks.md:104` (T2584) | Gate `[LOCAL]` de C omite `bash scripts/verify-traceability.sh --feature 018`, exigido por CLAUDE.md §7.1 (cuatro gates de etapa 1). | Añadir el gate a T2584. |
| D-4 | MEDIA | `specs/018-seguridad-2-0/tasks.md:107` (T2587) | «Gates de etapa 1» sin enumerar; no es verificable. | Enumerar los cuatro gates de §7.1. |
| D-5 | MENOR | `specs/018-seguridad-2-0/spec.md:91` (NFR-018-003), `:92` (NFR-018-004), `:106` (EDGE-018-002), `:107` (EDGE-018-003) | Requisitos sin ninguna tarea que los cite (0 referencias en tasks.md). | Anclar: NFR-003 en T2555/T2556; NFR-004 en T2532 o T2530; EDGE-002 en T2559; EDGE-003 en T2559/T2561. |
| D-6 | MENOR | `specs/018-seguridad-2-0/tasks.md:43`, `:48`, `:50` y `spec.md` (tabla línea 30) | Rutas sin path canónico: `app-config.ts` y `origin-verify.ts` aparecen sin directorio. Reales: `src/infrastructure/config/app-config.ts` y `src/infrastructure/http/plugins/origin-verify.ts`. | Usar rutas completas en tasks y plan. |
| D-7 | MENOR | `specs/018-seguridad-2-0/tasks.md:105` (T2585) y `:106` (T2586) | T2585 (IMPL, subir umbral a 95) depende de T2586 (medición posterior) y aparece antes en el orden numérico. Lógicamente válido, pero confuso para la ejecución. | Reordenar IDs o explicitar en la descripción que se ejecuta tras T2586. |
| D-8 | MENOR | `specs/018-seguridad-2-0/tasks.md:34` (Fase 0) y `:109` (Cierre) | Encabezados sin `[GH:#98]`/`[GH:#30]`; los bloques A/B/C sí los llevan. CLAUDE.md §6 se cumple a nivel de bloque; 017 pone las etiquetas en el encabezado. | Añadir «Todos» explícito en el encabezado o `[GH:#98] [GH:#30]`. |
| D-9 | MENOR | `specs/018-seguridad-2-0/quickstart.md:24` | Etiqueta `[NEO]` en el checklist frente a `[HUM]` en tasks.md (T2595). Inconsistencia terminológica. | Unificar a `[HUM]`. |
| D-10 | RESUELTO en revalidación (tasks.md:23 declara la excepción de medición en T2580 y T2586) | `specs/018-seguridad-2-0/tasks.md:105-106` (T2586) y `:23` | Regla transversal dice que la suite completa solo corre en T2591, pero T2580/T2586 corren `vitest run --coverage` completo. CLAUDE.md §7.1 dice «No se corre la suite completa en cada bloque». Se justifica como medición, pero no está declarado como excepción. | Declarar excepción explícita de medición en la regla transversal de C. |
| D-11 | INFO | `specs/018-seguridad-2-0/tasks.md:67` (T2536) | Cita «t1525-registro-central-rutas» como artefacto. No localizado por nombre en `src/` ni `tests/` (solo aparece en `specs/015-.../contracts/README.md` y en 017/018). | Confirmar la ruta real antes de B2. |
| D-12 | INFO | `specs/018-seguridad-2-0/tasks.md:10` y encabezados de bloque | Formato difiere de la plantilla 017: `[GH:#N]` entre backticks en el encabezado, columna `· Agente` y tipo `[AUDIT]` extra. Declarado en la línea 10, no bloquea. | Ninguna obligatoria. |

## Comprobaciones superadas
- **Trazabilidad spec→tasks**: historias US-A (T2510..T2522), US-B (T2530..T2563) y US-C (T2580..T2587) con tareas; **0 historias huérfanas**. REQ-IAC18-001..009, REQ-SEC18-001..009, REQ-COV18-001..003, NFR-018-001/002, SC-018-001..008 y EDGE-018-001/004/005/006 aparecen en tasks.md (cada uno con ≥1 referencia).
- **IDs de tarea**: 68 definiciones (`T2500..T2597`), **sin duplicados**. Dependencias `Dep:` todas apuntan a tareas existentes.
- **Colisiones**: ningún `T25xx` en `specs/001..017`. En `claude/` solo aparecen entradas de la propia 018 (log-architect:1397, log-morpheus:4101-4102, registro:3988). Rango 2478..2499 libre.
- **Etiquetas GH**: bloques A `[GH:#98]`, B y C `[GH:#30]` en encabezado y en cada tarea. Cierre y Fase 0 se marcan «Todos» (ver D-8).
- **Tipos**: todas las tareas llevan etiqueta de tipo válida (GOV|HUM|ARCH|TEST|IMPL|LOCAL|AUDIT).
- **Linked PR**: 68/68 con `_pendiente_`.
- **Estados**: 0 `[x]`; `APPROVED`/`LOCKED` solo en texto normativo o pendiente para Neo. Status `DRAFT` en los cinco documentos.
- **Gates por etapa (§7)**: A (T2520) cumple los cuatro gates; B (T2562) cumple; C (T2584) incumple (D-3); test:gate solo en T2591 (cierre). Cumple §7.4 para /mouse (no ejecuta tests).
- **Rutas de scripts y de IaC citadas**: existen `scripts/scan-secrets.mjs`, `terraform-plan-guard.mjs`, `gh-project-sync.mjs`, `compile-contracts.sh`, `verify-ci-ready.sh`, `tests/security/sast-rules/`, `terraform/secret_manager.tf`, `iam.tf`, `logging.tf`, `.github/workflows/deploy-argos.yml`, `infraestructura.yml`, `claude/inbox-feature-018.md`.

## Revalidación (tras la edición del architect a las 07:27)
- Vigentes: D-1 (RC=2 sigue), D-3 (T2584 sin `verify-traceability`), D-4 (T2587 sin enumerar), D-5 (NFR-018-003/004 y EDGE-018-002/003 con 0 referencias en tasks.md), D-6 (rutas sin directorio en T2510, T2515), D-7 (T2585→T2586), D-8 (encabezados Fase 0 y Cierre sin GH), D-9 (`[NEO]` en quickstart.md:24), D-11 (t1525 en T2536).
- Resueltos: D-2 y D-10. Veredicto sin cambio: BLOCKED por D-1 (ALTA) y D-3/D-4 (MEDIA).

## Notas para el dispatcher
- La spec no contiene contratos. Si el gate D-1 se resuelve eximiendo `contracts/`, el paquete queda completo sin crear carpetas vacías.
- Pendientes de Neo, sin cambio de este gate: Q18-01..05 (firma T2500).
