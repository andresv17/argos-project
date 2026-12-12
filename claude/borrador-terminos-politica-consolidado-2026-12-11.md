# Borrador consolidado único · Términos y Política · bump legal de cierre (Feature 023, T3808)

- Fecha: 2026-12-11. Autor: `/rama` (subagente). Rama `023-invitaciones-carne-novedades`. Tarea: T3808 (`specs/023-invitaciones-carne-novedades-pulido/tasks.md:73`).
- Estado: **BORRADOR, sin aprobar**. Texto legal de Nivel 2: lo aprueba Neo, y lo revisa un abogado. **No es dictamen jurídico.**
- Este documento **no edita** `src/presentation/web/content/legal/privacy-content.ts`, `terms-content.ts`, `src/domain/legal/legal-documents.ts` ni `TERMS_VERSION`. El bump y el retiro del aviso «Borrador pendiente de revisión» los hace el cierre tras la revisión legal (sección 5).
- Sin lugares geográficos: este borrador no nombra ciudades, países ni regiones de sede. La jurisdicción y la ley aplicable las fija el abogado.

## 0. Cómo leer las marcas

- **[NEO]**: decisión de Neo (Nivel 2) antes de publicar.
- **[ABOG]**: punto que el abogado debe validar. No es dictamen.
- **[COND]**: condición de código o de proceso que debe cumplirse antes de publicar la frase.
- **[VERIF]**: comprobado en el código o en la spec a fecha de hoy (rutas citadas).

## 1. Versión legal que cubre los cambios

- Hoy `LEGAL_DOCUMENTS.terms.version` y `LEGAL_DOCUMENTS.privacy.version` están en `0.2.0` (`src/domain/legal/legal-documents.ts:25` y `:33`). `TERMS_VERSION` deriva de `LEGAL_DOCUMENTS.terms.version` (`src/domain/auth/terms-acceptance.ts:17`), así que el bump se hace solo en `legal-documents.ts`.
- La `0.2.0` corresponde al texto anterior. Ningún cambio de este borrador tiene versión propia hasta el bump de cierre. [NEO] confirma el número (propuesta: subir ambos documentos a la misma versión, porque ambos cambian).
- Los textos de §3, §8, §12 y §13 de la Política y de §5 de los Términos quedan cubiertos solo por la versión que fije el cierre. Hasta entonces, no se publican.

## 2. Mapa de cambios

| # | Apartado | Documento y sección | Acción | Estado de la frase |
|---|---|---|---|---|
| a | Foto opcional del cuidador (ALTA-3) | Política §3 (tres elementos nuevos); Política §10 (línea opcional); Términos §5 (frase opcional) | Añadir | [NEO] + [ABOG] + [COND] |
| a' | §6, «La imagen … la ven todos los miembros» | Política §6 | **Sin cambio** (corrige el borrador anterior, ver H-CONS-02) | — |
| b | Contacto del lector del QR y teléfonos de la ficha pública | Política §13 (ítem 6 nuevo); Política §3 (teléfono de cuenta) | Añadir | [NEO] + [ABOG] + [COND] |
| c | Correo, invitaciones y bajas RFC 8058 | Política §9 y §12 (puntos existentes) | **Sin cambio de texto**; retirar el aviso de borrador (§12, dos líneas) | [NEO] aprueba los seis puntos antes de retirar el aviso |
| d | Clave de localStorage `tipi.novedades.visto` | Política §8 (párrafo nuevo tras «No usamos cookies de publicidad…») | Añadir | [ABOG] decide si basta la información o hace falta consentimiento previo |
| e | Retiro del aviso «Borrador pendiente de revisión» | Política §12, líneas 309 (comentario) y 310 (punto) | Eliminar | [NEO] tras aprobar los seis puntos (T3808) |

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
  '. La ven quien la subió con su cuenta y el propietario de la mascota (el principal o un co-propietario). Los demás miembros del hogar no la ven, aunque tengan acceso a la mascota. Tipi no detecta personas: la foto puede mostrar a otras personas o el interior de una casa sin que lo notes. No fotografíes a nadie sin su permiso y, en especial, no fotografíes a menores.',
],
[
  { strong: 'Foto del cuidador: cuánto dura' },
  '. Si la subiste con tu cuenta, se borra sola, junto con su registro de foto, cuando termine tu acceso de cuidador a esa mascota o en 90 días, lo que pase primero. Si la subiste con un enlace temporal, se borra sola cuando termine tu enlace o en 90 días, lo que pase primero. Mientras exista, el propietario puede verla aunque tú pierdas el acceso. Puedes pedir su borrado escribiendo a {contact}.',
],
```

Qué cubre cada frase y de dónde sale:

- **Frase de finalidad y de no uso en IA ni respaldo** («No la enviamos a funciones de inteligencia artificial ni la incluimos en el respaldo»): [COND]. Verificado por búsqueda (la foto del cuidador no entra en las rutas de IA ni en el respaldo), pero falta confirmación en ejecución. Si Neo no lo confirma, se quita la frase.
- **«Quitamos la ubicación y otros metadatos»**: [COND] (V-2). `src/domain/images/user-avatar-image.ts:93` conserva solo la orientación EXIF, pero ese código es del avatar. Confirmar que la foto del cuidador pasa por el mismo saneo.
- **«Quién la ve»**: [VERIF] contra `src/application/use-cases/care-action-photo-use-cases.ts:188-191` y `:236-241`. El titular (principal o co-propietario) ve todas; la cuenta cuidadora con `BASIC_LOG` ve solo las suyas; el resto no ve ninguna. Ver H-CONS-01: la frase aprobada para la UI dice otra cosa.
- **«Cuánto dura»**: la regla de fin es la del contrato `care-action-photo-0.1.0` (regla (b), `purgeAfter` = mínimo entre 90 días y el fin del acceso o del enlace). La frase de cuenta es el texto aprobado por Neo para la UI (`claude/texto-retencion-foto-cuidador-cuenta-2026-12-11.md`, sección 1), con «junto con su registro de foto» añadido. La frase de enlace es la de la copia (h) del mismo contrato. [NEO] aprueba la versión para la Política, que es un texto legal y no solo de UI.
- **«… puedes pedir su borrado escribiendo a {contact}»**: [COND] (V-6). No hay botón de borrado por el propietario (backlog). Si el proceso manual de borrado a petición no existe antes de publicar, se quita la última frase. [NEO].
- **Retirada de «Si deshaces la acción de cuidado, la foto se borra también»**: quitada a propósito. Hoy deshacer no purga la foto (MEDIA-2 del informe T3699). Si `/keymaker` lo implementa y Neo lo acepta, se puede volver a añadir.

**Línea opcional en §10** («Tus derechos y cómo eliminar tus datos», lista `kind: 'list'`, tras el ítem que empieza por «Restos técnicos»):

```ts
['Si eliminas tu cuenta, las fotos de cuidado que subiste se borran con ella.'],
```

[COND]: solo si se confirma que el borrado de objetos `care/…` se encola al eliminar la cuenta (MEDIA-1 del informe T3699, que el registro de `/keymaker` da por corregida en `0fc094e`; confirmar antes de publicar). Si no, no se añade.

**Frase opcional en Términos §5** («Contenido que subes», `kind: 'p'`, al final de la frase existente):

> Si adjuntas una foto a una acción de cuidado, es una prueba opcional de esa tarea. Antes de subirla, comprueba que no muestra a otras personas sin su permiso.

[ABOG]: en Términos basta una frase de responsabilidad; si el abogado quiere la base del tratamiento, va solo en la Política.

### 3.b Contacto del lector del QR y teléfonos de la ficha pública

Antes de redactar, se verificó qué ve cada uno. Hay **dos flujos distintos**, y el texto de la Política debe separarlos.

**Flujo 1: lo que deja el lector (contacto del lector del QR, Bloque G).** [VERIF]
- El lector deja nombre o apodo, un medio de contacto y una nota opcional de hasta 300 caracteres (`specs/023-invitaciones-carne-novedades-pulido/spec.md` D23-14; `contracts/openapi/emergency-finder-contact-0.2.1.openapi.yaml`, `leaveFinderContact`).
- Lo ven solo el propietario y los co-propietarios activos (`listFinderContacts`). El lector no ve ningún dato de la cuenta del dueño más allá de la ficha, y la respuesta del envío es fija (202, sin datos del dueño).
- Se borra a los 45 días (`privacy-content.ts` §13, ítem 4, y REQ-QRC23-004).
- El aviso al dueño es in-app y un correo mínimo (`QR_CONTACT_LEFT`, activo por defecto), sin nombre, medio de contacto ni nota del lector (D23-26 e; §12 «Correo de notificaciones de mascotas» y §13).
- **Conclusión**: la §13 actual describe bien este flujo. No hace falta cambiarla.

**Flujo 2: lo que ve quien escanea la ficha pública (contacto de emergencia del titular, Feature 020 y 023).** [VERIF]
- La ficha pública (`src/presentation/web/pages/EmergencyPublicPage.tsx:54` y `:90-100`) muestra el nombre de la mascota, sus alergias críticas y **teléfonos de contacto como texto plano**.
- Los teléfonos salen del **teléfono de la cuenta** de titulares y co-propietarios que dieron su consentimiento de ficha, sin repetir y como máximo dos (`src/application/use-cases/emergency-support.ts:110-122`; `src/domain/platform/feature-012-limits.ts:118`, `MAX_EMERGENCY_PHONES = 2`; `src/application/use-cases/emergency-use-cases.ts:309`).
- Este es el «contacto de emergencia visible para quien escanea». **No es el contacto del lector**: es el número del propietario, publicado a propósito por él.
- **H-CONS-03 (ALTA)**: la Política no menciona el teléfono de la cuenta (ni en §3, ni en ningún otro punto; no hay ninguna aparición de «teléfono» en `privacy-content.ts` ni en `terms-content.ts`) y no describe que se publica en la ficha pública. Hay que añadirlo.

**Redacción propuesta (dos piezas):**

Pieza 1, en §3 («Qué datos tratamos»), tras el ítem `Cuenta` (línea 42-43), como nuevo ítem de la lista:

```ts
[
  { strong: 'Teléfono (opcional)' },
  ': el número de teléfono de tu cuenta, si lo registras en «Cuenta». Solo se muestra en la ficha pública de emergencia si das tu consentimiento (sección 13).',
],
```

[COND]: confirmar que el teléfono es opcional en el registro y en «Cuenta» (en `AccountPage.tsx` hay una sección «Teléfono»; no se revisó si es obligatorio).

Pieza 2, en §13 («Ficha QR de emergencia»), como ítem 6 nuevo, tras `Tus derechos y cómo pedir el borrado`:

```ts
[
  { strong: 'Ficha pública de emergencia: qué ve quien escanea' },
  '. Si activas el código QR de una mascota y consientes en mostrar tu teléfono, ese número aparece como texto, junto con el nombre de la mascota y sus alergias críticas, a cualquier persona que escanee el código, sin iniciar sesión. Solo se muestran teléfonos de titulares y co-propietarios que lo consintieron, hasta dos, sin repetir. No se muestran tu correo ni los datos de quien dejó un contacto. Puedes retirar tu consentimiento o desactivar el código en cualquier momento, y el teléfono deja de mostrarse.',
],
```

Qué cubre cada frase:
- **«no se muestran tu correo ni los datos de quien dejó un contacto»**: [VERIF] por el tipo de la vista pública (`EmergencyCardPublicView`: nombre, alergias críticas y teléfonos, más la foto si existe).
- **«Puedes retirar tu consentimiento o desactivar el código… el teléfono deja de mostrarse»**: [COND]. Hay que confirmar que existe la retirada del consentimiento de ficha y que el número deja de salir al retirarlo. Si solo existe desactivar el código, se quita «retirar tu consentimiento».
- **Base legal del teléfono en la ficha**: el consentimiento expreso del titular (con la versión del aviso que se muestra; `noticeVersion` en `emergency-support.ts`). [ABOG] valida la base y la forma del consentimiento.
- **«sin iniciar sesión»**: [VERIF] la ruta es pública (`/api/emergency/{token}`).

**Precisión opcional en §13, «Quién lo ve»** (ítem 3 actual): sin cambio necesario; el texto actual ya dice que el lector no ve datos de la cuenta del dueño. [VERIF] con `listFinderContacts`.

### 3.c Correo, invitaciones y bajas (RFC 8058)

Revisado el texto vigente contra el código. **No hace falta cambiar el texto de los puntos existentes.** Se mantienen tal cual (§9, línea 233; §12, líneas 306-308 y 311-316), con estas verificaciones:

- **Lista de Novedades opt-in**: la casilla viene sin marcar y se activa al registrarse o en «Mi cuenta → Preferencias de correo» (§12, línea 316). [VERIF]: casilla sin premarcar (revalidación de textos R4).
- **Baja en un clic (RFC 8058)**: el pie de cada correo de lista lleva enlace de baja y cabecera `List-Unsubscribe-Post` (`src/domain/email/list-email-footer.ts:19-21`; adaptador de Resend, `src/infrastructure/adapters/resend-email-sender.adapter.ts:36`; `requireUnsubscribe` en `server.ts:273`). [VERIF] en revalidación 3 de R4.
- **Queja y rebote**: un rebote duro suprime la dirección para la lista; una queja la suprime para la lista (ámbito MARKETING) y también deja de enviar los avisos de mascotas por correo. El texto de §12 línea 316 dice esto. [VERIF] (`src/application/use-cases/notification-email-dispatch.ts:69`; `src/application/use-cases/novedades-notice.ts:115`).
- **Conservación de la prueba de baja**: 730 días después de la baja; supresiones sin FK a la cuenta. [VERIF] (`src/application/use-cases/maintenance-use-cases.ts:541-557`; migraciones 0076/0077). Los plazos están marcados en la Política como «sujetos a revisión legal» (§10, línea 255-259): [ABOG].
- **Correo de notificaciones de mascotas** (§12, línea 315): cumple lo verificado (catálogo cerrado, sin datos clínicos ni microchip). La base «interés legítimo de seguridad de tu mascota» sigue abierta: **[NEO] y [ABOG] (C3 de R3)**.

**Retirada del aviso de borrador (T3808)**: eliminar la línea 309 (comentario `// BORRADOR 023 …`) y la línea 310 (punto `Borrador pendiente de revisión`). Solo después de que Neo apruebe los seis puntos que describía (restablecimiento de clave, avisos de cuenta, resumen a administradores, plazo de los enlaces, correo de notificaciones de mascotas y lista de Novedades). [NEO].

**Límite de este apartado**: §6 (línea 107 y 159-163, «Qué no se envía») y §12 (línea 297 y 306) contienen referencias geográficas y de transferencia internacional que ya están en el texto vigente. Este borrador no las repite ni las cambia; la redacción queda para el abogado (H-CONS-09).

### 3.d Clave de localStorage `tipi.novedades.visto`

**Verificado** en `src/presentation/web/novedades-seen.ts` (51 líneas, sin llamadas de red): la clave es `tipi.novedades.visto` (`:11`), el valor es solo la versión MAYOR.MENOR.PARCHE, la lectura y la escritura van en `try/catch`, y no hay ningún identificador ni marca de tiempo. Queda confirmado lo que pedía la nota de `/rama`.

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
- **Encabezado de §8**: la línea 203 dice «Usamos solo cookies técnicas estrictamente necesarias:». Tras el párrafo nuevo, la frase queda incompleta. Opción recomendada (solo si el abogado la acepta): cambiar la línea 203 por «Usamos solo cookies técnicas estrictamente necesarias y una clave de almacenamiento local (ver abajo):». [ABOG].
- **Excepción de «estrictamente necesario»**: la decisión es del abogado (H-CONS-07). Si concluye que hace falta consentimiento previo, el texto no basta: habría que cambiar la implementación (no escribir la clave hasta que la persona acepte). Eso es una decisión de Neo.

## 4. Afirmaciones que dependen de Neo o del abogado

**Neo (Nivel 2):**
1. Número de la versión legal de cierre (propuesta: subir ambos documentos a la misma versión).
2. Aprobar los seis puntos del aviso de borrador antes de retirarlo (T3808).
3. Frase de finalidad y de no uso en IA o respaldo de la foto del cuidador (3.a). Confirmar o retirar.
4. Frase de «puedes pedir su borrado escribiendo a {contact}»: existe el proceso manual antes de publicar (V-6). Si no, se quita.
5. Rótulo del autor de la foto en la vista del propietario (H-RAMA-FOT-04): el historial muestra el nombre de quien subió la foto. La Política no lo nombra, así que el texto no depende de esa decisión, pero la UI sí.
6. Teléfono de la cuenta y su publicación en la ficha pública (3.b): aprobar la inclusión (H-CONS-03).
7. Base de la «interés legítimo» en el correo de notificaciones de mascotas (§12, línea 315, C3 de R3).
8. Si el abogado pide consentimiento previo para localStorage, aceptar el cambio de implementación.
9. Confirmar si la frase de «Deshacer» vuelve a entrar cuando `/keymaker` implemente la purga al deshacer (MEDIA-2).
10. Estado de la frase aprobada de retención: el archivo `claude/texto-retencion-foto-cuidador-cuenta-2026-12-11.md` dice «pendiente de aprobación de Neo», y la tarea la describe como aprobada. Confirmar cuál es el estado real (H-CONS-11).

**Abogado (no es dictamen de este borrador):**
1. Base legal y forma del consentimiento para la foto del cuidador (3.a) y para el teléfono en la ficha pública (3.b).
2. Jurisdicción, ley aplicable y foro (la fija el abogado; no se nombra aquí).
3. Régimen de la clave de localStorage (3.d): información o consentimiento previo.
4. Plazos marcados como «sujetos a revisión legal» en §10 (36 meses, 14 días de respaldo, 730 días de prueba de baja) y en §12 (plazos de retención de sugerencias, asistente y enlaces).
5. Referencias geográficas y transferencias ya vigentes en §6 y §12 (no se repiten aquí). Hoy §6 dice además «pendientes de validación legal» para el proveedor Gemini Developer API; sigue abierto.
6. Base del correo de notificaciones de mascotas (§12, línea 315).

## 5. Secuencia de cierre (no ejecutada aquí)

1. Neo aprueba o corrige las decisiones de la sección 4.
2. El abogado valida las marcas [ABOG].
3. `/keymaker` o el cierre edita `privacy-content.ts` (§3, §8, §10 opcional, §12 retirada de líneas 309-310, §13 ítem 6) y `terms-content.ts` (§5, frase opcional). **Sin edición en este borrador.**
4. Bump de `src/domain/legal/legal-documents.ts` (`terms` y `privacy`); `TERMS_VERSION` se deriva solo.
5. Revisar los pines de versión legal en `tests/` (no revisado aquí) y correr los gates de la etapa correspondiente.
6. Solo entonces se retira el aviso «Borrador pendiente de revisión» y T3808 pasa a revisión.

## 6. Hallazgos nuevos (para el registro)

- **H-CONS-01 (ALTA, texto de UI)**: la frase aprobada de la UI «solo la ven quienes tienen acceso a esta mascota» no coincide con el código. Solo ven la foto el titular (principal o co-propietario) y, en el caso de la cuenta cuidadora, la propia cuenta con `BASIC_LOG`. Quien tiene acceso sin ser titular ni autor no la ve. Propuesta: que `/sati` corrija la copia, o que Neo la apruebe con esa precisión.
- **H-CONS-02 (MEDIA, corrección de mi borrador anterior)**: el borrador `claude/borrador-politica-foto-cuidador-2026-12-11.md` (sección 3) proponía añadir a §6 línea 166 una excepción para la foto del cuidador. La frase se refiere a la **imagen de la escena**, no a la foto de la acción (la misma §6 lo dice en la línea 182, «la foto del hogar y las escenas generadas»). La foto del cuidador no contradice esa frase; por eso no se cambia. Esta corrección sustituye la sección 3 de ese borrador.
- **H-CONS-03 (ALTA)**: teléfono de la cuenta y su publicación en la ficha pública sin cobertura en la Política (3.b).
- **H-CONS-04 (MEDIA)**: el texto de la clave de localStorage debe ajustarse si `/keymaker` cambia la clave.
- **H-CONS-05 (ALTA, dependiente)**: la frase de «deshacer» no puede publicarse hasta que la purga al deshacer exista (MEDIA-2).
- **H-CONS-06 (MEDIA)**: el borrador de la foto del cuidador (sección 5, V-6) exige un proceso de borrado a petición antes de publicar.
- **H-CONS-07 (MEDIA, ABOG)**: la excepción de cookies para la clave de localStorage (3.d).
- **H-CONS-08 (MEDIA)**: el texto de §10 («Restos técnicos…») y el de la foto del cuidador dependen del mismo plazo de respaldo (14 días); conviene una sola formulación.
- **H-CONS-09 (ABOG)**: referencias geográficas y de transferencia ya presentes en el texto vigente de §6 y §12; no se repiten aquí.
- **H-CONS-10 (INFO)**: el bump de versión y el retiro del aviso se hacen en el mismo cierre; no se publica un texto sin el otro.
- **H-CONS-11 (INFO)**: estado de la frase aprobada de retención (ver sección 4, punto 10).

## 7. Qué no se hizo

- No se editó `privacy-content.ts`, `terms-content.ts`, `legal-documents.ts`, `TERMS_VERSION`, `src/`, `tests/`, `contracts/`, `src/generated/**`, `package.json` ni los archivos sin commitear de Neo.
- No hay firmas, `[x]`, push, terraform ni gcloud.
- No es dictamen jurídico. Los textos necesitan aprobación de Neo (Nivel 2) y revisión de abogado antes de entrar en la Política o en los Términos.
