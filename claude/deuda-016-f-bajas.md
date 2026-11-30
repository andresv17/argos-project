# DEUDA-016-F — Hallazgos BAJA del Bloque F (Feature 016)

Registrada: 2026-11-30 por /morpheus. Origen: `.specify/memory/audits/oracle-016-bloqueF-2026-11-30.md`. Estado: ABIERTA, no bloquea 016.

- H-016-F-1: el SAST de T2272 (9) quedó como escaneo de fuentes dentro de la prueba unitaria, no como regla semgrep en `tests/security/sast-rules/`.
- H-016-F-2: en `PetsPage.tsx`, el efecto de `?pet=` llama `setSearchParams` tras el `await`. Si la persona navega a otra ruta mientras carga la búsqueda, podría volver a `/`. Sin prueba.
- H-016-F-3: la prueba axe excluye el chip «Perfil de …» por coincidencia de texto (ver DEUDA-014 abajo).
- Nombre del zip: en disco `tipi-notificacion.zip`; spec y tasks citan `tipi-notificacion-final.zip`. Alinear el texto.
