# DEUDA-012-QR-BLOB-TESTS

- **Origen:** oracle del lote 378a6bb (feature 013), decisión Neo 2026-11-28: registrar como deuda técnica baja, NO como tarea de 013.
- **Qué:**
  - `pngDownloadBlob` y `svgDownloadBlob` (`src/presentation/web/emergency-view.ts`, ~142-163) no tienen prueba unitaria directa: falta comprobar firma PNG, tipo `application/octet-stream` y `null` ante SVG inseguro.
  - `svgBlob` (`emergency-view.ts`, ~101) queda sin uso en `src/`: código muerto a eliminar.
- **Riesgo:** bajo. La descarga se verificó en Chromium y WebKit de Playwright; Safari macOS real queda pendiente de prueba manual de Neo.
