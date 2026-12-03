# DEUDA-019-E2E-AXE-TRACING

- Fecha: 2026-12-02
- Origen: cierre Feature 019 (T2691, remediación MEDIA de /oracle); versión de cierre 1.0.0.
- Estado: ABIERTA (pendiente de feature posterior). Registrada por /keymaker por mandato de Morpheus.

## Excepción acotada
REQ-VER19-001, REQ-VER19-002 y SC-019-006: verificación de responsividad (320/768/1024/1280) y accesibilidad axe WCAG 2.1 AA mediante el script manual `claude/evidencia-019-cierre/responsive-a11y.ts`; resultados en `claude/evidencia-019-cierre/` y `claude/evidencia-019-oracle-axe/` (0 serias/críticas en web y admin, desborde 0). Pendiente de anclaje en `tests/` en una feature posterior.

## Remedio
Convertir `responsive-a11y.ts` en suite e2e/Playwright con axe anclada en `tests/` con las etiquetas REQ-VER19-001/002 y SC-019-006, y retirar la excepción de `scripts/verify-traceability.sh` (bloque 019).
