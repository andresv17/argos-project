# /link — Prueba mínima de disponibilidad gemini-3.1-flash-lite en us-central1 (T3203 / INV-022-010)

- Fecha: 2026-12-07 · Feature 022 · Rama `022-integracion-llm-ia-pulido`
- Autorización: Neo (Nivel 2), 2026-12-07, una única llamada mínima. Sin driver en producción, sin cambios de IAM, sin despliegue, sin escritura en Neon, sin commit.
- Citas de partida: `claude/merovingian-022-T3203-cita.md` §3 (contradicción: página del modelo lista solo global/us/eu; página de ubicaciones lo sitúa en Iowa/us-central1).
- Identidad: cuenta de usuario activa en gcloud (`java1652@gmail.com`, cuenta local). No se usó la cuenta de servicio `argos-run` de `terraform/iam.tf` ni se creó ninguna clave ni se hizo impersonación. No se imprimió ningún token.
- Proyecto: `argos-av-2026` (proyecto ARGOS). `gcloud config get-value project` devolvía `(unset)`; el proyecto se tomó de la referencia del registro. Es el proyecto de producción (ver `claude/link-022-T3210-prod-lectura.md`). No existe un proyecto no productivo de ARGOS; `make-automations-461219` es otro proyecto y no se usó.
- Llamada: una sola `generateContent` al endpoint regional `us-central1-aiplatform.googleapis.com`, modelo `gemini-3.1-flash-lite`, prompt de una palabra ("Hola"), `maxOutputTokens: 8`.

## Resultado

- Código HTTP: **404**
- Estado: `NOT_FOUND`
- Mensaje literal (recortado): "Publisher model `projects/argos-av-2026/locations/us-central1/publishers/google/models/gemini-3.1-flash-lite` was not found or your project does not have access to it. Ensure you are using a valid model name and that the model is available in the specified region."

## Conclusión

**Modelo disponible en us-central1: NO CONCLUYENTE (con inclinación a NO).**

- El 404 no distingue entre tres causas: (a) el modelo no está servido en us-central1 (coincide con la página del modelo, que solo declara global/us/eu), (b) el proyecto no tiene acceso al modelo, o (c) el identificador no coincide con el publicado. El mensaje lo dice explícitamente.
- No es un 403 de permisos, así que no se trata de un bloqueo de IAM demostrado. No se tocó IAM.
- No se hizo ninguna llamada de control (por ejemplo, a un modelo conocido en us-central1) porque la autorización era de una sola llamada. Esa comprobación separaría (a) de (b) y (c).
- Implicación para INV-022-010 (d): el endpoint regional us-central1 para este modelo no queda confirmado. Usar la multirregión `us` o el endpoint global según lo que declare la página del modelo, o dejar el punto como pendiente.

## Pendiente de decisión de Neo

- Si se quiere cerrar (a) frente a (b)/(c), hace falta una segunda llamada de control, que requiere nueva autorización.
- Mientras tanto, INV-022-010 (d) sigue «a confirmar». No se marca nada como `[x]` ni se cambian estados normativos.
