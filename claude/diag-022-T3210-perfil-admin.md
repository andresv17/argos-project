# Diagnóstico T3210 — `GET /api/admin/profile` y carga de `ProfilePanel` ([GH:#157], REQ-BUG22-001)

Fecha: 2026-12-07 · Autor: /keymaker · Alcance: solo lectura (sin cambios en `src/` ni `tests/`, sin commit, sin `test:gate`).

## 0. Precondición del entorno
```
$ echo "TEST_DATABASE_URL=[${TEST_DATABASE_URL}]"
TEST_DATABASE_URL=[]
```
`TEST_DATABASE_URL` está **vacía**: no hay PostgreSQL de prueba. Se reprodujo en `memory` y `sqlite`. La parte PG real queda **PENDIENTE DE ARNÉS** y se cubrió con lectura de código (§H1) y con la evidencia de CI del migrador contra Neon. No se tocó producción.

## 1. Camino de la petición (lectura de código)
- UI: `ProfilePanel.tsx` -> `load()` -> `getOwnProfile()` (`profile-api.ts`). Todo resultado distinto de `OK`/`SESSION_LOST`/`PASSWORD_CHANGE_REQUIRED` -> `setState('ERROR')` -> `PROFILE_LOAD_FAILED`.
- `profile-api.ts`: `200` solo es `OK` si `parseOwnProfile(json) !== null` **y** el `ETag` cumple `^"[A-Za-z0-9_-]{8,64}"$`; si no, `FAILED`. `404` con `application/problem+json` -> `FAILED`; `404` texto plano -> `SESSION_LOST`; `5xx` -> `FAILED`.
- Servidor: `admin-profile.routes.ts` -> `GetAdminOwnProfileUseCase` -> `viewOf` lee **tres** tablas/repos: `admin_profiles` (PG 0050 / SQLite 0054), `adminIdentities` y `admin_credentials` (PG 0049 / SQLite 0053).

## 2. Reproducción local (memory + sqlite)
Suites existentes (verdes; son pruebas dirigidas, no `test:gate`):
```
$ npx vitest run tests/integration/t3134-perfil-admin-editable-021.spec.ts \
    tests/unit/presentation/t3140-perfil-admin-puros-021.spec.ts tests/unit/presentation/t3143-mi-perfil-vistas-021.spec.ts
 Test Files  3 passed (3)   Tests  59 passed (59)
```
Sonda temporal (archivo `tests/integration/zz-tmp-t3210-probe.spec.ts`, **borrado** tras correr; `git status --short tests src` vacío) con `bootEnv(backend)` + `loginRoot` + `GET /api/admin/profile`, y alta de un admin por contraseña (`POST /api/admin/administrators`, `mode: PASSWORD`):
```
memory/sqlite ROOT 200  etag:"ccd3aedc5f7da4f837f21cb8837736b2"  cache-control:no-store  content-type:application/json; charset=utf-8
  body {"displayName":null,"email":"admin.uno@example.test","role":"SUPER_ADMIN","isRoot":true,"avatarVersion":null,
        "preferences":{"language":"es","timeZone":null,"notifyPendingRegistrations":true,"notifyOpenDisputes":true},
        "authMethods":{"google":true,"password":false}}
  parseOwnProfile(json) -> objeto completo (no null)
memory/sqlite PWDADMIN con contraseña temporal -> 403 application/problem+json ERR-ADM21-PASSWORD-CHANGE-REQUIRED
memory/sqlite SIN cookie -> 404 text/plain "Not Found"
```
Resultado: con sesión de administrador válida, sin fila `admin_profiles`, el servidor responde 200 y el cliente lo interpreta bien. **El bug no se reproduce en memory ni SQLite.**

BD SQLite local de desarrollo (`DATABASE_PATH`, solo lectura):
```
$ sqlite3 -readonly ./data/argos.sqlite "select name from sqlite_master where name in ('admin_credentials','admin_profiles','admin_notification_reads')"
admin_credentials / admin_profiles / admin_notification_reads
$ ... select * from schema_migrations order by 1 desc limit 4
0055_admin_notification_reads | 0054_admin_profiles | 0053_admin_credentials | 0052_avatar_focus   (aplicadas 2026-12-05)
```

## 3. Hipótesis
| H | Hipótesis | Veredicto | Evidencia |
|---|---|---|---|
| H1 | Migraciones PG 0049/0050 sin aplicar (500) | **DESCARTADA para Neon en el último despliegue; no verificable en vivo sin acceso a producción** | `gh run view 47591760892 --log` (deploy 2026-12-06T01:12Z, job «Migrar Neon (URL directa)» success): `migrate: aplicada 0046..0051`, «6 migración(es) aplicada(s)». El deploy previo (47591439754) falló en «Construir y subir la imagen» y **saltó** migrar/desplegar (sin efecto). El mecanismo sí es real: sin 0049 o 0050 `viewOf` lanza 42P01 -> 500 -> `FAILED`; pero el migrador corre antes de cada despliegue y registró ambas. Local SQLite tiene 0053/0054 aplicadas. PG real: sin `TEST_DATABASE_URL`, no se pudo ejecutar. |
| H2 | Sesión sin `adminId`/identidad (404 con problema) | **DESCARTADA** | `AdminSessionInfo.adminId` es obligatorio (tipo) y la puerta única lo resuelve siempre; sin sesión el 404 es texto plano -> `SESSION_LOST` (cierra sesión, no `PROFILE_LOAD_FAILED`). Identidad ausente (`adminIdentities.findById` = null) se maneja: `email` se omite y `parseOwnProfile` lo acepta (`email !== undefined && typeof !== 'string'`). Sonda de admin por contraseña: 403 de cambio obligatorio -> camino `PASSWORD_CHANGE_REQUIRED`, correcto. |
| H3 | `ETag` o cuerpo que `parseOwnProfile` rechaza | **DESCARTADA localmente; riesgo latente anotado** | Cuerpo real y `ETag` `"[a-f0-9]{32}"` pasan `parseOwnProfile` y la regex (§2). `ROLES` del cliente = `PLATFORM_ROLES` del servidor. Latente: la regex del cliente rechaza un ETag débil `W/"..."`; el servidor no comprime (sin `compress` en `src/`), así que solo ocurriría si un proxy lo reescribe (no demostrado). |
| H4 | Cabeceras/caché o CSP | **DESCARTADA localmente** | Respuesta: `cache-control: no-store`, `content-security-policy: default-src 'none'...` (política de la **respuesta JSON**, no restringe `fetch` del cliente), `x-content-type-options: nosniff`, sin `Vary` necesario. La CSP de la página admite `connect-src 'self'` (mismo origen). Sin evidencia de bloqueo. |

## 4. Causa raíz
**No identificada con las pruebas locales.** Ninguna de H1..H4 se reproduce en memory/SQLite; la ruta, el contrato `admin-profile` 0.2.0 y el parseo cliente funcionan con los datos por defecto. La capa PG real (mapeo `toProfile`/`findByAdminId`, columnas y tipos) no se pudo ejecutar sin `TEST_DATABASE_URL`; su lectura de código no muestra discrepancia (`Number(...)` sobre `SMALLINT`/`INTEGER`).

Hallazgo de diseño (causa de la **opacidad**, no del fallo): `PROFILE_LOAD_FAILED` colapsa red, 5xx, 404 con problema y cuerpo/ETag inválido en un solo mensaje, y `profile-api.ts` descarta el status. Sin telemetría no se distingue el caso real en producción.

## 5. Datos/entorno
No hay causa de datos/entorno confirmada: **no corresponde que /link redacte plan de remedio (T3216) todavía**. Condicionado a que Neo autorice una comprobación de **solo lectura** en producción:
1. Consultar `schema_migrations` de Neon (existen `0049_admin_credentials`, `0050_admin_profiles`).
2. Con una sesión de administrador real, `GET /api/admin/profile`: status, `content-type`, `etag` y los logs de Cloud Run de esa petición (revisión vigente tras `argos-00050`).
Si ese resultado es 500 con 42P01 -> es H1 (datos/entorno: /link redacta el plan, sin aplicarlo, T3216). Si es 200 válido -> el fallo es de UI/sesión puntual; ir a T3211 con prueba de caracterización.

## 6. Recomendación para T3211..T3215
- T3211 (rojo): prueba cliente que fije la distinción de resultados de `getOwnProfile()` (5xx/red -> `FAILED` con «Reintentar»; ETag débil/ausente; 404 problema) y el caso 200 sin fila; hoy pasan, así que el rojo debe apuntar a lo que se decida cambiar (REQ-BUG22-003), no a un fallo de servidor inexistente localmente.
- Añadir diagnóstico no sensible (status y causa de `FAILED`) para identificar la causa en producción.
