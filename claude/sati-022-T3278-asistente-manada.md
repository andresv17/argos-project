# T3278 [DESIGN] — Asistente IA en la vista de Manada junto a «Escena» (#27) — /sati, 2026-12-07

Prototipo: `claude/prototipos/022-27-asistente-manada.html` (HTML + Tailwind compilado reutilizado de T3260; capturas `claude/prototipos/022-27-manada-{320,1024,1280}.png`). Sin commit, sin [x]. Requiere aprobación de Neo antes de T3279. Cubre REQ-IAD22-013, REQ-IAD22-014, EDGE-022-017, NFR-022-005 (D22-05 ajustado por Neo: UNA mascota por consulta, sin contexto conjunto).

## Decisiones
1. **Ubicación**: panel «Asistente de la Manada» junto a «Escena»: dos columnas a >= 1024 px, apilado debajo en móvil (320 px).
2. **Selector**: `<select>` nativo con `label` visible «¿Sobre qué mascota quieres preguntar?» y ayuda enlazada (`aria-describedby`); opción inicial «Elige una mascota». Solo lista mascotas con lectura clínica. Sin selección no hay envío: campo y «Enviar» inactivos con la razón en texto.
3. **Cambio de mascota** (escena 3, demo interactiva): vacía el registro, limpia el campo y anuncia el reinicio en el `role=log` (aria-live polite); el foco se queda en el selector. Nunca viajan turnos entre mascotas. La cuota no cambia (por usuario).
4. **Nueve escenas**: 1 sin selección, 2 mascota elegida con respuesta, 3 cambio/reinicio, 4 cero elegibles, 5 mascota ya inaccesible, 6 rechazo amable, 7 cuota agotada, 8 error de servicio, 9 interruptor apagado en gris.
5. **Consentimiento**: no se prototipa de nuevo; es el mismo de la ficha (INV-022-005). Aviso «no sustituye al veterinario» siempre visible.

## Textos
- **Aprobados en T3260 (reutilizados)**: aviso «no sustituye», cuota «Te quedan N de M…», rechazo amable (con el nombre de la mascota elegida), cuota agotada, error de servicio, interruptor apagado. Sustitución mecánica del nombre «Luna» por la mascota elegida.
- **Adaptaciones menores de texto aprobado** (marcadas en pantalla): cuota agotada, última frase «el historial de tus mascotas sigue a tu disposición en sus fichas» (el original remitía a «Historial / archivos»); apagado, «el historial de tus mascotas» en lugar de «de Luna».
- **PROPUESTAS nuevas (insignia «PROPUESTA» en el prototipo, requieren aprobación de Neo)**:
  - Reinicio: «Has cambiado a {mascota}. La conversación anterior se ha vaciado y empezamos de cero.»
  - Ayuda del selector: «Pregunto sobre una sola mascota cada vez. Si cambias de mascota, la conversación empieza de cero.»
  - Cero elegibles: «Todavía no hay ninguna mascota sobre la que preguntar» / «El asistente solo responde sobre mascotas de las que puedes ver el historial clínico. Cuando tengas acceso a alguna, aparecerá aquí.»
  - Inaccesible: «Ya no puedes ver el historial de {mascota}» / «Hemos vaciado la conversación. Elige otra mascota para seguir preguntando.»
  - Textos auxiliares: «Elige una mascota para empezar la conversación.», «Elige una mascota arriba para poder escribir.», «No hay mascotas disponibles.»

## Accesibilidad (WCAG 2.2 AA)
- `role=log` + `aria-live=polite` + `aria-relevant=additions` con nombre; rótulos visibles «Tú» / «Asistente de Tipi». Avisos: `role=status` (cuota, apagado, cero elegibles), `role=alert` (error, mascota inaccesible).
- Orden de tab: selector -> campo -> Enviar -> Reintentar. Anillo terracota 2 px. Objetivos >= 48 px (0 controles activos < 44 px). Gris con contraste slate-800/slate-100 > 12; ámbar 8,36; rojo 9,16. Sin desborde horizontal a 320/1024/1280. La «Escena» se representa con un marcador de posición (no es el componente real).
- Para T3279: ids por escena solo de demostración; al reiniciar, devolver el foco al selector; con selección inaccesible, retirarla de la lista y mover el aviso `role=alert`.

## Prueba local
axe-core con Chromium de Playwright (wcag2a/2aa/21a/21aa/22aa + best-practice) a 320, 1024 y 1280 px: **0 violaciones** (39 reglas pasan). Corregido durante la prueba: `landmark-unique` (regiones repetidas entre escenas; se quitó `role=region`).

## Dudas para Neo
1. ¿Aprobados los textos PROPUESTA (reinicio, ayuda del selector, cero elegibles, inaccesible)?
2. ¿`<select>` nativo (propuesto, mejor accesibilidad móvil) o lista de botones/chips con el nombre de cada mascota?
3. ¿De acuerdo con las dos adaptaciones menores de textos aprobados (referencias a Luna / «Historial / archivos»)?
