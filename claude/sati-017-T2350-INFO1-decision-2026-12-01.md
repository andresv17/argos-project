# Acta sati 017 — INFO-1: «Reintentar» en filas «No cabe» (Bloque E, T2350/T2354)

Fecha: 2026-12-01 · Rol: sati · Sin cambios en src/tests/spec.

## Decision: A (quitar «Reintentar» de las filas «No cabe»; solo «Quitar»)

Regla de diseno: un reintento solo se ofrece cuando repetirlo puede dar otro resultado sin que la persona haga nada distinto (red, 5xx, 429, almacenamiento). Si el resultado depende de una decision previa de la persona, la accion correcta es esa decision, no un boton que repite el fallo.

### Razones
- Uso: «No cabe: el album solo admite N fotos mas.» es un resultado determinista del cupo calculado. «Reintentar» reenviaria al servidor, que respondera 409 ALBUM-LIMIT y la fila pasaria a FAILED «el album llego a su limite»: dos mensajes distintos para la misma causa y un clic desperdiciado.
- WCAG 3.3.3 (Sugerencia ante errores): el texto dice la causa y el cupo; ofrecer un boton que no puede resolverla contradice la sugerencia. La salida real es quitar la fila (o liberar espacio y volver a elegir la foto).
- WCAG 2.4.6 (Encabezados y etiquetas): «Reintentar {nombre}» promete un resultado distinto que no se cumple; una etiqueta que no describe su efecto real confunde.
- Coherencia: las filas «No se intentó…» por parada de cuota/limite siguen retryables porque su copy ya instruye «Elimina fotos o archivos para liberar espacio» (el camino de recuperacion esta dicho junto al boton) y el cupo puede haber cambiado en el servidor. «No cabe» no trae esa instruccion.
- Consecuencia: «Reintentar las que fallaron (n)» deja de contar estas filas (retryableCount usa `retryable`), lo cual es lo deseado.

### Cambio de implementacion (para keymaker, no ejecutado aqui)
`src/presentation/web/upload-queue.ts:165`: en la fila SKIPPED «No cabe…» poner `retryable: false` (hoy `true`). Sin cambio de copy ni de texto de boton: «Reintentar» permanece intacto en el resto de filas.

### Pruebas
- Aserciones que CAMBIAN: 0. Ninguna prueba de t2351-subida-multiple-* ni t725 afirma `retryable` de una fila «No cabe» (t2351-cola-017:303-317 solo verifica status y detail; :248 y :385 hablan de otras filas).
- Ajuste minimo ADITIVO opcional: en t2351-subida-multiple-cola-017.spec.ts tras la linea 306 agregar `expect(t.row('f4').retryable).toBe(false);` (y en :316 `one.row('f2')`) para blindar la regla.
- Copy de §3.5 (T2350) que enumeraba «No cabe» como retryable queda corregido por esta acta: no retryable (solo «Quitar»).

## Hallazgos
- INFO-1 resuelto (A). Sin nuevos hallazgos. Sin [x], sin push.
