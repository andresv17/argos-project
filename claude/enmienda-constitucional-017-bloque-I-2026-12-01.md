# Borrador de Enmienda Constitucional 017-A — Retiro del tope duro de 5 USD/mes en el techo de gasto de escenas

**Estado**: `DRAFT` (borrador del `/architect`, 2026-12-01). **Sin firma, sin `APPROVED`, sin `LOCKED`.** No se ha editado `.specify/memory/constitution.md`.
**Autoridad**: solo Neo (`Andrés Vallejo`, Nivel 2) puede aprobarla (`CLAUDE.md` §1.3). Origen: backlog de Neo, sección B de `claude/backlog-admin-parametros-diferido.md`, y su directiva de alcance del 2026-12-01 (Bloque I obligatorio en la 017). Feature: `specs/017-pulido-post-pruebas-reales/` (`REQ-ADM17-004/005/007`, `AD-17-39/40`, `Q17-I-01/02`, tarea `T2441`).
**Versión propuesta**: MINOR 3.11.0 -> 3.12.0 (relaja una condición de gasto de una excepción ya autorizada del Principio VI; no añade servicio, proveedor, modelo ni dependencia).

## 1. Qué cambia y por qué

El Principio VI autoriza una única excepción de pago (generación de imágenes de escenas con Gemini Image) con un **tope de 5 USD equivalentes por mes** (condición (b) de 006; reiterado en 009-B (e), 009-C (c) y en el reporte de impacto 3.11.0 (d)). En la 017 ese tope se implementó como **tope duro de código** (`SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD = 5_000_000` µUSD), de modo que `scene.monthly_cap_micro_usd` muestra «Entre 0,000001 y 5,00 USD» y no se puede fijar 100 USD sin cambiar código.

Neo pide que **5,00 USD sea solo el valor inicial**, no un máximo, y que el techo admita 100 USD o más desde `/admin` sin cambios de código; y que «Techo mensual» y «Techo absoluto» se unifiquen o se expliquen.

## 2. Texto vigente que se vería afectado (sin editar)

- Principio VI, excepción 006, condición (b): «el gasto de este servicio tiene un tope de 5 USD equivalentes (22500 COP) por mes» y (d): «cualquier ampliación del tope o del alcance requiere una autorización nueva (Nivel 2)».
- Enmienda 009-B (e): «el tope de 5 USD ... no se amplía»; (f): `scene.global_quota_max` con techo derivado `floor(5_000_000 / costeMin)` = 111 (ya degradado a consecuencia de la regla de guardado por `AD-17-26`).
- Enmienda 009-C (c): «en producción el tope de 5 USD/mes (`5_000_000` µUSD) y la regla de gasto acumulado por modelo × proveedor se aplican también a `gemini-api` ...».
- Anexo A (costos unitarios): **no cambia**; la regla del Anexo como registro de fuentes y valores semilla ya la fijó `AD-17-17`.
- En la spec 017: `AD-17-17`, `AD-17-21`, `AD-17-27`, `AD-17-26` (rango del techo 1..5 000 000) y `EDGE-017-017..019` se verían sustituidos.

## 3. Texto propuesto (reemplaza las referencias de 3.11.0 a «tope de 5 USD/mes» como máximo)

> **Enmienda 017-A (propuesta).** El valor de **5 USD equivalentes (5_000_000 µUSD) por mes** es el **valor inicial** (semilla) del techo mensual de gasto de la excepción de generación de imágenes del Principio VI, **no un máximo fijado en código**. El **techo mensual de gasto** es un parámetro de plataforma almacenado en base de datos, editable solo por el rol `ADMIN` desde `/admin`, **sin tope superior de política en el código** (solo una cota técnica de entero seguro). Condiciones:
> (a) cada cambio del techo queda auditado (quién, cuándo, valor anterior y nuevo) y exige la precondición de versión (`If-Match`) vigente;
> (b) la regla de guardado `cupo global × costo unitario del modelo activo <= techo` y el orden de bloqueo (techo -> cupo global -> cuota propia -> antiabuso) **se conservan**; el gasto del mes sigue calculándose con el costo guardado en cada intento;
> (c) **confirmación explícita**: fijar un techo mayor que la semilla de 5 USD exige una confirmación expresa en la interfaz (texto con el valor en USD y su equivalente), sin que eso sea un máximo;
> (d) el **tope de gasto de referencia en la consola del proveedor, bajo control de Neo, sigue siendo la barrera financiera última** y se mantiene recomendado; la plataforma no sustituye ese control;
> (e) la excepción sigue sin cubrir ningún otro servicio, modelo ni proveedor: añadir o sustituir uno, o modificar el Anexo A con valores nuevos, exige autorización Nivel 2; sin dependencia npm nueva;
> (f) en desarrollo local y CI el gasto sigue siendo 0 USD (adaptador simulado).

Ajustes de forma correspondientes: sustituir en 009-B (e), 009-C (c) y en el Anexo A las menciones «tope de 5 USD ... no se amplía» por «valor inicial de 5 USD; techo editable conforme a la Enmienda 017-A»; añadir la línea de versión 3.12.0 y el reporte de impacto.

## 4. Opciones para decidir (`Q17-I-01`) y su efecto sobre la enmienda

| Opción | Efecto | Recomendación |
|---|---|---|
| **U — Unificar** en «Techo mensual de gasto» | Una sola barrera; catálogo de 12 a 11 claves; se retira `scene.monthly_cap_absolute_micro_usd`; la enmienda de arriba basta | **Recomendada** |
| **D — Diferenciar** (conservar el absoluto) | Dos barreras, ambas sin tope de 5 USD y con explicación simple en la UI; hace falta una condición extra: el absoluto es el seguro que el techo no puede superar | Alternativa |
| **N — No aprobar** | Se mantiene el tope duro de 5 USD; el punto B se cierra solo con el copy explicativo (REQ-ADM17-005 opción D con texto, pero sin retirar el tope); `AD-17-17/21/27` siguen vigentes | Disponible si Neo prefiere conservar el control en código |

## 5. Riesgos (Nivel 2)

- **Gasto real**: con el tope duro retirado, un administrador (o una sesión admin comprometida) podría fijar un techo alto; mitigación: auditoría, confirmación al superar 5 USD, rol `ADMIN` ya restringido y límite en consola del proveedor.
- **Contrato y datos**: opción U cambia el contrato propio de 017 (`0.1.0` `DRAFT`) y deja una fila inerte en `platform_parameters`; cualquier limpieza es migración aditiva con dictamen de `/rama`. Sin DDL destructivo.
- **Pruebas pinneadas** de 017 A2 (`t2405`, `t2420`, `t2421` y las que fijan 5 000 000 como rango) se actualizarán solo en ese valor, sin relajar otras aserciones.

## 6. Procedimiento

1. Neo decide `Q17-I-01` (U/D/N) y revisa los puntos 3 y 5.
2. Si aprueba, la edición de `.specify/memory/constitution.md` la hace el flujo de `/speckit-constitution` bajo su autorización (el Architect no edita la constitución).
3. Neo marca `T2441` `[x]` en `tasks.md`; solo entonces `/morpheus` despacha `T2445..T2447` (implementación del punto B).
4. Sin aprobación, solo avanzan los puntos A, C, Modo cuidador y Escena.

FROM: Architect · TO: Neo (Andrés Vallejo — Level 2) · STATUS: Validation Required
