# Informe Mifune T3675 — auditoría de simplicidad del carné digital (Bloque H, feature 023, GH #103)

- Fecha: 2026-12-11
- Rama: `023-invitaciones-carne-novedades`
- Alcance: commits `408bfd2`, `fcd10b2`, `6384e96`
  - `src/presentation/web/pet-card-view.ts` (T3672)
  - `src/presentation/web/pet-card-render.ts` (T3672)
  - `src/presentation/web/emergency-view.ts` (T3672, solo `parseQrModules`)
  - `src/presentation/web/components/PetCardDownload.tsx` (T3673)
  - `src/presentation/web/components/PetDashboard.tsx` (T3673, `cardSlot`)
  - `src/presentation/web/components/EmergencyCard.tsx` (T3673, `issuedSlot`)
  - `src/presentation/web/pages/PetsPage.tsx` (T3673, montaje)
  - `tests/unit/presentation/t3674-carne-{vista,render,ficha}-023.spec.ts` (T3674)
- Método: lectura del diff y de los archivos, búsqueda de usos de cada export, comprobación de dependencias. No se ejecutaron tests ni gates. No se editó código, contratos, `src/generated/**`, `tasks.md` ni `[x]`.

## Veredicto

APTO CON AJUSTES MENORES. No hay CRIT ni ALTA. El PDF está diferido correctamente y el carné es solo cliente. Hay una decisión de producto a confirmar (M-1) y varias simplificaciones de bajo coste.

## Verificación de la decisión PDF (NFR-023-003, D23-13)

- Cumple. No hay código PDF en el alcance. `git diff 408bfd2^..6384e96 -- package.json package-lock.json` está vacío. Ninguna dependencia nueva.
- El PNG se genera en cliente con canvas 2D, como fija D23-13 (opción A) y R-H7 en `research.md`. Web Share comparte el PNG y la descarga de respaldo existe.
- Las únicas menciones de `application/pdf` en `src/` están en `src/generated/v41` y `v46` (contrato de medios preexistente, sin relación con el carné).
- Protecciones de QR-1 y de datos verificadas: el QR solo llega desde `issuedSlot` tras emitir, nunca en fallecida, sin teléfono ni datos del dueño. No se añaden rutas ni tokens.

## Hallazgos

### MEDIA

**M-1. Dos carnés a la vez tras activar, con nota contradictoria.**
- `PetDashboard.tsx:384` pinta `{cardSlot}` dentro del bloque `!consulting`, antes de la lista de pestañas. Es decir, el carné sin QR aparece sobre todas las pestañas.
- `EmergencyCard.tsx` (`issuedSlot`) monta una segunda instancia `PetCardDownload` con QR dentro de la pestaña «QR» tras emitir.
- Resultado: tras activar, la pestaña QR muestra dos carnés con dos cargas de foto y dos renders PNG. El de arriba sigue mostrando «El código QR se incluye al activar o regenerar la tarjeta de emergencia», aunque la tarjeta ya está activada.
- Recomendación: dejar una sola instancia. Elevar el SVG emitido a `PetsPage` (callback `onIssued` desde `EmergencyCardPanel`) y pasarlo a la única `cardSlot`. Así se eliminan `issuedSlot`, el cambio en el tipo de `EmergencyCardPanel` y las dos `key` sueltas. Alternativa: mover el carné solo a la pestaña QR. Antes de decidir, confirmar con `/sati` que el sitio bajo el hero está aprobado en el prototipo T3671. Si no lo está, la alternativa es más simple.

### BAJA

**B-1. Exports sin consumidores.** En `pet-card-view.ts` solo se usan dentro del propio archivo: `formatCardDate`, `formatCardAge`, `formatChip`, `cardFileName`, `nameFontPx`. Ningún test ni módulo los importa. Recomendación: quitar el `export` (o no exportarlos). `wrapText` sí debe quedar exportado porque lo prueba `t3674-carne-render`.

**B-2. Tres copias del mismo paso base64 → bytes → Blob.**
- `pet-card-render.ts` `dataUrlToBytes` (líneas 258-269).
- `emergency-view.ts` `svgToPngBlob` (líneas 152-156) y `pngDownloadBlob` (líneas 174-178).
- Recomendación: un único helper en `emergency-view.ts` (`pngDataUrlToBlob(dataUrl): Blob | null`) que usen las tres. Es un cambio de bajo riesgo y lo cubren los tests existentes.

**B-3. Código de producción sin uso (preexistente, fuera de Bloque H).** `svgToPngBlob` en `emergency-view.ts` solo lo referencia `tests/unit/presentation/qr-a6-print-012.spec.ts`. Recomendación: revisar en el próximo bloque que toque `emergency-view.ts` si se puede retirar junto con su prueba. No es responsabilidad de T3675.

**B-4. Keys sin efecto en slots.** `PetsPage.tsx` pasa `key={`card-${id}`}` y `key={`card-qr-${id}`}` a elementos que se pintan directamente en una prop (`cardSlot`, `issuedSlot`), no en una lista. La `key` no hace nada. Retirarlas (se hace en el ajuste de M-1).

**B-5. Montaje ilegible.** `PetsPage.tsx:576-579` usa un spread condicional dentro de JSX con comentario largo en la misma línea. Recomendación: una constante local encima del JSX, por ejemplo `const cardSlot = consult === undefined && dashboard.myRole !== 'READER' ? <PetCardDownload profile={...} age={...} /> : undefined;`, y pasarla como `cardSlot={cardSlot}`.

**B-6. Vista previa que parpadea.** En `PetCardDownload.tsx:78`, cada cambio de interruptor ejecuta `setPng(null)`, así que la vista previa desaparece y vuelve a «Preparando imagen…» en cada cambio. Además el efecto depende de `profile` por identidad de objeto, así que una recarga del dashboard con objeto nuevo repinta el PNG aunque los datos no cambien. Recomendación: no vaciar el PNG anterior mientras se genera el nuevo, y usar como dependencia una firma estable (por ejemplo `JSON.stringify` del modelo sin el SVG) en lugar de la identidad del objeto.

**B-7. Dependencia de la vista pura hacia un módulo de interfaz.** `pet-card-view.ts` importa `parseQrModules` desde `emergency-view.ts`, que importa tipos de `emergency-api.ts` y funciones de DOM. El encabezado dice «sin DOM», y el import lo contradice en sentido estricto. Recomendación opcional: mover `parseQrModules` e `isSafeQrSvg` a un módulo puro (por ejemplo `qr-modules.ts`). Sin urgencia.

**B-8. Pruebas de montaje por regex sobre el código fuente.** `t3674-carne-ficha-023.spec.ts:59-77` comprueba el montaje leyendo `PetsPage.tsx` y buscando patrones de texto. Se rompe ante cualquier refactor sin cambio de comportamiento y pasa aunque el componente no se renderice. La prueba de «contratos no cambian» busca la cadena `token` en el código. Recomendación: sustituir la parte de montaje por un render de `PetDashboard` con `cardSlot` (ya hay ejemplos de render en `tests/unit/presentation/`). No bloquea.

**B-9. Dependencias del efecto de foto.** `PetCardDownload.tsx:57-67` usa `eslint-disable` para ignorar `focus` (objeto nuevo en cada render). Recomendación: derivar una clave de texto con `focus` y depender de ella, sin desactivar la regla.

### INFO (sin acción)

- **I-1.** El modelo en tres capas (`PetCardInput` → `PetCardModel` → `drawPetCard`) con puente `petCardInputFromProfile` es más de lo mínimo para un solo consumidor. Se mantiene porque REQ-CAR23-004 exige independencia de la ficha para la Feature 025. No simplificar.
- **I-2.** `drawPetCard` ocupa unas 150 líneas en una función. Aceptable para un dibujo lineal en canvas. Dividir solo si se toca de nuevo.
- **I-3.** La rama `typeof Path2D === 'function'` omite el símbolo sin aviso. En navegadores objetivo siempre existe. Se puede dejar.
- **I-4.** La ruta `toDataURL` → `atob` → `Blob` da una conversión doble. Es la ruta que fija la lección 2026-11-28 y `t3674-carne-render` la exige (sin `toBlob`). No cambiar.
- **I-5.** Cumplimiento de lecciones: QR con `fillRect`, sin `new Image()` para el SVG, descargas con `downloadBlobAs`, sin `api = create*Api()` por defecto. Todo correcto.

## Recomendaciones concretas (orden sugerido para `/keymaker`)

1. M-1: decidir con `/sati` y Neo el sitio del carné tras activar. Después dejar una sola instancia (elevar el SVG a `PetsPage`) y retirar `issuedSlot` y las `key`.
2. B-1 y B-4 y B-5: limpieza directa en `pet-card-view.ts` y `PetsPage.tsx`.
3. B-2: helper único PNG data URL → Blob.
4. B-6 y B-8: cuando se toque el componente o se reescriba la prueba de montaje.
5. B-3 y B-7: fuera del alcance de T3675. Anotar como deuda.

## Notas de proceso

- Este informe no marca T3675 como `[x]`. Sin push. El cierre del bloque lo decide Neo.
- Los hallazgos M-1 y B-6 cambian comportamiento visible. Deben pasar por `/oracle` antes de cerrar T3677.
