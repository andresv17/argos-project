# Acta T4205 — npm run test:gate (Feature 024) — /keymaker, 2026-12-14

- Comando: `npm run test:gate` (una sola corrida válida; la previa interrumpida con 143 no cuenta).
- Fecha/hora inicio: 2026-12-14 22:35:59 (vitest). Duración vitest: 821.04 s.
- Código de salida: **1** (FALLA). Las etapas previas del gate (compile-contracts 002/003/006, verify-traceability 002/003/006, verify-oracles, tsc) pasaron; falló `vitest run --coverage`.
- Conteos: Test Files 15 fallidos / 1155 pasados / 5 saltados (1175). Tests 20 fallidos / 14922 pasados / 742 saltados (15684).
- Salida completa: claude/acta-keymaker-T4205-testgate-024-2026-12-14.txt
- No se arregló nada ni se marcó [x] en tasks.md.

## Fallos (20 tests en 15 archivos)
Agrupados por causa probable (diagnóstico preliminar, sin verificar contra git stash):
1. UsageStatsPanel.tsx (admin/) importa de `/web/` (3): tests/unit/presentation/t3140-perfil-admin-puros-021.spec.ts (T3140 T1235); tests/integration/api/t1235-portal-admin-ui-009.api.spec.ts (T1235).
2. Ruta nueva sin registrar en el registro central de roles (2): tests/security/t1525-registro-central-rutas-h7-011.security.spec.ts — `GET /api/admin/stats/usage` (+1 más) montadas y no registradas (REQ-ADM11-003, H-7); ambos tests.
3. Marca «Argos» visible en src/presentation/web (2): tests/unit/t1404-marca-tipi-bloque-a-010.spec.ts; tests/unit/presentation/t2618-base-global-019.spec.ts (1 aparición cada uno).
4. Parámetro nuevo `public.stats_threshold` altera el orden del catálogo (1): tests/integration/api/admin-governance-parameter-015.api.spec.ts esperaba `care.absence_min_inactive_days` última.
5. Autocompletado 008 (3): tests/integration/api/sc053-sin-busqueda-correo-008.api.spec.ts; t1188-autocompletado-colaboradores-008.api.spec.ts (2 tests). Arrays de consultas con elementos extra (probable lectura adicional, p. ej. contador de uso).
6. Cabecera `set-cookie` ya no es string (`.split is not a function`) (2): tests/integration/api/t556-limite-duplicados.api.spec.ts; t556-microchip-trivial.api.spec.ts.
7. tests/integration/contracts/t3263-compilador-022.spec.ts: "expected undefined to be 2" (v44/v45 de 001/002) — contrato/compilador.
8. Semgrep ownerUserId (2): tests/integration/gates/t1621-regla-owner-compare-012.spec.ts (d) 1 hallazgo, (c) semgrep exit 1.
9. Logs redactados (1): tests/security/h07-escritores-log-redactados-018.security.spec.ts (REQ-SEC18-005), 1 escritor interpolado.
10. DomainError interpola datos (1): tests/security/t2314-error-5xx-logs-017.security.spec.ts (NFR-017-002), 1 interpolación.
11. backup-chaos (3): tests/security/exploits/backup-chaos.security.spec.ts L252 y vectores 1/2 (imagen no idéntica byte a byte tras ROLLED_BACK; 3er elemento false). Posible causa: escritura de contadores de uso 024 durante la importación fallida, o flaky; confirmar.

Detalle (líneas, diffs) en el .txt de salida.

## Triaje posterior (keymaker, 2026-12-14; sin nueva corrida del gate)
Corregidos (024): G1 copia propia del calendario en admin/, G3 `tipi.invalid`, G9 redactSecrets en master-key, G10 mensaje fijo en DomainError. Specs dirigidos verdes, tsc 0.
Pruebas desfasadas por la 024 (sin tocar): G2 (t1525 no lee admin-usage-stats-0.1.0 ni admin-users 0.2.x: rutas stats/usage y users/:ref/quota-resets), G4 (offset at(-46) debe ser -47 por email.cost_micro_usd_per_email), G5 (spyOnReads cuenta userActivity.touch y usageCounters.increment del middleware de auth), G7 (t3263 espera lista hasta v46; compile-contracts.sh ya incluye v47), G6 (login emite mas de una cookie, set-cookie es arreglo).
Sin tocar: G8 hallazgo semgrep en co-ownership-use-cases.ts:381 (codigo de la 024, T3943); G11 backup-chaos (imagen difiere; probable escritura previa de actividad/contadores 024, no verificado contra main).

## Corrida r2 (tras correcciones ordenadas por Neo)
- Comando: `npm run test:gate > ...-r2.txt 2>&1`; **EXIT=1**. Vitest 835.55 s. Test Files 1170 pasados / 5 saltados (1175); Tests 14942 pasados / 742 saltados, **0 fallidos**.
- Unico fallo: `ERROR: Coverage for branches (94.91%) does not meet global threshold (95%)` (statements 98.71, funciones 99.43, lineas 98.71). Faltan 13 ramas cubiertas (13397/14115).
- Mayores huecos de ramas (src/application): maintenance-use-cases 29, scene-run 27, owner-request 26, scene-use-cases 23, chip-dispute-admin 21, co-ownership 20, backup 16, ai-assistant 16, admin-profile 15, google-auth 14. No se determino cuanto aporta la 024 frente a main.

## Corrida r3 — VERDE
- Comando: `npm run test:gate` (salida en claude/acta-keymaker-T4205-testgate-024-2026-12-14-r3.txt). **EXIT=0**. Vitest 810.21 s.
- Test Files 1172 pasados / 5 saltados (1177). Tests 14953 pasados / 742 saltados (15695), 0 fallidos.
- Cobertura: sentencias 98.71 %, **ramas 95.04 % (13445/14146)**, funciones 99.43 %, lineas 98.71 %.
- Pruebas nuevas de cobertura (sin cambiar logica): tests/unit/application/t4205-credenciales-ramas-024.spec.ts y tests/unit/application/t4205-guarda-baja-ramas-024.spec.ts.
- Sin commit, push ni [x]. T4205 queda en REVIEW (techo del agente).
