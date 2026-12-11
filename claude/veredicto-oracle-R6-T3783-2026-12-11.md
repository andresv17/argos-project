# Veredicto /oracle — R6 control operativo (T3783) — 2026-12-11

Commits auditados: b047cb2 (T3772), 41572d8 (T3773), 6c265cb (bitácora). Rama 023-invitaciones-carne-novedades. Solo lectura de código; sin [x], sin push.

## Veredicto: BLOQUEADO (1 MEDIA, 1 INFO). MAX_RETRY = 1: devolver a /keymaker.

## Gates de etapa 1
- `npx tsc --noEmit`: 0.
- vitest dirigido (36 archivos, maxForks 2): 35 pasan, **1 falla** (399/401 pruebas, 1 skipped): `tests/unit/t3618-claves-admin-parameters-1151-023.spec.ts:28`.
- `bash scripts/verify-oracles.sh`: CUMPLE (1228 archivos, 0 débiles).
- `bash scripts/verify-traceability.sh --feature 023`: CUMPLE (pureza 0).
- `git diff --stat -- src/generated`: vacío. Ningún `contracts/**` en b047cb2 ni 41572d8.

## Hallazgos
- **MEDIA R6-ORA-01** — Oráculo de conteo/offset sin actualizar. `tests/unit/t3618-claves-admin-parameters-1151-023.spec.ts:28` usa `ADMIN_PARAMETER_KEYS.slice(-13, -6)`; con las 8 claves nuevas al final (`src/domain/platform/admin-parameter-catalog.ts:136`) el bloque `DELTA_1151` queda en `slice(-21, -14)`. El test falla (devuelve `ai.owner.period_quota_max`... mezclado con las claves de invitaciones/verificación/modo). La bitácora del keymaker lista t3618 «fila a fila» y t3630, pero no este archivo, y declara «33 archivos 407 verdes»: la suite no estaba en su lote. Corrección trivial (cambiar el slice a `-21, -14`); es oráculo roto que cambia código de prueba, por eso MEDIA y no BAJA.
- **INFO R6-ORA-02** — `src/application/use-cases/email-verification-use-cases.ts:78` usa `.sendingPaused` (= modo PAUSED), correcto; el nombre del campo queda ambiguo frente a `invitationsBlocked`, sin efecto funcional.

## Verificaciones conformes
- (a) Catálogo 52 claves: `admin-parameter-catalog.ts:76-84` y `:301-311` coinciden con `admin-parameters-1.16.0.openapi.yaml:28-44` (rangos 10..60, 1..1000, 1..100, 1..10000, 5..1440, 1..5000; defectos ALL, 30, 10, 3, 60, false, 60, 500). `email.sending_mode` como STRING con `allowed` cerrado (`:302`), documentado en el código; no es fallo. Los 8 van al final (`:136`).
- (b) Modo efectivo: `transactional-email.ts:26-30` (`sending_paused=true` → PAUSED; si no, `sending_mode`; ilegible → ALL). Invitaciones: `email-invitation-use-cases.ts:77,141,163,172` bloquean en CRITICAL_ONLY y PAUSED con 503 `ERR-INV23-SENDING-PAUSED` (guardado y envío diferido reevaluado). Verificación: solo PAUSED la detiene (`email-verification-use-cases.ts:78`). Reset: pasa por `deliverTransactional` + `templateAllowedInMode` (CRITICAL sale en CRITICAL_ONLY, no en PAUSED); 202 neutro intacto; probado en `t3772-modo-envio-limites-023.api.spec.ts:33,51,99,117` (pasan). Notificaciones: `notification-email-dispatch.ts:53` solo en ALL.
- (c) Baja 1..10000: `email-lists.ts:97-98` (regex `{0,4}` y tope 10000); Novedades 1..5000 defecto 500: `email-lists.ts:89-93`.
- (d) UI: `EmailParametersPanel.tsx` montado dentro de `ParametersPanel.tsx:356` («Parámetros generales»), subbloque «Correo de Tipi», sin séptima tarjeta (desviación registrada por el keymaker; el prototipo aprobado tiene seis; no bloquea). Sin secretos, tokens ni claves en el panel ni en la vista.
- (e) Oráculos 44→52 y offsets actualizados en t1258, t1269, t1307, t3437, promo-catalog-015, suggestions-admin-catalog-022, t3630 y t3618 fila a fila (pasan); falta el de R6-ORA-01.
- (f) `src/generated` y `contracts/**` intactos. TODO de compilación 1.16.0 queda para T3784 (INFO esperado).

## Siguiente paso
/keymaker: corregir `tests/unit/t3618-claves-admin-parameters-1151-023.spec.ts:28` a `slice(-21, -14)`, correr ese archivo + tsc (revalidación corta, sin rondas por BAJA/INFO). Luego T3783 puede pasar a REVIEW. No marcado [x].
