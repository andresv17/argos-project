# Research — Feature 021
- **R-21-01 (D3)**: el run `47237465009` falló con 65 `ERR-MEDIA-STORAGE-UNAVAILABLE`; el script solo cuenta. `terraform/iam.tf` da `objectUser` solo a `argos-run`, el deployer no tiene rol en el bucket y el WIF está atado a `deploy-argos.yml@main` (H-T021-2): causa probable de 403. Hipótesis a descartar con `gsutil ls`: nombre de bucket distinto de `argos-<project_id>-media`; `TF_VAR_project_id` vacío en `produccion`; red/timeout. Ninguna confirmada.
- **R-21-02 (D2)**: la co-propiedad ya purga filas inertes a 30 d (`CO_OWNER_UNRESOLVED_RETENTION_DAYS`, `maintenance-use-cases.ts`); el hogar no. Patrón reutilizado sin lotes ni presupuesto (D-E técnico 3). Las invitaciones por correo guardan la etiqueta `por correo <8 hex>` (`invite-by-email.ts`), no un campo: de ahí el discriminador explícito (H-RAMA-T2912-02).
- **R-21-03 (Q-B1/Q-B2)**: ver `spec.md` F-21-01/02. `diag-020-T2755a-exif-fotos.md` documenta el origen de la pregunta. Cerrada como nota N-21-01.
- **R-21-04 (D1)**: ver F-21-04; los contratos de 012 conservan «hora de Bogotá» en descripciones y no se editan.
- **R-21-05 (D3, escritura)**: ver F-21-07 (orden de escritura y reanudación).
