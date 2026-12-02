# Acta Oracle — revalidación copy 4face26 vs tabla /sati (Bloque B), 2026-11-28
Rama 013-portal-admin-tipis-legal, HEAD 4face26. Solo lectura. Rutas bajo src/presentation/. MAX_RETRY=1 consumido.

## Veredicto: CUMPLE CON RESERVAS (reservas menores de redacción, sin incumplir el criterio de Neo)

## 1. 17 filas pendientes (13 no aplicadas + 4 parciales): 17/17 aplicadas
- scene-view.ts :302, :321, :322 aplicadas (propietario o administrador / «No se encontró la escena.»).
- scene-notice.ts :21 (enviamos imágenes) y :69 (retirar la imagen generada) aplicadas.
- ShareLinks.tsx :102, :127, :232, :235, :342 (rama 2 «Varias mascotas»), :516 aplicadas.
- HouseholdsPage.tsx :440 aplicada.
- account-deletion-google.ts :23 «elimínalos» aplicada.
- Parciales: HouseholdPhoto :66 «Foto del Hogar», :80 «Foto de referencia de tu hogar», :94 «Solo el propietario o un administrador…» aplicadas; role-help.ts :79 ahora literal de la tabla.

## 2. Desviaciones nuevas
- Cambios no pedidos: 0 (git diff fe7176c..4face26 en src: 7 archivos, 17 líneas, todas filas de la tabla).
- Redacción menor distinta de la tabla (ya existía desde fe7176c, no corregida): «foto del hogar» en vez de «foto de tu hogar» en scene-view.ts:269, SceneConsent.tsx:62, scene-notice.ts:60 («Las fotos del hogar») y :67; HouseholdPhoto.tsx:78 coincide. El criterio de Neo («hogar» = espacio físico) se cumple; es solo el posesivo «tu». Reserva R1 (opcional).

## 3. Criterio de Neo / invariantes
- «hogar» en foto/consentimiento/aviso: sí. «Tipi» entidad conservada (Todo el Tipi, Tipi compartido, «tu Tipi», «Mi Tipi»).
- NOTICE_VERSION '3' (scene-notice.ts:16) y NOTICE_GLOBAL_VERSION '3-global' (:19): intactos.
- D1 scene-view.ts:362 `tipi-hogar-`: intacto.
- content/legal: git diff fe7176c~1..HEAD sin cambios.
- Claves HOUSEHOLD_WITH_PHOTO/HOUSEHOLD_GENERIC y rutas intactas (solo cambian valores visibles, :71/:72).
- Textos literales de Neo: presentes (scene-view:46-47, 207/286, SceneConsent:58, HouseholdPhoto:66/68/76/113).

## 4. Tests tocados (fa4424a + diffs revisados)
t968, t878, t1538, t1696-selector-coposeidas, t936, t879, t1196, t1220, t877, t875, t949, t1051, t1166, b4, e2e roles-ayuda-008/escena-008/t1270/t1305: solo cambian cadenas esperadas (mismo tipo de aserción: toBe/toMatch/toContain/toEqual y getByRole/getByLabel). Sin skips, sin aserciones borradas ni relajadas. Único cambio estructural: t1821 (acotado por directiva de Neo, 4 pruebas en vez de 1 escáner global, con prueba del detector); legítimo según decisiones-neo-013-bloqueB-copy.
- Reserva R2: t936:20 OLD_STRINGS conserva «Actualizar imagen del Tipi» como lista negativa histórica (correcto, no es un residuo). Fixtures legal-013 baseline conservan «del Tipi» (congelados).

## 5. Compuertas (ejecutadas en esta revalidación)
- npx tsc --noEmit: rc=0, sin salida.
- bash scripts/verify-traceability.sh --feature 013: rc=0, «Resultado: CUMPLE» (33/33 IDs mapeados, pureza 0 violaciones).
- vitest --no-file-parallelism, 9 archivos (t968, t878, t1538, t1696-selector-coposeidas, t936, t879, t1196, t1220, t1821): 9 passed, 114/114 tests.
- vitest --no-file-parallelism tests/unit/presentation: 107 archivos passed, 1085/1085 tests.
- e2e Playwright: NO ejecutados (solo revisadas sus aserciones por diff).

## 6. Residual DEUDA-013-HOGAR-COPY-SERVIDOR
account-deletion-google.ts:23 usa «elimínalos» (copia local). El catálogo del servidor sigue «hogares». t1220 documenta la divergencia: `contractText(HOUSEHOLDS_ACTIVE_CODE).replace(/elimina esos hogares/, 'elimínalos').replace(/hogares/g, 'Tipis')`. Confirmado.
