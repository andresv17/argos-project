# Paso manual previo al primer despliegue: ARGOS_INVITE_EMAIL_ENC_KEY (023, T3790)

Fecha: 2026-12-12. Autor: /link (orden de Neo, Level 2). Sin apply ni push realizados por el agente.

Estado: el despliegue (`.github/workflows/deploy-argos.yml`) ya exige el secreto `argos-invite-email-enc-key`. Si no tiene versión numérica habilitada, el despliegue se aborta. Terraform define el contenedor del secreto y sus permisos (`terraform/secret_manager.tf`, `iam.tf`), pero no crea el valor.

## Qué debe hacer Neo (una vez, antes del primer despliegue)

1. Generar 32 bytes aleatorios en base64 o en 64 hex. Secreto nuevo, distinto de todos los HMAC y nunca derivado de otra clave. No pegar el valor en chat ni en el repositorio.
2. Crear el contenedor y cargar la versión 1 (el contenedor también lo puede crear `terraform apply` de Neo, aparte):

   ```text
   gcloud secrets create argos-invite-email-enc-key --replication-policy=automatic --project=<project_id>   # solo si el contenedor no existe
   printf '%s' "$ENC_KEY" | gcloud secrets versions add argos-invite-email-enc-key --data-file=- --project=<project_id>
   ```

3. Verificar que hay una versión habilitada: `gcloud secrets versions list argos-invite-email-enc-key --project=<project_id> --filter="state=ENABLED"`.
4. Corrida obligatoria de PostgreSQL real con las migraciones 0075 y 0076 (CI o `TEST_DATABASE_URL`) antes de desplegar. Lo ejecuta Neo, no este agente.

Notas: `ARGOS_INVITE_EMAIL_ENC_KEY_VERSION=1` va fijo en el workflow como variable normal. Cambiar la clave exige rotación (`_PREV`), no sobrescribir la versión.
