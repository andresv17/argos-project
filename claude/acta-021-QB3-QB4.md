# Acta N-21-02 — Limitador de la ficha pública y alergias críticas (Q-B3 / Q-B4) — Feature 021

**Estado:** `REVIEW` (redactada por `/keymaker`, 2026-12-04; sin código ni pruebas). Neo revisa y firma `[x]` del bloque E (T2981). **Requisitos:** NFR-021-001. **Respuestas Q21:** Q21-02, Q21-03.

## Q-B3 — Limitador de visitas a la ficha pública: SIN CAMBIO (Q21-02)
- Una visita completa a la ficha pública son **3 aciertos** del mismo contador: shell `/e/`, ficha `/api/emergency/{token}` y foto `/api/emergency/{token}/photo` (`QR_SCAN_HITS_PER_VISIT = 3`).
- `QR_SCAN_MAX_PER_IP_PER_MINUTE = 30` equivale a **10 visitas por IP y minuto** (`QR_SCAN_MAX_VISITS_PER_IP_PER_MINUTE = 10`). Ya está documentado en `src/domain/platform/feature-012-limits.ts` («Q-B3, aceptado por Neo (020)»).
- El valor numérico no cambia: lo fija `emergency-card.schema.json` (`x-sdd-constants`, `APPROVED`). Cambiarlo exigiría tocar un contrato aprobado, fuera de alcance de 021 (0 contratos nuevos, NFR-021-005).

## Q-B4 — `CriticalAllergiesEditor`: SE QUEDA EN COMPARTIR (Q21-03)
- El editor de alergias críticas permanece donde está: la pestaña Compartir de la mascota (`PetsPage.tsx`, bajo `qrTabPolicy(myRole).showAllergies`). No se mueve a Salud ni a otra pestaña.
- Sin cambio de código, de textos ni de pruebas en 021.

## Alcance
Documental: ningún archivo de `src/`, `tests/` ni `specs/` se modifica por esta acta.
