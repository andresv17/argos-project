# Contratos de la Feature 024

Todos nacen `DRAFT` con `approval: null` (Architect, 2026-12-14). **Ninguno está firmado**: el estado `APPROVED` lo fija solo Neo (Nivel 2). No se edita ningún contrato de 001..023; cada cambio es un archivo nuevo que enmienda al vigente. `src/generated/**` solo se produce con `bash scripts/compile-contracts.sh --feature 024` por `/keymaker` tras las firmas (T3908).

Neo resolvió las decisiones D24-01..16 el 2026-12-14 [DECISION-NEO-2026-12-14]; los contratos siguen `DRAFT` y su firma es de Neo.

Solo hay contrato donde 024 cambia **rutas o modelos**. Sin contrato nuevo (cambios de presentación, copy o comportamiento interno): Bloques A, E, F (las 6 claves ya son `writable: true`), G, H, I, J, K, L, N (cálculo en el cliente; la clave `email.cost_micro_usd_per_email` entra al catálogo de parámetros por la vía normal de claves) y O (no cambia rutas).

| Contrato | Estado | GH | Contenido | Firma |
|---|---|---|---|---|
| `openapi/admin-users-0.2.0.openapi.yaml` | **APPROVED** (2026-12-14, T3921; enmienda MINOR sobre `admin-users` 0.1.3 APPROVED) | #179 | `AdminUserSummary.lastActiveAt` (solo `/admin`), `GET /admin/users/{userRef}/quota-resets` (D24-02), nota de login y bloqueo de correo de bajas (D24-03, D24-04) | **T3921** [x] |
| `openapi/admin-users-0.2.1.openapi.yaml` | **DRAFT** (`approval: null`; orden de Neo 2026-12-14; enmienda aditiva sobre `admin-users` 0.2.0 APPROVED) | #179 | `QuotaResetItem.actorName` (string, opcional, `maxLength` 120, nullable): nombre del administrador en el historial de reinicios de cuota; regulariza 5784a69 | **Pendiente de Neo** (firma) |
| `openapi/admin-usage-stats-0.1.0.openapi.yaml` | **APPROVED** (2026-12-14, T4131) | #181 | `GET /admin/stats/usage` (totales por métrica y día, rango ≤ 366 días, sin identificadores de persona) | **T4131** [x] |
| `openapi/account-credentials-0.1.0.openapi.yaml` | **APPROVED** (2026-12-14, T3971) | #180 | `POST /account/password/create` (re-autenticación con Google), `DELETE /account/google` (solo con contraseña y correo local); comportamiento del restablecimiento solo-Google en `x-sdd-derived` (a) | **T3971** [x] |
| `openapi/email-transactional-0.1.5.openapi.yaml` | **APPROVED** (2026-12-14, T3971; enmienda PATCH por delta sobre 0.1.4) | #180 | `PASSWORD_CREATED`, `GOOGLE_UNLINKED` (22 → 24 tipos) | **T3971** [x] |
| `openapi/auth-registration-status-0.1.0.openapi.yaml` | **APPROVED** (2026-12-14, T3951; D24-09 = B) | #193 (024-02) | `GET /auth/registration-status` con ticket opaco por cookie | **T3951** [x] |
| `openapi/google-callback-failure-0.1.0.openapi.yaml` | **DRAFT** (`approval: null`; directiva de Neo 2026-12-14; enmienda MINOR sobre `pet-tracker-api` 3.6.0 `/auth/google/callback`) | #190 | Mismo `400` y `ERR-AUTH-GOOGLE-FAILED`; cuerpo negociado por `Accept` (`text/html` para navegación con `Vary: Accept`, problem+json en el resto), CSP de INV-024-008, sin reflejar `error`/`code`/`state` | **Pendiente de Neo** (firma; T3993) |
| `errors/error-catalog.json` | **APPROVED** 0.1.0 (2026-12-14, T3971/T4131) | #180, #181 | `ERR-CRD24-PASSWORD-ALREADY-SET`, `ERR-CRD24-REAUTH-REQUIRED`, `ERR-CRD24-LAST-ACCESS-METHOD`, `ERR-CRD24-NO-LOCAL-EMAIL`, `ERR-EST24-RANGE-INVALID` | **T3971, T4131** [x] |

## Notas
- **Sin contrato para D24-08**: Neo eligió A (sin `PENDING_EMAIL` ni paso nuevo); no hay contrato de estado previo a la cola.
- **Contratos que NO se tocan**: `admin-parameters` 1.16.0 (las 6 claves de correo ya son editables en el servidor; el defecto es de presentación), `admin-users` 0.1.3 (paginación por cursor ya vigente), `auth-password-reset` 0.1.1 (el restablecimiento solo-Google cambia de comportamiento, no de ruta ni esquema; la nota está en `account-credentials` `x-sdd-derived` (a)).
- **Verificación de sintaxis (2026-12-14)**: todos los YAML parsean con `ruby -ryaml` y el catálogo con `ruby -rjson`. Las reglas `additionalProperties: false` están declaradas en cada objeto con `properties`. La validación completa contra la compuerta (`compile-contracts.sh`, `verify-traceability.sh --feature 024`) espera a T3901 y T3908.
- **Entradas ya cerradas por Neo (2026-12-14)**: D24-03 = A y D24-04 = A (sin bloqueo de correo; `x-sdd-derived` (g)(h) de admin-users 0.2.0), D24-09 = B (registration-status) y D24-13 (`ERR-CRD24-NO-LOCAL-EMAIL`: «Agrega y verifica primero un correo local en tu cuenta»). **Queda solo la firma de Neo** de los cinco contratos y del catálogo.
- **Enmiendas no decisivas (2026-12-14)**: enmiendas no decisivas de `/trinity` (T24-01, T24-02, T24-07, T24-09, T24-14), `/rama` y `/lock` aplicadas a los DRAFT: sin `reauthGrantId` en el cuerpo, roles reales (`SUPER_ADMIN`/`OPERATOR`; `SUPPORT` 403), el `GET` de `registration-status` ya no consume el ticket, y 422/429/`no-store`/`Set-Cookie` de borrado/`bodyLimit` declarados. Siguen `DRAFT`, `approval: null`; ninguna decisión de Neo cambió.
