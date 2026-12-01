# Acta Oracle 017 — T2442..T2444 Bloque I sin punto B (verificación local)

Fecha: 2026-12-01 · Rama 017-pulido-post-pruebas-reales · HEAD 07628b1 · Revisados: 6c56ba8 (rojas), e8d3c80 (impl), 07628b1 (fix REQ-UI-002).

## Gates de etapa 1
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `verify-oracles.sh` | 881 archivos, 0 débiles, CUMPLE |
| `verify-traceability.sh --feature 017` | CUMPLE (112/112 IDs propios mapeados; pureza 0) |
| vitest tests/unit/presentation + t2442-* | 157 archivos, 1981/1981 pass |
No se ejecutó test:gate ni el e2e de T2455.

## Verificaciones
- (a) EDGE-017-025: CUMPLE. `sceneAllowanceRows` ya no emite fila de plataforma; `ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED` (título, cuerpo con fecha y respaldo) sin cifras ni «cupo de la plataforma», textos idénticos a H-17-I3. No queda `platformQuota.max` pintado en `src/presentation`.
- (b) Acordeón de Parámetros: CUMPLE. 4 bloques (`LIMIT_BLOCKS`), botón con `aria-expanded/controls/describedby`, panel siempre montado con `hidden` (conserva borradores y vista previa), «Cambios sin guardar» por claves sucias, periodo elevado como borrador (H-17-I7, alcance «(período sin guardar)»), resumen con valores vigentes, `max_pets` solo en bloque 4 (H-17-I1), copy del cliente (H-17-I2).
- (c) Modo cuidador: CUMPLE. `CarePurpose` con párrafo central único (`CARE_PURPOSE_BODY`) usado en Tipi y ficha; frase final por rol; notas de pie conservadas como hijos. Historial, filtro `mascotas` y permisos (VIEW_ONLY/canManageRoutines/consultOnly) intactos; solo reestructuración visual en bloques y `AccessSection` antes de enlaces (según acta sati §4). Pruebas ajenas modificadas (t2361, t2406, t2416) cambian el copy esperado a la nueva especificación, sin relajar oráculos (se sustituyen aserciones por equivalentes más específicas o se retiran las de la fila de plataforma, eliminada por REQ-ESC17-001).
- (d) Escena: CUMPLE. Sin fila de plataforma ni «Generaciones tuyas»; encabezado «Tu disponibilidad»; frase directa con fecha de renovación siempre que sea legible (H-17-I4). Q17-I-04: la ocultación es solo de cliente, `SceneAllowances.platformQuota` del contrato intacto (`scene-api.ts` sin cambios, sin diff en contratos ni `.specify`).
- (e) Punto B no implementado: CONFIRMADO. `scene.monthly_cap_absolute_micro_usd` sigue en `platform-parameters.ts`, `scene-limits-view.ts` y `src/generated` (12 claves); `limHintRange` conserva el tope 5 USD; sin diff en contratos. T2445..T2448 siguen `[ ]`; T2442..T2444 `[ ]` (el [x] es de Neo).
- (f) `toBogotaCivilDate` sin `Date`: CUMPLE. Aritmética (Hinnant) con offsets `Z`/`±hh:mm`; contrastado contra la referencia con `Date` en 12 casos de borde (cambio de día, bisiestos 2000/2024/2100, año nuevo, offsets) y ~800 instantes: 0 diferencias reales (las 2 salidas distintas son entrada sin `T`, que devuelve igual por diseño, y entrada inválida). REQ-UI-002 verde.

## Hallazgos
- CRIT/ALTA/MEDIA: ninguno.
- BAJA-1: el `item.description` del servidor deja de pintarse (H-17-I2, intencional); el contrato conserva el campo. Sin acción.
- INFO-1: `HCARE_INTRO` queda exportada pero sin uso en el panel (solo constantes/pruebas); limpieza opcional.
- INFO-2: la entrada ISO sin zona se interpreta como UTC (offset 0); el backend siempre emite `Z`, sin impacto.
- INFO-3: pendiente de T2455 la actualización de e2e t2418/t2365 (ya registrado por keymaker).
- INFO-4: `LimitCard` mantiene el rango «Entre 0 y 5,00 USD» hasta T2447 (esperado, punto B).

## Veredicto: CUMPLE
Sin [x], sin APPROVED, sin push. Escalada a Neo solo para las marcas [x] de T2442..T2444 (Nivel 2).
