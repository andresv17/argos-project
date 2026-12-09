# Enmienda `suggestions` 0.5.0 — `APPROVED` (Architect 2026-12-08; aprobada por Neo, Nivel 2, 2026-12-08)
Aditiva MINOR sobre `suggestions` 0.4.0 (`openapi/suggestions-0.4.0.openapi.yaml`, `APPROVED`, intacto), 0.3.0, 0.2.0 y 0.1.0 (intactos). Archivo: `openapi/suggestions-0.5.0.openapi.yaml`.

1. **Campo nuevo `category`** (opcional) en `CreateSuggestionResponse` (`POST /api/suggestions`, `201`): categoría asignada por el clasificador. Enumeración **cerrada e idéntica** a `SuggestionCategory` de 0.1.0 (`Nueva funcionalidad`, `Mejora UX/UI`, `Error / Falla`, `Seguridad / Privacidad`, `Otro`).
2. **Presencia**: solo cuando `analysis = ANALYZED`; con `NOT_ANALYZED` la propiedad se **omite** (no `null`). Ningún `required` cambia; la petición no cambia.
3. **Privacidad (INV-022-003)**: valor del enum, nunca texto del autor ni salida libre del modelo; un valor fuera del enum se trata como `NOT_ANALYZED`.
4. **Sin** operaciones, errores, auditoría ni columnas nuevas (la categoría ya se persiste en el grupo). Clientes de 0.1.0..0.4.0 siguen válidos.
5. **Compilación**: no compilado aquí; `/keymaker` integra la propiedad en `CreateSuggestionResponse` y registra 0.5.0 tras la firma (ya otorgada).

**Decisiones de Neo (2026-12-08)**: (1) 0.5.0 `APPROVED`; (2) confirmado: `category` se omite (no `null`) con `NOT_ANALYZED`.
