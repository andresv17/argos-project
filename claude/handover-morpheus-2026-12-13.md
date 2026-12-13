# Handover Morpheus — 2026-12-13 (cierre de sesión por orden de Neo)

## Estado físico
- Rama `023-invitaciones-carne-novedades` @ `a62f371`, 456 commits sobre `origin/main`, **sin push**. Carpeta principal; el worktree temporal `argos-wt-023` ya no existe.
- Logos: canal `OFF` (apagado). Sin procesos vitest, test:gate ni esperas vivos (verificado con `ps`). No se tocó `logos.json` en el cierre, salvo una lectura de solo lectura por error mío en modo manual.
- Rama `perf/audit-quick-wins-023` conservada como referencia de solo lectura (App.tsx y static-assets.ts). No borrar hasta cerrar 023.

## Mapa de progreso (feature 023, cierre local)
- `29bcf28` bump `1.4.0` (T3794) + pines de `version-unica-015` y `t778` + entrada 1.4.0 en `content/novedades.json`.
- `6aaaaf1` hechos fijos de 023 en `claude/entorno-y-lecciones.md` (53 líneas, sobre las ~40 pedidas).
- `6db3072` trazabilidad de REQ-AUT23-015, EDGE-023-031 y SC-023-015 (T3791).
- `5eb7e06` pines de conteo (terraform 14→15, offsets -32→-46, t806/t951). `bcaab30` verificación de correo sin temporizador (INV-AUTH2-002, aprobado por Neo). `e42a595` carné con `browserFetch` (REQ-UI-002). `3c11c54` listas de migraciones SQLite tras 0080..0081. `04c3f7b` pines de t2406, t3263 y t2538. `a883946` bitácora. `a62f371` t3533 sin oráculo débil.
- Bloques aceptados antes: migración conjunta PG `0077` / SQLite `0081` (`reserved_until`, `deletion_reason`, índice parcial), `TEST_ACCOUNT`, reserva de `username` 30 días separada del historial de 36 meses, `POST /account/email/verification` y «Mi cuenta» con «Verificar correo».
- **Gates (T3791 y T3792):** `tsc` limpio; `verify-oracles` CUMPLE (1268 archivos, 0 débiles); trazabilidad 023 estricta CUMPLE 204/204; `npm run test:gate` UNA corrida limpia: 1123 archivos pasados, 5 omitidos; 14576 tests pasados, 0 fallidos, 738 omitidos; ramas 95,09 %.
- **T3793 `/oracle` etapa 2:** PASS CON CONDICIONES (sin CRIT/ALTA/MEDIA; H-1 BAJA, H-2 INFO). Acta: `claude/veredicto-oracle-etapa2-cierre-023-2026-12-13.md`.

## BLOQUEO DE PUSH (hallazgo del cierre)
- Siguen **sin trackear en git** los tres contratos APPROVED: `specs/023-.../contracts/openapi/{admin-users-0.1.3,account-email-verification-0.1.0,auth-password-reset-0.1.1}.openapi.yaml`. `scripts/compile-contracts.sh` (commit `d347a31`) los referencia; un clon limpio de `HEAD` se rompería. El gate pasó porque existen en disco.
- Siguen sin commitear `specs/023-.../{spec,plan,tasks,data-model}.md` y `contracts/README.md` (cambios de `/architect`, T3830..T3838 y D23-05 a 30 días). Neo debe decidir cómo se commitean antes del push. Cualquier cambio de código o contrato al commitearlos exige revalidar.
- Siguen sin commitear el **WIP de Neo**: `FinderContactsPanel.tsx`, `finder-contact-texts.ts`, `notification-routes.ts`, `t3656-contacto-lector-ui-023.spec.ts` y `.claude/settings.json`. No tocar sin orden.

## Pendiente de Neo (Nivel 2)
1. Confirmar el cambio de UX de «Verificar correo» (`bcaab30`, hallazgo H-1: el texto de espera no decrementa).
2. Decidir cómo se commitean los contratos sin trackear, los `specs/**` modificados y su WIP, antes de cualquier push.
3. `[HUM]` y cierre: T3808 (bump legal `0.3.0`, con la corrección de la reserva de 36 a 30 días en `privacy-content.ts:258-259`, y `deletion_reason` documentado en la política y en D23-05 (a)); T3624 (Resend Free con `tipi.pet` ya verificado); T3637 y T3774 (secretos y terraform).
4. Ensayo PG real `0067..0077` (`DATABASE_URL_DIRECT=<url directa> npx tsx scripts/migrate-postgres.ts`; registrar cuántos nombres de usuario quedan liberados, MEDIA-2 de `/rama`) y `terraform plan` / `import` / `apply` de `invite_email_enc_key` y `logging.tf` (destroy/create de exclusiones).
5. Marcar `[x]` en `tasks.md` (T3791..T3794, T3830..T3838), asociar `Linked PR`, cerrar issues en GitHub, y autorizar `git push` y PR (T3796).

## Deuda registrada
- `DEUDA-023-AUDIT-HMAC`: auditoría de `ACCOUNT_DELETE` con hash sin clave del perfil (incluye id); PR aparte.
- Lote posterior a 023: TTL de caché estático a 1 día y versionado con hash (`static-assets.ts`), más `App.tsx` con `ErrorBoundary` (code splitting), y Fases 2 y 3 del plan `claude/plan-fases-2-3-escalabilidad-2026-12-12.md` (025–030).

## Reglas vigentes (Neo)
- Sin `push`, PR, `terraform apply`, PG real, bump legal `0.3.0` ni nuevo `test:gate` hasta su orden explícita por paso. Agentes no marcan `[x]` ni estampan `APPROVED`.
- Decisiones técnicas internas de higiene las resuelve Morpheus con `/architect` u `/oracle`; se escalan solo alcance, firmas, riesgos de seguridad, producción y push/PR.
- Esperas: usar `ps -p <PID>`, nunca `pgrep -f` sobre el propio patrón (se encuentra a sí mismo). Pruebas por archivo, sin globs que puedan quedar vacíos.

## Despertar
Abrir Claude Code en esta carpeta y escribir «morpheus wake up». Morpheus lee este handover y `claude/registro-proceso-argos.md`, y retoma por las decisiones 1..5 de Neo, empezando por cómo commitear los contratos sin trackear.
