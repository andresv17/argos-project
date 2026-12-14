# Handover Morpheus — 2026-12-14 (cierre de sesión por orden de Neo)

## Estado físico
- **Rama de trabajo:** `024-pulido-ux-gestion-admin` en el worktree `~/argos-wt-024` (fuera del repo). HEAD `34d7e20` + este handover. **Sin push, sin PR** (la rama no existe en `origin`).
- **Carpeta principal:** `main` @ `687b5e6` (= `origin/main`, con PR #185 de 023 y PR #187 de cierre 023 ya mergeados). Tiene WIP sin commitear de Neo (`.claude/settings.json`, hook de Logos, `superdesign`, `Carné/`, inbox 024/025) y mis líneas de bitácora de esta sesión (`claude/log-morpheus.md`, `claude/registro-proceso-argos.md`). Las bitácoras de la rama 024 viven en el worktree: leer ambas al despertar.
- **Logos:** canal `OFF` (Neo lo cerró). No tocar `logos.json` hasta orden explícita.
- **Procesos vivos:** ninguno (verificado con `ps`). Subagente `ab4e515` detenido por mí (reenviaba un informe duplicado).
- Worktree `~/argos-wt-cierre-023` (rama `docs/cierre-023`, ya mergeada en #187) puede retirarse con `git worktree remove`; no lo hice.

## Mapa de progreso Feature 024 (gates de etapa 1; sin `test:gate`)
| Bloque | Issue | Estado |
|---|---|---|
| Gobierno, T3901 (rama `OWNED_024`), contratos compilados `v47` | — | hecho; mouse PASS (r2) |
| A — eliminar cuenta | #192 | `/oracle` **PASS** (T3915) |
| B — gestión de usuarios admin | #179 | `/oracle` **PASS** (T3939): baja forzada con transferencia, guarda última SUPER_ADMIN (H-1 = A), historial de cuotas anonimizado, `last_active_at`, UI «Cargar más» |
| C — acceso y registro | #193, #194 | `/oracle` **PASS CON CONDICIONES** (T3961): cookie firmada sin tabla (D24-09 = B) |
| D — credenciales (#180) | #180 | `/oracle` **PASS** (T3981): crear contraseña, desvincular Google, UI Mi cuenta (T3977) |
| E — callback Google | #190 | `/oracle` **PASS** (T3997); spike T3992: B (pantalla Tipi). **Pendiente Neo**, ver abajo |
| F..O | #175, #176, #177, #178, #183, #188, #189, #191, #181, #182, 024-04 (#195), O (HKDF) | **no iniciados** |

Commits clave: `dfe0ffc` (T3908 v47), `a1a9221`, `4265931`, `bf04898`, `9dd5d73` (Bloque B), `2ed100d..7b2c78a` (C), `205aa9b`, `9571f7e`, `3c21cf4` (D), `77fd1d0`, `9a9b36e`, `ac8e24c` (E). Contratos APPROVED por Neo: `admin-users-0.2.0`, `admin-usage-stats-0.1.0`, `account-credentials-0.1.0` y `0.1.1`, `email-transactional-0.1.5`, `auth-registration-status-0.1.0`, `error-catalog` 0.1.0 / 0.2.1 / 0.2.2.

## Pendiente de Neo (Nivel 2)
1. **Bloque E:** aprobar prototipo (`claude/prototipos-024-bloque-e/`, puntos a–e: pantalla sin cambios, barra de carga sí/no, texto y botón del fallo, estilo del fallo, `role="status"` fuera de `<main>`) y **confirmar T3993** (opción B respaldada por el spike). Informe entregado en el chat (Logos estaba OFF).
2. **Firmas `[x]`** de las tareas en REVIEW de los bloques A..E y las pruebas manuales `[HUM]` (Mi cuenta, registro, «cuenta en revisión», callback). Las únicas `[x]` hoy: T3921, T3941, T3951, T3971, T4131 (firmas de Neo). Un `[x]` se coló por un commit mío y fue revertido (`3575d43`).
3. **T4175** (Terraform `argos-master-key`): requiere orden explícita de Neo. Es **obligatorio antes de desplegar 024** (el arranque falla cerrado sin maestra).
4. Decidir si se sube la rama 024 y se abre PR (T4207) tras `[HUM]` y `test:gate` único de cierre.

## Reglas vigentes de Neo
- **Sin `git push`, sin PR, sin `terraform apply`, sin `npm run test:gate` completo antes de `[HUM]`.** Bloques intermedios solo con gates de etapa 1 (`tsc`, vitest dirigido, `verify-oracles`, `verify-traceability --feature 024`).
- **No tocar `legal/**` ni `privacy-content.ts`** (orden expresa: sin revisión legal por meses; no mencionar T3808). Hallazgos legales → `DEUDA-LEGAL-PRIVACIDAD-024` en `claude/entorno-y-lecciones.md` (ALTA-1 reserva 36 vs 30 días, ALTA-2 baja forzada, MEDIA-2/3, cookie `argos_reg_ticket`, retención de `email_verification_tokens`).
- Agentes no marcan `[x]` ni estampan APPROVED. Resolver internamente lo técnico/seguridad que no cambie contratos ni alcance; escalar solo Nivel 2.
- `DEUDA-024-RESPALDO-CUENTA` (respaldo solo exporta mascotas), `DEUDA-024-CONSOLIDAR-SECRETS-GCP` (HKDF en Bloque O, T4170..T4177; T4175 solo con orden), `DEUDA-023-VERIFICAR-COOLDOWN-UI` (T4012, Bloque F), `DEUDA-023-AUDIT-HMAC` (T3944 la cubre parcialmente), MEDIA de trinity en C (clave del ticket comparte raíz con auditoría hasta migrar al maestro).
- Pendiente de `/link` (no hecho): enmascarar `code`/`state` del callback en Cloud Logging (INFO-1 de Bloque E).
- Esperas: `ps -p <PID>`, nunca `pgrep -f` sobre el propio patrón. Pruebas por archivo, sin carpetas enteras. Lanzar `wait` de Logos solo con `run_in_background`.

## Despertar
Abrir Claude Code en la carpeta principal y escribir «morpheus wake up». Leer este handover, `claude/registro-proceso-argos.md` (principal y worktree) y `~/argos-wt-024/claude/log-morpheus.md`/`log-keymaker.md`. Retomar por las decisiones 1–4 de Neo y, con su visto bueno al Bloque E, seguir con el **Bloque F** (#188, #175, #176, #177, #178…) con `/keymaker`, auditorías por bloque y `/oracle`.
