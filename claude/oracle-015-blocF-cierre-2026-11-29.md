# Acta Oracle — Feature 015 Bloque F cierre (GH #91, T2082)

- Fecha: 2026-11-29. Rama `015-invitaciones-cuidador-qr-admin`. HEAD auditado: `373e174`. Auditor: /oracle (sonnet), por orden de Morpheus.
- Sin ediciones de `src/`, `tests/` ni contratos. Sin push. Sin `[x]`. Sin cambio de estados de contratos. Sin `npm run test:gate` (etapa 1, CLAUDE.md §7).

## Veredicto: CUMPLE CON RESERVAS

Producto: 0 CRIT / 0 ALTA / 0 MEDIA. Los cuatro gates de etapa 1 y el e2e están en PASS. Las reservas son la deuda de 11 pruebas legacy/regresión (6 archivos) que el bloque dejó obsoletas por diseño (catálogo de 7 claves, defecto 30, 7 operaciones nuevas en el registro de rutas `/admin`) y que solo Neo puede autorizar a editar. No se editaron.

## Tabla de gates (resultado real)

| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | PASS (rc=0) |
| vitest dirigido (13 archivos: unit person-id, solo-arbitration, absence-min; api admin-governance-{solo,parameter,personid,fix}; security admin-governance-015; absence-param; persistence; t2078-* x3) | PASS: 13/13 archivos, 248 verdes, 5 omitidas (PG, paridad en CI) |
| `bash scripts/verify-oracles.sh` | PASS: 778 archivos, 0 débiles, CUMPLE |
| `bash scripts/verify-traceability.sh --feature 015` | PASS: CUMPLE (189/189 IDs propios mapeados, pureza 0) |
| e2e `admin-gobernanza-015` (E2E_API_PORT=3461, E2E_WEB_PORT=5461) | PASS 15/15 (320/1024/1280) |
| `npm run test:gate` | NO EJECUTADO (reservado al cierre final de la feature) |

Nota e2e: la sesión admin es simulada con `page.route` (método de t1250/t1847), no hay API real de sesión; el e2e verifica la SPA contra respuestas simuladas, y la lógica de servidor la cubren las 248 pruebas de API/seguridad/unidad.

## Forense de commits

- Los 12 commits (d0d9f32, 99f14b5, e6e80c8, 461596e, 04f5d09, c5b07f7, 6213c88, 31e6ef2, a8f8ea6, f963549, 4d33d0f, 373e174) existen; ninguno toca `logos.json*` ni `scripts/logos.py`; sin `push` en el reflog del bloque.
- Pruebas legacy/regresión de la lista (t1258, t1269, t1307, co-ownership-012, t1525, t1846): **ninguna editada** (verificado con `git show --name-status` en los 12 commits).
- **A marcar:** `04f5d09` (T2076) editó 7 archivos de pruebas de migración: `emergency-migration-012`, `postgres-pool`, `schema-parity`, `sqlite-repositories`, `t1429-migracion-acerca-de-010`, `t1613-migracion-co-propiedad-012`, `t1633-t1648-migraciones-bloque-b-012`. Revisado el diff: solo desplazan la aserción de «última migración» y los índices `.at(-N)` a 0045/0041 y añaden la lectura de la 0041 a la paridad; no debilitan (mismo precedente que 946d3ed del Bloque E). `c5b07f7` editó la prueba nueva `admin-governance-015.security.spec.ts` (una línea, ver dictamen (a)). Los fallos preexistentes t1429/t1613 del Bloque E quedan, por tanto, ajustados en 04f5d09.

## Fallos clasificados: legacy/regresión obsoletas (11 pruebas, 6 archivos, ejecutadas en HEAD)

| Archivo | Pruebas rojas | Causa |
|---|---|---|
| `tests/integration/api/t1258-parametros-admin-009.api.spec.ts` | 2 | catálogo esperaba 6 claves; ahora 7 (`care.absence_min_inactive_days`) |
| `tests/unit/presentation/t1269-editor-parametros-009.spec.ts` | 3 | idem, «seis vistas/seis claves» |
| `tests/unit/t1307-imagenes-que-caben-009.spec.ts` | 1 | idem, «items (6)» |
| `tests/security/t1525-registro-central-rutas-h7-011.security.spec.ts` | 2 | meta: rutas `/api/admin/*` nuevas (persons, step-up, person-id, solo-arbitration) no están en el registro vigente de 011 |
| `tests/integration/t1846-rutas-admin-por-rol-013.spec.ts` | 2 | «exactamente 30 operaciones previas» y matriz de roles: hay 7 nuevas |
| `tests/security/exploits/co-ownership-012.security.spec.ts` | 1 | T1625 H-09: piso de 14 días con la última sesión a 13/14; el defecto es ahora 30 (Q15-09 = A) |

Los e2e `tests/e2e/admin/t1269-editor-parametros.spec.ts` y `t1307-imagenes-que-caben.spec.ts` no se ejecutaron aquí (el mandato excluye e2e fuera de F); probablemente comparten la misma obsolescencia y deben revisarse al actualizar sus pares unit.

## Decisiones de Neo en disco

- N2-A = A (auditoría 24 meses, sin exención): la auditoría solitaria se inserta en `adminAudit` (`admin_audit_entries`, purga a 24 meses) en la misma transacción; la constante `ARBITER_AUDIT_RETENTION_DAYS = 1095` solo cubre la fila del expediente (RD-08/RD-09 de /rama). Sin exención ad hoc en el código. CUMPLE.
- N2-B = A (motivo conservado con advertencia): la UI muestra «No incluyas datos personales de terceros en el motivo.» (verificado en `t2078-gobernanza-ui-015`). Sin Caso B sobre 012. CUMPLE.
- Defecto 30 con piso 14: `ABSENCE_MIN_INACTIVE_DAYS_DEFAULT = 30`, `..._FLOOR = 14` en `feature-015-limits.ts`; rango [14,180], motivo al bajar; cambio de comportamiento declarado (H-F2). CUMPLE; es la causa del rojo de co-ownership-012 T1625.
- Contratos `admin-governance` 0.3.0: openapi `x-sdd-status: APPROVED`, schema y máquina `admin-solo-arbitration.machine.json` en `APPROVED` 0.3.0. CUMPLE.
- D1..D9 de /sati = A: insignia por disputa sin lista nueva, texto «Requiere control dual», cuenta atrás estática, confirmación solo al ejecutar, sin desenlace preseleccionado, panel dentro del expediente sin sección nueva en AdminNav; cubiertos por t2078 (69 pruebas) y e2e 15/15. CUMPLE.
- Contratos y tasks: T2070..T2072 `[x]`; T2073..T2082 siguen `[ ]` (corresponde a Neo).

## Dictámenes de hallazgos abiertos

- **(a) Decisiones del keymaker en T2077.**
  - Cambio de una línea en TRI-F-05 (`demoteAdmin(g, second, 'DISABLED')` antes de «reutilizado»): **aceptado**. Es una corrección de precondición de una prueba nueva del propio bloque (con el segundo admin ya con `person_id`, habilitar daría `NOT-AVAILABLE` por EDGE-015-028); no relaja ninguna aserción, la matriz de roles queda antes y el control positivo de habilitar pasa a ser coherente. No es edición de prueba legacy.
  - `instance` constante `'/governance'` en 403/404 de gobernanza: **aceptado**. Evita que la diferencia en `instance` filtre existencia (anti-enumeración, TRI-F-22: rechazo idéntico para recurso existente e inexistente). Es el comportamiento seguro.
  - Auditoría extra `ADMIN_SOLO_PEERS_STATE`: **aceptado** como traza interna sin valores ni PII; no amplía retención (misma purga de 24 meses). Recomendable declararla en el catálogo de acciones del contrato en la próxima versión (INFO, no bloquea).
  - MOOT devuelve 200: **aceptado**, coherente con EDGE-015-032 y REQ-OWN12 (disputa `moot` sin efecto; no es un error del cliente). Documentar en la OpenAPI si no figura (INFO).
- **(b) INFO-3 de seraph (OPERATOR edita el parámetro de ausencias):** conforme a la spec (INV-ADM15-002, REQ-ADM15-001: «editable por SUPER_ADMIN y OPERATOR (no SUPPORT)») y a TRI-F-04. No es defecto. Neo puede restringirlo a SUPER_ADMIN si quiere un perfil más estricto (decisión suya; hoy no hay incumplimiento).
- **(c) B-5 y P-1:** ya ratificados por Neo; se mantienen cerrados.
- **(d) Limitador por instancia y grants en memoria:** residual S-3 real y acotado. En una sola instancia (hoy) es correcto; con varias instancias (Cloud Run) el límite 429 se multiplica y un grant de un solo uso emitido en una instancia no vale en otra (falla cerrado, no abierto). No bloquea. Condición: tarea de seguimiento en T2100 (store compartido o afinidad de sesión) y aceptación expresa de Neo.
- **(e) 6 archivos / 11 pruebas legacy obsoletas:** reservan el cierre. Son actualizaciones de oráculos (catálogo de 7, defecto 30, 37 operaciones, piso 14 vs 30 en T1625), sin cambio de producto. No se editan sin autorización de Neo.

## Condiciones para que Neo firme

1. Neo autoriza (archivo por archivo) la actualización de los 6 archivos legacy de la tabla; `/keymaker` las ajusta con aserciones equivalentes (no borrar ni relajar) y revisa los e2e hermanos `t1269-editor-parametros` y `t1307-imagenes-que-caben`. Para t1525 y t1846 se pide visto bueno de `/architect` o `/trinity` (registro central de roles con 7 operaciones nuevas, INV-ADM13-001).
2. Revalidación corta tras (1): vitest dirigido a esos 6 archivos + tsc + oráculos (CLAUDE.md §7.3); no repetir `test:gate`.
3. Neo acepta los residuales: (d) limitador/grants por instancia con tarea en T2100 y la decisión sobre (b).
4. `test:gate` completo queda para la tarea `[GOV]` de cierre final de la feature 015 (T2100/cierre), no aquí.
5. Neo firma `[x]` de T2073..T2082 y los PRs asociados solo tras 1 y 2; los contratos 0.3.0 ya están `APPROVED`. No hay otras firmas pendientes del Bloque F.
