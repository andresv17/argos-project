# Veredicto /oracle — T3618 7629bf4 (MEDIA-1, BAJA-1, costos 45000/75000, defecto 66) — 2026-12-10

Veredicto: PASS — 0 CRIT, 0 ALTA, 0 MEDIA, 0 BAJA, 3 INFO. Sin [x], sin push, sin logos.json.

## Gates etapa 1
- npx tsc --noEmit: exit 0.
- vitest dirigido (16 specs de tests/unit tocados por 7629bf4, incluido t3618-globalcapwindow-053-023): 16 archivos, 431/431.
- verify-oracles.sh: CUMPLE (0 debiles). verify-traceability.sh --feature 023: CUMPLE (pureza 0).

## Verificado
1. MEDIA-1 CERRADA: GetAssistantStatusUseCase (ai-assistant-use-cases.ts:139-141) calcula globalCapWindow = MONTH si globalMonthUsed >= ai.global_monthly_quota_max; si no, globalQuotaPeriod si globalUsed >= globalQuotaMax; si no, null. Ambos agotados = MONTH. globalCapReached = globalCapWindow !== null. Usa la misma clave globalMonthlyKey que el rechazo (linea 274), coherente con 0.5.3 (campo globalCapWindow y derivada (i)).
2. BAJA-1 CERRADA: globalCapNoticeFor (assistant-view.ts) toma W y R de globalCapWindow; MONTH usa monthResetsLabel; cae a quota.period (luego DAY) solo si la ventana es ausente/null (servidor 0.5.2). AssistantChat.tsx lo usa; assistant-api.ts parsea el campo de forma tolerante. Con MONTH nunca emite hoy/mañana.
3. Costos/defecto: SCENE_COST_TABLE_MICRO_USD, SCENE_LIMITS_SEED, ANNEX_A_REFERENCE (45000/75000) y SCENE_DEFAULT_GLOBAL_QUOTA_MAX = 66, semilla 66. grep en src/ (sin generated): 0 coincidencias de 39000/67000/0,039/0,067 ni 74 de cupo (solo un "#74" ajeno en app-config.ts:159).

## INFO
- INFO-1: migracion D-2 (0066 SQLite / 0062 PG) no esta en este commit; pendiente por decision de permisos. No evaluada ni hallazgo.
- INFO-2: admin-parameters 1.15.3 (costos 45000/75000, defecto 66) figura DRAFT en bitacora; el codigo ya la aplica por orden de Neo via Logos. Pendiente firma de Neo.
- INFO-3: src/generated sigue en 0.5.1/0.2.3 (heredado); el parche local de AssistantStatusData sigue vigente. Compilar antes del cierre.

No se repite ronda por INFO.
