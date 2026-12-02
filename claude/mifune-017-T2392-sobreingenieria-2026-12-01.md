# Mifune · T2392 [GOV] · Revisión de sobreingeniería y deuda (Feature 017)

- **Fecha**: 2026-12-01
- **Rama**: `017-pulido-post-pruebas-reales`
- **Alcance**: cambios de código de la feature desde `3e011b0` (inicio del Bloque A2, `docs(017): spec, plan, tasks ... bloque A2 en DRAFT`) hasta HEAD `23b2a83`. 170 commits; 130 ficheros de `src/` alterados (+10.953 / −623) y 65 ficheros de prueba nuevos.
- **Modo**: solo lectura. No se han editado `src/`, `tests/` ni contratos. No se ha marcado ninguna tarea. No hay `git push`.
- **Contratos**: ninguna propuesta de este documento toca contratos LOCKED (`scene-limits.schema.json`, `scene-limits.openapi.yaml`, catálogo de errores, `constitution.md`).

## Filtro aplicado

Pregunta de `/mifune` para cada pieza: ¿es la forma más simple que cumple el 100 % de la spec? Un hallazgo se clasifica así:

- **SIMPLIFICAR**: la pieza es necesaria, pero tiene código sobrante, exports sobrantes o una forma más directa.
- **ELIMINAR**: código sin uso de producción, alias o copia que no aporta.
- **MANTENER**: la pieza responde a un requisito explícito (REQ/AD) y no tiene una forma más simple que lo cumpla.

## Veredicto

**¿Algún hallazgo requiere cambio antes de T2393? NO.**

Ningún hallazgo es bloqueante para el cierre. T2393 corre la suite completa y, con la regla de Neo (`CLAUDE.md` §7), no admite rondas de auditoría por hallazgos BAJA o INFO. Los cambios recomendados son de código muerto o de duplicación, sin impacto en contratos. Pueden hacerse antes de T2393 si Neo lo prefiere, o registrarse como deuda posterior al cierre.

## Hallazgos principales

### H-1 · `decideGenerationBlock` es una copia paralela que solo usan las pruebas · ELIMINAR

- **Dónde**: `src/domain/scene/scene-limits.ts:152`, con `GenerationBlock`, `GenerationBlockInput` y su orden de bloqueo.
- **Hecho verificado**: no hay ningún import de producción. Solo lo llaman `tests/unit/t2403-scene-limits-dominio-017.spec.ts` y `tests/unit/t2445-techo-unico-sin-tope-017.spec.ts`.
- **La lógica real de producción** está en `src/application/use-cases/scene-use-cases.ts` (líneas 166, 180 y 529, con `evaluateUserAttemptLimits`, `userQuotaWindow` e `isSpendCapReached`). Esa ruta la cubre `tests/unit/t2404-generacion-limites-a2-017.spec.ts`.
- **Riesgo**: dos implementaciones del mismo orden (REQ-BUG17-010, AD-17-13). Si una cambia, las pruebas de la otra siguen en verde y no detectan la deriva.
- **Propuesta KISS**: eliminar la función y sus casos de `t2403` y `t2445` que dependen de ella. El orden del caso de uso queda cubierto por `t2404`. Alternativa si se quiere mantener la función: que `scene-use-cases.ts` la llame, y así hay una sola fuente de verdad.
- **Impacto en contratos**: ninguno. Es interno al dominio; no cambia ningún código de error ni respuesta HTTP.

### H-2 · Copia del estado de pestañas para `/admin` · SIMPLIFICAR

- **Dónde**: `src/presentation/admin/admin-url-tab-state.ts` (206 líneas), copia recortada de `src/presentation/web/use-url-tab-state.ts` (335 líneas). La paridad se vigila con `tests/unit/t2322-paridad-url-tab-admin-017.spec.ts`.
- **Motivo declarado**: el portal no puede importar de `web/` (reglas `t1235` A10, A16 y A17). Es una restricción real, no un capricho.
- **Problema**: dos módulos que deben cambiar a la vez. La propia cabecera lo dice: «ante un cambio de regla hay que tocar los dos». Una prueba de paridad solo es necesaria porque existe la copia.
- **Propuesta KISS**: mover el núcleo puro (`parseTabState`, `buildTabUrl`, `createUrlTabController`) a un módulo neutro, fuera de `web/` y de `admin/`, importable desde ambos. Después, eliminar la copia y la prueba de paridad. Requiere que `/architect` confirme que la regla `t1235` admite un módulo compartido neutro. No es bloqueante.
- **Impacto en contratos**: ninguno. Es presentación pura. La regla de URL (`?tab=`, `?sub=`, EDGE-017-001) no cambia.

### H-3 · Aritmética de fechas civiles copiada en tres sitios · SIMPLIFICAR

- **Dónde**:
  - `src/presentation/web/care-view.ts` (líneas 220–235): `civilFromDays` y `daysFromCivil`, ya existentes. Su cabecera cita REQ-UI-002 («la UI no mide tiempo»).
  - `src/presentation/web/care-history.ts` (líneas 40–58): copia privada de esas dos funciones.
  - `src/presentation/web/care-history.ts` (líneas 62–73): `toBogotaCivilDate`, que añade el desfase de Bogotá sobre la misma aritmética.
- **Dominio existente**: `src/domain/shared/date-utils.ts` ya exporta `toEpochDays`, `diffInCalendarDays` e `isoTimestampToEpochMs`. El dominio ya resuelve esto, pero `care-history.ts` no lo usa.
- **Propuesta KISS**: exportar `civilFromDays` y `daysFromCivil` desde un único módulo, y que `care-view.ts` y `care-history.ts` las importen.
- **Nota sobre la cita**: el comentario de `care-view.ts` atribuye a REQ-UI-002 la regla «la UI no mide tiempo». El REQ-UI-002 de `specs/001-pet-health-tracker/spec.md:206` trata de vistas históricas y gráfico de peso, y no contiene esa regla. La regla es una convención local que el código cita con el ID equivocado. Conviene corregir la cita al unificar. Si se quiere que la UI use `domain/shared/date-utils.ts`, hace falta que Neo o `/architect` fijen esa norma; hoy no está escrita en ningún requisito.
- **Impacto en contratos**: ninguno. Función pura; `toBogotaCivilDate` mantiene su salida.

### H-4 · Alias y exports sin uso externo · ELIMINAR / desexportar

Verificado con búsqueda en `src/` y `tests/`. Son símbolos que solo se usan dentro de su propio fichero, o que no se usan en ninguna parte.

| Símbolo | Fichero | Estado | Acción |
|---|---|---|---|
| `countrySelectLabelOf` | `country-search.ts:82` | Alias de `countrySelectLabel`; lo usa `CountrySelect.tsx` | ELIMINAR el alias, usar `countrySelectLabel` |
| `toBogotaCivilDate`, `HISTORY_LOG_PAGE_SIZE`, `HistoryStatus` | `care-history.ts` | Solo uso interno | Quitar `export` |
| `effectiveSceneLimit`, `sceneLimitsEtag` | `scene-limits-use-cases.ts` | Solo uso interno | Quitar `export` |
| `currentSceneQuotaWindows` | `scene-email-quota-support.ts` | Solo uso interno | Quitar `export` |
| `decideGenerationBlock`, `USER_ATTEMPT_WINDOW_SECONDS` | `scene-limits.ts` | Ver H-1 | Ver H-1 |
| `LIM_DECIMALS`, `LIM_EDITED_SEED`, `limErrRange`, `ImagesFitView`, `LIMIT_KEYS` | `scene-limits-view.ts` | Solo uso interno | Quitar `export` |
| `SCENE_QUOTA_SECRET_PATTERN` | `hmac-scene-quota-key.adapter.ts` | Solo uso interno | Quitar `export` |
| `SCENE_QUOTA_MAIL_PREFIX`, `SCENE_QUOTA_USER_PREFIX` | `scene-quota-key.ts` | Solo uso interno | Quitar `export` |
| `EMPTY_TIME`, `TIME_HELP`, `COUNTRY_SELECT_EMPTY`, `OTHER_COUNTRY_ITEM` | varios | Solo uso interno o sin uso | Quitar `export` |
| `uploadRowText` | `UploadList.tsx` | Solo uso interno | Quitar `export` |
| `waitSpan`, `sceneBlockBody`, `calendarRenewalText`, `rollingRenewalText`, `SCENE_BLOCK_CODES` | `scene-allowances-view.ts` | Solo uso interno o solo pruebas | Quitar `export` o retirar la prueba |

Son unas 25 exportaciones. Sumadas al alias, esto infla la superficie de cada módulo sin aportar nada. El cambio es mecánico y no altera comportamiento. Se puede hacer en el cierre o después.

### H-5 · Tipos de la pantalla de límites y panel de `/admin` · MANTENER

- `SceneLimitsPanel.tsx` (524 líneas), con `CapConfirmation` (líneas 97–110) y `LimitBlock`/`LimitCard`.
- `CapConfirmation` responde a AD-17-40 (confirmación al superar 5 USD, decisión U firmada por Neo). `LIMIT_BLOCKS` responde a REQ-ADM17-001 (cuatro bloques de Parámetros). No hay una forma más simple que cumpla esos requisitos.
- Observación de deuda, no bloqueante: el umbral de 5 USD (`LIM_CAP_CONFIRM_FROM_MICRO_USD`) vive en la vista. Es correcto mientras la regla siga en la UI.

### H-6 · Capa de cuota de correo con HMAC · MANTENER

- Piezas: puerto `scene-quota-key.port.ts` (10 líneas), `domain/scene/scene-quota-key.ts` (32), adaptador `hmac-scene-quota-key.adapter.ts` (29), puerto `scene-email-quota.port.ts` (27), tres persistencias (memoria, PostgreSQL y SQLite) y `scene-email-quota-support.ts` (39).
- Parece mucha capa, pero el HMAC del correo evita guardar el correo en claro en la tabla de cuota. Es un requisito de privacidad (`rama`). El puerto y el adaptador siguen el patrón hexagonal del proyecto. No hay simplificación que conserve la privacidad. MANTENER.

### H-7 · Subida múltiple del álbum: `upload-queue.ts` (351 líneas) · MANTENER, sin ampliar

- Cola con concurrencia 2, lote máximo 20, reintentos con retroceso 2/4/8 s, clasificación de errores y un planificador inyectable. Responde a T2353 (cola, lista y reintentos, REQ de Bloque E).
- Es el módulo web nuevo más grande. El planificador inyectable es lo que permite probarlo sin temporizadores reales. No simplificar en esta fase; no añadir más estados.

### H-8 · Visor de imagen: reductor y seis superficies · MANTENER

- `image-lightbox.ts` (146 líneas) es un reductor puro, con `LIGHTBOX_SURFACES` (seis superficies) y funciones de etiqueta y de alternativa de texto. Las funciones se usan en 3 a 11 sitios.
- Mantener. No añadir superficies sin justificarlas.

### H-9 · Selector de país: cuatro módulos para un combobox · MANTENER, con SIMPLIFICAR opcional

- Piezas: `phone-countries.ts` (dataset, 59 líneas, nuevo), `country-search.ts` (82, nuevo), `country-select-state.ts` (69, reductor, nuevo) y `components/CountrySelect.tsx` (158, nuevo), más `phone-e164.ts` (preexistente) que ahora deriva `PHONE_COUNTRIES` del dataset nuevo.
- REQ-UXC17-002 exige un único selector reutilizable con catálogo completo. REQ-UXC17-004 exige accesibilidad de combobox y navegación por teclado. El reductor puro es lo que hace probable esa conformidad. MANTENER los cuatro.
- **Opcional (SIMPLIFICAR)**: `country-search.ts` ordena por cuatro niveles de relevancia más dígitos y prioridad de frecuentes. REQ-UXC17-004 pide búsqueda tolerante a tildes, no ranking. Si `/sati` no exige el orden por relevancia, basta con coincidencia por prefijo y por contenido. Confirmar en EDGE-017-007 antes de tocarlo.

### H-10 · Hora del síntoma: `TimeField` y `time-segments.ts` · SIMPLIFICAR (evaluar)

- Un campo de hora segmentado en horas y minutos, con parser de pegado, con una prueba por pieza. Hay un `<input type="time">` nativo que cubriría parte del caso.
- Antes de cambiarlo hay que revisar el acta de `/sati` del Bloque D (`T2340`). Si el diseño exige segmentos de 48 px como en `DateField` (REQ-FRM-002), se mantiene. Si no lo exige, el campo nativo sustituye a `time-segments.ts` y a parte de `TimeField.tsx`. Decisión de diseño, no bloqueante.

### H-11 · Otros módulos revisados · MANTENER

- `tipi-pets.ts`, `TipiPetsSelector.tsx`, `CarePurpose.tsx` (tres audiencias, REQ-UXC17-001), `household-pet-ids.ts` (límite de 20 mascotas, dos consumidores), `scene-allowances-use-case.ts` y `SceneAllowancesPanel.tsx` (43 líneas, un consumidor).
- `use-url-tab-state.ts` mezcla el estado de pestañas con el filtro de mascotas (`parsePetFilter`, `buildPetFilterUrl`, `writePetFilter`), que es un parámetro distinto (`?mascotas=`). Observación de organización, no bloqueante: moverlo a `tipi-pets.ts` separaría responsabilidades.

## Deuda técnica nueva

| ID propuesto | Descripción | Clasificación | Bloquea T2393 |
|---|---|---|---|
| DEUDA-017-DUP-ORDEN-BLOQUEO | Orden de bloqueo duplicado entre dominio (muerto) y caso de uso (H-1) | Código muerto, riesgo de deriva | NO |
| DEUDA-017-DUP-PESTANAS-ADMIN | Copia de `use-url-tab-state` para `/admin` y prueba de paridad (H-2) | Duplicación por límite de portal | NO |
| DEUDA-017-DUP-CIVIL | Aritmética civil copiada en `care-history.ts` (H-3) | Duplicación | NO |
| DEUDA-017-EXPORTS-INTERNOS | Unas 25 exportaciones sin uso externo (H-4) | Higiene | NO |
| DEUDA-017-PAIS-RANKING | Ranking de búsqueda de país más complejo de lo que exige la spec (H-9, opcional) | Simplificación | NO |
| DEUDA-017-HORA-SEGMENTOS | Campo de hora segmentado frente a `input type=time` nativo (H-10, a evaluar con `/sati`) | Decisión de diseño | NO |

## Propuesta de orden para `/keymaker`, si Neo lo decide

1. H-1: eliminar `decideGenerationBlock` y ajustar `t2403` y `t2445`. Tiene la prueba más clara, porque `t2404` ya cubre el orden de producción.
2. H-4: quitar exportaciones sin uso y el alias `countrySelectLabelOf`.
3. H-3: una sola fuente para la aritmética civil. Antes, confirmar REQ-UI-002.
4. H-2: núcleo de pestañas compartido. Requiere `/architect` para la regla `t1235`. Puede ir después del cierre.

Gates de etapa 1 para cualquiera de estos cambios: `npx tsc --noEmit`, `vitest` dirigido, `scripts/verify-oracles.sh` y `scripts/verify-traceability.sh --feature 017`. La suite completa queda para T2393.

## Verificación

- Búsquedas de referencias con scripts en `src/` y `tests/`, y recuentos de ocurrencias dentro de cada fichero.
- Lectura de cabeceras de `care-history.ts`, `care-view.ts`, `admin-url-tab-state.ts`, `use-url-tab-state.ts`, `country-search.ts`, `country-select-state.ts`, `scene-limits-view.ts` y `SceneLimitsPanel.tsx`.
- Ninguna ejecución de pruebas: el mandato es solo lectura y la suite completa es de T2393.
- REQ-UI-002 leído en `specs/001-pet-health-tracker/spec.md:206`: no contiene la regla «sin Date» que cita el código (ver nota en H-3).
- No se ha leído el acta de `/sati` del Bloque D (`T2340`). La conclusión de H-10 queda condicionada a leerla.

## Lecciones (para `claude/entorno-y-lecciones.md`, según T2392)

- Una función de dominio que solo usan pruebas es una copia de la regla de producción. Hay que buscar la llamada de producción antes de dar una prueba por válida.
- Una copia forzada por un límite de portal necesita un módulo neutro, no una prueba de paridad.
