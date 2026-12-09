# Acta 021 D3 — Final (Bloque C, T2961)
- Dry-run idempotente 47593325282: a_sanear = 0, errores = 0 (procesadas 39, ya_saneadas 39).
- Apply 47593204919: saneadas 37, a_sanear 0, errores 0.
- Reversión IAM verificada (Neo): 0 bindings de `argos-deployer` en el bucket; WIF restaurado solo a `deploy-argos.yml@refs/heads/main`.
- Causa T2950/T2951 (según Neo): `argos-deployer` sin rol sobre el bucket y sin binding WIF para `sanitize-stored-images.yml@refs/heads/main`.
- Residual aceptado: ilegibles/animadas listadas por alcance (ilegibles 0 en el dry-run 1).
- Sin `claude/acta-021-D3-autorizacion.md` ni `claude/diag-021-D3-gsutil.md` en disco: pendientes de Neo y no fabricados.
