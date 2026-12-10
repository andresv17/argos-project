# Acta Sati 020 (v2, 2026-12-03): botón «Mis Tipis» junto a «Mis mascotas»
Reemplaza la v1 (pestaña «Tipis» con crear + detalle). Prototipo: `claude/prototipos-020-tipis-tab-v2/index.html` (estado «Mis Tipis» activo), `mis-mascotas.html`, `sin-tipis.html`; `style.css` compilado con el tailwind.config.ts y styles.css del proyecto; fuentes locales. Capturas: `captura-320/768/1280.png` y `captura-sin-tipis-320.png`. Desborde horizontal 0 px en todas.

## Cumplimiento
1. Cabecera: sin cambio de estilo ni posición; solo el texto del enlace pasa a «Gestionar Tipis» (mismo lugar, tras Mascotas, icono de casa).
2. Héroe oscuro «Comunidad / Tipis»: no se toca; sigue en la página de gestión (`/households`). El prototipo solo muestra la vista de Mascotas, donde no existe.
3. Un único botón nuevo «Mis Tipis» al lado de «Mis mascotas», mismo estilo (ContextSelector: activo blanco/negrita, inactivo midnight/60).
4. Al pulsarlo: lista de los Tipis a los que pertenece (Apartamento, Casa de la abuela, Casa Sati E), tarjetas de vidrio con nombre, miembros, mascotas, rol y botón «Abrir». Ningún Tipi aparece como pestaña suelta.
5. Sin Tipis: el botón no se renderiza (`sin-tipis.html`, solo «Mis mascotas»). Crear Tipis queda en «Gestionar Tipis».

## Accesibilidad (para la implementación)
- Foco itinerante con flechas; «Mis Tipis» con `aria-controls` a su panel y `aria-labelledby`. Contraste de pestaña inactiva ~4.8:1 (preexistente, AA justo). Botones «Abrir» con `sr-only` del nombre del Tipi. En 320 el selector de 2 pestañas cabe sin recorte.

## Dudas para Neo
1. «Abrir» en una tarjeta: ¿lleva al detalle del Tipi (ruta/pestaña actual del Tipi individual)? El prototipo lo asume.
2. Orden de las tarjetas: se propone propios primero, luego unidos por fecha.
