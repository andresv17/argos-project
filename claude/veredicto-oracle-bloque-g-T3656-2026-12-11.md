# Veredicto /oracle — Bloque G, T3650..T3659 + T3656 completa (2026-12-11)

HEAD auditado: 4bb3e0e (sobre 67d7871, b60c2b7 y 6d7611e..b60c2b7). Solo lectura sobre src/ y tests/; sin [x], sin push, sin logos.json.

## VEREDICTO: PASS con condiciones (0 CRIT, 0 ALTA, 2 MEDIA, 3 BAJA, 5 INFO)

## Gates de etapa 1 (CLAUDE.md §7)
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npx vitest run` (15 archivos dirigidos: t3653 x2, t3654 x3, t3655, t3656 x3, t3618 fila a fila, schema-parity, sqlite-repositories, t831, postgres-pool, t3014) | 15/15 archivos, 195 passed, 19 skipped (los skipped son los de PG real sin TEST_DATABASE_URL), 0 failed |
| `bash scripts/verify-oracles.sh` | CUMPLE (1213 archivos, 0 oráculos débiles) |
| `bash scripts/verify-traceability.sh --feature 023` | CUMPLE (pureza: 0 violaciones) |
No se corrió la suite completa ni test:gate.

## Commits (git show --stat)
- 67d7871: solo el spec t3618 fila a fila (+12/-2). Opción A: `SIN_PROTOTIPO` suma 6 filas aprobadas y mantiene `toEqual` exacto con orden. Sin src/.
- 4bb3e0e: 28 archivos (backend 0.2.0, migraciones PG 0068 / SQLite 0072, UI, privacidad, fixture, tests). Sin contracts/** ni src/generated/**.
- b60c2b7: 4 specs + entorno-y-lecciones.md; sin src/, sin contracts, sin generated.
- 6d7611e, 3165683, a9aaa55: sin contracts/** ni src/generated/**.
- Ningún commit del Bloque G toca contracts/** ni src/generated/** a mano.

## Verificaciones especiales
1. Pureza de finder-contact.ts: CUMPLE. Sin `new Date`; `platformDayOf` usa `addMillis` (src/domain/emergency/finder-contact.ts:20-22). `secondsUntilPlatformMidnight` usa `Date.parse` sobre el ISO recibido (:25-29), determinista y sin reloj de pared. Puerta de pureza: 0 violaciones.
2. Tope 10/día: CUMPLE. `QR_CONTACT_MAX_PER_PET_PER_DAY = 10` (finder-contact.ts:14); en el caso de uso, `acceptedOnDay >= 10` devuelve 429 con Retry-After a la medianoche de Bogotá (finder-contact-use-cases.ts:67-68) tras 404 y 422 y tras el límite por IP/token; el rechazo no incrementa; `bumpDay` en la misma transacción que el insert (:70-81). Código reutilizado: ERR-RATE-LIMITED (como ordenó Neo). Cubierto por t3656 api (:72) e integración (:79).
3. Borrar no devuelve cupo: CUMPLE. El contador es la tabla propia `pet_finder_contact_daily` (migraciones 0068/0072), no un COUNT de filas vivas; `deleteForPet` solo borra la fila de `pet_finder_contacts` (use-cases :172). Probado en :79 de la integración.
4. 404 uniforme a no titulares: CUMPLE. `requireTitularContact` (use-cases :126-141) mapea mascota no visible, no titular ACTIVE y contacto inexistente/ajeno/vencido al mismo `notFound()`; leer (:150-158) y borrar (:168-174) lo usan; rutas con sesión+CSRF (emergency.routes.ts:282, :288). Probado (api :36, :56; integración :57, :69).
5. Aviso de uso de datos visible en /e/:token: CUMPLE. `FinderContactForm` se pinta bajo la ficha desde `EmergencyPublicDocument` (EmergencyPublicPage.tsx, `finderForm`), con `<aside id="finder-notice">` siempre visible, sin casilla legal (FinderContactForm.tsx:129-130; textos finder-contact-texts.ts `FINDER_NOTICE`: finalidad, "otras empresas", 45 días, quién lo ve, límite, canal de supresión). Test UI :25-44.
6. Sección 13 de privacidad: CUMPLE. Nueva sección "13. Ficha QR de emergencia..." (privacy-content.ts:314) con qué se guarda, para qué, quién lo ve, 45 días, límites (3/h y 10/día, huella 2 h), derechos y canal de supresión; 14 y 15 renumeradas (:331, :342); fixture privacy-baseline regenerada. Test :116.

## Hallazgos
### MEDIA
- M-1 Contrato 0.2.0 y código divergen y la firma no está commiteada. El YAML de `emergency-finder-contact-0.2.0` (y 0.1.0/0.1.1) figura APPROVED solo en el árbol de trabajo (3 archivos modificados sin commit, `git status`), no en HEAD. Además el propio texto aún dice "DRAFT, approval null" (specs/023-.../contracts/openapi/emergency-finder-contact-0.2.0.openapi.yaml:171) y su enum de códigos 429 incluye `ERR-QRC23-DAILY-CAP-REACHED` (:149) y la causa (3) del 429 lo nombra (:46), mientras la implementación emite `ERR-RATE-LIMITED` para el tope diario. Acción: /architect reconcilia el 0.2.0 (retira el código propuesto o documenta la decisión de reutilizar ERR-RATE-LIMITED) y Neo/Morpheus commitea las firmas. Antes de cerrar T3660 con [x] por Neo.
- M-2 PostgreSQL real no verificado para las rutas nuevas (migración 0068, `ON CONFLICT ... accepted + 1`, `COALESCE(read_at, $1) ... RETURNING`: postgres-finder-contact-repository.ts nuevos métodos). Los tests de PG real quedan skipped (19). Riesgo de tipos de parámetro en `read_at` no descartable hasta correr con TEST_DATABASE_URL (o en CI). Declarado por keymaker.

### BAJA
- B-1 En `purgeFinderContacts` la purga de contadores diarios está en el mismo `try` antes del bucle de borrado de contactos (maintenance-use-cases.ts:530-533): si `purgeDaysBefore` falla, la purga de datos personales de 45 días se salta esa pasada (se reanuda en la siguiente, cadencia 15 min). Convendría aislarla o ponerla después.
- B-2 El aviso de la UI dice "Hasta 3 envíos por hora" y omite el tope de 10/día que sí declara la privacidad §13 y el mensaje de 429 (finder-contact-texts.ts `FINDER_NOTICE` fila "Límite"). Consistencia menor.
- B-3 Canal de supresión: la UI lleva "contacto@tipi.pet" literal (finder-contact-texts.ts) y la privacidad usa el marcador `{contact}`; si el parámetro cambia, divergen.

### INFO
- I-1 Redacción literal de §13 y del aviso (incl. "copias de seguridad hasta 14 días") la debe confirmar Neo (declarado por keymaker).
- I-2 `GET /finder-contacts` devuelve 403 a visible-no-titular (contrato 0.1.1) mientras leer/borrar dan 404; coherente con el contrato.
- I-3 t3618 Opción A mantiene `toEqual` exacto; la lista `SIN_PROTOTIPO` es una excepción explícita y auditable.
- I-4 Sin cambios en src/ ni tests/ por esta auditoría.
- I-5 T3650..T3659: actas de auditorías previas existentes en claude/ (informe-trinity-T3658, dictamen-rama-T3659, veredicto-oracle-bloque-g); las dos ALTA de rama (aviso en UI y privacidad) quedan resueltas en 4bb3e0e. Ninguna tarea marcada [x] por agentes (T3650, T3653..T3660 siguen `[ ]`; T3651/T3652 `[x]` por Neo).

## Siguiente paso
Resolver M-1 (architect + commit de firmas) y, si es posible, M-2 en CI; luego Neo cierra T3660 y confirma la redacción legal. Sin necesidad de nueva ronda de /oracle por BAJA/INFO.
