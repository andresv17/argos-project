# Oracle 018 — T2593 Auditoría FINAL de cierre — 2026-12-02

Autor: /oracle (solo lectura de código; escritura solo en claude/). Sin push, sin `[x]`, sin `test:gate` ni `test:e2e` nuevos.

## VEREDICTO: CUMPLE CON ESCALADA

Los 4 gates de etapa, la trazabilidad estricta y las remediaciones de 018 están verificados en disco. Una escalada para Neo: la corrida del test gate de cierre NO muestra EXIT 0 en disco (ver §3).

## 1. Árbol y commits
- Rama `018-seguridad-2-0`, HEAD `a28a1a2` (2026-12-02).
- Presentes y ancestros de HEAD: 89cdd68, a79a6be, 54c5bb8, df00f1f, e7b04f4, 3357dc0, a28a1a2.
- `git status`: solo cambian logs `claude/log-*`, `registro-proceso-argos.md`, handover, `.claude/settings.json` y sin seguimiento (logos, evidencias, `scripts/logos.py`, `.claude/skills/superdesign/`). `git diff HEAD -- src tests terraform .github .env.example` vacío. Coincide con lo esperado (no commiteados por diseño).

## 2. Gates (ejecutados por Oracle hoy sobre HEAD a28a1a2)
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | EXIT 0, sin errores |
| `bash scripts/verify-oracles.sh` | 937 archivos, 0 débiles, CUMPLE |
| `SDD_STRICT_EVIDENCE=1 bash scripts/verify-traceability.sh --feature 018` | CUMPLE; 39/39 trazados; 18 EXCLUDED; spec→tasks 48/48; pureza 0 violaciones |
| `bash scripts/verify-ci-ready.sh` | 4/4 PASA (semgrep, tests sin claude/, sin cambios sin commit, Playwright guardado): LISTO PARA CI |
Coincide con `claude/evidencia-018-cierre/ci-ready.log` y `traza-018-estricta-cierre.log`. (`traza-018-estricta-final.log` muestra 39/52 FALLA: corrida previa a la lista de exclusión, superada.)

## 3. Test gate (ESCALADA)
- `claude/evidencia-018-cierre/test-gate-cierre-final.log` (13:21, 967 s): `Test Files 3 failed | 796 passed | 5 skipped`, `Tests 3 failed | 11674 passed | 639 skipped (12316)`.
- Los 3 fallos son timeouts de 5000 ms preexistentes de 010/002: `t1411-paginas-legales-bloque-b-010` (EDGE-010-004), `t1444-acerca-de-ruta-010` (EDGE-010-004), `postgres-maintenance.spec.ts` (REQ-PG-008). Aceptados por Neo como DEUDA-018-TIMEOUTS-CARGA-002-010.
- DISCREPANCIA: el log NO registra EXIT code, y con 3 tests fallidos Vitest termina con código 1; además ese log no contiene el bloque «Coverage summary», así que la compuerta de cobertura (rama ≥95 %) no se evaluó en esa corrida. La afirmación «EXIT 0» no es demostrable con el archivo. Evidencia complementaria: `test-gate-final-2026-12-02.log` (12:28, 565 s) tiene 798 passed, 0 fallos, 11671 tests, Branches 95,09 % (9128/9599), Statements 98,83 %; es verde pero anterior a `3357dc0`/`a28a1a2` (que solo tocan versión, compuerta/lista y anclas de trazabilidad en tests).
- Lectura de Oracle: no hay regresión de 018 (los 3 fallos son timeouts por carga en suites ajenas); pero el EXIT 0 literal debe quedar como decisión de Neo (aceptar la deuda con su salida real, o pedir una re-corrida aislada de esos 3 archivos). No se repite el gate (§7.2).

## 4. E2E (lee `e2e-comparacion-origin-main.md`, Seraph)
- origin/main eaebae7: 85 passed / 59 failed / 58 no ejecutados; HEAD: 90 / 56 / 56 (solo los 22 archivos con fallo).
- 55 fallos en ambos (preexistentes); 1 solo-HEAD (`pulido-017-bloque-b.spec.ts:109`) que reejecutado aislado en origin/main también falla; 4 solo-main por timeout/carga.
- Regresiones de 018 confirmadas: 0. Registrado como DEUDA-018-E2E-PREEXISTENTES.

## 5. Remediaciones de 018 presentes en disco
| Remediación | Evidencia |
|---|---|
| Login por IP | `src/infrastructure/http/login-rate-limit.ts` (`LoginIpRateLimiter`, REQ-SEC18-006, EDGE-018-014) |
| scrypt N=32768 + needsRehash | `scrypt-password-hasher.adapter.ts:27` (`N: 32768`), `:74 needsRehash`; uso en `auth-use-cases.ts:153` |
| COOKIE_SECURE fail-closed | `app-config.ts` (obligatoria y `true` en production/staging; arranque falla) |
| MIN-01 `[]` para READER | `pet-use-cases.ts:241` |
| `perUserMax` retirado | 0 ocurrencias en `src/` |
| `requestTimeout` | `app.ts:84,90,96` (`requestTimeoutMs`) |
| Exclusiones B5 | `terraform/logging.tf` (búsqueda `/api/pets?q=`, cursor de `/api/chip-requests`) |
| `ARGOS_ORIGIN_VERIFY_SECRET` fail-closed | `app-config.ts:381-584`, `plugins/origin-verify.ts` (obligatorio en production/staging) |

## 6. Hallazgos y deudas
- ALTA/CRIT: ninguno. MEDIA: la discrepancia de EXIT del §3 (documental/decisión, no cambia código).
- BAJA/INFO: sin nueva ronda de Oracle (§7.3).
- Deudas: DEUDA-018-CLAMAV-UPLOADS, DEUDA-018-DEVDEPS-SCA, DEUDA-018-E2E-PREEXISTENTES, DEUDA-018-TIMEOUTS-CARGA-002-010.
- T2589 queda cubierto en el reporte T2594 (tope ×2, refund, sin secreto dual, consola Cloudflare); su `[x]` es de Neo.

FROM: Oracle
TO: Neo (Andrés Vallejo — Level 2)
STATUS: Validation Required
DETAILS: Veredicto CUMPLE CON ESCALADA. Gates 4/4 verdes; trazabilidad 39/39; 0 regresiones de 018. Escalada: el log de cierre muestra 3 fallos (sin EXIT ni cobertura), no EXIT 0.
RECOMMENDED NEXT STEP: Neo decide el §3 y revisa el reporte `claude/018-T2594-reporte-final-2026-12-02.md`.
