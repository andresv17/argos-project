# Informe /rama · T3699 · Retención y purga de la foto del cuidador (Feature 023, Bloque I, [GH:#112])

- Fecha: 2026-12-11. Rama: `023-invitaciones-carne-novedades`. Solo lectura sobre `src/`, `tests/`, `contracts/` y `src/generated/**`. Sin firmas, sin `[x]`, sin push, sin terraform ni gcloud.
- Alcance: commits `d79c4b1`, `eebfc70`, `da6d1a6`, `2860278`, `3881e05`.
- Referencias: REQ-FOT23-003 y D23-12 (spec.md:45, :223), INV-023-006 (spec.md:252), contrato `care-action-photo` 0.1.0 APPROVED (x-sdd-derived (b) y (h), líneas 145-153), `claude/texto-retencion-foto-cuidador-cuenta-2026-12-11.md`.
- No es dictamen jurídico. La jurisdicción (Ley 1581/2012 u otra) la valida un abogado.
- Nota de referencia: no existe `claude/informe-keymaker*` para este bloque. Se usó como referencia el límite que keymaker dejó en su bitácora (`claude/log-keymaker.md`, entrada de `eebfc70`/`da6d1a6`): la cuenta pierde el rol CAREGIVER sin borrar su fila de `caregiver_access`.

## Resumen

La regla central está bien implementada: `purgeAfter = min(creación + 90 días, fines de acceso)`, el recálculo por revocación de enlace y de acceso de cuidador funciona, y la purga borra fila y cola de objeto en la misma transacción. Hay tres huecos con efecto real sobre el texto de retención que se propone mostrar al cuidador, y uno de ellos es un camino de código que no recalcula nada:

- **ALTA-1**: la baja de la cuenta autora revoca enlaces sin recalcular sus fotos (la foto sobrevive al enlace revocado).
- **ALTA-2**: la pérdida de acceso por membresía, asignación o co-propiedad no recalcula la foto de la cuenta cuidadora (es el límite conocido de keymaker). La copia promete borrado al terminar el acceso.
- **ALTA-3**: la Política de Privacidad no describe la foto del cuidador (H-RAMA-FOT-03 confirmado). Decisión de Neo, no editada.

No encontré fallos en la aritmética de `purgeAfter`, en la purga por lotes ni en la visibilidad por rol.

## Verificado conforme

| Punto | Evidencia |
|---|---|
| Fórmula `purgeAfter` = min(creación + 90 d, fines de acceso); `null` no limita | `src/domain/care/care-action-photo.ts:34-38` |
| Fin de `care_until` = 00:00 de Bogotá del día siguiente, coherente con la expiración de acceso | `care-action-photo.ts:29-31`; `src/domain/care/care-permissions.ts:49` (`+86_400_000`) |
| Titular: solo 90 días (sin fecha de fin de acceso) | `src/application/use-cases/care-action-photo-use-cases.ts:67` |
| Enlace al subir: `[expiresAt, revokedAt]` | `care-action-photo-use-cases.ts:79` |
| Cuenta cuidadora con `care_until`: fin = `careUntilEndsAt` | `care-action-photo-use-cases.ts:67` |
| Revocación de enlace (dueño, co-propiedad no-dueños, mascota fallecida) recalcula | `src/application/use-cases/care-link-support.ts:25-28` (`capPurgeForLink`); llamadas en `care-link-use-cases.ts:122`, `care-link-support.ts:46,52`, `co-ownership-support.ts:165`, `pet-use-cases.ts:162` |
| Revocación del acceso de cuidador a ESTA mascota recalcula, tras comprobar `removed` | `src/application/use-cases/care-routine-use-cases.ts:258` |
| `care_until` nuevo acota (solo baja la fecha, nunca la sube) | `care-routine-use-cases.ts:239`; SQL `WHERE hard_purge_at > $1` en `src/infrastructure/persistence/postgres/postgres-care-action-photo-repository.ts:38,42`; paridad memoria `in-memory-care-action-photo-repository.ts:52-68` y SQLite `sqlite-care-action-photo-repository.ts:44-45,70-76` |
| Purga: fila y `DELETE` en cola en la misma transacción; objeto después del commit; reintento por cola | `src/application/use-cases/care-action-photo-maintenance.ts:33-40`; lote 200 (`feature-023-limits.ts:26`) |
| Barrido cada 15 min dentro de `runMaintenance` | `terraform/scheduler.tf:11` (`*/15 * * * *`); `maintenance-use-cases.ts:803`; la función no lanza (`care-action-photo-maintenance.ts:43-51`) |
| Lectura bloqueada en cuanto vence, aunque no haya barrido | `care-action-photo-use-cases.ts:204` (`purgeAfter <= now` → 404); listado filtra `hard_purge_at > now` (PG `postgres-care-action-photo-repository.ts:27,30`) |
| Cascada por FK de mascota, cuenta autora, enlace y entrada de cuidado | `src/infrastructure/persistence/postgres/migrations/0074_care_action_photos_023.sql:8-9,15-16`; SQLite `0078` igual |
| Bucket de medios sin versionado y con borrado definitivo | `terraform/buckets_media.tf:17-18` (`retention_duration_seconds = 0`); no hay `versioning` |
| Contadores diarios: se borran los días de más de 2 días; solo conteos en logs | `care-action-photo-maintenance.ts:46-51`; `care-action-photo-use-cases.ts` sin claves en logs; `care-photo.routes.ts` sin `log` |
| Token de enlace en el cuerpo multipart (`form.token`), ruta `/api/care-links/photo` sin token en la URL | `src/infrastructure/http/routes/care-links.routes.ts:80-81`, `:208` |
| La copia de seguridad de la cuenta no incluye fotos del cuidador | `src/application/use-cases/backup-use-cases.ts`: sin referencias a `care_action_photos` (la búsqueda devuelve cero coincidencias) |

## Hallazgos

### ALTA-1 · La baja de cuenta revoca enlaces sin recalcular sus fotos

- **Dónde**: `src/application/use-cases/account-use-cases.ts:404-407`. Revoca los enlaces activos del creador con `reason: 'ACCOUNT_DELETED'` y registra la traza, pero **no llama a `recordRevoked`** (que es el único punto que ejecuta `capPurgeForLink`, `care-link-support.ts:27`).
- **Por qué importa**: la fila del enlace sobrevive a la baja de su creador (`0040_care_links.sql:14`, `ON DELETE SET NULL`). Las fotos subidas por ese enlace conservan el `purgeAfter` calculado al subir con el `expiresAt` original (`care-action-photo-use-cases.ts:79`), no con la hora de revocación. Pueden seguir vivas hasta el vencimiento original del enlace (o 90 días).
- **Incumple**: "termine o se revoque el enlace" (REQ-FOT23-003, INV-023-006) y la copia de enlace («cuando termine tu enlace»). Un enlace revocado no tiene por qué seguir reteniendo la foto.
- **Sin cobertura**: ningún test de `tests/` ejerce `ACCOUNT_DELETED` con fotos (búsqueda sin coincidencias en `tests/unit/care-action-photo-memoria-023.spec.ts` y `tests/integration/api/t3694-foto-cuidador-023.api.spec.ts`).
- **Corrección sugerida** (para `/keymaker`, no aplicada): llamar a `recordRevoked` (o a `capPurgeForLink`) en esa rama, con `revokedAt: now`.

### ALTA-2 · La pérdida de acceso por membresía, asignación o co-propiedad no recalcula la foto de la cuenta cuidadora

- **Causa de fondo**: el acceso de cuidador no depende solo de `caregiver_access`. `computeMyCareAccess` exige membresía `CAREGIVER` ACTIVE en un hogar que tenga asignada la mascota (`src/domain/care/care-permissions.ts:44-46`); la fila de `caregiver_access` solo aporta nivel y `care_until` (`care-permissions.ts:48-50`).
- **Dónde no se recalcula**:
  - Salida o expulsión de miembro: `src/application/use-cases/household-use-cases.ts:402-411` (borra asignaciones, sin `capPurgeForUserOnPet`).
  - Desasignación de mascota del hogar: `src/application/use-cases/assignment-use-cases.ts:134`.
  - Salida de co-propiedad: `src/application/use-cases/co-ownership-use-cases.ts:57`.
  - Es exactamente el límite conocido de keymaker: "la cuenta pierde el rol CAREGIVER del hogar sin borrar su fila de acceso: la foto no se recalcula".
- **Efecto**: al perder el acceso, la cuenta deja de ver la foto (`care-action-photo-use-cases.ts:57,64` y `canSee` en la línea 49-55), pero **el dueño sigue viéndola** (`:241`, titular: `ALL`) y la fila vive hasta `creación + 90 días`. La copia que se propone dice «se borra sola cuando termine tu acceso de cuidador» (`texto-retencion-…md` §1, y contrato (h)), lo que no se cumple en este camino.
- **Depende de una definición**: el contrato (b) habla de «la revocación del acceso de cuidador de esa cuenta a esa mascota». Si «acceso» significa la fila de `caregiver_access`, el comportamiento es conforme y lo que falla es la copia. Si significa el acceso efectivo (membresía + asignación), es un error de código. **Pedir a `/architect` que lo defina** antes de elegir el arreglo. La inspección de rol en la brief de keymaker no la resolvió.
- **Sugerencia**: tratar salida, expulsión, desasignación y salida de co-propiedad como fin de acceso de cuenta, recalculando con `capPurgeForUserOnPet` por cada mascota afectada, o bien ajustar la copia a «cuando se revoque tu acceso a esta mascota».

### ALTA-3 · La Política de Privacidad no describe la foto del cuidador (H-RAMA-FOT-03, confirmado)

- `src/presentation/web/content/legal/privacy-content.ts` no menciona la foto del cuidador. Búsqueda de «cuidador» y «foto» sin coincidencias sobre esa función.
- Lo que sí dice la Política sobre fotos puede ser **inexacto** para esta categoría:
  - `:166`: «La imagen … la ven todos los miembros activos del hogar». Para la foto del cuidador la visibilidad es solo titular o autor (`care-action-photo-use-cases.ts:241`).
  - `:165`: «No subas fotos con personas». La foto del cuidador puede captar personas (cuidado con menores). No hay aviso equivalente.
  - `:182`: lista lo que no entra en el respaldo (fotos del hogar, escenas, imágenes de mascotas). No menciona la foto del cuidador; el código tampoco la incluye en el respaldo (ver «Verificado conforme»).
- **Regla**: activar el Bloque I exige bump de versión del texto legal y revisión del abogado (decisión de Neo, Nivel 2). Esta auditoría no lo edita.

### MEDIA-1 · Objeto de la foto del cuidador no entra en la cola de borrado de mascota, de baja de cuenta ni de reemplazo por copia

- `enqueueObjectsOfPet` solo encola `pet_media` y el avatar (`src/infrastructure/persistence/postgres/postgres-repositories.ts:623-634`). Lo llaman `account-use-cases.ts:369`, `pet-use-cases.ts:183` y `backup-use-cases.ts:617`.
- Las filas caen por cascada FK en la misma transacción, pero el objeto `care/<pet>/photo/<id>` queda huérfano hasta la conciliación del prefijo `care/` (`media-keys.ts:97` lo incluye; `:103` y `:108`: 15 min). No es un fallo de privacidad (la fila ya no es legible), pero incumple «fila y objeto» de D23-12 en la misma operación.
- `countMediaToDelete` (`backup-use-cases.ts:447`) tampoco cuenta estas claves.
- **Sugerencia**: encolar `care/<pet>/photo/*` en `enqueueObjectsOfPet` o documentar la conciliación como mecanismo.

### MEDIA-2 · Foto de una acción deshecha sigue visible hasta 90 días

- Al adjuntar sí se exige `DONE` y `revertedAt === null` (`care-action-photo-use-cases.ts:62,77`). Pero una vez adjunta, la lectura (`:204`) y el listado (`:241`) no comprueban el estado de la acción. Ningún código de deshacer purga la foto (`grep` sobre `care-routine-use-cases.ts` y `src/application` sin coincidencias).
- El contrato y la spec no lo resuelven. Es una decisión de producto: o la foto de una acción deshecha se purga al deshacer, o se documenta que sobrevive al plazo.

### MEDIA-3 · La copia de enlace y la de cuenta prometen lo que el código no siempre cumple

- Enlace: «se borra sola cuando termine tu enlace o en 90 días» (contrato (h)). Falla en ALTA-1.
- Cuenta: «cuando termine tu acceso de cuidador a esta mascota o en 90 días» (`texto-retencion-…md` §1). Falla en ALTA-2 si «acceso» es el efectivo.
- Hasta corregir ALTA-1 y ALTA-2, el texto propuesto **no debe aprobarse tal cual**. Se puede aprobar la versión acotada «cuando se revoque tu acceso a esta mascota o en 90 días, lo que pase primero», solo tras confirmar la definición con `/architect`.
- Nota: el borrador (§4) dice «la regla de purga limita… lo que dure el acceso» y «`purgeAfter` … se recalcula al revocar»; eso se cumple en el camino de `caregiver_access` y no en los demás.

### MEDIA-4 · REQ-FOT23-003 nombra solo el enlace

- `spec.md:223` dice «el enlace de cuidador». La cuenta no tiene enlace. La regla de cuenta solo está en el contrato (b). Propuesta ya registrada en H-RAMA-FOT-01 («enlace o acceso de cuidador»). Pedir a `/architect` que la aplique junto con la definición de ALTA-2.

### BAJA-1 · Copias de seguridad de la base de datos (no verificable desde el repositorio)

- Las filas purgadas (metadatos: `object_key`, `pet_id`, id de autor) pueden seguir en copias de la base de datos hasta la retención de esas copias. La Política dice «hasta 14 días» (`privacy-content.ts:303`), que cubre el borrado de datos del usuario pero no necesariamente el barrido de 90 días.
- Los **bytes** no están en copias de la base de datos. El bucket de medios no tiene versionado y su borrado es definitivo (`buckets_media.tf:17-18`).
- No encontré en `terraform/` la configuración de copias de Cloud SQL (`backup_configuration`, PITR). **No verificado**: confirmar con Neo o `/link` el periodo real.

### BAJA-2 · Ampliar `care_until` no amplía la retención de las fotos ya subidas

- `SetCaregiverAccess` solo baja `hard_purge_at` (`care-routine-use-cases.ts:239`, SQL `WHERE hard_purge_at > $1`). Si el dueño amplía el acceso, las fotos se purgan antes de que termine el acceso.
- Es conservador en privacidad, pero la copia dice «cuando termine tu acceso», y no coincide en este caso. Documentarlo o recalcular al ampliar.

### BAJA-3 · Coherencia del texto propuesto con la regla real (dos frases, sin hora)

- La frase de cuenta es correcta en cuanto a la forma («lo que pase primero») y evita prometer horas. Sin embargo, el barrido es cada 15 min (`scheduler.tf:11`) y la lectura se corta en `purgeAfter` (`care-action-photo-use-cases.ts:204`); el texto puede decir «en cuanto termine» sin prometer plazo. Sin cambio obligatorio.

### BAJA-4 · Co-propietario o titular que deja de serlo

- Las fotos subidas por un titular tienen `accessEnds = []` (`care-action-photo-use-cases.ts:67`): solo 90 días. Si esa persona deja la co-propiedad (`co-ownership-use-cases.ts:57`), sus fotos siguen 90 días, visibles para el dueño y no para ella. Mismo patrón que ALTA-2, de menor impacto. Incluir en la decisión de ALTA-2.

### INFO-1 · Logs

- Los contadores del barrido son solo números (`care-action-photo-maintenance.ts:14-17`). No hay claves ni tokens en logs de fotos.
- `care-links.routes.ts:183` registra `err` en errores no previstos de la superficie pública del enlace. Conviene verificar que el error nunca lleva el cuerpo de la petición (que contiene el token). No verificado en tiempo de ejecución.

### INFO-2 · Baja de cuenta y Política

- Al eliminar una cuenta cuidadora, sus filas de foto caen en cascada (`0074`, `uploaded_by_user_id ON DELETE CASCADE`). La Política (`privacy-content.ts:255-259`) habla del registro mínimo de la traza, no de la foto. No hay contradicción de datos, pero la Política no lo menciona (ver ALTA-3).

## Decisiones pendientes para Neo (no resolver en `/rama`)

1. Definir «acceso de cuidador» (fila de `caregiver_access` o acceso efectivo de membresía y asignación) con `/architect`. Determina si ALTA-2 es código o copia.
2. Aprobar el arreglo de ALTA-1 y, según (1), el de ALTA-2, antes de aprobar el texto.
3. Decidir la Política de Privacidad antes de activar el Bloque I (ALTA-3; bump y abogado).
4. Decidir si una foto de acción deshecha se purga (MEDIA-2).
5. Confirmar el periodo de copias de Cloud SQL (BAJA-1).

## Qué no se hizo

- No se editó `src/`, `tests/`, `contracts/`, `src/generated/**`, `tasks.md`, la spec ni la Política.
- No se ejecutaron tests (la brief pedía análisis, no compuertas). No se verificó el comportamiento en ejecución.
- No hay dictamen jurídico.
