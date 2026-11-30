# Quickstart de verificación manual — Feature 016

**Estado**: `DRAFT`. Prerrequisitos: `npm install`; `E2E_API_PORT=3100 E2E_WEB_PORT=5173` (el puerto `3000` suele estar ocupado por Grafana); base de datos local de desarrollo; **no** usar `pkill`/`killall`. Dos cuentas `ACTIVE` (`ana` y `beto`) con una mascota compartida (`ana` titular, `beto` co-propietario) y un Tipi. Orden de la regla de Neo: **primero esta verificación local** (tareas `[LOCAL]`), después compuertas y e2e. Ancho de ventana: 320, 1024 y 1280 px.

## §A `[GH:#87]` Sección Solicitudes
1. `ana` invita a `beto` como co-propietario y a su Tipi; `beto` abre **Solicitudes** (ítem de la barra). **Esperado**: ve los grupos *Aprobaciones*, *Invitaciones de co-propiedad*, *Invitaciones de Tipi* y *Reclamaciones y disputas* con sus acciones; los vacíos dicen «No tienes …».
2. Abrir un enlace con ancla (`/solicitudes#tipi`). **Esperado**: el foco queda en el encabezado del grupo.
3. En la ficha de la mascota → Co-propiedad: **Esperado**: ya no están las tarjetas de solicitud; aparece «Ver solicitudes» si hay pendientes de esa mascota.
4. A 320 px: **Esperado**: sin scroll horizontal y sin menú colapsable (el quinto enlace va en el flujo `flex-wrap` decidido por `/sati`); los botones ≥ 44 px (diseño 48 px); las insignias tienen texto `sr-only` y una sola fuente del conteo.

## §B `[GH:#95]` Modelo y API de bandeja (curl local, sesión de `beto`)
1. `GET /api/notifications?limit=10` y `GET /api/notifications/summary`. **Esperado**: lista vacía y `{unread:0, pendingAction:0, attention:0}` antes de generar eventos.
2. `POST /api/notifications/{id}/read` dos veces. **Esperado**: ambas `200`, `read_at` estable.
3. `POST …/{id-de-otra-cuenta}/read`, un id inexistente y un id mal formado (`abc`). **Esperado**: los tres dan el **mismo `404` byte-idéntico** (cuerpo y cabeceras).
4. `GET /api/notifications?cursor=basura`. **Esperado**: `422 ERR-NOT16-INVALID-CURSOR`. Con un cursor construido con el id y la fecha de una fila de otra cuenta: solo filas propias o lista vacía, nunca datos ajenos.
5. Sin cabecera `X-Argos-Request` en un `POST`. **Esperado**: `403`. Toda respuesta (también `4xx`) con `Cache-Control: private, no-store` y `nosniff`, sin `ETag`. Más de 120 lecturas por minuto → `429` con `Retry-After`.

## §C `[GH:#95]` Acción requerida y Modo Cuidador
1. `ana` invita, abre solicitud conjunta, reclama un microchip y abre una disputa. **Esperado**: `beto` (u otro titular) recibe un aviso por evento, `ana` **ninguno**; ninguno muestra microchip ni la identidad de la contraparte.
2. `beto` aprueba la solicitud conjunta. **Esperado**: el pendiente de `ana`/`beto` deja de contar (resolución automática).
3. Crear un enlace temporal «María» con rutina de medicación habilitada; usarlo desde otro navegador y marcar la toma. **Esperado**: los titulares reciben el aviso con la etiqueta «Cuidador temporal» (`Q16-10` = B) y un texto clínico genérico sin medicamento ni dosis (`Q16-08` = B); deshacer la toma genera el aviso de reversión. Ningún aviso contiene token, hash ni id del enlace.
4. Rutina vencida: adelantar el reloj local y ejecutar el mantenimiento (`runMaintenance`). **Esperado**: un solo aviso `OVERDUE` por ocurrencia (`due_at`); repetir el mantenimiento **no** duplica; purgar y volver a ejecutar el barrido **no** recrea el aviso.
5. Dos solicitudes de mascotas distintas (mismo ancla `aprobaciones`): aprobar la de una. **Esperado**: la otra sigue pendiente. Reclamar un microchip existente y uno inexistente. **Esperado**: respuesta y trabajo síncrono idénticos; el aviso llega a los titulares tras la respuesta.

## §D `[GH:#95]` Actividad y Salud/QR
1. `ana` crea una vacuna, sube una foto al álbum y cambia la escena; `beto` sale de la mascota. **Esperado**: los demás reciben el aviso; el autor no.
2. Vacuna a ≤ 15 días de vencer y mantenimiento. **Esperado**: un aviso `VACCINE_DUE_SOON` por (registro, umbral).
3. Escanear el QR público 5 veces seguidas, y un token inválido. **Esperado**: un solo `QR_SCANNED` por bucket fijo; el aviso muestra solo fecha y hora; el intento inválido no escribe nada; si la emisión falla, el escáner no lo nota.
4. Desactivación automática de la ficha QR. **Esperado**: `QR_AUTO_DEACTIVATED` para los titulares.

## §E `[GH:#96]` Preferencias
1. Mi cuenta → **Notificaciones**. **Esperado**: tres interruptores (Modo Cuidador, Actividad, Salud y QR) activos y *Acción requerida* fija con explicación; operable por teclado y anunciado por lector de pantalla.
2. Apagar *Actividad*; `ana` crea un registro. **Esperado**: `beto` no recibe aviso; reactivar **no** rellena.
3. `PUT` con *Acción requerida* en `false` (curl). **Esperado**: `422 ERR-PRE16-LOCKED-CATEGORY`, sin cambios.
4. Cortar la red y alternar un interruptor. **Esperado**: vuelve a su valor anterior con mensaje claro.

## §F `[GH:#87]` Centro en el encabezado (SVG confirmados por Neo, `Q16-03` = A)
1. Sin avisos. **Esperado**: icono *sin novedades*, nombre accesible «Notificaciones, sin novedades», panel «Estás al día».
2. Con avisos. **Esperado**: icono *con novedades* + insignia con `attention`; el cambio se anuncia en la región `aria-live` (no en la carga inicial); `99+` con más de 99.
3. Abrir el panel. **Esperado**: «Pendientes de acción» arriba, «Actividad reciente» abajo, «Ver más» si hay más de 10; `Escape` cierra y devuelve el foco al botón; clic fuera cierra.
4. Activar un ítem. **Esperado**: queda leído y navega al destino exacto (`/solicitudes#…`, ficha de la mascota, etc.); con acceso perdido, pantalla neutra «Ya no tienes acceso».
5. «Marcar todo como leído». **Esperado**: el icono se actualiza sin recargar (`Q16-05` = C: las solicitudes con fuente abierta siguen en «Pendientes» y el icono sigue con novedades hasta resolverlas).
6. Bloquear la carga de los SVG (DevTools). **Esperado**: sigue visible una etiqueta de respaldo y el botón funciona.
7. Teclado completo a 320/1024/1280 px (**no hay tema oscuro**); el panel no se cierra al tabular fuera, sí con `Escape`, clic fuera o activando un ítem; con `prefers-reduced-motion` activo: sin animaciones. Zoom 200 %: sin scroll horizontal; objetivos ≥ 44 px.
8. Perder el acceso a una mascota con avisos sin leer. **Esperado**: la insignia baja de inmediato (el resumen no cuenta avisos sin acceso).
9. Sondeo (`Q16-07` = A): el contador se refresca cada ~60 s con jitter, no con la pestaña oculta (lectura de `document.hidden`), se detiene al cerrar sesión y respeta `Retry-After`; **no** hay listeners de `focus`/`visibilitychange`/`pageshow`.

## §G `[GH:#96]` Retención
1. Con reloj fijo: una notificación leída hace 31 días y otra no leída hace 61 días, más otras vigentes (y una creada hace 61 días y leída hace 2, por el predicado único de `Q16-01` = A); ejecutar el mantenimiento. **Esperado**: solo las vencidas desaparecen; una `ACTION_REQUIRED` con fuente abierta no se purga (la ya resuelta sí); los 5 conteos de la respuesta no cambian.
2. Repetir el mismo escenario en SQLite y en PostgreSQL local (si está disponible) y en memoria (suite de paridad).
3. `beto` sale de la mascota (y repetir con remoción, transferencia, degradación sin salida y salida del hogar). **Esperado**: sus avisos de esa mascota/hogar desaparecen de inmediato, en la misma transacción. Eliminar la mascota o la cuenta elimina en cascada.
4. **Desfase de cron**: la instancia SQLite local ejecuta el mantenimiento al arrancar y cada 24 h; Cloud Scheduler en producción, cada 15 min una vez aplicado el cron `*/15` de `Q16-13` = B (cambio de Nivel 2 que aplica Neo en el cierre). Las pruebas locales no reproducen la cadencia de producción.
