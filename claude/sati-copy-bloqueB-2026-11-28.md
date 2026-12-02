# Sati — Tabla de copy «Tipi» / «hogar» (Bloque B #85), 2026-11-28

Rama 013-portal-admin-tipis-legal (HEAD a78c957). Solo propuesta para /keymaker. Rutas relativas a `src/presentation/`.

Criterio: «Tipi» = entidad (hogar compartido). «hogar» = espacio físico real de la foto de referencia. Sobra «Tipi» cuando el contexto ya lo dice.

Decisiones de Morpheus incorporadas:
- R2: scene-view.ts:47 pasa a «Puedes volver a generarlo para ver los cambios.», válido solo porque va junto a «Hubo cambios en tu Tipi o en tus mascotas.» (:46). No usarlo suelto.
- R3: se mantiene «Hogar con foto» / «Hogar sin foto» en admin.
- R8: el texto de ayuda de la foto YA existe (HouseholdPhoto.tsx:68: «Es opcional: sirve de referencia para dibujar la escena. No subas fotos donde aparezca alguien, en especial menores.»). No se añade ni se cambia.
- NOTICE_VERSION ('3') y NOTICE_GLOBAL_VERSION ('3-global') NO se tocan. El copy no depende de un hash; solo se comparan versiones por valor (scene-notice.ts:133/142).
- Los textos legales (web/content/legal/privacy-content.ts, terms-content.ts, 31 líneas) NO se tocan (v0.1.0 congelado).
- Los comentarios, identificadores, nombres de archivo y rutas (tipi-simbolo.svg, tipi-backup.json, BRAND_NAME, id hogar-resumen-mascotas, tipi-hogar-AAAA-… en scene-view.ts:362) NO se tocan.

## Tabla por archivo (archivo:línea | actual | propuesto | motivo)

### 1. web/scene-view.ts (8 líneas)
| Línea | Actual | Propuesto | Motivo |
|---|---|---|---|
| :47 | Puedes volver a generar tu Tipi para ver los cambios. | Puedes volver a generarlo para ver los cambios. | SOBRA-TIPI (R2: solo junto a :46) |
| :93 | Todavía no hay imagen del Tipi. | Todavía no hay imagen. | SOBRA-TIPI |
| :207 | Crear imagen del Tipi / Regenerar imagen del Tipi | Crear imagen / Regenerar imagen | SOBRA-TIPI |
| :269 | Agrega una mascota o la foto del Tipi para crear la imagen. | Agrega una mascota o la foto de tu hogar para crear la imagen. | ESPACIO-FÍSICO |
| :286 | Crear imagen del Tipi / Regenerar imagen del Tipi (estado refrescando) | Crear imagen / Regenerar imagen | SOBRA-TIPI (misma cadena que :207) |
| :302 | Solo el propietario del Tipi o un administrador puede crear la imagen. | Solo el propietario o un administrador puede crear la imagen. | SOBRA-TIPI |
| :321 | Solo el propietario del Tipi o un administrador puede cambiar la escena. | Solo el propietario o un administrador puede cambiar la escena. | SOBRA-TIPI |
| :322 | No se encontró la escena de este Tipi. | No se encontró la escena. | SOBRA-TIPI |

Sin cambio (OK): :24 (alt «Escena del Tipi en pixel art…»), :46 («Hubo cambios en tu Tipi o en tus mascotas.»), :29-30 («Generaciones restantes este mes: N de M. Se renuevan el …»), :362 (nombre de archivo).

### 2. web/components/SceneBlock.tsx (2 líneas)
| Línea | Actual | Propuesto | Motivo |
|---|---|---|---|
| :110 | Aún no hay imagen del Tipi. | Aún no hay imagen. | SOBRA-TIPI (bajo el título «Mi Tipi») |
| :133 | aria-label «Descargar imagen del Tipi» | aria-label «Descargar imagen» | SOBRA-TIPI |

Sin cambio: :77 «Mi Tipi» (título de entidad).

### 3. web/components/SceneConsent.tsx (4 líneas)
| Línea | Actual | Propuesto | Motivo |
|---|---|---|---|
| :58 | Diste tu consentimiento para enviar la foto de tu Tipi y los avatares de tus mascotas al servicio de inteligencia artificial. Puedes retirarlo cuando quieras. | Diste tu consentimiento para enviar la foto de tu hogar y los avatares de tus mascotas al servicio de inteligencia artificial. Puedes retirarlo cuando quieras. | ESPACIO-FÍSICO |
| :62 | …se borrarán de inmediato la foto del Tipi que subiste y las imágenes de la escena hechas con tus datos… | …se borrarán de inmediato la foto de tu hogar que subiste y las imágenes de la escena hechas con tus datos… | ESPACIO-FÍSICO |
| :109 | Entiendo y consiento el envío de la foto de mi Tipi y de los avatares… | Entiendo y consiento el envío de la foto de mi hogar y de los avatares… | ESPACIO-FÍSICO |
| :137 | La escena usa fotos de tu Tipi y de tus mascotas solo si das tu consentimiento. | La escena usa fotos de tu hogar y de tus mascotas solo si das tu consentimiento. | ESPACIO-FÍSICO |

Sin cambio: :49 «Consentimiento para la escena».

### 4. web/scene-notice.ts (7 líneas; NO subir NOTICE_VERSION)
| Línea | Actual | Propuesto | Motivo |
|---|---|---|---|
| :21 | …Para dibujar tu Tipi y tus mascotas en pixel art, Tipi envía imágenes a un servicio… | …Para dibujar tu Tipi y tus mascotas en pixel art, enviamos imágenes a un servicio de inteligencia artificial de terceros. Antes de continuar, lee esto. | SOBRA-TIPI (sujeto repetido) |
| :32 | Se envía la foto de tu Tipi, si la subiste y consentiste; … | Se envía la foto de tu hogar, si la subiste y consentiste; … | ESPACIO-FÍSICO |
| :34 | …Tipi vuelve a enviar al proveedor la foto de tu Tipi y las fotos vigentes… | …Tipi vuelve a enviar al proveedor la foto de tu hogar y las fotos vigentes… (resto igual) | ESPACIO-FÍSICO (los «Tipi» sujeto/app se conservan) |
| :60 | Las fotos del Tipi y de las mascotas pueden mostrar personas… | Las fotos de tu hogar y de las mascotas pueden mostrar personas… (resto igual) | ESPACIO-FÍSICO |
| :61 | La imagen de tu Tipi la verán todos los miembros activos del Tipi. … | La imagen de tu Tipi la verán todos sus miembros activos. … | SOBRA-TIPI |
| :67 | La foto del Tipi y las escenas generadas no se incluyen en el respaldo… | La foto de tu hogar y las escenas generadas no se incluyen en el respaldo… | ESPACIO-FÍSICO |
| :69 | …Puedes retirar la imagen generada del Tipi en cualquier momento. | …Puedes retirar la imagen generada en cualquier momento. | SOBRA-TIPI |

Sin cambio: :20 NOTICE_TITLE «Crear la imagen de tu Tipi con inteligencia artificial»; :36, :42, :52, :53, :54, :87, :102 («Tipi» = la app como sujeto).

### 5. web/components/HouseholdPhoto.tsx (11 líneas)
| Línea | Actual | Propuesto | Motivo |
|---|---|---|---|
| :66 | Foto del Tipi | Foto del Hogar | ESPACIO-FÍSICO |
| :76 | Ya hay una foto del Tipi guardada | Ya hay una foto guardada | SOBRA-TIPI |
| :78 | alt «Miniatura de la foto del Tipi» | alt «Miniatura de la foto del hogar» | ESPACIO-FÍSICO |
| :80 | alt «Foto de referencia del Tipi» | alt «Foto de referencia de tu hogar» | ESPACIO-FÍSICO |
| :91 | Aún no hay foto del Tipi. | Aún no hay foto. | SOBRA-TIPI |
| :94 | Solo el propietario del Tipi o un administrador puede cambiar la foto del Tipi. | Solo el propietario o un administrador puede cambiar la foto. | SOBRA-TIPI |
| :98 | ¿Quitar la foto del Tipi? Se borra de inmediato y… | ¿Quitar la foto? Se borra de inmediato y… | SOBRA-TIPI |
| :113 | Elegir foto del Tipi | Elegir foto | SOBRA-TIPI |
| :118 | Subir foto del Tipi | Subir foto | SOBRA-TIPI |
| :252 | …en la escena del Tipi, solo si consientes… | …en la escena, solo si consientes… | SOBRA-TIPI |
| :253 | …en la escena del Tipi se dibuja por especie, raza y sexo… | …en la escena se dibuja por especie, raza y sexo… | SOBRA-TIPI |

Sin cambio: :68 (texto de ayuda ya existente, R8).

### 6. web/components/ShareLinks.tsx (7 líneas)
| Línea | Actual | Propuesto | Motivo |
|---|---|---|---|
| :102 | …Las que añadas después al Tipi no aparecerán. | …Las que añadas después no aparecerán. | SOBRA-TIPI |
| :127 | Varias mascotas del Tipi | Varias mascotas | SOBRA-TIPI (confirmar que no colisione con otra etiqueta igual) |
| :232 | ¿Qué mascotas del Tipi quieres compartir? | ¿Qué mascotas quieres compartir? | SOBRA-TIPI |
| :235 | Todas las mascotas del Tipi (N) | Todas las mascotas (N) | SOBRA-TIPI |
| :342 | rama 2: Varias mascotas del Tipi (rama 1 «Todo el Tipi (N mascotas)» se conserva) | Varias mascotas | SOBRA-TIPI |
| :350 | …si añades o retiras mascotas del Tipi, lo que ve el veterinario cambia. | …si añades o retiras mascotas, lo que ve el veterinario cambia. | SOBRA-TIPI |
| :516 | scopeLabel «N mascotas del Tipi» (rama «Tipi compartido · N mascotas» se conserva) | «N mascotas» | SOBRA-TIPI (cambiar junto con :127 y :342 para mantener coherencia con SharedSummary:211) |

Sin cambio: :100, :105, :125, :317, :415.

### 7. web/pages/HouseholdsPage.tsx (1 línea)
| Línea | Actual | Propuesto | Motivo |
|---|---|---|---|
| :440 | No pudimos cargar las mascotas del Tipi. Recarga la página para intentarlo de nuevo. | No pudimos cargar las mascotas. Recarga la página para intentarlo de nuevo. | SOBRA-TIPI |

Sin cambio: :66, :140, :294, :407-408, :442, :473, :474, :547, :574, :581, :603, :611, :619, :626, :630, :693 (entidad en navegación, formularios, confirmaciones).

### 8. web/role-help.ts (1 línea)
| Línea | Actual | Propuesto | Motivo |
|---|---|---|---|
| :79 | …agrúpalas en un Tipi. Un enlace de Tipi incluye solo las mascotas asignadas a ese Tipi que sean tuyas. | …agrúpalas en un Tipi. El enlace incluye solo las mascotas de ese Tipi que sean tuyas. | SOBRA-TIPI |

### 9. web/household-limit.ts (1 línea)
| Línea | Actual | Propuesto | Motivo |
|---|---|---|---|
| :12 | Ya perteneces al máximo de Tipis permitido. Sal de alguno de tus Tipis antes de crear otro o de aceptar una invitación. | Ya perteneces al máximo de Tipis permitido. Sal de alguno antes de crear otro o de aceptar una invitación. | SOBRA-TIPI |

### 10. web/account-deletion-google.ts (1 línea)
| Línea | Actual | Propuesto | Motivo |
|---|---|---|---|
| :23 | …Transfiere la propiedad o elimina esos Tipis y vuelve a intentarlo. | …Transfiere la propiedad o elimínalos y vuelve a intentarlo. | SOBRA-TIPI |

### 11. admin/parameters-view.ts (4 líneas)
| Línea | Actual | Propuesto | Motivo |
|---|---|---|---|
| :49 | {photoRef} solo puede usarse en el bloque «Tipi con foto» y es obligatorio allí: se sustituye por la foto del Tipi. No lo uses en los demás bloques, salvo en «Preservación de las mascotas». | {photoRef} solo puede usarse en el bloque «Hogar con foto» y es obligatorio allí: se sustituye por la foto del hogar. No lo uses en los demás bloques, salvo en «Preservación de las mascotas». | ESPACIO-FÍSICO (R3) |
| :71 | HOUSEHOLD_WITH_PHOTO: 'Tipi con foto' | 'Hogar con foto' | ESPACIO-FÍSICO (R3) |
| :72 | HOUSEHOLD_GENERIC: 'Tipi sin foto' | 'Hogar sin foto' | ESPACIO-FÍSICO (R3, coherencia) |
| :110 | …solo puede ir en el bloque «Tipi con foto». | …solo puede ir en el bloque «Hogar con foto». | ESPACIO-FÍSICO (R3) |

Sin cambio: :32 (RESET_HINT).

### 12. admin/SceneParameterEditors.tsx (1 línea)
| Línea | Actual | Propuesto | Motivo |
|---|---|---|---|
| :299 | …y que {photoRef} solo esté en «Tipi con foto». | …y que {photoRef} solo esté en «Hogar con foto». | ESPACIO-FÍSICO (R3) |

## Líneas sin cambio (OK)
web/components/HomeSceneImage.tsx:23, HouseholdAlbum.tsx:26, PetForm.tsx:340/346/349, PetAssignments.tsx:81/83, TransferOwnership.tsx:42/102, CarePanel.tsx:651, SharedSummary.tsx:211, LegalLayout.tsx:23, pages/AboutPage.tsx:74/77, AppShell.tsx:75-79, PetsPage.tsx:246, BackupPage.tsx:158/172, AccountPage.tsx:249/290, AccountStatusPage.tsx:14-15, ChooseUsernamePage.tsx:40, view-model.ts:389, schema-messages.ts:28, emergency-texts.ts:11, admin/AdminPortal.tsx, brand.ts. Todas nombran la entidad o la app una sola vez o son identificadores.

## Total
scene-view 8 + SceneBlock 2 + SceneConsent 4 + scene-notice 7 + HouseholdPhoto 11 + ShareLinks 7 + HouseholdsPage 1 + role-help 1 + household-limit 1 + account-deletion-google 1 + parameters-view 4 + SceneParameterEditors 1 = **48 líneas en 12 archivos**.

## Riesgos residuales
1. Concordancia: scene-view.ts:47 («generarlo») solo se lee bien tras :46; si se compone suelta en ariaLabel, usar «Puedes volver a generar la imagen para ver los cambios.».
2. Naturalidad en el aviso: «foto de tu hogar» siempre con «tu», nunca como sujeto; «Tipi» queda como sujeto institucional.
3. SceneBlock:133 «Descargar imagen»: genérico para lectores de pantalla; hay una imagen por bloque, aceptable.
4. Tests con cadenas literales (revisar/actualizar en el mismo commit): t877, t879, t961, t968, t1308, household-limit, role-help, ShareLinks/SharedSummary, HouseholdPhoto, scene-view, y los e2e (Playwright) que busquen «Crear imagen del Tipi» o «Foto del Tipi».
5. Escáner acotado: grep de las cadenas viejas en src/presentation/ y tests/ tras aplicar, más `npx tsc --noEmit`.
