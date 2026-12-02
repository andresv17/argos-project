---
handover_id: HANDOVER-MORPHEUS-2026-11-28-CIERRE-013
character: morpheus
functional_role: Captain / Tech Lead
date: 2026-11-28
branch: 013-portal-admin-tipis-legal
head_commit: 29755af (firma Neo Bloque D y cierre T1850)
remote_branch: origin/013-portal-admin-tipis-legal existe en 29755af (no empujado por Morpheus)
active_feature: 013-portal-admin-tipis-legal (lista para PR; pendiente T1851 y T1852)
logos: COMPLETED (canal cerrado por el propio estado; modo manual)
status: CERRADA_EN_DISCO_PENDIENTE_PR
---

# Handover — Morpheus (cierre 013, 2026-11-28)

## 1. Estado al cierre (verificado en disco)
- Rama `013-portal-admin-tipis-legal` @ `29755af`. Upstream `origin/013-portal-admin-tipis-legal` en `29755af` (no lo empujó Morpheus).
- 37 commits locales sobre `origin/main` (95ef55c). Sin `index.lock`.
- `specs/013-portal-admin-tipis-legal/tasks.md`: 34 `[x]` / 3 `[ ]`. Pendientes: T1803 (texto jurídico definitivo, no bloqueante), T1851 (PR con `Closes #83 #84 #85 #86`), T1852 (cierre Neo).
- Árbol principal: 52 entradas sin commitear, ajenas a 013 (bitácoras `claude/log-*.md`, `.claude/settings.json`, `.gitignore`, `CLAUDE.md`, `playwright.config.ts`, `specs/005/tasks.md`, handovers y actas de otras features). No tocados.
- Worktree auxiliar `scratchpad/h01-rebase` @ `243bd86` (infra/h01 ya fusionado). Se puede retirar.

## 2. Commits de la feature 013 (cronológico, resumen)
- Bloque A (#83): `ef5dc8f` textos legales estructurados; firma `241d63a`; `378a6bb` (timeout T428, prueba sin imports, descarga QR Safari).
- Bloque B (#85): `42b42fb`..`8dab1f0` «Hogar» → «Tipi»; `33c0065` D2 (revertido en `fe7176c`/`4face26` según criterio de Neo); `a78c957` If-Match e2e; firma `6a61d7e`.
- Bloque C (#86): `46c90c1` pie legal y enlaces; `cd0f166` acta sati; firma `e1eda94`.
- Bloque D (#84): `cb4f564` portal /admin por secciones; `428cae6` y `ee8d721` (H-1 y H-D2); `42c0589` (T1846); `6cc11e9` (T1847 y e2e diferidos); `faa6e5f` trazas; `beee87c` (REQ-TIP13-004); `35f434a` waivers y deudas; firma `29755af`.

## 3. Decisiones de Neo tomadas en la sesión
- Q13-01 = B (contenido legal en `presentation/web/content/legal/`, versión en `domain/legal/`).
- Q13-02 = solo `ADULT_NOTICE_VERSION` deriva de Términos. Q13-03 = conservar 0.1.0 y placeholders; alinear «hogar» → «Tipi» en legales. Q13-04 = conservar `/households`. T1801 = (b). Q13-05 aceptado (deuda).
- D1 = conservar `tipi-hogar-`. D2 = cambiar solo el sustantivo; revertido donde «hogar» es espacio físico.
- SC-013-006: WAIVER Nivel 2 (es el propio gate). Estricto 39/40.
- H-D2: opción (b), fix en `ee8d721`.
- Trailer de `6cc11e9` («Sonnet 5.5») no se reescribe.

## 4. Pendientes para Neo (Level 2, no delegables)
1. T1851: PR de `013-portal-admin-tipis-legal` a `main` con `Closes #83 #84 #85 #86`. Decide si lo abres tú o lo autorizas. Morpheus no hace push ni PR sin orden.
2. T1852: marcar cierre de la feature.
3. T1803 (no bloqueante): texto jurídico definitivo (versión, responsable, jurisdicción, contacto).
4. Prueba manual en vivo: descarga PNG/SVG del QR en Safari macOS; R4 (borrador de /admin) y aviso de caducidad; recorrido visual de /admin.
5. Deudas abiertas registradas en `claude/`: `DEUDA-013-HOGAR-COPY-SERVIDOR`, `DEUDA-012-QR-BLOB-TESTS`, `DEUDA-011-E2E-VISUAL-OBSOLETOS`, `DEUDA-011-ADMIN-HEADER-ZOOM200`, `DEUDA-011-ADMIN-E2E-429-CUOTA`. Y las de 012 (terraform-logs-qr, withdraw-audit, legal-disputas-qr, admin-stepup-prod, validacion-vet-umbrales).
6. Código muerto cerrado en `ee8d721`; sin pendiente.

## 5. Riesgos y deuda vigente
- Modo estricto de trazabilidad: `SC-013-006` queda fuera por waiver; cualquier cambio futuro debe mantener 39/40.
- E2E de /admin pueden fallar por cuota (429) o cabecera al 200 % (deuda 011): no bloquean 013 según decisión.

## 6. Procesos
- Logos: estado `COMPLETED`. Modo manual. No tocar `logos.json` sin orden.
- Sin agentes activos con trabajo a medias.
- Para despertar: abrir Claude Code en esta carpeta y decir "morpheus wake up".

## 7. Próximo paso exacto
- Neo: decidir T1851 (PR) y T1852 (cierre). Morpheus: no hace nada hasta esa orden.
