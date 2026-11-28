# Research 013 — Inventario «Hogar» → «Tipi/Tipis» (T1820, `[GH:#85]`)

**Estado**: `DRAFT` · **Autor**: `/architect` · **Fecha**: 2026-11-28 · **HEAD verificado**: `378a6bb` · **Cubre**: `REQ-TIP13-003`, `REQ-TIP13-004`, `EDGE-013-001`, `D13-06`. Entrada de `T1821`..`T1826`.

## 1. Método y verificación de cifras

Comando de partida (el de `D13-06`): `grep -rniE "hogar" src/presentation/web src/presentation/admin`. Cada línea se clasificó con un separador de comentarios (bloque `/* */`, línea `//`, JSX `{/* */}`) y revisión manual de las 108 líneas con «hogar» en código.

| Medida | Spec / tasks (oracle) | Verificado hoy (`378a6bb`) | Veredicto |
|---|---|---|---|
| Líneas en `web/` | 225 | **227** | difiere (+2) |
| Archivos en `web/` | 38 | **38** | coincide |
| Líneas en `admin/` | 6 | **6** (7 ocurrencias) en 2 archivos | coincide |
| Ocurrencias de «hogar» en `web/` (`grep -o`) | no medido | **286** | dato nuevo |
| Total líneas | 231 | **233** | difiere (+2) |

La diferencia de +2 líneas se corrige en `spec.md` (`REQ-TIP13-003`) y `tasks.md` (`T1820`) con la cifra medida y su criterio (líneas y ocurrencias). No se concilia la causa exacta (el oracle midió antes de los commits `ef5dc8f`/`378a6bb`; los archivos de `content/legal/` aportan 11 líneas). Fuera de `src/presentation/`: `index.html` y `admin.html` tienen **0** coincidencias; `src/application/**` y `src/domain/**` contienen «hogar» pero no son capa visible de esta feature (comentarios, mensajes internos, prompts) y están fuera de `REQ-TIP13-003`.

## 2. Clases

| Clase | Significado | Acción |
|---|---|---|
| **A** | Literal visible (JSX, `aria-label`, `alt`, `title`, constantes de texto, plantillas) | Cambia a «Tipi/Tipis» (T1822..T1824) |
| **A-L** | Literal visible de contenido legal (`content/legal/*-content.ts`) | Cambia en `T1826`, **commit propio**, sin tocar versión `0.1.0` ni placeholders |
| **B-com** | Comentario / JSDoc | No cambia |
| **B-id** | Identificador, id de DOM, clave, ruta | No cambia (`REQ-TIP13-004`) |
| **C** | Texto que llega del servidor (catálogo de errores) | No se edita; deuda `DEUDA-013-HOGAR-COPY-SERVIDOR` |
| **D1/D2** | Dudoso, con propuesta (sección 5) | Decisión antes de ejecutar esas líneas |

## 3. Totales

| Clase | Líneas | Nota |
|---|--:|---|
| A | **85** | 79 en `web/` + 6 en `admin/` (todas A) |
| A-L | **11** | `privacy-content.ts` 9 + `terms-content.ts` 2 |
| B-com | **125** | comentarios, no se tocan |
| B-id | **2** | `id`/`aria-labelledby` `hogar-resumen-mascotas` |
| C | **0 literales** | los textos de servidor no están como literales en presentación (sección 4) |
| D1 | **1** | nombre de archivo de descarga |
| D2 | **9** | aviso de IA (`scene-notice.ts` 8 + `SceneConsent.tsx:109`) |
| **Total** | **233** | = 227 `web/` + 6 `admin/` |

Líneas que cambian de texto en total: A + A-L = **96**, más 10 si Neo resuelve D1/D2 a favor del cambio (**106** máx.).

## 4. Clase C: texto de servidor

`src/presentation/web/api.ts:99-103` muestra `ERROR_CATALOG[code].detailTemplate` (catálogo compilado en `src/generated/errors/error-codes.ts`) cuando el código está en el catálogo, y `problem.detail` en otro caso. Por eso **no hay literales C en presentación**, pero sí texto «hogar» visible por esa vía, en **7 códigos** del catálogo compilado:

| Código | Campo con «hogar» |
|---|---|
| `ERR-ACCOUNT-OWNS-SHARED-HOUSEHOLD` | `title`, `detailTemplate` |
| `ERR-ACCOUNT-OWNS-SHARED-PETS` | `detailTemplate` |
| `ERR-HOUSE-INVITATION-NOT-FOUND` | `detailTemplate` |
| `ERR-HOUSE-MEMBERSHIP-NOT-FOUND` | `detailTemplate` |
| `ERR-HOUSE-NOT-FOUND` | `title`, `detailTemplate` |
| `ERR-HOUSE-OWNER-CANNOT-LEAVE` | `title`, `detailTemplate` |
| `ERR-OWN-TRANSFER-INVALID-TARGET` | `detailTemplate` |

(`ERR-ACC-FORBIDDEN` de `001` también menciona «hogar» en su detalle de origen; verificar al registrar la deuda.) Fuente normativa: `specs/*/contracts/errors/error-catalog.json`; contratos no se tocan (`Q13-05`, aceptada).

**Copias locales de texto de servidor (clase A, sí se cambian)**: la presentación mantiene mapeos propios por código que repiten el catálogo: `account-deletion-google.ts:23` (409 de hogares), `scene-view.ts:321-322` (`ERR-ACC-FORBIDDEN`, `ERR-HOUSE-NOT-FOUND`), `schema-messages.ts:28` (`baseHouseholdId`). Tras el cambio, esos textos dirán «Tipi» mientras el catálogo diga «hogar»: la incoherencia residual queda cubierta por la deuda.

**Deuda a registrar (T1828)**: `DEUDA-013-HOGAR-COPY-SERVIDOR` — 7 códigos del catálogo con «hogar» visibles vía `api.ts`; remedio: enmienda de contrato (Nivel 2) en una feature posterior.

## 5. Dudosos (D) y propuesta

| ID | Líneas | Duda | Propuesta |
|---|---|---|---|
| **D1** | `web/scene-view.ts:362` | `tipi-hogar-AAAA-MM-DD.png`: nombre de archivo que el usuario ve al descargar la imagen; viene de `REQ-ESC6-035` (enmienda Nivel 2) y `EDGE-008-021`; hay prueba (`t1168-descarga-escena-008`). | **Conservar** en esta feature (es un nombre de archivo, `REQ-TIP13-004`) y listarlo como excepción nombrada de `INV-TIP13-001`; si Neo quiere el cambio, es una enmienda de `REQ-ESC6-035`: `tipi-escena-AAAA-MM-DD`. Decisión de Neo (Nivel 2). |
| **D2** | `web/scene-notice.ts:20,21,32,34,60,61,67,69` y `web/components/SceneConsent.tsx:109` | Aviso previo de IA y casilla de consentimiento: texto versionado (`NOTICE_VERSION = '3'`, debe ser igual al del servidor) y base del consentimiento. Colisión de marca: «Tipi envía… tu Tipi». `Q13-02` dice que los avisos de escena no se tocan **para el versionado**. | Cambiar solo la palabra («tu Tipi», «del Tipi») **sin subir** `NOTICE_VERSION` (cambio terminológico, no de alcance del consentimiento); `/sati` revisa la redacción con la marca; **confirmación de Neo** antes de editar estas 9 líneas. Si Neo prefiere no tocarlos, pasan a la lista de excepciones. El resto de T1823 no depende de esto. |

Otras líneas con atención de copy (clase A, sin bloqueo): `HouseholdsPage.tsx:407-408` (sección «Hogar» del resumen → «Tipi»), `ShareLinks.tsx:125`/`:516` y `SharedSummary.tsx:211` («Hogar compartido» → «Tipi compartido»; el título aparece en la vista pública del veterinario), `AppShell.tsx:79` (texto decorativo en minúscula «hogares» → «Tipis»), `PetForm.tsx:346-349` («Hogar base» → «Tipi base»).

## 6. Tabla de concordancia (`D13-06`)

| Antes | Después |
|---|---|
| el hogar / un hogar / este hogar / ningún hogar | el Tipi / un Tipi / este Tipi / ningún Tipi |
| los hogares / mis hogares / tus hogares | los Tipis / mis Tipis / tus Tipis |
| «Hogares» (pestaña, `h1`, leyenda) / «Hogar» (sección) | «Tipis» / «Tipi» |
| Mi hogar, Escena del hogar | **Mi Tipi** (`REQ-TIP13-002`) |
| 1 hogar / N hogares (`sr-only`) | 1 Tipi / N Tipis (`REQ-TIP13-001`) |
| Hogar base / Sin hogar base | Tipi base / Sin Tipi base |
| Hogar compartido / hogares compartidos | Tipi compartido / Tipis compartidos |
| Hogar con foto / Hogar sin foto (admin, solo etiqueta) | Tipi con foto / Tipi sin foto (claves `HOUSEHOLD_*` intactas) |
| foto del hogar / imagen del hogar | foto del Tipi / imagen del Tipi |
| Crear hogar / Eliminar hogar / Abandonar hogar | Crear Tipi / Eliminar Tipi / Abandonar Tipi |

«Tipi» es masculino y la contracción se mantiene («del Tipi», «al Tipi»). Mayúscula inicial de «Tipi» también en medio de frase (nombre propio de producto y de la unidad), como en `REQ-TIP13-003`.

## 7. Inventario por archivo

| Archivo | A | A-L | B-com | B-id | C | D1 | D2 | Total |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| `web/components/ShareLinks.tsx` | 12 | · | 21 | · | · | · | · | 33 |
| `web/pages/HouseholdsPage.tsx` | 18 | · | 11 | 2 | · | · | · | 31 |
| `web/scene-view.ts` | 10 | · | 13 | · | · | 1 | · | 24 |
| `web/components/HouseholdPhoto.tsx` | 11 | · | 4 | · | · | · | · | 15 |
| `web/scene-notice.ts` | · | · | 3 | · | · | · | 8 | 11 |
| `web/content/legal/privacy-content.ts` | · | 9 | · | · | · | · | · | 9 |
| `web/components/SceneBlock.tsx` | 3 | · | 4 | · | · | · | · | 7 |
| `web/view-model.ts` | 1 | · | 6 | · | · | · | · | 7 |
| `web/account-deletion-google.ts` | 1 | · | 5 | · | · | · | · | 6 |
| `web/components/HomeSceneImage.tsx` | 1 | · | 5 | · | · | · | · | 6 |
| `web/pages/PetsPage.tsx` | 1 | · | 5 | · | · | · | · | 6 |
| `web/share-api.ts` | · | · | 6 | · | · | · | · | 6 |
| `web/components/SceneConsent.tsx` | 3 | · | 1 | · | · | · | 1 | 5 |
| `web/components/TransferOwnership.tsx` | 2 | · | 3 | · | · | · | · | 5 |
| `web/pages/AppShell.tsx` | 3 | · | 2 | · | · | · | · | 5 |
| `web/role-help.ts` | 1 | · | 4 | · | · | · | · | 5 |
| `web/pages/AccountPage.tsx` | 1 | · | 3 | · | · | · | · | 4 |
| `web/components/HomeScene.tsx` | · | · | 3 | · | · | · | · | 3 |
| `web/components/PetAssignments.tsx` | 2 | · | 1 | · | · | · | · | 3 |
| `web/components/PetForm.tsx` | 2 | · | 1 | · | · | · | · | 3 |
| `web/components/PhotoAlbum.tsx` | · | · | 3 | · | · | · | · | 3 |
| `web/household-album.ts` | · | · | 3 | · | · | · | · | 3 |
| `web/household-limit.ts` | 1 | · | 2 | · | · | · | · | 3 |
| `web/scene-api.ts` | · | · | 3 | · | · | · | · | 3 |
| `web/components/CarePanel.tsx` | 1 | · | 1 | · | · | · | · | 2 |
| `web/components/HouseholdAlbum.tsx` | 1 | · | 1 | · | · | · | · | 2 |
| `web/components/PetSubsetSelector.tsx` | · | · | 2 | · | · | · | · | 2 |
| `web/components/SharedSummary.tsx` | 1 | · | 1 | · | · | · | · | 2 |
| `web/content/legal/terms-content.ts` | · | 2 | · | · | · | · | · | 2 |
| `web/pages/BackupPage.tsx` | 2 | · | · | · | · | · | · | 2 |
| `web/photo-thumbnail.ts` | · | · | 2 | · | · | · | · | 2 |
| `web/components/ContextSelector.tsx` | · | · | 1 | · | · | · | · | 1 |
| `web/components/OwnerBadge.tsx` | · | · | 1 | · | · | · | · | 1 |
| `web/components/PetAvatar.tsx` | · | · | 1 | · | · | · | · | 1 |
| `web/pages/AccountStatusPage.tsx` | · | · | 1 | · | · | · | · | 1 |
| `web/pets-link-notice.ts` | · | · | 1 | · | · | · | · | 1 |
| `web/schema-messages.ts` | 1 | · | · | · | · | · | · | 1 |
| `web/styles.css` | · | · | 1 | · | · | · | · | 1 |
| `admin/parameters-view.ts` | 5 | · | · | · | · | · | · | 5 |
| `admin/SceneParameterEditors.tsx` | 1 | · | · | · | · | · | · | 1 |
| **TOTAL** | **85** | **11** | **125** | **2** | **0** | **1** | **9** | **233** |

(A-L = contenido legal; B-com = comentarios; B-id = identificador/id; D1/D2 = dudosos, sección 5.)

## 8. Líneas por clase (A, A-L, B-id, D)

Las 125 líneas B-com no se listan (comentarios; se reproducen con el comando de la sección 1).

#### Clase A

- `admin/SceneParameterEditors.tsx:299` — `const { busy, save } = useSave(props, BLOCKS_SAVED, ´El servidor no aceptó el texto base. Revisa que ningún bl`
- `admin/parameters-view.ts:32` — `export const RESET_HINT = 'Pone a cero el contador de escenas de tus cuentas de administración. No afecta a ot`
- `admin/parameters-view.ts:49` — `export const BLOCKS_PHOTOREF_HINT = '{photoRef} solo puede usarse en el bloque «Hogar con foto» y es obligator`
- `admin/parameters-view.ts:71` — `HOUSEHOLD_WITH_PHOTO: 'Hogar con foto',`
- `admin/parameters-view.ts:72` — `HOUSEHOLD_GENERIC: 'Hogar sin foto',`
- `admin/parameters-view.ts:110` — `if (name !== 'HOUSEHOLD_WITH_PHOTO' && name !== 'PRESERVATION_BLOCK' && text.includes(PHOTOREF)) return ´${PHO`
- `web/account-deletion-google.ts:23` — `'No puedes eliminar tu cuenta mientras seas propietario de hogares con otros miembros activos o con mascotas c`
- `web/components/CarePanel.tsx:651` — `{candidates.length === 0 && rows?.length === 0 ? <p className="text-sm text-slate-700">Para dar un nivel, el c`
- `web/components/HomeSceneImage.tsx:23` — `<span className="block font-semibold">Mi hogar</span>`
- `web/components/HouseholdAlbum.tsx:26` — `if (visible.length === 0) return <p className="text-sm text-slate-800">Aún no hay fotos en este hogar.</p>;`
- `web/components/HouseholdPhoto.tsx:66` — `Foto del hogar`
- `web/components/HouseholdPhoto.tsx:76` — `<p className="text-sm font-semibold text-slate-900">Ya hay una foto del hogar guardada</p>`
- `web/components/HouseholdPhoto.tsx:78` — `<img src={thumbSrc} alt="Miniatura de la foto del hogar" decoding="async" style={{ maxWidth: ´${THUMBNAIL_MAX_`
- `web/components/HouseholdPhoto.tsx:80` — `{enlarged ? <img src={photoSrc} alt="Foto de referencia del hogar" decoding="async" onError={onPhotoError} cla`
- `web/components/HouseholdPhoto.tsx:91` — `<p className="text-sm font-semibold text-slate-900">Aún no hay foto del hogar.</p>`
- `web/components/HouseholdPhoto.tsx:94` — `<p className="text-sm text-slate-800">Solo el propietario del hogar o un administrador puede cambiar la foto d`
- `web/components/HouseholdPhoto.tsx:98` — `¿Quitar la foto del hogar? Se borra de inmediato y la imagen de la escena queda desactualizada, con 1 cambio p`
- `web/components/HouseholdPhoto.tsx:113` — `Elegir foto del hogar`
- `web/components/HouseholdPhoto.tsx:118` — `{uploading ? 'Subiendo…' : present ? 'Reemplazar foto' : 'Subir foto del hogar'}`
- `web/components/HouseholdPhoto.tsx:252` — `? 'Este avatar es la foto de referencia de tu mascota en la escena del hogar, solo si consientes el envío de f`
- `web/components/HouseholdPhoto.tsx:253` — `: 'Esta mascota no tiene avatar: en la escena del hogar se dibuja por especie, raza y sexo. Si añades un avata`
- `web/components/PetAssignments.tsx:81` — `<legend className="px-1 text-lg font-semibold">Hogares de la mascota</legend>`
- `web/components/PetAssignments.tsx:83` — `{households.length === 0 ? <p className="text-slate-700">No perteneces a ningún hogar todavía.</p> : null}`
- `web/components/PetForm.tsx:346` — `label="Hogar base (opcional)"`
- `web/components/PetForm.tsx:349` — `options={[{ value: '', label: 'Sin hogar base' }, ...households.map((h) => ({ value: h.id, label: h.name }))]}`
- `web/components/SceneBlock.tsx:77` — `Escena del hogar`
- `web/components/SceneBlock.tsx:110` — `<p className="rounded-2xl border border-dashed border-slate-400 bg-meadow px-4 py-8 text-center text-sm text-s`
- `web/components/SceneBlock.tsx:133` — `aria-label="Descargar imagen del hogar"`
- `web/components/SceneConsent.tsx:58` — `<p className={PROSE}>Diste tu consentimiento para enviar la foto de tu hogar y los avatares de tus mascotas al`
- `web/components/SceneConsent.tsx:62` — `Se retirará tu consentimiento y se borrarán de inmediato la foto del hogar que subiste y las imágenes de la es`
- `web/components/SceneConsent.tsx:137` — `<p className={PROSE}>La escena usa fotos de tu hogar y de tus mascotas solo si das tu consentimiento.</p>`
- `web/components/ShareLinks.tsx:100` — `export const HOUSEHOLD_SCOPE_DYNAMIC_NOTICE = 'Incluye todas las mascotas asignadas a este hogar mientras esté`
- `web/components/ShareLinks.tsx:102` — `export const PETS_SCOPE_STATIC_NOTICE = 'El enlace incluye solo las mascotas que elijas. Las que añadas despué`
- `web/components/ShareLinks.tsx:105` — `export const PETS_LEAVE_HOUSEHOLD_WARNING = 'Si una mascota del enlace deja el hogar, o cambia su propietario `
- `web/components/ShareLinks.tsx:125` — `return 'Hogar compartido';`
- `web/components/ShareLinks.tsx:127` — `return 'Varias mascotas del hogar';`
- `web/components/ShareLinks.tsx:232` — `<legend className={LEGEND}>¿Qué mascotas del hogar quieres compartir?</legend>`
- `web/components/ShareLinks.tsx:235` — `{´Todas las mascotas del hogar (${props.householdPets.length})´}`
- `web/components/ShareLinks.tsx:317` — `<p className={LEGEND}>{´Se comparten todas las mascotas elegibles del hogar (${household.petCount})´}</p>`
- `web/components/ShareLinks.tsx:342` — `{householdPets === undefined ? ´Todo el hogar (${household.petCount} mascotas)´ : 'Varias mascotas del hogar'}`
- `web/components/ShareLinks.tsx:350` — `El enlace sigue al hogar tal como esté: si añades o retiras mascotas del hogar, lo que ve el veterinario cambi`
- `web/components/ShareLinks.tsx:415` — `<p className="text-sm text-text-muted">Cuenta los enlaces de todo el hogar; aquí ves solo los que incluyen tus`
- `web/components/ShareLinks.tsx:516` — `setCreated({ url: outcome.url, scopeLabel: scope === 'PET' ? petName : subsetSelected ? ´${selectedPetIds.leng`
- `web/components/SharedSummary.tsx:211` — `return { multi: true, title: ´Resumen clínico · Hogar compartido · ${pets.length} mascotas´ };`
- `web/components/TransferOwnership.tsx:42` — `return prunedCount === 0 ? base : ´${base} Se retiró ${plural(prunedCount, 'asignación', 'asignaciones')} a ho`
- `web/components/TransferOwnership.tsx:102` — `<p className="text-sm text-slate-800">Asigna la mascota a un hogar con otros miembros activos para poder trans`
- `web/household-limit.ts:12` — `export const HOUSEHOLD_LIMIT_NOTICE = 'Ya perteneces al máximo de hogares permitido. Sal de alguno de tus hoga`
- `web/pages/AccountPage.tsx:290` — `Hogares afectados`
- `web/pages/AppShell.tsx:75` — `Hogares`
- `web/pages/AppShell.tsx:78` — `<span className="sr-only">{householdCount === 1 ? '1 hogar' : ´${householdCount} hogares´}</span>`
- `web/pages/AppShell.tsx:79` — `<span className="ml-1 font-normal" aria-hidden="true">hogares</span>`
- `web/pages/BackupPage.tsx:158` — `{affectedSharedPets.petsCount > 0 ? <p>{´${plural(affectedSharedPets.petsCount, 'mascota compartida perderá', `
- `web/pages/BackupPage.tsx:172` — `<p className="max-w-prose text-sm text-text-muted">Descarga un archivo JSON con tus mascotas y sus registros. `
- `web/pages/HouseholdsPage.tsx:66` — `return ´¿Transferir la propiedad del hogar ${view.household.name} a ${target}? Conservarás el rol de Administr`
- `web/pages/HouseholdsPage.tsx:140` — `Eliminar hogar`
- `web/pages/HouseholdsPage.tsx:294` — `<div role="tablist" aria-label="Secciones del hogar" className="flex flex-wrap gap-1 p-1">`
- `web/pages/HouseholdsPage.tsx:407` — `<section aria-label="Hogar" className="grid gap-1 text-sm">`
- `web/pages/HouseholdsPage.tsx:408` — `<h4 className="font-semibold">Hogar</h4>`
- `web/pages/HouseholdsPage.tsx:440` — `<p role="alert" className="text-sm font-semibold text-red-900">No pudimos cargar las mascotas del hogar. Recar`
- `web/pages/HouseholdsPage.tsx:442` — `<p className="text-sm text-slate-800">Este hogar aún no tiene mascotas asignadas. Quien sea dueño puede asigna`
- `web/pages/HouseholdsPage.tsx:473` — `? 'Solo el propietario o un Administrador del hogar puede crear enlaces para el veterinario.'`
- `web/pages/HouseholdsPage.tsx:474` — `: 'Para compartir con tu veterinario, asigna al hogar al menos una mascota tuya.'}`
- `web/pages/HouseholdsPage.tsx:547` — `setNotice(´Hogar «${created.household.name}» creado. Tu rol: ${HOUSEHOLD_ROLE_LABEL[created.myRole]}.´);`
- `web/pages/HouseholdsPage.tsx:574` — `setNotice('Propiedad del hogar transferida. Conservas el rol de Administrador.');`
- `web/pages/HouseholdsPage.tsx:581` — `<h1 className="text-2xl font-bold">Hogares</h1>`
- `web/pages/HouseholdsPage.tsx:603` — `aria-label="Crear hogar"`
- `web/pages/HouseholdsPage.tsx:611` — `<TextField id="household-name" label="Nombre del nuevo hogar" name="name" required value={createForm.values.na`
- `web/pages/HouseholdsPage.tsx:619` — `Crear hogar`
- `web/pages/HouseholdsPage.tsx:626` — `{households.length === 0 ? <p className="text-sm font-semibold text-slate-800">Aún no perteneces a ningún hoga`
- `web/pages/HouseholdsPage.tsx:630` — `<nav aria-label="Mis hogares">`
- `web/pages/HouseholdsPage.tsx:693` — `¿Eliminar el hogar {current.household.name}? Las mascotas no se borran; dejan de compartirse.`
- `web/pages/PetsPage.tsx:246` — `const emptyHint = filtered ? undefined : isMine ? 'Usa «Nueva mascota» para añadir la primera.' : 'Quien sea d`
- `web/role-help.ts:79` — `'Para compartir más de una mascota en un mismo enlace, agrúpalas en un hogar. Un enlace de hogar incluye solo `
- `web/scene-view.ts:24` — `export const sceneAltText = (shown: number): string => (shown === 0 ? 'Escena del hogar en pixel art sin masco`
- `web/scene-view.ts:46` — `const PENDING_CHANGES_TEXT = 'Hubo cambios en tu hogar o en tus mascotas.';`
- `web/scene-view.ts:47` — `const PENDING_INVITE_TEXT = 'Puedes volver a generar tu hogar para ver los cambios.';`
- `web/scene-view.ts:93` — `return view.imageTag === null ? 'Todavía no hay imagen del hogar.' : 'Sin novedades.';`
- `web/scene-view.ts:207` — `const label = view.status === 'failed' ? 'Reintentar' : view.imageTag === null ? 'Crear imagen del hogar' : 'R`
- `web/scene-view.ts:269` — `const SCENE_IDLE_TEXT = 'Agrega una mascota o la foto del hogar para crear la imagen.';`
- `web/scene-view.ts:286` — `const label = view.status === 'failed' ? 'Reintentar' : view.imageTag === null ? 'Crear imagen del hogar' : 'R`
- `web/scene-view.ts:302` — `return blocked('Solo el propietario del hogar o un administrador puede crear la imagen.');`
- `web/scene-view.ts:321` — `'ERR-ACC-FORBIDDEN': 'Solo el propietario del hogar o un administrador puede cambiar la escena.',`
- `web/scene-view.ts:322` — `'ERR-HOUSE-NOT-FOUND': 'No se encontró la escena de este hogar.',`
- `web/schema-messages.ts:28` — `baseHouseholdId: 'el hogar base',`
- `web/view-model.ts:389` — `LEAVE: 'Abandonar hogar',`

#### Clase A-L

- `web/content/legal/privacy-content.ts:29` — `'Tipi es una herramienta de registro personal para llevar la salud y los datos biométricos de tus mascotas: fi`
- `web/content/legal/privacy-content.ts:45` — `{ strong: 'Mascotas y hogar' },`
- `web/content/legal/privacy-content.ts:46` — `': fichas, registros de salud, archivos y fotos que subes tú, y la composición de tu hogar y de sus miembros.'`
- `web/content/legal/privacy-content.ts:87` — `heading: '6. Inteligencia artificial: la escena del hogar (opcional)',`
- `web/content/legal/privacy-content.ts:135` — `'la foto de tu hogar, si la subiste y consentiste, ',`
- `web/content/legal/privacy-content.ts:137` — `' (primera generación, cambio de la foto del hogar o regeneración completa); en los cambios parciales (increme`
- `web/content/legal/privacy-content.ts:161` — `': Tipi no detecta personas, y las fotos pueden mostrar a alguien sin que lo notes, en especial menores. La im`
- `web/content/legal/privacy-content.ts:177` — `': la foto del hogar y las escenas generadas no se incluyen en el respaldo de la cuenta ni se restauran al imp`
- `web/content/legal/privacy-content.ts:246` — `', zona de peligro). Si tu cuenta usa contraseña, debes confirmar con tu contraseña, escribir la frase de conf`
- `web/content/legal/terms-content.ts:75` — `heading: '6. Hogares compartidos',`
- `web/content/legal/terms-content.ts:79` — `segments: ['Si compartes un hogar, los demás miembros pueden ver lo que su rol permite, incluida la imagen del`

#### Clase B-id

- `web/pages/HouseholdsPage.tsx:418` — `<section aria-labelledby="hogar-resumen-mascotas" className="grid gap-1 text-sm">`
- `web/pages/HouseholdsPage.tsx:419` — `<h4 id="hogar-resumen-mascotas" className="font-semibold">`

#### Clase D1

- `web/scene-view.ts:362` — `return ´tipi-hogar-${parts.year}-${parts.month}-${parts.day}.${mime === 'image/jpeg' ? 'jpg' : mime === 'image`

#### Clase D2

- `web/components/SceneConsent.tsx:109` — `Entiendo y consiento el envío de la foto de mi hogar y de los avatares de las mascotas de las que eres Propiet`
- `web/scene-notice.ts:20` — `export const NOTICE_TITLE = 'Crear la imagen de tu hogar con inteligencia artificial';`
- `web/scene-notice.ts:21` — `export const NOTICE_INTRO = 'Para dibujar tu hogar y tus mascotas en pixel art, Tipi envía imágenes a un servi`
- `web/scene-notice.ts:32` — `'Se envía la foto de tu hogar, si la subiste y consentiste; el avatar de cada mascota de la que eres Propietar`
- `web/scene-notice.ts:34` — `'Cada vez que generas o regeneras la escena, Tipi vuelve a enviar al proveedor la foto de tu hogar y las fotos`
- `web/scene-notice.ts:60` — `'Las fotos del hogar y de las mascotas pueden mostrar personas sin que lo notes, como personas fortuitas al fo`
- `web/scene-notice.ts:61` — `'La imagen de tu hogar la verán todos los miembros activos del hogar. Si el dueño de una mascota no consintió,`
- `web/scene-notice.ts:67` — `'La foto del hogar y las escenas generadas no se incluyen en el respaldo ni se restauran al importarlo.',`
- `web/scene-notice.ts:69` — `'Si editas o borras la biografía en la ficha de la mascota (o revocas tu consentimiento), dejará de enviarse e`

## 9. Excepciones para `INV-TIP13-001` (entrada de T1821)

**Método del escáner**: recorrer `src/presentation/**` (`web/` y `admin/`, `.ts`, `.tsx`, `.css`), **eliminar comentarios** (`/* */`, `//`, `{/* */}`) y fallar con cualquier coincidencia `/hogar/i` restante. Es el mismo separador que usó este inventario, así que el resultado esperado tras T1822..T1826 es **0** coincidencias salvo la lista siguiente. Los identificadores (`household*`, `HOUSEHOLD_*`, `/households`) no contienen «hogar» y no necesitan excepción.

| # | Excepción (patrón exacto) | Dónde | Motivo | Estado |
|---|---|---|---|---|
| E1 | `hogar-resumen-mascotas` | `web/pages/HouseholdsPage.tsx:418,419` | `id`/`aria-labelledby` de DOM, no visible; pruebas existentes pueden referenciarlo | Fija. Alternativa: renombrar el id a `tipi-resumen-mascotas` y no tener excepción (decisión de `/keymaker` si ninguna prueba lo asierta) |
| E2 | `tipi-hogar-` | `web/scene-view.ts:362` | Nombre de archivo de descarga (D1) | **Condicionada** a Neo: se elimina de la lista si se enmienda `REQ-ESC6-035` |
| E3 | `web/scene-notice.ts` y `SceneConsent.tsx:109` | D2 | Aviso/consentimiento de IA | **Condicionada** a Neo: solo si decide no tocarlos |

Reglas de la lista: comentarios (125 líneas hoy) se excluyen por método, no por excepción; los archivos `content/legal/*-content.ts` **no** son excepción (la prueba debe quedar verde solo tras `T1826`; hasta entonces su rojo es esperado); las fixtures y pruebas bajo `tests/` no se escanean. Cada excepción debe aparecer **dentro del propio test** con su motivo (`INV-TIP13-001`: «lista de excepciones documentada»).

## 10. Impacto en pruebas (entrada de T1821)

Pruebas que contienen «hogar» hoy: `tests/unit/presentation/` y `tests/e2e/` suman 127 archivos / 362 líneas con la palabra (no todas son aserciones de texto visible; muchas son nombres de prueba o comentarios). Archivos de aserción de texto que T1821 debe revisar primero: `t1506-hogares-pagina-unica-011`, `t1550-a11y-tope-hogares-011`, `t878-foto-hogar-ui`, `t919-hogar-owner-sin-hogar`, `t918-mascotas-solo-imagen`, `t1543-album-hogar-011`, `t1544-album-a11y-011`, `t875-escena-presentacion`, `t1196-ayuda-rol-008`, `t1220-eliminar-cuenta-google-009`, `view-model.spec`, `t1810-legal-estructurado-013` (fixture legal, `T1826`), y en e2e `household-counter`, `household`, `rebanada6-recorridos`, `escena-008`, `wcag`, `t1305-editor-5b`, `t1270-parametros-5a-real`. La fixture legal de T1810 se actualiza **solo** en el commit de T1826.

## 11. Orden de ejecución recomendado

1. `T1821` pruebas rojas (escáner con E1 y, hasta decisión, E2/E3 como pendientes) y actualización de aserciones.
2. `T1822` `AppShell` (3 líneas A: `:75`, `:78`, `:79`); `T1823` resto de `web/` (76 líneas A, sin legal ni D); `T1824` `admin/` (6 líneas, 2 archivos).
3. `T1825` verificar rutas (`/households` sin cambios).
4. `T1826` legal (11 líneas, commit propio).
5. D1 y D2: tras respuesta de Neo; mientras tanto no bloquean el resto.
