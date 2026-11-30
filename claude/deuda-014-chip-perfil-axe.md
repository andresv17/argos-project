# DEUDA-014-CHIP-PERFIL-AXE — Chip de perfil con nombre accesible no coincidente

Registrada: 2026-11-30 por /morpheus (hallazgo previo de la e2e de accesibilidad del Bloque F, Feature 016).
Estado: ABIERTA. Origen en la Feature 014 (commit 0833b2d). No es regresión de 016.

`<a aria-label="Perfil de Beto" href="/cuenta">` en AppShell (≥ 1024 px) produce `label-content-name-mismatch` (serious) en axe, sobre `.max-w-full`.
La e2e de Bloque F lo aísla y lo informa como «HALLAZGO PREVIO 014». Propuesta: que el nombre visible del chip contenga el texto del `aria-label`, o que el `aria-label` coincida con el texto visible.
