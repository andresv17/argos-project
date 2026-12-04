# Enmienda al pin de rutas admin 013 (t1846): DELETE /api/admin/about/photo

- Fecha: 2026-12-03
- Estado: aprobado por Neo en chat
- Motivo: la Feature 020 (REQ-MED20-004) añadió la operación DELETE /api/admin/about/photo al registro de rutas admin. El pin de t1846 pasa de 42 a 43 operaciones.
- Alcance: solo el conteo en tests/integration/t1846-rutas-admin-por-rol-013.spec.ts; sin cambios de contrato.
