# Dictamen /rama — T3659 datos y privacidad del contacto del lector QR

- **Feature:** 023, Bloque G, [GH:#141]. Requisitos REQ-QRC23-004 y REQ-QRC23-005. Dependencia T3657.
- **Fecha:** 2026-12-11. Rol: `/rama` (subagente, Haiku 5.5). Solo lectura de código y contratos.
- **Alcance:** commits `6d7611e` (T3653), `3165683` (T3654) y `a9aaa55` (T3655).
- **Restricciones respetadas:** sin cambios en `src/`, `tests/` ni contratos. Sin push. Sin `[x]`. Sin escribir en `logos.json`. Sin ejecutar suites.

## Veredicto: APROBADO CON CONDICIÓN

El backend del contacto cumple lo que promete el contrato 0.1.1 en retención, limitador, acceso, borrado en cascada y logs. Hay tres bloqueos antes de publicar el formulario al público: el aviso no está implementado en la UI, la política de privacidad no cubre este tratamiento, y la frase «no se comparte con terceros» necesita una precisión. Ninguno de los tres bloquea el merge del backend. Sí bloquean la publicación del formulario.

## Resultado por punto de alcance

| # | Punto | Resultado |
|---|---|---|
| 1 | Finalidad y base | Cumple en código. Nombre, medio de contacto y nota se guardan solo en `pet_finder_contacts` y solo se leen en `ListFinderContactsUseCase`. La base jurídica y la finalidad no aparecen en ningún texto publicado (ver C-1 y C-2). |
| 2 | Frase «no se usa para publicidad ni se comparte con terceros» | Cierta para el proveedor de notificaciones: el aviso `QR_CONTACT_LEFT` es solo in-app. Cierta para el correo: Resend solo se usa en invitaciones y verificación. Imprecisa en «terceros», porque los encargados de alojamiento (Cloud SQL / PostgreSQL, Cloud Run, copias de seguridad) sí tratan el dato (ver C-3). |
| 3 | Retención 45 días y `limit_key` a 2 h | Plazos coherentes en contrato, dominio, prototipo y código. La purga existe, pero su cadencia real no es diaria (ver M-2). |
| 4 | Acceso | Titulares ACTIVE sí, miembros del hogar no (403). El POST del lector no devuelve nada del dueño. |
| 5 | Supresión por CASCADE | Verificado en PostgreSQL y SQLite, tanto al borrar la mascota como al borrar la cuenta. |
| 6 | HMAC del limitador | No reidentifica sin el secreto. Con el secreto y la base de datos, un operador podría recuperar la IP de la ventana de 2 h. Se recomienda clave propia (B-1). |
| 7 | Aviso de datos del formulario | No corresponde a lo implementado: la UI no existe todavía (ver C-1). El texto solo existe en el prototipo. |
| 8 | Logs del contacto | Sin datos del lector en logs. Verificado en el serializador y la redacción por clave. |

## Hallazgos

### Condiciones (bloquean la publicación del formulario, no el merge del backend)

**C-1 · ALTA · Aviso de datos no implementado.**
- Archivo: `src/presentation/web/pages/EmergencyPublicPage.tsx` no contiene ningún formulario ni texto de aviso. Búsqueda de `finder` en `src/presentation` sin resultados.
- Fuente del texto: `claude/prototipos-023-bloque-g/lector.html:21-27`.
- Condición: implementar el aviso junto al formulario, con finalidad, plazo, quién lo ve y límite. Texto aprobado por Neo antes de publicar.

**C-2 · ALTA · La política de privacidad no menciona el QR ni a los lectores.**
- Archivo: `src/presentation/web/content/legal/privacy-content.ts`. Búsqueda de `qr`, `escane`, `emergenc` y `lector` en `src/presentation/web/content/legal/` sin resultados.
- Este hueco ya existía para la ficha QR de 015/016. Con 023 se suman datos de terceros recogidos en un formulario público.
- Condición: añadir sección con el tratamiento del lector (finalidad, base, plazo de 45 días, destinatarios, derechos y canal de supresión). Texto firmado por Neo.

**C-3 · MEDIA · Precisar «no se comparte con terceros».**
- Archivo: `claude/prototipos-023-bloque-g/lector.html:23` (`Para qué`).
- Hecho verificado: no se envía a ningún proveedor externo. El aviso de notificación no tiene canal externo: `src/application/use-cases/notification-emitter.ts` solo inserta una fila en `notifications`. `EmailSenderPort` se usa solo en `src/application/use-cases/email-invitation-use-cases.ts:137` y `src/application/use-cases/email-verification-use-cases.ts:79`. No hay push ni `fcm`/`web-push` en `src`.
- Problema: «terceros» se lee como cualquier empresa que trate el dato, y los encargados de alojamiento sí lo tratan.
- Propuesta: «No lo usamos para publicidad ni lo compartimos con otras empresas; solo lo guardan los proveedores que alojan el servicio.»

**C-4 · MEDIA · Sin canal de supresión para el lector.**
- El aviso dice «Después se borra automáticamente». No hay forma de pedir el borrado antes de los 45 días. La vista del titular (marcar leído, borrar) está en el contrato 0.2.0 pendiente de firma; el contrato 0.1.1 no la incluye.
- Condición: indicar en el aviso el contacto de privacidad, igual que en `privacy-content.ts`. Decidir si el borrado anticipado por el titular entra antes de la publicación.

### Mejoras (no bloquean)

**M-1 · MEDIA · Dependencia de orden en la purga.**
- Archivo: `src/application/use-cases/maintenance-use-cases.ts:691-716`.
- `purgeFinderContacts` (línea 716) va después de varios pasos que no tienen `try/catch` (por ejemplo `purgeOwnershipData`, `purgeDelegateData`, `purgeAiUsage`). Si uno lanza, la purga no se ejecuta en esa pasada. No he verificado si alguno lanza en la práctica.
- Recomendación: colocar la purga de contactos antes de los pasos sin captura, o envolverla en un paso independiente.

**M-2 · BAJA · Cadencia documentada mal.**
- El commit `a9aaa55` y `tasks.md` hablan de «barrido diario». La cadencia real es cada 15 minutos: `terraform/scheduler.tf:11` (`*/15 * * * *`) llama a `/internal/maintenance`, que ejecuta `runMaintenance`.
- Efecto: la purga es más frecuente de lo que dice el texto. El plazo se cumple. Corregir el texto del commit o del registro.

**B-1 · BAJA · Secreto del limitador.**
- Archivos: `src/infrastructure/http/routes/emergency.routes.ts:349` (`ipSecret: deps.sharing?.ipHmacSecret ?? deps.auditHmacSecret`) y `src/infrastructure/http/finder-contact-limit-key.ts:12-14`.
- La clave `limit_key` = HMAC(IP normalizada + token), con dominio `qrc23:`. Sin el secreto no se reidentifica al lector. Con el secreto y la base de datos, el IPv4 se puede recorrer por fuerza bruta durante la ventana en la que la clave sigue en la fila (2 h, según `finder-contact.ts:17` y `maintenance-use-cases.ts:530`).
- Recomendación: clave propia (no caer en `auditHmacSecret`). Coste bajo, y reduce la superficie del secreto de auditoría.

**B-2 · BAJA · Notificación con id de contacto.**
- `src/application/use-cases/qr-notifications.ts:87-104` guarda `dedupeKey` = id del contacto y `petName`/`occurredAt`. Sin dato personal del lector.
- Estas filas duran hasta 60 días (`postgres-maintenance.ts:63`), más que los 45 de los contactos. Es aceptable, pero conviene reflejarlo en la documentación de retención.

**INFO-1 · Verificado correcto.**
- Retención: `finder-contact.ts:15` (45 d), `finder-contact-use-cases.ts:71` (`expiresAt = createdAt + 45 d`), `lector.html:24` y contratos 0.1.1 (líneas 59, 82, 83).
- Limpieza de `limit_key` a las 2 h: `maintenance-use-cases.ts:530` (`clearLimitKeysBefore`, corte `now - 2 h`).
- Purga por lotes y reanudable: `maintenance-use-cases.ts:525-539`.

### Verificación por punto

**(4) Acceso.** `finder-contact-use-cases.ts:96-108`: `requireReadablePet`, luego `titularsOf` (`notification-emitter.ts:124-127`), que usa `ownersOf` (`co-ownership-support.ts:119`, solo `status === 'ACTIVE'`). Un miembro de hogar que no es titular recibe 403 (`finder-contact-use-cases.ts:104`). Un 403 frente a un 404 revela que la mascota existe a alguien con acceso de hogar. Es el patrón existente: INFO.
- El POST devuelve un cuerpo fijo `{ received: true }` (`emergency.routes.ts:186-187`). El lector no ve datos del dueño desde esta ruta.
- La ficha pública (`GET /api/emergency/{token}`) ya mostraba teléfonos con consentimiento antes de 023. No cambia en 023.

**(5) Supresión.**
- PostgreSQL: `migrations/0067_finder_contacts_023.sql:8` `REFERENCES pets (id) ON DELETE CASCADE`.
- SQLite: `migrations/0071_finder_contacts_023.sql:8` idéntico. `sqlite-database.ts:141` activa `foreign_keys = ON`.
- Borrado de mascota: `postgres-repositories.ts:509` y `sqlite-repositories.ts:551` hacen `DELETE` directo.
- Borrado de cuenta: `account-use-cases.ts:304-356` borra las mascotas sin sucesor. Las que tienen co-propietario ACTIVE se heredan y conservan sus contactos, lo cual es correcto porque la mascota sigue existiendo.

**(8) Logs.**
- `cloud-logging.ts:166-168`: el serializador de petición registra solo método y patrón de ruta (`routeOptions.url`), nunca la URL con token ni el cuerpo.
- El serializador de errores registra solo SQLSTATE y nombre de restricción (`cloud-logging.ts:170-171`).
- `cloud-logging.ts:99`: `contact`, `displayname` y `note` en `SENSITIVE_FIELDS`. `cloud-logging.ts:88` y `:120`: correos redactados en texto.
- Los errores de saneo (422) devuelven solo el nombre del campo.

**(7) Aviso frente a implementación.** El aviso de `lector.html:21-27` describe: qué se guarda (nombre, medio, nota: coincide con el dominio), para qué (coincide con `titularsOf`), cuánto tiempo (45 d: coincide), quién lo ve (titulares ACTIVE: coincide), límite (3 por hora por IP y token: coincide, pero el límite cuenta solo envíos aceptados). Falta mencionar que la IP no se guarda en claro; se recomienda añadirlo.

## Lo que requiere firma de Neo

**TO: Neo (Andrés Vallejo — Level 2)**

1. Texto final del aviso de datos del formulario público (C-1, con la precisión de C-3).
2. Sección de la política de privacidad sobre el lector del QR (C-2). Texto legal, lo firma Neo.
3. Canal de supresión que se anuncia al lector (C-4).
4. Decisión sobre el borrado anticipado por el titular, que depende de firmar el contrato 0.2.0 (C-4).

Ninguna de estas cuatro decisiones la puede tomar un agente. El contrato 0.2.0 sigue en DRAFT.

## Condición para cerrar T3659

- C-1 a C-4 resueltas o aceptadas por Neo antes de publicar el formulario (tarea de UI, T3656 o posterior).
- M-1 y B-1 pasadas a backlog con referencia a T3659.
- T3659 queda como `REVIEW` hasta que Neo confirme. No se marca `[x]`.
