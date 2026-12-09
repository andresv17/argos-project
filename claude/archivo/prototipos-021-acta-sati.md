# Acta Sati — Prototipos 021-bis (G, H, K, I-notificaciones) — 2026-12-04

Estado: **DRAFT, pendiente de aprobación de Neo** (T3011, T3028, T3054 y el diseño de I). Sin cambios en `src/` ni `specs/`, sin `[x]`, sin push.

Archivos: `claude/prototipos-021-{G,H,K,I-notificaciones}/index.html` + base compartida `claude/prototipos-021-base.{css,js}` (selector de ancho 320/1024/1280 y de estado). Abrir con doble clic, sin servidor ni red.

## Decisiones de diseño
1. **G, catálogo cerrado:** 4 variantes (`error`, `guide`, `success`, `warning`), cada una con borde, fondo, ícono propio (forma distinta) y rótulo. Sin props de color/tamaño/clase. `role="alert"` solo en Error; `status` en el resto (REQ-UXM21-004).
2. **G, paleta semántica** (contrastes calculados con la fórmula WCAG por script): texto/fondo 8,36:1 a 10,57:1; ícono+borde/fondo 4,79:1 a 6,16:1. Todo >= 4,5:1.
3. **H, aviso de espera:** a los 4 s, `role="status"`, texto «Conectando con el servidor, esto puede tardar unos segundos...», sin mención al nivel gratuito. Estilo = variante `guide` (azul), no alarmante. Skeleton con shimmer; con `prefers-reduced-motion` queda estático (CSS y JS probados solo por lectura).
4. **H, SWR:** al volver a una pestaña visitada no hay skeleton ni indicador; skeleton solo en primera carga.
5. **K, verde acento = `lime #C5F35A` con forest `#1F3D36`** (token real de `Button variant="accent"`, el de «Ver vista previa del resumen»). Contraste texto/ícono 9,19:1.
6. **K, hallazgo:** el lime sobre la crema del riel da solo **1,05:1** (falla 3:1 no textual de WCAG 1.4.11). Por eso el «+» lleva **borde forest de 2 px** (9,67:1 sobre crema). Es obligatorio para T3056; sin él el botón se pierde sobre el fondo.
7. **K, estado vacío:** tarjeta con borde forest 2 px, fondo `accent-soft`, ícono «+» lime y rótulo «Aún no tienes mascotas» sobre el texto literal del Issue. «Selecciona una mascota…» oculto con 0 mascotas.
8. **K, ubicación en Tipis:** pastilla con pin + «lugar · Tipi» bajo el nombre; con permiso aparece, sin permiso no se pinta nada (no hay marcador vacío).
9. **K, tooltips:** botón «i» de 48 px, hover/foco/clic-fija/Esc, `aria-describedby`, `aria-expanded`; clic fija sin cerrarse (lección H-1 de T3078).
10. **I, notificaciones:** campana 48 px con contador (badge rojo con número, `aria-label` «Notificaciones, N pendientes»), panel con filas al estilo `NotificationCenter`. Solo dos eventos derivados de lecturas existentes: `GET /api/admin/registrations` y `GET /api/admin/disputes`. Textos con conteos, sin datos personales. Estados: vacío, carga, con eventos, error, sesión admin vencida. Rol bajo el nombre («Super administrador») incluido como contexto de #139 (no es alcance de este prototipo).

## Verificación
- Contraste: calculado por fórmula, no medido con herramienta de a11y.
- **NO VERIFICADO:** render real en 320/1024/1280 (sin Chromium; los anchos son simulados con un contenedor, no media queries reales), lectores de pantalla, orden de tabulación real, `prefers-reduced-motion` en navegador, axe.
- **NO VERIFICADO:** campos exactos de las respuestas de `/api/admin/registrations` y `/api/admin/disputes` (estado, SLA, fecha); se inspeccionó solo el resumen de los OpenAPI 012/015.
- **NO VERIFICADO:** inventario de superficies de G (grep puntual, no exhaustivo).
- Sin capturas PNG (requieren navegador).

## Preguntas para Neo
1. **G, rótulo visible:** ¿mantener el rótulo en negrita («Error», «Guía», «Éxito», «Advertencia») sobre cada mensaje, o solo ícono + texto del mensaje? El rótulo refuerza el doble código pero añade una línea por burbuja.
2. **G, «Guía»:** ¿azul (propuesto) o neutro crema para no competir con la identidad forest/lime?
3. **G, excepciones:** ¿validación inline de campo (`aria-describedby`), toasts del sistema y QR público del cuidador quedan fuera del catálogo con motivo, o se migran?
4. **H:** ¿el aviso de espera usa el estilo `guide` del catálogo G (propuesto, depende de G) o componente propio mientras G no esté firmado?
5. **K, verde acento:** ¿confirmas lime `#C5F35A` con borde forest para el «+» (propuesto) o prefieres forest relleno con ícono lime?
6. **K, tooltips:** ¿apruebas los textos propuestos de «URL del avatar» y «Microchip» (están en el prototipo, estado «Formulario con tooltips»)?
7. **I:** el contador cuenta pendientes derivados (solicitudes + disputas), no «no leídas»: sin endpoint de lectura no hay «marcar como leída». ¿Aceptas ese modelo (la notificación desaparece al resolverse) o quieres estado leído solo en memoria de la sesión?
8. **I:** ¿sondeo periódico del contador (cada cuántos segundos) o solo al abrir/entrar a /admin? Propuesta: al cargar y al abrir la campana, sin polling.
