# Veredicto Oracle T3700 — Cierre del Bloque I, foto del cuidador (feature 023)

Fecha: 2026-12-11. Rango auditado: d79c4b1..7e7c9e0 (más 44be073). HEAD: 7e7c9e0. Correcciones: c61a5c8 (ALTA-1), 4465514 (ALTA-2), 0fc094e (MEDIA-1), f322a5a (B-3), c7224e5 (B-4, BAJA-2), 7e7c9e0 (bitácora).

## Veredicto: PASS CON CONDICIONES
0 CRIT, 0 ALTA, 0 MEDIA, 1 BAJA nueva, 3 decisiones de Neo abiertas, 1 condición de activación (PG real).

## Gates de etapa 1 (CLAUDE.md §7.1)
- `npx tsc --noEmit`: exit 0.
- vitest dirigido (maxForks 2), 16 archivos: 301 verdes, 9 omitidos (los de PG real), 0 fallos. Archivos: care-action-photo-023, care-action-photo-memoria-023, care-photo-retencion-correcciones-023, t3694-foto-cuidador-023.api, t3696-foto-cuidador-ui-023, schema-parity, sqlite-repositories, account-deletion (unit y api), use-cases.households, households.api, ownership-transfer, co-ownership.api, cov18-chip-dispute-admin, chip-dispute-012, assignments-ownership.api.
- `verify-oracles.sh`: 1242 archivos, 0 débiles, CUMPLE.
- `verify-traceability.sh --feature 023`: CUMPLE (179/179 spec→tasks, pureza 0).
- No se corrió `test:gate`, ni carpetas enteras, ni terraform/gcloud. `ui-invitation-logs.security` (Bloque H) ignorado por instrucción.

## 1) Correcciones verificadas en disco
- ALTA-1 (c61a5c8): `eraseAccountInTransaction` ahora llama `recordRevoked(repositories, revokeActiveOfCreator(...), {revokedAt: now, reason: 'ACCOUNT_DELETED'})` (traza + `capPurgeForLink` + aviso) antes de `users.delete`. Cubre la regla «la baja de la cuenta autora cae al vencimiento de la revocación». CONFORME.
- ALTA-2 (4465514): `care-photo-access-loss.ts` evalúa `careAccessOf` con el estado POSTERIOR a la mutación (titular o `canLogCare` ⇒ no se acota; si otra vía sigue dando acceso efectivo no se pierde la foto). Llamado en: salida/expulsión (`endMembership`, miembro y CAREGIVER que quedan en mascotas retiradas), cambio de rol (`ChangeMemberRole`), desasignación (`UnassignPetFromHousehold`), retirada del co-propietario saliente (`withdrawDepartingOwner`), pérdida de co-propiedad (`applyLeave`, `executeDecision` de disputa), transferencia con poda, y baja a `VIEW_ONLY` (`SetCaregiverAccess`). Misma transacción en todos. CONFORME.
- MEDIA-1 (0fc094e): `enqueueObjectsOfPet` incluye `care_action_photos.object_key` en memoria, SQLite y PG (UNION ALL); `listObjectKeysByUser` en los tres adaptadores y usado en la baja de cuenta (cola `DELETE` en la misma transacción, claves a `objectKeys`). CONFORME.
- B-3 (f322a5a): `bumpDay(scope, day, limit)` atómico (`ON CONFLICT DO UPDATE ... WHERE uploaded < limit`; PG por `rowCount`, SQLite por `changes`, memoria por comparación). Si no hay cupo lanza `ERR-FOT23-DAILY-LIMIT`; el `catch` externo encola `DELETE`, borra el objeto y re-lanza (compensación); la transacción revierte la fila insertada. La cuota solo suma en subidas aceptadas. CONFORME.
- B-4 y BAJA-2 (c7224e5): pruebas de `POST /care-links/photo` para 403 sin `X-Argos-Request`, 429 por IP, 429 por token y chunked sobre el límite (413), en t3694 (19 verdes). CONFORME.

## 2) Efecto observable: el titular pierde el 404 tras bajar a VIEW_ONLY
Confirmado y es consecuencia intencional de la definición de acceso efectivo. La baja a `VIEW_ONLY` termina el acceso que autorizó la subida; `purgeAfter` pasa a `now`, el listado/lectura filtran por vigencia y el barrido borra fila y objeto. El YAML APPROVED `care-action-photo-0.1.0` (x-sdd-derived (b)) ya dice que al revocar el acceso `purgeAfter` se recalcula a la hora de la revocación y el barrido borra fila y objeto; la nota editorial del README (44be073) y REQ-FOT23-003 enumeran la «baja de nivel» entre las causas de fin. El texto de lectura (GET) remite a los «permisos existentes» y solo afirma que VIEW_ONLY no ve; no promete al titular una foto ya vencida. No hay contradicción con el contrato. Es el efecto de purgar, no de ocultar, y la prueba t3694 lo fija de forma explícita.

## 3) Desviación 4 de keymaker: cascada de baja de hogar
Confirmada con un alcance mayor al reportado. No recalcula las fotos de los cuidadores:
- (a) `eraseAccountInTransaction`: `assignments.deleteForHousehold` + `deleteWithMemberships` de `plan.cascadeHouseholdIds` (account-use-cases.ts:379-384).
- (b) `DeleteHouseholdUseCase` (household-use-cases.ts:~537-541), iniciado por el propietario del hogar, tampoco llama a `capCaregiversOfHouseholdOnPet`. Keymaker no lo mencionó; el hallazgo es de Oracle.
Efecto: tras borrar el hogar, los CAREGIVER pierden el acceso pero `purgeAfter` de sus fotos conserva el valor previo (tope 90 días o `care_until`) en vez de acotarse a `now`. La foto solo la ven titulares; el cuidador ya no la ve. Clasificación: **BAJA (H-ORC-FOT-01)**: viola la regla de fin del REQ-FOT23-003 pero acotado a 90 días, sin ampliar quién ve, y con el interruptor apagado. No bloquea la activación por sí mismo; se recomienda cerrarlo antes de activar (llamar a `capCaregiversOfHouseholdOnPet` por cada mascota asignada, antes de borrar asignaciones, en ambas rutas) o aceptarlo expresamente (Neo). Si la Política de Privacidad promete borrado al perder el acceso, subiría a MEDIA.

## 4) Decisiones de Neo (siguen abiertas, no son defectos)
- MEDIA-2 (acción deshecha): sin tocar en este rango; abierta.
- ALTA-3 (Política de Privacidad sin la foto del cuidador, H-RAMA-FOT-03): `privacy-content.ts` sin diff; abierta. Bloquea activar en producción.
- Textos de retención `_PENDING` (`CARE_PHOTO_OWNER_NOTICE_PENDING`, `care-photo-view.ts`): siguen PENDIENTES; abiertos.
- BAJA-1 de Oracle (415 para dimensiones fuera de 64..4096 px / 8 MP, contrato dice 413/415 sin precisar): sin cambio; abierta.
- Flags: `ARGOS_CARE_PHOTO_ENABLED` (`app-config.ts:648`, solo la cadena exacta `true` enciende) y `CARE_PHOTO_UI_ENABLED = false` (`care-photo-view.ts:13`). Ambas apagadas por defecto; ningún commit del rango las activa.

## 5) Contratos y archivos ajenos
- `git diff d79c4b1~1..HEAD` en `specs/`: solo `contracts/README.md` (nota editorial) y `spec.md` (REQ-FOT23-003). Ningún YAML/JSON de contratos APPROVED modificado; `src/generated/` sin diff; `privacy-content.ts` sin diff.
- Archivos de Neo (`FinderContactsPanel.tsx`, `finder-contact-texts.ts`, `notification-routes.ts`, `t3656-contacto-lector-ui-023.spec.ts`, `.claude/settings.json`) aparecen solo como modificados sin commitear; ninguno está en los commits del rango.

## 6) Paridad PG (condición de activación, no defecto)
La migración PG 0074 y el SQL PG de `bumpDay` (UPSERT con `WHERE`), `listObjectKeysByUser`, `enqueueObjectsOfPet` (UNION ALL) y `capPurge*` NO se ejecutaron en PostgreSQL real (las pruebas PG están omitidas; schema-parity cubre la paridad estructural 0074/0078). **Condición para activar**: correr la suite PG real (o el recorrido T3790 con PG) antes de encender `ARGOS_CARE_PHOTO_ENABLED`. El código SQL es coherente con el de SQLite (rowCount ↔ changes).

## Hallazgos por severidad
- CRIT: 0. ALTA: 0. MEDIA: 0.
- BAJA: H-ORC-FOT-01 (cascada de baja de hogar, cuenta y `DeleteHouseholdUseCase`, sin recalcular fotos de cuidadores).
- INFO: `[x]` de T3693..T3700 no marcado (potestad de Neo); la prueba t3694 de VIEW_ONLY documenta el efecto.

## Condiciones para activar en producción (todas de Neo o previas a ella)
1. Decisión de Neo sobre ALTA-3 (Política), textos de retención, MEDIA-2 y BAJA-1.
2. Paridad PG real verificada.
3. Cierre o aceptación expresa de H-ORC-FOT-01.

Sin push. Sin `[x]`.
