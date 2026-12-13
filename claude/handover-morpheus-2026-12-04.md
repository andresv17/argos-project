---
handover_id: HANDOVER-MORPHEUS-2026-12-04-F021
character: morpheus
functional_role: Technical Mission Lead (Tech Lead), orquestador de tasks.md y Spec Kit
date: 2026-12-04
branch: 021-fotos-invitaciones-pulido-residual (local, 53 commits sobre main; sin push)
head_commit: 3b9bfc0
active_task: Feature 021 en IN PROGRESS. Código de la mayoría de los 7 Issues hecho y auditado en local. Faltan firmas, 2 diseños y la migración de fotos.
status: BLOCKED_ON_NEO_SIGNATURES
---

# Handover — Morpheus (2026-12-04, Feature 021)

## 1. Qué es la feature 021
- Alcance = los **7 Issues de GitHub** (#137, #138, #139, #147, #148, #149, #150, Project #5 «Feature 021 (Mensajes, Rendimiento y /admin)») **más** las deudas de 020 (D1 Bogotá, D2 caducidad de invitaciones, D3 migración de fotos, Q-B1..Q-B4, deudas BAJA).
- Inbox unificado en `claude/inbox-feature-021.md` (NO correr `gh-project-sync.mjs pull --fase "Feature 021"`: sobrescribe ese archivo). Respaldo de mi borrador: `claude/inbox-feature-021-2.md`.
- Los 7 Issues están en *In Progress* en Projects #5. 020 está cerrada (Done, en `main`).
- Error de la sesión: sobrescribí el inbox de Neo con un borrador propio; restaurado y unificado.

## 2. Estado real en disco
- Rama local `021-fotos-invitaciones-pulido-residual` @ `3b9bfc0`, 53 commits por delante de `main`. **Sin push, sin PR.**
- `tasks.md`: 6 `[x]` (firmas de diseño de Neo) y 192 `[ ]`. Ninguna otra firma en disco.
- Working tree: 18 archivos tracked modificados y 42 sin seguir, todos de bitácoras/handovers/evidencias de `claude/` y `.claude/`; no hay código ni specs sin commitear.
- Worktree y rama temporal `docs/020-cierre-documental`: eliminados (local).
- `logos.json`: existe pero no se tocó. Manual mode.
- Chromium de Playwright instalado (autorizado por Neo).

## 3. Hecho (commits locales, con auditoría)
- Deudas 020: bloques A, B (+correcciones de /rama), C (código), D, E, F.
- #147 (919303d). #150: 92 % CI / 95 % local (fbf7c4d, 9726fb2), confirmado por /link.
- #137: StatusBubble (4 variantes) y grupo D migrado; «Enlace creado» y avisos a StatusBubble (f947428).
- #138: caché SWR en memoria, esqueletos, aviso de 4 s, Acerca de en SPA, cargas en paralelo, eviction 403/404 (51290ed).
- #148: «+» lime, estado vacío, tooltips, ubicación para todos los roles (cliente 7b4e31f, servidor 23e74e7), «+» falso retirado (cd888cb), ayuda de URL del avatar (3b9bfc0).
- #139: identificador automático al crear admin (4e86357), perfil de solo lectura con nombre/rol/foto o iniciales (dd84fcc), campana con presentación de Tipi (9ba3719), cabecera sin desborde a 320 px y tooltip anclado (8ca2f0d), backfill local del person_id del admin existente (5acef79, solo SQLite local).
- #149: casilla de T&C en servidor y UI (7e174ef, afab5e7), medidor de contraseña (d4f7b8f).
- «Volver a Mascotas» en todas las páginas con sesión, Acerca de en la misma posición (023822d, c91c2e6).
- Verificación en Chromium (/sati): e2e WCAG 14/14 tras corrección; 320/1280 px sin desborde; 44 px OK.
- Gates de etapa 1 del último lote: tsc 0; vitest 238 archivos / 2553 pruebas; oráculos 1037 archivos, 0 débiles; trazabilidad 021 CUMPLE.

## 4. Pendiente (lo que falta y por qué)
1. **T3090 / bloque N (foto sin recorte):** diseño y contrato DRAFT listos (límites 2 MB, 64–4096 px, 8 MP; 2 columnas de encuadre; migraciones PG 0048 / SQLite 0052). Falta firma de Neo antes de código.
2. **T3110 / bloque O (acceso de admin con usuario y contraseña):** diseño listo (contraseña temporal, cambio obligatorio, misma seguridad que web, tablas nuevas, PG 0049 / SQLite 0053). Restablecimiento pendiente de correo (EXT-21-01). Falta firma. Propuesta alternativa archivada en `claude/propuesta-021-admin-password-architect/`.
3. **T3130..T3149 / bloque I-bis (perfil de admin editable):** diseño listo, depende de bloque O; migraciones PG 0050 / SQLite 0054. Contrato `admin-profile` DRAFT sin firmar. Tareas hechas pendientes de firma: T3150..T3152.
4. Campana de /admin: falta estado «leído» persistente (hoy en memoria; persistir exige tabla nueva, decisión de Neo).
5. **D3 fotos:** faltan T2950 (salida de `gsutil ls` con GCP_DEPLOY_SA) y T2930 (conteo en producción); sin ellos no hay apply. Backfill de person_id en producción: decisión de Neo.
6. Delta de contratos 004/002 (permiso de lectura de `GET /pets/{petId}/assignments`, hoy dice «solo Propietario Legal»): requiere firma de Neo.
7. Tope de t3014 para PetCards subido de 2 a 3 (contra la regla «solo baja»): ratificar o revertir.
8. Fallos viejos de e2e no relacionados: `t1269` (3 pruebas) y `enlace-veterinario` («12,5 kg» resuelve a tres elementos): ¿tareas aparte?
9. Auditorías por hacer: /oracle sobre los últimos 4 commits de correcciones visuales; /sati repetir /admin a 320 px y PetForm a 1280 px.
10. Cierre: T3000/T3001 (`npm run test:gate` una sola vez) tras 1–9. Linked PR y push solo con orden de Neo.

## 5. Decisiones de Neo vigentes
Ubicación visible a todos los roles; foto sin recorte (avatar muestra área elegida, clic muestra completa); admin se crea con usuario y contraseña temporal (cambio obligatorio), restablecimiento pendiente de correo, seguridad igual a web; person_id automático (único admin existente: local/seed); versionado de T&C por paquete, texto provisional 0.1.0 aceptado; perfil de admin reutilizando el módulo web (copia con paridad); «Volver a Mascotas» en todo; T3005, T3081, T3069 aprobadas (firma en disco por Neo); T3090, T3110 y delta del punto 6 retenidas hasta renumeración (hecha) + /mouse + firma.

## 6. Lecciones del día
- No escribir sobre archivos de Neo (`inbox-feature-021.md`): leer, añadir, no sobrescribir.
- Neo pide un solo reporte consolidado, sin ráfagas de preguntas; criterio propio para defaults y confirmación al final.
- Dos `/architect` en paralelo sobre los mismos archivos produjeron IDs duplicados: despachar uno por archivo/zona.
- Los tests «de texto» (regex sobre código fuente) no verifican comportamiento: la verificación real de UI exige Chromium (hecha hoy).

## 7. Wake-up
- Personaje: `/morpheus`. Leer primero: `claude/registro-proceso-argos.md`, `claude/entorno-y-lecciones.md`, este handover, `claude/inbox-feature-021.md`, `specs/021-fotos-invitaciones-pulido-residual/tasks.md`.
- Acción inmediata: esperar firmas de Neo (T3090, T3110, T3130, T3150..T3152, delta 004/002) y las salidas de T2950/T2930; correr /oracle sobre las correcciones finales y /sati sobre /admin a 320 px.
