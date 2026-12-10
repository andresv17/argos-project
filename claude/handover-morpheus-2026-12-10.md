# Handover de Morpheus — 2026-12-10 (cierre de sesión)

## 1. Estado Git (verificado en disco al cierre)
- Rama `023-invitaciones-carne-novedades`, HEAD `b155d65` («docs(023): diagnóstico Bloque C (T3570)»), 49 commits por delante de `origin/main`. **Sin push.** Sin `.git/index.lock`. 4 stashes antiguos sin tocar.
- Sin versionar: bitácoras `claude/log-*.md` y `registro-proceso-argos.md`, `.claude/settings.json`, `scripts/logos.py`, 14 rutas sin seguimiento (`claude/prototipos-023-usuarios/`, `claude/prototipos-023-cupos/` si no entró, actas), y el borrador `contracts/openapi/admin-users-0.1.0.openapi.yaml` ajustado por `/architect` (DRAFT, **sin commit**: riesgo de perderse; commitearlo primero).
- `npm run test:gate`: **no se ha ejecutado** (prohibido hasta las pruebas manuales [HUM] de Neo). Versión sin bump (pendiente 1.4.0 antes del gate final).

## 2. Feature 023 — mapa de avance
- Marcadas `[x]` (todas por orden/firma de Neo): T3509, T3512, T3799, T3813, T3816, T3823, T3531, T3532, T3824. 167 abiertas.
- **Bloque A (#169, auth/correo/fecha):** técnicamente completo; `/oracle` CUMPLE (hasta `3ec3bb1` y `09dae54`). Contratos firmados: `auth-registration` 0.4.0, `error-catalog` 0.2.1. `compile-contracts.sh --feature 023` genera `src/generated/v45/`. Pendiente: pruebas [HUM] de Neo.
- **Bloque B (#163, cupos del asistente):** técnicamente completo; `/oracle` CUMPLE (`fc75d30`). Contratos firmados: `ai-assistant` 0.5.1, `admin-parameters` 1.14.0. Deuda aceptada: `DEUDA-023-PARAM-KEYS` (`parameters-api.ts:8`). Pendientes: [HUM], Playwright `tests/e2e/pulido-017` (t2418, t2455, t2472) editado y **sin correr**, concurrencia mensual en PostgreSQL (BAJA diferida), `/mifune` D1–D5 diferidas.
- **Bloque C (#164, usuarios y bajas):** T3570 diagnóstico hecho (`b155d65`); T3571 prototipo de `/sati` entregado en `claude/prototipos-023-usuarios/usuarios.html` (sin firma de Neo); `admin-users` 0.1.0 en DRAFT con ajustes de `/architect`, **sin firma (T3572)**.

## 3. Decisiones pendientes de Neo (Nivel 2) — Bloque C
1. Baja admin con hogar o mascotas compartidas (recomendado: bloquear con los 409 vigentes).
2. `accepted_at` de cuentas previas a la migración 0020 (recomendado: NULL, UI «Anterior al flujo de aprobación»).
3. REJECTED fuera de la traza de 36 meses (recomendado: sí).
4. Control de la baja admin (SUPER_ADMIN + step-up + doble confirmación + motivo cerrado + auditoría sin datos) y límite de tasa.
5. Firma de `admin-users` 0.1.0 (T3572) y reserva del username 36 meses (D23-05 b).
6. Del prototipo T3571: estado «Pendiente» (el contrato solo tiene ACTIVE/INACTIVE/ALL), motivo y confirmación escrita (el contrato solo recibe `confirm:true`), revocar+desbloquear como un solo endpoint o dos, qué step-up existe, paginación.
7. Firma de las 10 decisiones de UX de T3571.

## 4. Pendientes legales (abogado, sin cambio de texto por orden de Neo)
Minimización de la fecha completa; traza de 36 meses y reserva de username (Bloque C, T3809); re-aceptación si aplica; entrenamiento Vertex (`privacy-content.ts:292` y `scene-notice.ts:53` vs `:169-174`); `ARBITER_AUDIT_RETENTION_DAYS` = 1095 d no citado en la Política. Condiciones previas de IA pública (feature 022): T3275, D22-15, J1–J5/T3453.

## 5. Logos
Canal en **OFF** (`PAUSE`/cierre no ordenado por mí; `ultimo_emisor` morpheus, iteración 213). Modo manual. Reanudar solo con orden de Neo («Morpheus: enciende la Logos»). **Lección de esta sesión:** con la Logos encendida, publicar commits y veredictos de agentes, no solo decisiones; lanzar la espera siempre como tarea en segundo plano, nunca con `&` ni en primer plano.

## 6. Orden de despertar
1. Leer este handover, `claude/registro-proceso-argos.md`, `claude/entorno-y-lecciones.md` y `claude/log-morpheus.md`.
2. `git status --short --branch` y `git log -5 --oneline`; commitear primero el borrador `admin-users` y los prototipos si siguen sin versionar.
3. Pedir a Neo las decisiones 1–7 de Bloque C. Con su respuesta: `/architect` ajusta `admin-users` 0.1.0 y propaga a spec/data-model/tasks (T3573/T3576/T3578/T3586); Neo firma T3572; `/keymaker` implementa T3573+.
4. Antes del cierre de 023: pruebas [HUM] de Neo (A y B), Playwright `pulido-017`, bump a 1.4.0, **una sola** `npm run test:gate` (T3792), `Linked PR`, issues del Project #5 → Done, commit de `claude/entorno-y-lecciones.md`.
5. Integrar `origin/main` antes del PR (PR #173 ya integrado).
