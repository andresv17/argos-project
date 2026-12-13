# Veredicto /oracle — revalidación corta A-1 (3bb3ac6 sobre 231bd77), 2026-12-11

## Verificaciones (por git show y lectura)
1. OK. `INVITE_HMAC_VERSION="$(latest_version argos-invite-hmac-secret)"` (latest_version = lista versiones ENABLED, orden numérico, la mayor); si no es `^[0-9]+$` -> mensaje que nombra el secreto + `exit 1`. `EMAIL_SECRET_FLAG` incluye ARGOS_INVITE_HMAC_SECRET antes e fuera del `if` de Resend; llega a `--set-secrets` vía `${EMAIL_SECRET_FLAG}`.
2. OK. EMAIL_DRIVER=resend, EMAIL_FROM y RESEND_API_KEY solo dentro del `if` de `optional_latest_version argos-resend-api-key`, juntos; la clave se antepone al flag del HMAC. Una sola aparición de `EMAIL_DRIVER=resend`.
3. OK. Sin valores de secreto ni `secret_version` para resend/invite (secret_manager.tf solo contenedores). "latest" aparece solo como nombre de función de resolución (`latest_version`, que devuelve versión numérica) y `ubuntu-latest`; nunca como versión de contenido.
4. OK. Comentarios del workflow, cloud_run.tf, secret_manager.tf y preparacion-T3637 ya dicen que el HMAC es obligatorio y que el despliegue aborta. Nota INFO: preparacion-T3637 línea 62 y 77 aún dicen que el código no lee ARGOS_INVITE_HMAC_SECRET (obsoleto tras C-4); documental.
5. OK. `loadInviteHmacConfig` lanza si falta el secreto con NODE_ENV=production o EMAIL_DRIVER=resend; aborto del workflow y fallo de arranque son consistentes (el workflow falla antes y evita una revisión que no arranca).

## Gates
- tsc --noEmit: OK.
- vitest (t3637 + deploy-argos-workflow + terraform-*, maxForks 2): 21 archivos, 240 tests OK.
- verify-traceability --feature 023: CUMPLE. Purity: 0.
- verify-oracles.sh: FALLA (1). `tests/unit/t3637-hmac-invitaciones-workflow.spec.ts:17: expect(line).not.toBeNull()` es oráculo débil.

## Hallazgos
- **M-1 (MEDIA, test)**: el pin nuevo trae un oráculo débil que rompe `verify-oracles.sh` (compuerta de etapa 1 y CI). A-1 queda corregida en funcionalidad, pero la compuerta está en rojo. Corrección mínima (sin cambiar el workflow): reemplazar la línea 17 por `expect(line?.[0]).toBe('INVITE_HMAC_VERSION="$(latest_version argos-invite-hmac-secret)"')` o eliminar el match y confiar en `at(...)` > -1 con `toBeGreaterThan`. Cambia solo un test; revalidación = correr verify-oracles.sh y ese spec (sin nueva ronda de /oracle).
- INFO: preparacion-T3637 L62/L77 obsoletas (documental).

## Dictamen
A-1: RESUELTA en workflow/Terraform/comentarios. Compuerta verify-oracles en FALLA por M-1 -> FAIL hasta corregir el oráculo.

FROM: Oracle · TO: Morpheus · STATUS: FAIL (1 MEDIA, A-1 resuelta)
