# Acta /oracle — Revalidación corta Bloque B [GH:#30] Feature 018 (pre-commit) — 2026-12-02

Veredicto: CUMPLE (sin decisiones nuevas para Neo; pendientes conocidos listados abajo).

## Disco
- tasks.md: solo T2500, T2592 y T2505 están [x] (Neo). Ningún agente marcó [x]. T2501.. y T2591..T2597 siguen [ ].
- src/generated: sin cambios (git status vacío).
- t578-medios y t608-subida-transporte: sin diff (no se relajaron). `perUserMax` ya no existe en src ni tests.
- Cambios de Bloque B sin commit: 54 archivos tracked (382+/112-) más tests/security nuevos y login-rate-limit.ts.

## Gates etapa 1 (salida real)
- `npx tsc --noEmit`: sin errores, EXIT 0.
- `npx vitest run tests/security/ + t578 + t608 + t1944 + account-pet-additive-fields-012 + terraform-root`: 79 archivos pasan, 1144 tests pasan, 5 omitidos, 0 rojas.
- `verify-oracles.sh`: 917 archivos, 0 oráculos débiles, CUMPLE.
- `verify-traceability.sh --feature 018`: 48/48 IDs propios mapeados, pureza 0 violaciones, CUMPLE.
- test:gate NO ejecutado (reservado a T2591).

## Decisiones de Neo reflejadas
- scrypt N=32768 (adapter) + `needsRehash` + rehash en login (auth-use-cases); prueba h-s4-02 verde.
- MIN-01: `criticalAllergies` = [] sin READ_ALERTS (pet-use-cases); no se lee la BD.
- 403 en asignación a hogar no ACTIVE (assignment-use-cases, ERR-ACC-FORBIDDEN); sentinels matriz-ids asierta 403 en path/body/query, verde.
- perUserMax retirado; cuerpo idle 10 s + request timeout 60 s (B9).
- COOKIE_SECURE fail-closed en production/staging (app-config).
- Login por IP (login-rate-limit.ts, LOGIN_IP_LIMIT 30/15 min, auth.routes por request.ip).
- H-07: h07-escritores-log-redactados-018 (estática) verde.
- B5: terraform/logging.tf con 3 exclusiones (invitees q=, pets q=, chip-requests cursor=), verificadas en terraform-root.spec.

## Reorientación de aserciones (t1944, 012)
Solo cambia el caso READER: de ['Penicilina','Polen'] a []. t1944 conserva CAREGIVER y ADMIN con alergias y añade caso READER = []. En 012 la ternaria mantiene CAREGIVER con alergias (el parametrizado cubre OWNER/EDITOR/CAREGIVER). No se debilitan oráculos de OWNER/EDITOR/CAREGIVER/ADMIN. Reescritura verificada por diff.

## Pendientes conocidos (no bloquean)
- T2594: residuales aceptados (H-018-B6-01b, H-018-T2545-01, CORP ZAP 90004, DEUDA-018-DEVDEPS-SCA, residuales /sentinels, tope x2 por max_instance_count).
- T2595a/T2595b [HUM]: R2 SHA-256 fuera de banda, regla X-Origin-Verify en Cloudflare, TRUST_PROXY_HOPS, HSTS.
- T2591 [GOV]: test:gate único al cierre. T2593, T2596, T2597 abiertos.
- Nota: 5 tests omitidos preexistentes en la corrida; EDGE-018-003 residual.
