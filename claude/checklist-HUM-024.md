# Checklist de verificación manual [HUM] — Feature 024 (pulido UX y gestión admin)

Para Neo (Nivel 2). Rama `024-pulido-ux-gestion-admin`. Solo lectura de specs: el estado `[x]` de cada tarea es tuyo.
Orden soberana (CLAUDE.md §7.5): `npm run test:gate` NO se lanza antes de completar esta lista (T4201).

## Preparación
1. Desde la carpeta principal: `npm run dev` (web y API locales). Correo e IA en `fake`/nulo.
2. Tener a mano: una cuenta SUPER_ADMIN, una cuenta normal con contraseña, una cuenta solo-Google, una mascota con QR activo y otra con microchip.
3. Probar cada pantalla a **320, 1024 y 1280 px** donde se indique.

Leyenda: [CFG] = depende de configuración local (`ARGOS_MASTER_KEY` y claves `*_PREV` en el entorno local; ver sección 14). Sin ellas el punto puede fallar por entorno, no por código.

---

## 1. Mi cuenta (Bloques A, D, F, G)
- **1.1 Botón «Eliminar mi cuenta» (T3911, Bloque A, #192).** Pasos: (a) escribir contraseña y frase sin descargar respaldo; (b) descargar el respaldo; (c) con permiso vencido. Esperado: el botón se habilita solo con los tres requisitos y el texto indica cuál falta.
- **1.2 Eliminar con hogar/co-propiedad (Bloque A).** Cuenta principal con hogar compartido ACTIVE recibe 409; con mascota co-propiedad ACTIVE y sin hogar compartido elimina y la mascota pasa al co-propietario sin 409; una co-propietaria no principal elimina sin afectar a los demás.
- **1.3 Contraseña para cuenta solo-Google (Bloque D, #180).** «Olvidé mi contraseña» con correo `fake`: llega enlace; con correo inexistente/no verificado la respuesta es idéntica. Abrir el enlace, crear contraseña, iniciar sesión con usuario y contraseña.
- **1.4 Crear contraseña re-autenticando con Google (Bloque D).** Re-autenticar con Google y crear contraseña; repetir da 409.
- **1.5 Desvincular Google (Bloque D).** Con contraseña y correo local verificado: desvincula y muestra aviso. Sin contraseña o sin correo local verificado: 409.
- **1.6 «Verificar correo» con cuenta atrás (T4012, Bloque F).** Pulsar el botón: el texto de espera decrementa cada segundo hasta cero y el botón se reactiva.
- **1.7 Copy de fecha de nacimiento y correo (T4031, Bloque G).** Leer «Mi cuenta»: etiqueta «Fecha de nacimiento» y texto «No se muestra a nadie. Debes tener 18 años o más.»; no aparece «Cualquier dominio sirve.».
- **1.8 Foto del Hogar (T4030, Bloque G).** Abrir el formulario del hogar a 320/1024/1280: el texto se lee de corrido, sin corte forzado en «aparezca».

## 2. Registro (Bloques C, G)
- **2.1 Registro sin ayuda bajo el checkbox de novedades (T4039, #175).** Abrir el registro: bajo «Quiero recibir las novedades de Tipi» NO hay párrafo de ayuda. Con lector de pantalla o inspector: sin `aria-describedby` colgante.
- **2.2 Copy del registro (T4031).** No aparece «Cualquier dominio sirve.»; fecha de nacimiento con el copy fijado.
- **2.3 Registro con verificación de correo (T3956, Bloque C, #194).** Con `email.verification_required` encendida (editable en Parámetros, ver 6.1): registrar una cuenta, ver el correo `fake` (enlace de 24 h), intentar aprobar desde `/admin → Solicitudes` sin verificar y comprobar el rechazo. Se muestra el estado de verificación en Solicitudes.
- **2.4 Cookie firmada del registro (Bloque C).** Registrar una cuenta: la cookie queda firmada, sin tabla nueva. Sin cookie, las respuestas no revelan nada. [CFG] firma/ticket usa clave derivada: ver sección 14.

## 3. Cuenta en revisión (Bloque C, #193)
- **3.1 Pantalla «en revisión» (Bloque C).** Registrar y quedar en revisión: leer la pantalla a 320/1024/1280.
- **3.2 Recarga tras aprobar.** Aprobar la cuenta en `/admin` y recargar «en revisión»: redirige a login. Sin aprobar, sigue igual.

## 4. Callback de Google (Bloque E, #190)
- **4.1 Pantalla Tipi (T3991, T3994, T3993).** Iniciar sesión con Google (usuario y admin). Ver la pantalla intermedia «Continuando en Tipi»: título de pestaña y cuerpo dicen «Tipi», no «ARGOS». Luego entra a la sesión sin pasos extra.
- **4.2 Fallo navegable (T3994, contrato `google-callback-failure-0.1.0`).** Provocar un fallo (cancelar en Google o con parámetros inválidos): la pantalla de fallo muestra un mensaje claro y un enlace que navega de vuelta al inicio de sesión; sin pantalla en blanco ni JSON crudo.
- **4.3 Decisión B vs A (T3993).** Confirmar B (pantalla Tipi); la tabla del spike T3992 está en `research.md` §R-OAU24. Firma `[x]` reservada a Neo.
- **4.4 Prototipo a 320/1024/1280 (T3990).** Validar visualmente la pantalla Tipi a los tres anchos.

## 5. /admin → Usuarios (Bloque B, #179)
- **5.1 «Cargar más» (Bloque B).** Con 25 usuarios: se ven 20, «Cargar más» muestra 25; una sola petición por pulsación.
- **5.2 Revocar sesiones (Bloque B).** Etiqueta, confirmación y resultado legibles.
- **5.3 Historial de cuotas (Bloque B).** Reiniciar una cuota: aparece la fila en el detalle; con más de una página, «Cargar más» acumula.
- **5.4 Dar de baja (T3928, Bloque B).** No se puede confirmar sin elegir motivo. Tras la baja: el login responde 401 uniforme y el mismo correo puede registrarse de nuevo (las filas del historial quedan sin referencia al usuario).
- **5.5 Última actividad (Bloque B).** Iniciar sesión con un usuario de prueba y ver la hora en `/admin` con SUPER_ADMIN.
- **5.6 Último SUPER_ADMIN (Bloque B).** Autobaja o baja del último SUPER_ADMIN: 409 sin cambios; con otro SUPER_ADMIN activo procede.
- **5.7 Símbolo y política (Bloque B).** No aparece el símbolo retirado en esas superficies; la política en la web muestra la frase y jurisdicción.
- **5.8 Cuadros y campos sin crema (T4063, T4064, Bloque H, #191).** Baja de usuario, reverificación de identidad y aprobación de solicitudes a 320/1024/1280: sin cajas crema, foco visible.

## 6. /admin → Parámetros (Bloques F, G, H, N)
- **6.1 Seis claves de correo editables (T4010).** Editar, guardar, recargar y confirmar el valor para `invitations.email.ttl_days`, `invitations.email.max_active_per_user`, `invitations.email.ip_limit_per_hour`, `email.sending_paused`, `email.verification_required`, `email.verification.ttl_hours`.
- **6.2 Descripciones claras (T4014).** Cada parámetro general explica qué cambia en lenguaje no técnico.
- **6.3 Sin «micro» (T4032).** Recorrer Parámetros y las vistas de costos y cuotas: cero «micro» visibles; todo en USD.
- **6.4 Resumen de solicitudes (T4015, #188).** Con correo `fake`, registrar dos cuentas dentro del intervalo `min_interval_minutes` y ver un único resumen al vencer.
- **6.5 Calendario (T4066, #195).** Abrir el selector de fecha cerca del borde y dentro de modales a 320/1024/1280: no se corta a derecha ni a izquierda.

## 7. /admin → Costo mensual estimado (Bloque N, #182)
- **7.1 Desglose en USD (T4154).** En Parámetros, el bloque muestra desglose por rubro, total por usuario, tope de existentes y proyección para N.
- **7.2 Recalcula al editar (T4154, SC-024-012).** Editar un tope sin guardar: el total cambia de inmediato; cancelar restaura el total original.
- **7.3 Tarifa por correo (T4152).** `email.cost_micro_usd_per_email` aparece editable; rubros sin tarifa cuentan 0 y se rotulan.

## 8. /admin → Estadísticas (Bloque M, #181)
- **8.1 Vista de estadísticas (T4136).** Filtro de rango, totales por métrica y estado vacío a 320/1024/1280.
- **8.2 Rotulos.** Se lee «Manadas creadas» (no «Hogares») en las estadísticas (2c070ba).
- **8.3 Acceso por rol (T4136).** SUPER_ADMIN y OPERATOR ven la vista; SUPPORT recibe 403; nada en el portal de usuarios.
- **8.4 Contadores (T4134, T4135).** Ejecutar acciones (login, escena, consulta IA, enlace, alta de mascota/manada, cuidado) y ver los totales subir; usuarios activos diario/mensual.

## 9. /admin → Novedades y Próximamente (Bloque K, #189)
- **9.1 «Volver a Novedades» (T4110).** Abrir cualquier tarjeta de `/novedades`: el botón inferior dice «Volver a Novedades» (también en estado no encontrado).
- **9.2 «Próximamente» (T4111, T4112, SC-024-011).** `/novedades` muestra «Próximamente» en 1.4.0 y la entrada de la versión 1.5.0, con texto claro y sin jerga.
- **9.3 Regla en checklist (T4113).** El checklist de Novedades contiene la regla de preguntar a Neo si falta dato de la siguiente feature.

## 10. Carné digital (Bloque L, #183)
- **10.1 Prototipo (T4121).** Validar el prototipo de T4120 a 320/1024/1280 (firma de Neo).
- **10.2 Frente (T4122).** Descargar el PNG: frente con QR legible (escanear con el móvil) y microchip visible cuando la opción está activa. Microchip apagado por defecto.
- **10.3 Reverso (T4122).** Reverso con todas las secciones siempre visibles (sin secciones colapsadas ni ocultas por opciones). Proporciones y nitidez correctas.
- **10.4 Opciones de 023 (T4122).** Con y sin microchip, fecha de nacimiento y QR: descarga, compartir y aviso `M-02` siguen funcionando; comparar con el prototipo.
- **10.5 Marca (T4122).** El carné usa la marca Tipi.

## 11. Propietarios y fichas de ayuda (Bloque G, #176)
- **11.1 Componente único (T4034, T4035).** Las cinco pestañas de la ficha muestran el mismo formato de ayuda (título, párrafos, lista numerada).
- **11.2 Textos del Anexo (T4036).** Cuidador, Compartir (con la frase aprobada de IA de veterinario), Propietarios (acciones críticas), Registro y QR: comparar con el Anexo de `spec.md`, palabra por palabra.
- **11.3 Rótulos de marca.** Revisar que la marca visible es «Tipi» y que se usa «Manadas» donde corresponde (no «Hogares») en Propietarios y fichas.

## 12. Notificaciones, scroll y logo (Bloque J, #178)
- **12.1 Scroll exacto en portal (T4094).** Con una notificación `QR_CONTACT_LEFT`, abrir la pestaña QR: se ve «Contactos del QR» completo bajo la barra fija, a 320 y 1280.
- **12.2 Scroll exacto en /admin (T4095).** Abrir una notificación de `/admin`: el título destino es visible bajo el header.
- **12.3 Logo como enlace (T4091).** Desde un enlace de veterinario, la ficha pública del QR y un enlace de cuidador, clic en el logo lleva a `/` sin parámetros.

## 13. «Acerca de» y botones (Bloques H, I, G)
- **13.1 «Acerca de» sin imagen (T4080, T4081, #177).** Borrar la imagen en `/admin`; abrir «Acerca de» sin imagen y con URL rota: no hay cuadro con «?», ni espacio muerto.
- **13.2 Botones en reposo y hover (T4062, T4064).** En los formularios migrados: botones y campos en reposo, hover y foco con los tokens Superdesign (sin crema, contraste AA, foco visible), a 320/1024/1280.

## 14. Configuración y despliegue (Bloque O, DEUDA-024-CONSOLIDAR-SECRETS-GCP)
- **14.1 [CFG] `ARGOS_MASTER_KEY` local (T4173, T4174).** Definir `ARGOS_MASTER_KEY` (32 bytes decodificados) en el entorno local. Con ella, las funcionalidades con clave derivada (ticket de registro, hashes, supresión de correo) funcionan. Con valor de longitud/formato inválido el arranque lo rechaza.
- **14.2 [CFG] Claves `*_PREV` (T4174).** Para verificar datos legados en la ventana de migración HKDF, poner las claves legadas `*_PREV` junto a `ARGOS_MASTER_KEY` (en producción la ventana las exige juntas: 9acc781). Comprobar que un dato antiguo sigue verificando y uno nuevo se etiqueta con la versión nueva.
- **14.3 Orden de crear `argos-master-key` (T4172).** Dejar tu orden explícita (chat o `claude/`) de crear el secreto Nivel 2 cuando corresponda desplegar. IaC ya en 2586c2c (T4172 IaC); la creación real es solo con tu orden.

## 15. Cierre (Fase final)
- **15.1 Pruebas físicas firmadas (T4201).** Completar y firmar esta lista antes del `test:gate`.
- **15.2 Paquete aprobado (T3900, T3907).** Ratificar el paquete y decidir `APPROVED` (ningún agente lo estampa).
- **15.3 Push y PR (T4207).** Autorizar el PR y ejecutar el `git push` tú mismo, solo después de: bump de versión, commit de `claude/entorno-y-lecciones.md`, `Linked PR` en `tasks.md` y Project #5 en `Done`; y con `argos-master-key` existente antes del despliegue.

---
Tareas [HUM] formales en tasks.md: T3900, T3907, T3993, T4121, T4172, T4201, T4207 (7). El resto son pruebas locales de verificación manual por pantalla.
