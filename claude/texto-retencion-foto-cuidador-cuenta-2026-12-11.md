# Texto de retención de la foto del cuidador con cuenta (Feature 023, Bloque I, #112)

- Autor: `/rama` (propuesta, sin aprobar). Estado: **pendiente de aprobación de Neo** (Nivel 2 para el texto legal; el copy de UI lo aprueba Neo con `/sati`).
- Referencias: `REQ-FOT23-003` (spec.md, Bloque I), regla de fin `x-sdd-derived (b)` y textos `(h)` de `contracts/openapi/care-action-photo-0.1.0.openapi.yaml` (APPROVED, T3692), `claude/prototipos-023-foto-evidencia/foto.html` (sección 2 «Hecha con foto» y sección 5, decisión 6).
- Fuera de alcance de este documento: no edita `src/`, `tests/` ni `contracts/`; no cambia `legal-texts` ni la Política de Privacidad.

## 1. Texto final (cuidador con cuenta, sin enlace)

> La foto sirve como prueba de la tarea y solo la ven quienes tienen acceso a esta mascota. Se borra sola, junto con su registro de foto, cuando termine tu acceso de cuidador a esta mascota o en 90 días, lo que pase primero.

Dos frases. La primera dice qué se guarda y para qué; la segunda, cuánto dura y cuándo se borra. No usa «enlace» (la cuenta no tiene enlace) ni promete una hora concreta, porque el plazo exacto del barrido no está fijado en el contrato.

## 2. Variante para enlace temporal (si aplica)

Copia actual del prototipo y del contrato (h), con la misma regla de «lo que pase primero» para que las dos variantes digan lo mismo:

> Se borra sola cuando termine tu enlace o en 90 días, lo que pase primero.

Es la misma estructura que la versión de cuenta (qué se guarda, cuándo se borra). Antes decía solo «Se borra sola cuando termine tu enlace o en 90 días». Se propone añadir «lo que pase primero» porque es la regla real de `purgeAfter` (mínimo entre vencimiento o revocación del enlace y creación + 90 días).

## 3. Copia exacta para el marcador [TEXTO-RAMA]

Aviso en el paso «Con foto elegida» y en «Hecha con foto» (cuidador con cuenta). Va junto a la foto, siempre visible (contrato (h) y decisión 6 del prototipo):

- **Aviso junto a la foto del cuidador con cuenta (corto, para la vista previa):** `Se borra sola cuando termine tu acceso de cuidador a esta mascota o en 90 días, lo que pase primero.`
- **Aviso en «Hecha con foto» (cuenta):** `Listo. Marcaste la comida como hecha y guardamos la foto. La foto se borra sola cuando termine tu acceso de cuidador a esta mascota o en 90 días, lo que pase primero.`

Nota de copia para el prototipo: `foto.html` **no contiene el literal `[TEXTO-RAMA]`**. Solo aparece en `contracts/openapi/care-action-photo-0.1.0.openapi.yaml:153`. En el prototipo, el único texto de retención es el de enlace (línea 43, «Hecha con foto»), que sirve al cuidador con enlace y no al de cuenta. Propongo que `/sati` añada la variante de cuenta en esa tarjeta y en la vista previa, sin cambiar la variante de enlace.

Texto del dueño (historial, líneas 67 y 75 del prototipo), para que la fila diga lo mismo que el cuidador. Es una sugerencia, no el marcador:

> Foto del cuidador. Se borra sola el {fecha de purgeAfter} o antes, si se revoca el acceso de {nombre del cuidador}.

## 4. Justificación breve (privacidad y legal)

**Qué datos.** (1) La imagen que sube el cuidador. Puede captar de forma incidental personas o el interior del hogar. (2) El vínculo entre la foto y la cuenta del cuidador (`performed_by_user_id`) y la fecha de subida. Sin EXIF ni GPS (REQ-FOT23-002 y contrato (e)).

**Base.** Consentimiento del cuidador en el acto: la foto es opcional (REQ-FOT23-001 y REQ-FOT23-005), el cuidador decide adjuntarla y puede marcar la tarea sin ella. Finalidad única: prueba de que la tarea de cuidado se hizo, vista por el dueño. Quien no tiene acceso a la mascota no la ve (contrato, `getCareActionPhoto`).

**Minimización y plazo.** La regla de purga limita la conservación a lo que dure el acceso de cuidador o 90 días, lo que pase primero. Con esto el dato no sobrevive a la razón por la que existe. `purgeAfter` = mínimo entre `createdAt + 90 días` y el fin del acceso que autorizó la subida. Con cuenta, ese fin es la revocación del acceso a esa mascota o `care_until` si lo tiene; si no tiene fecha de fin, rige solo el plazo de 90 días. El texto de la sección 1 describe exactamente esa regla.

**Cruce con REQ-FOT23-003.** La spec dice «hasta que termine o se revoque **el enlace de cuidador**». Para la cuenta no hay enlace. La regla de fin de la cuenta está en el contrato (b) y es la que aplica, pero la spec literal no la nombra. Propongo que `/architect` aclare REQ-FOT23-003 con «el enlace o el acceso de cuidador» antes de cerrar. No lo edito.

**Cruce con la Política de Privacidad (Nivel 2 / abogado).** Revisé `src/presentation/web/content/legal/privacy-content.ts`: no menciona el cuidador ni la foto del cuidador. Antes de activar la función hay que describirla en la Política (dato, finalidad, base y plazo, con la misma regla). Eso exige bump de versión de los textos legales y decisión de Neo. Esta propuesta no sustituye la revisión jurídica: la jurisdicción (Colombia, Ley 1581 de 2012, por la zona horaria del proyecto) la valida un abogado (P-legal de 010, pendiente).

**Riesgos residuales.** (a) Personas que aparecen en la foto sin haber consentido: se mitiga con la leyenda de la UI («Una foto como prueba de que lo hiciste») y con el plazo corto; no hay mecanismo de borrado por el dueño (fuera de alcance, backlog). (b) Plazo real de barrido: el contrato define la regla de fin, no la frecuencia del barrido; por eso el texto no promete horas. (c) Observación de la foto de historial: el prototipo muestra nombres («Camilo (cuenta)», «María (enlace temporal)»), y el contrato dice «sin nombres de cuentas ajenas» en `listCareActionPhotos`. Hay que decidir si el nombre de quien actuó es el que ya muestra el historial de cuidado o si se sustituye por un rótulo genérico. Lo dejo como pregunta para `/sati` y `/architect`.

## 5. Decisiones para Neo

1. Aprobar el texto de la sección 1 (cuenta) y la variante de enlace con «lo que pase primero» (sección 2).
2. Aprobar la copia del prototipo de la sección 3 (dos avisos para cuenta).
3. Pedir a `/architect` la aclaración de REQ-FOT23-003 (enlace o acceso de cuidador) y la frecuencia del barrido, si se quiere prometer un plazo en horas.
4. Decidir si la Política de Privacidad describe la foto del cuidador antes de activar el Bloque I (bump de versión y revisión del abogado).
5. Decidir el rótulo del autor en la vista del dueño (nombre o genérico), por el contrato de `listCareActionPhotos`.
