# Borrador de Política de Privacidad · foto opcional del cuidador (Feature 023, Bloque I, [GH:#112])

- Fecha: 2026-12-11. Autor: `/rama` (subagente). Rama `023-invitaciones-carne-novedades`.
- Estado: **BORRADOR, sin aprobar**. Texto legal de Nivel 2: lo aprueba Neo, y lo revisa un abogado. **No es dictamen jurídico.** La jurisdicción (Ley 1581 de 2012 u otra) la valida un abogado; el texto usa la variable `{jurisdiction}` ya existente en `privacy-content.ts` §10.
- Fuentes: `claude/informe-rama-T3699-retencion-bloque-i-2026-12-11.md` (ALTA-3, referencias a `privacy-content.ts:166` y `:303`); `claude/texto-retencion-foto-cuidador-cuenta-2026-12-11.md` (aprobado por Neo tal cual); `spec.md:223` (REQ-FOT23-003, incluye `ACCOUNT_DELETED`); `src/domain/care/care-action-photo.ts` (`carePhotoPurgeAfter`); `src/domain/images/user-avatar-image.ts:93` (solo conserva la orientación EXIF).
- Este documento no edita `privacy-content.ts` ni `legal-documents.ts`. El bump de versión de cierre lo hace otra tarea.

## 1. Cambios propuestos (lista)

1. **§3 «Qué datos tratamos»**: añadir tres elementos nuevos a la lista, tras el elemento «Mascotas y …» (línea ~50-51 de `privacy-content.ts`). Redacción en la sección 2.
2. **§6, línea 166**: corregir la frase «La imagen … la ven todos los miembros activos …». Se añade la excepción de la foto del cuidador. Redacción en la sección 3.
3. **§10 (opcional)**: una línea sobre el borrado de las fotos de cuidado al eliminar la cuenta. Solo si se verifica la cola de objetos (ver sección 5, V-4). Redacción en la sección 4.
4. **Sin cambio** en `privacy-content.ts:303` (copias de 14 días de la sección 12, asunto de IA y correo) ni en el resto de §12. Las copias de la foto del cuidador siguen la frase general de §10 («restos técnicos… respaldos… retención acotada»), sin plazo nuevo.
5. **Sin cambio** en la versión legal. El bump lo hace la tarea de cierre, junto con el resto de textos.

## 2. Redacción exacta: §3 «Qué datos tratamos» (tres elementos nuevos de la lista)

Forma de cada elemento: igual que los existentes de la lista (array de segmentos; `strong` para la etiqueta).

**Elemento A (datos y base):**

```ts
[
  { strong: 'Foto del cuidador en una acción de cuidado' },
  '. Cuando marcas como hecha una acción de cuidado de una mascota, puedes adjuntar una foto como prueba. Es opcional y se pide en el momento: puedes marcar la acción sin foto. Guardamos la imagen, la fecha de subida y la cuenta o el enlace temporal con el que se subió. Quitamos los datos de ubicación y otros metadatos de la imagen (por ejemplo, el GPS) antes de guardarla; solo conservamos su orientación. Base: tu consentimiento en el momento de adjuntarla, que puedes no dar. Finalidad única: que la persona propietaria de la mascota pueda comprobar que la tarea se hizo. No la usamos para ninguna otra cosa: no la enviamos a funciones de inteligencia artificial ni la incluimos en el respaldo de tu cuenta.',
],
```

**Elemento B (quién la ve y personas que aparecen):**

```ts
[
  { strong: 'Foto del cuidador: quién la ve' },
  '. La ven solo quien la subió y la persona propietaria de la mascota. No la ven otros miembros del hogar ni los cuidadores de otras mascotas. La foto puede mostrar a otras personas o el interior de una casa sin que lo notes: Tipi no detecta personas. No fotografíes a nadie sin su permiso y, en especial, no fotografíes a menores.',
],
```

**Elemento C (plazo y derechos):**

```ts
[
  { strong: 'Foto del cuidador: cuánto dura' },
  '. Se borra sola, junto con su registro, cuando termina tu acceso de cuidado a esa mascota (si la subiste con tu cuenta), cuando deja de valer el enlace temporal con el que la subiste (si la subiste con enlace) o a los 90 días desde que la subiste, lo que pase primero. Si deshaces la acción de cuidado, la foto se borra también. Mientras exista, la persona propietaria de la mascota puede verla aunque tú pierdas el acceso. Al borrarla, se elimina la imagen y su registro; los restos técnicos de los respaldos siguen el plazo general de la sección 10. Puedes pedir su borrado escribiendo a {contact}.',
],
```

Notas de redacción: no hay horas concretas (el barrido es cada 15 minutos y la lectura se corta al vencer). No aparece «enlace de cuidador» como única referencia. Se usa «cuenta» o «enlace temporal» según el caso. El texto aprobado de la cuenta («lo que pase primero») coincide con el de la sección 1 de `texto-retencion-foto-cuidador-cuenta-2026-12-11.md`.

## 3. Redacción exacta: §6, línea 166 (corrección)

Sustituir, en el mismo párrafo, esta parte:

- Antes: `: Tipi no detecta personas, y las fotos pueden mostrar a alguien sin que lo notes, en especial menores. La imagen ${HP.del} la ven todos los miembros activos ${HP.del}.`
- Después: `: Tipi no detecta personas, y las fotos pueden mostrar a alguien sin que lo notes, en especial menores. La imagen ${HP.del} la ven todos los miembros activos ${HP.del}. Esa regla no vale para la foto del cuidador de una acción de cuidado, que describe la sección 3: esa la ven solo quien la subió y la persona propietaria de la mascota.`

Motivo: el código (`care-action-photo-use-cases.ts`, visibilidad de titular y autor) no da la foto del cuidador a los miembros del hogar. La frase anterior dice lo contrario para esa categoría.

## 4. Redacción opcional: §10 «Tus derechos y cómo eliminar tus datos» (nueva línea de la lista)

Solo si se cumple V-4 de la sección 5.

```ts
['Si eliminas tu cuenta, las fotos de cuidado que subiste se borran con ella, en la misma operación que tus demás datos.'],
```

## 5. Verificaciones previas a la aprobación (no resueltas aquí)

- **V-1 Purga al deshacer (bloqueante para la frase «Si deshaces la acción…»).** Hoy el deshacer no purga la foto (MEDIA-2 del informe T3699; ningún código de deshacer llama a la purga). Sin implementarlo, **quitar** la frase «Si deshaces la acción de cuidado, la foto se borra también» del elemento C. Implementarlo es trabajo de `/keymaker` y decisión de Neo.
- **V-2 Metadatos.** `user-avatar-image.ts:93` conserva solo la orientación EXIF. Eso respalda la frase «quitamos… metadatos». Confirmar en el camino de la foto del cuidador antes de aprobar (no comprobado en ejecución).
- **V-3 Sin IA ni respaldo.** La búsqueda de código no encontró la foto del cuidador en las rutas de IA (Vertex, escena, asistente) ni en `backup-use-cases.ts` (el informe T3699 ya lo verificó). Confirmar también con Neo antes de la frase «no la enviamos… ni la incluimos en el respaldo».
- **V-4 Borrado al eliminar cuenta (para la sección 4).** `enqueueObjectsOfPet` no encola `care/…` (MEDIA-1 del informe T3699). Las filas caen en cascada, pero el objeto sobrevive hasta la conciliación de 15 minutos. Por eso la frase de §10 es opcional hasta corregir MEDIA-1. La frase de la sección 2 («siguen el plazo general de la sección 10») no depende de ello.
- **V-5 Nombre en el historial.** El prototipo muestra nombres de cuentas y de enlaces en el historial del dueño (H-RAMA-FOT-04). La Política no nombra a nadie, así que el texto no depende de esa decisión. Pendiente de Neo y de `/sati`.
- **V-6 Retirada del consentimiento.** No hay botón de borrado de la foto por el dueño (backlog). El texto promete borrado «por petición a {contact}»: el proceso operativo tiene que existir antes de publicar. Si no existe, quitar la última frase del elemento C.
- **V-7 Base legal.** «Consentimiento en el momento de adjuntarla» debe revisarse con el abogado (Ley 1581 de 2012, autorización previa, expresa e informada). Si el abogado pide otra base, cambia la frase «Base:».
- **V-8 Interacción con §12 y el aviso de correo.** Ninguna de las frases nuevas usa los datos de correo de §12. No hay cruce.

## 6. Qué no se hizo

- No se editó `src/presentation/web/content/legal/privacy-content.ts`, ni `legal-documents.ts`, ni `src/`, `tests/`, `contracts/`, `src/generated/**`.
- No hay firmas, ni `[x]`, ni push, ni terraform o gcloud.
- No es dictamen jurídico. Este texto necesita aprobación de Neo (Nivel 2) y revisión de abogado antes de entrar en la Política.
