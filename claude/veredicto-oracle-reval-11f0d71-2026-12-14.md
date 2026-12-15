# Veredicto /oracle — revalidación corta de 11f0d71 (MEDIA-1, Feature 024) — 2026-12-14

Veredicto: **PASS** (CRIT 0, ALTA 0, MEDIA 0, BAJA 1, INFO 0)

Alcance: commit 11f0d71 sobre 2586c2c (archivos: deploy-argos.yml, deploy-argos-workflow.spec.ts).

1. Aborto: en la rama sin versión de argos-phone-hmac-key, si master-key.ts conserva `export const MIGRATION_WINDOW_OPEN = true;` el job hace `exit 1`. Hoy la ventana está abierta (master-key.ts:51), por lo que aplica. OK.
2. Mensaje: nombra PHONE_HMAC_KEY y MIGRATION_WINDOW_OPEN y da `gcloud secrets versions add argos-phone-hmac-key --project <proyecto> --data-file=-`; sin valores. OK.
3. Rama de versión no numérica sigue con `exit 1`; se conservan `::add-mask::` y `PHONE_SECRET_FLAG` (`--set-secrets`). OK.
4. Desconexión de la ficha: solo por ventana cerrada (emergency-config.ts devuelve null si PHONE_HMAC_KEY falta; ventana cerrada = cambio de código de Neo). missingLegacySecrets/assertLegacySecretsPresent coherentes con el aborto. Sin otra vía. OK.
5. Test: la nueva aserción acota el bloque, exige el grep, extrae el cuerpo del if y verifica PHONE_HMAC_KEY, gcloud, exit 1, ausencia de valor tras --data-file y que la ventana real siga en true. Fuerte. El diff de tests no elimina ninguna línea (solo +14): no debilita nada.
6. Sin cambios en contratos, src/generated, legal/** ni privacy-content.ts (diff 2586c2c..11f0d71 solo toca el workflow y el spec).

Gates: tsc --noEmit OK; vitest deploy-argos-workflow.spec.ts (43) + t4172 (3) = 46/46; verify-oracles CUMPLE (1310 archivos, 0 débiles); verify-traceability --feature 024 CUMPLE (pureza 0 violaciones).

Hallazgo BAJA-1: el aborto del workflow no distingue entorno, mientras la app solo exige las legadas con NODE_ENV=production; un despliegue a staging sin la versión también abortaría. Es el lado seguro y es transitorio (hasta cerrar la ventana); no requiere ronda adicional (CLAUDE.md §7.3).
