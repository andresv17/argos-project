# Veredicto /oracle — T3618 (28c708b), etapa 1, 2026-12-10
Veredicto: CUMPLE CON HALLAZGO (0 CRIT, 0 ALTA, 1 MEDIA preexistente ya conocida, 2 BAJA, 1 INFO)

1. Alcance: diff 5fb0eeb..28c708b solo en src/presentation/admin/**, tests/unit/presentation/** y bitacoras/handover claude/. Sin cambios en contracts, src/generated, tasks.md ni package.json.
2. Prototipo: seis tarjetas con los titulos del prototipo (Escena, Asistente IA usuario, Sugerencias, Asistente IA veterinario, Cuentas estadisticas y visitas, Parametros generales); filas planas con «Valor vigente / Por defecto», «Nuevo valor», Guardar y «Restablecer al valor por defecto» (param-ui.tsx); frase VACIAR SUGERENCIAS (suggestions-view.ts:127). Sin divergencias nuevas fuera del reporte del keymaker. No verificado visualmente (sin navegador ni axe e2e), como declaro el keymaker.
3. Gates: tsc 0; verify-oracles CUMPLE (0 debiles); verify-traceability --feature 023 CUMPLE; vitest tests/unit/presentation + tests/unit/admin + api governance: 279/280 archivos, 3127/3128 pass.
4. Fallo: admin-governance-parameter-015.api.spec.ts (orden del catalogo: 'public.promo_sources' vs 'care.absence_min_inactive_days') — PREVIO: reproducido identico en worktree de 5fb0eeb (1 fail/26). No introducido por 28c708b (el commit no toca backend). t2538 no entra en el alcance corrido; conocido previo.
5. Seguridad de presentacion: reinicio de admins solo si canSeeAdministrators(self) (role === 'SUPER_ADMIN', falla cerrada con self null) en ParametersPanel:197; limpieza de bandeja igual en SuggestionsParametersPanel:148. OPERATOR no ve ninguno. Backend sin cambios (MEDIA pendiente, no cerrada aqui).

Hallazgos
- MEDIA (previo, pendiente): backend del reinicio de Escena en ruta OPERATIONS; no se cierra aqui.
- BAJA: fallo previo del test de orden de catalogo (admin-governance-parameter-015) sigue rojo; decidir corregir test o catalogo antes del test:gate.
- BAJA: SceneLimitsPanel/LimitCard/LimitBlock quedan como codigo sin uso en la UI (declarado; decision de Morpheus).
- INFO: sin revision visual en navegador ni e2e axe 320/1024/1280.
