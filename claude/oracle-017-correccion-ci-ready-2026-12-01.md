# Acta /oracle — corrección previa al cierre de 017 (HEAD b55813a, 2026-12-01)

Veredicto: **CUMPLE**. Etapa 1 (CLAUDE.md §7.1) + verify-ci-ready 4/4. Sin `test:gate` (es T2393). Sin [x], sin APPROVED, sin push.

## Gates
- `bash scripts/verify-ci-ready.sh`: 4/4 PASA, "LISTO PARA CI" (semgrep real instalado en /opt/homebrew/bin, no la aproximación estática).
- `npx tsc --noEmit`: 0. `verify-oracles.sh`: 885 archivos, 0 débiles, CUMPLE (pureza 0). `verify-traceability.sh --feature 017`: CUMPLE.
- vitest: tests/unit/presentation + t2416-allowances + t2321 + t1831: 162 archivos, 2111/2111. tests/security t2406-scene-allowances-servidor + t2416-allowances-escena-propia: 7/7.

## Auditoría forense (git show)
- (a) a30f468/b55813a: antes `if (scene.ownerUserId !== userId) throw notFound()`; ahora `sceneOwner == null || !isPrincipalOfPet(userId, {ownerUserId: sceneOwner})` → mismo `notFound()` (ERR-HOUSE-NOT-FOUND, sceneId). Equivalencia: `isPrincipalOfPet` = `ownerUserId === userId`; propietario → pasa; otro usuario → 404; owner nulo: antes `null !== userId` = true (404), ahora cortocircuito (404). Sin coOwners en escenas sin hogar (solo principal); no abre acceso a no propietarios. Rama con hogar intacta. t2406 (escena ajena/inexistente mismo 404) verde.
- (b) Semgrep real: 0 hallazgos. Solo cambia el uso de la primitiva autorizada (src/domain/access/pet-ownership.ts); ningún `nosemgrep` añadido (los existentes en src son de la regla de entropía, preexistentes y no tocados por 5 commits); regla y tests/security/sast-rules sin modificar (git diff a93e73c..HEAD toca solo 4 archivos).
- (c) 4898d02: solo el texto del JSDoc de t2321 (quita referencia a claude/); sin cambio de código ni de aserciones.
- (d) d97e814: alias `LEGAL_PANEL_LINK_CLASS = LEGAL_LINK_CLASS` eliminado; ambos Link usan LEGAL_LINK_CLASS (misma cadena de clases) → sin cambio visual. 0 referencias restantes en src/tests.
- (e) a483b56: RATIFICADA (COPY-SATI), MANUAL-NEO (E2E-CALENDARIO-NATIVO), DECIDIDA no implementar (H-MOSTRAR-MAS-RUTINAS, BAJA-1 A) coinciden con las decisiones de Neo registradas; solo añade líneas de estado.

## Hallazgos
- CRIT/ALTA/MEDIA/BAJA: 0.
- INFO-1: `== null` en b55813a (cubre null/undefined) es más amplio que `=== null`; inocuo y existente en el repo (scene-limits-use-cases, backup-use-cases).
- INFO-2: el arreglo de b55813a es un segundo commit sobre a30f468 (el primero ya pasaba la intención); sin impacto.
- INFO-3: el árbol conserva cambios ajenos sin commit (logs, playwright.config.ts, scripts/logos.py sin seguimiento), fuera de src/tests/terraform/.github; no afectan verify-ci-ready.
