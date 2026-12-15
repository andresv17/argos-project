# Acta /oracle — T3961 Bloque C 024 (#193 acceso, #194 registro) — 2026-12-14
HEAD f9eaad7, rama 024-pulido-ux-gestion-admin. Veredicto: PASS CON CONDICIONES (condiciones: fallos preexistentes ajenos al bloque, abajo).

## Gates etapa 1 (CLAUDE.md §7)
- npx tsc --noEmit: exit 0.
- vitest dirigido (17 archivos: t3955, t3962, t3963, t3954, t1249, t1244, t1245 api y persistence, t3514 unit y api, t3810, auth.api, web-client, credentials.security, t2536, t3803, t3740): 17/17 archivos, 153/153 tests pass. Solo avisos useLayoutEffect SSR (ruido).
- verify-oracles.sh: 1281 archivos, 0 debiles, CUMPLE.
- verify-traceability.sh --feature 024: CUMPLE (spec->tasks 138/138; trazados 26/152; pureza 0).

## Verificaciones de integridad
- legal/** y privacy-content.ts: sin cambios vs 9a4e3c8 (diff vacio).
- Contratos: auth-registration-status-0.1.0 sin cambios; error-catalog-0.2.1 solo cambia en 421f0de (firma de Neo, T3941, previo al Bloque C); sin cambios desde aee0d1d (fin Bloque B). Ningun contrato tocado por el bloque.
- tasks.md: 0 casillas [x] nuevas desde aee0d1d. T3950 queda en REVIEW (texto), sin [x].
- src/tests tocados por el bloque: auth-use-cases, app, registration-ticket, auth.routes, use-cases, AccountStatusPage, AuthPages, registration-status-api y sus suites; coherente con T3952..T3963.

## Fallos preexistentes (suites fuera del bloque, clasificados por archivo)
1. tests/security/exploits/ui-invitation-logs.security.spec.ts:57 (INV-AUTH2-002): setTimeout nuevo en pages/AccountPage.tsx. Archivo NO tocado por el Bloque C; ultima modificacion 0500f75 (Bloque A, T3912/T3913). Preexistente respecto de C; origen Bloque A. Las otras pruebas del archivo pasan.
2. tests/unit/presentation/t3014-sin-estilos-manuales-021.spec.ts (2 tests): admin/UsersPanel.tsx declara 1 role alert/status manual sobre el tope 0. UsersPanel.tsx NO tocado por el Bloque C (ultima modificacion 16e34fe, 023/Bloque B). Preexistente; origen previo a C.
Ambos son de otros bloques: no bloquean C, pero deben resolverse antes del test:gate de cierre.

## Hallazgos
CRIT 0 / ALTA 0 / MEDIA 0 del bloque. 
MEDIA-PRE (no del bloque): los dos fallos preexistentes arriba (AccountPage.tsx setTimeout; UsersPanel.tsx alert manual) romperan test:gate final si no se corrigen o autorizan.
BAJA/INFO: trinity MEDIA/BAJA, DEUDA-LEGAL-PRIVACIDAD-024 y Bloque O ya cubiertos (§7.3), sin revalidar.
