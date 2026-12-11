# Validación visual Sati — ajuste Bloque E (commit 1609e53), feature 023

Método: app real NO levantada completa; se renderizaron los componentes reales `SceneBlockView` (SceneBlock.tsx) y `PetForm` (PetForm.tsx) con React + Vite en puerto aislado 5291 (arnés en el scratchpad, fuera del repo) y el `styles.css`/Tailwind del proyecto. Playwright MCP a 320, 1024 y 1280 px. No se tocó src/, tests/ ni contratos.
Capturas en `claude/validacion-sati-bloque-e-1609e53/` (`null-*`, `broken-*`, `new-*`, sufijo = ancho).

## 1. Escena sin imagen — PASS
| Caso | Ancho | Resultado |
|---|---|---|
| `imageTag: null` (src null) | 320/1024/1280 | Estado vacío (tipi) visible; 0 `<img>`, 0 `<a download>`, 0 `<figure>`. A 1024/1280 queda en la columna izquierda (448x448, x=33/161) con el texto de estado a la derecha; a 320 se apila arriba. scrollWidth == clientWidth (320/1024/1280). |
| imagen rota (imageTag con 404 -> onError) | 320/1024/1280 | Tras el error se sustituye por el estado vacío; 0 `<img>`, sin ícono roto ni botón de descarga. scrollWidth == clientWidth. |
Archivos: null-320/1024/1280.png, broken-320/1024/1280.png.

## 2. PetForm — DEFECTO (MEDIA, visual)
Archivo: `src/presentation/web/components/PetForm.tsx`, línea ~247 (`<form ... className="grid gap-6 ...">`) con hijos `sm:col-span-2` en las líneas ~402 y ~405 (barra de acciones/pie).
Hallazgo: el `<form>` es una rejilla de 1 columna declarada, pero los hijos directos con `sm:col-span-2` crean una segunda columna implícita (grid-template-columns computado: `495px 422px` a 1024/1280). Los `<section>` fluyen entonces en dos columnas del formulario en lugar de apilarse:
- Título «Nueva mascota» queda solo a la izquierda y «Foto de perfil» a la derecha (arriba a la derecha, 561/689 px).
- «Datos básicos» (izquierda) y «Salud y registro» (derecha) quedan lado a lado; «Hogar» abajo a la izquierda con hueco a la derecha.
- Consecuencia: «Foto de perfil» queda comprimida en ~420 px (selector 205 px + URL 205 px, el texto del selector se recorta, «Sin archivos seleccionados» queda en «S.»), y Esterilizado (x=689, y=386) NO queda frente a Especie (x=423, y=353): están en columnas distintas.
- Dentro de cada sección sí hay alineación por fila (Nombre/Especie y=353; Raza/Fecha y=439; Esterilizado/Estado y=386), y la foto queda a la izquierda con la URL a la derecha dentro de su sección, pero el objetivo «una sección por fila, campos alineados» no se cumple a escritorio.
- Origen: el `sm:grid-cols-2` se quitó del `<form>` en dcc8c2c (ya existía antes de 1609e53); el ajuste 1609e53 (sm:items-start y quitar col-span-2 al selector) es correcto pero no lo corrige. Los tests por render estático no lo detectan.
- 320 px: sin defecto, una columna (new-320.png).
- scrollWidth == clientWidth a 320/1024/1280 (sin desborde horizontal).
Posible corrección (a decidir por /keymaker, no aplicada): añadir `sm:grid-cols-1` (o `grid-cols-1`) al `<form>`, o quitar `sm:col-span-2` de los hijos directos; revalidar a 1024/1280.
Archivos: new-320.png, new-1024.png, new-1280.png.
Nota: un intento de forzar la columna única por estilo en línea se descartó (conflicto con colocaciones implícitas); no es evidencia de la corrección.

## Veredicto
Escena (1): PASS visual. PetForm (2): FAIL visual por rejilla implícita de dos columnas en el form (media). Sin desborde horizontal en ningún ancho.
