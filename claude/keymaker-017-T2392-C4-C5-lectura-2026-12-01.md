# Keymaker 017 — Verificación de solo lectura C4 y C5 del dictamen de /link (2026-12-01)

Origen: `claude/link-017-T2392-despliegue-2026-12-01.md` (C4, C5). Rama `017-pulido-post-pruebas-reales`. Sin cambios de código, sin push.

## C4 — Línea del Dockerfile modificada en 017: CUMPLE

`git log -p main..HEAD -- Dockerfile` devuelve un único commit (a551fd6, T2421). El cambio es 1 línea y es un COMENTARIO:

```
-# Los secretos (DATABASE_URL, ARGOS_AUDIT_HMAC_SECRET, ...) los inyecta Cloud Run ...
+# Los secretos (DATABASE_URL, ARGOS_AUDIT_HMAC_SECRET, ARGOS_SCENE_QUOTA_HMAC_SECRET, ...) los inyecta Cloud Run ...
```

Evaluación de la imagen de producción (Dockerfile completo revisado, no solo el diff):
- Contexto de build: sin cambios; `COPY public public` sigue en la etapa de build antes de `vite build`, y la etapa final copia `dist-server` y `dist` (que contiene lo de `public/`, incl. `public/brand/` con 3 SVG presentes en disco). El orden de COPY no se toca.
- Usuario: `USER 1000:1000` intacto. Puerto: `EXPOSE 8080` y `PORT=8080` intactos.
- Variables: la línea nombra el secreto nuevo solo en un comentario; no hay `ENV`/`ARG` con valores. El secreto lo inyecta Cloud Run en ejecución (coherente con el secreto de Terraform de C2). `.dockerignore` excluye `.env*`, `*.pem`, `*.key`, `*.tfstate`, `terraform`, `node_modules`, `dist`.
- Un comentario no altera las capas ni el digest de contenido de la imagen final salvo por el cambio de caché del propio Dockerfile; no hay riesgo funcional.

Dictamen C4: CUMPLE. Sin efecto en la imagen.

## C5 — occurredTime en PostgreSQL, sin DDL, ciclo L/E y backup 3.4.0: CUMPLE

Evidencia en disco:
- Sin DDL: `custom_parameters` es `(id, pet_id, data JSONB, revision)` desde 0001/0002. Las migraciones añadidas en 017 vs main son solo `0044_scene_attempt_cost.sql` y `0045_scene_email_quota_usage.sql` (escena); ninguna toca `custom_parameters`. `occurredTime` viaja dentro de `data` (AD-17-05).
- Repositorio PG (`postgres-repositories.ts`, mapa `customParameters` con `STORED_RECORD_CHECKS`): valida `data` con el validador V17 al escribir y leer. Lectura tolerante en dominio (`record-invariants.ts:126-131,168`) y en SQLite (`sqlite-repositories.ts:159-164`): filas previas a 017 sin la clave se leen con `occurredTime: null`, sin inventar la hora (EDGE-017-004).
- Backup: `backup-use-cases.ts:218-231` emite `occurredTime` obligatoria-nullable con orden de clave fijo (JSONB no conserva orden); todo sobre se eleva a 3.4.0 (`:320`, `liftEnvelopeV33ToV34`); `backup-migration.ts:221-231` deja `null` en 1.0.0..3.3.0.
- Ejecución real contra el PostgreSQL local (contenedor `proyectoargos-postgres-1`, TEST_DATABASE_URL apuntando a él, no se modificó nada fuera de esquemas desechables de las pruebas):
  `npx vitest run` de `t2341-hora-sintoma-pg-017.spec.ts` (4), `t2341-hora-sintoma-pg-fake-017.spec.ts` (5) y `t2341-respaldo-340-hora-017.spec.ts` (21, incluida su variante PostgreSQL real): **3 archivos, 30/30 pasan, 0 omitidas** (la paridad PG corrió de verdad, no se omitió).
  Cubren: alta con 09:30 y sin hora (null), PATCH omitir = conserva, PATCH otra hora = reemplaza, PATCH null = borra, hora inválida/categoría no SYMPTOM = 422 sin eco, export 3.4.0 con occurredTime en todos los parámetros, ida y vuelta exportar -> importar idéntica, lectura de 3.3.0 y 3.0.0 -> null, 3.4.0 manipulado = ERR-BACKUP-SCHEMA-INVALID sin efecto.

Dictamen C5: CUMPLE.

## Pendiente fuera de alcance de esta lectura
La "verificación post-build de `dist/brand/`" (mencionada al final de C5 en el dictamen) requiere un build real (`vite build`/docker build); no se ejecutó (solo lectura). Se confirmó únicamente que `public/brand/` existe en el repositorio y que el Dockerfile lo copia al build. Queda como comprobación del flujo de deploy.
