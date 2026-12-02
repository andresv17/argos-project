# DEUDA-011-E2E-VISUAL-OBSOLETOS

- **Origen:** auditoría de Feature 013 (oracle de A-01, 2026-11-28). Preexistente: falla igual en la base 8dab1f0.
- **Qué (fuera de 013):**
  - `tests/e2e/visual/estado-vida-007.spec.ts:49` y `tests/e2e/visual/pestanas-007.spec.ts:30`: esperan 7 pestañas; la ficha tiene 11 desde ebf6ec0 (feature 011: Compartir y Álbum).
  - `tests/e2e/visual/pet-dashboard.spec.ts:122-123`: espera «1 vencidas · 1 próximas»; la UI dice «1 vencida · 1 próxima».
- **Acción:** actualizar aserciones a la UI vigente en un ticket aparte. No se tocó en 013 para no mezclar alcance.
