# Acta de Decisiones Nivel 2 — Feature 015 (`Q15-01..Q15-14`)

- **Autoridad:** Neo (Sovereign Level 2 Authority / Project Lead)
- **Fecha:** 2026-11-29
- **Rama:** `015-invitaciones-cuidador-qr-admin`
- **Paquete aprobado:** `specs/015-invitaciones-cuidador-qr-admin/` (`spec.md`, `plan.md`, `tasks.md` en `APPROVED`; `contracts/` queda en `DRAFT` hasta dictámenes `T2002` `/trinity`, `T2003` `/rama` y `T2004` `/lock`).

## Resoluciones en bloque (todas las opciones recomendadas)

| ID | Issue | Decisión | Resumen aprobado |
|---|---|---|---|
| `Q15-01` | `#110` | **A** | El servidor decide: cookie 24 h + 30 min inactividad; cliente limpia y muestra aviso al primer `401` (sin sondeo ni foco; `INV-AUTH2-002` intacto). |
| `Q15-02` | `#97` | **A** | Lista corta de países (`+57` por defecto, `+52`, `+1`, `+34`, `+54`, `+56`, `+51`, `+593`) + opción «Otro». |
| `Q15-03` | `#88` | **A** | Mínimo 3 caracteres, máx 8 sugerencias, búsqueda por prefijo, solo cuentas `ACTIVE`, solo titulares, sin exponer estado de cuenta, límite 30/min existente. |
| `Q15-04` | `#88` | **A** | Invitaciones enviadas: pendientes + últimos 30 días de vencidas, canceladas y rechazadas. |
| `Q15-05` | `#90` | **A** | Tope de **3** enlaces temporales activos por mascota. |
| `Q15-06` | `#90` | **A** | Vigencia máxima **7 días** (opciones `24 h`, `48 h`, `72 h`, `7 días`). |
| `Q15-07` | `#90` | **A** | Alcance del enlace: **una mascota** (minimiza superficie pública y conserva contrato actual sin reabrir Architect). |
| `Q15-08` | `#90` | **A** | Operaciones permitidas: solo `DONE` y deshacer lo propio dentro de 10 min (sujeto a dictamen clínico `/maggie`). |
| `Q15-09` | `#91` | **A** | `ABSENCE_MIN_INACTIVE_DAYS`: mín `14`, máx `180`, defecto **`30`** días. |
| `Q15-10` | `#91` | **B** | Arbitraje con admin único: ventana de **5 días**, doble step-up, cancelable, paso automático a control dual estricto al existir `>= 2` admins con `person_id` distinto. |
| `Q15-11` | `#91` | **A** | `person_id`: lo escribe el `SUPER_ADMIN` raíz con botón «Generar». |
| `Q15-12` | `#111` | **A** | Umbral de conteo público: configurable en `/admin`, defecto `50`, mínimo editable `10`. |
| `Q15-13` | `#111` | **A** | Fuentes `?src=`: lista blanca editable en `/admin`, máx `20`, formato `^[a-z0-9_-]{1,24}$`, el resto se agrega en `OTRAS`. |
| `Q15-14` | `#111` | **A** | SemVer antes de Feature 019: `package.json` como fuente única, pre-1.0 con `0.<feature>.0` (`0.15.0`). |

## Firma
- `T2000` firmada `[x]` en `specs/015-invitaciones-cuidador-qr-admin/tasks.md`.
- `contracts/` se firmará a `APPROVED` tras recibir dictámenes `T2002` (`/trinity`), `T2003` (`/rama`) y `T2004` (`/lock`).


---

## Adenda Nivel 2 — Resoluciones de Dictámenes Fase 0 (`D1..D9`, 2026-11-29)

| ID | Origen | Decisión | Resolución |
|---|---|---|---|
| `D1` | `Q15-15`, A-2 `/rama` | **A** | Al purgar un enlace (30 d), sustituir `performed_by_label` por marcador genérico `"Cuidador temporal"`. |
| `D2` | `Q15-16`, A-3 `/rama` + `EDGE-055` `/lock` | **A + A** | Fila uniforme para todo `202` en lista saliente de invitaciones + tope diario por usuario e IP (~300/día) en autocompletado. |
| `D3` | `EDGE-022`, H-02 `/trinity` | **A** | Al salir o ser removido el creador, revocar sus enlaces temporales vigentes de inmediato. |
| `D4` | `EDGE-050` `/lock`, H-10 `/trinity` | **A** | Contar como admin activo solo a quien tenga sesión Google verificada; riesgo residual de `person_id` asignado por el raíz aceptado y documentado. |
| `D5` | H-05 `/trinity` | **A** | Token en fragmento `/c/#<token>` (no en ruta `/c/<token>`). |
| `D6` | `EDGE-044` `/lock` | **B** | **NO usar listener `pageshow`** (prohibido por `INV-AUTH2-002` en `session-client.spec.ts:79` y `ui-invitation-logs.security.spec.ts:49`); mitigar BFCache/«Atrás» con `Cache-Control: private, no-store`. |
| `D7` | `T2003` `/rama` | **B** | Mantener `T2003 [ ]` hasta que `/architect` aplique A-1..A-3 y `/rama` revalide en corto. |
| `D8` | `Q15-10` / `ENT-06` | **A** | Actualizar contrato a ventana de `120 h` (5 días). |
| `D9` | `T2001` / `/architect` Caso B | **A** | Autorizado `/architect` a mapear los 7 IDs huérfanos en `tasks.md`, resolver duplicado `InviteeSuggestion` con 004 y añadir `components.parameters.CsrfHeader` en OpenAPI 015. |


---

## Adenda Nivel 2 — Cierre de Fase 0 y Firma de Contratos (`N2..N7`, 2026-11-29)

| ID | Origen | Decisión | Resolución |
|---|---|---|---|
| `N2` | `T2003` `/rama` | **A** | `username_typed` en invitaciones sin resolver solo lo ve quien invita; los demás co-propietarios ven `"Invitación enviada por otro titular"`. |
| `N3` | A-1 `/rama` | **A** | Al borrar una cuenta, sus registros de cuidado quedan con la etiqueta `"Usuario eliminado"` (`CARE_AUTHOR_DELETED_LABEL`). |
| `N4` | D5 `/trinity` | **A** | Aceptadas las 3 rutas `POST` con token en el cuerpo (`/care-links/open`, `/care-links/log`, `/care-links/log/revert`); revalidación corta de `/trinity` solo sobre esas 3 rutas antes de `T2052`. |
| `N5` | Contratos 015 | **A** | Firmados los 11 contratos de `specs/015-invitaciones-cuidador-qr-admin/contracts/` a `APPROVED` y `T2001..T2005` a `[x]` (Fase 0 cerrada `6/79`). |
| `N6` | Residuales | **A** | Aceptados los 4 residuales documentados (`EDGE-043`, `EDGE-044` mitigado con `no-store`, `EDGE-053`, revocación al abrir disputa `CHIP_*` fuera de 015). |
| `N7` | Enmienda 012 | **A** | `/architect` verifica si 012 requiere enmienda MINOR para `"Otra persona del hogar"` / `EDGE-057` y la presenta antes de `T2050` si hace falta (sin bloquear Bloques A–D). |
