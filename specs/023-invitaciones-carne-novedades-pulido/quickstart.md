# Quickstart — Feature 023
Puertos aislados: `E2E_API_PORT`, `E2E_WEB_PORT`; nunca `pkill`. IA y correo en modo `fake`/nulo (el proveedor real de correo no existe hasta T3624). Cada tarea: prueba local primero, luego `npx tsc --noEmit`, `npx vitest run <spec>`, `bash scripts/verify-oracles.sh`, `bash scripts/verify-traceability.sh --feature 023`.
