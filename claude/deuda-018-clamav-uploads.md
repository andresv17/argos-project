# DEUDA-018-CLAMAV-UPLOADS — ClamAV real diferido en uploads/disputas (Feature 018)

Registrada: 2026-12-02 por /architect, por decisión de Neo (Nivel 2) Q18-03 = Diferir (Logos iter 124).
Estado: ABIERTA (aceptada por Neo). No bloquea el cierre de 018. Se cita en el reporte final T2594.

- **Decisión**: sin ClamAV real en producción. ClamAV no está en `terraform/`.
- **Control vigente**: validación determinista de MIME, magic bytes, extensión y tamaño (`deterministic-malware-scanner.adapter.ts`, puerto de antimalware); pruebas locales en T2550.
- **Riesgo residual**: un archivo con firma de malware conocida pero MIME/magic bytes válidos y dentro del tamaño permitido no sería detectado por firmas antivirus. Probabilidad baja (uploads autenticados, tamaño acotado, rate limit, sin ejecución en servidor), impacto medio (distribución a otros usuarios que abran el archivo).
- **Criterio de activación futura** (cualquiera): (1) apertura de uploads a usuarios no autenticados o a terceros; (2) incremento material del volumen o de los tipos de archivo permitidos (p. ej. documentos ofimáticos o ejecutables embebibles); (3) hallazgo de malware real en un upload; (4) requisito legal o de un cliente. Al activarse: feature propia con puerto antimalware real, Terraform (servicio ClamAV/Cloud Run job), IAM y pruebas; dependencia de Nivel 2 (decide Neo).
- **Revisión**: reevaluar al cerrar la 018 y antes de la feature 020.
