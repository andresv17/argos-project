# Contratos — Feature 013 (DRAFT)

**Sin cambios de contrato.** La feature 013 no añade ni modifica esquemas (`schemas/`), OpenAPI, máquinas de estado ni catálogo de errores. Es presentación y un módulo de contenido de datos puros.

- **#83**: el contenido legal es un módulo TS (no un contrato JSON Schema); su integridad se valida con pruebas de unidad, no con `compile-contracts.sh`.
- **#84**: `/admin` reutiliza los endpoints existentes y su autorización por rol de servidor; no hay endpoints nuevos ni cambios de OpenAPI (`INV-ADM13-001`).
- **#85**: `households` permanece en tablas, rutas de API, tipos y contratos; solo cambia el texto visible.
- **Si durante la implementación surge la necesidad de un cambio de contrato** (por ejemplo, `Q13-05` aprobada con edición del catálogo de errores), se detiene el bloque y `/keymaker` escala a `/architect` (Caso B) y a Neo (Nivel 2) antes de continuar.
