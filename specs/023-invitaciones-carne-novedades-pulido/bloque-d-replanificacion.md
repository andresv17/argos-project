# Bloque D — Replanificación por la redefinición de Parámetros (BORRADOR, no aplicado a tasks.md)
Autor: /architect, 2026-12-10. Decisiones A-F de Neo (Nivel 2, producto). Sin firma; ningún `[x]` cambia; `tasks.md` NO se modifica hasta orden de Morpheus/Neo.

## 1. Estado real en disco (afecta la replanificación)
- T3600, T3601 (prototipo iteración 2), T3607, T3608: `[x]` o cerradas; **no se reabren**. T3607 (sin «Bogotá») ya está comprometida (c17b249) y sigue válida.
- T3603/T3604: implementación **sin commitear** (`admin-quota-reset-use-cases.ts`, `QuotaResetPanel.tsx`, `quota-reset-*.ts`, t3603 tests). Su alcance (todas las personas) contradice la decisión C: se **reescriben**, no se descartan.

## 2. Nuevos requisitos propuestos para spec.md (Morpheus/Neo aprueba; architect propaga en T3613)
- **D23-25** (nueva, producto): estructura de Parámetros en 6 tarjetas contraíbles (pares: Escena | Asistente IA usuario; Sugerencias | Asistente IA veterinario; Cuentas estadísticas y visitas; Parámetros generales) con secciones estándar.
- REQ-ADM23-009 (6 tarjetas y secciones estándar; reemplaza el texto de REQ-ADM23-004), REQ-ADM23-010 (reinicio de cuota de administradores global a todos los SUPER_ADMIN; reemplaza REQ-ADM23-001/002 en su alcance), REQ-ADM23-011 (consultas globales por período del asistente usuario, con período configurable), REQ-ADM23-012 (veterinario: 5 al día y 10 por enlace, ajustables), REQ-ADM23-013 (configuración de Sugerencias reubicada; pestaña Sugerencias solo bandeja recibida).

## 3. Tareas nuevas (9)
| ID | Tipo | Contenido | Dep | Agente |
|---|---|---|---|---|
| T3613 | [ARCH] | Propagar A-F a spec.md (D23-25, REQ-ADM23-009..013; ajustar -001/-002/-003/-004/-008), data-model.md (contador de vida de enlace, claves nuevas) y research.md | — | `/architect` |
| T3828 | [CONTRACT] | Redactar DRAFT `error-catalog` 0.2.3 (`ERR-VET-LINK-CAP-REACHED`, 429) y enmienda DRAFT de la familia del asistente compartido (respuesta de cuota por enlace); revisar `admin-parameters-1.15.0` | T3613 | `/architect` |
| T3829 | [CONTRACT] | Neo firma `admin-parameters` 1.15.0 + error-catalog 0.2.3 + enmienda compartida | T3828 | Neo |
| T3614 | [DESIGN] | `/sati` prototipo iteración 3: 6 tarjetas en pares, secciones estándar, reinicio de administradores, Sugerencias con cabecera/modelo/textos/fotos/limpieza; aprueba Neo | T3613 | `/sati` |
| T3619 | [IMPL] | Migración (SQLite+PG) del contador de vida de enlace (sin purga a 35 días) y claves nuevas; migrar `ai.global_daily_cap` → `ai.global_quota_max` | T3829 | `/keymaker` |
| T3615 | [IMPL] | Asistente usuario: «Consultas globales por período» (`ai.global_quota_period/max`), lógica de ventana y chequeo en `ai-assistant-use-cases.ts:104,235,238`; retira «por día en toda la plataforma» | T3619 | `/keymaker` |
| T3616 | [IMPL] | Veterinario: defecto diario 5, tope 10 por enlace de vida, 429 con el código nuevo (`shared-assistant-use-cases.ts:132`) | T3619 | `/keymaker` |
| T3617 | [IMPL] | Reinicio de administradores: reescribir `Reset*QuotaUseCase` a alcance SUPER_ADMIN global; reutilizar resets existentes de Escena; ajustar tests t3603 | T3829 | `/keymaker` |
| T3618 | [IMPL] | UI de 6 tarjetas contraíbles; reubicar a Sugerencias de Parámetros: cabecera, modelo, textos y fotos de operadores, limpieza de bandeja (regla SUPER_ADMIN); pestaña Sugerencias solo bandeja | T3614, T3615, T3616, T3617 | `/keymaker` |

## 4. Tareas existentes
| ID | Decisión |
|---|---|
| T3603 | **Reemplazada por T3617** (alcance C). Código sin commit se reescribe; no cerrar `[x]` previo. |
| T3604 | **Dividida**: reset de Sugerencias → T3617; vaciado SUPER_ADMIN (D23-18) → se reubica en T3618; intención y prueba se conservan. |
| T3605 | **Retirada**, absorbida por T3618 (estructura de tarjetas). |
| T3606 | **Retirada**, absorbida por T3618 (texto base contraíble es sección estándar). |
| T3609 | **Retirada** como estaba («pulir pestaña»); sustituida por T3618 (la pestaña queda solo bandeja). |
| T3610 | Se conserva; retargetear a suites nuevas (global por período, vet por enlace, reset administradores, reubicación); Dep: T3618. |
| T3611 | Se conserva; añadir revisión del alcance SUPER_ADMIN del reinicio y del tope por enlace (abuso); Dep: T3610. |
| T3612 | Se conserva sin cambios; Dep: T3611. |
| T3601, T3607, T3608, T3600, T3602 | Sin cambio. |

Resumen: 9 nuevas, 3 retiradas (T3605, T3606, T3609), 2 reemplazadas/divididas (T3603, T3604), 3 retargeteadas (T3610-T3612).
IDs: T3613-T3619 (libres, sin colisión con Bloque E T3620+) y T3828-T3829 (libres tras T3827).
Orden de gate: T3829 firma antes de T3619/T3617; `test:gate` completo solo en el cierre final (CLAUDE.md §7).
