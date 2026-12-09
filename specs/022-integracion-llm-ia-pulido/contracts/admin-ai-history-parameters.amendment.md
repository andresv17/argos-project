# Enmienda admin 1.13.0 — retención del historial del asistente (D22-17) — `APPROVED` (Architect 2026-12-09; aprobado por Neo (Nivel 2) 2026-12-09)
Aditiva MINOR sobre admin 1.12.0 y anteriores (intactos). Archivo: `openapi/admin-ai-history-parameters.openapi.yaml` (acumulativa, 25 claves). Como 1.11.0/1.12.0, no entra a `compile-contracts.sh` (sin `x-sdd-error-catalog` propio; `/keymaker` la referencia).

- `ai.owner.history_max_turns` INTEGER, defecto **10**, rango 1..50: turnos máximos guardados por usuario y mascota.
- `ai.owner.history_retention_days` INTEGER, defecto **30**, rango 1..365: días de conservación.
- Regla: **N turnos O D días, lo que se cumpla primero**. Ambas visibles en `/admin` > Parámetros > «Asistente IA».
- Constraints en el catálogo: enteros `min`/`max` (compatibles con `AdminParameterConstraints` de 009; no repite el problema de las claves STRING de 1.12.0).

Condición C2.1 de `/rama` (T3432): `/admin` solo edita estos dos parámetros; **no** expone ni lee turnos del historial (REQ-IAD22-025, INV-022-017); la prueba de inventario de rutas está en T3450.

Firma pendiente (Neo): firma 2 en `tasks.md` T3431 (resumen en el bloque «Resumen para la firma de T3431»).
