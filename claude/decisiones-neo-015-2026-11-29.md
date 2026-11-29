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
