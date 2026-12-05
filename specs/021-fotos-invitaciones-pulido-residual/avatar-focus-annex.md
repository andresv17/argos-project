# Anexo — Foto de perfil sin recorte forzado (Bloque N, `[GH:#148]` punto 5)

Estado: `APPROVED` (firmado por Neo, Nivel 2, T3090, 2026-12-04). Redactó `/architect` el 2026-12-04. Contratos hermanos (todos `APPROVED`): `contracts/schemas/avatar-focus.schema.json` 0.1.0, `contracts/openapi/avatar-focus.openapi.yaml` 0.1.0, `contracts/errors/avatar-focus.error-catalog.json` 0.1.0. No se edita ningún contrato `APPROVED`/`LOCKED` de 004 ni de 011: este anexo los extiende de forma aditiva. `/architect` no toca `src/`.

## 1. Decisión de Neo y relación con DD-21-01

Decisión firme de Neo (directiva del 2026-12-04, sin preguntas): **la foto NO se recorta al subirla**. Se guarda la imagen completa original, saneada de EXIF como hoy (`sanitizeKeepingOrientation`: lista blanca, sin reencodificar píxeles en el servidor). En el avatar se muestra solo el área elegida mediante un **punto de encuadre** (foco x/y) que fija el usuario, aplicado como `object-fit: cover` con `object-position: x% y%`. Al pulsar el avatar se ve la imagen completa en el visor `image-lightbox.ts`, igual que en el álbum.

Esto **sustituye el default DD-21-01** (mantener 512×512; nota N-21-03, T3062/T3063). Las tareas T3062 y T3063 no se modifican: Neo puede cerrar T3063 citando esta directiva; el trabajo de código vive en el Bloque N (T3090..T3108), con numeración nueva y sin reuso.

## 2. Modelo y contrato (resumen; la fuente es el contrato DRAFT)

- **Foco:** `{x, y}` enteros 0..100 (porcentaje CSS). `null` = centrado 50/50 (**fotos anteriores a 021 y avatares sin foco**: se ven igual que hoy). Siempre las dos coordenadas o ninguna.
- **Entrada:** `PUT /pets/{petId}/avatar` y `PUT /api/account/avatar` aceptan opcionalmente `?focusX=&focusY=` (el cuerpo sigue siendo la imagen cruda, sin multipart). Sin query → foco `NULL` (imagen nueva, encuadre nuevo). Nuevo `PATCH /pets/{petId}/avatar/focus` y `PATCH /api/account/avatar/focus` con cuerpo JSON `{"x":30,"y":70}` para reencuadrar sin volver a subir.
- **`PATCH`:** no sube bytes, **no incrementa `avatarVersion`**, no toca la cola de medios ni el objeto; idempotente; sin avatar → 404 de catálogo (`ERR-MEDIA-NOT-FOUND` mascota, `ERR-PRF11-AVATAR-NOT-FOUND` cuenta). Permisos: `EDIT_PET_BASICS` (mascota) y la propia sesión (cuenta; el id nunca viaja). No consume el límite de 10 subidas/hora.
- **Salida:** `putAvatar`/`patchAvatarFocus` → `{avatarVersion, avatarFocus}`; `getUserAvatarMeta`/`putUserAvatar`/`patchUserAvatarFocus` → `{avatarVersion, avatarFocus}`; `Pet` y `PetSummary` de 004 ganan `avatarFocus` (solo lectura, aditiva, `null` por defecto). Ni el foco ni `avatarVersion` entran en el respaldo (`INV-AVA-001`).
- **Errores nuevos (2):** `ERR-PRF21-AVATAR-FOCUS-INVALID` (422) y `ERR-PRF21-AVATAR-IMAGE-INVALID` (422, avatar de mascota; la cuenta conserva `ERR-PRF11-AVATAR-INVALID-IMAGE`). 413/415 reutilizan los vigentes.
- **Caché:** `GET` de la imagen no cambia (inmutable por `v`). Un cambio de foco con la misma versión no invalida la imagen; los clientes toman el foco del payload (lista/meta), no de la imagen.
- **Vista pública del veterinario (`/api/shared/*`):** **sin cambio de payload** (DD-21-14): la imagen servida es la completa y esa vista la centra 50/50. No se añade ningún campo a un endpoint sin sesión (mínima superficie, `REQ-PRF11-002`).
- **Un solo validador:** la mascota y la cuenta usan la misma función de dominio de imagen completa (hoy la mascota solo valida bytes/firma; la cuenta exige cuadrada). Ninguna exige ya cuadrado.

## 3. Límites nuevos (imagen completa)

Fuente única: `src/domain/media/avatar-full-limits.ts` (nuevo, la capa de aplicación no importa de `infrastructure`, INV-ARCH-004) reexportado por `src/infrastructure/config/app-config.ts` (INV-ARCH-006). **Hoy:** cuenta = cuadrada 64..1024 px y 512 KiB; mascota = 512 KiB sin validar dimensiones.

| Constante | Valor propuesto | Regla / razón |
|---|---|---|
| `AVATAR_FULL_MAX_BYTES` | `2_097_152` (**2 MiB**) | Sobre el cuerpo recibido, antes de decodificar (413) y sobre la salida saneada. 4x el actual: una foto de teléfono reducida a 2048 px de lado mayor en WebP/JPEG calidad 0,85 pesa 0,3–1,2 MiB; deja holgura sin acercarse al tope de 10 MiB de los medios del álbum. `bodyLimit` de ambas rutas = este valor + 1. Con 1 usuario/1 mascota el objeto sigue siendo una sola versión viva (la anterior pasa a la cola), así que el almacenamiento solo crece 4x en el peor caso. |
| `AVATAR_FULL_MIN_SIDE` | `64` px | Ambos lados (se conserva el mínimo de 011): evita imágenes inservibles. |
| `AVATAR_FULL_MAX_SIDE` | `4096` px | Cada lado, **sin exigir cuadrado ni proporción** (dimensiones libres). Más estricto que `MAX_IMAGE_SIDE = 8192`. |
| `AVATAR_FULL_MAX_PIXELS` | `8_388_608` (**8 MP**) | `ancho x alto` ≤ 8 MP en TODAS las cabeceras declaradas (VP8X, VP8/VP8L, todos los SOF de un JPEG, IHDR de PNG). Defensa contra bombas de descompresión: 4096x2048 pasa, 4096x4096 no. |
| `AVATAR_EXPORT_MAX_SIDE` (cliente) | `2048` px | El cliente ya NO recorta: reduce SIN ampliar para que el lado mayor sea ≤ 2048 y reencoda (WebP, o JPEG si el navegador no codifica WebP) con `AVATAR_JPEG_QUALITY` 0,85; si supera 2 MiB baja la calidad a 0,75 → 0,65 → 0,55 y, si aún supera, el lado a 1600 y 1280; si nada cabe, mensaje claro sin subir. Respeta la orientación EXIF al decodificar (`createImageBitmap` con `imageOrientation: 'from-image'`). |
| Subidas de la cuenta | 10 por hora | **Sin cambio** (`USER_AVATAR_PUT_MAX_PER_WINDOW`/`..._WINDOW_MINUTES`). |

Reglas: las constantes antiguas (`USER_AVATAR_MAX_BYTES`, `USER_AVATAR_MIN_SIDE`, `USER_AVATAR_MAX_SIDE`, `AVATAR_MAX_BYTES`) **no se borran** en este bloque (otras superficies y pruebas las citan); `/keymaker` las marca `@deprecated` y las deja sin uso en la validación del avatar. `AVATAR_OUTPUT_SIZE` (512) y el recorte de `avatar-crop.ts` dejan de usarse en el flujo de avatar. Las imágenes ya guardadas (512x512, ≤ 512 KiB) cumplen los límites nuevos y no se migran ni se reprocesan (`INV-021-007`).

**Orden de validación del `PUT`:** CSRF y sesión → permiso → foco (422) → `Content-Length`/conteo (413) → `Content-Type` ∈ {jpeg, png, webp} y firma coincidente (415) → dimensiones de cabecera (422) → saneado por lista blanca → dimensiones y bytes sobre la SALIDA saneada y sobre todas las cabeceras (422). El foco se valida **antes** de leer el cuerpo para no gastar la subida.

## 4. Migración aditiva (siguiente número libre: SQLite `0052`, PostgreSQL `0048`; `0050/0051` y `0046/0047` son de otros bloques de 021)

Aditiva, sin tabla ni puerto nuevo, sin relleno ni reescritura: toda fila existente queda con `NULL`/`NULL` (= centrado 50/50). `CHECK` de par y de rango. Corre en la transacción de `runMigrations`; no edita migraciones anteriores. Las pruebas que fijan la última migración (paridad de esquema, `postgres-pool`, `t1429`) se actualizan en T3096. `/keymaker` escribe los archivos; este anexo no toca `src/`.

`src/infrastructure/persistence/sqlite/migrations/0052_avatar_focus.sql`

```sql
ALTER TABLE pets ADD COLUMN avatar_focus_x INTEGER CHECK (avatar_focus_x IS NULL OR avatar_focus_x BETWEEN 0 AND 100);
ALTER TABLE pets ADD COLUMN avatar_focus_y INTEGER CHECK ((avatar_focus_y IS NULL AND avatar_focus_x IS NULL) OR (avatar_focus_y IS NOT NULL AND avatar_focus_x IS NOT NULL AND avatar_focus_y BETWEEN 0 AND 100));
ALTER TABLE users ADD COLUMN avatar_focus_x INTEGER CHECK (avatar_focus_x IS NULL OR avatar_focus_x BETWEEN 0 AND 100);
ALTER TABLE users ADD COLUMN avatar_focus_y INTEGER CHECK ((avatar_focus_y IS NULL AND avatar_focus_x IS NULL) OR (avatar_focus_y IS NOT NULL AND avatar_focus_x IS NOT NULL AND avatar_focus_y BETWEEN 0 AND 100));
```

`src/infrastructure/persistence/postgres/migrations/0048_avatar_focus.sql` (sin `BEGIN/COMMIT`; convención `NOT VALID` + `VALIDATE` de 0028/0047)

```sql
ALTER TABLE pets ADD COLUMN avatar_focus_x SMALLINT;
ALTER TABLE pets ADD COLUMN avatar_focus_y SMALLINT;
ALTER TABLE pets ADD CONSTRAINT pets_avatar_focus_check CHECK ((avatar_focus_x IS NULL AND avatar_focus_y IS NULL) OR (avatar_focus_x BETWEEN 0 AND 100 AND avatar_focus_y BETWEEN 0 AND 100)) NOT VALID;
ALTER TABLE users ADD COLUMN avatar_focus_x SMALLINT;
ALTER TABLE users ADD COLUMN avatar_focus_y SMALLINT;
ALTER TABLE users ADD CONSTRAINT users_avatar_focus_check CHECK ((avatar_focus_x IS NULL AND avatar_focus_y IS NULL) OR (avatar_focus_x BETWEEN 0 AND 100 AND avatar_focus_y BETWEEN 0 AND 100)) NOT VALID;
ALTER TABLE pets VALIDATE CONSTRAINT pets_avatar_focus_check;
ALTER TABLE users VALIDATE CONSTRAINT users_avatar_focus_check;
```

Reglas de escritura (casos de uso y repositorios): `replaceAvatar` fija el foco recibido o `NULL` en la MISMA transacción que `avatar_version + 1`; `clearAvatar` pone foco `NULL`; `setAvatarFocus` solo actualiza las dos columnas bajo el candado de fila (`SELECT ... FOR UPDATE` en PostgreSQL) y exige `avatar_object_id IS NOT NULL`; la importación de respaldo que recrea la fila de mascota deja el foco `NULL`. Reversibilidad: columnas ignorables por código anterior (aditivas); sin `DROP` en este bloque.

## 5. Presentación (resumen para `/sati` y `/keymaker`)

- **Avatar** (todas las superficies que hoy pintan el avatar de mascota o de cuenta): `<img>` con `object-fit: cover` y `object-position: {x}% {y}%` (50% 50% si `null`). Sin canvas ni `blob:` (CSP de producción).
- **Encuadrador** (sustituye al recortador en `AvatarEditor`/`UserAvatarEditor`): muestra la imagen COMPLETA con una vista previa circular; el usuario mueve el punto de encuadre (arrastre, flechas 5 %, y un control para quien no puede arrastrar) y confirma; sin zoom ni recorte. Solo el eje con desbordamiento tiene efecto visible. Operable con teclado, objetivos de 44 px, texto alternativo y región `role="status"`.
- **Visor:** pulsar el avatar abre `image-lightbox.ts` con la superficie `PET_PROFILE`/`ACCOUNT_PROFILE` ya declarada en `LIGHTBOX_SURFACES`, mostrando la imagen completa (`GET` sin recorte).
- Reencuadrar una foto ya subida usa `PATCH .../focus` (sin subir otra vez).

## 6. Decisiones por defecto del anexo (revisión de Neo en T3090)

| Id | Decisión | Alternativa descartada |
|---|---|---|
| **DD-21-14** | Vista pública del veterinario sin `avatarFocus` (centrada). | Añadir el foco a `/api/shared/*`: amplía un endpoint sin sesión. |
| **DD-21-15** | Foco como porcentaje entero 0..100 (`object-position`), no flotante ni píxeles. | Flotantes: ruido de redondeo y validación más débil. |
| **DD-21-16** | El cliente reduce a ≤ 2048 px y reencoda; el servidor sigue sin reencodificar (decisión 2A de 011). | Reencodificar en servidor: dependencia nueva. |
| **DD-21-17** | Sin límite de proporción: solo mínimo 64 px, máximo 4096 px y 8 MP. | Proporción máxima 5:1: contradice «dimensiones libres». |
| **DD-21-18** | Las constantes antiguas se conservan `@deprecated`; sin borrado en este bloque. | Borrarlas: rompe pruebas y citas de 004/011. |
