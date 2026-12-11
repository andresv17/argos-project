# Veredicto /oracle T3677 — Bloque H, carné digital (feature 023, GH #103)

- Fecha: 2026-12-11 · Rama: `023-invitaciones-carne-novedades`
- Alcance: `408bfd2` (T3672), `fcd10b2` (T3673), `6384e96` (T3674), `4529b78`, `bf0a5e2` (mifune T3675), `79cd044` (lock T3676), `587f247` (correcciones), `0332115` (bitácora keymaker).
- Modo: auditoría en disco y gates de etapa 1 (CLAUDE.md §7.1). Sin editar código ni contratos. Sin `[x]`, sin push.

## Veredicto: PASS CON CONDICIONES

0 CRIT, 0 ALTA, 0 MEDIA, 0 BAJA, 3 INFO. Las condiciones son las dos decisiones de Neo (M-02, M-04), que no son defectos del bloque.

## Gates de etapa 1
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | rc 0 |
| vitest dirigido (t3674 x3, t1617, t1676 x2, qr-a6, t2751, t2753, t1941, t2337, t2758b, t2756) | 13 archivos, 153 pruebas verdes |
| `bash scripts/verify-oracles.sh` | 1236 archivos, 0 oráculos débiles, CUMPLE |
| `bash scripts/verify-traceability.sh --feature 023` | pureza 0 violaciones, CUMPLE |

## Verificación punto por punto
- (a) Un solo carné: `PetsPage.tsx:446-449` crea una única `cardSlot` (QR solo si `issuedQr.petId` coincide con la mascota); `issuedSlot` ya no existe en `src` (solo aparece en `t3674-carne-ficha` como `not.toContain`). `EmergencyCardPanel` entrega el SVG por `onIssued` (`EmergencyCard.tsx:254-260`) y lo anula al desmontar. Sin QR en fallecida, consulta ni sin emisión. CUMPLE.
- (b) QR-1: `includeChip` inicia en `false` y `includeBirth` en `true` (`PetCardDownload.tsx:44-45`); el microchip exige `includeChip && hasChip`. Fallecida: `memorial` fuerza `qr = null` (`pet-card-view.ts:143`) y etiqueta «En memoria». Quién descarga: `consult === undefined && myRole !== 'READER'` (`PetsPage.tsx:447`). CUMPLE.
- (c) PNG: QR por `fillRect` módulo a módulo (`pet-card-render.ts:245-247`), `toDataURL` en `:295`, sin `toBlob` ni `new Image()` del SVG; conversión por `atob`. CUMPLE (lección 2026-11-28).
- (d) Sin PDF: sin cambios en `package.json`/lock ni código PDF en el alcance. CUMPLE.
- (e) M-01: `loadPetCardPhoto` con `AbortController` y tope de 10 s (`PET_CARD_PHOTO_TIMEOUT_MS`), resultado `none | ok | failed`; la ficha muestra aviso y «Reintentar foto» (`photoAttempt` entra en `photoKey`, vuelve a pedir la foto). Fuentes con tope de 3 s (B-02). CUMPLE.
- (f) M-03: `pet.schema.json:57` fija `name.maxLength: 50` (y `:156`, `:198`, variantes create/update). El validador compilado `src/generated/v31/schemas/validators.{cjs,mjs}` (importado por `src/domain/pet/pet-invariants.ts:23`) contiene `"name":{"type":"string","minLength":1,"maxLength":50`; se aplica en `validatePetProfile` (`:119`, `:160`), `validateCreatePetInput` (`:245`) y `validateUpdatePetInput` (`:320`). El cliente también lo valida (`src/presentation/web/validation.ts`). Constancia: no se encontró ninguna ruta `admin/pets` en `src` ni en `specs`. Con 50 caracteres máximo el solapamiento del lock M-03 no es alcanzable; el bloque aplicó además la guarda de nombre sin solapar. CUMPLE.
- (g) B-01..B-04: reentrada de Web Share (`sharing`), tope de fuentes, PNG obsoleto en regeneración y fechas inválidas están tratados en `587f247`; las pruebas t3674 (153 verdes en total) los cubren. CUMPLE.
- (h) M-02 (QR obsoleto en PNG descargado) y M-04 (READER) siguen abiertos como decisiones de Neo (Nivel 2 / producto). No se tratan como defectos. El código aplica la exclusión de READER citada en D-H-02 mientras Neo no decida lo contrario.
- (i) `git diff 408bfd2^..0332115` sin entradas en `contracts/**`, `src/generated/**`, `.claude/settings.json`, `FinderContactsPanel.tsx`, `finder-contact-texts.ts`, `notification-routes.ts`, `t3656` ni `tasks.md`. CUMPLE.
- (j) Ningún `[x]` añadido por agentes; T3670..T3677 siguen `[ ]`.
- Actas previas del bloque existen: `claude/informe-mifune-T3675-bloque-h-2026-12-11.md`, `claude/informe-lock-T3676-bloque-h-2026-12-11.md`.

## Hallazgos
- INFO-1: la carga de datos del carné vive solo en cliente; el acceso a la foto (`avatarImagePath`) por READER depende del servidor (sugerido a `/trinity`, ya anotado por lock I-09).
- INFO-2: B-3, B-7 y B-8 de mifune (código sin uso preexistente, importación de `parseQrModules` desde un módulo con DOM, pruebas de montaje por regex) quedan como deuda anotada, sin efecto de comportamiento.
- INFO-3: el QR entregado por `onIssued` desaparece al salir de la pestaña QR (desmonte del panel); coherente con QR-1 («solo justo tras activar o regenerar»).

## Decisiones de Neo pendientes
- M-02: qué hacer con el QR en un PNG ya descargado si la tarjeta se desactiva (aviso, caducidad visible o aceptar y documentar).
- M-04: confirmar que READER no descarga el carné y registrarlo en la spec (REQ-CAR23-005), o retirar la exclusión.

Hashes: HEAD de código del bloque `587f247`; bitácora `0332115`; inicio `408bfd2`; fin de la serie `6384e96`.
