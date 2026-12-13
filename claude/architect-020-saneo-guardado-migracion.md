# 020 — Saneo de la foto de mascota AL GUARDAR + migración de las existentes (DRAFT)

Fecha: 2026-12-03 · Autor: /architect · Estado: DRAFT (sin [x], sin APPROVED/LOCKED). Decisión de Neo (Nivel 2, pendientes-neo-020): quitar todo el EXIF al guardar salvo la orientación (sin girar píxeles); migrar las ya guardadas; no conservar datos de usuarios.
Alcance: SOLO la foto principal de la mascota (`pets.avatar_object_id`, `pets/{petId}/avatar/{uuid}`). Fuera: álbum (`pets/…/photos`), archivos clínicos, foto de perfil de usuario (011, `users/…/avatar`), foto de hogar (ver §5).

## 1. Cambios de comportamiento y de contrato
1. `PutAvatarUseCase` (`avatar-use-cases.ts`): tras validar tamaño y firma, pasa los bytes por un saneador nuevo `sanitizeKeepingOrientation` y guarda SOLO la salida (el original nunca llega al bucket). Si el saneador no puede (archivo ilegible, PNG/WebP animado, firma incoherente) la subida se RECHAZA con `ERR-MEDIA-TYPE-NOT-ALLOWED` (415, ya existente; sin código nuevo). Hoy esos casos se aceptaban.
2. Todo lector que hoy llama `stripImageMetadata` sobre el avatar (`GetSharedPetAvatarUseCase` 011/T1535 y `GET /emergency/{token}/photo` de 020/T2755) debe pasar al saneador nuevo, o la orientación se perdería en cada lectura aunque se haya guardado. Se mantiene el saneo al leer como defensa en profundidad (falla cerrada, 404 uniforme).
3. `GetAvatarUseCase`, `DeleteAvatarUseCase`, rutas, cabeceras de caché y `avatarVersion` no cambian.
4. Esquemas/OpenAPI: forma de petición y respuesta IDÉNTICAS; no hay campo nuevo.

**Impacto en contratos APPROVED (NO editados; requieren enmienda firmada por Neo):**
- 004 `REQ-AVA-002`: «el servidor no procesa imágenes» queda falso (ahora sanea, sin recodificar píxeles). Enmienda MINOR de texto.
- 004 `REQ-AVA-001` / OpenAPI `putAvatar`: «guarda … con el tipo detectado» pasa a «guarda los bytes saneados»; el 415 amplía su causa (no es JPEG/PNG/WebP, o no es saneable/animada). Enmienda MINOR de descripción; sin cambio de esquema ni de códigos.
- 004 `INV-GCS-002`/`REQ-GCS-006` no cambian (la migración reutiliza la intención previa).
- 011: sin cambio de contrato (solo cambia internamente la lectura del enlace veterinario). La foto de usuario `users/…` no se toca.
- 020 (DRAFT, editable): REQ-QRF20-002/INV-020-003 y el acta T2755a (§4: «no se toca la subida ni se migra») quedan superados por esta decisión; hay que anotar el cambio en spec/tasks de 020.
Propuesta: registrar una enmienda `ENM-004-AVA-SANEO` (MINOR) con firma de Neo, igual que `ENM-004-MINOR` previa.

## 2. Conservar solo la orientación
Regla: se lee la etiqueta Orientation (EXIF 0x0112, tipo SHORT, valor 1..8; cualquier otro valor se trata como ausente) y se descarta TODO lo demás. Se reescribe un bloque mínimo creado desde cero (nunca se copia el original, para no arrastrar bytes ocultos).
- **JPEG**: se recorre APP1 «Exif\0\0» (con los topes ya existentes del recorrido) solo para leer la orientación. Salida: SOI + APP1 de 36 bytes (`Exif\0\0`, cabecera TIFF big-endian `MM\0*`, IFD0 con 1 entrada 0x0112 SHORT=valor, sin siguiente IFD, sin sub-IFD GPS/Exif) + resto de la lista blanca actual (DQT, DHT, SOF, DRI, SOS, EOI, APP14 Adobe). Se descartan APP0 con miniatura, XMP, ICC, comentarios, MakerNote y cola. Píxeles intactos.
- **PNG**: orientación vive en el chunk `eXIf`. Se emite un `eXIf` mínimo (mismo TIFF de 1 entrada) antes de IDAT, con CRC calculado; el resto, lista blanca actual (IHDR, PLTE, tRNS, IDAT, IEND). Se descartan tEXt/iTXt/zTXt/tIME/pHYs y cualquier otro.
- **WebP**: orientación en chunk `EXIF` + bandera en VP8X. Los WebP del recortador de la UI no traen EXIF. Recomendación por defecto: WebP SIN orientación (se descarta todo, como hoy), porque el coste de reconstruir VP8X es mayor que el beneficio (las cámaras entregan JPEG). Si Neo lo quiere, tarea opcional T2909.
- **Otros / ilegibles / animados**: rechazo (§1.1). SVG, GIF, HEIC siguen sin aceptarse por la lista cerrada INV-ARC-001.
- Verificación interna de la salida: reanalizar el resultado con el propio saneador (debe ser un punto fijo: sanear dos veces da los mismos bytes) y comprobar que los bytes de píxeles (scan JPEG, IDAT) son idénticos a los de entrada.
- Prueba clave: archivo con GPS, modelo, fecha, número de serie y orientación 6 -> la salida contiene SOLO la orientación 6 (se busca por patrón de GPS/IFD y por cadenas de marca/serie: ausentes).

## 3. Migración de fotos ya guardadas
Mecanismo: caso de uso interno `SanitizeStoredAvatarUseCase` + script operativo (`scripts/sanitize-pet-avatars.ts`, estilo `restore-share-links.ts`); NO es DDL ni migración de BD (0 columnas).
- **Reutiliza el flujo de PutAvatar** (INTENT -> put -> transacción con candado de mascota -> `replaceAvatar` -> cola DELETE de la clave vieja -> purga inmediata). El original se borra físicamente (bucket sin versionado y `soft_delete 0s`); no queda huérfano (INV-GCS-002). `avatarVersion` +1 (invalida cachés del navegador con la copia vieja).
- **Recorrido en lotes**: `SELECT id, avatar_object_id FROM pets WHERE avatar_object_id IS NOT NULL AND id > :cursor ORDER BY id LIMIT 50`; entre lotes pausa configurable; concurrencia 1-2; sin transacción larga (cada mascota por separado).
- **Idempotencia y marca «saneada»**: no se añade columna ni metadato; la marca es implícita: si `sanitizeKeepingOrientation(bytes)` == bytes (punto fijo) la mascota se SALTA sin escribir. Una segunda pasada no cambia nada. Si Neo prefiere marca explícita, requeriría DDL (se descarta por defecto).
- **Carrera con PUT/DELETE concurrentes**: dentro de la transacción final se compara `avatar_object_id` con el leído; si cambió, se descarta lo subido (cola DELETE) y se cuenta como «omitida por cambio».
- **Reanudación**: el script imprime y acepta `--after <petId>` (último id procesado); como es idempotente, también basta relanzarlo desde el inicio. Corte a medias: la fila INTENT la resuelve el mantenimiento (1 h) y la conciliación diaria.
- **Modo `--dry-run`** (por defecto): lee y calcula, no escribe; informa cuántas necesitarían saneo y cuántas serían rechazadas por ilegibles/animadas. Estas últimas NO se borran: se listan (petId) para decisión de Neo.
- **Registro sin valores**: solo contadores y petId (UUID): `procesadas, ya_saneadas, saneadas, ilegibles, omitidas_por_cambio, errores_de_almacenamiento`; JAMÁS valores EXIF, coordenadas, nombres de archivo ni bytes; los errores van por código (`safeCode`). Sin auditoría de contenido.
- **Reversibilidad: ninguna, por diseño.** Una copia previa del original conservaría el GPS, que es justo lo que Neo no quiere almacenar. Compensación: validar antes de sustituir (§2, punto fijo + píxeles idénticos), dry-run previo, ensayo en entorno de pruebas/staging, y no borrar la clave vieja hasta que la transacción de sustitución confirme (la cola ya lo garantiza).
- **Ejecución en producción**: la lanza `/link` solo con autorización de Neo (Nivel 2); el conteo previo es la consulta de solo lectura `COUNT(*) WHERE avatar_object_id IS NOT NULL`.

## 4. Riesgos
- R1 Fotos legadas ilegibles o animadas: no se pueden sanear; quedan como están hasta decisión (listadas). Mitigación: Q-S2.
- R2 Rechazar en PUT lo que antes se aceptaba (415): un cliente API con imagen exótica falla; la UI (canvas) no. Aceptado, documentado en la enmienda.
- R3 Error de escritura del EXIF mínimo o del CRC PNG: mitigado por prueba de punto fijo y píxeles idénticos y fixtures (JPEG con GPS, orientación 1..8, PNG con eXIf, WebP).
- R4 Sin reversibilidad ni backup: aceptado por decisión de Neo; el ensayo previo es la red.
- R5 Costo: O(bytes) con tope 512 KiB por foto; lotes de 50 con pausa; sin carga relevante.
- R6 Cachés de navegadores/CDN con copia vieja: la versión +1 las invalida; copias en el equipo del miembro (RR-04) son residuales ya aceptados.
- R7 Los respaldos (`pets` exporta sin medios, D-07) no contienen fotos: no hay copia a depurar.

## 5. Tareas propuestas (IDs nuevos; todas [ ], `Linked PR: _pendiente_`; solo gates de etapa §7)
| ID | Agente | Contenido | Gate |
|---|---|---|---|
| T2900 | architect/Neo | Enmienda `ENM-004-AVA-SANEO` (REQ-AVA-001/002, descripción putAvatar) + nota en spec/plan 020; firma de Neo | verify-traceability --feature 020 |
| T2901 | keymaker | `sanitizeKeepingOrientation` en dominio (JPEG APP1 mínimo, PNG eXIf mínimo, WebP sin orientación) + pruebas de fixtures (GPS, serie, modelo, fecha, orientaciones 1..8, punto fijo, píxeles idénticos) | tsc + vitest dirigido + verify-oracles |
| T2902 | keymaker | `PutAvatarUseCase` guarda salida saneada; 415 si no saneable; pruebas SC (original con GPS -> bucket sin GPS) | tsc + vitest dirigido + oracles + traceability |
| T2903 | keymaker | Lectores `GetSharedPetAvatarUseCase` y foto QR (T2755) usan el saneador nuevo; prueba de orientación conservada | ídem |
| T2904 | keymaker | `SanitizeStoredAvatarUseCase` (flujo INTENT/replaceAvatar, punto fijo, carrera) + pruebas | ídem |
| T2905 | keymaker | `scripts/sanitize-pet-avatars.ts` (lotes, `--dry-run`, `--after`, contadores sin valores) + prueba con almacenamiento falso | ídem |
| T2906 | rama + trinity | Revisión de privacidad/seguridad: ausencia de valores en logs, superficie de parseo, DoS por tope | revisión en disco |
| T2907 | oracle | Validación del bloque (cuatro gates de la etapa 1) | los 4 gates |
| T2908 | link | Dry-run y ejecución en producción tras autorización de Neo; acta con contadores | acta en disco |
| T2909 | keymaker (opcional) | Orientación en WebP (VP8X+EXIF) si Neo lo pide | tsc + vitest dirigido |
Dependencias: T2900 -> T2901 -> T2902/T2903/T2904 -> T2905 -> T2906/T2907 -> T2908. No se define `test:gate` completo salvo el cierre ya existente de 020 (T2857).

## 6. Preguntas para Neo
- Q-S1: ¿Aceptas la enmienda MINOR a 004 (REQ-AVA-001/002, el servidor ahora sanea) y que el PUT rechace con 415 lo que no se pueda sanear?
- Q-S2: Las fotos legadas ilegibles/animadas que no se puedan sanear: ¿se dejan como están, o se eliminan?
- Q-S3: WebP sin orientación (por defecto) u orientación también en WebP (T2909)?
- Q-S4: ¿Extender el mismo saneo a la foto de perfil de usuario (011), foto de hogar y álbum? Hoy queda fuera de esta decisión.
- Q-S5: Confirmas que no habrá copia previa de las fotos (irreversible)?

## 7. Decisiones de Neo (chat 2026-12-03) y listado final
Q-S1 sí (enmienda MINOR; 415 si no saneable) · Q-S2 dejar ilegibles/animadas y listarlas · Q-S3 WebP sin orientación (T2909 NO se crea) · Q-S4 sí: también perfil de usuario, foto de hogar y álbum (solo PHOTO) · Q-S5 sí: irreversible, sin copia previa.
Enmienda DRAFT: `claude/enmienda-004-AVA-SANEO.md` (firma formal pendiente de Neo; incluye tabla de dónde se guarda/sirve cada imagen). Hallazgos: perfil ya sanea al guardar pero pierde orientación (cambia `sanitizeUserAvatar`); hogar y álbum guardan el original y se sirven por URL firmada (sin lector que cambiar; basta guardar saneado + migrar); lectores a cambiar: avatar compartido y foto QR.
Tareas en `specs/020-pulido-ux-qr-localizacion/tasks.md` (bloque G, todas `[ ]`): T2900 enmienda+firma · T2901 saneador (+perfil) · T2902 PutAvatar · T2903 lectores · T2904 hogar+álbum · T2905 `SanitizeStoredMediaUseCase` · T2906 script · T2907 auditoría rama/trinity/oracle · T2908 producción (link+Neo). Dependencias: T2900 -> T2901 -> T2902/T2903/T2904 -> T2905 -> T2906 -> T2907 -> T2908; T2850 depende también de T2907. Supersede la numeración §5 (T2904/T2905 originales fusionados en T2905/T2906).
