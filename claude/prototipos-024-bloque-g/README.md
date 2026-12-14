# T4034 [DESIGN] — Componente único de ayuda (Feature 024, Bloque G)

Estado: **prototipo, pendiente de aprobación de Neo** (no APPROVED, no `[x]`). Sin JS. No toca `src/` ni tests.
Cubre REQ-UXC24-005..010 (y, como referencia visual, 002..004). Textos literales de spec.md Anexos 1..5.

- `index.html`: la misma página a 320, 1024 y 1280 px (iframes de ancho fijo).
- `ayuda.html`: las 5 secciones (Cuidador, Compartir, Propietarios, Registro, QR) con el mismo componente `.ayuda-guia`, más los textos de campo (fecha de nacimiento, tarifa en USD, correo sin «Cualquier dominio sirve.»).
- `base.css`: tokens de ARGOS; componente al final. `captura-ayuda-{320,1024,1280}.png`: evidencia.

## Verificación WCAG AA / táctil
- Contrastes: texto #14231F sobre #F1F6F2 = 14.9:1; títulos #1F3D36 = 10.8:1; texto secundario #475569 sobre blanco = 7.6:1. Borde izquierdo de 6 px en #1F3D36 (11.8:1) identifica el bloque; el borde fino verde claro es solo decorativo.
- Objetivos táctiles de 44 px mínimo en pestañas y botones; texto 16 px; reflujo sin scroll horizontal a 320 px; foco visible con anillo terracota.
- Estructura: `<section aria-labelledby>` con `<h3>`; icono `?` con `aria-hidden`; la lista QR es `<ol>` real (la numeración visual es CSS sobre una lista ordenada, se anuncia como lista de 3).
- Sin micro-USD en la UI: la tarifa se muestra en USD. Sin fondo crema nuevo (coherente con el Bloque H).
- «tu recibirás» se conserva literal sin tilde (Anexo 5).

## Puntos de decisión para Neo (aprobar o corregir)
a. **Formato único**: tarjeta fija, siempre visible, con icono `?`, título y texto (no desplegable). ¿Aprobado, o prefieres colapsable «Ver ayuda»?
b. **Color**: fondo verde muy claro #F1F6F2 con borde izquierdo verde bosque; sin crema. ¿Aprobado?
c. **Títulos**: Anexos 1 y 2 traen título («Para qué sirve el Modo cuidador», «Para qué sirve compartir con tu veterinario»). Propuestos para los demás: «Propietarios de tu mascota», «Registro», «Para qué sirve el QR». ¿Los aceptas o dictas otros?
d. **Propietarios**: se muestran las 5 acciones críticas como lista con viñetas en lugar de una frase corrida (mismo texto, más legible a 320 px). ¿Viñetas o párrafo literal?
e. **QR**: lista numerada 1..3 con círculos numerados (CSS sobre `<ol>`). ¿Aprobado?
f. **«tu recibirás»**: se deja sin tilde por ser literal de la spec. Recomiendo corregir a «tú recibirás» (es un error ortográfico visible al usuario). ¿Mantener o corregir?
g. **Tono**: se mantiene tuteo y frases de la spec sin cambios; sin términos técnicos. ¿Algún ajuste?
h. **Ancho de línea**: texto limitado a 65 caracteres también a 1280 px (la tarjeta no ocupa todo el ancho útil). ¿Aprobado o que ocupe todo el ancho?
i. **Posición**: la ayuda va arriba de cada sección, antes del contenido. ¿Arriba o al pie?
j. **Icono**: «?» en círculo, decorativo. ¿Prefieres un icono distinto (p. ej. «i»)?
k. **Fecha de nacimiento** (REQ-UXC24-003): etiqueta «Fecha de nacimiento», ayuda «No se muestra a nadie. Debes tener 18 años o más.» a 14 px bajo el campo, enlazada con `aria-describedby`. ¿Aprobado?
l. **Correo** (REQ-UXC24-002): sin ayuda de dominio, el campo solo lleva la etiqueta. ¿Aprobado?
m. **Tarifa** (REQ-UXC24-004): «Tarifa de entrada (USD por millón de tokens)» con ayuda «Se muestra en dólares…». El texto de la ayuda es propuesta mía, no de la spec. ¿Aprobado o lo quitas?
n. **«Foto del Hogar»** (REQ-UXC24-001): fuera del alcance de este prototipo (es un ajuste de ancho/flujo del contenedor, sin diseño nuevo); se resuelve en implementación y se verifica a 320/1024/1280 px. ¿De acuerdo?
