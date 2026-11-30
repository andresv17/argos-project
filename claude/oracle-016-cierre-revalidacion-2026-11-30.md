# Acta de /oracle — Revalidacion corta del cierre de 016 (T2288 [GOV]) — 2026-11-30

Rama `016-centro-notificaciones-tipi`. Remediacion keymaker: 7dae240, fd81974, 34ea734, b4200f6, 3838143 (sobre 6533a26). Sin ediciones, sin commit, sin push, sin `[x]`, sin `test:gate` completo.

| # | Compuerta | Resultado |
|---|-----------|-----------|
| 1 | `SDD_STRICT_EVIDENCE=1 verify-traceability --feature 016` | CUMPLE; 124/124; spec->tasks 115/115; pureza 0; 2 EXCLUDED por decision de Neo (NFR-016-003, SC-016-025) |
| 2 | traceability 014 / 015 | CUMPLE (26/55 informativo y 218/218), pureza 0 |
| 3 | `npx tsc --noEmit` | rc 0 |
| 4 | vitest dirigido (6 archivos: version-unica-015 7, t778 5, generated-004, ops-http 60, maintenance-route 21, ui-invitation-logs 9) | 6/6 archivos, 111/111 pruebas, 0 omitidas |
| 5 | `verify-oracles.sh` | 812 archivos, 0 debiles, CUMPLE |
| 6 | `verify-ci-ready.sh` | LISTO PARA CI, 4/4 (iii ya PASA: sin tracked modificados en src/tests/terraform/.github) |
| 7 | ui-invitation-logs.security | 9/9 |
| 8 | Muestreo @implements | 6 modulos leidos; asociaciones correctas (ver abajo) |
| 9 | git show --stat de los 5 commits | Solo scripts/verify-traceability.sh, src/ (use-cases, domain/notifications, routes, persistence, presentation/web, generated/machines y generated/v31/machines) y tests/. 0 archivos en specs/, contracts ni terraform/ |

## Muestreo @implements
- notification-retention.ts: REQ-RET16-003, EDGE-016-002/028 y SC-016-021 coinciden (borrado en la misma UoW, anonimizacion de actor). EDGE-016-003/004 (cascada de mascota/cuenta) las cubre en parte la FK de BD y aqui solo `dropNotices*`/`anonymizeActor`: asociacion aceptable pero laxa (INFO).
- notification-sweep.ts: EMI16-003/005/008, EDGE-016-018/029/030, SC-016-010/015 coinciden (rutina vencida, enlace por vencer, VACCINE/DEWORMING con fecha en clave).
- maintenance-use-cases.ts (docblock de `purgeExpiredNotifications`): RET16-001/002, NFR-016-004, EDGE-016-012/032, SC-016-019/020 coinciden con la purga por lotes con lock_timeout.
- notifications.routes.ts: NOT16-003..006/011, NFR-016-005, EDGE-016-020/037, ERR-NOT16-* coinciden (orden 403/401/429/404/422, 401 uniforme cuenta inactiva, 404 uniforme).
- notification-emitter.ts / notification-policy.ts: lectura de cabecera y firma; IDs de emision, destinatarios autorizados, exclusion de cuentas no ACTIVE y preferencias coinciden (verificacion por cabecera, no por cada funcion).
Ninguna asociacion errada.

## Hallazgos
CRIT 0; ALTA 0; MEDIA 0; BAJA 0; INFO 3.
- INFO-1 (heredada) T2286/T2287 siguen `[ ]`; las firma Neo.
- INFO-2 (heredada) recorrido manual de `quickstart.md` a 320/1024/1280 y PG omitido (sin TEST_DATABASE_URL) pendientes.
- INFO-3 `ops-http` /healthz (4874 ms) y `maintenance-route` 401 (4874 ms) siguen cerca de 5 s en esta corrida; con timeout de 15 s ya no fallan (MEDIA-2 mitigada, no causa raiz).
- INFO-4 etiquetado laxo de EDGE-016-003/004 en notification-retention.ts (ver muestreo).

## Veredicto: CUMPLE para cierre tecnico (ALTA-1, ALTA-2, MEDIA-1 resueltas; MEDIA-2 mitigada). El gate 3 completo no se repitio (CLAUDE.md §7); la ultima corrida completa fue roja por las causas ya corregidas, por lo que Neo decide si acepta esta revalidacion dirigida o pide una corrida final en CI.
