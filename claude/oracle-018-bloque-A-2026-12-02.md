# Acta /oracle — Feature 018, Bloque A [GH:#98] (2026-12-02)

Alcance: T2515, T2516, T2517, T2523..T2526 y pruebas T2512..T2514. Solo lectura; ninguna tarea marcada [x]; sin commit ni push.

## Veredicto: CUMPLE CON ESCALADA (pendientes solo de Neo, Nivel 2)

## Compuertas ejecutadas (salidas reales)
- `npx tsc --noEmit`: exit 0, sin errores.
- `npx vitest run` (t2512, t2513, t2514, t2524-t2525, validate-secrets, terraform-plan-guard): 6 archivos, 167/167 pruebas verdes (20, 17, 31, 9, 55, 35).
- `bash scripts/verify-oracles.sh`: 898 archivos, 0 oráculos débiles, CUMPLE.
- `bash scripts/verify-traceability.sh --feature 018`: 48/48 IDs spec→tasks, trazados 6/54 (informativo), pureza 0 violaciones, CUMPLE.
- Extra: `terraform fmt -check -recursive` exit 0; `terraform validate` OK; `terraform test` (terraform/tests/secret_versions.tftest.hcl) 5/5 pass.

## Verificaciones solicitadas
1. Diff/status revisados: terraform/{logging,secret_manager,variables}.tf, deploy-argos.yml, infraestructura.yml, app-config.ts, origin-verify.ts, validate-secrets.mjs, terraform-plan-guard.mjs; tests t2512/t2513/t2514/t2524-t2525 y terraform/tests/ aún sin versionar (??). Coherente con lo declarado.
2. Fail-closed: src/infrastructure/config/app-config.ts:576-578 (obligatorio en production y staging; null => inválido) y :579-580 (AppConfigError solo con el NOMBRE de la variable; el mensaje de AppConfigError, :456-460, lista variables, nunca valores). src/infrastructure/http/plugins/origin-verify.ts:28 lanza AppConfigError con secreto ''. Wiring: app.ts:98-99 y server.ts:277.
3. Exenciones exactas e intactas: origin-verify.ts:12-17 (/healthz, /readyz, /internal/maintenance, /internal/scene-worker); comparación por path sin query, timingSafeEqual (:20-26). El diff no las toca.
4. deploy-argos.yml: líneas 212-217 `latest_version` (no opcional) + `grep ^[0-9]+$` => exit 1 sin versión; ya no existen ORIGIN_VERIFY_ENABLED ni ORIGIN_VERIFY_SECRET_FLAG (grep: solo 212, 213, 217, 298, 318, 324-325, 336, 342); el secreto va incondicional en --set-secrets (:298) por versión numérica. Smoke (:315-346): (1) directo sin cabecera => exige 403; (2) revisión etiquetada con cabecera => exige 2xx; (3) ruta pública con cabecera => rechaza 403/000/5xx; aborta si el GitHub Secret está vacío. Ocurre antes de mover tráfico.
5. Fixtures: el diff de tests/ solo AÑADE `ARGOS_ORIGIN_VERIFY_SECRET: 'ab'.repeat(32)` (o TF_VAR_scene_quota_hmac_secret en plan-guard/validate-secrets) a entornos production/staging; ninguna aserción eliminada ni relajada (las líneas -/+ son pares idénticos salvo la clave añadida; casos nuevos de plan-guard/validate-secrets amplían el bucle de variables). Valor 'ab'.repeat(32) cumple ^[\x21-\x7e]{32,256}$ sin comas. Archivos tocados: 17 en tests/ (15 suites con fixture de entorno + 2 de guardas/validador); el brief decía 19, diferencia de conteo => INFO.
6. `moved` (secret_manager.tf:237-240): `from ...origin_verify_secret[0]` a `to ...origin_verify_secret` con `count` retirado (:228); sintaxis válida (terraform validate OK) => movimiento de dirección, no delete+create; ABANDON + create_before_destroy se mantienen. El runbook (quickstart.md:31) exige revisar que el plan no muestre delete.
7. tasks.md: ninguna de T2510..T2526 está [x]; el único [x] nuevo es T2505 (re-firma de Neo, legítimo). Sin violación de CLAUDE.md §1.

## Hallazgos
- CRIT: ninguno. ALTA: ninguno. MEDIA: ninguno.
- BAJA-1 (.github/workflows/deploy-argos.yml:342-345): el paso 3 del smoke acepta cualquier código distinto de 403/000/5xx (p. ej. 404 o 302). Es deliberado ("no 403"), pero no prueba 2xx en la ruta pública. Sin acción obligatoria.
- BAJA-2 (.github/workflows/deploy-argos.yml:318): el smoke depende de `secrets.TF_VAR_ORIGIN_VERIFY_SECRET` visible para el job deploy; si no existe como secreto de repositorio/entorno, el deploy aborta (fail-closed intencional). Pendiente de Neo.
- INFO-1 (terraform/logging.tf:126-135): retención `_Default` fijada en 30 días; el valor actual real debe verificarse en T2595a paso 2 antes del apply (el propio comentario lo declara).
- INFO-2 (src/domain/platform/feature-012-limits.ts:3): T2517 cerrado como INFO, módulo permanece en domain/platform; coherente con Constitución II.
- INFO-3: conteo de fixtures 17 archivos vs "19 suites" del brief; no hay omisión funcional (tsc y suites dirigidas verdes; la suite completa no se ejecuta por §7).
- INFO-4: archivos de tests/security t2512..t2526 y terraform/tests/ están sin versionar; deberán entrar en el commit de /morpheus.

## Pendientes de Neo (Nivel 2)
- Confirmar que `TF_VAR_ORIGIN_VERIFY_SECRET` y `TF_VAR_scene_quota_hmac_secret` existen como secretos de repositorio (y del entorno del job deploy, si aplica) antes de ejecutar infraestructura.yml y deploy-argos.yml.
- T2595a/T2595b (apply, carga de secretos, regla Cloudflare en orden estricto), y marcar [x] tras su revisión; los agentes no marcan.
