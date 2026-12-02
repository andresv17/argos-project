# Acta final de cierre Feature 017 — T2393 [GOV] (HEAD 622e3ad, 2026-12-01)

**Autor:** /oracle (subagente, sonnet). **Veredicto: CUMPLE CON ESCALADA.** Segunda y última corrida de `test:gate` (autorizada por Neo, Nivel 2). Sin correcciones aplicadas, sin `[x]`, sin `APPROVED`/`LOCKED`, sin `git push`.

## Salida real de cada gate (orden solicitado)
| # | Gate | Resultado |
|---|---|---|
| 1 | `SDD_STRICT_EVIDENCE=1 bash scripts/verify-traceability.sh --feature 017` | rc=0. IDs trazados 156/156; 2 EXCLUDED (NFR-017-001, SC-017-011, decisión Neo Nivel 2); Spec→tasks 1:1 112/112; pureza 0; CUMPLE |
| 2 | `npx tsc --noEmit` | rc=0, 0 errores |
| 3 | `npm run test:gate` (única corrida de cierre) | **rc=1**. Cadena previa verde. Vitest: 1 archivo fallido / 750 ok / 5 skip (756); **1 test fallido** / 11246 ok / 637 skip (11884); 512,75 s |
| 4 | `bash scripts/verify-oracles.sh` | CUMPLE (886 archivos, 0 débiles) |
| 5 | `bash scripts/verify-ci-ready.sh` | LISTO PARA CI (4/4) |
| - | Traza `--feature 015` / `--feature 016` | CUMPLE, rc=0; 218/218 y 124/124, pureza 0; sin cambios |

Los 4 fallos de la corrida anterior (t1404, pin 012, t1936 x2) ya NO fallan: las correcciones 27d57c2, d26d876, cd196df están verdes.

## Único fallo de test:gate, clasificado (sin corregir)
- `tests/security/exploits/t591-revalidacion.security.spec.ts:220` (T591R-2, "con scrypt real: una sola verificación de hash por intento... tiempos indistinguibles"): `expected 2.8887665478147113 to be less than 2` (cociente máx/mín de tiempos de scrypt).
- **Clasificación: preexistente ajeno a 017 (Feature 004, test de temporización sensible a carga).** El archivo se creó en fae60db (T591, 004); su última modificación es 2dce52f (010); ningún commit de 017 toca el test ni `src/` de login/auth. Aislado pasa: 4/4 corridas posteriores del archivo 9/9 (una de ellas con la suite recién terminada). Es un flake de timing bajo carga de la suite completa (en la corrida previa de cierre no falló).
- Riesgo: BAJA/INFO para 017, pero deja el `test:gate` formalmente en rc=1 (no se repite la suite: solo se autorizó una más).

## Verificaciones adicionales
- `package.json` version `0.17.0` OK (T2390).
- `terraform/scheduler.tf` línea 11 `schedule = "*/15 * * * *"`, sin apply (T2391).
- T2390..T2396 sin `[x]` (grep sin coincidencias); `specs/017-*/tasks.md` sin modificaciones.
- `specs/005-album-archivos-clinicos/tasks.md` (1 línea) y `playwright.config.ts` (4 líneas) siguen modificados SOLO en working tree, sin commits de 017 sobre ellos (`git log main..HEAD` vacío): ajenos a 017, no tocados por oracle; verify-ci-ready 4/4 no los trata como bloqueo.

## Decisión escalada a Neo (Nivel 2)
Aceptar el cierre con `test:gate` rc=1 por un único flake de temporización de 004 (pasa aislado 4/4), o autorizar una tercera corrida / estabilizar el test (deuda ajena, p. ej. ampliar umbral o `retry`) antes de T2394. Recomendación oracle: aceptar, el resto de gates está verde y el CI del PR repetirá la suite.

## Pendientes humanos
1. T2394 (Neo): abrir PR (Closes #119..#128, incluye scheduler.tf); en CI vigilar el flake T591R-2.
2. T2395 (Neo): aprobar `terraform apply` en `produccion` tras merge y deploy verde, con C1 (apply tras deploy verde), C2 (versión del secreto `argos-scene-quota-hmac-secret`), C3 (revisar plan TF) de /link.
3. T2396 (Neo): checklist, `[x]`/COMPLETED de T2390..T2393 y firma `APPROVED`/`LOCKED`.
