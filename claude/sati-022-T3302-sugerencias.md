# T3302 [DESIGN] — Sugerencias de usuarios con operadores (#34) — /sati, 2026-12-07

Prototipo: `claude/prototipos/022-34-sugerencias.html` (HTML + Tailwind compilado con la config del repo, fotos de `FotosSugerencias/` reducidas e incrustadas; capturas `claude/prototipos/022-34-sugerencias-{320,1024,1280}.png`). Sin commit, sin [x]. Requiere aprobación de Neo antes de T3315. Cubre REQ-SUG22-001, -002, -003, -007, -008, -009 (visual), -010, -013. **No cubre** la bandeja/vista agrupada y la gestión de operadores de `/admin` (REQ-SUG22-006) ni el aviso de proveedor (T3281/T3315): quedan pendientes en T3302 o en una tarea aparte.

## Decisiones
1. **Botón**: entrada «Sugerencias» (icono bombilla + texto, 44 px) entre «Respaldo» y «Acerca de» en la barra principal. Función apagada: la entrada no existe (sin gris).
2. **Pantalla**: tarjeta con título «Sugerencias», foto del equipo (16:9, parametrizable; `alt` descriptivo, también parametrizable), texto del inbox, caja (5 filas, crece), contador `n / 1000` y «Enviar». Sin adjunto (D22-07).
3. **Validación de vacío**: «Enviar» siempre activo (un botón inactivo sin razón es peor); al enviar vacío: mensaje con icono + texto, `aria-invalid`, `role=alert`, foco a la caja.
4. **Contador**: visual `aria-hidden` + equivalente para lector; aviso ámbar con texto «Te quedan N caracteres» desde 900 y anuncio `role=status` solo en 900 y 1000 (sin spam por pulsación).
5. **Confirmación**: reemplaza al formulario; foto del operador (4:5), nombre como `h3` con foco (`tabindex=-1`) dentro de `role=status`; mensaje literal del inbox. «Enviar otra sugerencia» reinicia y devuelve el foco a la caja. Apilado en 320 px, fila desde 640 px.
6. **Clasificación**: línea «Clasificado como:» + chip con icono solo si ya hay categoría; si no, no se renderiza (ni hueco ni «pendiente»).
7. **Límites**: aviso ámbar con icono (`role=status`) sobre el formulario; caja y «Enviar» inactivos con razón en texto. Error de red: `role=alert`, el texto se conserva.
8. **Zona pública**: «En esto estamos trabajando» bajo el formulario; tarjetas con título curado + chip de categoría (icono+texto) + chip de etapa (icono+texto). Sin grupos que mostrar: el bloque se oculta entero. Texto siempre como texto (REQ-SUG22-013).
9. **Operadores 1..n**: solo se muestra uno por envío; el diseño no depende de que sean 4.

## Textos
- **Aprobados, literales** (verificados por script contra `claude/inbox-feature-022.md`): texto de cabecera; los 4 mensajes (Mara, Munchies, Pancho, Mota); límite diario; tope de 5 pendientes; «Enviar»; «Sugerencias»; «En esto estamos trabajando»; «Clasificado como: …»; categorías.
- **PROPUESTA** (insignia en el prototipo; requieren aprobación de Neo):
  1. Etiqueta de la caja «Tu sugerencia».
  2. Ayuda: «Cuéntanos tu idea, un problema que viste o algo que mejorarías. Máximo 1000 caracteres.»
  3. Contador «n / 1000» y «Te quedan N caracteres» (desde 900).
  4. Error de vacío: «Escribe tu sugerencia antes de enviar.»
  5. Botón «Enviar otra sugerencia».
  6. Razones de campo inactivo: «La caja se activa de nuevo mañana.» y «Cuando se libere un cupo podrás escribir otra.»
  7. Error de envío: «No pudimos enviar tu sugerencia. Tu texto sigue aquí; inténtalo de nuevo en un momento.» y botón «Reintentar».
  8. Rótulos de etapa «Planeada» / «En curso» (para Planned / In Progress).
  9. Texto solo para lector «Sugerencia enviada.», `alt` «Foto de {nombre}» y `alt` de la foto del equipo.
  10. Concordancia «1 sugerencia» si el cupo diario fuera 1.
- Datos de ejemplo (no son texto a aprobar): títulos públicos de la escena 11.

## Accesibilidad (WCAG 2.2 AA)
- `label` asociado + ayuda y contador/error en `aria-describedby`; formularios con nombre único; foco visible terracota 2 px; orden de tab: barra, caja, Enviar, Reintentar/Enviar otra. Objetivos >= 44 px (0 controles activos menores). Color nunca solo: iconos + texto en avisos, chips y contador. Sin desborde horizontal a 320/1024/1280.
- Para T3315: el foco va al nombre del operador al confirmar; al reiniciar, a la caja. Con la función apagada, retirar la entrada y responder 404.

## Prueba local
axe-core (wcag2a/2aa/21a/21aa/22aa + best-practice) con Chromium de Playwright a 320, 1024 y 1280 px: **0 violaciones** (43 reglas pasan). Flujo interactivo de la escena 2 verificado (error vacío con foco a la caja; envío con operador aleatorio y foco al nombre; reinicio). Corregido durante la prueba: id duplicado entre sección y caja.

## Dudas para Neo
1. ¿Aprobados los textos PROPUESTA?
2. Límite diario: el inbox escribe «"N"» entre comillas; se interpretó como marcador y se muestra «2» sin comillas. ¿Correcto?
3. ¿Ocultar por completo la zona pública cuando no hay grupos (propuesto) o mostrar un texto vacío?
4. ¿El prototipo de `/admin` (bandeja, vista agrupada, operadores) va como entrega aparte?
