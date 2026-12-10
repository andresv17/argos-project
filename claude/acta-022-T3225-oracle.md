# Acta /oracle — Bloque B (#154, foto al crear mascota), T3220..T3225 — 2026-12-07

HEAD 40d36f3 (13a0156, 7e5b6e2, cfaaa48 incluidos). Auditoría forense de disco, solo lectura (src, tests y specs intactos). Sin commit.

## Gates de etapa 1 (literales, ejecutados por /oracle)
- `npx tsc --noEmit`: 0 errores.
- `npx vitest run tests/unit/presentation`: 247 archivos, 2758 tests, todo verde.
- `bash scripts/verify-oracles.sh`: 1073 archivos, 0 oráculos débiles, CUMPLE.
- `bash scripts/verify-traceability.sh --feature 022`: CUMPLE (93/93 IDs propios mapeados en tasks.md; pureza 0).
- No se ejecutó `test:gate` ni Docker.

## Verificación por punto
1. Orden y fallos (AD-22-02): `createPetWithPhoto` (`src/presentation/web/pet-photo-create.ts`) hace `create()` y solo después `putAvatar(pet.id, blob)`. Sin foto (null/undefined) no hay llamada de avatar. Si `create` lanza, el error se propaga y no se sube nada. Si devuelve `null` (409 microchip, diálogo propio en `PetsPage.createPet`) retorna `null` sin subir. Si la subida falla: `catch` sin relanzar, `photoFailed=true`; `PetsPage` muestra `StatusBubble variant="warning"` con el texto aprobado (`photoUploadFailedNotice`), ligado al `petId` y solo visible en la ficha de esa mascota. El reintento es desde la ficha (`AvatarEditor` existente). No hay reintento automático. En el 409 el formulario sigue montado y `photo` (ref) se conserva al "Corregir". OK.
2. Saneo y límites: el servidor no cambia; la subida pasa por `PUT /pets/{id}/avatar` -> `PutAvatarUseCase` -> `sanitizeAvatarImage` (413/415/422, saneo EXIF, bytes saneados). El cliente solo hace pre-validación de UX con constantes reutilizadas (`AVATAR_MAX_UPLOAD_BYTES`, `isLargeEnough` de `avatar-framing.ts`; `PHOTO_ACCEPT`), sin lógica de saneo ni de recorte nueva. El blob se exporta con `exportAvatar` existente. No hay riesgo de divergencia por duplicación nueva; el servidor es autoritativo (REQ-FOT22-002 por construcción).
3. Edición sin cambios: `AvatarEditorCore` recibe props opt-in (`validateBeforeCrop`, `idPrefix`, `onFileAccepted`) con defaults que preservan el comportamiento y los ids `avatar-file`/`avatar-crop-help` (probado en t3222a y t3222b, caso sin prop). `PetForm` monta el selector solo con `profile===null` y envía `photo` solo en alta (`retained = profile===null ? photo.current : null`); `PetFormBody` no cambia. Los 247 archivos de presentación siguen verdes (incluye t530, t586, t2775, t1556).
4. Oráculos t3222a/b/c: fuertes. a: marcado estático con ids prefijados, ausencia de ids fijos, orden fieldset antes de URL, edición sin file input. b: runtime real de `AvatarEditorCore` con hooks simulados; fronteras exactas (2 MiB pasa, 2 MiB+1 falla; 63 px falla; GIF no decodifica; bitmap liberado), blob único entregado sin red, regresión sin prop. c: orden de llamadas, argumentos, conteo de PUT=0, tres tipos de fallo, propagación y `null`. Débil menor: tres aserciones de cableado en `PetsPage`/`PetForm` son por `toContain` sobre el fuente (no ejecutan la página); compensadas por los tests funcionales de la función pura. No hay test de comportamiento de `PetsPage.createPet` con API simulada (la tarea T3224 lo pedía: "spec del flujo con API simulada que falla al subir"); se cubre a nivel de función pura inyectada, lo que es aceptable pero no literal.
5. Excepción t3014 (`PetPhotoPicker.tsx` max:1, WHY.A): JUSTIFICADA. El archivo contiene exactamente un `role="status"` (la región sr-only siempre montada), que es el caso que WHY.A describe ("región viva persistente o sr-only: la burbuja no admite doble role ni contenedor vacío"). Es idéntica al precedente `AvatarFramer.tsx` (max:1) y está prevista en el diseño aprobado de Sati (§Accesibilidad). El aviso visible y el error usan `StatusBubble`. Tope exacto (1), con comentario y trazabilidad: no relaja la política. Sin escalada.
6. Marcas: T3220, T3222, T3223, T3224, T3225 y T3226/T3227 siguen `[ ]` (solo T3221 `[x]`, aprobado por Neo). La marca es de Neo.
7. Prueba manual de T3223/T3225 (crear con y sin foto en puertos aislados): NO ejecutada ni simulada por /oracle; queda pendiente para Neo (T3227).

## Hallazgos
- MEDIA-1: la verificación manual en puertos aislados de T3225 y la de T3223 no tienen evidencia en disco (esperable: requiere Docker/Neo). No bloquea la auditoría de código; bloquea el cierre humano T3227.
- BAJA-1: el alta usa el recortador 512x512 cuadrado heredado (`AvatarCropperView`), mientras la ficha de mascota usa `AvatarFramer` (imagen completa + foco, 021 N). El diseño de Sati/Neo aprobó el recortador; solo hay diferencia de UX entre alta y reintento desde la ficha. Declarar a Neo en T3227.
- BAJA-2: no hay test de comportamiento de `PetsPage.createPet` (solo cableado por texto + función pura). Aceptable por política de etapa 1; no se pide ronda adicional.
- INFO-1: `photoWarning` permanece en estado hasta que otra creación lo sustituye; solo se renderiza en la ficha de su mascota, sin efecto visible fuera de ella.
- INFO-2: la ruta "es mía" del diálogo de microchip no sube la foto retenida (no crea mascota por `createPet`); caso fuera de alcance de REQ-FOT22-001..004.
- INFO-3: `claude/diag-022-T3220-foto-creacion.md` describe `AvatarEditor` del recortador como flujo de la ficha; la ficha real usa `AvatarFramer`. Solo documental.

## Veredicto: CUMPLE
Sin CRIT/ALTA. MEDIA-1 es de proceso humano (prueba manual de Neo). No se requiere revalidación (§7.3).
