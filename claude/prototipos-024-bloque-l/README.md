# T4120 [DESIGN] — Carné digital nuevo (Feature 024, Bloque L, `[GH:#183]`)

Estado: **prototipo, pendiente de aprobación de Neo** (T4121 [HUM]); no APPROVED, no `[x]`. No toca `src/` ni tests. La carpeta `Carné/` de la carpeta principal se usó solo como referencia y no se sube.

- `index.html`: el mismo prototipo a 320, 1024 y 1280 px (iframes). `card.html`: prototipo a pantalla completa (frente, reverso, interruptores, variantes, resumen en texto). `style.css`: tokens.
- Variantes en `card.html`: completo, sin foto (inicial), sin raza ni sexo, nombre largo (tramos de 023), en memoria; interruptores de microchip (apagado por defecto), fecha de nacimiento y QR. URL de ejemplo: `card.html#v=long&qr=0&birth=0`.
- Capturas: `captura-{completo,largo-sin-qr,memoria,sinfoto-sinqr}-{320,1024,1280}.png` (las que existen).

## De la referencia se toma / se cambia
- **Se toma**: formato tarjeta CR80 (85,6 x 54 mm) con frente y reverso, marco de foto, nombre grande, píldora de especie y raza, celdas 2x2 de datos, línea con degradado bajo la cabecera, cabecera con degradado en el reverso.
- **Se cambia**: paleta de navy/turquesa a la paleta Tipi vigente (midnight `#121623`, forest `#1F3D36`, mint `#DCE8DD`, terracota `#C4552D` solo para acentos y avisos). Sin crema ni clay.
- **No se incluye** (regla 023: el carné no lleva datos del dueño): propietario, teléfono, correo, dirección; tampoco las insignias de Vacunación/Esterilizado/Chip ID (no hay ese dato en `PetCardInput`).

## WCAG AA y táctil (medido)
- Contrastes: nombre `#121623` sobre blanco 18,0:1; etiquetas `#475569` sobre blanco 7,6:1; valores 16,3:1; píldora `#1F3D36` sobre `#DCE8DD` 9,3:1; aviso `#9A3E1E` sobre `#FBEDE6` 6,0:1; cabecera del reverso blanco sobre midnight 18,0:1; borde de interruptor `#64748B` sobre blanco 4,8:1 (mínimo 3:1 para componentes).
- Objetivos táctiles: interruptores, botones y variantes de 48 px de alto (verificado con script a 320, 1024 y 1280: 0 elementos bajo 44 px). Sin scroll horizontal a 320 px.
- Foco visible (anillo terracota de 3 px), interruptores con `role="switch"`, aviso con `role="note"`, mensajes con `aria-live`, enlace «Saltar al carné».
- El carné es una imagen: lleva texto alternativo y, bajo él, la lista «Datos del carné en texto». Con el QR de ejemplo no escaneable (el prototipo no trae librería de QR); el real mantiene QR negro sobre blanco con zona de silencio de 4 módulos, módulos nítidos (`crispEdges`) y un lado de 36 % del ancho (unos 390 px en un PNG de 1080).
- Limitación honesta: a 320 px el carné se ve pequeño (la letra de etiquetas queda en unos 6 px dentro de la imagen); por eso existe el resumen en texto y el PNG descargado sí sale legible (1011 px de ancho de base a 300 ppp; se sugiere exportar al doble).
- Sin micro-USD (no hay importes en el carné).

## Puntos de decisión para Neo (aprobar o corregir)
a. **Formato**: horizontal CR80 como la referencia (propuesto) frente al vertical 3:4 actual de 023 (1080x1440), que se lee mejor en un teléfono. Recomiendo CR80 si el carné se imprime o se guarda como tarjeta; vertical si se comparte sobre todo por mensajería. ¿Cuál?
b. **Resolución del PNG**: 2022 x 1276 px (CR80 a 600 ppp) en vez de 1080 x 1440. ¿Aprobado?
c. **Paleta**: Tipi (midnight y forest con acento terracota) en lugar del navy/turquesa de la referencia. ¿Aprobado?
d. **Datos del dueño**: no se muestran (regla de privacidad de 023). La referencia los traía; ¿mantener fuera?
e. **Insignias** (Vacunación, Esterilizado, Chip ID): no se muestran porque el carné no recibe ese dato. ¿Las dejamos fuera o abrimos una tarea para sumarlas?
f. **Alertas médicas y alergias**: el reverso de la referencia las tiene; aquí no hay dato ni opción. ¿Fuera de este bloque (otra feature)?
g. **Reverso**: QR grande a la izquierda y texto «Si encuentras a X» a la derecha, cabecera «Ficha de emergencia». ¿Aprobado?
h. **Sin QR (aviso)**: caja punteada y la nota literal de 023 «El código QR se incluye al activar o regenerar la tarjeta de emergencia.» No encontré el texto exacto de `M-02` en la spec ni en el código del carné: ¿es ese o dictas otro?
i. **En memoria**: cabecera «En memoria», «Vivió», reverso «Siempre en nuestro recuerdo» y sin QR. ¿Aprobado el texto?
j. **Sin foto**: inicial grande en verde sobre fondo menta. ¿Aprobado?
k. **Nombre largo**: mismos tramos de 023 (14 y 28 caracteres), nunca se corta. ¿Aprobado?
l. **Fecha de nacimiento**: encendida por defecto; microchip apagado por defecto (como en 023). ¿Se mantiene?
m. **Textos**: «Carné de mascota», «Registro en Tipi», «Ficha de emergencia», «Carné digital», tuteo. ¿Algún ajuste?
n. **Tipografía**: Tipi Display para el nombre y Inter para el resto (la referencia usa Plus Jakarta Sans, no se añade fuente nueva). ¿Aprobado?
