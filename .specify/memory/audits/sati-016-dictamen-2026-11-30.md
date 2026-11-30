# Dictamen de /sati — Feature 016 (Centro de Notificaciones Tipi)

**Fecha**: 2026-11-30 · **Rol**: Sati (Art Director, WCAG) · **Modo**: solo lectura (no se editó ninguna spec) · **Alcance**: T2210 (Solicitudes), T2250 (Preferencias), T2271 (Centro/icono Tipi) sobre `spec.md`, `plan.md`, `tasks.md`.
**Veredicto**: APTO CON CONDICIONES. Ningún hallazgo CRIT ni ALTA. Para F hay 2 condiciones de diseño (técnica de carga del SVG, contraste del punto) que T2271 debe resolver.

## 1. Inspección segura del zip
- `tipi-notificacion-final.zip` (978 bytes, raíz, sin versionar). Listado con `unzip -l` y extracción en directorio nuevo y vacío del scratchpad (`.../scratchpad/zip016/`), nunca en el repo. Nada copiado ni modificado.
- Contenido: exactamente 2 archivos, sin rutas con `..`, sin subdirectorios, sin enlaces: `tipi-notif-con-novedades.svg` (707 B) y `tipi-notif-sin-novedades.svg` (485 B).
- Seguridad del SVG: sin `<script>`, sin `on*=`, sin `<foreignObject>`, sin `href`/`url()` externos (el único `url(#llama)` es interno), sin `<style>`. Apto para `<img>` o inline bajo la CSP actual.
- Estructura (ambos): `viewBox 0 0 24 24`, `width/height 24`, `role="img"` + `aria-label` propio ("Notificaciones nuevas" / "Sin notificaciones"). Triángulo (tipi) con trazo `currentColor` 1.75, dos varillas, y llama interior. "sin novedades": llama solo contorno `currentColor`. "con novedades": llama rellena con degradado `#F26B1D`→`#FFC93C` (id `llama`) y punto `#F26B1D` r=2.5 en (19.5, 4.5).
- Coherente con lo que afirma el spec (24×24, `currentColor`, sin scripts). Nombre del zip difiere del inbox (ya registrado en spec).

### Contrastes medidos (WCAG 1.4.11, mínimo 3:1 para indicadores)
| Par | Ratio |
|---|---|
| `#F26B1D` sobre `#FFFFFF` | 3.05 |
| `#F26B1D` sobre crema `#EFE8D8` | 2.49 (falla) |
| `#F26B1D` sobre `primary #1F3D36` | 3.88 |
| `#FFC93C` (extremo inferior de la llama) sobre blanco | 1.54 (falla) |
| texto `#14231F`/`primary` sobre blanco | > 12 |

## 2. Hallazgos

### H-16-01 — MEDIA — Técnica de carga: `<img>` es la única compatible con "sin modificar"
Con `<img src>` el `currentColor` se resuelve a negro (no hereda `text-primary #1F3D36`) y el `aria-label` interno se ignora; con inline hay que transcribir el SVG (deja de ser "sin modificar") y el `id="llama"` colisiona si el icono se monta dos veces (p. ej. nav + panel). Recomendación para T2271: `<img alt="" aria-hidden="true" width=24 height=24>` dentro del botón (patrón ya usado para `tipi-simbolo.svg` en `AppShell`/`LegalLayout`), nombre accesible en el `<button>`, y aceptar trazo negro/near-black en el tipi. Si Neo exige el verde `primary` en el trazo, requiere variante inline o `mask` (modifica el activo) y debe ser decisión de Neo en `Q16-03`. Registrar en el acta de T2271 la consecuencia: el trazo no seguirá el token de color.

### H-16-02 — MEDIA — Contraste no textual del punto naranja y del extremo amarillo de la llama (NFR-016-001, WCAG 1.4.11)
`#F26B1D` roza 3:1 sobre blanco (3.05) y falla sobre crema (2.49); `#FFC93C` da 1.54 sobre blanco. Como el SVG no se modifica, el contraste no se arregla en el archivo. Mitigación de T2271: el estado no puede depender solo del color (doble codificación): conservar la insignia numérica (texto) como señal primaria, definir un fondo de botón con contraste ≥ 3:1 para el punto (blanco/`bg-white`, nunca sobre `bg-accent`/crema), y declarar que la llama amarilla es decorativa (la forma rellena + el punto + número portan el estado). T2277 debe medir el fondo real renderizado (el marco usa `bg-white/90` y `sm:bg-white/70` con blur sobre el fondo de página: el fondo efectivo varía).

### H-16-03 — MEDIA — "Tema oscuro" sin respaldo en el producto (Dead scope)
`spec.md` (NFR-016-001, "claro y oscuro") y T2271 piden diseñar tema oscuro. El repo no tiene `darkMode`, ni clases `dark:`, ni `prefers-color-scheme` en la UI (solo los favicons `favicon-dark.svg`). Diseñarlo violaría el guardarraíl de Sati (nada que no exista) y fabricaría alcance. Recomendación: Architect reemplaza por "tema único claro; verificar que el SVG con `currentColor` no queda invisible si se introduce un tema oscuro" o lo mueve a deuda. No bloquea.

### H-16-04 — MEDIA — Afirmación factual errónea sobre el menú en 320 px (REQ-SOL16-001, T2212)
El spec dice que en 320 px el ítem "Solicitudes" va "dentro del menú ya existente". `AppShell.tsx` no tiene menú colapsable: `<nav aria-label="Principal" className="flex flex-wrap gap-1">` con cuatro enlaces que envuelven (docstring: "en < 768 px la navegación va en el flujo superior"). Añadir un quinto enlace + botón de notificaciones + chip + "Cerrar sesión" aumenta el desbordamiento vertical en 320 px. T2210 debe decidir explícitamente: quinto enlace en el flujo `flex-wrap`, o agrupar. Corregir la frase en spec/plan (Architect, Caso B). El riesgo ya está listado en plan §riesgos ("AppShell denso en 320 px").

### H-16-05 — MEDIA — Doble insignia y semántica de "pendientes" (Q16-11 = A)
"Tipis" ya porta insignia ámbar de invitaciones pendientes (`data-pending-invitations`, `bg-amber-300`) y de conteo de hogares. Q16-11 A añade una tercera insignia ("Solicitudes") y el centro suma otra (campana/Tipi). Riesgo de ruido y de contar lo mismo en tres sitios (las invitaciones de Tipi pasan a `/solicitudes#tipi`). T2210 debe fijar: fuente única del conteo, qué hace la insignia de Tipis tras el cambio, y que cada insignia tenga texto `sr-only` y no se anuncie en `aria-live`. Sin definir esto hay UI duplicada.

### H-16-06 — MEDIA — Cierre del panel vs `INV-AUTH2-002` (sin listeners `focus`)
REQ-NOT16-007: el panel "no atrapa el foco", cierra con `Escape`, clic fuera o activar ítem. Cerrar al perder el foco por teclado (Tab fuera) requeriría `focusout`, que el invariante podría prohibir. Si no se cierra, el panel queda abierto tras tabular fuera (aceptable en patrón disclosure, WCAG 2.1.1/2.4.3 ok) pero hay que decidirlo. T2271 debe declarar: sin cierre por `focusout`; el cierre es solo `Escape`/clic fuera (`pointerdown` en `document`, permitido)/ítem; y T2272 debe probar que el foco inicial queda en el botón (no se mueve al abrir) o en el primer ítem, a elección documentada. Además, definir que `Escape` no cierre diálogos superiores (ya en T2272.2).

### H-16-07 — MEDIA — Tamaño de objetivo: piso 24×24 insuficiente frente al estándar del proyecto
Spec/T2277 verifican ≥ 24×24 (WCAG 2.2 SC 2.5.8, mínimo AA). El producto usa `min-h-12` (48 px) en enlaces de nav, botones y campos, y el guardarraíl de Sati exige ≥ 48×48 en móvil. T2271/T2250 deben fijar 48×48 para el botón del centro, "Ver más", "Marcar todo como leído", ítems del panel e interruptores; T2277 debe comprobar ≥ 44 como umbral de prueba (24 como piso AA documentado). Un botón de 24 px con icono de 24 px sería regresión respecto a `AppShell`.

### H-16-08 — MEDIA — Panel a 320 px: reflow y desbordamiento (WCAG 1.4.10, 2.4.11)
No hay especificación de ancho/alto del panel. Requisitos para T2271: a 320 px el panel ocupa el ancho disponible menos los gutters (`px-4` del marco), sin scroll horizontal; alto máximo con scroll interno (`max-h` + `overflow-y-auto`) y cabecera/pie ("Marcar todo como leído", "Ver más") alcanzables; textos largos (nombre de mascota, "María (enlace temporal) registró Amoxicilina 250 mg de Luna — 08:05") con `break-words`, máx. ~70 caracteres/línea en 1280; foco no oculto por el encabezado fijo (2.4.11; el marco no es sticky hoy, mantenerlo así). Probar zoom 200 % y espaciado de texto.

### H-16-09 — BAJA — Región `aria-live` y estado de carga/errores del panel (4.1.3)
REQ-NOT16-008 cubre el anuncio del conteo. Falta definir: región única, `polite`, montada vacía antes de la primera carga (no anunciar en carga inicial, ya indicado); anunciar "N notificaciones sin leer" solo cuando el conteo sube; no anunciar el sondeo de 60 s sin cambios; error de red del resumen sin vaciar la insignia previa; estado "cargando" del panel con `aria-busy`. Añadir a T2271.

### H-16-10 — BAJA — Etiqueta de respaldo si falla el SVG (EDGE-016-022)
Con `<img>` el fallo se detecta con `onError`; el botón debe mostrar un texto visible corto ("Avisos") o iniciales, no solo `alt`. Aclarar que el nombre accesible ya vive en el `<button>` ("Notificaciones, N sin leer") y que el SVG interno es `aria-hidden` (ADR-016-10 ya lo dice; evita doble lectura del `aria-label` embebido).

### H-16-11 — BAJA — `prefers-reduced-motion` sin movimiento definido
No hay animaciones especificadas. Guardarraíl: sin animación del icono/insignia (nada pulsante); transiciones del panel ≤ 150 ms y anuladas con `prefers-reduced-motion: reduce`. T2271 debe afirmarlo en lugar de "respetar" algo inexistente. Sin esto el criterio no es verificable.

### H-16-12 — BAJA — Preferencias (T2250): detalles verificables
Bien planteado (interruptores con nombre, estado anunciado, error sin pérdida, Acción requerida fija). Precisar en T2250: (a) *Acción requerida* como texto/estado "Siempre activa" con `aria-describedby`, no como interruptor `disabled` ilegible (los `disabled` quedan exentos de contraste pero el usuario pierde la explicación); (b) `role="switch"` con `aria-checked` o `checkbox` nativo (preferible, teclado y lector sin JS extra); (c) guardado optimista con rollback y mensaje `role="status"` ("No se pudo guardar. Tu ajuste anterior sigue activo."); (d) descripción de cada categoría en lenguaje no técnico, sin códigos `CARE_*`; (e) cada interruptor ≥ 48 px de alto.

### H-16-13 — BAJA — Solicitudes (T2210): contenido y privacidad en pantalla
Verificar en el diseño: anclas con `scroll-margin` y foco programático al `<h2>` del grupo (tabindex=-1), orden de lectura = orden visual, estados vacío accionables ("No tienes solicitudes pendientes", sin culpar al usuario), acciones destructivas (rechazar/cancelar) con nombre accesible que incluya la mascota ("Rechazar solicitud de propiedad de Luna"), y sin microchip completo ni identidad de la contraparte en disputas (ya en T2211.4). No introducir controles ausentes en 012/008.

### H-16-14 — INFO — Incoherencia de numeración de tareas `[LOCAL]` del Bloque E
`tasks.md` línea de reglas lista `T2256` como LOCAL del bloque E y T2255 dice "antes de compuertas y T2256"; el plan lista `T2255`; y T2256 es otra tarea. Además no existe `T2278` en el Bloque F (rango T2270..T2279 con hueco). Pedir al Architect que normalice (BAJA/INFO, no repetir ronda de Oracle por esto, CLAUDE.md §7.3).

### H-16-15 — INFO — Zip sin versionar y decisión de Neo
`tipi-notificacion-final.zip` sigue sin versionar; el bloque F depende de T2270 (Neo). Verificado que los dos archivos existen y son seguros; la confirmación de que son los aprobados sigue siendo de Neo (Nivel 2). Recomendación: tras copiar los SVG a `public/brand/` (T2273), descartar el zip del árbol de trabajo, o añadirlo a `.gitignore`, para no versionar un binario duplicado.

## 3. Resumen de severidades
CRIT 0 · ALTA 0 · MEDIA 8 (H-16-01..08) · BAJA 5 (H-16-09..13) · INFO 2 (H-16-14, 15).

## 4. Condiciones para iniciar bloques
- Bloque A (T2210): resolver H-16-04 y H-16-05 en el diseño; sin bloqueo.
- Bloque E (T2250): incorporar H-16-07 y H-16-12; sin bloqueo.
- Bloque F (T2271): requiere T2270 de Neo; el acta debe cerrar H-16-01, 02, 03, 06, 07, 08 antes de las pruebas rojas T2272.

## 5. Límites
Dictamen sin cambios en specs, sin copia de SVG, sin commit. Pendiente por la crew: persistir esta entrada en `claude/log-sati.md` y `claude/registro-proceso-argos.md` (no escritas por mandato "solo dictamen"; lo registra quien despacha).
