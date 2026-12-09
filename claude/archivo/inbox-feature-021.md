# Inbox de Requerimientos — Feature 021

> **Origen:** directiva de Neo (2026-12-04). Feature 020 cerrada al 100 % (108 `[x]`, Projects #133–#143 en Done, `bc72270` en `origin/main`).
> **Base:** `main` @ `bc72270`.
> **Rango de IDs:** T2909 en adelante, sin reuso (020 llegó a T2908).
> **Instrucción para Architect:** lee cada punto de este archivo como entrada funcional equivalente al prompt de Neo.

## Reglas de proceso (directiva de Neo)
1. **Etiquetas `[GH:#N]`:** conservarlas en los encabezados de cada bloque o User Story, o en las tareas `Txxx` de `tasks.md`.
2. **Sincronización con Projects:** cuando `tasks.md` quede listo, y cada vez que se marquen `[x]` al avanzar o cerrar un bloque, ejecutar `node scripts/gh-project-sync.mjs sync --tasks <ruta-a-tasks.md>` para pasar los Issues a *In Progress* / *Done* y dejar el comentario.
3. **Linked PR:** al final, asociar el PR a la tarea (`**Linked PR:** #<N>`).
4. **Prueba local primero:** todo debe probarse en local antes de cualquier test o compuerta, para validar la funcionalidad correcta.

## Decisiones aprobadas por Neo

### D1. Quitar la hora de Bogotá en «Hoy» y «Vigente hasta»
- **Qué:** quitar la referencia a la hora de Bogotá en el bloque «Hoy» de la pestaña «Modo cuidador» (`src/presentation/web/components/CarePanel.tsx`, ~línea 99) y en «Vigente hasta» (Niveles de cuidadores).
- **Vista pública:** el bloque «Hoy» también aparece en `src/presentation/web/components/CareLinkPublic.tsx` (~línea 161). Revisar si aplica el mismo cambio.
- **Contrato y tests:** actualizar el contrato correspondiente y las pruebas `t1656` y `t1931`.
- **Origen:** decisión Q20-01=A de 020 (hora de pared + zona IANA). Confirmar si el cambio afecta a Q20-01.

### D2. Caducidad de 30 días para invitaciones por correo sin aceptar
- **Qué:** las invitaciones por correo a un hogar sin aceptar caducan a los 30 días. Hoy son filas inertes sin TTL.
- **Origen:** H-RAMA-T2821-03 (`/rama`).
- **Revisar con `/rama`:** política de retención, si la caducidad es borrado duro o un estado, y su efecto sobre `STATE-HOUSE-MEMBERSHIP-001`.

### D3. Compuerta de fotos guardadas (migración T2908): nada pasa sin diagnóstico
- **Qué:** la migración de fotos anteriores a 020 no se ejecuta (ni `apply`) hasta cerrar el fallo `ERR-MEDIA-STORAGE-UNAVAILABLE` del dry-run del run 47237465009 (65 errores de almacenamiento, 2026-12-04).
- **Paso 1 (solo lectura):** confirmar con la identidad `GCP_DEPLOY_SA` si puede leer `gs://argos-<project_id>-media` (`gsutil ls`). Un 403 apunta a IAM. Si no, revisar nombre del bucket y red.
- **Paso 2:** solo con el dry-run en 0 errores de almacenamiento se pasa a `apply`, con `IRREVERSIBLE` en la confirmación.
- **Criterio de salida:** acta con contadores en disco. Sin esto, 021 no avanza en la parte de fotos.
- **Nota:** las fotos subidas desde 020 ya se sanean al guardar. La cola pendiente es la anterior a 020 y no crece.

## Pendientes heredados de 020 (a incluir en 021)
- **Q-B1 (saneo en el servidor):** el saneo al guardar debe hacerse en `PutAvatarUseCase` y migrar las existentes. Requiere `/architect` y `/rama`. (Neo ya decidió que se sanee al guardar.)
- **Q-B2 (orientación EXIF):** al sanear al guardar se pierde la orientación EXIF. Alternativa: girar la imagen al guardar. Pendiente de decisión de Neo.
- **Q-B3 (limitador de visitas):** el shell `/e/` cuenta además de ficha y foto (3 aciertos por visita, no 2). Propuesta: tope de 15 a 10 visitas por IP y minuto (decisión de 012). Pendiente de aceptación de Neo.
- **Q-B1 (saneo en servidor):** cerrado como ya implementado en 020 (T2902). 021 solo inventaría y migra. Respuesta de Neo.
- **Q-B2 (orientación EXIF):** residual aceptado por Neo (WebP y «Acerca de» sin orientación). No se giran píxeles.
- **Q-B3 (limitador):** aceptado por Neo: 10 visitas/IP/min, sin cambios.
- **Q-B4:** `CriticalAllergiesEditor` se queda en Compartir. Respuesta de Neo.
- **Fotos ilegibles o animadas:** se dejan intactas y listadas (alcance e id). Respuesta de Neo.
- **Issues [021] fuera del inbox** (#137, #138, #139, #147, #148, #149, #150): pendiente de decisión de Neo (Q21-08).
- **Deudas BAJA de 020:**
  - `wcag.spec.ts:132` sin clic previo en «Mis Tipis».
  - Selectores Día/Mes/Año e InfoTip por debajo de 44 px.
  - Safari y Firefox sin probar en el scroll de pestañas.
  - Cobertura de `scene-use-cases` (23 ramas) y `emergency-use-cases` (8 ramas) sin cubrir.
  - Trinity BAJA: `householdAlertsText` trata `myRole` undefined como legible (sin impacto real, el servidor filtra).
- **Error-catalog 020:** formato lista; ¿se queda así? Default: sí.

## Fuera de 021 (sin fecha)
- Ninguno de los anteriores. T2707 (`CF-IPCountry`) ya verificada en producción (`tipi.pet` devuelve `{"country":"CO"}`).
