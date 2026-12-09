# Diagnóstico 021 D3 — gsutil (T2950/T2951)
Fuente: hallazgos reportados por Neo en la orden de cierre (2026-12-06). No hay salida de `gsutil` archivada en disco.
- Bucket: 41 objetos (según Neo).
- Causa 1: `argos-deployer` no tenía rol sobre el bucket.
- Causa 2: no existía binding WIF para `sanitize-stored-images.yml@refs/heads/main`.
- Remedio aplicado: `objectViewer` / `objectUser` temporal a nivel de bucket, revertido tras el apply.
- Nota de conciliación: el dry-run contó 39 `procesadas` contra 41 objetos reportados. La diferencia de 2 no está explicada en disco. Pendiente de Neo o de revisión de `/rama`.
