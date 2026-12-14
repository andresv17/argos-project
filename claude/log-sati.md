
### 2026-11-14 — Sati: ui_blueprint.md generado (raíz). Sin cambios de código.
- Tokens HEX/RGB/CMYK verificados; matriz de contraste calculada con WCAG 2.1.
- Hallazgo: lima #c5f35a sobre blanco = 1.29:1 → uso solo como fondo con texto oliva (7.32:1).
- Única adición: [FIX B-1] select roleOnJoin (valor inicial READER) en Invitar miembro.

> Rotada el 2026-12-13 (cierre 023). Entradas completas en claude/archivo/log-sati-hasta-023-2026-12-13.md. Esta bitácora conserva las últimas 200 líneas.

## 2026-12-05 — Orden Neo: casillas de 28 px a 44 px en prototipos-021-admin
- Revisión de style.css/index.html/proto.js: la casilla «ya copié» (.check input) ya mide 44x44 (label 48 px) y el interruptor .sw mide 64x44; no quedan casillas con área táctil de 28 px. Cero ediciones.
- Los dos «28px» restantes no son áreas táctiles: .chrome svg (icono decorativo, style.css:11) y el pulgar interno del interruptor (::after, style.css:49), contenido dentro de la caja de 64x44.
- No se tocaron otros prototipos ni src/. Sin commit ni push.

## 2026-12-05 — Revision de diseno/accesibilidad: ajustes 3 y 5 de Neo en /admin (HEAD 81b2dd8; commits 8024645 y 8b47c6a)
- Solo lectura (AccountPage, ImageLightbox, ProfilePanel, AdminImageViewer, PasswordChangeLauncher). Sin Chromium: verificacion por codigo. Sin ediciones de src/contratos; sin [x]/commit/push.
- Ajuste 3: pestanas identicas a web (Datos personales y contacto / Seguridad y sesion / Preferencias, mismo orden). Divergencias de titulos: «Cuenta de Google» (admin) vs «Google vinculado» (web); «Tu contraseña» vs «Cambiar contraseña». «Sesiones» solo existe en admin. Propuesta (sin aplicar) en el reporte.
- Ajuste 5: AdminImageViewer cumple Esc, clic fuera, foco al disparador, «Cerrar» primero (48 px), alt. Diferencias con ImageLightbox: sin descarga, sin zoom por rueda/pellizco/doble toque/arrastre/teclas +,-,0, sin reintento automatico.

## 2026-12-07 — T3221 [DESIGN] selector de foto al crear mascota (#154)
- Entregado claude/prototipos/022-154-selector-foto-creacion.html (estados vacío, recorte, seleccionada, error x3, foco) + capturas 320/1024/1280 + claude/sati-022-T3221-selector.md. Reutiliza AvatarCropperView/avatar-crop 512x512, 2 MiB y 64 px; sin componentes nuevos.
- axe-core local + Chromium a 320/1024/1280: 0 violaciones, 0 desborde (se corrigió un desborde de 18 px a 320 en el prototipo). Contrastes en la nota.
- Sin src/tests/specs/tasks.md; sin [x]; sin commit. Pendiente aprobación de Neo antes de T3222.

## 2026-12-07 — T3233 consulta foco h2 /admin (MEDIA-1, #155)
- Decisión: (c) región aria-live="polite" sr-only con "Sección <nombre>" sin mover foco (WCAG 4.1.3; 2.4.3 sin violación). Descartadas (a) y (b). Nota: claude/sati-022-T3233-admin-foco.md.
- Sin src/tests/specs; sin commit. Requiere keymaker + enmienda textual de REQ-ADM13-004.

## 2026-12-07 — T3248 [DESIGN] revisión copy «Manada» (#151)
- Playwright real en 3911/5911 (BD temporal), 320 y 1024, 14 capturas + textos en claude/evidencia-sati-022-T3248/; nota claude/sati-022-T3248-manada-copy.md.
- Errores de concordancia: A1 «el Manada base» (schema-messages), A2 «alguno/otro» (household-limit), A3 «elimínalos» (account-deletion-google). Estilo: B1..B7. CARE_ACCESS_TITLE ratificado.
- Sin src/tests; sin commit; sin [x].

## 2026-12-07 — T3260 [DESIGN] asistente IA en la ficha (#27)
- Prototipo `claude/prototipos/022-27-asistente-ficha.html` (8 escenas) + capturas `captura-022-27-{320,1024,1280}.png`; nota `claude/sati-022-T3260-asistente-ficha.md`.
- axe 0 violaciones a 320/1024/1280; 0 controles < 44 px; sin desborde. Discrepancia: «no mostrar» (encargo) vs «gris» (spec REQ-IAD22-005): prototipado gris.
- Sin src/tests/specs/tasks.md; sin commit; sin [x].

## 2026-12-07 — T3278 [DESIGN] asistente IA en la Manada junto a Escena (#27)
- Prototipo `claude/prototipos/022-27-asistente-manada.html` (9 escenas, demo de reinicio al cambiar mascota) + capturas `022-27-manada-{320,1024,1280}.png`; nota `claude/sati-022-T3278-asistente-manada.md`.
- axe 0 violaciones a 320/1024/1280; 0 controles < 44 px; sin desborde. Textos aprobados de T3260 reutilizados; nuevos marcados PROPUESTA (reinicio, cero elegibles, inaccesible, ayuda del selector).
- Sin src/tests/specs/tasks.md; sin commit; sin [x].

## 2026-12-07 — T3302 [DESIGN] sugerencias de usuarios con operadores (#34)
- Prototipo `claude/prototipos/022-34-sugerencias.html` (11 escenas, escena 2 interactiva) + capturas `022-34-sugerencias-{320,1024,1280}.png`; nota `claude/sati-022-T3302-sugerencias.md`.
- axe 0 violaciones a 320/1024/1280; 0 controles < 44 px; sin desborde. Textos del inbox verificados literales; nuevos marcados PROPUESTA (10). Fuera de alcance: /admin (bandeja, agrupada, operadores) y aviso de proveedor.
- Sin src/tests/specs/tasks.md; sin commit; sin [x].

## 2026-12-08 — T3302 [DESIGN] prototipo /admin de sugerencias (#34), entrega aparte
- Creado `claude/prototipos/022-34-sugerencias-admin.html` (5 escenas: bandeja con filtros y tabla/tarjetas, edición de sugerencia, vista agrupada con título público y textos originales, operadores y cabecera, vacíos/errores) + capturas `022-34-sugerencias-admin-{320,1024,1280}.png`.
- axe (wcag2a/2aa/21a/21aa/22aa + best-practice) a 320/1024/1280: 0 violaciones; 0 controles < 44 px; sin desborde (corregido input file).
- Decisiones (a) sin comillas y (b) ocultar zona pública vacía ya estaban aplicadas en el prototipo público; sin cambios allí. Textos nuevos del admin marcados «Propuesta».
- Sin src/contracts/tasks.md; sin commit; sin [x].

## 2026-12-08 — Sati: retiro insignias «Propuesta» (022-34 admin)
- Neo aprobó textos escenas 2-5; retiradas 12 insignias y las aclaraciones «requieren aprobación»/«son propuesta» en 022-34-sugerencias-admin.html (textos intactos).
- grep Propuesta/aprobación en admin: 0. Capturas 320/1024/1280 regeneradas (fullPage).
- axe-core 0 violaciones y 0 overflow-x a 320/1024/1280. Público 022-34-sugerencias.html sin tocar (13 coincidencias «propuesta»).

## 2026-12-08 — Sati: retiro insignias «Propuesta» (022-34 público)
- Por decisión de Morpheus (CC reversible) retiradas 11 insignias PROPUESTA y 3 aclaraciones («todo texto nuevo lleva la insignia», «PROPUESTA de concordancia», «PROPUESTA de rótulos») en 022-34-sugerencias.html; también la regla CSS .prop sin uso. Textos, N sin comillas y zona oculta sin grupos intactos.
- grep propuesta/insignia/.prop: 0 restantes. Capturas 320/1024/1280 regeneradas (fullPage).
- axe-core 0 violaciones y 0 overflow-x a 320/1024/1280.

## 2026-12-10 — Sati: T3511 prototipos auth 023 (pendiente de firma de Neo)
- Creados en claude/prototipos-023-auth/: registro.html, google.html, mi-cuenta.html (+index.html, style.css compilado con tailwind.config.ts del proyecto) y 9 capturas 320/1024/1280.
- Cubren REQ-AUT23-001 (correo obligatorio), -003 (fecha al marcar 18+, errores vacío/futura/menor de 18), -008 (banner D23-08, rótulo «Correo» sin «(opcional)»), NFR-023-004.
- 0 overflow-x a 320/1024/1280. Sin tocar src/, tests/ ni contratos. Sin commit; T3511 NO marcada [x] (decisión de Neo).

## 2026-12-10 — Sati: T3800 delta de correo (pendiente de firma de Neo)
- Nuevos en claude/prototipos-023-auth/: correo-en-uso.html, verifica-correo.html, mi-cuenta-correos.html, style-correo.css y 9 capturas captura-<nombre>-320/1024/1280.png. Aprobados de T3511 sin tocar.
- Cubren REQ-AUT23-009 (correo en uso en registro, Google, Mi cuenta y vinculación), -010 (Revisa tu correo, reenvío, /verificar-correo, insignia en /admin), -011/-012 (correo de Google no editable, selector de principal y regreso al local).
- axe-core 0 violaciones y 0 overflow-x a 320/1024/1280. Sin tocar src/, tests/ ni contratos; sin commit; T3800 sin [x].

## 2026-12-10 — Sati: T3814 fecha de nacimiento opcional en Mi cuenta (pendiente de firma de Neo)
- Nuevos en claude/prototipos-023-auth/: mi-cuenta-fecha.html (7 estados + flujo interactivo), registro-sin-fecha.html (solo casilla 18+), style-fecha.css y 6 capturas captura-<nombre>-320/1024/1280.png. Aprobados sin tocar.
- Cubren REQ-AUT23-003 (E2) y REQ-AUT23-014 (D23-23, contrato 0.3.0): «Registrada» sin mostrar la fecha, errores menor de 18 / futura, cambiar y borrar con confirmación.
- axe-core 0 violaciones y 0 overflow-x a 320/1024/1280. Sin tocar src/, tests/ ni contratos; sin commit; T3814 sin [x]. Alta con Google sin fecha no prototipada aparte (mismo patrón; ver bloqueante).

## 2026-12-10 — Sati: T3531 prototipo cupos Asistente IA / Escena (pendiente de firma de Neo)
- Nuevos en claude/prototipos-023-cupos/: cupos-limites.html, style-cupos.css y 3 capturas captura-cupos-limites-320/1024/1280.png. Nada existente sobrescrito.
- Cubren REQ-CUP23-002 (orden homogéneo Interruptor, Plataforma, Por persona en /admin de Asistente y Escena; mensual 200 por defecto) y REQ-CUP23-003 («Tu disponibilidad» con Hoy y Este mes, 4 estados).
- axe-core 0 violaciones, 0 overflow-x y 0 objetivos < 48 px a 320/1024/1280. Sin tocar src/, tests/ ni contratos; sin commit; T3531 sin [x].

## 2026-12-10 — Sati: T3571 prototipo Gestión de usuarios en /admin (pendiente de firma de Neo)
- Nuevos en claude/prototipos-023-usuarios/: usuarios.html (interactivo: lista con búsqueda/estado/conteo, detalle, baja con confirmación en línea, cuotas, clave temporal, revocar, desbloquear, historial de 10 aceptados, 7 estados), style-usuarios.css y capturas captura-usuarios-320/1024/1280.png (+ captura-usuarios-baja-errores-320.png).
- Cubren REQ-USR23-001/-002/-006 a -011 y D23-05/-10/-11; edad «sin dato» nunca 0; «baja pendiente de decisión» en borrador sin decidir (pregunta 1 de T3570).
- axe-core 0 violaciones, 0 overflow-x, 0 objetivos < 48 px a 320/1024/1280. Sin tocar src/, tests/ ni contratos; sin commit; T3571 sin [x].

## 2026-12-10 — Sati: T3571 prototipo Gestión de usuarios en /admin (pendiente de firma de Neo)
- Nuevos en claude/prototipos-023-usuarios/: usuarios.html (interactivo: lista con búsqueda/estado/conteo, detalle, baja con confirmación en línea, cuotas, clave temporal, revocar, desbloquear, historial de 10 aceptados, 7 estados), style-usuarios.css y capturas captura-usuarios-320/1024/1280.png (+ captura-usuarios-baja-errores-320.png).
- Cubren REQ-USR23-001/-002/-006 a -011 y D23-05/-10/-11; edad «sin dato» nunca 0; «baja pendiente de decisión» en borrador sin decidir (pregunta 1 de T3570).
- axe-core 0 violaciones, 0 overflow-x, 0 objetivos < 48 px a 320/1024/1280. Sin tocar src/, tests/ ni contratos; sin commit; T3571 sin [x].

## 2026-12-10 — Sati: T3571 REHECHO con decisiones de Neo (pendiente de firma de Neo)
- Reescrito claude/prototipos-023-usuarios/usuarios.html y style-usuarios.css (recompilado) y 4 capturas (320/1024/1280 + baja-errores-320). Filtro solo Activos/Inactivos/Todos, sin «Pendiente»; paginación por cursor («Cargar más») y conteo al final; sin edad.
- Baja: step-up de reverificación (paso 1), `reason` enum cerrado (ABUSE, DUPLICATE_ACCOUNT, OWNER_REQUEST, LEGAL_REQUEST, OTHER), `confirmUsername` exacto + casilla `confirm`, error 409 HOUSEHOLD/PETS tras enviar. Revocar sesiones y desbloquear separados; historial de 10 aceptados incluido.
- axe-core 0 violaciones, 0 overflow-x, 0 objetivos < 48 px a 320/1024/1280; flujo probado con Playwright. Sin tocar src/, tests/, specs ni contratos; sin commit; T3571 sin [x].

## 2026-12-10 — Sati: prototipo Cambio obligatorio de clave temporal (pendiente de firma de Neo)
- Nuevos en claude/prototipos-023-auth/: cambio-clave-temporal.html, style-clave.css (complemento de style-fecha.css) y captura-cambio-clave-320/1024/1280.png. Estados: interactivo, 422 debil, 422 igual a la temporal, 401 vencida, error de red, exito; sin clave actual, sin edad ni fecha.
- axe-core 0 violaciones, 0 overflow-x, 0 objetivos < 48 px a 320/1024/1280; flujo de exito probado con Playwright.
- Sin tocar src/, tests/, specs ni contratos; sin commit; sin [x]; sin Logos.

## 2026-12-10 — Sati: T3601 prototipo Parámetros y Sugerencias en /admin (pendiente de firma de Neo)
- Nuevos en claude/prototipos-023-parametros/: parametros.html, style-parametros.css y captura-parametros-320/1024/1280.png. Tarjeta estándar (vigente/por defecto) para Escena y Asistente IA, texto base con disclosure aria-expanded, panel Sugerencias (estado, conteo, vaciado SUPER_ADMIN con frase), foto de operadores en 4 estados.
- axe-core 0 violaciones (WCAG 2.2 AA), 0 overflow-x y 0 objetivos < 48 px a 320/1024/1280; disclosure probado con Enter y Espacio. Sin tocar src/, tests/ ni contratos; sin commit; T3601 sin [x].

## 2026-12-10 — Sati: T3601 iteración 2 con decisiones de Neo (pendiente de firma de Neo)
- Reescrito claude/prototipos-023-parametros/parametros.html (+ CSS y 3 capturas): «00:00, hora local» sin Bogotá, rótulo «Sugerencias pendientes por persona», valores por defecto reales del código (no inventados), reset de cuota de Asistente y Sugerencias (confirmación con casilla, alcance, estado, éxito) separado del vaciado, que muestra vistas SUPER_ADMIN y ADMIN (sin botón).
- Corregido: Escena es cupo mensual de plataforma 80 y 5 por persona/período (antes inventado «por día»). axe-core 0, 0 overflow-x a 320/1024/1280. Sin tocar src/, tests/, contratos; sin commit ni [x].

## 2026-12-10 — Sati: T3614 prototipo iteración 3, Parámetros en seis tarjetas contraíbles (pendiente de firma de Neo)
- Reescrito claude/prototipos-023-parametros/parametros.html (+ CSS ampliado y 3 capturas): pares Escena | Asistente usuario y Sugerencias | Veterinario, más Cuentas estadísticas y Parámetros generales. Las cuatro tarjetas de uso llevan las mismas 8 secciones en el mismo orden («no aplica» donde corresponde); vista «Ver como» super administrador/administrador oculta reinicio y limpieza de bandeja.
- Defaults reales del código (modelo gemini-3.1-flash-lite, USD 5, alerta 80 %, tarifas 250 000/1 500 000, vet 5 al día y 10 por enlace). axe-core 0, 0 overflow-x, 0 objetivos < 48 px a 320/1024/1280; disclosure con Enter y Espacio. Sin tocar src/, tests/, contratos; sin commit ni [x].

## 2026-12-10 — Sati: T3614 prototipo iteración 4, rótulos literales de la lista de Neo (pendiente de firma de Neo)
- Rehecho claude/prototipos-023-parametros/parametros.html (+ CSS ampliado y 3 capturas) con los rótulos de Neo letra a letra, sin «Ver como» ni secciones numeradas. Escena | Asistente IA usuario; Sugerencias | Asistente IA veterinario; Cuentas estadísticas y visitas; Parámetros generales. Nota «equivale a pendientes por persona» bajo «Sugerencias personales por mes»; reinicio de SUPER_ADMIN en Escena y Asistente usuario.
- axe-core 0 (WCAG 2.2 AA), 0 overflow-x, 0 objetivos < 48 px a 320/1024/1280; disclosure con Enter y Espacio. Valores nuevos sin default confirmado en código son de ejemplo. Sin tocar src/, tests/, contratos; sin commit ni [x].
- 2026-12-10 Parametros: eliminado micro-USD (4 params: Costo por imagen 2.5/3.1, Tarifa estimada entrada/salida) -> USD (0,039; 0,067; 0,25; 1,5), capturas regeneradas, axe 0 y overflow 0 a 320/1024/1280. Sin tocar src/tests/contratos; sin commit.
- 2026-12-10 Parametros: quitadas TODAS las notas/subtitulos bajo filas (orden de Neo), rotulos intactos; axe 0, overflow 0 a 320/1024/1280, 0 «micro», capturas regeneradas. Sin tocar src/tests/contratos; sin commit.

## 2026-12-10 — Sati: prototipo Parámetros reaplicado al ADN de Superdesign (draft 13 + tokens/código de /admin), pendiente de firma de Neo
- Creado ADN-superdesign.md; reescrito style-parametros.css (rótulos y HTML intactos). Drafts 11/12/14 fallaron en CLI (error de servidor), usado código real. axe 0, overflow 0, objetivos >=48 px a 320/1024/1280; capturas regeneradas. Sin tocar src/tests/contratos; sin commit.
- 2026-12-10 Parametros/Sugerencias: cabecera (texto+foto) fusionada en un bloque, seguido de operadores, luego modelo y limpieza; sin duplicar ni cambiar rotulos; axe 0, overflow 0 a 320/1024/1280, capturas regeneradas. Sin tocar src/tests/contratos; sin commit.
- 2026-12-10 Parametros/Sugerencias: cabecera (texto+foto) ahora zona contraible propia «Cabecera» y, seguida, zona «Textos y fotos de operadores»; orden de Neo aplicado; axe 0, overflow 0, objetivos >=48, teclado OK a 320/1024/1280, capturas regeneradas. Sin tocar src/tests/contratos; sin commit.
- 2026-12-10 Parametros/Sugerencias: zona «Cabecera» rehecha con la misma estructura que la tarjeta de operador (avatar, titulo «Cabecera», «Cargar foto», campo «Texto de la cabecera» debajo); axe 0, overflow 0, objetivos >=48, teclado OK a 320/1024/1280, capturas regeneradas. Sin tocar src/tests/contratos; sin commit.
- 2026-12-10 Parametros/Sugerencias: cabecera y operadores unificados en UNA zona contraible «Cabecera y operadores» (nombre pendiente de confirmar por Neo) con «Agregar operador» y «Eliminar operador» por operador (2 de ejemplo); axe 0, overflow 0, objetivos >=48, teclado OK a 320/1024/1280, capturas regeneradas. Sin tocar src/tests/contratos; sin commit.
- 2026-12-10 Parametros/Sugerencias: «Agregar operador» ahora crea tarjeta nueva (N+1, foco en su texto) y «Eliminar operador» la quita, renumera y mueve foco a la siguiente tarjeta o a «Agregar operador»; cabecera intacta; verificado 2→3→4→3→0 tarjetas, axe 0, overflow 0, objetivos >=48 a 320/1024/1280, capturas regeneradas. Sin tocar src/tests/contratos; sin commit.
- 2026-12-10 sati: parametros.html sin etiqueta «Ajustable» (42 chips quitados, regla CSS .chip.adj eliminada); grep=0, axe 0, overflow 0 a 320/1024/1280; capturas regeneradas.

## 2026-12-10 T3551 prototipos Bloque E (para aprobación de Neo)
- Creada claude/prototipos-023-bloque-e/ (style.css + solicitudes, mascota-form, chat-asistente, escena-vacia, index) con tokens de tailwind.config.ts/styles.css; sin cifras de costo ni textos de prueba.
- Banner de Solicitudes = PortalHero (igual que Perfil/Manadas). PetForm: foto primero, secciones Datos básicos/Salud/Hogar con separadores. Escena vacía: tipi y huellas en lugar del «?».
- Chat: la 022 ya lo resolvió (assistant-chat-card / shared-assistant-chat); prototipo reproduce lo vigente, propuesta: mantener y cerrar T3554 por referencia.
- Verificado con Playwright MCP a 320/1024/1280: scrollWidth = clientWidth en las 12 combinaciones, capturas PNG guardadas. Pendiente: aprobación de Neo; no se marcó [x] ni se hizo push.

## 2026-12-10 T3562 auditoría de legibilidad, foco y contraste del Bloque E
- Auditado dcc8c2c por lectura de código y cálculo de contraste con los tokens (sin render real, sin suites): banner Solicitudes 6,7:1 y 9,2:1, estado vacío 14,2:1, anillo terracota 4,48:1.
- Hallazgos: 0 CRIT, 0 ALTA, 1 MEDIA (SceneEmptyState con role=img oculta su texto), 4 BAJA (pestaña larga nowrap, lista del medidor fuera de aria-live, doble «Foto de perfil», casilla de 16 px), 6 INFO.
- Informe en claude/informe-sati-T3562-bloque-e-2026-12-10.md; sin tocar src/tests/contratos; commit local solo del informe, sin push ni [x].

## 2026-12-10 · T3621 prototipos Bloque F (Invitar por correo)
- Entrega en claude/prototipos-023-bloque-f/: index, invitar-por-correo, pendientes, correo-invitacion, registro-invite + style.css propio con tokens de marca.
- Verificado con Playwright a 320/1024/1280: scrollWidth == clientWidth en las 5 páginas; 12 capturas PNG (4 piezas x 3 anchos).
- Ruta del enlace NO decidida: se usa «/registro?invite=» con nota visible «pendiente de decisión de Neo». Segunda decisión: la lista muestra código corto, no el correo (REQ-INV23-010).
- Commit local sin push; T3621 sigue [ ] hasta aprobación de Neo.

## 2026-12-11 sati — T3651 [DESIGN] prototipos del contacto del lector QR (Bloque G, [GH:#141])
- Creada claude/prototipos-023-bloque-g/ (index, lector, dueno, style.css, 9 capturas PNG): formulario público /e/:token con aviso de finalidad (qué, para qué, 45 días, quién lo ve, 3 envíos/hora), estados 422, éxito 202, 429, error de red y 404 uniforme; vista del dueño con campana, listado, leído, borrar con confirmación y vacíos.
- Verificado con Playwright a 320/1024/1280: scrollWidth == clientWidth en las 3 páginas; controles >= 44 px; interacción (leído, borrar, contador) probada.
- Pendiente de Neo: el contrato 0.1.0 no tiene endpoints de marcar leído ni borrar (pedirían 0.2.0); alcance del leído (compartido o personal) y quién borra; texto «no se comparte con terceros» a validar por /rama. Sin [x], sin push.

## 2026-12-11 sati — T3736 (R1) y T3743 (R2) [DESIGN] prototipos de #76 ampliado
- Creados en claude/prototipos-023-r1r2/: restablecer-clave.html (solicitar 202 neutro, enviada, 429, definir clave con política visible, 404 uniforme vencido/usado, éxito, error), correos-restablecer.html (enlace, solo-Google, aviso de cambio) y correos-cuenta.html (aprobación, rechazo, Google vinculado, cuenta eliminada, resumen a administradores). 9 capturas a 320/1024/1280.
- axe wcag2a/2aa/21aa + best-practice 0 violaciones, sin desborde horizontal, objetivos >=44 px; mensajes con role=status/alert; foco movido al aviso. Hallazgo propio: `const top` choca con window.top (corregido a hdr). Pendiente aprobación de Neo; sin tocar src/tests/contratos/tasks.md; sin [x] ni firmas.

## 2026-12-11 sati — Marca Tipi en prototipos de #76 (directiva 258, REQ-INV23-004)
- En correos-cuenta, correos-restablecer y restablecer-clave (claude/prototipos-023-r1r2/): ARGOS -> Tipi, argos.example -> tipi.pet (De, asuntos, marca, enlaces, pies). Ejemplo de clave «Argos-2026-Luna» -> «Tipi-2026-Luna»; «ARGOS_ADMIN_EMAILS» -> «correos configurados» (nombre interno fuera de la maqueta). Estructura y estados intactos.
- grep -i argos: 0 coincidencias. 9 capturas regeneradas a 320/1024/1280 con Playwright, sin desborde horizontal. Sin [x], sin push.

## 2026-12-11 sati — T3750 [DESIGN] prototipo Mi cuenta → Preferencias de correo (R3, directiva 258)
- Creado claude/prototipos-023-r3/preferencias-correo.html (+ base.css, correo.css reutilizados de r1r2, pref.css nuevo): cinco temas (QR_CONTACT_LEFT «activado por defecto», QR_SCANNED, ACTION_REQUIRED, HEALTH_REMINDERS, CAREGIVER; sin ACTIVITY), switches role=switch con aria-checked y guardado por interruptor; estados cargando, error, no verificado, sin correo principal; correo mínimo de QR_CONTACT_LEFT. Marca Tipi / tipi.pet, 0 coincidencias de «argos».
- axe wcag2a/2aa/21aa + best-practice 0 violaciones a 320/1024/1280; sin desborde horizontal; objetivos >=44 px. 3 capturas captura-preferencias-correo-{320,1024,1280}.png. Pendiente aprobación de Neo; sin [x], sin firmas.

## 2026-12-11 — R3 T3750: quitar «Reenviar confirmación» (directiva 260, decisión 3b)
- Editado claude/prototipos-023-r3/preferencias-correo.html: estado no verificado ahora dice «Confirma tu correo para recibir correos… Esto se gestiona desde tu cuenta.» sin acción de reenvío.
- Confirmado 3a (interruptores disabled + aviso sin correo verificado/principal) y 3c (pie «Apagar este tipo de correos»).
- Capturas 320/1024/1280 regeneradas; grep «Reenviar» = 0; axe 0 violaciones; sin desborde en 320/1024/1280.

## 2026-12-11 sati — T3758 [DESIGN] prototipos R4 (directiva 266): baja de correo, casilla de registro, pies de baja, Novedades en Mi cuenta
- Creada claude/prototipos-023-r4/ (baja-correo, registro-novedades, correos-baja, preferencias-novedades .html + base/correo/pref/r4.css + 12 capturas 320/1024/1280). /baja-correo: botón «Confirmar baja» (prefetch no baja), cargando, éxito sin correo ni nombre, 404 uniforme, error de conexión. Casilla «Quiero recibir las novedades de Tipi» sin premarcar (normal, marcada, sin correo, error). Pies «Darte de baja» y «Apagar este tipo de correos». Mi cuenta: lista Novedades con switch role=switch y guardado por interruptor, coherente con R3.
- axe wcag2a/2aa/21aa + best-practice 0 violaciones (4 páginas x 3 anchos; 1 contraste propio corregido en .mx-hdrs); scrollWidth == clientWidth; objetivos >= 44 px; grep argos = 0. Sin tocar src/tests/contratos/tasks.md; sin [x], sin firmas, sin push. Pendiente aprobación de Neo.

## 2026-12-11 sati — T3758 R4: retirar variante «sin correo» de registro-novedades (directiva 268, decisión 1c)
- Editado claude/prototipos-023-r4/registro-novedades.html: eliminada la sección «Sin correo escrito» (casilla deshabilitada) y su script; «Error» renumerada a 3. Estados restantes: sin marcar, marcada, error 422 (valor ilegible) y aviso «cuenta creada, suscripción no guardada». Correo obligatorio (REQ-AUT23-001).
- grep «sin correo» = 0; axe 0 violaciones y sin desborde a 320/1024/1280; 3 capturas regeneradas. Sin [x], sin firmas, sin push.

## 2026-12-11 sati — T3671 [DESIGN] prototipo del carné digital (Bloque H, [GH:#103])
- Creada claude/prototipos-023-carne/ (carne.html, carne.css, carne.js, base.css, 3 capturas 320/1024/1280). Carné PNG 1080x1440 (3:4) con identidad Tipi; demo en la ficha (Descargar PNG, Compartir), 5 variantes (completo, sin foto, nombre largo, sin QR ni microchip, mínimo) y 7 estados de botones; especificación para T3672.
- Dependencia: T3670 (diagnóstico en research.md) aún no existe; diseñé desde spec.md (REQ-CAR23-001..005, EDGE-023-010). Revisar contra T3670 cuando salga.
- axe wcag2a/2aa/21aa + best-practice 0 violaciones a 320/1024/1280; sin desborde horizontal; botones >= 56 px. Hallazgo propio: desborde del QR en la tarjeta (corregido compactando). Sin tocar src/tests/contratos/tasks.md; sin [x], sin firmas, sin push.

## 2026-12-11 sati — T3691 [DESIGN] prototipo foto opcional del cuidador (Bloque I, [GH:#112])
- Creada claude/prototipos-023-foto-evidencia/ (foto.html, foto.css, foto.js, base.css, 3 capturas 320/1024/1280): recorrido interactivo, 10 estados del cuidador (sin foto, con foto, subiendo, hecha, 413 peso, 415 formato, error de subida, hecha sin foto guardada, 429 cuota, 409 ya adjunta), vista del dueño (miniatura, diálogo, foto eliminada) y especificación para T3696.
- axe wcag2a/2aa/21aa + best-practice 0 violaciones a 320/1024/1280 (2 propias corregidas: orden de encabezados y nombre accesible de «Quitar foto»); sin desborde; objetivos >=44 px. T3690 aún sin research.md: diseñé desde spec.md. 7 decisiones para Neo en la sección 5. Sin tocar src/tests/contratos/tasks.md; sin [x], firmas ni push.

## 2026-12-11 sati — T3711 [DESIGN] prototipo de la página pública /novedades (Bloque J, [GH:#113])
- Creada claude/prototipos-023-novedades/ (index.html, styles.css, base.css, 3 capturas 320/1024/1280): listado (última resaltada, titular, cuerpo corto, fecha), estado vacío, lectura de una versión (anterior / ver todas), enlace a la lista NOVEDADES (alta en Mi cuenta, baja en un clic del correo) y pie con indicador (punto + texto). Contenido de ejemplo inventado; T3710 (research.md) aún no existe.
- axe wcag2a/2aa/21aa + best-practice 0 violaciones a 320/1024/1280; sin desborde; objetivos >= 44 px; grep argos = 0. Sin tocar src/tests/contratos/tasks.md; sin [x], sin firmas, sin push. Decisiones para Neo en el sobre de entrega.

## 2026-12-11 sati — T3711 ajuste: subruta /novedades/v1-4-0 (decisión de Neo)
- Editado claude/prototipos-023-novedades/index.html: título y texto de la sección 3 pasan de «/novedades#1.4.0 o /novedades/1.4.0» a «/novedades/v1-4-0» (guion en lugar de punto); retirada la frase «lo decide /keymaker». Resto del diseño intacto (los «Versión 1.4.0» visibles son SemVer, no URL).
- 3 capturas regeneradas a 320/1024/1280; axe wcag2a/2aa/21aa + best-practice 0 violaciones; scrollWidth == clientWidth. Sin [x], firmas ni push.

## 2026-12-11 sati — Rehecho visual Bloque J (/novedades) y Bloque H (carné UI + PNG) con el ADN real (orden de Neo)
- Creada claude/prototipos-023-rehechos-2026-12-11/ (novedades.html, carne.html, carne-render.js, base.css compilado con tailwind.config.ts real, 6 capturas 320/1024/1280, 4 PNG 1080x1440, cumplimiento-adn.md). Hero bg-hero-gradient/shadow-hero/cream, tarjetas rounded-panel, Tipi Display 800, cero hex sueltos; PNG con degradado midnight->forest, sin marco ni barras, mosaicos hairline, acento terracota/lime.
- Orden extra de Neo: eliminado «Lo nuevo que hicimos… Sin tecnicismos.» de claude/prototipos-023-novedades/index.html y recapturadas sus 3 imágenes; ausente en el rehecho (grep = 0).
- Sin src/tests/tasks.md/contratos; sin commit, push, [x] ni logos. Pendiente revisión visual de Neo.

## 2026-12-11 sati — Rehecho 2.ª ronda: dos alternativas A (midnight) y B (forest) sin crema (feedback de Neo)
- Neo rechazó el crema/clay dominante y la mezcla forest+crema. Reemplazado en claude/prototipos-023-rehechos-2026-12-11/: novedades-a/b.html, carne-a/b.html, carne-render.js con tema a|b (fondo slate-50, cuerpo blanco, cabecera midnight sólida en A y degradado midnight->forest en B), 12 capturas 320/1024/1280, 8 PNG 1080x1440 y cumplimiento-adn.md con filas por alternativa. Borradas las versiones de la 1.ª ronda.
- 0 usos de cream/clay; 0 hex fuera de tokens; sin texto «Lo nuevo…». Sin src/tests/tasks.md/contratos; sin commit, push, [x], bump ni logos. Neo elige A o B.

## 2026-12-11 sati — Chat del asistente IA con la paleta real (orden de Neo)
- Creado claude/prototipos-023-rehechos-2026-12-11/chat-a.html + captura-chat-a-{320,1024,1280}.png y sección «Chat» en cumplimiento-adn.md: fondo slate-50, usuario midnight/blanco, asistente blanca con borde hairline; sin crema ni verde; cabecera sin cambios. Sin src/commit/push/[x].
2026-12-11 sati: prototipo vacunacion-a (tarjeta Estado de vacunacion blanca, familia STAT_CARD) en rehechos-2026-12-11; pendiente Neo

### 2026-12-12 — Sati: revisión paleta commit 0f15c23 (023) -> APROBADO; crema/Bosque 9,67:1; obs. BAJA slate-500+crema 3,9:1. Acta: claude/revision-sati-paleta-023-2026-12-12.md

## 2026-12-14 sati — T3920 prototipo Bloque B (#179) /admin Gestión de usuarios
- Creado claude/prototipos-024-bloque-b/{index.html,style.css} + capturas 320/1024/1280 (lista, cargando, vacía, error, error-mas, hist-cargando/vacío/error, revocar, soporte). Paginador «Cargar más» acumulativo (20 por tanda, «Mostrando N de M», foco a la primera fila nueva), columna «Última vez activo» (SUPER y OPERATOR; «Sin dato»; oculta con Soporte), subsección «Historial de reinicios de cuota» (carga más, vacío, error, anonimizado en baja), «Revocar sesiones» con el efecto real (cierra todas las sesiones y anula enlaces de restablecimiento; no cambia contraseña ni bloquea).
- Paleta Tipi/ADN: fondo slate-50, cabecera midnight, tarjetas blancas, foco terracota; cero crema/clay. Sin src/tests/specs/legal; sin commit ni push.

## 2026-12-14 sati — T3950 prototipo Bloque C (#193, #194): registro, cuenta en revisión, confirmación de correo
- Creado claude/prototipos-024-bloque-c/{index.html,style.css} + 21 capturas (registro vacío/errores, revisión pendiente/aprobada/rechazada/sin-cookie, correo aviso; 320/1024/1280). 16 estados: registro (vacío, errores, enviando, servidor, 409 correo en uso), revisión (pendiente, consultando, aprobada→/login con aviso, rechazada, sin cookie, error de red), correo (aviso, reenviando, reenviado, error, ya confirmado) y bandera email.verification_required encendida/apagada.
- axe wcag2a/2aa/21aa + best-practice: 0 violaciones en 54 combinaciones x 3 anchos; sin desborde horizontal; objetivos >= 48 px; foco terracota. Paleta Tipi/ADN, sin crema ni clay. Sin src/tests/specs/legal; sin commit ni push.

## 2026-12-14 sati — T3970 prototipo Bloque D (#180): Mi cuenta, crear contraseña local y desvincular Google
- Creado claude/prototipos-024-bloque-d/{index.html,style.css} + 27 capturas (9 vistas x 320/1024/1280). 5 tipos de cuenta x 5 pantallas (Mi cuenta, Crear contraseña, Desvincular Google, Restablecer «Crea tu contraseña», Avisos PASSWORD_CREATED/GOOGLE_UNLINKED), 29 estados: cargando, error, vacío (sin Google), éxito, 409 ya-tiene-contraseña, 409 sin correo local verificado («Agrega y verifica primero un correo local en tu cuenta»), 409 sin contraseña (texto propuesto por Sati), falla de aviso (cierra en falla), prueba Google invalidada.
- axe wcag2a/2aa/21aa + best-practice: 0 violaciones en 435 combinaciones x 3 anchos; sin desborde horizontal; objetivos >= 48 px; foco terracota 2px. Contraste mínimo 4,48:1 (anillo de foco, no texto), textos >= 5,9:1. Sin ojo de contraseña. Sin src/tests/specs/legal; sin commit ni push.

## 2026-12-14 sati — T3990 prototipo Bloque E (#190): pantalla «Continuando en Tipi»
- Creado claude/prototipos-024-bloque-e/{index.html,style.css} + 9 capturas (continuando/cargando/fallo x 320/1024/1280). Estados: actual (copia fiel de oauth-landing.ts + oauth-continuando.css), cargando (barra indeterminada, estática con prefers-reduced-motion), fallo EDGE-024-011 (sin «ARGOS», sin code/state; botón «Volver a iniciar sesión»). Sin script ni estilos en línea; cambio de estado por :target.
- Hallazgo sobre la pantalla real: role="status" sobre <main> es inválido (axe aria-allowed-role, landmark-one-main); el prototipo lo mueve a un div interno.
- axe wcag2a/2aa/21aa + best-practice: 0 violaciones en 18 combinaciones (3 estados x 3 anchos x movimiento normal/reducido); sin desborde; foco terracota 2px; objetivos >= 48 px. Sin src/tests/specs/legal; sin commit ni push.

## 2026-12-14 sati — T4061 prototipo Bloque H (#191)
- Creado claude/prototipos-024-bloque-h/{index.html,style.css,tokens.md,README.md} + capturas 320/1024/1280. axe 0 violaciones, sin desborde.
- Decision: avisos amber-50 quedan como excepcion consolidada (clase aviso); chips EXPIRED/NONE a neutro; fondos de pagina sin cambio. Pendiente aprobacion de Neo (a..n).
