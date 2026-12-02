# Enmiendas propuestas por el bloque A2 (Caso B) — pendientes de Neo

**TO: Neo (Andrés Vallejo — Level 2)** · Estado: **`RESUELTO POR NEO` (Logos, 2026-11-30)**: `Q17-A2-01..08` decididas, `C-1..C-8` aprobadas como propuesta y las enmiendas de 006/009 (`E-006-02..04`, `E-009-01..02`) quedan **`DRAFT` para firma posterior de Neo**; `C-9`/Enmienda 009-D **DESCARTADA** (no se firma ni se aplica). Texto original conservado abajo como registro (` `/architect` no edita contratos `LOCKED` de 006/009 ni la constitución). Origen: directiva de Neo 2026-11-30 (bloque A2) y su actualización (límites individuales por usuario). IDs: `AD-17-09..AD-17-20`, `REQ-BUG17-004..013`.

## Decisiones de Neo (resueltas; la tercera columna conserva el defecto original solo como registro)

| ID | Decisión de Neo |
|---|---|
| `Q17-A2-01` | **Cupo global inicial 80** (80 × 0,045 = 3,60 USD ≤ techo 5 USD); regla de guardado `cupo × costo(modelo activo) ≤ techo` |
| `Q17-A2-02` | **Enmienda 009-D NO se firma ni se aplica**; techo absoluto de código **5 000 000 µUSD** (`AD-17-17`, `AD-17-21`); el techo editable se acota por ese absoluto (sustituye «solo puede bajar de 5 USD») |
| `Q17-A2-03` | **APROBADA** migración aditiva `provider_cost_micro_usd` (SQLite `0048`, PostgreSQL `0044`) → `T2413` |
| `Q17-A2-04` | **APROBADA** cuota por usuario que genera (OWNER), sin migrar consumo previo |
| `Q17-A2-05` | **APROBADO** mostrar el conteo del cupo global; nunca USD ni costos |
| `Q17-A2-06` | **APROBADO** rechazo de cambio de modelo activo si `cupo × costo > techo` |
| `Q17-A2-07` | **A**: cinco códigos nuevos; exención de catálogo levantada **solo para A2** (`AD-17-22`) |
| `Q17-A2-08` | Sin cambio (diagnóstico `diegov96` cancelado) |
| `E-006-01` | Restauración de `scene.schema.json` a 1.3.0 confirmada (hecha en `ba8e812`) |

### Registro original (propuesta y defectos; superado por la tabla anterior)

| ID | Decisión | Defecto aplicado por el bloque |
|---|---|---|
| `Q17-A2-01` | **Valores iniciales incompatibles con tu regla de guardado.** 250 imágenes × 45 000 µUSD (modelo `gemini-2.5-flash-image`) = 11,25 USD > 5 USD; con `gemini-3.1-flash-image` (75 000 µUSD) = 18,75 USD. Con techo 5 USD caben 111 y 66 imágenes. Opciones: **A** techo 5, cupo inicial 111 (= `floor(5 / costo activo)`); **B** techo 12 USD (exige Enmienda 009-D); **C** cupo 250 y costo ≤ 0,02 USD (contradice la fuente oficial del Anexo A). | **A** (la semilla vive en una constante única `SCENE_LIMITS_SEED`; cambiarla es una línea). Las filas ya existentes en BD **no** se sobrescriben. |
| `Q17-A2-02` | **Enmienda constitucional 009-D** (ver abajo): el techo mensual y el costo por imagen dejan de ser constantes de la constitución. | Hasta tu firma: **techo absoluto de código = 5 000 000 µUSD** (el techo editable solo puede bajar) y el costo editable no puede ser menor que 1 µUSD, con aviso visible si queda por debajo de la referencia del Anexo A. |
| `Q17-A2-03` | **Migración aditiva** `provider_cost_micro_usd INTEGER NULL` en `scene_attempts` (SQLite `0048`, PostgreSQL `0044`; es de Nivel 2, precedente `D9-22`). | Sin tu firma no se implementa `T2413`. Alternativa sin DDL: **no existe** (el gasto por intento exige guardar el costo vigente de cada llamada). |
| `Q17-A2-04` | Unidad de la cuota propia: tu actualización la fija **por usuario** (cada usuario con su contador). Se entiende el usuario que **genera** (rol `OWNER` de la escena: titular o co-propietario `ACTIVE`). Cambia `REQ-ESC6-011` (hoy por hogar). | Por usuario que genera; el consumo previo por hogar/propietario (`home_scenes.consumed_generations`, `scene_quota_carry`) **no** se migra (cada usuario arranca con su cupo completo en la primera ventana tras el despliegue). Dime si quieres un paso de datos. |
| `Q17-A2-05` | Mostrar al usuario el **conteo** del cupo global de la plataforma (decisión 10: «cuántas quedan de cada tipo»). Contradice `D9-28` (4) («sin cifras de cuota global ni de costo»). Nunca se muestran USD ni costos. | Se muestra el conteo de imágenes del cupo global y su renovación; sin USD. |
| `Q17-A2-06` | Un cambio del **modelo activo** también se rechaza si `cupo × costo(modelo nuevo) > techo` (tu regla nombra cupo, techo y costo; sin esto el modelo sería una vía para saltarla). | Se aplica a `scene.provider_model` (en `009`) y a los tres valores. |
| `Q17-A2-07` | Mensajes por causa del antiabuso (cooldown, fallos, cerrados, actor): **A** cinco códigos nuevos (`ERR-SCENE-SPEND-CAP-REACHED` 409 y cuatro 429) en `contracts/errors/error-catalog.json`, que levanta la exención de catálogo propio **solo para A2** y enmienda `REQ-ESC6-034`/`SC-ESC6-072`/`SC-ESC6-078` de 006 (hoy `429 ERR-RATE-LIMITED` único); **B** mantener `ERR-RATE-LIMITED` y discriminar con la cabecera `X-Argos-Limit-Kind` (sin catálogo propio, pero igual exige un código nuevo para el techo USD). | **A** (más claro y verificable; en B se retira el catálogo). |
| `Q17-A2-08` | `Q17-06`/diagnóstico de `diegov96`: sigue **cancelado**; ningún paso de datos en producción. | Sin cambio. |

## Contradicciones con textos firmados (para ratificar)

| # | Texto vigente | Contradicción con la directiva | Propuesta |
|---|---|---|---|
| C-1 | `EDGE-009-036` (009, `D9-21` = A corregida): `gastoAcumulado + max(0, cupo − usadas) × costo ≤ 5 USD`; costo en `app-config.ts`; techo derivado `floor(5 / costoMínimo)` | Regla nueva: `cupo × costo del modelo activo ≤ techo` (techo y costo en BD); sin techo derivado de la tabla | Sustituir. La parte «gasto acumulado» sigue como **bloqueo en generación** (orden 1). `SC-009-051` y `SC-009-053` quedan vigentes solo en lo que no choque (par sin costo no seleccionable) |
| C-2 | `EDGE-009-045`/`D9-22`: cada intento guarda modelo y ubicación | Añade el **costo vigente** por intento | Columna aditiva (`Q17-A2-03`); intentos previos sin costo se leen con la referencia del Anexo A de su modelo (sin relleno retroactivo) |
| C-3 | `REQ-CFG9-008`/`D12 = A`: límites de intentos, cuota por propietario, cooldown y mascotas **siguen en código**; `REQ-CFG9-001` catálogo de 6 claves | Ahora son editables (11 claves) | Enmienda de 009: catálogo ampliado; en 017 viven en un endpoint propio (`scene-limits.openapi.yaml`); `scene.global_quota_max` conserva su fila pero ambas vías usan **una sola función** de la regla |
| C-4 | `REQ-ESC6-011`, `INV-ESC6-004`, `EDGE-ESC6-031/033` (006): cuota **por hogar**, ventana mensual, máximo fijado en T1 | Cuota **por usuario**, con período configurable (`DAY`/`WEEK`/`MONTH`) | Enmienda de 006: unidad = usuario; `EDGE-ESC6-031` se conserva (ventana y máximo fijados en T1); `EDGE-ESC6-033` (arrastre al recrear hogar) deja de aplicar a la cuota por usuario |
| C-5 | `REQ-ESC6-034`, `SC-ESC6-072`, `SC-ESC6-078`: 3 fallos/escena, 12 intentos/actor, 20 cerrados; `429 ERR-RATE-LIMITED` único | Valores iniciales 10, 15, 20; contadores **por usuario**; códigos por causa | Enmienda de 006 (valores, alcance y códigos); `D9-31` (reinicio de límites) se conserva y pasa a actuar sobre contadores por usuario |
| C-6 | `D9-28` (4): sin cifras de cuota global ni de costo al usuario | Decisión 10 (`Q17-A2-05`) | Conteo sí, USD y costo no |
| C-7 | `scene.schema.json` 006 `SceneQuota.window` patrón `^\d{4}-\d{2}$` y `ERR-SCENE-QUOTA-EXCEEDED` «podrás generar otra el día 1» | Período `DAY`/`WEEK` | Enmienda de 006: patrón ampliado a `YYYY-MM`, `YYYY-MM-DD`, `YYYY-Www` y texto «cuando se renueve tu cuota»; el portal usa `getSceneAllowances` |
| C-8 | `scene.schema.json` 006 **1.4.0 DRAFT** (`limitedByGlobal`, `remaining = min(hogar, global)`) y `ADR-017-04` | Orden de Neo: revertir, no firmar | `T2411` restaura 1.3.0 desde el commit previo a `5d03617` (hunk del esquema) y regenera por script; esta retirada la **ordena la directiva de Neo** (DRAFT propio de 017) |
| C-9 | Constitución Principio VI (Enmiendas 009-B/009-C): tope de 5 USD «no se amplía»; Anexo A y regla de lectura 3: cambiar una celda exige Nivel 2; (f) techo derivado `floor(5 000 000 / costeMin)` | Techo y costo editables desde `/admin`; techo derivado desaparece | **Enmienda 009-D** (abajo) |

## Enmienda constitucional 009-D — **DESCARTADA por Neo (`Q17-A2-02`); NO se aplica; la constitución no cambia** (registro histórico)

1. **Principio VI**: el tope mensual deja de ser la constante `5_000_000` µUSD y pasa a ser el parámetro `scene.monthly_cap_micro_usd` (valor inicial `5_000_000`), acotado por un **techo absoluto de código** (`SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD`, hoy `5_000_000`; subirlo es Nivel 2). La garantía de gasto se aplica con el gasto acumulado del mes **medido de los costos registrados por intento**.
2. **Anexo A**: pasa a ser el **registro de fuentes oficiales y valores semilla/referencia** (URL, fecha de consulta, estado del modelo). El valor **operativo** del costo por imagen de cada modelo de la lista cerrada vive en BD (`scene.cost_micro_usd.<modelo>`), es editable por el administrador y lo usa la plataforma para calcular gasto; `/admin` muestra la referencia del Anexo A y avisa si el valor queda por debajo. La lista cerrada de modelos y los pares seleccionables no cambian (añadir o quitar un modelo sigue siendo Nivel 2).
3. **Condiciones (e) y (f) de 009-B**: se sustituyen por la regla de guardado `cupo global × costo del modelo activo ≤ techo` y por el bloqueo de generación por gasto acumulado; desaparece el techo derivado `floor(5 000 000 / costeMin)`.
4. **Regla de lectura 3 del Anexo A**: «cambio de una celda requiere Nivel 2» se limita a la **referencia** del Anexo; el valor operativo lo gobierna el administrador con auditoría (sin valores en el registro, `REQ-ADM9-004`).
5. `Q17-A2-02` define si, hasta que firmes, el techo editable queda acotado a 5 USD (defecto) o con otro absoluto.

## Enmiendas de contratos (Caso B) — `E-006-01` hecha; `E-006-02..04` y `E-009-01..02` en `DRAFT` para firma posterior de Neo (`T2409`)

- **E-006-01** (`scene.schema.json`): retirar 1.4.0 DRAFT y restaurar 1.3.0 (`C-8`). Ordenada por Neo.
- **E-006-02** (`scene.schema.json`, `SceneQuota`): `window` con los tres formatos de período; semántica de `remaining` = restante del **usuario** (`C-4`, `C-7`). MINOR, nueva versión DRAFT.
- **E-006-03** (`error-catalog.json` 006): `ERR-SCENE-QUOTA-EXCEEDED` sin «el día 1» (`C-7`); `REQ-ESC6-034` con cinco causas y sus códigos (`Q17-A2-07` = A).
- **E-006-04** (`home-scene.openapi.yaml`): en el POST de generación, los 409/429 por causa (códigos de `errors/error-catalog.json` de 017).
- **E-009-01** (`admin.openapi.yaml`): `scene.global_quota_max` delega en la misma función de la regla; consolidar en el catálogo de 017.
- **E-009-02** (`spec.md` 009): `EDGE-009-036` y `EDGE-009-045` anotadas «sustituida por 017/A2» (`C-1`, `C-2`).

## Textos DRAFT de E-006-02..04 y E-009-01..02 (`T2409`, redactados por `/architect` 2026-12-01) — **FIRMA PENDIENTE DE NEO (Nivel 2)**

Estado de todas: **`DRAFT` (versión nueva)**; ningún archivo `LOCKED` de 006 ni 009 se modifica ni se firma aquí. Al firmar Neo, un paso posterior aplica cada texto como versión nueva del artefacto indicado (y, si toca contratos, `bash scripts/compile-contracts.sh --feature 017`; `src/generated/` nunca a mano). Origen de cada decisión: `C-1`, `C-2`, `C-4`, `C-7`, `Q17-A2-07`, `AD-17-24`, `AD-17-32`.

- **E-006-02 — `006/contracts/schemas/scene.schema.json` 1.3.0 -> 1.4.0 MINOR `DRAFT` (`SceneQuota`)**: (a) `window` deja de ser solo `^\d{4}-\d{2}$` y admite los tres formatos de período configurable: `YYYY-MM` (`MONTH`), `YYYY-Www` (`WEEK`) y `YYYY-MM-DD` (`DAY`), con la descripción «ventana de la cuota propia en `APP_TIMEZONE`, derivada de `scene.user_quota.period` (`REQ-BUG17-008`)»; (b) `max` pasa a describirse como «máximo de generaciones **del usuario** en el período vigente» (clave `scene.user_quota.max` 1..50, ya no `ARGOS_SCENE_QUOTA_MAX`, retirada por `AD-17-31`); (c) `remaining` = restante **del usuario** (no del hogar; `C-4`, `C-7`), 0..50; (d) sin campos nuevos ni `limitedByGlobal` (`REQ-BUG17-013`). Compatibilidad: ensancha, no rompe a los consumidores que ya leen `YYYY-MM`.
- **E-006-03 — `006/contracts/errors/error-catalog.json` `DRAFT`**: `ERR-SCENE-QUOTA-EXCEEDED.detailTemplate` = «Alcanzaste el máximo de imágenes de tu cuota. Conservamos la última imagen y podrás generar otra cuando se renueve.» (sin «este mes» ni «el día 1»; `C-7`, `AD-17-24`); y `REQ-ESC6-034` redactada con las **cinco causas** y sus códigos: `ERR-SCENE-SPEND-CAP-REACHED` (409), `ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED` (409), `ERR-SCENE-QUOTA-EXCEEDED` (409), `ERR-SCENE-COOLDOWN-ACTIVE`/`ERR-SCENE-FAILED-LIMIT`/`ERR-SCENE-CLOSED-LIMIT`/`ERR-SCENE-ACTOR-LIMIT` (429 con `Retry-After`) en el orden techo -> cupo global -> cuota propia -> antiabuso (`Q17-A2-07` = A). Los códigos nuevos viven en `017/contracts/errors/error-catalog.json`; 006 solo los referencia. Nota: la interfaz compone su texto y no muestra `detail` (`AD-17-02`, `AD-17-28`).
- **E-006-04 — `006/contracts/openapi/home-scene.openapi.yaml` `DRAFT`**: en la respuesta de error del POST de generación (hogar y propietario) se listan por causa los 409 y 429 anteriores con `Retry-After` en los 429 y la leyenda «la persona nunca ve el código HTTP: el traductor único compone el texto por causa con fecha o ventana» (`AD-17-28`); sin cambio de esquemas de petición/respuesta de éxito.
- **E-009-01 — `009/contracts/openapi/admin.openapi.yaml` `DRAFT`**: la descripción del parámetro `scene.global_quota_max` de `/api/admin/parameters` pasa a: «rango sintáctico 1..5 000 000; el máximo guardable lo fija la regla `cupo x costo del modelo activo <= techo efectivo` (`evaluateSceneSaveRule`, costos y techo de BD), la **misma función** que la sección de límites de escenas (`AD-17-14`, `AD-17-32`); rechazo `422 ERR-ADMIN-SCENE-COST-CAP-EXCEEDED` sin escribir ni auditar». Se retira del texto el techo derivado `floor(5 000 000 / costeMin)` y la referencia a la tabla fija del Anexo A como regla de guardado. La edición del cupo en la interfaz de `/admin` se hace solo en la sección de límites de escenas (el editor heredado se retira, `AD-17-32`); la ruta 009 se conserva como API. Consolidación en el catálogo de 017 como referencia, sin duplicar claves.
- **E-009-02 — `009/spec.md` `DRAFT`**: anotar `EDGE-009-036` y `EDGE-009-045` con «**sustituida por 017/A2**» (`C-1`: la regla de guardado `cupo x costo <= techo` con valores de BD sustituye al cálculo con tabla fija y techo derivado; `C-2`: el intento guarda además el costo vigente, `provider_cost_micro_usd`); el bloqueo de generación por gasto acumulado se conserva (`AD-17-13`). Sin borrar el texto histórico.

## Ajuste del Architect tras acta `/sati` T2402 (2026-11-30, `AD-17-24`, H-17-A2-01..05)

- **H-17-A2-01 (resuelto en 017)**: `detailTemplate` de los 5 códigos A2 reescritos (periodo configurable, ámbito por usuario, sin USD/«presupuesto»). El texto de `ERR-SCENE-QUOTA-EXCEEDED` de 006 («este mes… el día 1») **no se toca**: queda cubierto por **`E-006-03` (DRAFT)** con el texto propuesto «Alcanzaste el máximo de imágenes de tu cuota. Conservamos la última imagen y podrás generar otra cuando se renueve.» La interfaz ignora `detail` y compone su texto (`AD-17-02`), así que la discrepancia no llega al usuario mientras `E-006-03` espera firma.
- **H-17-A2-02 / 03 / 04 / 05**: aplicados en `scene-limits.schema.json` y `spec.md` (`REQ-BUG17-011`); no requieren enmienda de 006/009 (H-17-A2-05 es una anotación sobre la regla de 009, ya cubierta por `E-009-02`).

## Q17-A2-09 — Techo absoluto configurable desde `/admin` (nota de Neo, 2026-11-30) — **RESUELTA: Neo (Nivel 2, Logos 2026-11-30) = opción (a); `AD-17-27` VIGENTE; sin Enmienda 009-D**

**TO: Neo (Andrés Vallejo — Level 2)** · **DECISIÓN DE NEO: (a)** (tope constitucional de 5 USD intacto; absoluto solo hacia abajo 1..5 000 000; roja 4 = (a): 009 intacto, la regla solo por la ruta de A2). Texto histórico de la propuesta: `DRAFT` sin aplicar. Ningún agente firma enmiendas; el contrato `scene-limits.schema.json` y el código **no se tocan** hasta tu decisión (cambiar el catálogo regenera `src/generated`).

### 1. Qué se configura (recomendación del Architect)
Clave nueva **`scene.monthly_cap_absolute_micro_usd`** («techo absoluto operativo»), unidad `MICRO_USD`, alcance `PLATFORM_INSTANT`, defecto **5 000 000**, rango **1..5 000 000**. Alternativa descartada: solo ampliar el rango del techo editable, porque entonces no existe un tope separado y el administrador movería el techo sin ninguna barrera.
- Se conserva en código el **tope duro** `SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD` = 5 000 000 µUSD (nombre intacto por compatibilidad con t2403/t2405; en la spec se llama «tope duro de código = tope constitucional de 5 USD»). Es la cota que la clave nueva no puede superar.
- **Invariante**: `1 ≤ scene.monthly_cap_micro_usd ≤ scene.monthly_cap_absolute_micro_usd ≤ 5 000 000`.
- Rango del techo editable: **dinámico** `1..valor vigente del absoluto operativo` (ya no `1..5 000 000` fijo). `LimitItem.max` del techo = absoluto vigente; `max` del absoluto = 5 000 000.
- Escritura: subir el techo por encima del absoluto vigente o bajar el absoluto por debajo del techo vigente = `422 ERR-SCHEMA-VALIDATION-FAILED` sin escribir ni auditar (para bajar ambos: primero el techo, luego el absoluto). La validación cruzada lee **ambas filas dentro de la misma transacción** (nunca la caché de 60 s) para evitar carreras entre dos `PUT` con `If-Match` de claves distintas.
- Lectura en generación: techo efectivo = `min(techo, absoluto operativo, tope duro)` (defensa si una fila queda incoherente por edición directa en BD); fila ausente o inválida del absoluto cae a 5 000 000 (no falla cerrado, porque el tope duro sigue acotando).
- Catálogo pasa de **11 a 12** claves (`LimitKey` +1, `SceneLimitsList.items.maxItems` 12, `INV-BUG17-006`, `REQ-BUG17-009/012`, `SC-017-012`, `AD-17-10`). Vista previa y regla de guardado `cupo × costo ≤ techo` **no cambian** (usan el techo editable). Rechazo del absoluto por la regla: no aplica (solo acota).

### 2. Conflicto con la constitución — DECISIÓN ESCALADA A NEO
Principio VI, excepción 006 (b): «tope de **5 USD** equivalentes por mes»; (d): «cualquier **ampliación del tope** … requiere una autorización nueva (Nivel 2)»; Enmienda 009-B (e): «el tope de 5 USD **no se amplía**»; (f): `scene.global_quota_max` con techo `floor(5 000 000 / costeMin)` (la regla `cupo × costo ≤ techo` de A2 ya lo sustituyó **en el código** pero la constitución sigue sin enmendar: `E-009-01/02` están en `DRAFT`). Un absoluto **editable** sin cota superior en código permitiría que un administrador superara 5 USD sin autorización Nivel 2 y sin enmienda: contradice (b), (d) y (e). Además contradice la decisión previa `Q17-A2-02` («sin Enmienda 009-D, absoluto en código») y `AD-17-17/21`, que la nota actual de Neo revisa.

Opciones:
- **(a) RECOMENDADA — mantener 5 USD como tope constitucional**: el absoluto es configurable **solo hacia abajo** (1..5 000 000); el tope duro de código sigue fijo. No requiere enmienda; es implementable ya. Subir de 5 USD = cambio de código + autorización Nivel 2.
- **(b) Enmienda 009-D (redactada por el Architect, firmada solo por Neo)**: eleva el tope del Principio VI a «el valor de `scene.monthly_cap_absolute_micro_usd`» con un **nuevo tope duro de código** que Neo fije (p. ej. 20 USD = 20 000 000 µUSD; el rango de esta clave y de todas las que dependen de él, `capacityMicroUsd`, `monthlyCapMicroUsd` 1e9, se reconcilia). Hay que enmendar Principio VI (b)/(d), condiciones (e)/(f) de 009-B y Anexo A (ya propuestos en la 009-D descartada, texto en la sección anterior).
- **(c) Otra**: p. ej. absoluto configurable por encima de 5 USD **solo con confirmación explícita en `/admin`** y registro de auditoría reforzado; requeriría igualmente enmienda (b). No recomendada.
Pregunta: ¿(a), (b) con qué tope duro, o (c)?

### 3. Reglas que cambian si se acepta (a) (con (b) cambia además el tope duro y la constitución)
| Regla | Cambio |
|---|---|
| `REQ-BUG17-004` | «acotado por el techo absoluto operativo (`scene.monthly_cap_absolute_micro_usd`, defecto 5 000 000, configurable en `/admin`, 1..5 000 000), a su vez acotado por el tope duro de código 5 000 000»; rango del techo `1..absoluto vigente` |
| `REQ-BUG17-009` / `REQ-BUG17-012` / `INV-BUG17-006` / `SC-017-012` / `AD-17-10` | 11 → 12 claves |
| `AD-17-13` | `techo_usd` = techo efectivo `min(techo, absoluto operativo, tope duro)`; la reverificación al marcar la llamada usa el efectivo |
| `AD-17-17` / `AD-17-21` | El tope duro de código conserva 5 000 000; el absoluto es además parámetro de BD; la constitución sigue sin cambiar (con (a)) |
| `AD-17-26` | Fila nueva `scene.monthly_cap_absolute_micro_usd` 1..5 000 000 (5 000 000); `scene.monthly_cap_micro_usd` 1..(absoluto vigente, ≤ 5 000 000), ya no fijo |
| `EDGE-017-010` | Sin cambio de fondo (bajar el techo bajo el gasto se acepta). Añadir: bajar el **absoluto** por debajo del gasto acumulado se acepta si `absoluto ≥ techo`; la generación se bloquea si `gasto + costo > techo efectivo` |
| Nuevos (propuestos, no se añaden a la spec hasta decidir) | `EDGE-017-017`: techo > absoluto o absoluto < techo → 422 sin escribir; `EDGE-017-018`: fila incoherente en BD → se aplica el mínimo; `EDGE-017-019`: dos `PUT` concurrentes de claves distintas no pueden dejar `techo > absoluto` |
| Contrato `scene-limits.schema.json` | `LimitKey` +1 y descripción de rangos; `maxItems` 11→12; `LimitItem.max` del techo dinámico; `SceneLimitsList.monthlyCapMicroUsd` sin cambio; OpenAPI `scene-limits.openapi.yaml` (resumen «11»→«12»), 0.1.0 `DRAFT` |

### 4. Efecto en tareas y pruebas (el Architect no las cambia; las cambia `/keymaker` tras la decisión)
- **T2403 / `t2403-scene-limits-dominio-017.spec.ts`**: l.37 (`min/max` del techo = `[1, 5_000_000]` pasa a depender del absoluto vigente), l.43 (constante del tope duro: se mantiene), catálogo «11» → 12 y semilla con la clave nueva; añadir casos de invariante `techo ≤ absoluto ≤ tope duro`, `min()` efectivo y frontera `techo == absoluto`. Con (b): cambian todas las cifras 5_000_000 que representen el tope duro.
- **T2405 / `t2405-admin-limites-escena-017.spec.ts`**: l.49 (`monthlyCapMicroUsd` 5_000_000 se mantiene como defecto), l.116 (constante), l.161 (preview con techo 5_000_000), conteo de 11 filas → 12; casos nuevos de `422` cruzado y de carrera (`EDGE-017-017..019`), `If-Match` de la clave nueva, auditoría sin valores.
- **T2404** (generación): sin cambio con (a) (techo efectivo = techo con defectos); añadir un caso con absoluto < techo en BD.
- **T2406** (`t2406-interfaz-limites-escena-017.spec.ts`): listas de 11 claves y `SEED_VALUES` → 12; la tarjeta del absoluto con aviso «no puede superar 5 USD» (/sati debe definir el texto).
- **t1292 / t1307 (009)**: sin cambio con (a) (constante 009 `SCENE_MONTHLY_CAP_MICRO_USD` = tope duro).
- **T2412**: leer/escribir 12 claves, validación cruzada transaccional, `max` dinámico en `listSceneLimits`, techo efectivo `min()` en la lectura por solicitud; semilla sin sobrescribir.
- **T2413** (migración `provider_cost_micro_usd`): **sin efecto** (no es columna de parámetros; la clave nueva usa la fila existente de `platform_parameters`); solo cambia su prueba de gasto si el techo efectivo cambia el bloqueo.
- **T2415 / T2402**: tarjeta nueva (12 tarjetas) y aviso; `/sati` redacta.
