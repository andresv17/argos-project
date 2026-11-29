# Acta Oracle — Feature 015 Bloque E cierre (GH #90, T2062)

- Fecha: 2026-11-29. Rama `015-invitaciones-cuidador-qr-admin`. HEAD auditado: `6e729a4`. Auditor: /oracle (sonnet), por orden de Morpheus.
- Sin ediciones de `src/`, `tests/` ni contratos. Sin push. Sin `[x]`. Sin cambio de estados de contratos.

## Veredicto: NO CUMPLE (cierre de etapa 2 bloqueado por 2 fallos de 015 en `test:gate`)

El código y los contratos del Bloque E cumplen (etapa 1 en PASS, e2e 7/7, 0 CRIT/ALTA/MEDIA de producto). Lo que bloquea es el gate de etapa 2: `npm run test:gate` rc=1 con 5 pruebas rojas; **2 las causa 015** (oráculos obsoletos que el bloque dejó sin actualizar) y 3 son preexistentes. Ambas de 015 son correcciones de prueba, no de producto: con ellas arregladas el veredicto pasa a CUMPLE CON RESERVAS.

## Tabla de gates (resultado real)

| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | PASS (rc=0) |
| vitest dirigido (api care-links-015, authorship-015, security care-link-015, tests/unit/presentation, care-link*-015) | PASS: 128 archivos, 1490 pruebas verdes |
| `bash scripts/verify-oracles.sh` | PASS: 762 archivos, 0 débiles, CUMPLE |
| `bash scripts/verify-traceability.sh --feature 015` | PASS: CUMPLE (189/189 IDs propios mapeados, pureza 0) |
| e2e `enlace-cuidador-015` (3461/5461) | PASS 7/7 (320/1024/1280 incl.) |
| `npm run test:gate` (una sola vez) | **FAIL rc=1**: 4 archivos fallidos, 5 pruebas rojas; 647 archivos / 9385 pruebas verdes, 507 omitidas |

## Fallos de test:gate clasificados

| # | Prueba | Causa | Clase |
|---|---|---|---|
| 1 | `tests/security/exploits/ui-invitation-logs.security.spec.ts` [INV-AUTH2-002] lista blanca de ficheros con `fetch` | Aparecen `care-link-api.ts` y `care-link-public-api.ts` (T2057/T2058). `care-link-api.ts` usa `createCareSend` (notifica actividad); `care-link-public-api.ts` usa `credentials:'omit'` sin sesión (como AboutPage/emergency pública). Sin violación de producto: la lista blanca y sus aserciones específicas no se actualizaron. | **015, BLOQUEA** (MEDIA, prueba) |
| 2 | `tests/integration/emergency-012/emergency-migration-012.spec.ts` (:131) espera última migración `0043_invitaciones_enviadas_015.sql`, recibe `0044_care_links.sql` | La migración 0044 de T2055 hace obsoleta la aserción "es la última" (mismo patrón que el 0043 de Bloque C). | **015, BLOQUEA** (BAJA/MEDIA, prueba) |
| 3 | `t1429-migracion-acerca-de-010` (2 pruebas: SQLite 0029 / Postgres 0025) | Esperan una última migración muy anterior (0030/0026 reales). | Preexistente (no 015) |
| 4 | `t1613-migracion-co-propiedad-012` (1 prueba: 0033 vs 0034) | Ídem. | Preexistente (no 015) |

No hubo fallos de e2e visual obsoleto ni flaky de ops-http / maintenance-route en esta corrida. Nota: la lista de Morpheus nombraba t1429 y t1613 (preexistentes); `emergency-migration-012` es un cuarto archivo y **sí lo provoca 015** (0044), no estaba en la lista de preexistentes.

## Forense de commits y decisiones

- Los 18 commits del bloque (b56c605, 51e97c6, dd60fbf, 2f5b8e5, 3337010, dcc9593, 631a801, a3324fd, 0418114, 9aebcc9, 9a755f3, 69f39fa, 76805a2, df3b338, 262e1b8, a001ee4, d64c561, 8059d6b) existen en `git log`; ninguno toca `logos.json*` ni `scripts/logos.py` (verificado con `git show --name-only` y en el rango b56c605^..HEAD). Sin push en reflog reciente.
- Stash: ya no existe el stash de 015 (el de `stash -u`). Quedan 2 antiguos ajenos (`pre-checkout-007-logs` y `cierre-local-005`, de ramas 006). Ver condición 5.
- D3=A: `CareLinkRoutineOptIn` incluye `eligible` e `ineligibleReason` (enum NOT_OPTED_IN, RECENT_VERSION, FUTURE_EFFECTIVE, DOSE_ABOVE_THRESHOLD, EXPIRED, null) en `care-link.schema.json` 0.4.0 DRAFT; backend lo calcula (69f39fa) y el e2e lo prueba.
- Purga P1: `CARE_LINK_PURGE_DAYS=30`, `CARE_LINK_AUDIT_RETENTION_DAYS=365`, `CARE_LINK_PURGE_BATCH=100` en `src/domain/platform/feature-015-limits.ts`.
- D1A (pantalla uniforme 404), D2A/D3 foco, D5A, D6A cubiertos por e2e 7/7 y pruebas de seguridad 32/32; D4A (revocar 1 clic) cubierto por e2e.
- Contratos siguen en `DRAFT 0.4.0` (correcto: la firma es de Neo).

## Dictamen de hallazgos abiertos

- **(a) P-1** (409 de sesión no titular muestra «{etiqueta} (enlace temporal)»): **no es fuga ni incumplimiento**. REQ-ENL15-004 dice que «`ERR-CAR12-ALREADY-LOGGED` incluye el nombre visible solo para quien tiene sesión»; al enlace anónimo se le oculta (INV-ENL15-009). La etiqueta la escribe el titular, está saneada y no expone id/token. Es una ambigüedad de redacción (la spec habla de «titulares y cuidadores con cuenta»). **No bloquea**; Neo solo ratifica el texto del contrato.
- **(b) B-5** (revertidor con cuenta borrada → «Revertido por otra persona»): copy, no fuga; no inventa ni filtra datos. No bloquea. Aceptable como residual.
- **(c) S-3 BAJA** (límites en memoria por instancia): no bloquea. Residual para despliegue multi-instancia (Cloud Run); recomendada tarea de seguimiento en fase B o aceptación expresa de Neo.
- **(d) PostgreSQL T2055** pendiente de CI: no bloquea el cierre de etapa 1 ni esta acta; queda como **condición de fase B** (paridad PG de 0040 y repositorios debe pasar en CI antes de desplegar).

## Condiciones para que Neo firme

1. `/keymaker` actualiza la lista blanca de `ui-invitation-logs.security.spec.ts` (añadir `care-link-api.ts` y `care-link-public-api.ts`) con aserciones propias: el titular usa `createCareSend`/notifica actividad; el público con `credentials:'omit'`, sin `notifyActivity`, sin cookie. Requiere visto bueno de `/architect` o `/trinity` (precedente AboutPage, TRI-02).
2. `/keymaker` actualiza la aserción de última migración de `emergency-migration-012.spec.ts` a `0044_care_links.sql` (o la hace robusta contra "la última").
3. Revalidación corta: `npm run test:gate` no hace falta repetirlo completo si solo cambian estas dos pruebas; basta vitest dirigido a esos dos archivos + tsc + oráculos (CLAUDE.md §7.3). Quedan los 3 preexistentes (t1429 x2, t1613) como deuda declarada; Neo decide si se abre tarea de saneamiento.
4. Neo ratifica P-1 (texto del contrato) y acepta (b), (c) y la condición (d) para fase B.
5. Neo confirma el destino de los 2 stashes antiguos ajenos (no se tocaron).
6. Neo firma `[x]` T2050, T2052..T2062 y `APPROVED` de contratos 0.4.0 solo tras 1 y 2.
