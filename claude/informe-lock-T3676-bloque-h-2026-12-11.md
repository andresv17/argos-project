# Informe /lock — T3676 [AUDIT] casos límite del carné digital (feature 023, Bloque H)

- **Fecha:** 2026-12-11
- **Tarea:** T3676 [AUDIT] [GH:#103] (Dep: T3674). Agente: `/lock`. **No marca `[x]`.**
- **Alcance:** commits `408bfd2` (T3672 `pet-card-view.ts` y `pet-card-render.ts`), `fcd10b2` (T3673 `PetCardDownload.tsx`, cableado en `PetsPage.tsx`, `PetDashboard.tsx`, `EmergencyCard.tsx`, `emergency-view.ts`) y `6384e96` (T3674 suites `t3674-carne-*`).
- **Referencias:** `spec.md` REQ-CAR23-001..005 (líneas 214-218) y EDGE-023-010 (línea 272); `research.md` opción QR-1 y D-H-01..05 (líneas 499-515); `tasks.md` T3676 (línea 268).
- **Modo:** solo lectura. Sin cambios en `src/`, `tests/`, contratos ni `src/generated/**`. Sin suites ni gates. Sin push.

## Resumen

| Nivel | Cantidad |
|---|---|
| CRIT | 0 |
| ALTA | 0 |
| MEDIA | 4 |
| BAJA | 5 |
| INFO | 9 |

Veredicto: **CUMPLE CON RESERVAS.** Los casos límite pedidos (sin foto, sin microchip, sin QR, mascota fallecida, fallo de canvas, Web Share cancelado o ausente, reentrada de descarga) tienen tratamiento en código y, en su mayoría, prueba. Quedan cuatro puntos que necesitan decisión de Neo o corrección de `/keymaker` antes de cerrar el bloque (M-01..M-04).

## Hallazgos MEDIA

**M-01 · Foto perdida por red o red colgada: el PNG sale sin foto y sin aviso.**
- `src/presentation/web/pet-card-render.ts:296-307`: `loadPetCardPhoto` captura cualquier fallo (`catch` → `null`) y el `fetch` no tiene `AbortSignal` ni tiempo límite. Una red caída pinta la inicial; una red colgada deja el carné en «Preparando» sin salida.
- `src/presentation/web/components/PetCardDownload.tsx:57-67`: el resultado `null` se guarda como `photo.asset = null` con la clave `photoKey`, así que queda fijado.
- `PetCardDownload.tsx:80` y `:131-137`: «Reintentar» solo vuelve a renderizar con el `photo.asset` ya fijado; no vuelve a pedir la foto. Tras recuperar la red, la única salida es recargar la página.
- Contra: REQ-CAR23-001 (foto o avatar) y el espíritu de EDGE-023-010, cuyo caso «sin foto» es mascota sin avatar, no fallo transitorio. Un carné compartible sin foto por un fallo de red no se distingue de uno sin foto.
- Propuesta para `/keymaker`: tiempo límite en la carga de la foto, distinguir «sin avatar» de «fallo de carga», y que «Reintentar» vuelva a pedir la foto.

**M-02 · QR en un PNG ya descargado o compartido que queda obsoleto al desactivar la tarjeta.**
- `src/presentation/web/pet-card-view.ts:34` y `PetCardDownload.tsx:5-6`: el QR se incrusta en el PNG en el momento de la activación (QR-1). Si después se desactiva la tarjeta de emergencia, el PNG guardado o compartido conserva un QR que ya no lleva a nada, y el carné no avisa de ello.
- REQ-CAR23-003 (`spec.md:216`) solo dice cuándo aparece el QR, no qué pasa cuando deja de estar activo. La opción QR-1 (`research.md:499`) tampoco lo cubre.
- Decisión para Neo: aviso en el carné, caducidad visible, o aceptarlo como efecto conocido y documentarlo en la ficha.

**M-03 · Nombre muy largo: no hay tope vertical y las filas y el QR se solapan.**
- `src/presentation/web/pet-card-render.ts:164-170`: el nombre se pinta con todas sus líneas sin límite de altura. `nameFontPx` (`pet-card-view.ts:99-101`) fija 53 px a partir de 29 caracteres, y el ancho de texto es de unos 600 px (`pet-card-render.ts:160-161`). Calculado: a partir de unas 9 líneas, es decir unos 170 caracteres, las filas (`:186-198`) tocan la caja del QR (`:211-216`); con 10 o más líneas el nombre entra en la caja.
- La prueba `t3674-carne-render-023.spec.ts:62-70` solo cubre un nombre de 35 caracteres y no comprueba la altura.
- Condición: si la API admite nombres de más de unos 170 caracteres, esto sube a ALTA. No localicé el límite de longitud del nombre en esta lectura (`src/domain/pet` no lo muestra); queda por verificar.
- Propuesta: reducir el tamaño por tramos según el número de líneas, o truncar con tope de líneas y avisar, y añadir la prueba de altura.

**M-04 · Descarga excluye a READER: trazabilidad con REQ-CAR23-005 y D-H-02.**
- `src/presentation/web/pages/PetsPage.tsx:576`: `consult === undefined && dashboard.myRole !== 'READER'`. El código excluye a READER.
- REQ-CAR23-005 (`spec.md:218`) dice «accesible por quien ve la mascota». D-H-02 (`research.md:512`) propone «todos los que ven la ficha». No encontré en `research.md` ni `spec.md` una decisión registrada de Neo que excluya a READER.
- El código y la prueba `t3674-carne-ficha-023.spec.ts:62` coinciden entre sí, pero no con el texto de la spec.
- Decisión para Neo: confirmar la exclusión de READER y registrarla en la spec, o retirarla.

## Hallazgos BAJA

**B-01 · Web Share sin guardia de reentrada.** `PetCardDownload.tsx:97-101` y `:139`: el botón solo se deshabilita cuando no hay PNG, no mientras se comparte. Un segundo toque llama a `share` otra vez, el navegador rechaza la segunda llamada, y `sharePetCard` (`pet-card-render.ts:326-327`) la clasifica como `failed`. Resultado: aparece «No pudimos compartir el carné» aunque la primera hoja siga abierta o ya se haya compartido.

**B-02 · Carga de fuentes sin tiempo límite.** `pet-card-render.ts:247-255`: `fonts.load` puede no resolverse nunca. `renderPetCardPng` (`:278-293`) quedaría colgado y la UI en «Preparando» sin error ni reintento. Solo se cubre el rechazo, no el cuelgue.

**B-03 · PNG obsoleto en una ventana de un frame al regenerar el QR.** `PetsPage.tsx:658` usa la clave estable `card-qr-${id}`, así que el componente conserva `png` entre regeneraciones. El efecto de `PetCardDownload.tsx:75-88` limpia `png` solo después del commit. Durante esa ventana, «Descargar» puede bajar el PNG con el QR anterior. No verificado en navegador.

**B-04 · Fecha inválida de calendario aceptada.** `pet-card-view.ts:80` valida día ≤ 31 sin validar el mes real, así que `2023-02-31` sale como «31 feb 2023». Depende de que la validación de `birthDate` aguas arriba lo impida; no revisada en esta auditoría.

**B-05 · Huecos de prueba.** `t3674-carne-*` no cubre: altura del nombre largo (M-03), fallo de red o cuelgue de la foto (M-01), reentrada de «Compartir» (B-01) ni la ventana de regeneración (B-03).

## Hallazgos INFO

- **I-01 Sin microchip, correcto.** La casilla solo aparece si hay chip (`PetCardDownload.tsx:41`, `:120`), el chip exige `includeChip && hasChip` (`pet-card-view.ts:134`, `PetCardDownload.tsx:70`) y el dominio valida 15 dígitos (`src/domain/pet/microchip-patterns.ts:17`). Valor por defecto apagado (D-H-04).
- **I-02 Mascota fallecida, correcto.** `pet-card-view.ts:136` y `:138`: con `memorial` nunca hay QR, aunque llegue `qrSvg`. Etiqueta «En memoria» (`:150`) y «Vivió» en la edad (`:129`). Prueba `t3674-carne-render-023.spec.ts:90` y `t3674-carne-ficha-023.spec.ts:50-52`.
- **I-03 Sin datos de contacto del dueño.** La entrada de `buildPetCardModel` no incluye teléfono ni datos del dueño (`pet-card-view.ts:18-36`). El texto del QR solo usa el nombre o «esta mascota» (`:137-138`). No pude verificar qué codifica el SVG del QR; depende de la API de emergencia y queda fuera del alcance.
- **I-04 Fallo de canvas, correcto.** `renderPetCardPng` devuelve `null` ante cualquier excepción o si no hay contexto 2D (`pet-card-render.ts:284-292`). La UI muestra alerta y «Reintentar» (`PetCardDownload.tsx:131-137`).
- **I-05 Web Share, correcto.** `AbortError` se trata como cancelado (`pet-card-render.ts:327`), con aviso neutro. Sin soporte de archivos, el botón se oculta (`:310-317`) y aparece la nota de descarga manual (`PetCardDownload.tsx:173`).
- **I-06 Nombre raro o vacío, correcto.** Vacío pasa a «Mascota» (`pet-card-view.ts:120`). El texto se pinta con `fillText`, sin HTML. El nombre de archivo se sanea y se corta a 40 caracteres (`:104-115`). La inicial de un carácter combinado inicial puede salir rara (INFO).
- **I-07 Escala del QR.** Si el QR tiene más de 259 módulos, `scale` queda en 1 y el dibujo excede la caja (`pet-card-render.ts:222-223`). Los QR reales tienen entre 25 y 45 módulos.
- **I-08 Modo consulta.** `cardSlot` está gateado (`PetsPage.tsx:576`) y se dibuja dentro del bloque `!consulting` (`PetDashboard.tsx:166`, `:384`). `issuedSlot` no tiene gate propio de consulta; queda cubierto si la pestaña QR no se ofrece en consulta. No verificado.
- **I-09 Permisos reales.** El gate de `PetsPage` es solo de interfaz. El acceso a los datos y a la foto (`avatarImagePath`) lo decide el servidor, fuera del alcance de esta auditoría. Recomendable que `/trinity` confirme que READER no puede leer el avatar por la ruta del proxy.
- **I-10 QR solo para OWNER.** `qrTabPolicy` marca `showCard` solo para OWNER (`src/presentation/web/pet-sections.ts:109-113`). `issued` se limpia al desmontar (`EmergencyCard.tsx:256-258`, `:367`). QR-1 se cumple.
- **I-11 Pureza de `pet-card-view.ts` (REQ-CAR23-004).** Importa `parseQrModules` desde `emergency-view.ts`, que a su vez puede arrastrar código de DOM. Para la reutilización de la Feature 025 convendría mover `parseQrModules` a un módulo puro.
- **I-12 Doble carné.** La ficha muestra un carné sin QR y la pestaña QR muestra otro con QR solo tras emitir. Coherente con QR-1; conviene que la UI lo explique.
- **I-13 Descarga repetida.** «Descargar» no tiene guardia de reentrada, pero repetirla solo genera descargas duplicadas inofensivas.

## Drift frente a la spec

| Referencia | Estado | Nota |
|---|---|---|
| REQ-CAR23-001 (PNG descargable y compartible) | Cumple | `PetCardDownload.tsx`, `pet-card-render.ts`. Ver B-01 y B-02. |
| REQ-CAR23-002 (contenido) | Cumple | Foto o inicial, nombre, especie, raza, edad o nacimiento, sexo, microchip opcional, QR si activo. Ver M-01 y M-03. |
| REQ-CAR23-003 (QR solo con emergencia activa; sin teléfono) | Cumple al emitir; drift en vida del PNG | Ver M-02. |
| REQ-CAR23-004 (función pura reutilizable) | Cumple con reserva | Ver I-11. |
| REQ-CAR23-005 (accesible por quien ve la mascota) | Drift | READER excluido sin decisión registrada. Ver M-04. |
| EDGE-023-010 (nombre largo, sin foto, sin microchip, sin QR) | Cubierto en lo esencial | Falta cobertura de altura (M-03) y de fallo de red (M-01). |

## Casos pedidos sin hallazgo propio

Cubiertos por código y prueba: sin foto (inicial), sin microchip, sin QR (nota `noQrNote`), mascota fallecida (sin QR, marca «En memoria»), fallo de canvas (reintento), Web Share cancelado y no disponible, texto del QR sin teléfono, PNG sin datos del dueño, emisión del QR solo tras activar o regenerar (`issuedSlot`).

## Recomendación

1. Neo decide M-02 (QR obsoleto) y M-04 (READER). Ambos son de producto o Nivel 2 y no los resuelve un agente.
2. `/keymaker` corrige M-01, M-03 y B-01..B-03 con pruebas (`vitest` dirigido, gates de etapa 1). M-03 depende de confirmar el límite de longitud del nombre en la API.
3. `/oracle` valida el bloque H con los cuatro gates (T3677). Este acta es insumo de T3677.
4. `/lock` no marca `[x]` en T3676; el cierre lo decide Neo.

Sin cambios en `src/`, `tests/`, contratos ni `src/generated/**`. Sin `[x]`, sin push, sin terraform ni gcloud.
