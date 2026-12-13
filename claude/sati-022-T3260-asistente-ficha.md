# T3260 [DESIGN] — Asistente IA del dueño en la ficha de la mascota (#27) — /sati, 2026-12-07

Prototipo: `claude/prototipos/022-27-asistente-ficha.html` (HTML + Tailwind compilado con `tailwind.config.ts` real, CSS dentro; capturas `captura-022-27-{320,1024,1280}.png`). Sin commit. Requiere aprobación de Neo antes de T3270. La Manada (selector de una mascota) queda para T3278.

## Decisiones
1. **Ubicación**: pestaña «Asistente» (`role=tab`) junto a «Historial / archivos» en la ficha; una mascota = una conversación (REQ-IAD22-001).
2. **Ocho escenas**: 1 vacío con consentimiento, 2 escribiendo, 3 conversación con respuesta, 4 rechazo amable (fuera de dominio), 5 cuota agotada, 6 error de servicio, 7 interruptor apagado en gris, 8 foco visible.
3. **Aviso fijo** «no sustituye al veterinario» siempre visible sobre el chat (REQ-IAD22-006). **Consentimiento versionado** (versión 1) en un grupo con el aviso de proveedor; sin aceptar, campo y «Enviar» inactivos con la razón en texto; al aceptar, foco al campo. Texto de proveedor es borrador: lo fija T3281.
4. **No persistencia**: los turnos solo viven en pantalla; se indica en la nota de la escena 3 (no hay botón de historial).
5. **Cuota**: «Te quedan N de M preguntas hoy. Se reinician mañana a las 00:00.» siempre visible; el rechazo de dominio aclara que no gasta cuota; agotada: tono del equipo, sin códigos, con hora de reinicio y camino alternativo.
6. **Error de servicio**: alerta (`role=alert`, ícono + rótulo + texto), la pregunta se conserva en el campo, botón «Reintentar».
7. **Interruptor apagado**: DISCREPANCIA. El encargo decía «no mostrar»; spec REQ-IAD22-005 y tasks T3260/T3270 dicen «deshabilitado en gris como la escena». Prototipado en gris (escena 7). Neo puede decidir ocultar en su lugar.
8. Texto de respuesta solo como texto (INV-022-007); sin Markdown ni HTML.

## Accesibilidad (WCAG 2.2 AA)
- Registro de mensajes `div role="log" aria-live="polite" aria-relevant="additions"` con nombre; cada mensaje lleva rótulo visible «Tú» / «Asistente de Tipi» (no solo color ni alineación). El estado «preparando la respuesta» es `role=status`; cuota agotada `role=status`; error `role=alert`.
- `label for` visible en el campo; ayuda y cuota enlazadas con `aria-describedby`; `maxlength=500`. Íconos decorativos `aria-hidden`; avatar con `role=img` y texto alternativo.
- Orden de tab: Historial / archivos -> Asistente -> (aceptar consentimiento) -> campo -> Enviar -> Reintentar. Anillo terracota 2 px con separación 2 px. Pestañas con `tabindex` -1 en la no seleccionada (en implementación: flechas izquierda/derecha).
- Objetivos >= 48 px (medido: 0 controles activos bajo 44 px). Sin desborde horizontal a 320, 1024 ni 1280. `motion-safe` en el pulso de «escribiendo».
- Contrastes de los pares reutilizados de T3221 (>= 4,5:1 texto; 3:1 no texto); aviso ámbar 713F12/amber-50 8,36; error red-900/red-50 9,16; gris slate-800/slate-100 > 12.

## Prueba local de prototipo
axe-core 4 local con Chromium de Playwright (wcag2a/2aa/21a/21aa/22aa + best-practice) a 320, 1024 y 1280: **0 violaciones** (41-42 reglas pasan). Hallazgos corregidos en el prototipo: `role=log` sobre `ol` (aria-allowed-role), formularios sin nombre único (landmark-unique).

## Dudas para Neo
1. Interruptor apagado: ¿gris (spec) o no mostrar (encargo)?
2. Texto de cuota con cifras N de M y reinicio «mañana a las 00:00» (hora local de la cuenta): ¿de acuerdo?
3. Textos de rechazo, cuota agotada y error: ¿de acuerdo con el tono?
4. Nota para T3270: ids por escena en el prototipo son solo de demostración.
