# Research: Feature 016 (Centro de Notificaciones Tipi)

**Estado**: `DRAFT` · Hallazgos verificados en disco en `fe8f97c`. Lo no verificado se marca **HIPÓTESIS**.

## 1. Estado actual de «notificaciones»
- **Hecho**: no hay tabla, puerto ni ruta de notificaciones; las «notificaciones» actuales son avisos efímeros de interfaz (`scene-notice.ts`, `pets-link-notice.ts`, `pending-backlog-notice.ts`).
- **Hecho**: las alertas sanitarias se derivan en lectura (`sanitary-alert-evaluator.ts`: `DUE_SOON` ≤ 15 días, `OVERDUE` < 0). No hay un hecho persistido que pueda disparar un evento: requiere un barrido.
- **Hecho**: la ocurrencia de rutina `OVERDUE` también se calcula en lectura (`care-occurrences.ts`, `OVERDUE_GRACE_MINUTES`).

## 2. Solicitudes hoy
- **Hecho**: `CoOwners.tsx:405` pinta «Solicitudes de propiedad» con aprobar/rechazar/cancelar; las invitaciones de Tipi viven en `HouseholdsPage`. Endpoints ya existentes: `GET /api/owner-requests` y `…/{id}/approve|reject|cancel`; `GET /api/co-owner-invitations` y `…/accept|decline`; `GET /api/invitations` y `…/accept|decline`; `GET /api/chip-requests` (cursor, límite).
- **Conclusión**: la sección dedicada no necesita contrato nuevo; el trabajo es mover tarjetas y enrutar.

## 3. Mantenimiento
- **Hecho**: `POST /internal/maintenance` invocado por Cloud Scheduler con OIDC, cron **`0 6 * * *`** (`terraform/scheduler.tf`); en SQLite local, una pasada al arrancar y cada 24 h (`scheduleMaintenance`, `server.ts`). `runMaintenance` agrega purgas por feature; los **5 conteos** del contrato 003 se mantienen y las purgas nuevas (login_attempts, oauth flows, usuarios `PENDING`) ya van **sin conteo propio** (precedente).
- **Hecho**: PostgreSQL purga por lotes con `ctid` (`postgres-maintenance.ts`, `PURGE_BATCH_SIZE = 500`); SQLite en una transacción con `secure_delete`; memoria expone `purgeExpired` propio por repositorio.
- **Consecuencia**: cadencia diaria ⇒ el aviso `CARE_ROUTINE_OVERDUE` y `CARE_LINK_EXPIRING` serían tardíos. Neo decidió `Q16-13` = B: cron `*/15 * * * *` del mismo job.

## 4. Persistencia por motor
- **Hecho**: tres adaptadores (`memory`, `sqlite`, `postgres`) por repositorio y un `RepositorySet` único (`repositories.port.ts`); las migraciones SQLite/PostgreSQL llevan numeración independiente (`0046` / `0042` hoy).
- **Hecho**: `ON DELETE CASCADE` a `users` y `pets` es el patrón vigente (`care_links`, `care_link_routine_optins`).

## 5. Activos del icono
- **Hecho**: en la raíz existe `tipi-notificacion-final.zip` (978 bytes, **sin versionar**) con `tipi-notif-con-novedades.svg` (707 B) y `tipi-notif-sin-novedades.svg` (485 B); el inbox cita `tipi-notificacion.zip` (nombre distinto). Ambos SVG: `viewBox 0 0 24 24`, tipi en trazo `currentColor` (1,75 px); el estado «con novedades» añade llama con degradado `#F26B1D → #FFC93C` y un punto `#F26B1D` en la esquina; **sin** scripts ni referencias externas; ambos traen `role="img"` y `aria-label` propios.
- **Riesgos de uso**: (a) `currentColor` no se hereda dentro de `<img>`: el trazo sale negro/casi negro, no `text-primary` (decisión de `/sati`, aplicada: `<img alt="" aria-hidden>`; Neo aceptó el trazo negro, `Q16-03` = A). El producto **no tiene tema oscuro**; (b) el `aria-label` embebido duplicaría el nombre del botón si no se oculta (`aria-hidden`/`alt=""`); (c) contraste no textual (≥ 3:1) del punto naranja: `#F26B1D` da 3,05 sobre blanco y 2,49 sobre crema (falla); `#FFC93C` 1,54 sobre blanco; se exige doble codificación y fondo blanco; (d) el cambio entre estados debe poder percibirse sin color (forma: punto/llama presentes o ausentes, más insignia numérica).
- **Confirmado por Neo** (`Q16-03` = A): son los activos aprobados, con los SHA-256 de `spec.md`; el zip no se versiona.

## 6. Accesibilidad del patrón
- **Hecho/criterio**: patrón *disclosure* (botón con `aria-expanded` + región) en lugar de `role="menu"` (que impone navegación con flechas y semántica de comandos); los ítems son enlaces. WCAG 2.2: 2.4.11 foco no oculto, 2.5.8 tamaño del objetivo (24×24), 4.1.3 mensajes de estado (`aria-live="polite"` para el conteo), 1.4.11 contraste no textual, 1.4.13 contenido al foco/hover (el panel no desaparece al mover el puntero).
- **Hecho**: `INV-AUTH2-002` prohíbe `pageshow`/`visibilitychange`/`focus` para renovar sesión; el sondeo del contador usa un temporizador fijo y se detiene al cerrar sesión.

## 7. Privacidad (insumos para `/trinity` y `/rama`)
- Disputas (012): el titular señalado y el reclamante no deben ver la identidad del otro; el aviso solo menciona la mascota. Microchip: nunca en `params`, respuesta ni log.
- Escaneo del QR (015): `QR_SCANNED` solo con fecha/hora; `emergency-scan-limiter.ts` ya cuenta por IP sin exponerla; el aviso no hereda ese dato. El token solo existe como hash SHA-256 (`token_hash`): la clave usa el id interno de la ficha; `QR12-007 de 012` impide escribir por cada petición pública (emisión best-effort coalescida, `REQ-EMI16-009`).
- Enlace temporal (015): `performed_by_label` se sustituye por «Cuidador temporal» al purgar el enlace (`D1`, 30 días); copiar la etiqueta del titular a la notificación la haría sobrevivir hasta 30 días más que la trazabilidad: `/rama` (H-16-01, ALTA) la descarta; Neo eligió B («Cuidador temporal», `Q16-10`).
- Contenido clínico (nombre y dosis de la medicación) queda fuera del aviso: Neo eligió texto clínico genérico, sin medicamento ni dosis (`Q16-08` = B).

## 8. Alternativas descartadas
- **Resolver pendientes por ancla** (`aprobaciones`): colapsa solicitudes de mascotas distintas (`L16-01`); se resuelve por `source_id`.
- **Firmar el cursor con clave por proceso**: falsos `422` con dos instancias (`H-16-07`); cursor no firmado con filtro de sesión.
- ***Tombstone* por ocurrencia**: más estado que una ventana de emisión de 14 días (`REQ-EMI16-008`).
- **Coalescencia con `count` de `CARE_*`/`RECORD_CREATED`** (propuesta de `/trinity`): complejidad frente a la idempotencia por evento; el tope de 500 por destinatario cubre el almacenamiento.
- **Cola/bus de eventos o worker**: una instancia, transacciones locales; el helper transaccional basta (`ADR-016-02`).
- **Persistir el texto del aviso**: riesgo de fuga y copy congelado (`ADR-016-01`).
- **Tabla de «solicitudes unificadas»**: las solicitudes tienen sus propias máquinas de estado (012); duplicarlas crearía una segunda fuente de verdad. La notificación solo **apunta**.
- **Web Push / correo**: fuera de alcance (`DEUDA-012-RECORDATORIOS`).
- **`OFFSET` para paginar**: inestable con inserciones y purgas concurrentes (`EDGE-016-012`).
