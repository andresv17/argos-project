# /rama · Feature 018 · T2546 · Inventario de datos personales y sensibles (Ley 1581 de 2012)

- Fecha: 2026-12-02 · Rama: `018-seguridad-2-0` · HEAD `a79a6be` con cambios sin commit en árbol de trabajo (incluye la remediación B9 de /keymaker en `src/` y `terraform/logging.tf`; las líneas se citan sobre el árbol actual).
- Naturaleza: solo lectura. Sin cambios en `src/`, `tests/`, `terraform/`, `.github/`, `tasks.md` ni specs. Sin `[x]`, sin commit, sin push.
- Fuentes: esquema SQLite reconstruido aplicando en memoria las migraciones `src/infrastructure/persistence/sqlite/migrations/0001..0049` (no toca la base real); migraciones PostgreSQL `src/infrastructure/persistence/postgres/migrations/` (espejo; verificación columna a columna pendiente, ver §7); contratos `specs/001-pet-health-tracker/contracts/schemas/*.json`; puertos y casos de uso en `src/application`; dominio en `src/domain`; configuración `terraform/`.
- Nota de fuente: `specs/018-seguridad-2-0/` no tiene `data-model.md`. Por eso el inventario sale del código y de las migraciones, no de un modelo de datos aprobado.

## 1. Veredicto en lenguaje llano

El inventario queda cerrado para el alcance de T2546 con una salvedad de fondo: el producto guarda correo, teléfono, nombre, datos de mascotas, historial clínico, fotos e IP (cifrada/seudonimizada en la aplicación, en claro en el registro de Cloud Run). Las controles técnicos de cifrado en tránsito, retención de logs, exclusiones y HMAC de IP existen. Lo que NO está cerrado es lo jurídico: la política de privacidad y los términos son plantillas con marcadores sin rellenar (`src/domain/legal/legal-documents.ts:22-40`, `validationStatus: 'PENDING_LEGAL_VALIDATION'`). Mientras eso no se cierre, el consentimiento informado de Ley 1581 (art. 12 y 13) no puede darse por cumplido.

Veredicto: **CONDICIONADO**. Inventario completo en lo técnico; pendiente de decisión de Neo en §6.

## 2. Inventario por categoría

Convención: `tabla.columna` = SQLite tras migraciones; `data` = columna JSON. Severidad de dato: **S** = sensible (salud, menores, ubicación, credenciales); **P** = personal identificable; **T** = técnico/seudonimizado; **I** = interno sin dato personal directo.

### 2.1 Cuenta (titular humano)

| Dato | Ubicación | Sev. | Notas y evidencia |
|---|---|---|---|
| Nombre visible (`displayName`) | `users.data` (JSON) | P | Perfil propio y público: `use-case-support.ts:314-322` |
| Usuario (`username`) | `users.username` (único, `LOWER`) | P | Visible a otros miembros de hogar y co-propietarios (`household-use-cases.ts:107`, `co-ownership-use-cases.ts:185`) |
| Correo (`email`) | `users.email` | P | Solo en `toSelfProfile` (`use-case-support.ts:319-322`) |
| Teléfono E.164 | `users.phone` (columna propia, no JSON) | P | `repositories.port.ts:57`; solo lo ve el titular; se usa para la ficha QR con consentimiento por mascota (`emergency-use-cases.ts:120-121`) |
| Idioma y zona horaria | `users.preferred_language`, `users.timezone` | P | Solo perfil propio |
| Hash de contraseña (scrypt) | `users.password_hash` | T (secreto) | Nunca en claro (INV-AUTH-003); `repositories.port.ts:36`. N de scrypt pendiente de Neo (B-Neo) |
| Declaración de mayoría de edad | `users.adult_declared_at`, `users.adult_notice_version` | P | Sin fecha de nacimiento ni documento (`repositories.port.ts` REQ-MEN10-003) |
| Verificación de correo Google | `users.email_verified_at` | T | `repositories.port.ts:41` |
| Estado de aprobación de cuenta | `users.account_status`, `users.decided_at`, `users.decided_by` | I/P | Registro pendiente de aprobación admin (009) |
| Avatar de usuario | `users.avatar_object_id`, `users.avatar_version`; objeto en bucket media | P (imagen) | `user-avatar.routes.ts` |
| Identidad federada Google (`sub`) | `auth_identities.provider_subject` | T/P | Clave única (provider, subject); se borra con la cuenta (`ON DELETE CASCADE`) |
| Preferencias de notificación | `notification_preferences` | I | Una fila por usuario |
| Sesiones | `sessions.token_hash`, `sessions.user_id`, `sessions.data` (JSON) | T | Hash del token; contenido de `data` no revisado en detalle (§7) |
| Intentos de login | `login_attempts.username` (PK, en claro), `failures` | P/T | Clave = nombre de usuario sin hash (`0001_init`); sigue en uso (`login-rate-limit.ts`, `sqlite-repositories.ts`). Sin retención declarada (H-INV-04) |
| Tokens de respaldo | `backup_confirmation_tokens.token_hash`, `expires_at`, `used_at` | T | Hash |
| Recuperación / one-time | `oauth_flow_states` (`pending_email`, `pending_subject`, `code_verifier`) | P/T | Vida corta (`expires_at`); el correo pendiente vive en claro durante el flujo |

### 2.2 Hogar

| Dato | Ubicación | Sev. | Notas |
|---|---|---|---|
| Hogar (nombre y propietario) | `households.id, owner_user_id, data` | P | `data` JSON incluye el nombre del hogar |
| Miembros (rol, estado, usuario) | `household_members` (`user_id`, `role`, `status`, `first_joined_at`, `data`) | P | Usuario y nombre visibles a los miembros (`household-use-cases.ts:100-112`) |
| Invitaciones | `household_invitations.invitee_username`, `invited_by_user_id`, `status` | P | Usuario tecleado en claro; expira/quedan como registro (no hay purga explícita verificada) |
| Foto del hogar | `household_photos.object_id`, `uploaded_by_user_id`, `mime`, `size_bytes` | P (imagen) | Objeto en bucket media |
| Asignación de mascotas a hogares | `pet_assignments` | I | — |

### 2.3 Mascotas (datos de la mascota y de su titular)

| Dato | Ubicación | Sev. | Notas |
|---|---|---|---|
| Nombre, especie, raza, sexo, fecha de nacimiento (`birthDate`, `birthDateIsEstimate`), avatar | `pets.data` JSON + columnas `pets.species`, `pets.neutered`, `pets.birth_date_is_estimate`, `pets.avatar_object_id` | P (de la mascota, vinculado al titular) | Contrato `specs/001-pet-health-tracker/contracts/schemas/pet.schema.json` |
| Microchip | `pets.microchip_id` (en claro) | P (identificador) | Se redacta en logs (`cloud-logging.ts`, patrón de 15 dígitos y clave `microchip_id`/`microchipid`). Chip en claro en `pets` (no verificado si está cifrado en reposo; §4) |
| Biografía | `pets.biography` | P (texto libre) | Solo en la ficha (`use-case-support.ts:495`); puede contener datos del titular |
| Fallecimiento | `pets.life_status`, `pets.deceased_at` | S (sensible en contexto) | 007 |
| Alergias críticas | `pets.critical_allergies` (lista) | **S (salud)** | Se devuelve en la ficha a todo rol que pueda leer la mascota (`pet-use-cases.ts:241, 246`), incluido READER (ver §5, H-INV-01) |
| Peso | `weights.data`, `weights.weight_grams` | **S (salud)** | `0001_init`, `0003` |
| Medidas corporales | `body_measurements.data` | S | `0001_init` |
| Vacunas | `vaccinations.data` (`vaccineName`, `appliedAt`, `nextBoosterAt`, `batchOrClinic`, `notes`) | **S** | `medical-records.schema.json` |
| Desparasitaciones | `dewormings.data` | **S** | `medical-records.schema.json` |
| Visitas médicas | `medical_visits.data` (`diagnosis`, `treatment`, `clinicOrVet`, `observations`) | **S** | `medical-records.schema.json` |
| Parámetros personalizados | `custom_parameters.data` | S/P (libre) | `medical-records.schema.json` |
| Rutinas de cuidado (medicación, dosis) | `care_routines` (`kind`, `title`, `instructions` ≤300, `dose_amount`, `dose_unit`, `times_of_day`) | **S** | Migración 0039; `instructions` es texto libre |
| Bitácora de cuidado | `care_log_entries.note` (≤140), `performed_by_label`, `performed_by_user_id` | S/P | 0039, 0044 |
| Ficha QR de emergencia | `pet_emergency_cards` (`token_hash`, `status`, `consented_by_user_id`, `last_scanned_at`) | S/T | 0041; el token nunca en claro |
| Consentimiento de teléfono por mascota | `pet_emergency_phone_consents` (`phone_hmac` 64 hex, `consented_at`, `notice_version`) | P (seudonimizado) | 0041; el teléfono sale a un escáner público (§5, D-2) |
| Co-propiedad | `pet_co_owners` (`user_id`, `user_pseudonym`, `invited_by_user_id`, `status`) | P | El nombre de la columna `user_pseudonym` no describe lo que guarda: no verificado si contiene un seudónimo o el identificador de usuario (ver H-INV-07) |
| Invitaciones de co-propiedad no resueltas | `co_owner_invitation_unresolved.username_typed` | P | Usuario tecleado aunque no exista el destinatario (`co-ownership-use-cases.ts:165`) |
| Acceso de cuidador | `pet_caregiver_access` (`user_id`, `level`, `care_until`, `granted_by_user_id`) | P | — |
| Opt-in de rutinas para enlace temporal | `care_link_routine_optins` | I/S | — |
| Mascotas de un enlace compartido | `share_link_pets`, `share_links.include_microchip`, `share_links.include_clinical_files` | S (opción explícita del titular) | 0012, 0042 |
| Auditoría de la mascota | `audit_log` (`executor_user_id`, `entity_id`, hashes de estado) | I/P | Sin campos clínicos; hashes SHA-256 de estado |

### 2.4 Archivos (objetos en bucket `media`/`exports`)

| Dato | Ubicación | Sev. | Notas |
|---|---|---|---|
| Fotos y documentos clínicos de mascota | `pet_media` (`kind`, `mime`, `size_bytes`, `original_name`) + objeto en bucket | **S** | `original_name` conserva el nombre original del archivo, que puede contener datos personales (H-018-B3-02 de /sentinels, BAJA). Redacción en logs: `original_name` (cloud-logging.ts) |
| Evidencia de disputa | `dispute_evidence` (`object_key`, `content_type`, `bytes`, `delete_after`) | S/P | Retención por `delete_after`; purga no verificada en detalle |
| Cola de borrado de objetos | `media_deletion_queue` (`object_key`, `reason`, `attempts`) | T | — |
| Respaldos exportados (JSON) | bucket `exports` (`buckets.tf:7`) + `POST /api/backup/export` | S/P (contiene mascotas y registros) | Exportación solo del propio usuario (`backup-use-cases.ts`); cubre clínico |
| Foto de escena | `home_scenes.image_id`, `image_mime`, `image_inputs_snapshot` | P (imagen de hogar/mascotas) | Ver §2.6 |

Los buckets tienen `uniform_bucket_level_access = true` (`terraform/buckets.tf:13`, `terraform/buckets_media.tf:14`). No hay acceso público declarado en los `.tf` revisados.

### 2.5 Cuotas y límites

| Dato | Ubicación | Sev. | Notas |
|---|---|---|---|
| Cuota por correo (escena) | `scene_email_quota_usage.email_key` (HMAC con prefijo `mail:`), `window_key`, `consumed_generations` | T (seudonimizado) | 017 AD-17-30; secreto dedicado `ARGOS_SCENE_QUOTA_HMAC_SECRET` (REQ-IAC18-003) |
| Cuota por usuario (escena) | `scene_quota_carry.owner_user_id`, `scene_actor_limit_marks.user_id` | P (vinculado) | — |
| Intentos de escena | `scene_attempts` (`actor_user_id`, `inputs_snapshot`, `provider_model`, `provider_location`, `provider_cost_micro_usd`, `idempotency_key_hash`) | P/S | `inputs_snapshot` contiene ids de mascotas, especie, raza, sexo y referencias a fotos (`inputs-snapshot.ts:15-22`) |
| Cuotas de invitaciones y acciones | `rate_limit_events.subject_user_id`, `subject_ip_hmac` | T | Ventanas móviles |
| Parámetros de plataforma | `platform_parameters` (`updated_by_user_id`) | I | Sin dato de usuario final |
| Facturación / pagos | No hay tablas de pagos en el esquema reconstruido (0001..0049) | — | Verificado por listado de tablas |

### 2.6 Escena (IA) y proveedor externo

- Envío al proveedor: `src/infrastructure/http/scene-composition.ts:44,125-134` configura `createVertexSceneGenerator` (Vertex AI) y, condicionalmente, `gemini-api`. El payload incluye foto del hogar, fotos de mascotas y especie/raza/sexo (`inputs-snapshot.ts:15-22`).
- Consentimiento: `scene_consents` (`user_id`, `scope`, `provider_id`, `notice_version`, `granted_at`, `revoked_at`); aviso en `GET /api/scene-consent/notice`.
- Ubicación del proveedor: columna `scene_attempts.provider_location`. La política no declara región ni transferencia internacional (§5, D-5).

### 2.7 Admin (portal)

| Dato | Ubicación | Sev. | Notas |
|---|---|---|---|
| Identidad admin | `admin_identities` (`email`, `provider_subject`, `person_id`) | P | 0019; `person_id` añadido después |
| Delegados admin | `admin_delegates.email`, `status`, `invited_at` | P | `admin-delegate-use-cases.ts:83` |
| Sesiones admin | `admin_sessions.token_hash`, `revoked_at` | T | — |
| Auditoría admin | `admin_audit_entries` (`action`, `object_ref` ≤128, `metadata`) | I/P | Sin correo |
| Registros pendientes | `admin-registration-use-cases.ts:73` devuelve `username` y `requestedAt` | P | Necesario para aprobar |

### 2.8 Logs, IP y registros de plataforma

**Logs de aplicación** (`src/infrastructure/http/cloud-logging.ts`):
- Serializador de petición con plantilla de ruta, sin IP, puerto, host, query, Authorization ni Cookie (`cloud-logging.ts:157`).
- Redacción por claves (`SENSITIVE_FIELDS`, `cloud-logging.ts:91`): ampliado por B9 (correo, contraseña, IP, cookie, `phone`, `petIds`, `cursor`, `q`, tokens, `medicationName`, `doseText`). Redacción de correo en texto (`EMAIL_PATTERN`, 017) y de microchip de 15 dígitos (`MICROCHIP_PATTERN`).
- Errores: `console.error` de `server.ts:341` con `redactSecrets` (pendiente de confirmar en B9; ver §7).

**Cloud Run `run.googleapis.com/requests`** (IP, URL, user-agent; escrito por la plataforma):
- Exclusiones del sumidero `_Default` por datos en URL, en `terraform/logging.tf`: `/shared/` (L6), `/invitees ?q=` (L20-24), `/api/pets?q=` (L32-36), `/api/chip-requests?cursor=` (L43-46), callbacks de Google (L54, L66), `/e/` y `/api/emergency/` (L78-90), `/api/pets/.../preview` (L100-103), `/co-owner-invitees?q=` (L112-115), `/api/public/visits` y `src=` (L126-129), notificaciones con id o cursor (L141-144).
- Retención de `_Default`: `google_logging_project_bucket_config "default_bucket_retention"`, `retention_days = 30` (`terraform/logging.tf:150-156`). Valor real en el proyecto: pendiente de T2595a paso 2 [HUM].
- IP en la aplicación: no se guarda en claro. Se guarda HMAC en `rate_limit_events.subject_ip_hmac`, `ip_rate_events.ip_hmac` (0036) y `share_link_audit.ip_hmac` (0012, longitud 64).
- IP en Cloud Run: aceptada para anti-abuso, decisión pendiente de registro formal de Neo (H-04 del baseline).

**Cabeceras y cookies**:
- Cookies de sesión y flujo: `argos_session`, `argos_admin_session`, `argos_admin_oauth`, `argos_oauth` (constantes `SESSION_COOKIE`, `ADMIN_SESSION_COOKIE`, `ADMIN_OAUTH_COOKIE`, `OAUTH_COOKIE`; uso en `plugins/session-auth.ts` y `routes/admin.routes.ts`). Todas `httpOnly`, `sameSite` `strict` o `lax` (`reply.setCookie` en `auth`/`admin`).
- `secure` depende de `COOKIE_SECURE`, por defecto `false`, obligatoria `true` en production/staging (`src/infrastructure/config/app-config.ts:5`; 018 H-S4-04).
- No se detectaron cookies de analítica ni de terceros en el código del servidor. No se revisó el bundle del cliente (§7).

## 3. Cifrado

| Capa | Estado | Evidencia |
|---|---|---|
| Tránsito cliente → app | TLS en el borde (dominio `tipi.pet`); `HSTS` no emitido por la app (hallazgo de /trinity, MEDIA, decisión Neo) | `terraform/variables.tf` referencia `sslmode=require` para Postgres; cabeceras en `plugins/security-headers.ts` |
| Tránsito app → Postgres | `sslmode=require` (REQ-SEC-002) | `terraform/variables.tf:90` |
| Reposo en Cloud SQL | Cifrado por defecto de GCP; **no hay CMEK** declarada en `terraform/` | búsqueda de `kms|cmek|customer_managed` sin resultados |
| Reposo en buckets | Cifrado por defecto de GCP; acceso uniforme (IAM) | `terraform/buckets.tf:13`, `buckets_media.tf:14` |
| Campos sensibles en BD | Hash scrypt (contraseña), SHA-256 (tokens de sesión/QR/enlace), HMAC-SHA-256 (IP, teléfono, correo en cuota, chip). **Datos clínicos y `users.phone`, `login_attempts.username`, `pets.microchip_id` en claro** | esquema §2 |
| Secretos | Solo vía `TF_VAR_*` / GitHub Secrets; sin secretos en Git (`scripts/scan-secrets.mjs`, verde en /trinity B) | `.github/`, `scripts/` |
| SQLite (desarrollo y staging local) | Sin cifrado de disco declarado; `foreign_keys = ON`, `secure_delete = ON` | `sqlite-database.ts` (016) |

## 4. Retención y supresión (lo que está declarado en el repo)

| Dato | Plazo declarado | Fuente |
|---|---|---|
| Logs de Cloud Run `_Default` | 30 días | `terraform/logging.tf:150-156` |
| Notificaciones | Propuesto: 60 días desde `created_at`, o 30 días desde `read_at` (dictamen H-16-02); implementación no verificada | `claude/rama-016-…` (dictamen) |
| Enlace temporal de cuidado | purga a 30 días; etiqueta sustituida | `CARE_LINK_PURGE_DAYS` (015 D1) |
| Visitas públicas (`promo_visits`) | 400 días tope aceptado en dictamen (agregado; purga no verificada en código) | `claude/rama-015-…` T2090-02 |
| Auditoría de la mascota | Sin plazo declarado en `audit_log` en el repo revisado | no encontrado |
| Auditoría de expediente (arbitraje) | 1095 días | 012 (`ARBITER_AUDIT_RETENTION_DAYS`) |
| Auditoría solitaria | 24 meses | `AUDIT_RETENTION_MONTHS` |
| Sesiones y flujos OAuth | Por `expires_at` / `consumed_at` | 0017, 0018 |
| Evidencia de disputa | `delete_after` por fila | 0036 |
| Cuenta | Borrado con cascada (`ON DELETE CASCADE` en las tablas de usuario) + `purgeObjects` de media | `account-use-cases.ts:159`, `account.routes.ts:25` |

Hueco: no hay plazo para `login_attempts`, `audit_log` (sin año/mes declarado en el código revisado), `scene_attempts`, `household_invitations` ni `notifications` tras la cuenta. Se propone que Neo fije una tabla única de retención (§6, D-8).

## 5. Hallazgos (H-INV-*)

| ID | Sev. | Hallazgo | Evidencia |
|---|---|---|---|
| H-INV-01 | ALTA | `criticalAllergies` (dato de salud) se devuelve en la ficha a cualquier rol que pueda leer la mascota, incluido READER, que no tiene `READ_ALERTS`. Las alertas sí se neutralizan para ese rol. Incoherencia de minimización | `pet-use-cases.ts:241, 246`; `domain/access/rbac.ts:43` (READ_ALERTS = OWNER, ADMIN, CAREGIVER); precedente en `care-routine-use-cases.ts:198` (`criticalAllergies: null`) |
| H-INV-02 | ALTA | Política de privacidad y términos sin responsable, jurisdicción ni fecha: `[NOMBRE DEL RESPONSABLE O PROYECTO]`, `[PAÍS / JURISDICCIÓN]`, `[FECHA DE ÚLTIMA ACTUALIZACIÓN]`, `PENDING_LEGAL_VALIDATION`. Bloquea el consentimiento informado (Ley 1581, arts. 12-13) | `src/domain/legal/legal-documents.ts:22-40` |
| H-INV-03 | MEDIA | Envío de fotos de hogar y mascotas, con especie, raza y sexo, a Vertex AI o Gemini API. La región y la transferencia no están declaradas en la política | `scene-composition.ts:125-134`; `inputs-snapshot.ts:15-22`; `scene_attempts.provider_location` |
| H-INV-04 | MEDIA | `login_attempts.username` guarda el nombre de usuario en claro sin plazo de retención | `0001_init.sql` (`username TEXT PRIMARY KEY`); `sqlite-repositories.ts` |
| H-INV-05 | MEDIA | Teléfono del titular (`users.phone`, en claro) se muestra a cualquier persona que escanee la ficha QR con consentimiento activo | `emergency-use-cases.ts:285` (`contactPhones`); `0041_emergency_card.sql` |
| H-INV-06 | MEDIA | Sin CMEK declarada para Cloud SQL ni buckets; cifrado en reposo solo por defecto de GCP | búsqueda en `terraform/` sin resultados |
| H-INV-07 | BAJA | `pet_media.original_name` y `pet_co_owners.user_pseudonym` (nombre de columna a revisar) | `0005`/`0033`; sentinels H-018-B3-02 |
| H-INV-08 | BAJA | `pets.data` incluye `birthDate` y `biography` (texto libre) visibles a READER | `use-case-support.ts:495`; `pet-use-cases.ts:246` |
| H-INV-09 | INFO | IP en `run.googleapis.com/requests` con 30 días y sin registro formal de aceptación | `terraform/logging.tf:150-156`; H-04 del baseline |

## 6. Decisiones que requieren Neo (Nivel 2)

- **D-1** Alergias críticas para READER: ¿se devuelven solo a OWNER, ADMIN y CAREGIVER (propuesta de /rama, con `null` para READER como en `care-routine-use-cases.ts:198`) o se mantiene su acceso por diseño?
- **D-2** Teléfono en la ficha QR pública: ¿se mantiene (consentimiento por mascota) o se muestra enmascarado?
- **D-3** IP en Cloud Run: aceptación formal, base de tratamiento y valor real de retención (T2595a paso 2).
- **D-4** Responsable del tratamiento, jurisdicción y fecha de vigencia en `legal-documents.ts`. Sin esto no hay consentimiento válido.
- **D-5** Transferencia a Vertex AI / Gemini: región y cláusula en la política; ¿se acepta el envío de fotos de mascotas y hogar al proveedor?
- **D-6** `login_attempts`: ¿hash del usuario o plazo de purga?
- **D-7** CMEK para Cloud SQL y buckets (sí/no).
- **D-8** Tabla única de retención para `audit_log`, `notifications`, `scene_attempts`, `household_invitations`, `login_attempts` y cuenta eliminada.
- **D-9** Confirmar que `COOKIE_SECURE=true` queda en staging y production (ya obligatorio en config).

## 7. Límites de esta pasada

- Esquema SQLite reconstruido en memoria. PostgreSQL verificado solo por presencia de migraciones y columnas citadas, no columna a columna.
- `sessions.data` y el contenido JSON de `pets.data`/`users.data` se listan por nombre de campo desde el dominio; no se inspeccionó cada subcampo.
- No se revisó el bundle del cliente (`src/presentation/web`) para cookies de terceros ni almacenamiento local.
- No se verificó el valor real de `retention_days` ni el estado de las exclusiones en Logs Explorer (T2595a/T2595b, [HUM]).
- `server.ts:341` puede haber cambiado en B9; revalidar con `tests/security/rama-018-b5-privacidad-logs.security.spec.ts`.
- No se ejecutaron gates (T2546 no modifica código). Las líneas se citan sobre el árbol de trabajo del 2026-12-02.

## 8. Estado de tareas

- T2546: inventario técnico cerrado en esta acta. **Sin `[x]`** (techo de agentes: REVIEW). Pendiente: D-1..D-9 y los cierres [HUM] de T2595a/b.
- Recomendación de vinculación: `claude/privacidad-018-minimizacion-criterio-2026-12-02.md` (criterio de T2548).

FROM: Rama · TO: Morpheus · STATUS: Validation Required · DETAILS: inventario técnico de T2546 completado con 9 decisiones para Neo (D-1..D-9) y 9 hallazgos (H-INV-01..09; 2 ALTA). · Nivel de datos: sin valores reales de usuario en esta acta.
