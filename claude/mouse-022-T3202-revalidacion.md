# Revalidación corta T3202 — Feature 022 (§7.3 CLAUDE.md)

- **Fecha**: 2026-12-07
- **Agente**: /mouse (revalidación única tras la pasada de /architect)
- **HEAD revisado**: 6a2b247 · rama `022-integracion-llm-ia-pulido`
- **Alcance**: spec.md, tasks.md, data-model.md y contracts/README.md, solo los defectos D-01..D-07 del informe `claude/mouse-022-T3202.md` y su introducción en el commit 6a2b247 (4 archivos, solo `specs/022-*`). Sin tests, sin lógica de negocio, sin edición de specs ni src/, sin commit, sin `[x]`, sin `APPROVED`/`LOCKED`.

## Evidencia automática
`bash scripts/verify-traceability.sh --feature 022` → exit 0, «Resultado: CUMPLE». Spec→tasks 1:1: 93/93 IDs propios mapeados; IDs trazados 12/106 (6 retirados excluidos); pureza 0 violaciones.

## Verificación de defectos previos

| ID | Severidad | Estado | Evidencia |
|---|---|---|---|
| D-01 | ALTA | CORREGIDO | `REQ-VER22-001` definido en spec.md:159 (con criterio de cierre) y citado en tasks.md T3400, T3401, T3406, T3407 (líneas 154, 155, 160, 161). Todas las citas resuelven. El gate no lo ve (patrón `REQ-VER22-NNN` no cubre la traza), verificado a mano. |
| D-02 | MEDIA | CORREGIDO | contracts/README.md:6 (`ai-assistant` 0.1.0): `GET /api/assistant/consent` y `POST /api/assistant/consent` con forma `{purpose, noticeVersion, granted, grantedAt}`, error `ERR-AI-CONSENT-REQUIRED`. contracts/README.md:8 (`suggestions` 0.1.0): `GET`/`POST /api/suggestions/consent`, misma forma. Coherente con T3261, T3269, T3300. |
| D-03 | MENOR | CORREGIDO | tasks.md:143 encabezado Bloque G sin `[GH:#N]`, marcado DIFERIDO; mapa tasks.md:32 dice «#28 (sin sync)». Ninguna línea de tarea `[GH:#28]` en tasks.md. |
| D-04 | MENOR | CORREGIDO | INV-022-001..010 consecutivos en «Invariantes» (spec.md:162-171); EDGE-022-001..017 consecutivos y en orden en «Casos límite» (spec.md:174-190). Sin definiciones duplicadas. |
| D-05 | MENOR | CORREGIDO | «**Aceptación**» presente en las siete historias: A (:93), B (:100), C (:107), D (:115), E (:128), F (:142), G (:149, marcada diferida). Cada una dentro de su bloque de historia. |
| D-06 | MENOR | CORREGIDO | Formato uniforme `Dep: <IDs de tarea> · Agente: <rol>` en las 103 tareas (0 tareas sin `Agente:`). T3200 con `Dep: — · Agente: Neo`. T3201 con un solo `Dep:`. T3240 con `Dep: T3208`; D22-04 aparece solo en prosa. Sin Dep a IDs inexistentes. |
| D-07 | MENOR | CORREGIDO | T3208 es dependencia de T3210, T3220 y T3240 (`Dep: T3208`). |

Los defectos D-01 y D-02 (ALTA y MEDIA) quedan cerrados. D-03..D-07 (MENOR) quedan cerrados.

## Nuevos defectos estructurales introducidos por 6a2b247
Ninguno. Se revisó el diff del commit en los cuatro archivos: sin IDs huérfanos, sin dependencias hacia adelante, sin duplicados de definición, sin `[x]` ni estados de firma alterados.

Observación no bloqueante: spec.md:144 conserva `[GH:#28]` en el encabezado de US-022-G. El sync opera sobre tasks.md, así que no altera la sincronización, pero conviene que `/architect` lo retire del spec por coherencia con D-03 en una pasada posterior (no requiere revalidación).

## Pendientes declarados (verificados como pendientes, no afirmados)
- **T3203 / INV-022-010**: marcado «a confirmar» en spec.md:171; T3203 indica «pendiente confirmar» con la documentación de Vertex (tasks.md:39). OK.
- **N-5 (ubicación de almacenamiento)**: abierto en `claude/rama-022-T3205-revalidacion.md:35` y en la lista de pendientes de Neo (:44). No afirmado en spec. OK.
- **Revisión jurídica D22-15**: spec.md:43 registra la decisión como aprobada, pero la revisión jurídica aparece como condición previa de T3275 (spec.md:206, plan.md:51, tasks.md:107). No se presenta como cerrada. OK.
- **Firma T3207**: `DRAFT` en spec.md:4, plan.md:3 y tasks.md:3; tarea `[HUM]` sin `[x]` (tasks.md:43). OK.
- **H-08 (MEDIA, /rama sin fila en matriz)**: declarado «no revalidado, sigue abierto» en `claude/rama-022-T3205-revalidacion.md:38`. OK.

## Veredicto
**PASS**. D-01..D-07 corregidos y sin defectos estructurales nuevos. La compuerta de trazabilidad da CUMPLE (exit 0). Los pendientes están marcados como pendientes.

Frase de estado de la validación estructural: **«Validación estructural de la Feature 022 aprobada en revalidación corta (PASS); pendientes no bloqueantes: T3203, N-5, revisión jurídica D22-15, firma T3207 y H-08.»**

## Respuesta canónica para /morpheus
FROM: /mouse (T3202, revalidación)
TO: /morpheus
STATUS: Validation Required
DETAILS: PASS estructural sobre 6a2b247. CUMPLE en gate automático (93/93 IDs). D-01..D-07 corregidos. Sin defectos nuevos. Pendientes no bloqueantes marcados como tales. Evidencia: claude/mouse-022-T3202-revalidacion.md.
RECOMMENDED NEXT STEP: Neo (Nivel 2) decide la firma T3207 y los pendientes; no se requiere más revalidación de /mouse sobre la estructura.
