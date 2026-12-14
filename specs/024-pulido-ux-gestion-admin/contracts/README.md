# Contratos de la Feature 024

Todos nacen `DRAFT` con `approval: null` (Architect, 2026-12-14). **Ninguno está firmado**: el estado `APPROVED` lo fija solo Neo (Nivel 2). No se edita ningún contrato de 001..023; cada cambio es un archivo nuevo que enmienda al vigente. `src/generated/**` solo se produce con `bash scripts/compile-contracts.sh --feature 024` por `/keymaker` tras las firmas (T3908).

Solo hay contrato donde 024 cambia **rutas o modelos**. Sin contrato nuevo (cambios de presentación, copy o comportamiento interno): Bloques A, E, F (las 6 claves ya son `writable: true`), G, H, I, J, K, L, N (cálculo en el cliente; la clave `email.cost_micro_usd_per_email` entra al catálogo de parámetros por la vía normal de claves) y O (no cambia rutas).

| Contrato | Estado | GH | Contenido | Firma |
|---|---|---|---|---|
| `openapi/admin-users-0.2.0.openapi.yaml` | `DRAFT` (enmienda MINOR sobre `admin-users` 0.1.3 APPROVED) | #179 | `AdminUserSummary.lastActiveAt` (solo `/admin`), `GET /admin/users/{userRef}/quota-resets` (D24-02), nota de login y bloqueo de correo de bajas (D24-03, D24-04) | pendiente (T3921) |
| `openapi/admin-usage-stats-0.1.0.openapi.yaml` | `DRAFT` (nuevo) | #181 | `GET /admin/stats/usage` (totales por métrica y día, rango ≤ 366 días, sin identificadores de persona) | pendiente (T4131) |
| `openapi/account-credentials-0.1.0.openapi.yaml` | `DRAFT` (nuevo) | #180 | `POST /account/password/create` (re-autenticación con Google), `DELETE /account/google` (solo con contraseña y correo local); comportamiento del restablecimiento solo-Google en `x-sdd-derived` (a) | pendiente (T3971) |
| `openapi/email-transactional-0.1.5.openapi.yaml` | `DRAFT` (enmienda PATCH por delta sobre 0.1.4) | #180 | `PASSWORD_CREATED`, `GOOGLE_UNLINKED` (22 → 24 tipos) | pendiente (T3971) |
| `openapi/auth-registration-status-0.1.0.openapi.yaml` | `DRAFT` **condicional a D24-09 = B** | sin GH (024-02) | `GET /auth/registration-status` con ticket opaco por cookie | pendiente (T3951) |
| `errors/error-catalog.json` | `DRAFT` 0.1.0 (incremental) | #180, #181 | `ERR-CRD24-PASSWORD-ALREADY-SET`, `ERR-CRD24-REAUTH-REQUIRED`, `ERR-CRD24-LAST-ACCESS-METHOD`, `ERR-CRD24-NO-LOCAL-EMAIL`, `ERR-EST24-RANGE-INVALID` | pendiente (T3971, T4131) |

## Notas
- **Sin contrato para D24-08 = B** (estado `PENDING_EMAIL`): si Neo lo elige, `/architect` enmienda `auth-registration` con un contrato nuevo y la máquina de estados `STATE-ACCT9-001` antes de T3956.
- **Contratos que NO se tocan**: `admin-parameters` 1.16.0 (las 6 claves de correo ya son editables en el servidor; el defecto es de presentación), `admin-users` 0.1.3 (paginación por cursor ya vigente), `auth-password-reset` 0.1.1 (el restablecimiento solo-Google cambia de comportamiento, no de ruta ni esquema; la nota está en `account-credentials` `x-sdd-derived` (a)).
- **Verificación de sintaxis (2026-12-14)**: todos los YAML parsean con `ruby -ryaml` y el catálogo con `ruby -rjson`. Las reglas `additionalProperties: false` están declaradas en cada objeto con `properties`. La validación completa contra la compuerta (`compile-contracts.sh`, `verify-traceability.sh --feature 024`) espera a T3901 y T3908.
- **Entradas que Neo debe cerrar antes de firmar**: D24-03/04 (admin-users 0.2.0 `x-sdd-derived` (g)(h)), D24-09 (registration-status) y D24-13 (account-credentials `ERR-CRD24-NO-LOCAL-EMAIL`).
- **[ENMIENDA-024-A] (2026-12-14)**: enmiendas no decisivas de `/trinity` (T24-01, T24-02, T24-07, T24-09, T24-14), `/rama` y `/lock` aplicadas a los DRAFT: sin `reauthGrantId` en el cuerpo, roles reales (`SUPER_ADMIN`/`OPERATOR`; `SUPPORT` 403), el `GET` de `registration-status` ya no consume el ticket, y 422/429/`no-store`/`Set-Cookie` de borrado/`bodyLimit` declarados. Siguen `DRAFT`, `approval: null`; ninguna decisión de Neo cambió.
