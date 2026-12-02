# Acta Oracle 015 Bloque C (GH #88, T2030..T2039) — cierre de implementación

Fecha 2026-11-29 · Rama 015-invitaciones-cuidador-qr-admin · HEAD 88baae9 · Rango 9cfb7f3..88baae9 (8 commits)

## Veredicto: CUMPLE CON RESERVAS — CRIT 0 · ALTA 0 · MEDIA 0 · BAJA 4 · INFO 3

## Gates etapa 1 (ejecutados en disco)
| Gate | rc |
|---|---|
| npx tsc --noEmit | 0 |
| vitest dirigido (14 archivos: t2032 api x3, purga, SPA x2, t1617, t1188 api/unit, t1191, guardas ui-invitation-logs, session-client, no-unstable-default-api-prop, t2021) | 0 — 156 verdes, 6 omitidas (motor PostgreSQL no habilitado local) |
| bash scripts/verify-oracles.sh | 0 (746 archivos, 0 débiles) |
| bash scripts/verify-traceability.sh --feature 015 | 0 (pureza 0 violaciones) |
No se corrió test:gate ni e2e (T2038 pendiente).

## Verificación por punto
1. Autocompletado (invitations-sent-use-cases.ts:90-110, invitee-search-policy.ts): mínimo 3 NFC/trim/minúsculas, 8 co-propiedad (INVITEE_SEARCH_MAX_RESULTS_PET) y 5 Tipi (sin cambio), solo ACTIVE en SQL (sqlite/postgres `account_status='ACTIVE'`) y en política, prefijo literal (substr/LEFT, sin LIKE), exclusiones principal y titulares. Tope 300 por usuario e IP (:70-80): HMAC con prefijo de dominio y día Bogotá, `ipLimitKey` (/64), ámbito INVITEE_SEARCH_DAILY_IP, retención 2 días (maintenance-use-cases.ts), el 429 lanza antes de `record` (sin registro), cobro en transacción propia que confirma aunque el 422 llegue después. Migraciones 0043/0039: CHECK xor usuario/IP, HMAC 64 hex, IP nunca en claro. CUMPLE (ver H-C1, H-C4).
2. Filas: 202 uniforme (co-ownership-use-cases.ts:154-157 inserta fila no resuelta para inexistente o no elegible; real para elegible); 409 ALREADY-OWNER (:90) preexistente de 012; cancelación solo titulares, id ajeno o fila ACTIVE/LEFT/... = mismo 404, `requireOwner` antes de todo; N2=A y C1 (username null + ownerNotice) calculados en servidor antes de serializar (:121-137) para filas reales y no resueltas; minúsculas; EDGE-015-057 aceptar recomprueba cuenta ACTIVE (:196-198); EDGE-015-059 `effectiveCoOwnerStatus`. CUMPLE.
3. C10/D2: `GetPetOwnershipUseCase` (co-ownership-use-cases.ts:355-356) ya no emite INVITED/EXPIRED, ni username ni userId de pendientes; `pendingInvitations` entero 0..2 igual para todo titular. Pruebas t2032-propietarios-c10 (4) y t1617 verdes. CUMPLE (H-C3).
4. Purga: paso nuevo en purgeOwnershipData (maintenance-use-cases.ts:288-298): no resueltas con MIN/LEAST(expires_at, cancelled_at) y pet_co_owners DECLINED/CANCELLED/EXPIRED o INVITED vencida nunca tocada (R-1) a 30 días; LEFT/PROMOTED/ENDED siguen a 90; idempotente (DELETE por predicado). SQLite y memoria verdes; PostgreSQL por lectura de SQL equivalente, ejecución omitida (H-C4).
5. C7: la exportación (backup) no lee `coOwnerUnresolved` ni `pet_co_owners`; `eraseAccountInTransaction` llama `deleteForInviter` (+FK cascade). Prueba (20) verde.
6. HTTP: CSRF (plugin) → 401 (requireSession) → 404 (potestad dentro del caso de uso) → 429 → 422; onSend con regex añade `private, no-store` también en 204 y 4xx; el serializador de logs usa `routeOptions.url` (plantilla), el prefijo q no se escribe (cloud-logging.ts:128). CUMPLE.
7. SPA: CoOwners.tsx ya no pinta «Cancelar invitación a @username» (el cancelar sale de SentInvitations, `canCancel`); marcador por `ownerNotice`; «Vencida»; 429 único «Demasiadas búsquedas, prueba más tarde»; props memoizadas (useMemo en CoOwners y HouseholdsPage); AbortController en runner. Barrido de líneas añadidas en src/presentation: 0 setTimeout/addEventListener/visibilitychange/pageshow/almacenamiento nuevos; guardas verdes. CUMPLE (H-C2).
8. Deuda: DEUDA-015-TIPI-EXPIRA documentada en spec.md EDGE-015-059, tasks.md T2033 y feature-015-limits.ts; placeholder `cuenta.eliminada` documentado (spec EDGE-015-058, decisión Architect Caso B). Sin comportamiento no declarado.

## Hallazgos
- H-C1 BAJA — invitations-sent-use-cases.ts:101. La lista `live` excluye de las sugerencias a cuentas con fila real INVITED aunque las haya invitado OTRO titular (enmascaradas por C1/N2): un titular que barre prefijos puede deducir invitados ajenos (banda 300/día en vez de 5/día del 409). Es coherente con el 409 de 012 (EDGE-012-001) pero la spec exige "ni relaciones ajenas" (REQ-INV15-004). Sugerencia: excluir solo principal y ACTIVE (que todo titular ya conoce). Lo decide Architect/Neo, no bloquea.
- H-C2 BAJA — HouseholdsPage.tsx:679 y :276. «Invitaciones enviadas» del Tipi vive dentro de InviteForm, que solo se monta con isHouseholdOwner; el contrato 0.3.0 y la ruta autorizan también a ADMIN y T2038 prueba el rol ADMIN. Resolver o declarar antes del e2e.
- H-C3 BAJA — co-ownership-use-cases.ts:355. `coOwners` filtra solo ACTIVE; el contrato 0.2.0 permite ACTIVE/PROMOTED. Subconjunto seguro; ajustar el comentario del contrato o el filtro.
- H-C4 BAJA — invitations-sent-use-cases.ts:75-80 y t2032-purga (6 omitidas). El conteo y el registro del tope diario no son atómicos entre peticiones concurrentes (en PostgreSQL READ COMMITTED puede exceder ~300 por unas pocas); la cifra es "~300", sin impacto de privacidad. La paridad PostgreSQL de la purga no se ejecutó en local; depende de CI.
- INFO-1: D4 dice 409 solo para ACTIVE, pero co-ownership-use-cases.ts:90 también lanza para INVITED (preexistente de 012; EDGE-015-056 declara que INVITED no cambia). Invitar dos veces al mismo username distingue existente (409) de inexistente (202): residual de 012 acotado a 5/día.
- INFO-2: con más de un titular la invitación pasa por solicitud sellada (012) y no deja fila en la lista saliente hasta aprobarse; no cubierto por INV-INV15-001 literal.
- INFO-3: contrato de 012 pet-co-owner 0.2.0 sigue DRAFT pendiente de firma de Neo (Dep. adicional de T2033).

## Estado
Sin [x] ni APPROVED marcados; sin commits ni push; src/tests/specs intactos. Pasa a REVIEW; faltan T2036 (/seraph), T2037, T2038 (e2e) y T2039 antes de cierre del bloque; la firma de Neo de 012 0.2.0 sigue pendiente.
