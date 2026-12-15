# Veredicto Oracle — Bloque E, fallo c/d del callback (#190, T3993) — 2026-12-14
Commit auditado: 778575e. Veredicto: **PASS** (0 CRIT/ALTA/MEDIA; 1 INFO).

Firma del contrato (sin commitear): el diff de google-callback-failure-0.1.0.openapi.yaml cambia solo x-sdd-status DRAFT->APPROVED, x-sdd-metadata.status y .approval (texto de firma de Neo). change_note conserva el texto DRAFT (INFO-1).

Verificaciones:
1. 400/ERR-AUTH-GOOGLE-FAILED uniformes; text/html solo si Accept contiene el token text/html (oauth-landing.ts acceptsHtml); Vary: Accept y no-store en ambas; problem+json en ausente, application/json y */* (t4040:50-62). OK.
2. CSP = INV-024-008 exacta (oauth-landing.ts:19, aserto toBe exacto en t4040:30); no-store, no-referrer, nosniff. OK.
3. oauthFailurePage() sin parametros: HTML estatico, destino constante "/"; t4040 compara byte a byte dos causas distintas y niega code/state/error en el cuerpo. Oraculo real. OK.
4. 429 (limiter.consume antes del try, google-auth.routes.ts:82), 500 (sin code ERR-AUTH-GOOGLE-FAILED, se relanza) y callback /admin sin cambios: el diff de la ruta solo toca el import y 5 lineas en el catch (:106-110). OK.
5. t1120, t1125, t3995, t1134-privacidad-logs: sin cambios de archivo en el commit; pasan. OK.
6. Sin cambios en src/generated, legal/**, privacy-content.ts ni contratos 004 (git diff --name-only 21c6b3f..778575e: 6 archivos, ninguno prohibido). OK.
7. Deteccion por `code` (google-auth.routes.ts:107) y no instanceof: correcto, el error lo lanza la clase de un generado antiguo (v31) y el manejador reconoce multiples clases (v31..v47, problem-details.ts:72); instanceof contra una sola version fallaria. Es seguro porque solo activa una rama de formato; el throw posterior mantiene el flujo. OK.

Gates etapa 1: tsc 0 errores; vitest 5 archivos / 37 tests pasan (t4040 3, t3995 6, t1120 18, t1125 3, t1134-logs 7); verify-oracles 1295 archivos, 0 debiles, CUMPLE; verify-traceability --feature 024 CUMPLE (pureza 0).

Hallazgos: INFO-1 change_note del yaml aun dice "0.1.0 DRAFT ... Firma pendiente" (contratos/openapi/google-callback-failure-0.1.0.openapi.yaml:19); cosmetico, no requiere revalidacion. INFO-2 el reply.header('vary','Accept') reemplaza y no agrega a un Vary previo; sin impacto observado (el test lo cubre).
Nota: la firma del yaml sigue sin commitear; commitearla es decision de Morpheus/Neo.
