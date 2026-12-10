# Backlog 019 — feedback de Neo (2026-12-02)

Fuente de verdad visual: los 14 drafts de Superdesign del Issue #29 (ver claude/inbox-feature-019.md). Sati solo organiza; no aporta diseño. Neo decide por encima de Sati.

Regla de trabajo: no correr test:gate ni suites completas hasta que Neo lo ordene. Solo tsc y pruebas dirigidas a lo tocado.

## A. Mascotas (draft 1, 1dcbfc54-b78a-4fe4-9381-0cacf01c2975)
- A1. Junto a la foto del perfil de la mascota: etiqueta «Perfil activo» y ubicación «En NOMBRE-HOGAR» (icono de ubicación). Ya tiene datos reales (hogar, estado).
- A2. Botón «Compartir» junto al hero, sin funcionalidad por ahora (visual; deshabilitado o sin acción, sin texto de muestra).
- A3. Difuminado del fondo del hero más sutil, como el draft 1: copiar opacidad, desenfoque y mezcla exactos del draft.
- A4. Cabeceras de la sección Mascotas (Registro, Compartir, Propietarios, Modo cuidador) con el mismo estilo que en Tipis (tonos verdes, no grises).
- A5. Cuadros de texto de ayuda («Para qué sirve compartir con tu veterinario», «Para qué sirve el Modo cuidador», «Para qué sirve la escena», y similares) en estilo vivo, como la «Vista previa — así lo verá tu veterinario. Aún no se ha compartido nada.» del draft. Revisar todos los cuadros de este tipo, incluido «Si la cuenta puede recibir la invitación, aparecerá en la lista. La invitación vence a los 7 días.».
- A6. Tratamiento de la pestaña Perfil: el bloque se mueve a la derecha al seleccionar «Preferencias» (desplazamiento horizontal). Debe quedar fijo al cambiar de pestaña.

## B. Estándar de botones
- B1. Todos los botones con el mismo estándar visual: los de «Guardar», «Subir», «Importar respaldo», «Seleccionar archivo» deben usar el azul del draft (el botón de selección de archivos ya es el azul correcto). Quitar el verde antiguo.

## C. Acceso (draft 2, e8b16ff2-5422-4ccd-8c19-c9e558e103e0)
- C1. El campo de «usuario» sugerido en inicio de sesión debe mostrar «usuario», no «andres_vallejo».
- C2. En registro, «Nombre visible» no debe prellenarse con el nombre del dueño.
- C3. Botón «Registrarme» con el mismo comportamiento que «Entrar»: inicia en azul y pasa a verde al pasar el cursor (hoy es al revés).

## D. Acerca de (draft 10 y página legal de Acerca de)
- D1. Acerca de debe verse como el resto de la app: dentro del mismo cuadro blanco, con tonos similares (sin el terracota intenso que hoy genera el salto brusco). Copiar el estilo del draft 10 sin copy de muestra.

## E. Resumen clínico (draft 7, b5f09117-47e2-4fd8-93d7-5154b5bf7b63)
- E1. Rehacer la vista para que se parezca al draft 7 (hero forest, tiles, secciones con icono, tarjetas con borde, botón imprimir, aviso). Solo con datos reales; lo que no tenga dato real se omite y se lista para Neo.

## F. Solicitudes e invitaciones (draft 8, 87416cd0-c40c-47ef-8ce1-92d1c41ce099)
- F1. Rehacer la estructura visual (rejilla 2×2, tarjetas redondeadas con icono de color, estado vacío).
- F2. Los cuadros generales (p. ej. «Invitaciones de co-propiedad recibidas») se conservan.
- F3. La notificación interna debe usar el formato nuevo, no el anterior.

## G. Vistas públicas (draft 9, 10978514-53e2-4a12-b0ae-c12cf740d62e)
- G1. Rehacer emergencia QR, enlace de cuidador y ficha compartida según el draft 9: tarjetas, tipografía, colores, elementos. Textos reales.

## H. Admin
- H1. Solicitudes de registro, disputas y perfiles/roles en /admin: rehacer según el draft 12 (19fb0ead-6e1a-4c9c-91ac-8f1dc9da5944).
- H2. Parámetros: rehacer según el draft 13 (cc7f91c7-e7fd-417c-a29d-c67c245c8435). Hoy es copia burda.
- H3. Visitas QR y Términos y privacidad: rehacer según el draft 14 (34faf259-5197-4040-8da4-1811b19694b0). Los drafts tienen varias pantallas pegadas: tomar solo la pantalla de cada sección.

## Ya decidido por Neo (no reabrir)
- Títulos e2e «Iniciar sesión» / «Crear cuenta»; midnight/60 por contraste; sin uppercase; logo SVG en todo el portal; cifras solo en /login; campana con disco blanco; selector de contexto arriba; dos barras en /admin (cabecera y secciones; nav no sticky).
