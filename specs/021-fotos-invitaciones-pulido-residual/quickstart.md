# Quickstart — Feature 021 (prueba local primero)
1. `npx tsc --noEmit` y `npx vitest run <spec dirigida>` de la tarea.
2. Servidores aislados: `E2E_API_PORT=<p> E2E_WEB_PORT=<q>` (API 3100 / Vite 5173 por defecto); jamás `pkill`.
3. D1: abrir «Modo cuidador» → «Hoy», «Niveles de cuidadores» → «Vigente hasta» y la vista pública del cuidador; confirmar ausencia de «hora de Bogotá».
4. D2: invitar por correo a un hogar (una dirección con cuenta verificada y otra sin cuenta) y una invitación por username; avanzar el reloj inyectable a 30 d y ejecutar el barrido; confirmar que las dos filas por correo desaparecen, que la de username permanece y que se puede reinvitar con el mismo `202`.
5. D3: ensayo local del script en dry-run con almacenamiento en memoria; nunca contra producción sin acta. `T2950` solo tras el PASS de `/mouse`.
6. Gate de bloque: `bash scripts/verify-oracles.sh` y `bash scripts/verify-traceability.sh --feature 021` (tras T2910).
