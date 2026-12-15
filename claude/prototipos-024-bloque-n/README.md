# T4151 · Bloque N (#182) · Costo mensual estimado por usuario, en `/admin → Parámetros`

Prototipo `/sati`. Estado: pendiente de aprobación de Neo (Nivel 2). No toca `src/` ni tests.
Abrir `index.html` (adaptable, sin iframes). Estados por ancla: `#pendiente` (por defecto) y `#ejemplo`.
Capturas: `captura-{pendiente,ejemplo,editado}-{320,1024,1280}.png`.

## Qué muestra
- Topes editables por rubro (escenas, Asistente IA del dueño, del veterinario, correos) y tarifa de cada uno.
- Desglose por rubro, total mensual por usuario, tope para los usuarios existentes y proyección para *N* (campo del cliente, defecto 100, rango 1..100 000, no se persiste).
- Vista previa: al editar un tope aparece «Vista previa sin guardar» y el total cambia al instante; «Cancelar cambios» vuelve a los vigentes (SC-024-012).
- Todo en USD con coma decimal (formato `usdText`); ningún micro-USD en pantalla.
- Un rubro sin tarifa cuenta 0 y se rotula «Sin tarifa» (EDGE-024-013), nunca `NaN`.

## Pendientes de R-COS24 (marcados en el prototipo, sin inventar cifras)
- Nombre exacto del tope de escenas y del tope de correos: etiqueta «Nombre del tope por confirmar».
- Fórmula de tokens (tokens de entrada medios: ¿parámetro o constante?): etiqueta «Fórmula por confirmar».
- En `#pendiente` todo importe dependiente se muestra «Por confirmar» o «—». En `#ejemplo` hay cifras de MAQUETA (aviso amarillo visible), solo para ver el cálculo; no son tarifas ni topes reales.

## Accesibilidad
Objetivos de 44 px verificados con script (0 controles menores en 320, 1024 y 1280); sin desborde horizontal; etiquetas visibles en cada campo; foco con contorno de 3 px; `aria-live` en total, tope y proyección; el estado «por confirmar» y «sin tarifa» se dice con texto, no solo con color. Contraste de textos y chips a verificar por `/oracle` con herramienta (tintas elegidas para AA).

## Puntos de decisión para Neo
a. Ubicación: tarjeta propia al final de `/admin → Parámetros` (prototipo) o pestaña/sección aparte.
b. Diseño: en 1024 y 1280 topes a la izquierda y resultado a la derecha; en 320 una sola columna con los topes primero. ¿Prefieres el resultado arriba en 320?
c. Resultado fijo (sticky) mientras se editan los topes en pantallas anchas: ¿sí o no?
d. Rótulo «Sin tarifa» para correos con tarifa 0 (defecto de la clave nueva): ¿se queda o se muestra «0,00 USD» sin aviso?
e. Texto de la vista previa («Vista previa sin guardar») y su botón «Cancelar cambios»: ¿el wording es el correcto?
f. Los rubros pendientes de tarifa suman 0 y el total se rotula incompleto («faltan datos por confirmar»): ¿aceptas ese tratamiento mientras T4150 no cierre?
g. Los botones «Guardar topes» / «Cancelar» del prototipo reflejan el flujo existente de Parámetros; ¿se reutiliza el de cada parámetro y no se agrega uno propio al bloque de costo?
h. *N* de la proyección: ¿defecto 100 visible como valor inicial (como está) o vacío con ejemplo?
i. Tope de usuarios existentes: se muestra con el número de cuentas activas leído de `/admin`; ¿se enlaza ese número a la lista de usuarios?
j. Tokens: ¿se muestra como fila informativa («Fórmula por confirmar», como está) o se oculta hasta que T4150 la fije?
k. Importes con 2 a 6 decimales (p. ej. «0,0045 USD») como en el resto de `/admin`; ¿bien así o redondeo fijo a 2 decimales en el total?
l. Aviso de maqueta y chips «Por confirmar» son solo del prototipo y salen en la implementación; ¿confirmas?
m. Orden de los rubros: escenas, dueño, veterinario, correos (el de la spec). ¿Se mantiene?
n. Lenguaje: «Tope mensual», «Cupo mensual», «Cupo diario»; ¿unificar con los rótulos ya usados en Parámetros?
