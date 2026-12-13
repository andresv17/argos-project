# Pendientes para Neo — Feature 020 (actualizado 2026-12-03)

Regla: un solo reporte por bloque o por bloqueo real. Neo firma [x] en lote.

## Bloque A (T2710..T2724) — CUMPLE (oracle T2724 revalidado, commit ed48413)
Firmas [x] pendientes de Neo: T2706, T2708 (contrato 3.5.0 en DRAFT, commit 9164fb1), T2710, T2711..T2722, T2723, T2724.

Decisiones de producto tomadas por defecto (Neo puede revertir; hoy no bloquean):
- Q-A1 (sati): burbuja «Dueño» en Miembros no existe; se mantiene la de Tipi ajeno. Si quieres burbuja en Miembros, dilo.
- Q-A2 (keymaker T2718 / sati Q2 / trinity): burbuja «Dueño» neutra pierde distinción por color en riel y hero; el color queda solo en el aro del avatar y en la lista de miembros. ¿Lo aceptas?
- Q-A3 (keymaker T2721 / sati Q2): al READER se retira la tarjeta «Estado de vacunación» (sin texto de reemplazo; queda hueco). ¿Lo aceptas?

Hallazgos de contrato/proceso:
- T2713 (causa raíz): la CSP de producción no permite fetch al bucket de fotos; la miniatura ahora es `<img>` por ruta propia. No verificado contra el bucket real (solo lectura de código y CSP). Riesgo a validar en producción.
- Trinity BAJA: householdAlertsText trata myRole undefined como legible (no hay impacto real; el servidor filtra).

## Pendientes de Neo fuera del bloque
- T2707 (Cloudflare CF-IPCountry): acción tuya antes de producción (T2856). No bloquea código.
- Lista vs mapa en error-catalog 020 (formato lista, tooling acepta ambos): ¿se queda así? Default: sí.
- Riesgo de documentación: `specs/020-*/contracts/errors/error-catalog.json` ya está APPROVED (firma del 2026-12-03).

## Bloque E (T2730..T2742) — en curso de corrido
- T2732 (aprobación de prototipos): delegada a Morpheus + /sati + /oracle por tu decisión 3.
- Hallazgos de sati para E: barra superior en 320 px (logo diminuto, «Beta» flotando); nombre «Lun/a» partido en hero a 1024 px.

## Bloque E — pendientes para Neo (Q-E1, Q-E2)
- Q-E1 (keymaker): en móvil el riel oculta especie·edad·peso y la burbuja Dueño (el Dueño sigue en el hero). ¿Se acepta?
- Q-E2 (keymaker): en móvil el clúster campana+perfil se ve antes que la nav (order CSS); el foco va marca, nav, clúster. ¿Se acepta?
- Harness: Vite huérfano pid 1553 ocupa 5500; kill denegado. Neo debe matarlo.
- T2731 prototipos superseded por implementación verificada con capturas; T2732 delegada a sati+oracle.

## Bloque E — decisiones de sati (T2741)
- T2732 aprobada por sati para móvil 320-640 (cabecera, riel compacto, escala sm). Q-E1 y Q-E2 aceptadas por sati.
- M1 y M2 a 768 px: ajuste keymaker en curso. B1..B3 diferidos.

## Bloque E cerrado (T2730..T2742)
- Oracle CUMPLE CON ESCALADA: solo higiene. PNG de claude/evidencia-020-E/sati/ quedaron versionados en a94ac07. Opción: sacar del índice con git rm --cached en commit aparte (default recomendado).
- Sati aprobó móvil (T2732). M1/M2 de 768 corregidos en a94ac07.
- B1..B3 de sati diferidos (no bloquean).

## Bloque B (T2750..T2757) — preguntas para Neo (keymaker)
- Q-B1: la foto original con GPS sigue en bucket y la sirven rutas autenticadas (GET /pets/{id}/avatar); el saneo se hace solo en la ruta pública. ¿Tarea futura para sanear en PutAvatarUseCase y migrar existentes? (toca 004/011)
- Q-B2: el saneador no re-codifica y elimina orientación EXIF; una foto subida por API sin recorte puede verse girada en la ficha pública. ¿Se acepta?
- Q-B3: el limitador cuenta el shell /e/ además de ficha y foto: 3 aciertos por visita, no 2; tope de 15 a 10 visitas por IP y minuto. ¿Se acepta? (decisión de 012)
- Q-B4: CriticalAllergiesEditor se queda en Compartir; ¿debe ir a la pestaña QR?
- Conteo de fotos legadas sin acceso a bucket/BD reales.

## Feedback de Neo (2026-12-03, tras bloque B)
- Q-B1 RESUELTA POR NEO: el saneo debe hacerse AL GUARDAR (no solo al servir). No quiere datos de usuarios (GPS) almacenados. Pendiente: tarea de saneo en PutAvatarUseCase y migración de existentes; requiere evaluación de /architect y /rama.
- Q-B2 PENDIENTE DE NEO: al sanear al guardar, la orientación EXIF se pierde; alternativa: girar la imagen al guardar (decodificar píxeles).
- Bug 1 (keymaker): «Ficha de X en Mis mascotas» no se quita al volver a NOMBRE-TIPI (T2712 incompleto).
- Bug 3 (keymaker): en Mis Tipis > Tipi ajeno > Mascotas aparece «Alertas: 0 vencidas · 0 próximas» (T2721 incompleto en esa vista).
- Propuesta 2 (UX, requiere prototipo de sati y decisión de Neo): mover NOMBRE-HOGAR (Tipis) a una pestaña «Tipis» junto a «Mis mascotas» dentro de la pestaña general Mascotas.

## Decisiones de Neo (2026-12-03)
- Bug 3 (alertas en Tipi ajeno): B es CUIDADOR -> comportamiento de diseño correcto; CERRADO.
- Saneo: TODO el EXIF se elimina AL GUARDAR, EXCEPTO la orientación (no se tocan píxeles). MIGRAR también las fotos ya guardadas.
- Alergias críticas: se editan en la pestaña QR (Q-B4 = QR).
- Q-B3 (límite por IP): pendiente de explicación y decisión; Neo no lo entiende.
- Pestaña Tipis: prototipo de sati con el estándar actual (no estilos nuevos).
- Oracle: se lanza en cada cierre de bloque, como antes.

## Pendiente de Neo (nuevo)
- Alergias críticas en pestaña QR (commit c6f3c0e): la pestaña QR solo la ve OWNER; ADMIN de hogar ya no puede editar alergias. ¿Se acepta, o ADMIN conserva el permiso (cambio de política)?

## Decisiones finales de Neo (2026-12-03)
- Admin de hogar: mantiene el permiso de editar alergias (funge como dueño). Cambio de política: editor de alergias en QR visible/editable para OWNER y ADMIN.
- Saneo: acepta recomendaciones: S1 sí (enmienda 004), S2 dejar y listar, S3 WebP sin orientación, S4 sí extender a perfil, hogar y álbum, S5 sí irreversible sin copia.
- Límite IP: aceptar 10 visitas/minuto con foto (Neo no lo entiende; explicar simple).
- Pestaña Tipis: sati prototipo YA, mismo estilo que la página.
- Evidencias PNG generadas en chat: borrar (mantener índices).
- Neo: empieza C y D; libertad para desplegar subagentes en cada etapa.

## Feedback de Neo (2026-12-03, prueba de C y D)
- F1 Tooltip InfoTip: más pequeño y sin salto de línea (como Aprobaciones y solicitudes de propiedad).
- F2 Zona horaria: debe ser selector desplegable (chevron); hoy al pulsar no abre y al borrar la última letra reaparece la zona por defecto.
- F3 Mi cuenta: la zona horaria no se ve como selector; el desplegable queda oculto bajo la tarjeta de Teléfono de contacto.
- F4 Botón Compartir (ficha): tooltip con la palabra «Próximamente» (sin acción).
- F5 Textos de ayuda de Solicitudes APROBADOS: usar las versiones propuestas por sati (acta v2).
- F6 Cabecera: solo cambia «Mis Tipis» a «Gestionar Tipis», conservando la insignia. Nuevo botón «Mis Tipis» junto a «Mis mascotas» (solo si hay Tipis), con todos sus Tipis; sin pestañas sueltas por Tipi.

## Versión (consulta de Neo, 2026-12-03: NO DECIDIDA)
- Q20-05 SIGUE VIGENTE (1.1.0) hasta decisión final de Neo. Neo está consultando entre 1.0.1 y 1.1.0; el argumento: sin capacidades nuevas sería 1.0.1 (PATCH).

## Versión DECIDIDA por Neo (2026-12-03)
- 020 publica como 1.1.0 (MINOR). Aplicar en tarea de cierre (T2853). Motivos: formato de respaldo 3.5.0 incompatible con builds anteriores; invitación por correo; foto pública en QR.
