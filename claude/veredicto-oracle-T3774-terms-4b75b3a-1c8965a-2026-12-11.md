# Veredicto /oracle — T3774 infra de secretos de correo (4b75b3a) y Manada -> Tipi en terms.ts (1c8965a)

- Fecha: 2026-12-11 · Rama 023-invitaciones-carne-novedades · HEAD revalidado: 1c8965a (padre 4b75b3a)
- Veredicto: **PASS CON CONDICIONES** (0 CRIT, 0 ALTA, 0 MEDIA, 0 BAJA, 3 INFO). La condición es de Neo (dependencia del archivo PetsPage.tsx no commiteado y [HUM] de T3774).

## Órdenes de Neo verificadas (lectura en disco)

| Orden | Resultado | Evidencia |
|---|---|---|
| Secretos sin secret_version | CUMPLE | `terraform/secret_manager.tf` añade solo 3 contenedores (`email-webhook-secret`, `unsubscribe-hmac-secret`, `suppression-hmac-secret`), con `prevent_destroy`; ningún `google_secret_manager_secret_version`; no existen contenedores `_PREV`. Ninguna otra referencia en `terraform/` fuera de secret_manager.tf e iam.tf. |
| secretAccessor solo argos-run | CUMPLE | `iam.tf` líneas 312+: 3 miembros `run_*` con `secretAccessor` sobre `service_account.run`; no hay `secretAccessor` para deployer. A nivel de secreto, sin roles de proyecto. |
| viewer solo argos-deployer | CUMPLE | 3 miembros `deployer_secret_viewer_*` con `secretmanager.viewer` sobre `service_account.deployer`; run no recibe viewer sobre estos secretos. |
| deploy-argos.yml: nunca latest | CUMPLE | `add_email_list_secret` usa `optional_latest_version` (versión numérica más alta), valida `^[0-9]+$` y `::add-mask::`; inyecta `NOMBRE=secreto:<n>`. Ningún `:latest` para estos secretos. |
| Sin _PREV | CUMPLE | Único `_PREV` en el workflow es un comentario; `PREV_REVISION` (línea 305) es la revisión de rollback preexistente, no el par de rotación. |
| Fail-closed HMAC con Resend activo | CUMPLE | Con `RESEND_API_KEY_VERSION` no vacío, `ARGOS_UNSUBSCRIBE_HMAC_SECRET` y `ARGOS_SUPPRESSION_HMAC_SECRET` son `required`: sin versión habilitada `exit 1` (la función se invoca sin subshell, el exit aborta el job). Sin Resend son `optional`. Webhook `optional` (sin él, 401 uniforme en la app). |
| Texto legal sin alterar versión 0.2.0 ni desplegada | CUMPLE | `src/domain/legal/legal-documents.ts` no está en el diff de 1c8965a (sha256 6319b004...06d580b1; versión 0.2.0 en terms y privacy). Solo cambia texto: `terms-content.ts` (encabezado §6 «Tipis compartidos»), fixtures `tests/fixtures/legal-013/{terms,privacy}-baseline.html` regenerados y el pin sha256 de privacidad en t3519 (d7f19e58... -> d5bc0b7c...). No hay aceptación ni versión desplegada tocadas (nada en src/infrastructure ni migraciones). |
| Asistente sin tocar | CUMPLE | Ningún archivo `assistant-*`, `AssistantChat/AssistantHerdPanel`, `ai-parameters-view` ni `prompt-parameters-view` en el diff de 1c8965a; «Manada» sigue en esos textos y en los comentarios. |
| Cambio de concordancia | CONFORME | `src/domain/shared/terms.ts`: singular/plural «Tipi/Tipis» y artículos masculinos (un, el, este, del, al, ningún, nuevo, último, todo el); espejo en web/admin terms.ts. |

## Compuertas de etapa 1 (CLAUDE.md §7.1)

- `npx tsc --noEmit`: exit 0.
- vitest dirigido, 17 archivos, 136/136 verdes (maxForks 2): t3774-secretos-correo-listas-iac (4), t3519 terminos, t3241-manada-terms-022, t2991, t3767 unit y api, t3768 (ruta y aviso), t1525-config-raiz y t1525-tipos-rol, t1846 rutas admin por rol, terraform-logging-012, t2513 exclusiones, y las 4 suites terraform-* tocadas por 4b75b3a (iam, iam-secrets, labels, secret-manager).
- `bash scripts/verify-oracles.sh`: CUMPLE (1233 archivos, 0 débiles).
- `bash scripts/verify-traceability.sh --feature 023`: CUMPLE (pureza 0 violaciones).
- `terraform fmt -check -recursive terraform/`: exit 0. No se ejecutó plan, apply ni gcloud.
- No se corrió `test:gate` ni carpetas enteras; no se editó código ni contratos.

## Hallazgos

- **INFO-1 (literal pendiente, archivo de Neo)**: `src/presentation/web/pages/PetsPage.tsx:560` conserva «Sin ${HP.s} asignada» (renderiza «Sin Tipi asignada»; falta concordancia masculina: «asignado»). Archivo con cambios sin commitear de Neo; no se tocó. Dejar en «asignado» cuando Neo suelte el archivo (y su prueba asociada si la hay).
- **INFO-2 (nombre de exclusión de logs)**: `argos-exclude-baja-restablecer-clave-requests` reduce el literal por debajo de la regla «sin token literal de 43 caracteres» de terraform-logging-012 (literal de 39). Renombrar un recurso `google_logging_project_exclusion` implica destruir y crear en el plan: revisar `terraform plan` (T3774 [HUM], lo ejecuta Neo); la exclusión no estaba aplicada aún según el informe de /link.
- **INFO-3 (alcance de la prueba t3774)**: la aserción de fail-closed verifica la presencia de la estructura y el mensaje, no ejecuta el script bash; es lectura estática. Aceptable para etapa 1; la verificación real ocurre en el primer despliegue.

## Condiciones (Neo, Nivel 2)

1. T3774 sigue [HUM]: Neo aplica `terraform plan/apply`, carga las versiones con los comandos de `claude/informe-link-T3774-2026-12-11.md` §3.2 ANTES de desplegar con Resend activo (de lo contrario el despliegue aborta por diseño).
2. Corrección de «asignada» -> «asignado» en PetsPage.tsx al soltar el archivo.

Sin [x], sin push. Hashes: 4b75b3a78b92, 1c8965ae67d0.
