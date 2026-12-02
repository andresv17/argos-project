# Handover Morpheus — cierre Feature 016 (2026-11-30)

## Estado del repo
- `main` local sincronizado a `d2c0afe` (merge PR #127, feat(016) Centro de notificaciones Tipi, issues #87/#95/#96).
- Rama de trabajo de este cierre: `docs/016-linked-pr` (commit `0e80743`, solo `specs/016-centro-notificaciones-tipi/tasks.md`), empujada a origin y con PR **#129** (base `main`).
- Árbol de trabajo de `main` con cambios sin commitear preexistentes (`.claude/settings.json`, `CLAUDE.md`, `claude/*.md`, `playwright.config.ts`, `specs/005` tasks). No se tocaron ni se incluyeron en commits.

## Hechos
- T2289: PR #127 MERGED (verificado con `gh pr view 127`). Linked PR `#127` asociado en las 64 tareas de 016 (sin cambiar casillas).
- `gh-project-sync sync` ejecutado: #87, #95, #96 CLOSED en GitHub. En el Project #5 pasan a `In Progress` (27/29, 33/35, 24/26) porque T2289 y T2290 siguen `[ ]` hasta la firma de T2290. Pasarán a `Done` al marcar T2290.
- T2290 **no** marcada: es de Neo (`[x]`, COMPLETED/LOCKED).

## Estado post-despliegue (solo lectura)
- Cloud Run `argos` (us-central1): revisión `argos-00092-tac` sirve 100 % del tráfico, creada 2026-11-30 18:05 UTC, imagen digest `sha256:e2d0f24b…` del tag `sha-d2c0afe`. **Verificado.**
- Cron `*/15` (`claude/deploy-016-cron-diff-2026-11-30.md`): **NO aplicado.** En `terraform/scheduler.tf` de `main` solo existe el job `maintenance` (`0 6 * * *`); en Cloud Scheduler solo está `argos-maintenance`. Pendiente.
- Exclusión de logging `notifications-id-cursor-requests` (`terraform/logging.tf`): **aplicada** (`argos-exclude-notifications-id-cursor-requests` presente en el sink `_Default`).
- Migración PG 0043 (`0043_notifications_16.sql`): **no verificada** (no hay `psql` ni `TEST_DATABASE_URL` en local). Pendiente de confirmar por Neo o CI.

## Pendiente de Neo (Nivel 2)
1. Firmar **T2290** (`[x]`, COMPLETED/LOCKED). Tras eso, re-ejecutar `node scripts/gh-project-sync.mjs sync --tasks specs/016-centro-notificaciones-tipi/tasks.md` para pasar a `Done`.
2. Decidir sobre el PR #129 (docs, Linked PR) y mergear o cerrar.
3. Aplicar el cron `*/15` (requiere añadir el recurso a `terraform/scheduler.tf` primero; hoy no existe en el repo) y revisar `terraform plan`.
4. Confirmar migración PG 0043 aplicada en producción.

## Próximo paso
`RECOMMENDED NEXT STEP:` Neo revisa PR #129, confirma PG 0043 y decide el cron `*/15`; luego firma T2290.
