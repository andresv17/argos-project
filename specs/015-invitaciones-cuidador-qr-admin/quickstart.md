# Quickstart de verificación manual — Feature 015

**Estado**: `DRAFT`. Prerrequisitos: `npm install`; `E2E_API_PORT=3100 E2E_WEB_PORT=5173` (puerto `3000` ocupado por Grafana); base de datos local de desarrollo; **no** usar `pkill`/`killall`. Orden de la regla de Neo: **primero esta verificación local**, después las compuertas y el e2e. Ancho de ventana: 320, 1024 y 1280 px.

## §A `[GH:#110]` Sesión
1. Entrar, abrir una ficha. Cerrar el navegador por completo y reabrir en la URL de la app. **Esperado**: sigue la sesión; guardar un registro funciona sin error.
2. Con sesión abierta, invalidarla en el servidor (borrar la fila de sesión en la BD local o esperar > 30 min con el reloj acelerado) y pulsar cualquier acción. **Esperado**: aviso «Tu sesión venció. Vuelve a entrar.» y llegada a `/login` en **una** navegación; sin pantallas rotas; el formulario no se reenvía tras entrar.
3. Detener la API y recargar. **Esperado**: «No se pudo verificar tu sesión» con Reintentar; sin acciones autenticadas.
4. Dos pestañas: cerrar sesión en una; ejecutar una acción en la otra. **Esperado**: mismo comportamiento que (2).
5. Cerrar sesión y pulsar «Atrás» del navegador. **Esperado**: no se ven datos de la cuenta anterior (respuestas autenticadas con `Cache-Control: private, no-store`; sin `pageshow`). Cerrar sesión, volver a entrar y dejar que llegue tarde un `401` de la sesión anterior: la sesión nueva sigue viva.

## §B `[GH:#97]` Ficha QR y teléfono
1. Mi cuenta → teléfono: elegir `+57`, escribir `3001234567`, guardar. Ir a Mascotas → Compartir **sin recargar**. **Esperado**: la ficha QR detecta el teléfono.
2. Repetir con `+52`, `+1`, `+34` y «Otro» (`+5930…`); pegar `+57 300-123 4567`. **Esperado**: normaliza y compone E.164; prefijo repetido se rechaza con mensaje claro.
3. Activar y regenerar la ficha. **Esperado**: el QR se ve en pantalla (≥ 180 px) junto al aviso y los botones; confirmar o cerrar lo retira; el token no queda en la URL ni en el almacenamiento.
4. Imprimir (vista previa del navegador, A6). **Esperado**: **1** página sin restos del layout. Safari: la descarga PNG/SVG sigue funcionando.

## §C `[GH:#88]` Invitaciones
1. Propietarios de una mascota: escribir 3 caracteres de un usuario existente. **Esperado**: ≤ 8 sugerencias, navegables con `↑ ↓ Enter Esc`; el lector de pantalla anuncia el conteo.
2. Invitar desde una sugerencia. **Esperado**: aparece en **Invitaciones enviadas** como «Pendiente» con fecha de vencimiento; Cancelar la pasa a «Cancelada». Invitar escribiendo un `username` inexistente: **también** aparece una fila idéntica (sin pistas de existencia) y se cancela igual.
3. Repetir en un Tipi. **Esperado**: mismo componente y comportamiento.
4. Forzar el límite de búsqueda (30/min) y el tope diario (~300 por usuario e IP). **Esperado**: mensaje con espera; el campo permite escribir el nombre a mano.
5. Entrar como un tercero e intentar abrir la lista saliente por URL. **Esperado**: 404 uniforme.

## §D `[GH:#89]` Modo Cuidador
1. Crear rutinas hasta 20 activas. **Esperado**: contador «X de 20», aviso desde 18, botón deshabilitado en 20; nota del historial de versiones.
2. Leer el texto del nivel. **Esperado**: dos frases cortas y una línea de permisos que no cambian; sin jerga.
3. Marcar todo lo de hoy como hecho. **Esperado**: «Próxima: {título} · {día} {fecha} a las {HH:MM}» en hora de Bogotá.

## §E `[GH:#90]` Enlace temporal
1. Titular: Modo Cuidador → Enlaces temporales → nombre «María — fin de semana», 48 h → Crear. **Esperado**: el enlace se muestra una vez; copiar.
2. En una ventana privada (sin sesión) abrir el enlace `…/c/#<token>`. **Esperado**: la barra queda en `/c/` tras cargar; rutinas de hoy de **esa** mascota; nada más (sin microchip, foto, peso, archivos, dueños).
3. Marcar una toma, deshacerla dentro de 10 min; intentar deshacer una toma de otro: 404. **Esperado**: el historial del titular muestra «María — fin de semana (enlace temporal)» y la hora.
4. Titular registra la misma ocurrencia antes que el enlace. **Esperado**: el enlace ve el conflicto con «Otra persona del hogar» y la hora (sin nombres de cuentas). El doble toque del mismo enlace devuelve su propia fila.
5. Revocar en 1 clic; recargar el enlace. **Esperado**: «Este enlace ya no está activo» (404 uniforme). Repetir con enlace vencido, inexistente y mal formado: mismo resultado.
6. Revisar el log del servidor. **Esperado**: ninguna aparición del token (ni en ruta, ni en fragmento, ni en cuerpos). Las respuestas 404/429 y el shell `/c/` llevan `no-store`, `noindex`, `no-referrer`.
7. Un titular creador sale del hogar o es removido. **Esperado**: sus enlaces dejan de funcionar al instante (404 uniforme) y los registros hechos se conservan.

## §F `[GH:#91]` `/admin`
1. Como `OPERATOR`: Parámetros → editar `ABSENCE_MIN_INACTIVE_DAYS` dentro del rango (p. ej. 30). **Esperado**: guarda, audita, aplica sin reiniciar; fuera de rango: error. `SUPPORT`: sin control.
2. Como `SUPER_ADMIN` raíz con step-up `set_person_id`: Administradores → asignar `person_id` (o «Generar»); repetir uno ya usado: `409` sin revelar a quién; la auditoría lo muestra enmascarado solo si mide ≥ 24. `OPERATOR`: sin el control.
3. Con un solo admin activo (con sesión Google verificada) y una disputa `CHIP_APPROPRIATION` en revisión: habilitar arbitraje solitario (step-up `enable_solo` + motivo + desenlace). **Esperado**: ventana de **120 h**, desenlace visible y sellado, cuenta atrás, Cancelar (sin step-up). Esperar la ventana (reloj de prueba) y ejecutar con segundo step-up `execute_solo`; un grant de `enable_solo` no sirve para ejecutar.
4. Invitar un 2.º administrador con `person_id` distinto. **Esperado**: las disputas no ejecutadas pasan a control dual y la habilitación solitaria queda anulada.

## §G `[GH:#111]` SemVer, métricas y fuentes
1. Pie del portal y `/admin`: versión discreta igual a `package.json`.
2. Landing con conteo bajo el umbral: sin bloque; sobre el umbral: «X dueños confían en nosotros» y «Llevamos X mascotas registradas».
3. Abrir `/?src=instagram`, `/?src=zz%20!!` y `/` sin `src`. **Esperado**: `/admin` muestra +1 en `instagram`, +1 en `OTRAS`, nada para el tercero; no hay cookies nuevas.
4. `/admin`: generar el QR de `instagram`, descargar SVG/PNG y hoja imprimible; escanearlo apunta a `/?src=instagram`.
