# Quickstart de verificación manual (Feature 017)

Puertos aislados (`E2E_API_PORT`, `E2E_WEB_PORT`); dos cuentas (OWNER y READER/otro usuario); viewports 320/1024/1280 px.

## §A — Bugs P0 (`[GH:#119]`)
1. Cuenta nueva con escena habilitada («10 de 10»): generar → éxito y «9 de 10». Repetir con cuota global > 0.
2. Compartir un Tipi con un `READER`: iniciar sesión como `READER`; no hay alertas del Tipi origen en ficha, Tipis ni Centro de notificaciones; `GET` de alertas devuelve vacío.
3. Provocar los casos del catálogo (`409`/`412`, mascota ajena, concurrencia): mensaje claro, no el genérico; revisar logs: sin correo ni tokens.

## §B — URL (`[GH:#121]`)
Cambiar pestañas en ficha, Tipis y `/admin`; recargar (F5) → misma pestaña y subsección; Atrás/Adelante; `?tab=zzz` y pestaña sin permiso → defecto sin error.

## §C — Mascotas y Tipis (`[GH:#120]`)
«Mis mascotas» sin ajenas; Tipi principal primero; crear Tipi seleccionando mascotas propias; aviso de consulta nuevo; sección Miembros ordenada.

## §D — Parámetros (`[GH:#126]`)
Elegir fecha cierra el calendario; peso con flechas de `0.1`; gráfica con ejes; síntoma con hora; categorías con `Síntomas` primero y `Otro` último.

## §E — Medios (`[GH:#122]`)
Abrir cada tipo de imagen en lightbox (`Escape`, clic, foco devuelto); subir 5 fotos con una inválida: resultado por archivo y reintento.

## §F — UX y países (`[GH:#125]`)
Descripciones en Modo cuidador, Compartir, Escena; selector con ~240 países, búsqueda con tildes; Ficha QR sigue rechazando teléfonos inválidos.

## §G — Mi perfil (`[GH:#128]`)
Subsecciones en 320/1024/1280; recargar conserva la subsección; cuenta, teléfono, notificaciones intactos.

## §H — Modo Cuidador (`[GH:#123]`)
Historial de rutinas desactivadas con tomas; filtro multiselección de mascotas en Tipis → Modo cuidador; `VIEW_ONLY`/`BASIC_LOG` sin cambios.

## §Cierre
`terraform fmt`/`validate`; revisión del `plan` (`0 add, 1 change, 0 destroy`) por Neo tras el merge.

## §A2 — Cuotas y límites de escenas (`[GH:#119]`, tras `T2324`)
1. Dos usuarios `OWNER` del mismo hogar (A y B). A agota su cuota propia (5/mes), sus intentos del día y los fallos de la escena; B sigue con sus contadores completos y genera (`SC-017-016`, `SC-017-017`).
2. Semilla: cupo global inicial **80** (80 × 0,045 = 3,60 USD ≤ techo 5 USD); el techo editable no supera el absoluto de código 5 000 000 µUSD (`AD-17-21`). En `/admin` → escenas: los 12 límites con valor, defecto, alcance, descripción y autor; subir el cupo global por encima de `floor(techo / costo)` se rechaza mostrando «caben N imágenes» (`SC-017-015`).
3. Provocar cada bloqueo y comprobar su mensaje con fecha o ventana: techo USD, cupo global, cuota propia, cooldown, fallos, cerrados sin llamada, intentos del actor (`SC-017-013`); con el techo bloqueando, el cupo global no baja (`SC-017-014`).
4. Cambiar `scene.limit.max_pets` y comprobar, sin reiniciar y en ≤ 60 s, el cambio en la escena (`SC-017-019`).
