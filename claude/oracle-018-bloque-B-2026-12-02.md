# Acta Oracle — Feature 018, Bloque B [GH:#30] (T2563) — 2026-12-02
Solo lectura en src/, tests/, terraform/, .github/, specs/, tasks.md. Sin [x], sin commit, sin push. HEAD a79a6be + remediaciones B9 sin commit. Rama 018-seguridad-2-0.
Actas leídas: trinity-018-bloqueB, sentinels-018-bloqueB(-profundo, -segunda-pasada), sentinels-018-tercera-pasada, seraph-018-bloqueB, seraph-018-casoB1, rama-018-B5, keymaker-018-B9, architect-018-casoB, evidencia-018-*. (Nota: tasks.md T2563 nombra `oracle-018-bloqueB-*.md`; esta acta usa el nombre pedido por Morpheus.)

## Veredicto: CUMPLE CON ESCALADA
0 CRIT, 0 ALTA abiertas. Medios abiertos solo por decisión de Neo/Nivel 2 o por acuerdo documentado. Un hallazgo MEDIA nuevo de gate (8 pruebas rojas de IaC/deploy, ver O-01) debe resolverse antes de T2591. T2563 no se marca [x] (potestad de Neo).

## 1. Hallazgos cerrados (código y prueba verde verificados en disco)
| ID | Sev. | Fix (ruta:línea) | Prueba verde en esta corrida |
|---|---|---|---|
| H18-B-13 / H-018-B6-01 / H-S2-02 | ALTA | `login-rate-limit.ts` (`LoginIpRateLimiter`, 30 fallos/15 min `app-config.ts:435`); `auth.routes.ts:30` assertAllowed antes de login, `:35` recordFailure solo con ERR-AUTH-INVALID-CREDENTIALS; cableado `app.ts:137` | sentinels-018-bloqueB-limites, t2543, keymaker-018-b9-remediacion |
| H-018-B6-02 / H18-B-14 (parte código) | MEDIA | `server.ts:271` trustProxy solo con ARGOS_ORIGIN_VERIFY_SECRET | sentinels-018-bloqueB-limites (XFF) |
| H-018-B6-03 | MEDIA | `media.routes.ts:46-83` cupo por usuario (max/2), Transform con inactividad `app-config.ts:431` (10 s), `connection: close` al rechazar | keymaker-018-b6-03-cupo-por-usuario; vivo en tercera pasada: 2 de 4, legítima de otro usuario 201, corte a 10 s |
| H-018-B6-04 | MEDIA | `app.ts:96-99` requestTimeout 60 s + headersTimeout/connectionsCheckingInterval | vivo: 408 a 64,2 y 64,7 s (margen estrecho, ventana 60+5 s) |
| H-S4-04 | MEDIA | `app-config.ts:586` COOKIE_SECURE exacto `true` en production/staging | t2542 |
| H-S1-01 | BAJA | `admin.routes.ts:170` hasForeignOrigin en approve/reject | t2538 b2 verde |
| H-S2-01 | BAJA | `csrf-guard.ts:14,29` SAFE_METHODS | t2543 |
| H-S4-01 | BAJA | `oidc-verify.ts:54` requiredClaims exp/iss/aud/sub | t2542 |
| H-S4-03 | BAJA | `password-policy.ts:34,50` isCommonPassword | t2542 |
| H-018-B3-01 | BAJA | `static-assets.ts:46` allowedPath; `:65` /api a secas 404 | sentinels-superficie |
| H-018-B3-02 | BAJA | `media-names.ts:18` elimina < > " : | sentinels-uploads |
| H-B1-01 | MEDIA | `admin-disputes.routes.ts:47` instance constante `/governance`; `:112-114` step-up comprueba Origin antes de 422 (decisión A de architect, sin cambio de contrato) | t2538 b2 verde |
| H-018-B5 H-01/H-02/H-03 | MEDIA | `terraform/logging.tf` (diff sin commit): exclusiones pets?q=, chip-requests?cursor=, invitees independiente del orden | rama-018-b5, t2513, terraform-logging-012 verdes |
| H-018-B5 H-06, H-08, H-09 | MEDIA | `server.ts:344` redactSecrets; `cloud-logging.ts:91-94` SENSITIVE_FIELDS ampliado | rama-018-b5 verde (21/21 desde 21 rojas) |
H-05 (retención 30 d, `logging.tf:128-135`) y H-10: verdes desde el baseline; valor real en el proyecto = T2595a [HUM].

## 2. Abiertos / decisiones (ESCALADA, no cierre)
| ID | Sev. | Estado | Quién decide |
|---|---|---|---|
| H-018-B6-01b bloqueo por cuenta (`auth-policies.ts:120-136`) | MEDIA | architect recomienda opción 3 (mantener INV-AUTH-005, trade-off 001 spec L280); falta que Neo reafirme el riesgo residual y registro en specs/018 | Neo |
| H-S4-02 / H18-B-12 scrypt N=16384 (`scrypt-password-hasher.adapter.ts:23`) | MEDIA | abierto; 2 pruebas rojas t2542 (`:117`, `:128`) lo documentan; Constitución L338 dice 2^15, OWASP 2^17; requiere rehash-on-login | Neo (Nivel 2 si enmienda) |
| H-018-T2545-01 403 vs 404 en asignación (`assignment-use-cases.ts:69`, `assignments.routes.ts:24`) | BAJA | abierto; prueba roja matriz-ids `:137` (3 sondas); choca con REQ-HOUSE2-003/REQ-OWN12-007 | architect + Neo |
| H-04 IP en logs `run.googleapis.com/requests` (`cloud-logging.ts:9-10`) | MEDIA | documentado, sin código | Neo (base legal) |
| H-018-B5 H-07 (`scene-composition.ts:100`, `postgres-database.ts:69` defaultLog) | MEDIA/INFO | abierto SIN prueba ni revisión de llamadores | keymaker/rama |
| H-S2-03 sin revocación global de sesiones | BAJA | sin prueba roja; exige contrato nuevo | architect (Caso B) + Neo |
| H18-B-04 dependencias de desarrollo (vitest 2.1.9, vite 5.4.21, tinypool, qs...) | MEDIA | abierto; cambio de dependencias | Nivel 2 + merovingian |
| ARGOS_TRUST_PROXY_HOPS de producción (1 vs 2 con Cloudflare; H18-B-14) | MEDIA | no verificable desde el repo | Neo |
| H18-B-09 HSTS ausente en tipi.pet | MEDIA | abierto (Cloudflare o security-headers.ts) | Neo |
| H-018-B5-ZAP-01 CORP (ZAP 90004) | BAJA | PARCIAL; global rompe oráculos uniformes T1228/SC-005-041 | Neo/architect |
| H18-B-07 `*.run.app` público + origin-verify | MEDIA | aceptado por diseño ADR-018; no verificado en prod | Neo (T2595) |
| T2546 inventario de producto, T2548 criterio de minimización | — | T2546 parcial, T2548 sin criterio (sin [x]) | architect/Neo |
| H18-B-01/03/06/10/11/16, H18-B-05/08/15/17 | BAJA/INFO | documentados, no bloquean | — |
Residuales sentinels (aceptación de Neo): goteo lento retiene 2 de 4 slots por usuario; cupo por proceso x2 con max_instance_count=2; T2551 sin sesión autenticada >2000 req/s; T2549 sin PHOTO/USER_AVATAR.

## 3. Hallazgos nuevos de Oracle
- **O-01 MEDIA** — 8 pruebas unitarias rojas de IaC/deploy no actualizadas tras el cableado ORIGIN_VERIFY de Bloque A (a79a6be) y el secreto de fixtures: `tests/unit/deploy-argos-workflow.spec.ts` (regex ORIGIN_VERIFY_ENABLED), `github-bootstrap-docs.spec.ts` (9 vs 8 variables), `scan-secrets.spec.ts` (hallazgo `terraform/tests/secret_versions.tftest.hcl:12`, H18-B-01), `t2420-cuota-correo-clave-017.spec.ts`, `t806-deploy-argos-escena-006.spec.ts` (7 vs 6 secretos), `t951-...escena-006.spec.ts`, `terraform-root.spec.ts`, `terraform-secret-manager.spec.ts` (6 vs 5). Causa en `.github/workflows/deploy-argos.yml` y `terraform/secret_manager.tf` (a79a6be, no Bloque B). No es regresión de B9. Bloquean `test:gate` (T2591) y el CI del PR; el acta de Oracle A no los vio (solo corrió suites dirigidas). Dueño: /link + /keymaker, actualizar las aserciones a la nueva realidad (sin relajar). T2319 no es de la 018 en sentido funcional: su propia prueba reescribe `src/generated/v41` (idempotencia).
- **O-02 BAJA** — Efecto lateral: al correr T2319 en esta auditoría, `src/generated/v41/**` (9 archivos) quedó modificado en el árbol. Intenté revertirlo con `git checkout -- src/generated` y el sistema de permisos lo denegó. Pendiente: Morpheus/Neo ejecute `git checkout -- src/generated` antes del commit. No es cambio de código intencionado.
- **O-03 BAJA** — `claude/keymaker-018-B9-2026-12-02.md` está desactualizado: describe idle de 15 s (el código es 10 s, `app-config.ts:431`), no documenta el cupo por usuario añadido después (`media.routes.ts:50-53`) y llama "preexistentes en HEAD" a fallos nacidos en 018 A. La acta de sentinels y el registro sí reflejan el estado real.
- **O-04 INFO** — H-018-B6-04: cierre a 64,2-64,7 s con tope teórico de 65 s; sin holgura (decisión de keymaker/Neo si se quiere más).
- **O-05 INFO** — `src/generated` restaurado también tras T2319 por keymaker en su corrida; la prueba es frágil frente al árbol sucio, ya conocido.

## 4. Gates de etapa 1 (salida real, esta auditoría)
- `npx tsc --noEmit`: EXIT 0, sin salida.
- `bash scripts/verify-oracles.sh`: 914 archivos, 0 oráculos débiles, CUMPLE, EXIT 0.
- `bash scripts/verify-traceability.sh --feature 018`: CUMPLE, 48/48 IDs propios mapeados, pureza 0 violaciones, EXIT 0.
- `npx vitest run tests/security/`: 71 archivos, 69 pasan; 3 pruebas rojas, 1077 pasan, 5 omitidas, EXIT 1. Rojas: (a) `t2542-sesion-sso-oidc-018` `:117` formato `scrypt$32768` y `:128` N*p>=131072 (H-S4-02, decisión de Neo); (b) `sentinels-018-bloqueB-matriz-ids` `:137` 3 sondas 403 en asignación (H-018-T2545-01, decisión architect/Neo). Ninguna es regresión; rama-018-b5, t2538 (b2), t2543, limites, superficie, uploads, keymaker-018-b9/b6-03: verdes.
- Corrida adicional dirigida (14 archivos: los 9 preexistentes + rama-b5, t2538, terraform-logging, t2420 x2): 9 fallan / 313 pasan, las 9 de O-01 + T2319. Confirmadas rojas hoy.
- `test:gate`: NO ejecutado (solo T2591).

## 5. Qué falta para cerrar B (T2563)
Neo: reafirmar H-018-B6-01b, decidir scrypt (2^15 vs 2^17), 403/404 de asignación, aceptar residuales, valor de TRUST_PROXY_HOPS, HSTS, CORP, dependencias de desarrollo, IP en logs. Equipo: O-01 antes de T2591, revertir `src/generated`, H-07 sin prueba, T2546/T2548.
