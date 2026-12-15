# Veredicto /oracle — revalidación corta 2c070ba, 9acc781, 2586c2c (024, 2026-12-14)

Veredicto: PASS CON CONDICIONES (0 CRIT, 0 ALTA, 1 MEDIA, 0 BAJA, 1 INFO).

## Gates etapa 1
- npx tsc --noEmit: limpio.
- vitest (16 archivos, 212 tests, todos en verde): t4136, t4173, t4174, audit-secret, build-server, t951, validate-secrets, t873 (4 archivos), t4172, terraform-iam, terraform-iam-secrets, terraform-secret-manager, terraform-labels.
- verify-oracles.sh: 1310 archivos, 0 débiles, CUMPLE. verify-traceability.sh --feature 024: CUMPLE, 0 violaciones de pureza.

## Verificaciones
1. 2c070ba: usage-stats-view.ts HOUSEHOLDS_CREATED = «Manadas creadas»; t4136 fija el rótulo y que «Hogares creados» no aparece. OK.
2. 9acc781: master-key.ts (missingLegacySecrets/assertLegacySecretsPresent) exige las 6 variables solo con NODE_ENV=production y MIGRATION_WINDOW_OPEN=true; ausente o vacía lanza error con el nombre y registra solo nombres. server.ts llama assertLegacySecretsPresent() tras loadMasterKeyConfig. t4174 recorre las 6 variables x (undefined, '') y comprueba que el valor nunca se imprime; audit-secret cubre arranque real (PHONE_HMAC_KEY vacía → exit 1, nombre sí, valor no). Oráculos fuertes. Sin pérdida de supresiones, invitaciones ni hashes (las legadas son las _PREV). OK.
3. 2586c2c: secret_manager.tf solo contenedor (sin google_secret_manager_secret_version ni variable), prevent_destroy, replicación auto. deploy-argos.yml: versión numérica obligatoria con exit 1, add-mask, sin latest. iam.tf: secretAccessor solo para argos-run; viewer solo para deployer. t4172 usa regex por bloque y negativos; fuerte. OK.
4. Sin cambios en contratos, src/generated, legal ni privacy-content.ts (git diff 9349b2f..2586c2c vacío para esas rutas).

## Hallazgos
- MEDIA-1 (condición) .github/workflows/deploy-argos.yml:196-208 vs src/infrastructure/config/master-key.ts (LEGACY_SECRET_ENVS incluye PHONE_HMAC_KEY): el despliegue trata argos-phone-hmac-key como opcional (sin versión, solo avisa y no inyecta PHONE_HMAC_KEY). Con la ventana abierta, una revisión desplegada sin esa versión NO arrancará en producción (fail-closed por MEDIA-1). No es defecto de código, pero es una trampa operativa: o el workflow aborta si falta la versión mientras dure la ventana, o Neo garantiza la versión antes de desplegar. No modificado (orden: solo reportar). Decisión de Neo/Morpheus.
- INFO: verificar que las demás legadas (audit, unsubscribe, suppression, invite, invite-email-enc) siguen siendo obligatorias en el workflow; audit e invite-email-enc lo son por lectura del diff; las demás se resuelven en el bucle de línea 265 (no auditado en detalle).

## Condición
Resolver MEDIA-1 (PHONE_HMAC_KEY opcional en deploy) antes del primer despliegue real con ventana abierta, o documentar que la versión de argos-phone-hmac-key debe cargarse antes.
