# Quickstart — Feature 022
1. Rama: `022-integracion-llm-ia-pulido` desde `main` @ `0594d21` (la crea `/morpheus`).
2. Entrada: `claude/inbox-feature-022.md` (7 requerimientos). Sincronización: `node scripts/gh-project-sync.mjs sync --tasks specs/022-integracion-llm-ia-pulido/tasks.md` (al iniciar y cerrar bloques; la ejecuta `/morpheus`).
3. Local: `npx tsc --noEmit`; `npx vitest run <specs del bloque>`; `bash scripts/verify-oracles.sh`; `bash scripts/verify-traceability.sh --feature 022`. Puertos aislados `E2E_API_PORT=3100`/`E2E_WEB_PORT=5173` según `claude/entorno-y-lecciones.md`; IA siempre con `ARGOS_AI_DRIVER=fake` en desarrollo y CI.
4. Contratos 022 (tras firma de Neo): `bash scripts/compile-contracts.sh --feature 022` (escribe `src/generated/v44/`, solo `/keymaker`).
5. Cierre: `npm run test:gate` una sola vez (T3402) y PR con `Linked PR` en cada tarea (T3404).
