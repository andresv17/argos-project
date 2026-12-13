# Borrador consolidado único · Términos y Política · bump legal de cierre (Feature 023, T3808)

- Fecha: 2026-12-11 (actualizado tras decisiones de Neo). Autor: `/rama` (subagente). Rama `023-invitaciones-carne-novedades`. Tarea: T3808 (`specs/023-invitaciones-carne-novedades-pulido/tasks.md:73`).
- Estado: **BORRADOR aprobado por Neo como borrador para abogado**. No es texto definitivo: lo revisa un abogado antes de publicar. **No es dictamen jurídico.**
- Este documento **no edita** `src/presentation/web/content/legal/privacy-content.ts`, `terms-content.ts`, `src/domain/legal/legal-documents.ts` ni `TERMS_VERSION`. El bump y el retiro del aviso «Borrador pendiente de revisión» los hace el cierre (sección 5).
- Sin lugares geográficos: este borrador no nombra ciudades, países ni regiones. La jurisdicción, la ley aplicable y el foro los fija el abogado (sección 5, A7).

## 0. Cómo leer las marcas

- **[NEO]**: decisión de Neo (Nivel 2) ya tomada el 2026-12-11. Su numeración 4a–4f está en la sección 4.
- **[ABOG]**: punto que el abogado debe validar. No es dictamen.
- **[COND]**: condición de código o de proceso que debe cumplirse antes de publicar la frase.
- **[VERIF]**: comprobado en el código o en la spec a fecha de hoy (rutas citadas).

## 1. Versión legal que cubre los cambios

- Orden de Neo: **un solo bump consolidado** de `TERMS_VERSION` y `PRIVACY_VERSION`, con la versión de cierre **0.2.0** para ambos documentos. Esta versión solo está escrita aquí; no se aplica en `src/`.
- **Alerta H-CONS-12 (ALTA)**: hoy `LEGAL_DOCUMENTS.terms.version` y `LEGAL_DOCUMENTS.privacy.version` ya están en `0.2.0` (`src/domain/legal/legal-documents.ts:25` y `:33`). Si el texto de 0.2.0 ya se publicó, subirlo a 0.2.0 no cambia nada y no vuelve a pedir la aceptación. Para que los usuarios vuelvan a aceptar, hace falta una versión nueva (por ejemplo 0.3.0). Neo debe confirmar antes de tocar `src/`.
- `TERMS_VERSION` deriva de `LEGAL_DOCUMENTS.terms.version` (`src/domain/auth/terms-acceptance.ts:17`), así que el bump se hace solo en `legal-documents.ts`.
- El texto de §3, §8, §10, §12 y §13 de la Política y de §5 de los Términos se publica solo con ese bump. Hasta entonces, no se publica.

## 2. Mapa de cambios

| # | Apartado | Documento y sección | Acción | Estado |
|---|---|---|---|---|
| a | Foto opcional del cuidador | Política §3 (tres elementos nuevos); Política §10 (línea opcional); Términos §5 (frase opcional) | Añadir | [NEO] frase aprobada (4b, 4e, 4f). [ABOG] bases. [COND] proceso de borrado y saneo |
| a' | §6, «La imagen … la ven todos los miembros» | Política §6 | **Sin cambio** (la frase habla de la imagen de la escena, ver H-CONS-02) | — |
| b | Teléfono de la cuenta en la ficha pública y contacto del lector | Política §3 (teléfono de cuenta); Política §13 (ítem 6 nuevo) | Añadir el teléfono; el contacto del lector ya está en §13 | [NEO] base aprobada (4c). [ABOG] consentimiento. [COND] retirada del consentimiento |
| c | Correo, invitaciones y bajas RFC 8058 | Política §9 y §12 (puntos existentes) | **Sin cambio de texto**. La base del correo de mascotas (§12, línea 315) ya coincide con la aprobada (4d) | [NEO] seis puntos aprobados como borrador para abogado (4a). [ABOG] plazos y bases |
| d | Clave de localStorage `tipi.novedades.visto` | Política §8 (párrafo nuevo tras «No usamos cookies de publicidad…») | Añadir | [ABOG] excepción técnica o consentimiento previo |
| e | Retiro del aviso «Borrador pendiente de revisión» | Política §12, líneas 309 (comentario) y 310 (punto) | Eliminar en el mismo bump | Va con el bump de cierre (sección 5, paso 6) |

## 3. Texto de inserción por apartado

### 3.a Foto opcional del cuidador

**Dónde**: `privacy-content.ts`, sección 3 («Qué datos tratamos», `kind: 'list'`), tras el elemento `Mascotas y ${HP.s}` (línea 49-52) y antes de `Registros técnicos y de auditoría`.

Tres elementos nuevos:

```ts
[
  { strong: 'Foto del cuidador en una acción de cuidado' },
  '. Cuando marcas como hecha una acción de cuidado, puedes adjuntar una foto como prueba. Es opcional: puedes marcar la acción sin foto. Guardamos la imagen, la fecha de subida y la cuenta o el enlace temporal con el que se subió. Quitamos la ubicación y otros metadatos de la imagen antes de guardarla. Base: tu consentimiento en el momento de adjuntarla, que puedes no dar. Su única finalidad es que el propietario de la mascota compruebe que la tarea se hizo. No la enviamos a funciones de inteligencia artificial ni la incluimos en el respaldo de tu cuenta.',
],
[
  { strong: 'Foto del cuidador: quién la ve' },
  '. La ven el titular o co-propietario de la mascota y quien la subió. Tipi no detecta personas: la foto puede mostrar a otras personas o el interior de una casa sin que lo notes. No fotografíes a nadie sin su permiso y, en especial, no fotografíes a menores.',
],
[
  { strong: 'Foto del cuidador: cuánto dura' },
  '. Si la subiste con tu cuenta: Se borra sola cuando termine tu acceso de cuidador a esta mascota o en 90 días, lo que pase primero. Si la subiste con un enlace temporal: Se borra sola cuando termine tu enlace o en 90 días. Con cualquiera de los dos, la foto se borra junto con su registro. Mientras exista, el titular puede verla aunque tú pierdas el acceso. Puedes pedir su borrado escribiendo a {contact}.',
],
```

Notas de texto:

- **«quién la ve»** reproduce la frase aprobada para la UI, palabra por palabra (H-CONS-01, resuelto por la decisión de Neo). Se comprobó contra el código: el titular (principal o co-propietario) ve todas las fotos (`src/application/use-cases/care-action-photo-use-cases.ts:188-191`); la cuenta cuidadora con `BASIC_LOG` ve solo las suyas (`:236-241`); el resto no ve ninguna. [VERIF]
- **«cuánto dura»** reproduce los avisos aprobados en `src/presentation/web/care-photo-view.ts` (commit `5c9bb3d`): la frase de cuenta es `CARE_PHOTO_RETENTION_ACCOUNT`, idéntica. La frase de enlace es el texto del contrato `care-action-photo-0.1.0` (h), que `5c9bb3d` no cambia: sin «lo que pase primero». La regla real (`purgeAfter` = mínimo entre el fin del acceso o del enlace y 90 días) sí es la de «lo que pase primero»; el abogado debe ver esa diferencia (sección 5, A9). [VERIF] [ABOG]
- **«Con cualquiera de los dos, la foto se borra junto con su registro»** y **«el titular puede verla aunque tú pierdas el acceso»** describen la regla de purga y la vista del titular: [VERIF] en la regla de purga (`purgeAfter`, mismo commit de contrato) y en la vista del titular. No son frases de UI aprobadas; quedan en el borrador para revisión de Neo y abogado. [COND]
- **«Puedes pedir su borrado escribiendo a {contact}»**: aprobado por Neo (4b). [COND] V-6: no hay botón de borrado por el propietario (backlog). Debe existir el proceso manual de borrado a petición antes de publicar; si no existe, se quita la frase.
- **«Quitamos la ubicación y otros metadatos»**: [COND] (V-2). `src/domain/images/user-avatar-image.ts:93` conserva solo la orientación EXIF, pero ese código es del avatar. Confirmar que la foto del cuidador pasa por el mismo saneo.
- **«No la enviamos a funciones de inteligencia artificial ni la incluimos en el respaldo»**: aprobada por Neo (4b). [VERIF] por búsqueda: la foto del cuidador no entra en las rutas de IA ni en el respaldo. Falta confirmación en ejecución.
- **Retirada de «Si deshaces la acción de cuidado, la foto se borra también»**: quitada a propósito. Hoy deshacer no purga la foto (MEDIA-2 del informe T3699; H-CONS-05). Si `/keymaker` lo implementa y Neo lo acepta, se puede volver a añadir.

**Línea opcional en §10** («Tus derechos y cómo eliminar tus datos», lista `kind: 'list'`, tras el ítem que empieza por «Restos técnicos»):

```ts
['Si eliminas tu cuenta, las fotos de cuidado que subiste se borran con ella.'],
```

[COND]: solo si se confirma que el borrado de objetos `care/…` se encola al eliminar la cuenta (MEDIA-1 del informe T3699, que el registro de `/keymaker` da por corregida en `0fc094e`; confirmar antes de publicar). Si no, no se añade.

**Frase opcional en Términos §5** («Contenido que subes», `kind: 'p'`, al final de la frase existente):

> Si adjuntas una foto a una acción de cuidado, es una prueba opcional de esa tarea. Antes de subirla, comprueba que no muestra a otras personas sin su permiso.

[ABOG]: en Términos basta una frase de responsabilidad; la base del tratamiento va solo en la Política.

### 3.b Teléfono de la cuenta en la ficha pública y contacto del lector del QR

Hay **dos flujos distintos**, y el texto de la Política debe separarlos.

**Flujo 1: lo que deja el lector (contacto del lector del QR, Bloque G).** [VERIF]
- El lector deja nombre o apodo, un medio de contacto y una nota opcional de hasta 300 caracteres (`specs/023-invitaciones-carne-novedades-pulido/spec.md` D23-14; `contracts/openapi/emergency-finder-contact-0.2.1.openapi.yaml`, `leaveFinderContact`).
- Lo ven solo el propietario y los co-propietarios activos (`listFinderContacts`). El lector no ve ningún dato de la cuenta del dueño más allá de la ficha, y la respuesta del envío es fija (202, sin datos del dueño).
- Se borra a los 45 días (`privacy-content.ts` §13, ítem 4, y REQ-QRC23-004).
- El aviso al dueño es in-app y un correo mínimo (`QR_CONTACT_LEFT`, activo por defecto), sin nombre, medio de contacto ni nota del lector (D23-26 e; §12 «Correo de notificaciones de mascotas» y §13).
- **Conclusión**: la §13 actual describe bien este flujo. No hace falta cambiarla.

**Flujo 2: lo que ve quien escanea la ficha pública (teléfono de la cuenta del titular, Feature 020 y 023).** [VERIF]
- La ficha pública (`src/presentation/web/pages/EmergencyPublicPage.tsx:54` y `:90-100`) muestra el nombre de la mascota, sus alergias críticas y **teléfonos de contacto como texto plano**.
- Los teléfonos salen del **teléfono de la cuenta** de titulares y co-propietarios que dieron su consentimiento de ficha, sin repetir y como máximo dos (`src/application/use-cases/emergency-support.ts:110-122`; `src/domain/platform/feature-012-limits.ts:118`, `MAX_EMERGENCY_PHONES = 2`; `src/application/use-cases/emergency-use-cases.ts:309`).
- Este es el «contacto de emergencia visible para quien escanea». **No es el contacto del lector**: es el número del propietario, publicado a propósito por él.
- **H-CONS-03 (ALTA, cubierto por decisión de Neo)**: la Política ahora describe el teléfono de la cuenta en §3 y en §13 (ítem 6). Base aprobada por Neo (4c): consentimiento expreso del titular, sujeto a abogado (A2).

**Redacción propuesta (dos piezas):**

Pieza 1, en §3 («Qué datos tratamos»), tras el ítem `Cuenta` (línea 42-43), como nuevo ítem de la lista:

```ts
[
  { strong: 'Teléfono (opcional)' },
  ': el número de teléfono de tu cuenta, si lo registras en «Cuenta». Solo se muestra en la ficha pública de emergencia si das tu consentimiento expreso (sección 13).',
],
```

[COND]: confirmar que el teléfono es opcional en el registro y en «Cuenta» (en `AccountPage.tsx` hay una sección «Teléfono»; no se revisó si es obligatorio).

Pieza 2, en §13 («Ficha QR de emergencia»), como ítem 6 nuevo, tras `Tus derechos y cómo pedir el borrado`:

```ts
[
  { strong: 'Ficha pública de emergencia: qué ve quien escanea' },
  '. Si activas el código QR de una mascota y consientes en mostrar tu teléfono, ese número aparece como texto, junto con el nombre de la mascota y sus alergias críticas, a cualquier persona que escanee el código, sin iniciar sesión. Esa publicación se basa en tu consentimiento expreso, que puedes retirar en cualquier momento. Solo se muestran teléfonos de titulares y co-propietarios que lo consintieron, hasta dos, sin repetir. No se muestran tu correo ni los datos de quien dejó un contacto. Si retiras tu consentimiento o desactivas el código, el teléfono deja de mostrarse.',
],
```

Qué cubre cada frase:
- **«no se muestran tu correo ni los datos de quien dejó un contacto»**: [VERIF] por el tipo de la vista pública (`EmergencyCardPublicView`: nombre, alergias críticas y teléfonos, más la foto si existe).
- **«retirar tu consentimiento»**: [COND]. Hay que confirmar que existe la retirada del consentimiento de ficha y que el número deja de salir al retirarlo. Si solo existe desactivar el código, se quita «retirar tu consentimiento» y se deja «desactivas el código».
- **Base del teléfono en la ficha**: consentimiento expreso del titular (aprobado por Neo, 4c), con la versión del aviso que se muestra (`noticeVersion` en `emergency-support.ts`). [ABOG] valida la base y la forma del consentimiento (A2).
- **«sin iniciar sesión»**: [VERIF] la ruta es pública (`/api/emergency/{token}`).

**Precisión opcional en §13, «Quién lo ve»** (ítem 3 actual): sin cambio necesario; el texto actual ya dice que el lector no ve datos de la cuenta del dueño. [VERIF] con `listFinderContacts`.

### 3.c Correo, invitaciones y bajas (RFC 8058)

Revisado el texto vigente contra el código. **No hace falta cambiar el texto de los puntos existentes.** Se mantienen tal cual (§9, línea 233; §12, líneas 306-308 y 311-316), con estas verificaciones:

- **Lista de Novedades opt-in**: la casilla viene sin marcar y se activa al registrarse o en «Mi cuenta → Preferencias de correo» (§12, línea 316). [VERIF]: casilla sin premarcar (revalidación de textos R4).
- **Baja en un clic (RFC 8058)**: el pie de cada correo de lista lleva enlace de baja y cabecera `List-Unsubscribe-Post` (`src/domain/email/list-email-footer.ts:19-21`; adaptador de Resend, `src/infrastructure/adapters/resend-email-sender.adapter.ts:36`; `requireUnsubscribe` en `server.ts:273`). [VERIF] en la revalidación 3 de R4.
- **Queja y rebote**: un rebote duro suprime la dirección para la lista; una queja la suprime para la lista (ámbito MARKETING) y también deja de enviar los avisos de mascotas por correo. El texto de §12 línea 316 dice esto. [VERIF] (`src/application/use-cases/notification-email-dispatch.ts:69`; `src/application/use-cases/novedades-notice.ts:115`).
- **Conservación de la prueba de baja**: 730 días después de la baja; supresiones sin FK a la cuenta. [VERIF] (`src/application/use-cases/maintenance-use-cases.ts:541-557`; migraciones 0076/0077). Los plazos están marcados en la Política como «sujetos a revisión legal» (§10, línea 255-259): [ABOG].
- **Correo de notificaciones de mascotas** (§12, línea 315): el texto vigente ya dice «Base: interés legítimo de seguridad de tu mascota; puedes desactivarlo cuando quieras». Coincide con la base aprobada por Neo (4d). **No hay que cambiar la línea 315.** Su validación por el abogado sigue en la lista (A5). [VERIF]

**Retirada del aviso de borrador**: eliminar la línea 309 (comentario `// BORRADOR 023 …`) y la línea 310 (punto `Borrador pendiente de revisión`) en el mismo bump de cierre. Neo aprobó los seis puntos como borrador para abogado (4a). El abogado puede cambiar esos puntos; si cambia algo, va en un bump posterior.

**Límite de este apartado**: §6 (línea 107 y 159-163, «Qué no se envía») y §12 (línea 297 y 306) contienen referencias de transferencia internacional que ya están en el texto vigente. Este borrador no las repite ni las cambia; la redacción queda para el abogado (A8, H-CONS-09).

### 3.d Clave de localStorage `tipi.novedades.visto`

**Verificado** en `src/presentation/web/novedades-seen.ts` (51 líneas, sin llamadas de red): la clave es `tipi.novedades.visto` (`:11`), el valor es solo la versión MAYOR.MENOR.PARCHE, la lectura y la escritura van en `try/catch`, y no hay ningún identificador ni marca de tiempo. [VERIF]

**Dónde**: `privacy-content.ts`, sección 8 («Cookies»), como párrafo nuevo tras `No usamos cookies de publicidad ni de analítica de terceros…` (línea 217-218):

```ts
{
  kind: 'p',
  segments: ['Además de las cookies, Tipi guarda en el almacenamiento local de tu navegador una sola clave técnica, «tipi.novedades.visto», con el número de la última versión de Novedades que abriste. No contiene datos personales, no se envía a nuestros servidores y puedes borrarla desde la configuración de tu navegador.'],
},
```

Qué cubre cada frase:
- **«no contiene datos personales» y «no se envía a nuestros servidores»**: [VERIF] en la implementación actual. Si `/keymaker` cambia la clave, se cambia el texto.
- **«puedes borrarla desde la configuración de tu navegador»**: [VERIF] por el diseño (borrado de datos del sitio).
- **Encabezado de §8**: la línea 203 dice «Usamos solo cookies técnicas estrictamente necesarias:». Tras el párrafo nuevo la frase queda incompleta. Opción recomendada (solo si el abogado la acepta): cambiar la línea 203 por «Usamos solo cookies técnicas estrictamente necesarias y una clave de almacenamiento local (ver abajo):». [ABOG]
- **Excepción técnica**: si el abogado concluye que la clave no es «estrictamente necesaria», no basta con informar: hará falta consentimiento previo, es decir, no escribir la clave hasta que la persona acepte. Eso cambia la implementación y es decisión de Neo (A3, H-CONS-07).

## 4. Decisiones de Neo (2026-12-11) y pendientes

Numeración 4a–4f asignada en este borrador para trazabilidad.

**Aprobadas por Neo:**
- **4a. Seis puntos de §12** (restablecimiento de clave, avisos de cuenta, resumen a administradores, plazo de los enlaces, correo de notificaciones de mascotas y lista de Novedades): aprobados **como borrador para abogado**. No son texto definitivo.
- **4b. Foto del cuidador**: aprobadas la frase de finalidad, la de no uso en IA ni en respaldo, y la de borrado a petición (con la condición V-6 de la sección 3.a).
- **4c. Base de la ficha pública**: aprobada, sujeta a abogado (consentimiento expreso para el teléfono de la cuenta).
- **4d. Base del correo de mascotas (C3)**: aprobada, interés legítimo con desactivación en cualquier momento. El texto de §12 línea 315 ya lo dice.
- **4e. Frase de retención**: aprobada, alineada con `5c9bb3d` (cuenta: idéntica; enlace: texto del contrato (h), ver A9).
- **4f. Quién la ve**: la frase de UI «La ven el titular o co-propietario de la mascota y quien la subió.» se usa palabra por palabra en §3 (resuelve H-CONS-01).
- **Versión de cierre**: un solo bump de `TERMS_VERSION` y `PRIVACY_VERSION`, con 0.2.0 como propuesta de Neo (ver H-CONS-12 antes de aplicar).
- **Teléfono de la cuenta en la ficha pública**: incluido en §3 y §13 (H-CONS-03), sujeto a abogado.

**Pendientes de Neo (no decididos):**
1. Confirmar 0.2.0 o una versión nueva (H-CONS-12). Esto es previo a tocar `src/`.
2. Existencia del proceso manual de borrado a petición antes de publicar la frase de la foto (V-6). Si no existe, se quita.
3. Existencia de la retirada del consentimiento de ficha pública (sección 3.b, [COND]). Si no existe, se quita «retirar tu consentimiento».
4. Deshacer: si `/keymaker` implementa la purga al deshacer (MEDIA-2), se puede volver a añadir la frase (H-CONS-05).
5. Rótulo del autor de la foto en la vista del propietario (H-RAMA-FOT-04): la Política no lo nombra, pero la UI sí.
6. Confirmar la línea de borrado al eliminar cuenta de la foto (§10 opcional, MEDIA-1).

## 5. Lista final «para abogado»

Marcas claras de base de consentimiento, excepción técnica, plazos y bases. No es dictamen.

**Bases de consentimiento (A1, A2):**
- **A1.** Foto opcional del cuidador (Política §3, tres elementos; Términos §5): base de consentimiento en el momento de adjuntarla, que puede no darse; y el aviso de que puede mostrar a otras personas.
- **A2.** Teléfono de la cuenta en la ficha pública (Política §3 y §13 ítem 6): consentimiento expreso del titular, con la versión del aviso que se muestra. Validar forma y revocación.

**Excepción técnica (A3):**
- **A3.** Clave `tipi.novedades.visto` (Política §8, párrafo nuevo; encabezado de §8 línea 203): ¿excepción de «estrictamente necesario» o consentimiento previo? Si consentimiento, cambio de implementación (decisión de Neo).

**Plazos de retención (A4):**
- **A4.** Plazos marcados en la Política como sujetos a revisión legal: 36 meses (§10), 14 días de respaldo (§10, unificar con la foto, H-CONS-08), 730 días de prueba de baja y de eventos de entrega (§12), 7 días de enlaces de restablecimiento (§12), 45 días del registro del contacto del lector (§13), 90 días y fin de acceso de la foto del cuidador (§3).

**Bases de los seis puntos y del correo (A5, A6):**
- **A5.** Base del correo de notificaciones de mascotas (§12 línea 315): interés legítimo con desactivación en cualquier momento (aprobada por Neo). Validar si basta o si hace falta otra base.
- **A6.** Base y forma de los seis puntos de §12 aprobados como borrador (restablecimiento de clave, avisos de cuenta, resumen a administradores, plazo de los enlaces, correo de mascotas y lista de Novedades).

**Jurisdicción y transferencias (A7, A8):**
- **A7.** Jurisdicción, ley aplicable y foro. No se nombran en este borrador.
- **A8.** Transferencias internacionales y proveedores ya presentes en §6 y §12, incluida la frase de §6 «pendientes de validación legal» para el proveedor Gemini Developer API. No se repiten ni se cambian aquí (H-CONS-09).

**Textos de retención (A9):**
- **A9.** Frase de enlace temporal de la foto del cuidador: el texto de UI y contrato (h) dice «Se borra sola cuando termine tu enlace o en 90 días», sin «lo que pase primero», mientras la regla real es la del mínimo. Confirmar cuál se publica.

**Otros (A10):**
- **A10.** Afirmación de la foto «Quitamos la ubicación y otros metadatos»: confirmar el saneo de la foto del cuidador (V-2). Es un hecho técnico, no una base; el abogado lo lee como garantía.

## 6. Hallazgos (estado actual)

- **H-CONS-01 (ALTA) · RESUELTO**: la frase de UI ya no es la de «quienes tienen acceso»; la decisión de Neo fija «La ven el titular o co-propietario de la mascota y quien la subió». El borrador la usa palabra por palabra (§3.a). Código comprobado: `care-action-photo-use-cases.ts:188-191` y `:236-241`.
- **H-CONS-02 (MEDIA) · cerrado**: el borrador anterior proponía cambiar §6 línea 166. Esa frase habla de la imagen de la escena, no de la foto de la acción (la §6 lo dice en la línea 182). No se cambia.
- **H-CONS-03 (ALTA) · cubierto por decisión de Neo**: teléfono de la cuenta en la ficha pública, en §3 y §13 (3.b). Base sujeta a abogado (A2).
- **H-CONS-04 (MEDIA)**: el texto de la clave de localStorage debe ajustarse si `/keymaker` cambia la clave.
- **H-CONS-05 (ALTA, dependiente)**: la frase de «deshacer» no puede publicarse hasta que la purga al deshacer exista (MEDIA-2).
- **H-CONS-06 (MEDIA)**: la frase de borrado a petición exige un proceso manual antes de publicar (V-6, sección 3.a).
- **H-CONS-07 (MEDIA, ABOG)**: excepción de cookies para la clave de localStorage (A3).
- **H-CONS-08 (MEDIA)**: el texto de §10 («Restos técnicos…») y el de la foto del cuidador dependen del mismo plazo de respaldo (14 días); conviene una sola formulación (A4).
- **H-CONS-09 (ABOG)**: referencias de transferencia ya presentes en §6 y §12; no se repiten aquí (A8).
- **H-CONS-10 (INFO)**: el bump de versión y el retiro del aviso se hacen en el mismo cierre; no se publica un texto sin el otro.
- **H-CONS-11 (INFO) · RESUELTO**: la frase de retención con cuenta está aprobada en `5c9bb3d` y en el borrador (4e). El archivo `claude/texto-retencion-foto-cuidador-cuenta-2026-12-11.md` sigue diciendo «pendiente», pero el commit es posterior.
- **H-CONS-12 (ALTA, nuevo)**: la versión 0.2.0 ya es la vigente en `legal-documents.ts`; el bump a 0.2.0 no cambia nada (sección 1). Neo debe confirmar 0.2.0 u otra versión.
- **H-CONS-13 (MEDIA, nuevo)**: §12 línea 315 ya dice la base aprobada (4d); no hay cambio. Queda solo la validación del abogado (A5).
- **H-CONS-14 (MEDIA, nuevo)**: la frase de enlace de la foto (sección 3.a) no dice «lo que pase primero»; la regla real sí lo implica. Confirmar la copia (A9).

## 7. Secuencia de cierre (no ejecutada aquí)

1. Neo confirma la versión (H-CONS-12) y los pendientes de la sección 4.
2. El abogado valida las marcas [ABOG] y la lista de la sección 5 (A1–A10).
3. `/keymaker` o el cierre edita `privacy-content.ts` (§3, §8, §10 opcional, §12 retirada de líneas 309-310, §13 ítem 6) y `terms-content.ts` (§5, frase opcional). **Sin edición en este borrador.**
4. Bump de `src/domain/legal/legal-documents.ts` (`terms` y `privacy`), con la versión que confirme Neo; `TERMS_VERSION` se deriva solo.
5. Revisar los pines de versión legal en `tests/` (no revisado aquí) y correr los gates de la etapa correspondiente.
6. Retiro del aviso «Borrador pendiente de revisión» en el mismo bump; T3808 pasa a revisión. No se marca `[x]`.

## 8. Qué no se hizo

- No se editó `privacy-content.ts`, `terms-content.ts`, `legal-documents.ts`, `TERMS_VERSION`, `src/`, `tests/`, `contracts/`, `src/generated/**`, `package.json` ni los archivos sin commitear de Neo.
- No hay firmas, `[x]`, push, terraform ni gcloud.
- No es dictamen jurídico. Los textos necesitan aprobación final de Neo (Nivel 2) y revisión de abogado antes de entrar en la Política o en los Términos.

## Decisiones de Neo (Logos, 2026-12-11)
1. **H-CONS-12 (versión de cierre): `0.3.0`** para `TERMS_VERSION` y `PRIVACY_VERSION`, porque `0.2.0` ya es la vigente en `src/domain/legal/legal-documents.ts`. Se aplica en un solo bump consolidado cuando Neo y el abogado cierren T3808. Sustituye la propuesta de 0.2.0 de las líneas 17 y 171.
2. **Frase de visibilidad de la foto del cuidador:** se queda en ambos lugares (selector del cuidador e historial del dueño).
3. **A1..A10:** quedan en revisión legal externa de Neo antes de retirar el aviso de borrador.
4. **Sección 4 (V-6, retirada de consentimiento de ficha, H-CONS-05, H-RAMA-FOT-04, MEDIA-1):** se revisan junto con la firma de T3808.
