# Feature Specification: Fotos guardadas, invitaciones y pulido residual (Feature 021)

**Feature Branch**: `021-fotos-invitaciones-pulido-residual` (a crear localmente desde `main` @ `bc72270` por `/morpheus`; la 020 cerró al 100 %, 108 `[x]`)
**Created**: 2026-12-04 · **Ajustado**: 2026-12-04 (decisiones D-A..D-F de Neo, hallazgos de `/mouse`, `/rama`, `/trinity`, `/mifune`)
**Status**: `APPROVED` (firmado por Neo, Nivel 2, T2915, 2026-12-04)
**Input**: `claude/inbox-feature-021.md` (decisiones D1..D3 y pendientes heredados de 020), tratado como el prompt funcional de Neo. Lectura de apoyo: `claude/entorno-y-lecciones.md`, `claude/registro-proceso-argos.md`, `specs/020-pulido-ux-qr-localizacion/` (formato), `claude/log-rama.md` (H-RAMA-T2821-03, H-RAMA-T2912-01..04), `claude/diag-020-T2755a-exif-fotos.md`.

> Regla de redacción: la spec **no inventa decisiones de producto**. Todas las preguntas `Q21-NN` y las decisiones `D-A..D-F` tienen respuesta de Neo (ver «Decisiones de Neo»); no queda ninguna pregunta abierta. **Etiquetas `[GH:#N]`:** el inbox no trae ningún Issue para los puntos de esta feature, por lo que **no se inventa ninguna**; los bloques quedan marcados «GH: pendiente de Neo» y, por D-F, ningún Issue de #137, #138, #139, #147, #148, #149, #150 se asocia a la 021.

## Decisiones de Neo (2026-12-04, aprobadas)

| Id | Decisión | Dónde se aplica |
|---|---|---|
| **D-A** (Q21-07) | Caducan a los 30 días **todas** las invitaciones de hogar **por correo** sin aceptar, con cuenta resuelta o no. Respuesta indistinguible en la reinvitación. | US-021-B, EDGE-021-001/002 |
| **D-B** (IAM D3) | `T2950` es `gsutil ls` de solo lectura con `GCP_DEPLOY_SA`, y solo se ejecuta **tras la validación de `/mouse`**. Remedio: `roles/storage.objectViewer` a nivel de **bucket** para el dry-run; `roles/storage.objectUser` temporal, a nivel de **bucket**, solo para el `apply`; sin llaves JSON; con reversión tras el `apply`. Nada a nivel de proyecto. | US-021-C, EDGE-021-003..005 |
| **D-C** | `apply` **sin respaldo**, con dry-run verde obligatorio previo; se mantienen `IRREVERSIBLE` y el acta de Neo (`INV-021-001`). | REQ-FOT21-004/005, EDGE-021-009 |
| **D-D** | El residual de fotos ilegibles o animadas intactas queda **aceptado por escrito en esta fase**; se registra en el acta. | REQ-FOT21-007, EDGE-021-011/012 |
| **D-E** | Recortes de `/mifune` 1, 2, 5 y 8 y técnicos 3, 4, 6, 7, 9: ver «Recortes aplicados». | spec, plan, tasks |
| **D-F** (Q21-08) | #137, #138, #139, #147, #148, #149 y #150 quedan **fuera de 021** (feature 022 o posterior). Sin `[GH:#N]` de esos Issues en 021. | Alcance y no-alcance |

**Respuestas Q21 (todas resueltas):** Q21-01 aceptar el residual de orientación (WebP y «Acerca de»); Q21-02 sin cambio (10 visitas/IP/min); Q21-03 `CriticalAllergiesEditor` se queda en Compartir; Q21-04 ilegibles/animadas intactas y listadas; Q21-05 solo se quita el rótulo; Q21-06 borrado duro; Q21-07 ampliada por D-A; Q21-08 resuelta por D-F; Q21-09 Q-B1 cerrada como ya implementada en 020; Q21-10 versión `1.2.0`.

### Recortes aplicados (D-E)
1. **Bloque E** (`T2980..T2981`): sin cambio de código; acta de cierre. No existen REQ de limitador ni de ubicación de alergias.
2. **Bloque D** (`T2970..T2971`): cierre documental; los antiguos SAN21-001 y SAN21-003 pasan a la **nota de cierre N-21-01** (sin ID de requisito).
5. **0 contratos nuevos**: se retiran los 3 JSON de `contracts/` (el acta de migración es Markdown) y el README de contratos. `T2910` solo añade la rama `verify-traceability --feature 021`; el `compile-contracts` sale.
8. **Fuera de 021 (chore aparte)**: verificación de Safari/Firefox del scroll de pestañas y cobertura de ramas de `scene-use-cases` (23) y `emergency-use-cases` (8). Se abren como chore fuera de la 021.
- Técnicos: **3** reutilizar `CO_OWNER_UNRESOLVED_RETENTION_DAYS` (`feature-015-limits.ts`) sin «por lotes» ni «presupuesto (patrón 016)»; **4** sin migración aditiva por fecha (la columna `created_at` ya existe) ni rama B/`EXPIRED`; **6** clasificador D3 reducido a `FORBIDDEN` vs `OTRO`; **7** el inventario de D1 se fusiona en la tarea de pruebas; **9** un solo gate por bloque, `test:gate` solo en `T3001`.

## Hallazgos de lectura de disco (hechos verificados en `bc72270`)
- **F-21-01 (Q-B1):** `PutAvatarUseCase` YA guarda solo bytes saneados con `sanitizeKeepingOrientation` (020, T2902), igual que álbum, foto de escena, ficha pública y vista compartida. La foto de «Acerca de» usa `stripImageMetadata` (sin orientación conservada) y WebP sale sin orientación (Q-S3 de 020).
- **F-21-02 (Q-B2):** `sanitizeKeepingOrientation` conserva la orientación EXIF (1..8) en JPEG y PNG sin recodificar; el residual aceptado por Neo (Q21-01) es WebP y «Acerca de».
- **F-21-03 (Q-B3):** `feature-012-limits.ts` documenta «Q-B3, aceptado por Neo (020)»: 3 aciertos por visita y `QR_SCAN_MAX_PER_IP_PER_MINUTE = 30` = 10 visitas/min/IP. Sin cambio (Q21-02).
- **F-21-04 (D1):** «hora de Bogotá» aparece en `CarePanel.tsx` (cabecera de `TodaySection`, línea 99, y etiqueta «Vigente hasta (opcional, inclusive, hora de Bogotá)», línea 551), en `TIMEZONE_INLINE`/`conflictText` (prueba `t1656`) y en `nextRoutineText` (prueba `t1931`). `CareLinkPublic.tsx` no contiene el literal: lo reutiliza vía los helpers. Las descripciones de 012 también lo mencionan y son `APPROVED` (intocables).
- **F-21-05 (D3):** el dry-run del run `47237465009` (2026-12-04) dio 65 `errores_de_almacenamiento` (`ERR-MEDIA-STORAGE-UNAVAILABLE`, genérico). El bucket sale de `argos-${TF_VAR_project_id}-media` y la identidad es `GCP_DEPLOY_SA` (WIF). `terraform/iam.tf` solo da `roles/storage.objectUser` a `argos-run`; el deployer no tiene rol sobre el bucket y el WIF está atado a `deploy-argos.yml@main` (H-T021-2 de `/trinity`): causa **probable**, no confirmada hasta `T2950`.
- **F-21-06 (D2):** las invitaciones de hogar viven en `household_invitations` (columnas existentes: `invitee_username`, `invitee_user_id`, `status`, `created_at`). Las de correo guardan una etiqueta de texto `por correo <8 hex>` en `invitee_username` y nunca el correo (`invite-by-email.ts`). No hay caducidad ni purga: solo se borran con la cancelación del hogar o de la cuenta del invitador (H-RAMA-T2821-03). La co-propiedad sí purga a 30 d con `CO_OWNER_UNRESOLVED_RETENTION_DAYS = 30`.
- **F-21-07 (D3, escritura):** el `apply` escribe así: avatares de mascota y perfil, objeto NUEVO + `replaceAvatar` en transacción + borrado del anterior en cola; foto de hogar y álbum, `put` sobre la misma clave + actualización de `size_bytes` en transacción, con restauración del original si la transacción falla. Cada imagen es una unidad independiente, el script es idempotente por punto fijo y reanudable con `--scope` y `--after <id>` (`sanitize-stored-media-use-cases.ts`, `sanitize-stored-images.ts`). El `apply` necesita `objects.create`, `delete` y `update` (de ahí el `objectUser` temporal de D-B).

## Alcance y no-alcance

**Dentro**: D1 (quitar el rótulo «hora de Bogotá» de la UI de cuidado), D2 (caducidad de 30 días de invitaciones de hogar por correo sin aceptar), D3 (compuerta de diagnóstico y migración de fotos guardadas), nota de cierre de Q-B1/Q-B2, acta de Q-B3/Q-B4 (sin cambio) y tres deudas BAJA de 020 (`wcag.spec.ts:132`, 44 px, `householdAlertsText`).

**Fuera**:
- **Issues #137, #138, #139, #147, #148, #149 y #150** (D-F): van a 022 o posterior; ninguno lleva `[GH:#N]` en la 021.
- **Chore aparte (D-E 8)**: Safari/Firefox del scroll de pestañas y pruebas de ramas de `scene-use-cases` y `emergency-use-cases`.
- Invitaciones de hogar **por username** sin aceptar (no caducan en 021).
- T2707 (`CF-IPCountry`, ya verificada en producción); rediseño visual; envío de correo real; cambio de la zona horaria de plataforma o del cálculo del día civil de cuidado (Q21-05); formato de `error-catalog` de 020 (se queda en lista); rotación de la clave HMAC de IP; cualquier `apply` de migración sin acta de Neo; respaldo previo de las fotos (D-C); tratamiento de ilegibles/animadas más allá de listarlas (D-D).

## Mapa GH → bloque

| Issue | Bloque | Prefijo de REQ | Contratos |
|---|---|---|---|
| GH: pendiente de Neo | A — D1 Quitar la hora de Bogotá | `CUI21` | ninguno |
| GH: pendiente de Neo | B — D2 Caducidad de invitaciones de hogar por correo | `CAD21` | ninguno |
| GH: pendiente de Neo | C — D3 Compuerta de fotos guardadas | `FOT21`, `SAN21` (002) | ninguno (acta en Markdown) |
| GH: pendiente de Neo | D — Nota de cierre Q-B1/Q-B2 | (nota N-21-01) | ninguno |
| GH: pendiente de Neo | E — Acta Q-B3/Q-B4 (sin cambio) | (nota N-21-02) | ninguno |
| GH: pendiente de Neo | F — Deudas BAJA de 020 | `DEU21` | ninguno |
| (todos) | Cierre | `VER21` | — |

Orden de ejecución: Fase 0, **C primero** (D3 es compuerta y su diagnóstico es de larga espera), A, B, D, E, F, Cierre. Ninguna tarea de migración puede iniciar antes de la tarea de diagnóstico de C, y esa tarea solo corre tras la validación de `/mouse` (D-B).

## User Stories

### US-021-A — Quitar la hora de Bogotá en «Hoy» y «Vigente hasta» (P1) · GH: pendiente de Neo
Como cuidador o dueño, veo «Hoy» y «Vigente hasta» sin el rótulo de zona horaria.
- **REQ-CUI21-001**: el bloque «Hoy» de «Modo cuidador» (`CarePanel.tsx`) deja de decir «hora de Bogotá» (comentario visible y textos de la sección).
- **REQ-CUI21-002**: «Vigente hasta (opcional, inclusive)» en Niveles de cuidadores deja el rótulo de zona.
- **REQ-CUI21-003**: la vista pública del cuidador (`CareLinkPublic.tsx`) hereda el cambio a través de los helpers compartidos (`conflictText`, `nextRoutineText`, `TIMEZONE_INLINE`); una prueba de ausencia recorre las superficies de cuidado y confirma que no queda el rótulo (sin contrato nuevo).
- **REQ-CUI21-004**: las pruebas `t1656` y `t1931` se actualizan para afirmar la **ausencia** del rótulo (rojo primero); el cálculo del día civil y las horas de pared no cambia (`Q21-05`).

### US-021-B — Caducidad de 30 días de invitaciones de hogar por correo (P1) · GH: pendiente de Neo
Como dueño de un hogar, las invitaciones por correo no aceptadas dejan de acumularse como filas inertes.
- **REQ-CAD21-001**: toda invitación de hogar **por correo** sin aceptar (`status = INVITED`, canal `EMAIL`), **con cuenta resuelta o no**, caduca a los 30 días (`created_at <= ahora − 30 d`, límite inclusivo) por barrido de mantenimiento idempotente. Reutiliza `CO_OWNER_UNRESOLVED_RETENTION_DAYS` de `feature-015-limits.ts` (misma retención de 30 d que la co-propiedad); no se crea constante nueva.
- **REQ-CAD21-002**: la caducidad es **borrado duro** de la fila (Q21-06); sin estado nuevo y `STATE-HOUSE-MEMBERSHIP-001` intacta. Regla de alcance (D-A): se borra toda fila `INVITED` de canal `EMAIL`; **no** toca `ACTIVE`/`DECLINED`/`CANCELLED`/`ACCEPTED`/`LEFT`/`REMOVED` ni las invitaciones por username.
- **REQ-CAD21-003**: tras caducar, el dueño puede reinvitar y la respuesta es idéntica (mismo `202 {received:true}`, mismas lecturas y escrituras) con y sin cuenta del destino; no se viola `INV-HOUSE-003` (EDGE-021-001/002).
- **REQ-CAD21-004**: ningún log, auditoría ni notificación del barrido contiene el correo ni su hash (`INV-020-005`); la auditoría solo cuenta.
- **REQ-CAD21-005**: `/rama` revisa retención y efecto sobre la máquina de membresía y la notificación de la invitación caducada; `/trinity` revisa que el barrido no abra oráculo correo→cuenta (D-A lo cierra: ambas filas desaparecen a la misma edad).
- **Discriminador de origen (H-RAMA-T2912-02, EDGE-021-014)**: el origen «por correo» es un **campo explícito** `inviteChannel` (`EMAIL` | `USERNAME`) del registro de invitación, no la etiqueta de texto `por correo …`. Se persiste como una columna aditiva (`NOT NULL DEFAULT 'USERNAME'`, `CHECK` de dos valores) con relleno único de las filas existentes cuya etiqueta es `por correo …` a `EMAIL` (única vez, en la migración). Es la única migración de la feature y es aditiva (NFR-021-004).

### US-021-C — Compuerta de fotos guardadas (D3) (P0) · GH: pendiente de Neo
Como Neo, ninguna foto guardada se reescribe en producción sin diagnóstico, ensayo limpio y acta en disco.
- **REQ-FOT21-001**: **primero**, y solo **después de la validación de `/mouse`** (D-B), una tarea de solo lectura confirma con la identidad `GCP_DEPLOY_SA` si puede leer `gs://argos-<project_id>-media` (`gsutil ls`); evidencia en `claude/diag-021-D3-gsutil.md` con solo código de salida y conteo (sin listar nombres de objeto). Un 403 apunta a IAM; si no, se revisan nombre de bucket y red.
- **REQ-FOT21-002**: el script clasifica cada `errores_de_almacenamiento` solo en `FORBIDDEN` u `OTRO` (D-E 6) sin imprimir mensaje, ruta ni nombre de objeto; el desglose suma el total. El acta es Markdown con todos los contadores que el script emite (incluido `otros_errores`; cierra H-RAMA-T2912-01 al retirar el esquema).
- **REQ-FOT21-003**: cualquier cambio de IAM/Terraform lo planifica `/link` y lo aprueba Neo (Nivel 2): `objectViewer` en el **bucket** para el dry-run; `objectUser` temporal en el **bucket** solo para el `apply`, con reversión verificada; sin llaves JSON; nada a nivel de proyecto (D-B). El plan no se aplica sin orden.
- **REQ-FOT21-004**: solo con un dry-run en **0** `errores_de_almacenamiento` se puede pasar a `apply`; contadores del dry-run en acta en disco (D-C).
- **REQ-FOT21-005**: `apply` exige la confirmación `IRREVERSIBLE` **y** un acta de autorización de Neo en disco (`claude/acta-021-D3-autorizacion.md`) que registra: ventana, contadores esperados, aceptación de **no haber respaldo** (D-C), IAM temporal y residual de ilegibles (D-D); sin ellas, la tarea queda `BLOQUEADA` (`INV-021-001`).
- **REQ-FOT21-006**: criterio de salida: acta final con contadores (segundo dry-run idempotente: `a_sanear = 0`) y evidencia de que el rol temporal se revirtió. Sin esto, la 021 no avanza en la parte de fotos.
- **REQ-FOT21-007**: las fotos ilegibles o animadas **no se tocan ni se borran**: solo se listan (alcance + id). El residual (conservan EXIF/GPS en origen y siguen servibles por rutas autenticadas o URL firmada del álbum) queda **aceptado por escrito** por Neo en el acta (D-D, EDGE-021-011/012).
- **REQ-SAN21-002**: la migración de las fotos anteriores a 020 es este bloque C (no se duplica); aplica a Q-B1 de la nota N-21-01.

### Nota de cierre N-21-01 — Saneo en servidor (Q-B1/Q-B2) · GH: pendiente de Neo
Sin requisitos propios ni código (D-E 2). Se registra en `claude/nota-021-QB1-QB2.md`: (a) inventario de rutas de escritura de imágenes y su saneador (mascota, perfil, hogar, álbum, «Acerca de», escena, ficha pública, evidencias), con `PutAvatarUseCase` ya saneando (F-21-01); (b) Q-B1 cerrada como ya implementada en 020 (Q21-09); la migración de las anteriores es el bloque C (REQ-SAN21-002); (c) residual de orientación aceptado (Q21-01): WebP y «Acerca de» sin orientación, sin girar píxeles.

### Nota de cierre N-21-02 — Limitador y alergias críticas (Q-B3/Q-B4) · GH: pendiente de Neo
Sin requisitos ni código (D-E 1). Acta `claude/acta-021-QB3-QB4.md`: Q-B3 sin cambio (3 aciertos por visita; 30/min = 10 visitas/IP/min, ya documentado en `feature-012-limits.ts`); Q-B4 `CriticalAllergiesEditor` se queda en Compartir.

### US-021-F — Deudas BAJA de 020 (P3) · GH: pendiente de Neo
- **REQ-DEU21-001**: `wcag.spec.ts:132` hace clic previo en «Mis Tipis».
- **REQ-DEU21-002**: selectores Día/Mes/Año e InfoTip alcanzan 44 px de área táctil.
- **REQ-DEU21-003**: `householdAlertsText` trata `myRole` undefined como **no** legible (hallazgo BAJA de `/trinity`).

### Cierre
- **REQ-VER21-001**: `npm run test:gate` completo una sola vez (tarea `[GOV]` de cierre), más tsc, verify-oracles y verify-traceability `--feature 021`.
- **REQ-VER21-002**: versión de `package.json` `1.2.0` (Q21-10) con pins `version-unica-015`/`t778`.

## Escenarios de seguridad y bordes (de `/trinity` 021 y `/rama`)

Origen: `/trinity` S01, S02 (D-A), S09..S16 (D3), S17..S18 (ilegibles). El texto íntegro de S01..S19 no está en disco: estos escenarios están redactados desde su descripción en la orden de Neo. S03..S08 y S19 no aplican a una feature sin contratos nuevos y no se incorporan. Renumerados en `EDGE-021-NNN`.

| ID | Origen | Escenario (verificable) |
|---|---|---|
| **EDGE-021-001** | S01 | Reinvitar por correo tras la caducidad devuelve el mismo `202 {received:true}` y ejecuta la misma secuencia de lecturas/escrituras, haya o no cuenta verificada tras el correo. |
| **EDGE-021-002** | S02 | Aceptar o rechazar una invitación caducada da la misma respuesta que una invitación inexistente; su notificación no queda accionable; a los 30 d no hay diferencia observable entre fila «con cuenta» y fila inerte (cierra H-T021-1). |
| **EDGE-021-003** | S09 | `GCP_DEPLOY_SA` recibe `roles/storage.objectViewer` solo sobre el bucket de media; ningún binding a nivel de proyecto. |
| **EDGE-021-004** | S10 | Sin llaves JSON ni secretos nuevos: acceso solo por WIF; el plan verifica que el WIF cubre el workflow «Sanear fotos guardadas» (hoy atado a `deploy-argos.yml@main`). |
| **EDGE-021-005** | S11 | `roles/storage.objectUser` temporal sobre el bucket solo para el `apply`; reversión en la misma ventana y verificada (política IAM del bucket sin el rol) antes del acta final. |
| **EDGE-021-006** | S12 | El `gsutil ls` de diagnóstico no registra nombres de objeto ni rutas; solo código de salida y conteo. |
| **EDGE-021-007** | S13 | El clasificador `FORBIDDEN`/`OTRO` no imprime mensaje del proveedor, ruta ni nombre de objeto; la suma del desglose iguala `errores_de_almacenamiento`. |
| **EDGE-021-008** | S14 | El dry-run no escribe: con un almacenamiento falso que falla ante `put`/`delete`, el dry-run termina sin llamarlas. |
| **EDGE-021-009** | S15 | Sin `--confirm-irreversible` **y** acta de Neo en disco el `apply` no inicia; la ausencia de respaldo consta aceptada por escrito (D-C). |
| **EDGE-021-010** | S16 | Salidas y actas solo con contadores y UUID (jamás EXIF, coordenadas, nombres de archivo ni URL); el script no se ejecuta contra producción desde local. |
| **EDGE-021-011** | S17 | Las ilegibles o animadas no se modifican ni borran: se listan por alcance + id, sin nombres ni metadatos. |
| **EDGE-021-012** | S18 | El residual de ilegibles/animadas (EXIF/GPS en origen, servibles por rutas autenticadas o URL firmada) consta aceptado por escrito por Neo en el acta y no se informa como «saneado». |
| **EDGE-021-013** | `/rama` H-07 | Orden de escritura documentado (F-21-07) y `apply` **reanudable**: tras una interrupción, relanzar o usar `--scope`/`--after <id>` converge; el segundo dry-run da `a_sanear = 0`. |
| **EDGE-021-014** | `/rama` H-02 | El barrido distingue las filas «por correo» por el campo `inviteChannel = EMAIL`, no por la etiqueta de texto; una invitación por username cuyo texto imite la etiqueta no se borra. |

## Invariantes y NFR
- **INV-021-001**: ninguna migración `apply` sin diagnóstico previo, dry-run en 0 errores de almacenamiento, `IRREVERSIBLE` y acta de Neo en disco.
- **INV-021-002**: el barrido de caducidad no revela ni registra correos ni su hash; no cuenta como oráculo de existencia de cuentas.
- **INV-021-003**: las salidas del script y las actas contienen solo contadores y UUID (nunca EXIF, coordenadas, nombres de archivo ni URL).
- **NFR-021-001**: techo de los agentes `REVIEW`; solo Neo marca `[x]`/`COMPLETED`, firma `APPROVED`/`LOCKED` y autoriza dependencias Nivel 2.
- **NFR-021-002 (prueba local primero)**: toda `[IMPL]` se prueba en local (puertos aislados `E2E_API_PORT`/`E2E_WEB_PORT`, sin `pkill`) con `npx tsc --noEmit`, `npx vitest run <spec dirigida>` y verificación manual **antes** de las compuertas del bloque; ambas viven en la única tarea de gate del bloque.
- **NFR-021-003 (compuertas por etapa, `CLAUDE.md` §7)**: un solo gate por bloque = `tsc` + `vitest` dirigido + `verify-oracles` + `verify-traceability --feature 021`; `test:gate` solo en la tarea de cierre.
- **NFR-021-004**: cero dependencias nuevas; una sola migración (columna `inviteChannel`, aditiva); oráculos de conteo (`t1258`, `t1269`, `t1307`) se actualizan si cambia el conteo de acciones de auditoría.
- **NFR-021-005**: cero contratos formales nuevos **en el alcance original** (bloques A–F, D-E 5): sin JSON en `contracts/` para esos bloques; las actas son Markdown en `claude/`. **Salvedad (E-021-01, H-M021q-02 opción 1, aprobada por Neo el 2026-12-05):** los contratos DRAFT de los deltas posteriores — `terms-acceptance` (NFR-021-006), `avatar-focus` (Bloque N), `admin-profile` (NFR-021-008), `admin-credentials` (NFR-021-009) y `admin-notifications` (NFR-021-010) — y el delta aditivo 004/002 de `assignments-read-annex.md` (T3169, MINOR de 004 a 3.6.0) **quedan fuera del conteo «cero contratos nuevos»**; cada uno nace en `DRAFT`, se firma por Neo en su tarea de gobierno (T3005, T3090, T3130, T3110, T3153, T3168) y no altera ningún contrato `APPROVED`/`LOCKED` salvo el delta de T3169. `specs/001..020/contracts/**` permanecen intocables fuera de T3169; `src/generated/**` solo lo escribe `compile-contracts.sh`.

## Success Criteria
- **SC-021-001**: 0 apariciones de «hora de Bogotá» en las superficies de cuidado (prueba de ausencia sobre «Hoy», «Vigente hasta» y la vista pública); `t1656` y `t1931` verdes en ausencia.
- **SC-021-002**: tras el barrido a +30 d, 0 filas `INVITED` de canal `EMAIL` (con y sin cuenta); las de canal `USERNAME` y los estados terminales intactos; reinvitación `202` uniforme.
- **SC-021-003**: 0 correos o hashes en logs, auditoría y notificaciones del barrido (prueba de barrido de seguridad).
- **SC-021-004**: el dry-run previo al `apply` da 0 `errores_de_almacenamiento`; el segundo dry-run posterior da `a_sanear = 0`.
- **SC-021-005**: las actas D3 existen en disco con solo contadores y UUID (0 EXIF, coordenadas, nombres o URL).
- **SC-021-006**: tras el `apply`, 0 bindings IAM temporales (`objectUser`) y 0 bindings a nivel de proyecto; reversión verificada.
- **SC-021-007**: `tsc`, `verify-oracles` y `verify-traceability --feature 021` en CUMPLE; `npm run test:gate` verde una sola vez al cierre.
- **SC-021-008**: 0 contratos nuevos, 0 dependencias nuevas y 1 migración aditiva.

## Trazabilidad
| Elemento | Cubierto por |
|---|---|
| US-021-A (CUI21-001..004) | Bloque A (T2921..T2927), SC-021-001 |
| US-021-B (CAD21-001..005) | Bloque B (T2930..T2940), EDGE-021-001/002/014, SC-021-002/003 |
| US-021-C (FOT21-001..007, SAN21-002) | Bloque C (T2950..T2963), EDGE-021-003..013, SC-021-004..006 |
| N-21-01 / N-21-02 | Bloques D y E (T2970..T2981) |
| US-021-F (DEU21-001..003) | Bloque F (T2991..T2999) |
| VER21-001/002 | Cierre (T3000..T3004), SC-021-007/008 |

## Strategic gates
`/trinity`: D2 y fotos (datos sensibles, EXIF, IAM) · `/rama`: D2 y D3 · `/mifune`: ya emitido sobre `plan.md` (recortes D-E aplicados) · `/mouse`: **una sola re-validación** de spec/plan/tasks tras este ajuste (T2911); `T2950` espera su PASS. No hay rondas repetidas por hallazgos BAJA/INFO.

---

# DELTA 021-bis — Issues de GitHub Project #5 incorporados (pendiente de firma de Neo)

> **Estado del delta: `DRAFT — pendiente de firma de Neo` (Nivel 2).** Lo anterior de este archivo (bloques A–F, T2909..T3004, D-A..D-F, Q21, EDGE-021-001..014, INV-021-001..003, NFR-021-001..005, SC-021-001..008) **no se modifica**. El delta lo extiende por directiva de Neo del 2026-12-04 («mantener todo»): los Issues #137, #138, #139, #147, #148, #149 y #150 **entran en 021** (origen: `claude/inbox-feature-021.md`, Q21-08 resuelta al unificar). **D-F queda superada por este delta en lo que respecta a esos 7 Issues** (la frase «fuera de 021» de las secciones anteriores deja de aplicar a ellos cuando Neo firme T3005); hasta esa firma, el texto original sigue vigente. Cada fila de «Alcance» y «Mapa» de arriba que diga «GH: pendiente de Neo» se interpreta, para estos bloques, con las etiquetas de la tabla siguiente.

## Mapa GH → bloque (delta)

| Issue | Bloque | Prefijo de REQ | Contratos |
|---|---|---|---|
| [GH:#137] | G — Sistema unificado de mensajes y burbujas semánticas | `UXM21` | ninguno |
| [GH:#138] | H — Rendimiento, caché en memoria por sesión, skeletons y «Acerca de» SPA | `PER21` | ninguno |
| [GH:#139] | I — Mejoras del portal `/admin` | `ADM21` | ninguno (default: sin endpoint nuevo) |
| [GH:#147] | J — Bug del título de síntoma | `BUG21` | ninguno |
| [GH:#148] | K — Pulido UX en Mascotas | `PRF21` | ninguno |
| [GH:#149] | L — Registro: Términos y Condiciones y medidor de contraseña | `REG21` | `terms-acceptance` (DRAFT, 1 OpenAPI + 1 esquema + 1 catálogo de 1 código) |
| [GH:#150] | M — Umbral de cobertura en CI | `CIC21` | ninguno |

Orden de ejecución del delta: Fase 0 delta, J (bug, el más pequeño), M, G (los demás consumen el catálogo de mensajes), I, K, H, L, Cierre delta. Los bloques del delta son independientes de A–F y de la compuerta D3: ninguna tarea del delta toca fotos guardadas ni la migración T2959. **Excepción de dependencia:** el cierre T3000/T3001 no puede ejecutarse hasta que cierren los bloques G..M (regla transversal añadida en `tasks.md`, T3087).

## Decisiones por defecto del delta (nota de spec; revisión de Neo al cierre, sin preguntas)

Criterio común: el default **más conservador** (menor superficie, sin dependencias nuevas, sin cambio destructivo, reversible). Ninguna queda abierta; Neo las revisa en T3005 y al cierre (T3003).

| Id | Issue | Decisión por defecto | Alternativa descartada |
|---|---|---|---|
| **DD-21-01** | #148 (`needs-decision`) punto 5, proporción de fotos de perfil | **Se mantiene el recorte cuadrado 512×512 vigente** (`AvatarCropper.tsx`/`avatar-crop.ts`) sin cambio de código; se documenta la evaluación y las opciones en la nota N-21-03 (`claude/nota-021-avatar-proporcion.md`) y Neo decide si abre una feature posterior | Conservar proporción original o subir sin recorte: cambia contrato de fotos, saneo, tamaño máximo y presentación en todas las superficies; es riesgo de regresión (D3) |
| **DD-21-02** | #148 punto 4, ubicación en otros Tipis | Se muestra el ícono/etiqueta de ubicación y Tipi **solo si el rol del usuario en ese Tipi ya puede leer** esa información; sin ampliar permisos ni payloads sensibles. Primero diagnóstico de solo lectura (T3059) | Mostrarlo siempre: puede filtrar ubicación a roles sin permiso |
| **DD-21-03** | #149, alcance de T&C | La casilla y la validación aplican a **las dos vías de alta** (`/auth/register` y `/auth/google/username`), para que Google no sea un rodeo; solo cuentas **nuevas**, sin relleno retroactivo (cuentas anteriores con `terms_accepted_at` nulo) | Solo `/register`: deja la vía Google sin aceptación |
| **DD-21-04** | #149, qué se registra | Solo fecha del servidor y versión del texto (`terms_accepted_at`, `terms_version`), **sin IP ni agente de usuario**; sin acción de auditoría nueva (no cambia el conteo de `t1258`/`t1269`/`t1307`); el contrato queda `DRAFT` y se revisa por `/rama` y `/trinity` antes de implementar (T3068) y por Neo (T3069) | Auditar IP y agente: dato personal innecesario |
| **DD-21-05** | #149, medidor de contraseña | **Solo cliente**; espeja la política del servidor ya vigente (`password-policy.ts`: 10 a 128, mayúscula, número, símbolo); no cambia la política ni el cuerpo; la contraseña no sale del campo (INV-021-006) | Endurecer la política o validar en una ruta nueva |
| **DD-21-06** | #138, caché | Caché SWR **solo en memoria del módulo JS** (sin `localStorage`, `sessionStorage`, `IndexedDB` ni Cache API, cumple 018), clave por usuario y recurso, vaciada al cerrar sesión o cambiar de cuenta; solo recursos de lectura de pestañas ya visitadas; sin cachear errores ni datos de `/admin` ni de enlaces temporales de cuidador | Persistir entre recargas: viola 018 |
| **DD-21-07** | #138, aviso de espera | Se muestra tras **4 s** de petición sin respuesta (valor constante y comprobable) con el texto «Conectando con el servidor, esto puede tardar unos segundos...», sin mencionar el nivel gratuito; solo `role="status"` | Aviso inmediato: alarma innecesaria |
| **DD-21-08** | #139, perfil/avatar de `/admin` | Avatar con **iniciales del administrador conectado** y el **rol bajo el nombre** (Super administrador, Operador, Soporte); **sin subida de imagen** (no hay almacenamiento ni saneo de medios para administradores) | Subir foto de admin: nueva ruta de medios y datos personales |
| **DD-21-09** | #139, notificaciones de `/admin` | Reutiliza los **componentes visuales** del portal web; eventos derivados de **endpoints `/api/admin/*` que ya existen** (solicitudes pendientes, disputas abiertas) con lectura por consulta, sin tabla, endpoint ni contrato nuevo; si el diagnóstico (T3037) muestra que hace falta un endpoint nuevo, se **escala a Neo** con contrato `DRAFT` en lugar de implementarlo | Crear tabla/endpoint de notificaciones admin sin diagnóstico |
| **DD-21-10** | #147, qué es «título autogenerado» | Se limpia el título al salir de `SYMPTOM` **solo si** coincide exactamente con el rótulo de algún síntoma del catálogo **y** el usuario no lo ha editado a mano (marca de edición manual en el formulario); un título tecleado por el usuario se conserva siempre | Limpiar siempre: borra texto propio |
| **DD-21-11** | #150, constitución | La dispensa de cobertura en CI (92 %) se registra como **dispensa soberana de Neo (Nivel 2) en T3081**, igual que la dispensa previa de ramas ya anotada en `vite.config.ts`; **no se edita** la constitución (§5, 95 %) y el umbral local sigue en 95 | Editar la constitución |
| **DD-21-12** | #137 | El catálogo vive en un módulo de presentación compartido por web y `/admin`, con **4 variantes cerradas** (`error`, `guide`, `success`, `warning`), sin props de color o tamaño libres; la migración de superficies se hace por inventario y sin cambiar textos | Props visuales libres: reintroduce estilos por vista |
| **DD-21-13** | #138 punto 5, «Acerca de» | «Acerca de» pasa a ser una vista SPA con la cabecera persistente y el enlace «Volver a Mascotas» con sesión activa (texto unificado en todas las páginas con sesión, incluida «Acerca de»; directiva de Neo 2026-12-04, corrige «Volver a mis mascotas»); **sin sesión** conserva su enlace actual de retorno; sin cambio de contenido ni de contrato `about` | Reescribir la página |

## User Stories del delta

### US-021-G — Sistema unificado de mensajes y burbujas semánticas `[GH:#137]` (P1)
Como usuario o administrador, todos los mensajes se ven coherentes según su tipo.
- **REQ-UXM21-001**: un único catálogo/componente de mensajería (p. ej. `StatusBubble`) con cuatro variantes cerradas: Error, Explicación/Guía, Éxito y Advertencia (DD-21-12).
- **REQ-UXM21-002**: cada variante hereda fuente, ícono, burbuja y contraste WCAG AA sin que la vista asigne atributos visuales propios (sin color, tamaño ni clase libre por llamada).
- **REQ-UXM21-003**: los mensajes de la app web y de `/admin` se migran al catálogo según un inventario previo (texto sin cambios); lo no migrable queda listado con motivo.
- **REQ-UXM21-004**: accesibilidad: `role="alert"` solo para Error; `role="status"`/`aria-live="polite"` para el resto; el ícono no es el único portador del significado; foco y lectores respetados; `prefers-reduced-motion`.
- **REQ-UXM21-005**: una prueba de regresión (precedente `no-unstable-default-api-prop`) impide estilos manuales de mensajes nuevos fuera del catálogo.

### US-021-H — Rendimiento, caché en memoria, skeletons y «Acerca de» SPA `[GH:#138]` (P1)
Como usuario, navegar entre pestañas es inmediato sin comprometer seguridad ni frescura.
- **REQ-PER21-001**: caché *stale-while-revalidate* en memoria por sesión: al volver a pestañas visitadas (`Mascotas` → `Tipis` → `Mascotas`) se muestran al instante los datos en memoria y se revalidan en segundo plano; las mutaciones invalidan lo afectado (DD-21-06).
- **REQ-PER21-002**: la caché se vacía al cerrar sesión y al cambiar de cuenta; no usa `localStorage`, `sessionStorage`, `IndexedDB` ni Cache API; clave por usuario (INV-021-004, EDGE-021-017).
- **REQ-PER21-003**: diagnóstico del *cold start* y de las cascadas secuenciales de las vistas principales, y paralelización de las peticiones independientes; evidencia en `claude/diag-021-H-rendimiento.md` con tiempos, sin datos de usuario.
- **REQ-PER21-004**: skeletons y transiciones suaves en los estados de carga, con `prefers-reduced-motion` respetado.
- **REQ-PER21-005**: aviso contextual de espera tras 4 s (DD-21-07), sin mencionar el nivel gratuito, accesible (`role="status"`).
- **REQ-PER21-006**: «Acerca de» se integra en la navegación SPA sin recarga completa, sin vista sin cabecera, con enlace de retorno «Volver a Mascotas» (mismo texto que en el resto de las páginas con sesión, directiva de Neo 2026-12-04) si hay sesión (DD-21-13).

### US-021-I — Mejoras del portal `/admin` `[GH:#139]` (P1)
Como administrador, el portal explica el identificador, muestra mi perfil y me avisa de pendientes, sin cruzar sesiones.
- **REQ-ADM21-001**: tooltip accesible (hover y foco) en «Identificador personal» (`person_id`) que explica qué es el identificador pseudonimizado de auditoría y para qué se usa.
- **REQ-ADM21-002**: el avatar genérico `SA` se reemplaza por iniciales del administrador conectado y su rol bajo el nombre (DD-21-08).
- **REQ-ADM21-003**: centro de notificaciones de `/admin` con los componentes visuales del portal web, respaldado solo por `/api/admin/*` y la sesión `argos_admin_session` (DD-21-09, INV-021-005, EDGE-021-018).
- **REQ-ADM21-004**: un único mensaje de estado vacío en Solicitudes al resolver la última (`RegistrationsPanel.tsx`), sin los dos mensajes redundantes.

### US-021-J — Bug del título de síntoma `[GH:#147]` (P1)
- **REQ-BUG21-001**: al cambiar la categoría fuera de `SYMPTOM`, si el título es el rótulo autogenerado (DD-21-10) se limpia el campo `title` (`RecordForm.tsx`, `symptoms.ts`).
- **REQ-BUG21-002**: un título propio del usuario se conserva, incluso si coincide con un rótulo, cuando lo escribió él (EDGE-021-019).

### US-021-K — Pulido UX en Mascotas `[GH:#148]` (P1)
- **REQ-PRF21-001**: estado vacío inicial destacado («No hay mascotas en este contexto. Usa «Nueva mascota» para añadir la primera.») y botón circular `+` (`PetsRailAddButton.tsx`) en el verde acento de la plataforma, siempre resaltado también con mascotas.
- **REQ-PRF21-002**: con `cards.length === 0`, `PetsPage.tsx` no renderiza «Selecciona una mascota para ver su ficha.».
- **REQ-PRF21-003**: tooltips accesibles (hover, foco, `aria-describedby`, Esc) en «URL del avatar» y «Microchip» de `PetForm.tsx`, con el texto exacto del Issue en esencia (enlace externo opcional que no se renderiza como imagen; identificador de 15 dígitos, dónde consultarlo y para qué sirve en Tipi).
- **REQ-PRF21-004**: ícono de ubicación y Tipi visibles también al consultar mascotas de otros Tipis, respetando permisos (DD-21-02, EDGE-021-021).
- **REQ-PRF21-005**: evaluación documentada de la proporción de fotos de perfil; por defecto sin cambio (DD-21-01), nota N-21-03 y decisión de Neo.

### US-021-L — Registro: Términos y Condiciones y medidor de contraseña `[GH:#149]` (P1)
- **REQ-REG21-001**: casilla obligatoria de aceptación de Términos y Condiciones en `RegisterPage` (`AuthPages.tsx`), con enlaces a `/terminos` y `/privacidad` (nueva pestaña, `rel="noopener"`), foco al error y mensaje claro.
- **REQ-REG21-002**: validación en servidor en ambas vías de alta (DD-21-03): sin `termsAccepted: true`, 422 `ERR-REG21-TERMS-REQUIRED` uniforme y antes de consultar existencia; al aceptar se guardan `terms_accepted_at` (reloj del servidor) y `terms_version` (valor de servidor); cuentas anteriores intactas.
- **REQ-REG21-003**: contrato formal DRAFT `specs/021-fotos-invitaciones-pulido-residual/contracts/{openapi/terms-acceptance.openapi.yaml, schemas/terms-acceptance.schema.json, errors/error-catalog.json}`; solo Neo lo pasa a `APPROVED`; se compila a `src/generated/` solo tras su firma.
- **REQ-REG21-004**: indicador de fortaleza de contraseña en tiempo real, accesible (`aria-live="polite"`, no solo color), que muestra longitud mínima 10, mayúscula, número, símbolo y nivel, espejando la política vigente del servidor; solo cliente (DD-21-05, INV-021-006).
- **REQ-REG21-005**: auditoría de T&C: `/rama` y `/trinity` revisan antes de implementar qué se registra, retención y base legal del dato, y el texto/versión de `legal-documents.ts`; el hallazgo, si lo hay, se resuelve antes del código (DD-21-04).

### US-021-M — Umbral de cobertura en CI `[GH:#150]` (P2)
- **REQ-CIC21-001**: en `vite.config.ts` los umbrales son 95/95 (líneas/ramas) en local y 92/92 cuando `process.env.GITHUB_ACTIONS === 'true'`, comprobable con una prueba.
- **REQ-CIC21-002**: dispensa soberana de Neo (Nivel 2) registrada por escrito antes del cambio, sin editar la constitución (DD-21-11); el comentario obsoleto de `vite.config.ts` (90/92) se corrige.

## Escenarios, invariantes y NFR del delta

| ID | Escenario / regla (verificable) |
|---|---|
| **EDGE-021-015** | Registro sin `termsAccepted: true` da el mismo 422 `ERR-REG21-TERMS-REQUIRED` exista o no el usuario o el correo; la comprobación va antes de la existencia (REQ-REG21-002). |
| **EDGE-021-016** | En `/auth/google/username` sin la casilla, el 422 no consume el estado OAuth ni retira `argos_oauth`; el reintento con casilla crea una sola cuenta. |
| **EDGE-021-017** | Tras cerrar sesión o iniciar otra cuenta, la caché en memoria está vacía y no hay clave de datos en `localStorage`/`sessionStorage`/`IndexedDB`; una respuesta en vuelo de la cuenta anterior no se pinta (REQ-PER21-002). |
| **EDGE-021-018** | El centro de notificaciones de `/admin` solo llama a `/api/admin/*` con `argos_admin_session`; con sesión web no muestra ni lee nada de admin, y el portal web no consume endpoints admin. |
| **EDGE-021-019** | Un título escrito a mano que coincide con un rótulo de síntoma se conserva al cambiar de categoría; el autogenerado intacto se limpia. |
| **EDGE-021-020** | Con `GITHUB_ACTIONS=true` los umbrales evaluados son 92/92; sin la variable, 95/95. |
| **EDGE-021-021** | En un Tipi donde el rol no puede leer la ubicación, el ícono y la etiqueta no se renderizan ni viajan en el payload. |
| **INV-021-004** | La caché de sesión no se persiste en ningún almacenamiento del navegador y no sobrevive a cierre de sesión ni cambio de cuenta. |
| **INV-021-005** | Las sesiones web (`argos_session`) y admin (`argos_admin_session`) no se cruzan en ninguna petición del delta. |
| **INV-021-006** | El medidor de contraseña no envía, registra, persiste ni expone la contraseña fuera del campo; la política del servidor no cambia. |
| **NFR-021-006** | Extensión acotada de NFR-021-004/005 solo para el delta: máximo **1 contrato nuevo en DRAFT** (`terms-acceptance`, 3 archivos), **1 migración aditiva por motor** (`terms_accepted_at`, `terms_version`, NULL, sin relleno), cero dependencias nuevas; `specs/001..020/contracts/**` y `src/generated/**` siguen intocables hasta firma de Neo. |
| **NFR-021-007** | Toda tarea de UI nueva (G, H, I, K) tiene prototipo HTML + Tailwind de `/sati` aprobado por Neo antes de implementar, cuando cambia la apariencia (regla de `entorno-y-lecciones.md`). |

## Success Criteria del delta
- **SC-021-009**: 0 mensajes con estilo manual fuera del catálogo en web y `/admin` (prueba de regresión verde) y contraste AA por variante.
- **SC-021-010**: ida y vuelta Mascotas → Tipis → Mascotas muestra datos al instante desde memoria; tras cerrar sesión la caché está vacía; 0 claves en almacenamiento del navegador.
- **SC-021-011**: `/admin` con tooltip de `person_id`, avatar/rol propios, centro de notificaciones sobre `/api/admin/*` y un único mensaje vacío en Solicitudes.
- **SC-021-012**: 0 títulos «Vómito» residuales tras cambiar de categoría; título propio conservado.
- **SC-021-013**: registro sin T&C rechazado en ambas vías con 422 uniforme; con T&C guarda fecha y versión; medidor visible y accesible.
- **SC-021-014**: umbrales 92/92 solo en Actions y 95/95 en local, con dispensa de Neo en disco.

## Trazabilidad del delta
| Elemento | Cubierto por |
|---|---|
| US-021-G (UXM21-001..005) | Bloque G (T3010..T3020), SC-021-009 |
| US-021-H (PER21-001..006) | Bloque H (T3021..T3036), EDGE-021-017, INV-021-004, SC-021-010 |
| US-021-I (ADM21-001..004) | Bloque I (T3037..T3047), EDGE-021-018, INV-021-005, SC-021-011 |
| US-021-J (BUG21-001..002) | Bloque J (T3048..T3052), EDGE-021-019, SC-021-012 |
| US-021-K (PRF21-001..005) | Bloque K (T3053..T3067), EDGE-021-021 |
| US-021-L (REG21-001..005) | Bloque L (T3068..T3080), EDGE-021-015/016, INV-021-006, SC-021-013 |
| US-021-M (CIC21-001..002) | Bloque M (T3081..T3086), EDGE-021-020, SC-021-014 |
| Fase 0 y cierre del delta | T3005..T3009 y T3087..T3089, NFR-021-006/007 |

## Strategic gates del delta
`/mouse`: una sola re-validación estructural del delta (T3007) · `/rama` y `/trinity`: T&C (T3068, T3078) y caché/aislamiento (T3008, T3034, T3045) · `/seraph`: aislamiento de sesión admin y registro (T3045, T3078) · `/sati`: prototipos y WCAG de G, H, I, K · `/link`: umbral de CI (T3085). Sin rondas repetidas por BAJA/INFO.

---

# DELTA 021-ter — Foto de perfil sin recorte forzado (Bloque N, `[GH:#148]` punto 5; pendiente de firma de Neo)

> **Estado: `DRAFT — pendiente de firma de Neo` (Nivel 2, T3090).** Lo anterior de este archivo **no se modifica** (el default DD-21-01 queda **sustituido** por la decisión firme de Neo del 2026-12-04, ver `avatar-focus-annex.md` §1). Diseño, límites y migración: `avatar-focus-annex.md`. Contrato DRAFT nuevo: `contracts/{openapi/avatar-focus.openapi.yaml, schemas/avatar-focus.schema.json, errors/avatar-focus.error-catalog.json}`.

### US-021-N — Foto de perfil sin recorte `[GH:#148]` (P1)
- **REQ-PRF21-006**: la foto de perfil de la mascota y de la cuenta se guarda **completa** (sin recorte en cliente ni servidor), saneada de EXIF como hoy; ya no se exige imagen cuadrada.
- **REQ-PRF21-007**: el usuario fija un punto de encuadre `{x,y}` (enteros 0..100); la API lo recibe en el `PUT` (query `focusX`/`focusY`) y en `PATCH .../avatar/focus`, y lo devuelve como `avatarFocus` (`null` = centrado); cambiar el foco no incrementa `avatarVersion`.
- **REQ-PRF21-008**: límites de imagen completa: 2 MiB, lado 64..4096 px y ≤ 8 MP en todas las cabeceras declaradas, validados sobre entrada y sobre la salida saneada; el cliente reduce a ≤ 2048 px sin recortar.
- **REQ-PRF21-009**: el avatar se pinta con `object-fit: cover` y `object-position` del foco en todas las superficies; al pulsarlo se abre la imagen completa en el visor (`PET_PROFILE`, `ACCOUNT_PROFILE`).
- **REQ-PRF21-010**: migración aditiva SQLite `0052` y PostgreSQL `0048` con columnas nulas `avatar_focus_x/y` en `pets` y `users`, sin relleno; las fotos existentes quedan centradas y sin reprocesar.
- **EDGE-021-022**: foco parcial, fuera de rango, no entero o con propiedades desconocidas → 422 `ERR-PRF21-AVATAR-FOCUS-INVALID`, antes de leer el cuerpo y sin efectos.
- **EDGE-021-023**: imagen corrupta, de lado < 64 o > 4096, o > 8 MP en cualquier cabecera → 422; > 2 MiB → 413; firma o tipo no admitido → 415; ninguno deja objeto ni fila INTENT huérfanos.
- **INV-021-007**: ninguna foto ya guardada se modifica ni se reprocesa; el foco no contiene datos personales y no entra en el respaldo ni en `/api/shared/*` (DD-21-14).
- **SC-021-015**: subir una foto apaisada de 4000x3000 (reducida a ≤ 2048 por el cliente) conserva la imagen completa, el avatar muestra el área elegida y al pulsarlo se ve completa; las fotos de 512x512 anteriores se ven igual.

| Trazabilidad | Bloque N (T3090..T3108), EDGE-021-022/023, INV-021-007, SC-021-015 |
|---|---|

---

# DELTA 021-ter — Perfil propio del administrador en `/admin` `[GH:#139]` (pendiente de firma de Neo)

> **Estado: `DRAFT — pendiente de firma de Neo` (Nivel 2).** Origen: decisión firme de Neo del 2026-12-04 («`/admin` debe tener una zona de perfil igual a la del portal web, con nombre, foto, cambio de contraseña, preferencias, etc., reutilizando ese módulo»). Es **aditivo**: no modifica REQ-ADM21-001..004, T3037..T3047 ni ningún contrato APPROVED/LOCKED. Extiende US-021-I.

## Decisiones del delta 021-ter

| Id | Decisión | Alternativa descartada |
|---|---|---|
| **DD-21-14** | **Supersede DD-21-08 solo en «sin subida de imagen»**: el administrador puede subir foto propia. Las iniciales y el rol de T3040/T3041 se conservan como respaldo cuando no hay foto. | Mantener DD-21-08 (contradice la decisión de Neo). |
| **DD-21-15** | **Reutilización por copia con prueba de paridad** (precedente `StatusBubble`, T3012/T3013): la parte pura `avatar-crop.ts` se copia a `src/presentation/admin/` y una prueba exige que el cuerpo sea idéntico al de web. Las vistas del perfil se escriben en `admin/` con los estilos del portal; no se importa nada de `web/`. | Módulo neutro `src/presentation/shared/` (exige enmendar T1235 y `presentation-architecture.spec.ts`, Nivel 2, y mover archivos de web con cientos de pruebas); importar de `web/` (prohibido por T1235). |
| **DD-21-16** | **(Enmendada por DD-21-19..DD-21-25, anexo `admin-credentials-annex.md`)** Sin «cambio de contraseña real» ni recuperación en «Mi perfil» mientras no haya correo (EXT-21-01). El perfil de un administrador **solo-Google** no muestra campo de contraseña; muestra «Cuenta de Google» de solo lectura y «Cerrar mis otras sesiones». El perfil de un administrador **con contraseña** muestra «Cambiar contraseña» (con la actual; solo disponible tras cambiar la temporal, DD-21-23); no hay «olvidé mi contraseña». | Recuperación por correo (fuera de alcance); contraseña sin cambio posible. |
| **DD-21-17** | **Preferencias de administrador**: idioma (`es`, fijo), zona horaria IANA y dos interruptores de notificación (solicitudes pendientes, disputas abiertas) que alimentan REQ-ADM21-003. Las preferencias de notificación del portal web (cuidador, actividad, QR) no aplican. | Reusar `NotificationPreferences` de web (otro modelo de datos y otra sesión). |
| **DD-21-18** | **Almacenamiento**: tabla nueva `admin_profiles` sin clave foránea (INV-ADM9-002), una migración aditiva por motor; la foto usa el mismo almacén de medios con un espacio de claves propio de administradores. El nombre visible solo lo ve su dueño. | Columnas en `admin_identities`/`admin_delegates` (la raíz no tiene fila en delegados; dos tablas que tocar). |

## User Story del delta 021-ter

### US-021-I-bis — Perfil propio del administrador `[GH:#139]` (P1)
Como administrador, tengo en `/admin` una zona «Mi perfil» con mi nombre, mi foto y mis preferencias, y puedo cerrar mis otras sesiones, sin que mi sesión de administración se cruce con la del portal de usuarios.
- **REQ-ADM21-005**: `GET`/`PUT /api/admin/profile` (nombre visible, preferencias; `If-Match`); sin fila devuelve valores por defecto (EDGE-021-031).
- **REQ-ADM21-006**: foto propia (`PUT`/`GET`/`DELETE /api/admin/profile/avatar`) con el mismo saneo de 011 y espacio de claves propio (INV-021-013).
- **REQ-ADM21-007**: `POST /api/admin/session/revoke-others` revoca en el servidor las demás sesiones del mismo administrador y conserva la actual; complementa el cambio de contraseña de las cuentas con contraseña (DD-21-16, DD-21-23).
- **REQ-ADM21-008**: la interfaz «Mi perfil» de `/admin` reutiliza la lógica pura de web por copia con prueba de paridad y no importa de `web/`; accesible (WCAG AA, objetivos de 44 px, `StatusBubble` de admin) y sin campo de contraseña para cuentas solo-Google (con contraseña: «Cambiar contraseña», DD-21-23).
- **REQ-ADM21-009**: las rutas del delta solo aceptan `argos_admin_session`; con `argos_session` responden el 404 uniforme y la cookie de admin no autentica `/api/account/*`.

### Reconciliación 021-ter con lo ya implementado (dd84fcc, #139) — decisión por defecto, 2026-12-04
- **Lo implementado** (commit `dd84fcc`, DRAFT pendiente de firma) es una **primera rebanada de solo lectura** que cumple REQ-ADM21-003 ampliado: `GET /api/admin/me` (operationId `getAdminSelf`, 011) añade `displayName` y `avatarVersion` opcionales, y `GET /api/admin/me/avatar` sirve la foto. El nombre y la foto salen de la **cuenta de usuario con correo verificado** que coincide con la identidad de administración; no hay subida ni escritura en `/admin`. Contrato: `contracts/openapi/admin-profile.openapi.yaml` (0.1.0 DRAFT, ya alineado con el código).
- **Lo que este delta describe** (`GET`/`PUT /api/admin/profile`, `/api/admin/profile/avatar`, `admin_profiles`, `revoke-others`; REQ-ADM21-005..007, esquema `admin-profile.schema.json`) es la **evolución editable** y **no está implementada**: sigue en T3130..T3149. **No se contradicen**: las rutas `/api/admin/me*` son la lectura de cabecera ya construida; `/api/admin/profile*` serán la edición. Decisión: se conservan ambas vías, sin renombrar ninguna.
- **Regla de precedencia al construir T3135..T3137:** `displayName`/`avatarVersion` de `/api/admin/me` usarán primero `admin_profiles` (si hay fila/foto) y, si no, caerán a la cuenta de usuario vinculada; `/api/admin/me/avatar` servirá la foto de administrador y, si no hay, la de la cuenta vinculada. Es aditivo: no cambia la forma de la respuesta de `/me`. DD-21-14 (subida propia) rige solo para la evolución; la rebanada actual no sube imágenes.
- **Trabajo ya hecho, con tareas propias** (T3150..T3152, bloque I-ter): `person_id` automático (4e86357), perfil de cabecera (dd84fcc) y backfill local. Sus pruebas citaban T3090/T3091/T3092, IDs que pertenecen a #148 (Bloque N); se renumeran en los comentarios de cabecera.

## Escenarios, invariantes y NFR del delta 021-ter

| ID | Regla (verificable) |
|---|---|
| **INV-021-012** | El sujeto de toda operación de perfil es el `adminId` de la sesión; ninguna ruta, consulta ni cuerpo admite otro id ni lo devuelve; el nombre visible no sale a otros administradores ni a la auditoría. |
| **INV-021-013** | La clave de objeto de la foto de administrador vive en un prefijo propio, distinto del de avatares de usuarios y mascotas; nunca sale en una respuesta; el borrado de una cuenta de usuario no afecta fotos de administradores ni al revés. |
| **EDGE-021-030** | Con `argos_session` (sin cookie admin) cada ruta del delta da el 404 uniforme; con `argos_admin_session` en `/api/account/avatar` o `/api/account/password` el resultado es el de «sin sesión de usuario». |
| **EDGE-021-031** | Administrador sin fila en `admin_profiles` (incluida la raíz): `GET` devuelve 200 con valores por defecto; el primer `PUT` crea la fila. |
| **EDGE-021-032** | `PUT /api/admin/profile` con `If-Match` obsoleto responde 412 sin escribir; sin `If-Match`, 428; dos `PUT` concurrentes: solo uno gana. |
| **NFR-021-008** | Extensión acotada de NFR-021-006 solo para este delta: **1 contrato nuevo en DRAFT** (`admin-profile`: 1 OpenAPI + 1 esquema, sin catálogo de errores nuevo), **1 migración aditiva por motor** (tabla `admin_profiles`), cero dependencias nuevas; `specs/001..020/contracts/**` y `src/generated/**` intocados salvo la compilación de contratos. |
| **SC-021-017** | En `/admin`, «Mi perfil» guarda nombre y preferencias, sube y quita la foto, cierra las otras sesiones, y con sesión web no se lee ni escribe nada de admin. |

## Trazabilidad del delta 021-ter
| Elemento | Cubierto por |
|---|---|
| US-021-I-bis (ADM21-005..009) | Bloque I-bis (T3130..T3149), INV-021-012/008, EDGE-021-030/031/032, SC-021-017, NFR-021-008 |

---

# DELTA 021-quater — Acceso de administrador con usuario y contraseña `[GH:#139]` (pendiente de firma de Neo)

> **Estado: `DRAFT — pendiente de firma de Neo` (Nivel 2).** Detalle, SQL y explicación en lenguaje llano: `admin-credentials-annex.md`. Aditivo; toca el contrato APPROVED `admin.openapi` solo mediante contrato propio `admin-credentials` (DRAFT) y filas nuevas del registro central de rutas. Decisiones DD-21-19..DD-21-25 (las firmes de Neo: 19, 20, 21; por defecto del arquitecto: 22, 23, 24, 25).

### US-021-O — Alta y acceso de administradores con usuario y contraseña `[GH:#139]` (P1)
Como SUPER_ADMIN, doy de alta a un administrador con usuario y contraseña temporal; él la cambia al primer acceso y entra a `/admin` sin depender de Google.
- **REQ-ADM21-010**: el alta con `mode: PASSWORD` crea la credencial (hash scrypt, `must_change_password = 1`) y devuelve la temporal una sola vez, con `no-store`.
- **REQ-ADM21-011**: `POST /api/admin/auth/password/login` con los mismos hash, límites, bloqueo y mensaje genérico del portal de usuarios (DD-21-21, INV-021-010).
- **REQ-ADM21-012**: cambio obligatorio y voluntario de contraseña (`POST /api/admin/session/password`) con política vigente, contraseña actual y revocación de otras sesiones (DD-21-23); con `must_change = 1` el resto responde 403 (INV-021-011).
- **REQ-ADM21-013**: el administrador raíz puede crearse su propia contraseña desde «Mi perfil» con sesión de Google; nadie más puede (DD-21-22).
- **REQ-ADM21-014**: deshabilitar/reactivar aplica también a cuentas con contraseña (EDGE-021-029).
- **Fuera de alcance**: restablecer/recuperar contraseña en web y `/admin` (EXT-21-01, DD-21-20).

Invariantes INV-021-009..011 y escenarios EDGE-021-025..029: ver anexo §5. **NFR-021-009**: 1 contrato DRAFT (`admin-credentials`), 1 migración aditiva por motor (3 tablas nuevas, cero `ALTER`/`UPDATE`/`DROP`), cero dependencias nuevas. **SC-021-016**: un administrador creado con usuario y contraseña entra, cambia la temporal, usa `/admin`, y tras 5 fallos queda bloqueado como en el portal.

| Elemento | Cubierto por |
|---|---|
| US-021-O (ADM21-010..014) | Bloque O (T3110..T3129), INV-021-009..011, EDGE-021-025..029, SC-021-016, NFR-021-009 |

---

# DELTA 021-quinquies — Campana de `/admin` persistida y lectura de asignaciones `[GH:#139]` `[GH:#148]` (pendiente de firma de Neo)

> **Estado: `DRAFT — pendiente de firma de Neo` (Nivel 2).** Detalle, SQL y alternativas: `admin-notifications-annex.md` (tabla `admin_notification_reads`, PG `0051` / SQLite `0055`) y `assignments-read-annex.md` (delta aditivo 004/002 de `GET /pets/{petId}/assignments`). Aditivo: no toca contratos APPROVED/LOCKED hasta las firmas T3153 y T3168.

### User Stories del delta 021-quinquies

> **Identidades (H-M021q-01):** `US-021-N` queda solo para «Foto de perfil sin recorte» (Bloque N). El «Perfil propio del administrador» (Bloque I-bis) pasa a `US-021-I-bis`, para no duplicar el ID. La campana persistida es `US-021-P` y la lectura de asignaciones, `US-021-Q`.

### US-021-P — Campana de `/admin` con estado «leído» persistente `[GH:#139]` (P1)
Como administrador, quiero que lo que marqué como leído en la campana de `/admin` siga leído al recargar, al entrar con otra sesión y desde otro navegador, para no volver a ver avisos que ya atendí. Extiende US-021-I (T3043).
- **DD-21-26..DD-21-30**: ver anexo `admin-notifications-annex.md` §2 (persistir solo el estado de lectura por administrador; sin FK; retención de 90 días; degradación a memoria; preferencias de I-bis siguen filtrando).
- **REQ-ADM21-015**: el estado «leído» de la campana de `/admin` persiste por administrador y sobrevive a recarga, a otra sesión y a otro navegador.
- **INV-021-014**: el sujeto del estado de lectura es el `admin_id` de la sesión; nunca otro.
- **EDGE-021-033**: fallo de persistencia ⇒ la campana conserva el comportamiento en memoria y avisa. **EDGE-021-034**: evento resuelto ⇒ deja de listarse; su marca expira con la retención. **EDGE-021-035**: «Marcar todo» con más de 200 eventos se envía por lotes de ≤ 200.
- **NFR-021-010**: 1 contrato DRAFT (`admin-notifications`) y 1 migración aditiva por motor (PostgreSQL `0051` / SQLite `0055`); sin cambios a LOCKED. **Nota (H-M021q-02):** NFR-021-010 queda amparado por la salvedad de NFR-021-005. Neo eligió la opción 1 y **aprobó la enmienda E-021-01 el 2026-12-05**; el texto está en NFR-021-005 y su origen en `admin-notifications-annex.md` §8.1.

### US-021-Q — Lectura de asignaciones por todo rol con acceso `[GH:#148]` (P1)
Como miembro de un hogar con acceso a la ficha, quiero ver en qué Tipis está asignada la mascota, sin poder asignar ni desasignar, para saber quién la cuida. Extiende US-021-K. Detalle: `assignments-read-annex.md`.
- **REQ-PRF21-011**: el contrato de `GET /pets/{petId}/assignments` refleja que todo rol con acceso a la ficha puede listar, filtrado a sus Tipis (delta MINOR 004 `3.6.0` y copia en 002; solo `GET`; `PUT`/`DELETE` siguen solo del Propietario Legal).
- **EDGE-021-021**: ubicación/asignaciones no viajan a quien no tiene acceso (ya definida en K).

### Retención y baja definitiva de administradores (delta 021-quinquies) `[GH:#139]`
Detalle: `admin-data-retention-annex.md` (DD-21-32..37). Alta de IDs por orden de Neo (2026-12-05); misma redacción que el anexo.
- **INV-021-015**: tras la baja definitiva de un `admin_id`, ninguna tabla ni objeto de GCS contiene su usuario, su huella verificable, su nombre visible, su zona horaria, sus preferencias ni su foto; solo persisten el esqueleto de DD-21-33 y la auditoría pseudónima.
- **EDGE-021-036**: una cuenta anonimizada no autentica: el login responde el mismo 401 genérico y con tiempo comparable que un usuario inexistente; no se puede reactivar con acceso útil.
- **EDGE-021-037**: si el borrado de la foto falla, la clave queda en la cola y la purga reintenta; la baja no repite ni pierde filas; ejecutarla dos veces da el mismo resultado.

### Success Criteria del delta 021-quinquies
- **SC-021-018**: marcar leídas, recargar y entrar desde otro navegador conserva lo leído; dos administradores no se ven (cubre US-021-P, REQ-ADM21-015, INV-021-014).
- **Q (US-021-Q)**: sin SC propio; se verifica con EDGE-021-021 y la prueba de contrato y de matriz de T3170 (la lista de asignaciones da 200 filtrado a roles con acceso y `PUT`/`DELETE` siguen en 403 para no propietarios).

### Trazabilidad del delta 021-quinquies
| Elemento | Cubierto por |
|---|---|
| US-021-P (ADM21-015) | Bloque P (T3153..T3167), INV-021-014, EDGE-021-033/034/035, SC-021-018, NFR-021-010 |
| US-021-Q (PRF21-011) | Bloque Q (T3168..T3171), EDGE-021-021 |
| Retención de administradores (DD-21-32..37) | T-RET-1, T-RET-2, T-RET-4, INV-021-015, EDGE-021-036/037 |

### Strategic gates del delta 021-quinquies
`/trinity` y `/rama`: spec y contrato de P (T3154) · `/seraph` y `/trinity`: aislamiento por sujeto de sesión (T3164) · `/oracle`: bloque P con los cuatro gates de etapa 1 (T3165) · Neo (Nivel 2): firmas T3153 y T3168 y revisión manual T3166. `test:gate` solo en T3001. Sin rondas repetidas por BAJA/INFO.
