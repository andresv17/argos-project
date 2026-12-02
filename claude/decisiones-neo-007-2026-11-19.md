---
record_id: DECISIONES-NEO-007-2026-11-19
character: morpheus
date: 2026-11-19
feature: specs/007-ux-ficha-mascota-fallecimiento
status: APROBADAS POR NEO (Nivel 2); pendientes de asentar en spec/plan/tasks por /architect
---

# Decisiones de Nivel 2 de Neo — Feature 007

1. **N2-07-01 línea de contrato:** aprobado sobre la línea 002 (nunca 001), coordinando 004 y verificando impacto en 005 (ClinicalSummary).
2. **C3 / EDGE-007-015 rollback de respaldos:** aprobado versionar el formato del respaldo con error explícito ante versión superior.
3. **C1 privacidad enlace público:** aprobado `lifeStatus` visible en el enlace/resumen; `deceasedAt` solo con disclosure opt-in; enlaces activos sin revocación automática, con aviso al creador al marcar Fallecido.
4. **D7-06 escena:** aprobado excluir mascotas DECEASED del dibujo en nuevas generaciones y reflejarlo en la huella; la imagen ya generada se conserva hasta que el usuario regenere.
5. **EDGE-007-009 concurrencia:** aprobado control optimista (412) en PUT de mascota.
6. **EDGE-007-012:** aprobado rechazar y listar los registros posteriores al fallecimiento.
7. **EDGE-007-013:** aprobado validar sobre la fecha resultante; notas editables sin cambiar a una fecha posterior a `deceasedAt`.
8. **EDGE-007-014:** aprobado cancelar la publicación si en T2 una mascota de la huella pasó a DECEASED.
9. **EDGE-007-016:** aprobado exigir confirmación explícita en UI y auditar Fallecido→Vivo.
10. **EDGE-007-017 + D7-01 (#51):** aprobado texto «Hubo cambios en tu hogar o en tus mascotas. Puedes volver a generar tu hogar para ver los cambios.» + línea aparte «Generaciones restantes: R» (conteo numérico en aria-label).
11. **D7-02 (#14):** aprobada Opción B únicamente para Peso, Medidas, Vacunas y Desparasitaciones.
12. **Resto:** D7-03 literal «Estado de vacunación»; D7-04 sin alertas para fallecidas (fuera de alertsSummary/globalAlertStatus/WITH_ALERTS); D7-05 rechazar altas y ediciones con fecha resultante posterior a `deceasedAt`; N2-07-01 aprobada con las condiciones anteriores.

## Restricciones vigentes
- Documentos 007 siguen en DRAFT hasta cerrar el pase de /architect y el gate /mouse (T1005).
- Rama `007-ux-ficha-mascota-fallecimiento` se crea desde `006-escena-hogar-pixel-art` (8dea731), NO desde main, antes de cualquier cambio en `src/`.
- Sin push. Sin merge. Ninguna tarea `[x]` ni `COMPLETED` sin firma de Neo.
