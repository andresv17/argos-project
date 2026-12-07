# T3220 — Inventario foto al crear mascota (#154) — 2026-12-07 (keymaker, solo lectura)

## Hallazgos (archivo:línea)
- `src/presentation/web/components/PetForm.tsx`: modo creación (`profile=null`) muestra solo `TextField` «URL del avatar (opcional)» (l.343) + `AvatarExternalLink` (l.347). `onSubmit(petFormBody(...))` (l.206) devuelve `Promise<void>`; `PetFormBody` es `Record<string,string|number|boolean|null>` (l.22): NO puede transportar un `Blob`/archivo. Cambio necesario: el formulario debe entregar la foto elegida por canal aparte (p. ej. 2.º argumento `onSubmit(body, photo?: Blob)` o prop `onPhotoChange`) sin ensanchar `PetFormBody`.
- `src/presentation/web/pages/PetsPage.tsx` `createPet` (l.332-344): `POST /pets` -> `setMode('VIEW')`, `setActivePetId(pet.id)`, `loadCards(true)`. Aquí va el paso 2 (AD-22-02): tras obtener `pet.id`, `createMediaApi().putAvatar(pet.id, blob)`; si falla, NO relanzar (la mascota ya existe), mostrar `StatusBubble` y dejar el reintento en la ficha (`AvatarEditor` ya montado en modo EDIT, l.567-577).
- Flujo de avatar existente (reutilizable, no duplicar):
  - Recorte/encuadre: `components/AvatarCropper.tsx` -> `AvatarEditorCore` (l.185, estado bitmap/crop, `choose`, `confirm`) + `AvatarCropperView` (presentacional) + `avatar-crop.ts` (`initialCrop`, `cropSquare`, `applyCropKey`, `dragCrop`, `exportAvatar` 512x512 JPEG) y `avatar-framing.ts` (`AVATAR_MAX_UPLOAD_BYTES`=2 MiB, `AVATAR_MIN_SIDE`, `exportFullImage`, foco). `AvatarEditorCore` está acoplado a `upload(blob)` inmediato y a `avatarVersion`; para creación hace falta una variante que, en `confirm`, ENTREGUE el blob en vez de subirlo (extraer/inyectar `upload` como "retener blob"; `AvatarEditorCore` ya inyecta `upload`, por lo que bastaría `upload = (blob)=>{setPending(blob)}`; ojo `onChanged` y textos «Foto actualizada» a ajustar).
  - Subida: `media-api.ts` `putAvatar(petId, blob, focus?)` -> `PUT /pets/{petId}/avatar` (l.123); mensajes de error `mediaProblemMessage(code)`.
  - Servidor (sin cambios): `PutAvatarUseCase` (`src/application/use-cases/avatar-use-cases.ts` l.33) exige `EDIT_PET_BASICS`, `sanitizeAvatarImage` (413/415/422) y guarda solo bytes saneados (saneo EXIF `sanitizeKeepingOrientation`, INV-020-003). Al subir tras crear, REQ-FOT22-002 se cumple por construcción (mismo camino). Creador es OWNER => tiene `EDIT_PET_BASICS`.
- Contrato: `CreatePetInput` ya incluye `avatarUrl` (texto); sin ruta ni contrato nuevos (AD-22-02).

## Orden fijado (AD-22-02)
1. Selector opcional en `PetForm` (retiene blob recortado en memoria; solo creación).
2. `POST /pets` (como hoy; sin foto = idéntico, REQ-FOT22-003).
3. Si hay blob: `PUT /pets/{id}/avatar`. Fallo => mascota permanece, `StatusBubble`, reintento desde ficha (EDGE-022-001).

## Pruebas existentes tocadas
`t530-foco-petform`, `t586-avatar-cropper`, `t2775-avatar-remove-ui` (13 tests verdes en base; `tsc --noEmit` sin errores).

## Dependencia
T3221 [DESIGN] (/sati, aprobación de Neo) sigue abierta: sin prototipo no se escribe T3222 (rojo) ni T3223/T3224. Nota: T3208 figura `[ ]` en tasks.md aunque Bloque A ya corrió; línea base de arriba sirve de evidencia local.
