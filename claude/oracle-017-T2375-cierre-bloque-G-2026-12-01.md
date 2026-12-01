# oracle 017 — T2375 [GOV] cierre del Bloque G (#128), 2026-12-01

Rama 017-pulido-post-pruebas-reales, HEAD 8a8c791. Sin [x], sin APPROVED, sin push; no se corrió test:gate (§7). Solo se escribe esta acta.

## Veredicto: CUMPLE CON ESCALADA (0 CRIT, 0 ALTA, 1 MEDIA, 2 BAJA, 3 INFO)

La MEDIA es una regresión de continuidad del flujo de borrado con Google (ver MEDIA-1), con corrección de 1 línea. No afecta a G1..G8 ni a los gates.

## Gates etapa 1 (ejecutados por oracle)
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | 0 errores |
| `bash scripts/verify-oracles.sh` | 876 archivos, 0 oráculos débiles, CUMPLE |
| `bash scripts/verify-traceability.sh --feature 017` | CUMPLE (86/135 IDs, pureza 0) |
| vitest dirigido (t2371 + notification-preferences-016 + t1831; barrido de todo `tests/unit` que importa AccountPage/AccountPhone/use-url-tab-state/NotificationPreferences) | 3 archivos 63/63; barrido 19 archivos 483/483 |
| e2e con `PHONE_HMAC_KEY`+`ARGOS_PUBLIC_BASE_URL`=https://argos.example.test, puertos 3951/5951, chromium: t2374, t2355, t2365, ficha-qr-015, wcag, notificaciones-016 E y F | 91/91 verdes |
| e2e eliminar-cuenta-google-009 + google-vincular-008 SIN esas variables, puertos 3961/5961 | 7/7 verdes |

## Auditoría forense (d309515, 2601bd0, e394ac5, c3f8ff7, 8a8c791)
- d309515: solo spec.md (AD-17-08) y tasks.md (T2372/T2374/T2375). Sin contratos.
- 2601bd0: t2371 (33 casos) + ajuste de notification-preferences-016 D3. El ajuste elimina la aserción de orden `NotificationPreferences < Google` que ya no tiene sentido (Notificaciones vive en Preferencias y Google en Seguridad); el test renombrado conserva el orden Teléfono -> Preferencias y la ubicación de la lógica. Cambio de FORMA exigido por el diseño aprobado (AD-17-08), 0 relajación real.
- e394ac5: `AccountPage.tsx` (tablist vertical, 4 paneles montados con `hidden`, roving tabindex vía `nextFocusIndex`, foco a la pestaña solo si cambió) y `use-url-tab-state.ts` (pantalla `account`, `ACCOUNT_TABS`, `#notificaciones` -> preferencias con `?tab=` válido ganando). Sin dependencias nuevas, sin contratos (NFR-017-003). `t1831` ajustado: «Acerca de Tipi» (D-G1) y min-h-12 en el panel (H-17-G4), pie intacto (`LEGAL_LINK_CLASS` min-h-11 sin tocar).
- c3f8ff7: evidencia T2373 (capturas, medidas-g.json, resumen, spec temporal como `.txt`). Sin tocar src/tests.
- 8a8c791: 6 e2e existentes migrados a `?tab=` (solo `goto`, y en wcag una pasada de axe por grupo, que AUMENTA la cobertura) + t2374 nuevo (9 pruebas: 3 anchos x 3). Sin `skip`, `only` ni `waitForTimeout`.
- `git status` en src/ y tests/: limpio (ningún cambio sin commitear).

## Cobertura REQ/SC y criterios G1..G8 del acta sati T2370
| Criterio | Evidencia |
|---|---|
| REQ-PRF17-001 (subsecciones, sin listado único) / G1 | t2371 (unit) + t2374 «cuatro pestañas, un panel visible» 3 anchos |
| REQ-PRF17-002, REQ-TAB17-001 (URL, recarga) / G2 | t2371 sobre `createUrlTabController` (válidos, inválidos, push vs replace, hash) + t2374 recarga e inválido -> Datos |
| REQ-PRF17-003 (sin cambiar funciones) / G4 | t2371 regresión estática de controles y nombres; e2e 009/008/ficha/avatar/teléfono/notificaciones verdes; montaje persistente (token de respaldo) cubierto en t2371 |
| G3 (`#notificaciones`) | t2371 + t2374 + notificaciones-016 E y F 13/13 |
| G5 (teclado) | t2371 (`nextFocusIndex`) + t2374 teclado 3 anchos |
| G6 (lector de pantalla) | t2371: aria-selected/controls/labelledby/orientation, una `h1`, panel oculto |
| G7 (medidas) | t2374 (>= 48 px, separación >= 4, lateral desde 1024, encima a 320, sin scroll horizontal) + `claude/evidencia-t2373/` |
| G8 / SC-017-009 / NFR-017-004 (axe) | wcag (una pasada por grupo, 4 anchos) y t2374: 0 serious/critical |

## Verificaciones puntuales pedidas
- **(a) H-17-G3 cumplido.** t2355 y t2365 corren verdes tras T2372 (91/91 incluye ambos). Su cambio es solo `goto('/cuenta?tab=datos')`, sin tocar aserciones.
- **(b) G1..G8 cubiertos** con evidencia en disco y ejecución propia (tabla arriba).
- **(c) Deuda del simulador de Google acotada como preexistente.** `claude/deuda-017-pulido.md:20` la documenta (startGoogleSim no pasa base URL pública; `loadEmergencyServices` lanza `EmergencyConfigError` con PHONE_HMAC_KEY definido). Corrida de oracle sin las variables: 7/7 verdes, consistente con la deuda; el código afectado (`google-sim-support.ts`, `emergency-config.ts`) no está en el diff del bloque. Ver BAJA-2 sobre su alcance.
- **(d) c3f8ff7 incluyó logs ajenos.** `git show --stat c3f8ff7`: `claude/log-keymaker.md` (+130) y `claude/registro-proceso-argos.md` (+108) en un commit titulado «docs(017): T2373 evidencia…». Eran modificaciones de sesiones previas sin commitear que arrastró. Hallazgo de proceso, **BAJA-1**. El keymaker lo declaró en el registro; no hay pérdida de contenido ni de secretos (solo bitácoras).
- **(e) D-G1/D-G2/D-G3 adoptadas.** D-G1: «Acerca de Tipi» en panel Legal (`AccountPage.tsx`, enlace `/acerca-de`; t1831 lo exige). D-G2: Idioma/Zona horaria siguen en `ProfileSection` dentro de Datos. D-G3: tablist vertical única, apilada a 320 y lateral desde 1024 (`lg:grid-cols-[14rem_...]`), sin acordeón. Son las opciones recomendadas, por defecto, sin objeción registrada de Neo.

## Hallazgos
- **MEDIA-1 Regresión de continuidad: la reautenticación con Google del borrado vuelve a Datos, no a Seguridad.** `google-auth.routes.ts:90` devuelve `landingPage(ACCOUNT_PATH)` con `ACCOUNT_PATH='/cuenta'` (:32). Tras T2372 `/cuenta` sin `?tab=` abre Datos, pero `DeleteGoogleSection` (el paso 2 del borrado) vive en Seguridad. La persona que confirmó con Google queda en una pantalla sin la sección que estaba usando y debe adivinar que está en otra pestaña. La prueba 009 lo esconde: `reauthWithGoogle` mantiene `toHaveURL(/\/cuenta$/)` y añade un clic manual en «Seguridad y sesión» (`eliminar-cuenta-google-009.spec.ts:80-81`), que adapta el test al defecto en vez de verificar el flujo. REQ-PRF17-003 exige las mismas funciones sin cambiar comportamiento; el borrado sigue funcionando pero su flujo de ida y vuelta se rompió. No es CRIT/ALTA: ningún dato se pierde ni el borrado se ejecuta sin confirmación. Corrección propuesta (1 línea): para `REAUTHENTICATED` aterrizar en `/cuenta?tab=seguridad` (constante propia, p. ej. `ACCOUNT_SECURITY_PATH`), y la prueba 009 debe pasar a esperar `/\/cuenta\?tab=seguridad$/` sin el clic manual. Requiere revalidación corta (cambia código y una prueba). Escala a `/morpheus` -> `/keymaker`, no bloquea T2375 si Neo acepta la corrección posterior.
- **BAJA-1 (proceso) c3f8ff7 mezcló logs ajenos** (ver (d)). Sin acción de código; recomendar commits solo de la tarea y logs aparte.
- **BAJA-2 deuda del simulador de Google sin alcance operativo.** La deuda sigue «preexistente», pero obliga a correr 009/008 con un entorno distinto al resto de e2e del bloque (sin `PHONE_HMAC_KEY`); la evidencia de T2374 lo anota pero el comando exacto no queda escrito por spec. Se sugiere dejarlo en `deuda-016-e2e-env-ci.md` o corregir `startGoogleSim` antes del PR de 017.
- **INFO-1** t1831 y notification-preferences-016 ajustados por forma (D-G1, H-17-G4, orden de paneles); sin relajación.
- **INFO-2** El stack del vitest imprime un aviso de React/Router (`LinkWithRef`) en un test de LoginPage; preexistente, no falla y no pertenece al bloque.
- **INFO-3** H-17-G4: las dos clases de enlace legal (44 px pie, 48 px panel) siguen divergentes por diseño; el pie sigue en la deuda táctil a T2390.

## Pendiente humano (Neo, Nivel 2)
Marcar [x] T2370..T2375 solo tras decidir MEDIA-1 (corrección ahora, 1 línea + revalidación corta, o diferir a pulido final). Visto manual móvil de la lista vertical (D-G3) y del orden de los paneles. `/morpheus` ejecuta `gh-project-sync.mjs sync` tras las marcas. Bloque H no se inicia sin ellas.

## Revalidación corta MEDIA-1 (commit 72d1864) — 2026-12-01

**Veredicto MEDIA-1: CUMPLE.**

- `google-auth.routes.ts`: nueva constante `ACCOUNT_SECURITY_PATH = '/cuenta?tab=seguridad'`; solo la rama `result.kind === 'REAUTHENTICATED'` la usa (:92). `ACCOUNT_PATH`, `ACCOUNT_STATUS` (PENDING/REJECTED), vinculación (REQ-VIN8-004), login y elige-usuario quedan intactos (diff de 4 líneas, 1 sola sustitución).
- `eliminar-cuenta-google-009.spec.ts`: se elimina el clic manual en «Seguridad y sesión» y la aserción pasa a `/\/cuenta\?tab=seguridad$/`; el test ya verifica el flujo real y no se adapta al defecto.
- Gates: `npx tsc --noEmit` 0; `verify-oracles.sh` 876 archivos / 0 débiles CUMPLE (pureza 0); `verify-traceability.sh --feature 017` CUMPLE; vitest dirigido (9 suites google/008/009 + t2371) 145/145; e2e `eliminar-cuenta-google-009` + `google-vincular-008` 7/7 con `env -u PHONE_HMAC_KEY ARGOS_PUBLIC_BASE_URL=https://argos.example.test E2E_API_PORT=3187 E2E_WEB_PORT=5187`. `test:gate` no ejecutado (CLAUDE.md §7).
- **BAJA-2: documentada** (acta + `claude/deuda-017-pulido.md` § DEUDA-017-INFRA-T2374). Comando exacto de corrida, dejado aquí como referencia: `env -u PHONE_HMAC_KEY ARGOS_PUBLIC_BASE_URL=https://argos.example.test E2E_API_PORT=<p> E2E_WEB_PORT=<p> npx playwright test tests/e2e/visual/eliminar-cuenta-google-009.spec.ts tests/e2e/visual/google-vincular-008.spec.ts`. Sigue abierta como deuda (corregir `startGoogleSim` antes del PR de 017); no bloquea.
- Sin hallazgos nuevos. No se marca [x] ni se hace push; las marcas T2370..T2375 quedan para Neo/Morpheus según el acta.
