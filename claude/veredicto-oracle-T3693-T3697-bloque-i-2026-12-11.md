# Veredicto Oracle — Bloque I, foto opcional del cuidador (T3693..T3697) — 2026-12-11

Rama `023-invitaciones-carne-novedades`. Commits auditados: `d79c4b1` (T3693), `eebfc70` (T3694), `da6d1a6` (T3695), `2860278` (T3696), `3881e05` (T3697). Fuente de verdad: `care-action-photo-0.1.0.openapi.yaml` (APPROVED).

## Veredicto: PASS CON CONDICIONES (0 CRIT, 0 ALTA, 0 MEDIA, 3 BAJA, 3 INFO)

## Gates de etapa 1 (CLAUDE.md §7.1; sin test:gate, sin carpetas enteras)
- `npx tsc --noEmit`: exit 0.
- vitest dirigido, 9 archivos (care-action-photo-023, care-action-photo-memoria-023, t3694-foto-cuidador-023.api, t3696-foto-cuidador-ui-023, schema-parity, sqlite-repositories, postgres-pool, t831, media-keys-escena-006): 178 verdes, 2 omitidos (PG real), 0 fallos.
- `verify-oracles.sh`: 1241 archivos, 0 debiles, CUMPLE. `verify-traceability.sh --feature 023`: CUMPLE (pureza 0).
- Preexistente, fuera de alcance: `tests/security/exploits/ui-invitation-logs.security.spec.ts` (Bloque H); no se ejecuto ni se atribuye a este bloque.

## Verificacion contra el contrato (en disco)
- Orden de guardas de `POST /api/care-links/photo` (`care-links.routes.ts` + `care-action-photo-use-cases.ts`): X-Argos-Request (global) -> limite por IP (hook del espacio) -> disponibilidad (404 uniforme `ERR-ENL15-LINK-NOT-FOUND`) -> tipo multipart (415 en `onRequest`, antes de leer el cuerpo) -> 413 por `bodyLimit` (2 MiB + 16 KiB, mapeado a `ERR-FOT23-TOO-LARGE`) -> 400 multipart estricto (`MultipartFormError`) -> token 404 uniforme (`precheckToken`) -> limite por token (`afterToken`) -> cuota 429 -> accion propia del enlace y ventana 404 uniforme -> 409 -> saneo 413/415. Coincide con el contrato. CUMPLE.
- Control apagado: el caso de uso corta primero (404 uniforme) en los 4 endpoints; el de enlace ademas en `onRequest`, antes de leer. Default `false` en config (`=== 'true'` exacto) y UI (`CARE_PHOTO_UI_ENABLED = false`). Prueba `sin carePhotoEnabled ... no se escribe nada` en verde. CUMPLE.
- `purgeAfter = min(creacion+90 d, fines de acceso)` (`carePhotoPurgeAfter`; enlace: vencimiento y revocacion; cuenta: `care_until` inclusivo a las 00:00 Bogota del dia siguiente, titular solo 90 d). Recalculo al revocar: `capPurgeForLink` (recordRevoked) y `capPurgeForUserOnPet` (retiro de acceso y `care_until`), solo hacia abajo (`hard_purge_at > at`). Pruebas de revocacion y de 90 d en verde. CUMPLE.
- Cuota 10/dia por `user:<id>` o `link:<id>`, dia Bogota, `bumpDay` solo en la transaccion final tras insertar; 409/413/415 salen antes y no consumen; se re-verifica bajo candado de la mascota. CUMPLE.
- Saneo: reutiliza `sanitizeAvatarImage` (2 MiB, 64..4096 px, 8 MP, EXIF/GPS fuera por lista blanca, valida la salida, sin recompresion ni libreria nueva). CUMPLE.
- Clave `care/<petId>/photo/<objectId>` en `media-keys`, guardas de adaptador y conciliacion (`care/` con `existsByObjectKey`); tabla propia, no toca `pet_media`. CUMPLE.
- Paridad: PG 0074 y SQLite 0078 identicas salvo `STRICT` y el comentario de equivalencia; repos PG/SQLite/memoria con el mismo puerto. `schema-parity` en verde.
- `privacy-content.ts`, `contracts/**`, `src/generated/**`: sin diff en `d79c4b1~1..3881e05`. Archivos de Neo sin tocar.
- Textos de retencion: constantes `*_PENDING` marcadas "PENDIENTE DE APROBACION DE NEO" (cuenta, titular, aviso del dueno); el de enlace es el del contrato (h). UI apagada.

## Hallazgos
- BAJA-1 (413 por dimensiones contado como 415): `sanitizeAvatarImage` devuelve `INVALID` para lado fuera de 64..4096 o > 8 MP y `sanitizeCareActionPhoto` lo mapea a `UNSUPPORTED` (415 `ERR-FOT23-UNSUPPORTED-TYPE`). El contrato NO fija codigo para dimensiones: define 413 solo para > 2 MiB y 415 para "firma no JPEG/PNG/WebP, animada o ilegible"; `x-sdd-derived (e)` dice "rechaza con 413 lo que supere 2 MiB". Por tanto 415 es admisible, pero no esta escrito; no hay que cubrirlo con 413. Accion: decision de Neo/Architect de una linea en el contrato (o dejarlo documentado como asi); sin cambio de codigo.
- BAJA-2 (cobertura): no hay prueba dirigida del limite por token ni por IP (429 `ERR-RATE-LIMITED`) en `POST /care-links/photo`, ni del orden X-Argos-Request/IP frente a la disponibilidad. El codigo es correcto por lectura (hook de IP del espacio y `afterToken`), pero el orden de guardas queda sin pin. Sugerencia a keymaker en el cierre de bloque, no bloquea.
- BAJA-3 (PG real no ejecutado): las pruebas PG reales siguen omitidas (sin `TEST_DATABASE_URL`); la paridad de 0074 y de `postgres-care-action-photo-repository` (`ANY($3::text[])`, `ON CONFLICT`, `rowCount`) esta validada solo por lectura y por `schema-parity` (texto). Queda como diferido de paridad PG (mismo patron aceptado en 022). Debe correrse antes de activar en produccion.
- INFO-1: `canSee`/listado cubren titular (principal y co-propietarios) y el cuidador propio con `BASIC_LOG`; el contrato menciona "miembros del hogar con acceso a la mascota": en el codigo equivalen a titular via `isOwnerOfPet`. Confirmar que no existe un tercer rol con lectura.
- INFO-2: el 429 de cuota precede al 404 de accion ajena en cuenta y enlace; coincide con el orden del contrato para el enlace y no revela existencia de la accion (solo con token valido).
- INFO-3: el registro `claude/registro-proceso-argos.md` tenia cambios sin confirmar de otros roles; la linea de Oracle se anexo sin tocar las ajenas y NO se incluyo en el commit (solo veredicto y `log-oracle.md`).

## Condiciones
1. Textos de retencion (cuenta, titular, aviso del dueno) y Politica de Privacidad (H-RAMA-FOT-03): decision de Neo antes de activar `ARGOS_CARE_PHOTO_ENABLED` y `CARE_PHOTO_UI_ENABLED`.
2. Correr las pruebas PG reales de 0074 antes de activar.
3. Neo decide BAJA-1 (codigo de dimensiones).

Sin push, sin `[x]`.
