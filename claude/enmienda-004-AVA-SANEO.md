# ENM-004-AVA-SANEO — Enmienda MINOR a 004 (DRAFT)

Estado: **APPROVED**. Aceptada por Neo en chat 2026-12-03; **firma formal pendiente de Neo** (Nivel 2). No se editan los contratos 004/011 APPROVED/LOCKED; esta enmienda los modifica solo cuando Neo firme (precedente: `ENM-004-MINOR`). Autor: /architect. Plan base: `claude/architect-020-saneo-guardado-migracion.md`.

## 1. Texto enmendado (solo descripciones; sin cambio de esquema, de OpenAPI estructural ni de códigos)
- **REQ-AVA-002** (antes: «el servidor no procesa imágenes»): el servidor sanea los metadatos de la imagen al guardarla, sin recodificar ni girar píxeles; conserva únicamente la orientación (EXIF 0x0112, valores 1..8) escrita en un bloque mínimo creado desde cero.
- **REQ-AVA-001 / `putAvatar`** (antes: «guarda … con el tipo detectado»): guarda los **bytes saneados**. El `415 ERR-MEDIA-TYPE-NOT-ALLOWED` (ya existente) amplía su causa: no es JPEG/PNG/WebP, o no se puede sanear (ilegible, PNG/WebP animado, firma incoherente).
- WebP: se guarda sin orientación (Q-S3).
- Sin cambio: rutas, cabeceras, `avatarVersion`, 404 uniforme, INV-GCS-002/REQ-GCS-006.

## 2. Alcance Q-S4: tres superficies adicionales (mismo saneador `sanitizeKeepingOrientation`)
| Alcance | Guarda hoy | Se sirve hoy | Cambio |
|---|---|---|---|
| Foto de mascota (base) | `PutAvatarUseCase` (bytes originales) | `GetAvatarUseCase` (URL firmada), `GetSharedPetAvatarUseCase` (`shared-view-use-cases.ts`, `stripImageMetadata`), `GET /emergency/{token}/photo` (`emergency-use-cases.ts`, `stripImageMetadata`) | guardar saneado; los 2 lectores pasan al saneador nuevo |
| Perfil de usuario (011) | `PutUserAvatarUseCase` -> `sanitizeUserAvatar` (`user-avatar-image.ts`) YA sanea con `stripImageMetadata` (pierde orientación) | `GetUserAvatarUseCase`/`GetUserAvatarMetaUseCase` (URL firmada, bytes del bucket) | `sanitizeUserAvatar` pasa a `sanitizeKeepingOrientation`; sin lector que cambiar; migración de lo ya guardado |
| Foto de hogar (escena) | `PutHouseholdPhotoUseCase` (`scene-photo-use-cases.ts`): valida tipo/límites y guarda ORIGINAL | `GetHouseholdPhotoUseCase` (URL firmada directa, sin saneo al leer); además `svc.images.strip` (`scene-composition.ts`) sanea solo la copia enviada al generador | guardar saneado (415 si no saneable); sin lector que cambiar; migración |
| Álbum (`pets/{id}/photos`, tipo PHOTO) | `UploadMediaUseCase` (`media-use-cases.ts`): valida tipo y guarda ORIGINAL | `GetMediaAccessUseCase` (URL firmada directa) | guardar saneado SOLO para `kind` PHOTO (PDF/clínicos intactos); migración |
Lectores a cambiar en total: 2 (avatar compartido y foto QR) más el escritor del perfil. Como el bucket sirve por URL firmada, los bytes en reposo son los servidos: por eso el saneo al guardar y la migración son obligatorios para hogar y álbum. Esquemas OpenAPI y códigos de respuesta: IDÉNTICOS (415 existente; sin código nuevo).

## 3. Migración (Q-S2, Q-S5)
Irreversible y sin copia previa de los originales (decisión de Neo). Archivos ilegibles o animados: se dejan como están y se listan por id (sin valores) para decisión de Neo. Idempotente por punto fijo; reutiliza el flujo INTENT/replace/cola DELETE de cada escritor. Producción solo vía `/link` con autorización de Neo.

## 4. Riesgos aceptados
415 nuevo para imágenes exóticas por API (la UI no se ve afectada); sin reversibilidad; fotos legadas no saneables quedan. Residual: copias en equipos/cachés (RR-04).

Residual de caché (hogar y álbum): las URL firmadas pueden seguir en caché de navegador hasta caducar; no hay invalidación explícita. El impacto se limita a un único usuario adicional (el hermano del titular). Aceptado por Neo el 2026-12-03.

## 5. Firma
Pendiente: `[x] Neo (Nivel 2) firma ENM-004-AVA-SANEO` — fecha: 2026-12-03 (tarea T2900).
