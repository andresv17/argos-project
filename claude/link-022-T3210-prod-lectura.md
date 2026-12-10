# Lectura diagnóstica de producción — T3210 / bug #157 («No se pudo cargar tu perfil» en /admin)

Fecha: 2026-12-07 (UTC ~18:10) · Autor: /link (subagente) · Autorización: Neo (Nivel 2), 2026-12-07 · Alcance: SOLO LECTURA. Sin mutaciones, sin commit, sin credenciales en disco ni en el chat.

## 1. Neon (`schema_migrations`) — PENDIENTE
- Migrador PG confirmado en código: tabla `schema_migrations` (`src/infrastructure/persistence/postgres/`). Ficheros: `0049_admin_credentials.sql`, `0050_admin_profiles.sql`.
- No hay cadena de conexión a Neon en el entorno del agente (`DATABASE_URL`/equivalentes ausentes; `psql` no instalado). No se pidió en claro ni se leyó el secreto `argos-database-url` de Secret Manager.
- Resultado: no verificado en vivo. Evidencia indirecta: deploy `47591760892` (2026-12-06T01:11Z, job «Migrar Neon» success, «aplicada 0046..0051»); no hubo deploy posterior (los últimos 5 runs de `deploy-argos.yml` son todos anteriores a esa fecha salvo el fallido `47591439754`, que saltó migrar).

## 2. Cloud Run (`argos`, proyecto `argos-av-2026`, us-central1) — logs últimas 24 h y 7 días (solo lectura)
- Revisión vigente: `argos-00109-quj`.
- Peticiones registradas en 24 h: 1094 en total; **0 peticiones a `/api/admin/profile`**.
- Códigos globales 24 h: 186×200, 1×302, 4×304, 1×401, 8×403, 893×404 (mayoría sondas a estáticos/rutas inexistentes), 1×503 (`/internal/maintenance`).
- Errores 24 h: 1 entrada ERROR «instance failed the readiness check» (2026-12-07T07:30Z). Ninguna entrada con `42P01`, `PROFILE_LOAD_FAILED` ni `ERR-*` relacionada con el perfil.
- Ventana 7 días: **6 peticiones a `/api/admin/profile`, todas 200**, todas en `argos-00109-quj`, entre 2026-12-06T01:16:49Z y 01:17:24Z (justo tras el despliegue de las 01:11Z; patrón de seis peticiones seguidas, probablemente verificación post-despliegue, no confirmado). Ninguna petición al endpoint después de esa fecha.
- 42P01 / PROFILE_LOAD_FAILED en 7 días: 0 entradas.

## 3. Respuesta HTTP real con sesión de administrador — PENDIENTE
- No hay cookie de sesión de administrador en el entorno del agente. No se pidió en el chat. No se hizo GET autenticado.

## 4. Lectura de hipótesis
| H | Estado tras esta lectura |
|---|---|
| H1 (0049/0050 sin aplicar → 42P01 → 500) | **No confirmada, no descartada en vivo.** Sin logs 42P01 en 7 días y 200 en las 6 peticiones registradas, lo que es incompatible con H1 en la revisión actual. Falta comprobar `schema_migrations` en Neon. |
| Red / 5xx | Sin 5xx en `/api/admin/profile` en 7 días. |
| 404 con problema | Sin 404 registrados en el endpoint. |
| ETag / cuerpo inválido | No observable: las peticiones registradas devuelven 200 y el log no incluye cabeceras de respuesta. Pendiente de la prueba autenticada (§3). |

Conclusión: **el fallo reportado no aparece en los logs de Cloud Run.** Las únicas peticiones al endpoint son de hace más de 6 días. Posibles explicaciones, no verificadas: la petición de Neo no llega a `argos` (otro host o ruta), el fallo ocurre antes de la petición (en cliente), o el reporte es anterior a la ventana. La hipótesis de la causa en producción sigue abierta.

## 5. Plan de remedio T3216 — NO APLICADO
No corresponde redactar un plan de remedio de datos (H1) mientras no se confirme `schema_migrations` ni haya 42P01 en logs. Si Neo confirma la consulta en Neon y aparecen 0049/0050 ausentes, el remedio sería ejecutar el migrador de forma controlada (decisión de Neo). Esta lectura no lo ejecuta.

## 6. Recomendaciones
1. Neo (o un entorno con acceso) ejecute, solo lectura, en Neon: `SELECT version FROM schema_migrations WHERE version IN ('0049_admin_credentials','0050_admin_profiles');` (ajustar al nombre de columna real del migrador).
2. Reproducir el fallo con la sesión de Neo y anotar hora exacta (UTC) y host (`tipi.pet` o `argos-*.run.app`); repetir esta lectura con esa ventana.
3. Mantener T3211 (caracterización) y el diagnóstico de causa en la UI, según `claude/diag-022-T3210-perfil-admin.md` §6.
