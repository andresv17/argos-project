# Veredicto /oracle — lote HUM 1-7 + fix t2462/t3607 (db159af..2c37dd4), 2026-12-14
Veredicto: PASS CON CONDICIONES. Hallazgos: CRIT 0, ALTA 0, MEDIA 1, BAJA 2, INFO 1.

Gates etapa 1: tsc 0; vitest 20 archivos / 330 verdes + 1 skipped (PG), sin fallos; verify-oracles CUMPLE (0 debiles / 1313); verify-traceability 024 CUMPLE.

Verificacion por punto
1. HUM-1..7 cumplen la orden de Neo (log-keymaker.md): boton solo exige contrasena y frase (account-deletion-readiness.ts); aviso «cuenta eliminada» en /login via state.reason; boton y textos de sesiones; nombre del administrador; carne sin 3 textos; HelpCard w-full max-w-none + text-sm; pestana activa sin recarga (PetsPage, AuthPages, t4200).
2. Backfill: 0087 (SQLite) y 0083 (PG) con 9 metricas identicas (HOUSEHOLDS_CREATED, PETS_CREATED, LINKS_VET, LINKS_CARE, CARE_ACTIONS, SCENES_GENERATED, LINKS_QR, LOGINS, EMAILS_NOTIFICATION), todas con ON CONFLICT (day, metric) DO NOTHING (idempotente), dia Bogota (SQLite '-5 hours'; PG AT TIME ZONE 'America/Bogota'). Columnas PG confirmadas TEXT/JSONB en las migraciones fuente. SQLite verificado por t4132b.
   NO verificado (PG no ejecutada): sintaxis y ejecucion real de 0083 contra un servidor; el cast ::timestamptz sobre texto; rendimiento/lock en tablas grandes; que ON CONFLICT (day, metric) coincida con la PK/unique de usage_daily_counters en PG (leido en 0082, no ejecutado). Condicion: correr 0083 en una base PG desechable/staging antes de produccion.
3. INV-024-001 intacto: account-use-cases.ts:242 sigue exigiendo token de respaldo con forma valida (ERR-ACCOUNT-CONFIRMATION-MISMATCH) tras verificar contrasena; sin cambios de servidor en la ruta. La SPA pide un token efimero al enviar si no hay vigente. Via Google: el servidor ya aceptaba token opcional (account-google-deletion-use-cases.ts:88,124-125; sin cambio en el lote).
4. MEDIA-1 actorName: admin-users-use-cases.ts:341-346,382-389 anade actorName al DTO de /admin/users/.../quota-resets, no declarado en el contrato admin-users 0.2.0 (APPROVED, additionalProperties:false). Solo servidor (y su parseo en users-api.ts); contrato sin tocar. Se resuelve con la enmienda DRAFT de /architect; hasta entonces hay desviacion contrato/implementacion (riesgo: validadores de respuesta estrictos o clientes generados).
5. t2462 y t3607 pasan sin debilitar: 2c37dd4 toca solo UsageStatsPanel.tsx (DateField propio), usage-stats-view.ts (cadena sin «Bogota») y la bitacora; ninguna prueba modificada.
6. Sin cambios en specs/**, src/generated, legal/** ni privacy-content.ts en db159af..2c37dd4 (git diff --name-only vacio para esos paths).

Hallazgos
- MEDIA-1: desviacion actorName (ver 4). Archivo: src/application/use-cases/admin-users-use-cases.ts:341-346, 382-389.
- BAJA-1: 0083 PG hace ::timestamptz sobre texto que solo pasa un regex de prefijo ISO; un valor mal formado abortaria la migracion (transaccion entera). Riesgo bajo; mitigar probando contra copia de datos reales. src/infrastructure/persistence/postgres/migrations/0083_usage_daily_backfill_024.sql.
- BAJA-2: comentario doble sobre BACKUP_PERMISSION_TTL_MS (account-deletion-readiness.ts:13-14) y backupExpiresAt/DeletionRequirement residuales: higiene, sin efecto.
- INFO-1: el cableado de qrCardOff queda sin efecto visual en PetsPage (declarado por keymaker).

Condiciones para cerrar: (a) enmienda DRAFT de architect para actorName; (b) correr 0083 en PG de prueba. Sin repetir ronda por BAJA/INFO.
