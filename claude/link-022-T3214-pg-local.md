# T3214 (bloque A, #157) — Paridad PostgreSQL local para pruebas de perfil/admin

Fecha: 2026-12-07 · Agente: /link (subagente) · Rama: 022-integracion-llm-ia-pulido (HEAD b7f35bb) · Sin commit.

## Alcance y restricciones cumplidas
- No se tocó producción (argos-av-2026, Cloud Run, Neon de producción), no hubo despliegue, no hubo cambios de IAM.
- La única base usada fue un contenedor local efímero `postgres:16`, enlazado a 127.0.0.1:55432, creado para esta corrida y eliminado al final.
- La contraseña se generó al vuelo para ese contenedor, no se imprimió y no se escribió en el repo. La URL de `TEST_DATABASE_URL` se armó solo en el entorno del comando vitest, nunca en archivos.
- No se ejecutó `npm run test:gate`.

## Pasos ejecutados
1. `docker info`: responde, ServerVersion 28.3.2.
2. `docker run postgres:16` en 127.0.0.1:55432, base `argos_test`, listo a los 2 s (`pg_isready`).
3. `TEST_DATABASE_URL` definido solo en línea de comando hacia ese contenedor.
4. Suites ejecutadas con `npx vitest run`:
   - tests/integration/t3158-notificaciones-admin-endpoints-021.spec.ts
   - tests/integration/t3131-correcciones-auditoria-021.spec.ts
   - tests/integration/persistence/t1264-parametros-admin-009.spec.ts
5. Eliminación: `docker rm -f -v` del contenedor. `docker ps -a` vacío.

## Resultados (literales)
| Corrida | Test Files | Tests | Skipped | Failed |
|---|---|---|---|---|
| Normal (`vitest run`) | 3 passed (3) | 48 passed (48) | 0 | 0 |
| Verbose (`--reporter=verbose`, para confirmar ejecución PG) | — | 48 passed (48) | 0 | 0 |

- Los bloques PostgreSQL se ejecutaron realmente (no skip): t3158 "(PostgreSQL)" y t3131 "(PostgreSQL)" aparecen como ✓ en la salida verbose; 17 líneas ✓ con bloque "(PostgreSQL)" en esa salida.
- Duración del vitest: 13.29 s.

## Hallazgos
- H-LINK-T3214-01: NO existe ninguna suite PG de perfil/ProfilePanel en tests/. El grep `TEST_DATABASE_URL` + `ProfilePanel|getOwnProfile|/profile|perfil` no devolvió archivos. La paridad PG de #157 (perfil propio, getOwnProfile FAILED con status) no está cubierta por ninguna prueba PostgreSQL local. Esto es un hueco de cobertura, no un fallo.
- H-LINK-T3214-02: Los dos runs no mostraron fallos ni skips. Las 3 suites están en verde contra PostgreSQL 16 (la suite del comentario en t1264 menciona PostgreSQL 17; la corrida fue sobre 16).
- Limpieza: no quedaron contenedores. Se eliminó el volumen anónimo del contenedor. Hay 15 volúmenes dangling en el host, no medidos antes de la corrida; no se tocaron.

## Recomendación
- Crear (en /architect o /keymaker) una suite PG para el perfil propio (getOwnProfile, ProfilePanel 401/403/404/5xx) con el patrón `createPostgresConcurrentEngine` y skip por `TEST_DATABASE_URL`, antes de cerrar #157.
