# Anexo — Acceso de administrador con usuario y contraseña (Delta 021-quater) `[GH:#139]`

> **Estado: `APPROVED` (firmado por Neo, Nivel 2, T3110, 2026-12-04).** Aditivo: no modifica contratos APPROVED/LOCKED ni migraciones desplegadas. Decisiones de Neo del 2026-12-04 incorporadas (no se vuelven a preguntar): ver §1. Restablecimiento de contraseña por correo queda pendiente de proveedor externo (`EXT-21-01`).

## 1. Decisiones de Neo (firmes) y decisiones por defecto del arquitecto

| Id | Decisión | Origen |
|---|---|---|
| **DD-21-19** | Quien da de alta a un administrador desde `/admin` crea **usuario + contraseña temporal**. El nuevo administrador **debe cambiarla en su primer acceso** antes de usar el portal. La temporal se muestra **una sola vez** a quien la crea y **no se guarda en claro**. Google sigue funcionando para quien ya tenga la identidad vinculada. | Neo |
| **DD-21-20** | **Restablecer contraseña (web y admin) queda FUERA DE ALCANCE**: depende de integrar correo. Hueco explícito `EXT-21-01` (§6). No se inventa ningún mecanismo alternativo. | Neo |
| **DD-21-21** | Seguridad **idéntica** a la del portal de usuarios, **importando** (no copiando valores): hash `scrypt` del adaptador vigente (`scrypt-password-hasher.adapter.ts`, N=2^15, r=8, p=1, sal 16 B), política `password-policy.ts` (10..128, mayúscula, número, símbolo, no común), bloqueo `MAX_FAILED_ATTEMPTS`/`LOCKOUT_WINDOW_MINUTES` (hoy 5 fallos en 15 min, `auth-policies.ts`), límite por IP `LOGIN_IP_LIMIT` (hoy 30 en 15 min, `app-config.ts`), verificación ficticia anti-enumeración (ADR-008-14), mismo mensaje genérico de credenciales inválidas. Una prueba exige que el módulo de admin no declare constantes propias (T3114). | Neo |
| **DD-21-22** | **Administrador raíz** (hoy entra con Google): **conserva Google y no recibe contraseña**. Mecanismo mínimo por defecto: en «Mi perfil», solo con sesión de Google vigente, el propio raíz pulsa «Crear mi contraseña de acceso» y elige su usuario; el servidor genera una contraseña temporal (se muestra una vez, cambio obligatorio). **Nadie más** (ni otro SUPER_ADMIN) puede crear credencial para el raíz. | Arquitecto (por defecto) |
| **DD-21-23** | **Cambio voluntario de contraseña SÍ entra** para cuentas con contraseña, solo cuando la temporal ya fue cambiada (`must_change = 0`). Exige la contraseña actual, aplica la política, y revoca las demás sesiones. El mismo endpoint sirve al cambio obligatorio (donde «actual» es la temporal). Las cuentas solo-Google no ven el campo. | Arquitecto (por defecto) |
| **DD-21-24** | **Sin caducidad de la temporal** hasta que exista correo: una caducidad sin restablecimiento dejaría la cuenta irrecuperable. Mientras `must_change = 1` la sesión solo puede llamar a «cambiar contraseña» y «cerrar sesión» (resto: 403 `ERR-ADM21-PASSWORD-CHANGE-REQUIRED`). | Arquitecto (por defecto) |
| **DD-21-25** | **Tablas propias, aditivas** (`admin_credentials`, `admin_credential_sessions`, `admin_credential_attempts`) en lugar de modificar `admin_identities`/`admin_delegates`: ambas tienen `CHECK (provider IN ('GOOGLE'))` y `provider_subject NOT NULL` para estar activas; cambiar un CHECK en SQLite obliga a reconstruir la tabla (riesgo de datos). Sin clave foránea hacia ellas (INV-ADM9-002). | Arquitecto (por defecto) |

## 2. Modelo de datos (SQL propuesto; numeración tras `admin_profiles` 0048 PG / 0052 SQLite)

Archivos: `0049_admin_credentials.sql` (Postgres) y `0053_admin_credentials.sql` (SQLite). Solo `CREATE TABLE`/`CREATE INDEX`; **ningún `ALTER`, ningún `UPDATE`, ningún `DROP`**, sin relleno de datos.

```sql
-- SQLite (STRICT). En Postgres: TEXT -> text, INTEGER flags -> boolean, fechas -> timestamptz.
CREATE TABLE admin_credentials (
  admin_id             TEXT PRIMARY KEY CHECK (length(admin_id) = 36),   -- UUID v4 de IdGeneratorPort, creado al dar de alta
  username             TEXT NOT NULL CHECK (length(username) BETWEEN 3 AND 64),
  username_lower       TEXT NOT NULL CHECK (username_lower = lower(username)),
  password_hash        TEXT NOT NULL,                                     -- scrypt$N$r$p$sal$hash; NUNCA la contraseña
  must_change_password INTEGER NOT NULL CHECK (must_change_password IN (0, 1)),
  password_changed_at  TEXT,                                              -- NULL mientras siga la temporal
  role                 TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN','OPERATOR','SUPPORT')),
  status               TEXT NOT NULL CHECK (status IN ('ACTIVE','DISABLED')),
  person_id            TEXT,                                              -- identificador de control dual (generado al crear, como en 4e86357)
  created_by_admin_id  TEXT NOT NULL CHECK (length(created_by_admin_id) = 36),
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL,
  CHECK (must_change_password = 1 OR password_changed_at IS NOT NULL)
) STRICT;
CREATE UNIQUE INDEX admin_credentials_username ON admin_credentials (username_lower);

CREATE TABLE admin_credential_sessions (            -- misma forma que admin_sessions; solo el SHA-256 del token
  token_hash       TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
  admin_id         TEXT NOT NULL CHECK (length(admin_id) = 36),
  created_at       TEXT NOT NULL,
  last_activity_at TEXT NOT NULL,
  revoked_at       TEXT,
  CHECK (last_activity_at >= created_at)
) STRICT;
CREATE INDEX admin_credential_sessions_admin ON admin_credential_sessions (admin_id);

CREATE TABLE admin_credential_attempts (            -- mismo patrón que login_attempts: instante de cada fallo, ventana deslizante
  username_lower TEXT NOT NULL,
  failed_at      TEXT NOT NULL
) STRICT;
CREATE INDEX admin_credential_attempts_user ON admin_credential_attempts (username_lower, failed_at);
```

Notas para el plan: `role` del raíz con contraseña se revalida contra la lista cerrada de configuración como hoy (EDGE-009-047); el `admin_id` del raíz con contraseña es **el mismo** que ya tiene en `admin_identities`; vigencias de sesión (30 min absolutos, 10 min de inactividad) iguales a `admin_sessions`. El detalle de cómo `getSession` resuelve ambos orígenes lo fija T3112.

## 3. Explicación en lenguaje llano (para Neo)

**¿Qué se guarda?** Por cada administrador con contraseña, una fila con: su usuario, su rol, si ya cambió la contraseña temporal o no, y una **«huella» de la contraseña**. La huella es el resultado de pasar la contraseña por una trituradora matemática (scrypt, la misma del portal de usuarios): de la huella no se puede volver a la contraseña. También se guardan las sesiones abiertas (solo una huella del código de sesión) y los intentos fallidos de entrada (usuario y hora).

**¿Qué NO se guarda?** Nunca la contraseña en sí, ni la temporal, ni en la base de datos, ni en los registros, ni en la auditoría. La temporal solo existe en pantalla, una vez, para quien creó la cuenta; si se pierde, no se puede recuperar (y hoy, sin correo, tampoco restablecer: ver §6).

**¿Por qué es así?** Porque si alguien robara la base de datos, no encontraría contraseñas utilizables; y porque se usa exactamente lo mismo que ya protege a los usuarios, en lugar de inventar otra cosa distinta que pudiera ser más débil. Se crean **tablas nuevas** en vez de cambiar las de administradores existentes, porque las existentes están construidas «solo para Google» y modificarlas obliga a reconstruirlas, que es donde se pierden datos.

**¿Cómo se aplica sin perder datos?** El cambio solo **añade** tres tablas vacías. No toca ni una fila de las tablas actuales: los administradores que hoy entran con Google siguen igual, con sus fotos, perfiles y sesiones. Se aplica como las demás migraciones (automática y en orden). Antes de aplicarla se hace la copia de seguridad habitual de `/rama`. Si hubiera que deshacerla, basta borrar esas tres tablas nuevas: no hay nada ajeno que se vea afectado.

## 4. Superficie de API (contrato DRAFT `admin-credentials`, por crear en T3110)

| Método y ruta | Quién | Notas |
|---|---|---|
| `POST /api/admin/administrators` (extiende el alta vigente con `mode: "PASSWORD"` + `username` + `role`) | SUPER_ONLY | Respuesta única con `temporaryPassword` (`Cache-Control: no-store`); la auditoría registra el hecho, no el valor. |
| `POST /api/admin/auth/password/login` | `PUBLIC_PRE_SESSION` | Usuario + contraseña; mismos límites y mismo error genérico que el portal; cookie `argos_admin_session`. |
| `POST /api/admin/session/password` | cualquier sesión con contraseña | Cambio obligatorio y voluntario (DD-21-23); exige actual; revoca otras sesiones. |
| `POST /api/admin/me/credential` | solo raíz con sesión de Google | DD-21-22. |
| Error nuevo | | `ERR-ADM21-PASSWORD-CHANGE-REQUIRED` (403) para sesiones con `must_change = 1`. |

Todas las filas se declaran en `admin-role-registry.ts` y en `x-sdd-role-matrix` (la prueba meta T1525 las compara).

## 5. Invariantes y escenarios nuevos

- **INV-021-009**: la contraseña (temporal o no) no se persiste, registra, audita ni devuelve salvo la temporal una sola vez en la respuesta de creación.
- **INV-021-010**: las constantes de hash, política, bloqueo y límite por IP se importan de los módulos del portal de usuarios; el módulo de admin no declara valores propios.
- **INV-021-011**: con `must_change = 1` ninguna ruta salvo cambio de contraseña y cierre de sesión responde 2xx.
- **EDGE-021-025**: usuario inexistente, contraseña errónea y cuenta deshabilitada devuelven la misma respuesta y tiempo comparable (verificación ficticia).
- **EDGE-021-026**: 5 fallos en 15 min bloquean el usuario (mismo código que el portal); el 429 por IP no escribe nada.
- **EDGE-021-027**: usuario duplicado sin distinguir mayúsculas se rechaza; el espacio de usuarios de administrador es distinto del de usuarios del portal.
- **EDGE-021-028**: una sesión de usuario (`argos_session`) no autentica ninguna ruta del delta y viceversa (404 uniforme).
- **EDGE-021-029**: deshabilitar a un administrador con contraseña revoca sus sesiones; reactivarlo conserva `must_change` y huella.

## 6. Fuera de alcance explícito — pendiente de integrar correo

- **EXT-21-01 Restablecer/recuperar contraseña (portal web y `/admin`)**: no existe en esta feature. Hueco previsto: tabla y flujo de token de un solo uso enviado por correo, a diseñar en una feature posterior cuando exista el puerto de correo. **No hay botón, ruta ni procedimiento manual alternativo.**
- **Consecuencia que Neo debe conocer**: un administrador con contraseña que la olvide queda sin acceso por contraseña hasta que exista correo; si además no tiene Google vinculado, hay que dar de alta una cuenta nueva con otro usuario. Los Google-vinculados no se ven afectados.
- Caducidad de la contraseña temporal (DD-21-24), verificación del correo del administrador y segundo factor: pendientes del mismo hueco.
