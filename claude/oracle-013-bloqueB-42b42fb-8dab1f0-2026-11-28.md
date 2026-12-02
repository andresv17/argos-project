# Acta Oracle: Feature 013 Bloque B (42b42fb..8dab1f0), 2026-11-28

Auditoría solo lectura. HEAD verificado: `8dab1f0` en `013-portal-admin-tipis-legal`. Base: `0eebfbc`. Worktrees temporales creados en `/private/tmp/claude-501/oracle-wt/{base,head}` y eliminados (`git worktree list` limpio).

**Veredicto: CUMPLE CON RESERVAS** (0 CRÍTICO, 1 ALTA, 2 MEDIA, 2 BAJA, INFO).

## Compuertas (salidas reales)
| Compuerta | Resultado |
|---|---|
| `npx tsc --noEmit` | rc=0 |
| `npx vitest run --no-file-parallelism` | rc=0; 614 archivos pass + 3 skipped (617); 8794 tests pass + 492 skipped (9286); 550 s |
| `bash scripts/verify-oracles.sh` | rc=0; 713 archivos, 0 oráculos débiles |
| `bash scripts/verify-traceability.sh --feature 013` | rc=0; 12/40 IDs trazados (evidencia de código informativa, FEAT6); pureza 0 violaciones |
| e2e `household.spec.ts` (chromium) base 0eebfbc | 4 pass, 1 fail (línea 160), 9 did not run |
| e2e `household.spec.ts` (chromium) HEAD 8dab1f0 | 4 pass, 1 fail (línea 160), 9 did not run (idéntico) |

## 1. Alcance
- `git diff --stat 0eebfbc..HEAD`: 61 archivos, +367/-241. Fuera de `tests/`: 26 archivos, todos en `src/presentation/web` o `src/presentation/admin` (101+/101-, simétrico). Cero cambios en `contracts/`, `src/generated`, `src/domain`, `src/application`, `src/infrastructure`, `specs/`.
- D1 intacto: `scene-view.ts:362` sigue `tipi-hogar-AAAA-MM-DD`. D2 intacto: `scene-notice.ts` sin diff; `SceneConsent.tsx:109` sigue «foto de mi hogar». Los cambios de `SceneConsent.tsx:58,62,137` son clase A según research.md (líneas 173-175), no D2.
- Textos legales (T1826): diff limitado a hogar→Tipi; fixtures `privacy/terms-baseline.html` difieren del original solo en esos tokens (diff por etiqueta verificado); versión 0.1.0 y placeholders sin tocar (los archivos de versión no están en el diff).

## 2. Pruebas modificadas (24 unit + 11 e2e... ver nota)
- `git diff --numstat` en `tests/`: todos los archivos con +N/-N simétrico salvo t1506 (+4/-3), t1220 (+2/-1) y el nuevo t1821 (+124). No hay `.skip`, `.todo`, `toBeTruthy`, `toBeDefined`, `retries` ni `timeout` añadidos (grep sobre líneas +/-). Una sola coincidencia, `not.toBe('Tipi compartido')`, es la conversión literal de un `not.toBe('Hogar compartido')`.
- t1506 (`:43`): `markup.match(/Hogares/g)` length 1 pasó a `/<a [^>]*>\s*Tipis/g` length 1. Justificado en comentario (el contador repite «Tipis» en sr-only y en texto decorativo). Intención conservada (una sola entrada de menú) pero la aserción ahora cuenta anclas, no ocurrencias. Ver B-02.
- t877 (`:126`): solo `foto del hogar` → `foto del Tipi` en el diálogo de retiro; el aviso de IA (`scene-notice.ts`) y `NOTICE_VERSION == SCENE_NOTICE_VERSION` (`:39-40`) intactos.
- t1220 (`:278`): `toBe(contractText(HOUSEHOLDS_ACTIVE_CODE).replace(/hogares/g,'Tipis'))`. Sigue comparando contra el catálogo con una única sustitución determinista; si el catálogo cambia en otra palabra, falla. Aceptable, comentado con DEUDA-013-HOGAR-COPY-SERVIDOR.
- t875/t879: copy-only (`Escena del hogar` → `Mi Tipi`, `Foto del hogar` → `Foto del Tipi`, botones «imagen del Tipi»), mismas estructuras de aserción.
- e2e (`t1270`, `t1305`, `escena-008`, `household*`, `rebanada6`, `roles-ayuda-008`, `wcag`): sustituciones de copy 1:1.

## 3. INV-TIP13-001 (`tests/unit/t1821-tipi-sin-hogar-013.spec.ts`)
- El escáner recorre `.ts/.tsx/.css` de `src/presentation`, quita comentarios respetando cadenas, falla con `/hogar/i`. Tiene prueba de sí mismo (`stripComments`) y prueba de excepciones no muertas (motivo > 20 caracteres y el patrón existe en su archivo). Pasa en HEAD.
- E1 (`hogar-resumen-mascotas`, solo `HouseholdsPage.tsx`), E2 (`tipi-hogar-`, solo `scene-view.ts`) y E3b (frase de `SceneConsent.tsx:109`) son estrechas, con motivo. E3a (`scene-notice.ts`) es comodín de archivo completo (`/hogar(?:es)?/gi`): enmascara cualquier «hogar» futuro en ese archivo. Ver M-01.
- Evasión: no hay forma accidental, pero sí deliberada: concatenación (`'ho'+'gar'`), escapes unicode, y alcance limitado a `src/presentation` (no ve `src/generated`, mensajes de servidor ni assets). Ver B-01.

## 4. household.spec.ts:160 (PATCH /pets/:id {breed:'Labrador'} → 422)
**PREEXISTENTE, no es regresión del Bloque B.** Evidencia: misma ejecución (`npx playwright test tests/e2e/visual/household.spec.ts --project=chromium`, puertos E2E_API_PORT/E2E_WEB_PORT 3201/5201 en base y 3202/5202 en HEAD) en worktree 0eebfbc: `1 failed (household.spec.ts:160:3), 9 did not run, 4 passed`, `Expected 200, Received 422` en `:162`. En HEAD: resultado idéntico (4 pass, 1 fail en :160, 9 did not run). Causa: `src/infrastructure/http/routes/pets.routes.ts:6` (commit 83c2f5d, feature 007, T1015..T1023) exige `If-Match: "<version>"` en `PATCH /pets/{petId}`; el spec (autoría d4baaea, feature 002) envía el PATCH sin cabecera, y la ausencia es `ERR-SCHEMA-VALIDATION-FAILED`. El test está obsoleto desde 007. Ver A-01 por su efecto en el Bloque B.

## 5. Incidente pkill
Ver sección de hallazgos M-02.

## 7. T1827
Ver sección de hallazgos.

## Hallazgos
- **A-01 (ALTA) — Aserciones Tipi de 9 pruebas e2e sin ejecutar.** Porque `household.spec.ts` es serial y el test de `:160` falla (preexistente), los tests `:169-:310` quedan «did not run» en base y en HEAD. Entre ellos los cambios del Bloque B `Abandonar Tipi` / `Aún no perteneces a ningún Tipi.` (`household.spec.ts` ~`:292-:308`) y `Eliminar Tipi`. Verificación estática: `view-model.ts:389` `LEAVE: 'Abandonar Tipi'`, `HouseholdsPage.tsx:140` «Eliminar Tipi», `:626` «Aún no perteneces a ningún Tipi.» coinciden con las aserciones; por tanto probabilidad de error baja, pero no hay evidencia de ejecución. No es regresión (mismo estado en base). Recomendación: tarea para que keymaker corrija `:160` (enviar `If-Match` con la versión de la ficha) y re-ejecute el spec completo antes de T1828; no es del alcance del Bloque B hacerlo aquí sin autorización de Morpheus.
- **M-01 (MEDIA) — E3a es comodín y D2 ya fue decidida.** `t1821:36-40` (E3a) neutraliza todo `hogar/hogares` en `scene-notice.ts` y `:41-45` la frase `SceneConsent.tsx:109`. Neo (según `claude/log-morpheus.md:3380`) decidió D2 = SÍ cambiar sustantivo sin subir versión. Mientras tanto la interfaz es inconsistente: el diálogo de consentimiento dice «foto de tu Tipi» (`SceneConsent.tsx:58,62,137`) y la casilla `:109` «foto de mi hogar». Acción: tarea de keymaker para D2 y retirar E3a/E3b del escáner (queda E1 y E2, que Neo confirmó conservar). Ojo con `NOTICE_VERSION` ('3'): cambiar texto sin subir versión es decisión de Neo ya tomada; revisar que /sati valide la tabla.
- **M-02 (MEDIA) — `pkill -f "concurrently -n api,web"`.** Juicio: acción destructiva indebida. Mató por patrón de nombre un proceso que no había iniciado (dev server activo de otra sesión o de Neo en el mismo directorio, puertos 5173/3100) sin identificar su PID ni pedir confirmación. Sin pérdida de datos (servidor de desarrollo, reiniciable; la base `.sqlite` de e2e es temporal), por eso no es ALTA, pero viola el principio de no afectar procesos ajenos. Registro: debe constar como incidente en `claude/log-keymaker.md` y en el bus (ya registrado por Morpheus en `claude/log-morpheus.md:3379-3380`, `registro-proceso-argos.md:3042-3043`, y regla anti-pkill en `claude/entorno-y-lecciones.md:18`). Recomendación: confirmar que la regla exige (a) matar solo PIDs lanzados por la propia skill, (b) puertos alternativos `E2E_API_PORT`/`E2E_WEB_PORT` (como se hizo en esta auditoría, que no interfirió con el servidor en 5173/3100 que sigue activo), (c) preguntar a Neo si hay que liberar un puerto. No se corrige nada.
- **B-01 (BAJA) — Alcance y evasión del escáner.** Solo `src/presentation/**` `.ts/.tsx/.css`. No cubre mensajes de servidor (`src/generated/**/error-codes.ts` aún dicen «hogar»; DEUDA-013-HOGAR-COPY-SERVIDOR) que la UI puede mostrar. Evadible con construcción de cadena; riesgo bajo porque no hay adversario, solo regresión accidental.
- **B-02 (BAJA) — t1506 `:43`.** La nueva regex cuenta anclas con texto «Tipis» directo; si el menú envolviera el texto en un `<span>`, la aserción fallaría en falso negativo (daría 0) y se vería. No debilita: el fallo sería visible. Sin acción.
- **INFO-1:** `t1821` incluye prueba de ruta `/households` conservada (REQ-TIP13-005), sin `/tipis`.
- **INFO-2:** `playwright.config.ts` y `.claude/settings.json` etc. figuran modificados en el árbol de trabajo pero no pertenecen a los commits auditados (fuera del diff 0eebfbc..HEAD).
- **INFO-3:** Conteo mencionado de «24 specs unit y 11 e2e»: `git diff --name-only` da 25 en `tests/unit` (incluye t1821 nuevo) y 8 en `tests/e2e` más fixtures; sin diferencia material.

## 7. T1827 [LOCAL]
La evidencia Playwright **sustituye razonablemente** el recorrido con la condición de Neo (`claude/log-morpheus.md:3380`): (i) dictamen de `household:160`: cumplido (preexistente); (ii) cobertura admin: parcial. Lo cubierto: escáner estático INV-TIP13-001 sobre `src/presentation/admin` (0 residuos), e2e admin `t1270` (región «Mi Tipi», botones «imagen del Tipi») y `t1305` (editor de parámetros «Tipi con foto/sin foto»), accesibilidad `wcag.spec.ts`. No cubierto por ejecución: las 9 pruebas serial de household (A-01), y las secciones de `/admin` ajenas a parámetros y errores del servidor con copy «hogar». Recomendación: aceptar T1827 con Playwright como Neo ya decidió, dejando A-01 como condición previa a T1828 y la lista de pantallas con posibles residuos del servidor en la deuda. No marcar `[x]` (potestad de Neo).

## Sesgo y límites de la auditoría
- Ejecuté solo `household.spec.ts` (base y HEAD). No reejecuté la suite e2e completa del keymaker (37 pass / 1 fail reportados); esa cifra no verificada por mí.
- No hice recorrido manual del portal.
