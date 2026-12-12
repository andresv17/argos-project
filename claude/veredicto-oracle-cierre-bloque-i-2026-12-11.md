# Veredicto Oracle — Revalidación corta del cierre del Bloque I, foto del cuidador (feature 023)

Fecha: 2026-12-11. Rango: 64648b5 (MEDIA-2), 5c9bb3d (textos aprobados), 5108443 (H-ORC-FOT-01), 8579974 (bitácora keymaker). HEAD auditado: 8579974 (sobre 7e7c9e0/97670bd del veredicto T3700).

## Veredicto: PASS CON CONDICIONES
0 CRIT, 0 ALTA, 0 MEDIA, 1 BAJA nueva (falta prueba de deshacer por enlace), 2 INFO. H-ORC-FOT-01 y MEDIA-2 cerrados; textos aprobados conformes.

## Gates de etapa 1 (CLAUDE.md §7.1)
- `npx tsc --noEmit`: exit 0.
- vitest dirigido (maxForks 2), 27 archivos: 479 verdes, 59 omitidos (PG real y otros), 0 fallos. Incluye care-photo-deshacer-023 (3), care-photo-baja-hogar-023 (3), care-photo-retencion-correcciones-023, care-action-photo-023, care-action-photo-memoria-023, t3694-foto-cuidador-023.api, t3696-foto-cuidador-ui-023, account-deletion (unit y api), households, ownership, assignments-ownership, co-ownership, schema-parity, sqlite-repositories.
- `verify-oracles.sh`: 1244 archivos, 0 débiles, CUMPLE. `verify-traceability.sh --feature 023`: CUMPLE (pureza 0).
- Sin `test:gate`, sin carpetas enteras, sin terraform/gcloud. `ui-invitation-logs.security` (preexistente) no ejecutado.

## (a) MEDIA-2: CONFORME
`purgePhotoOfRevertedAction` (care-photo-access-loss.ts) busca la foto por acción; si existe, `mediaQueue.enqueue(key,'DELETE')` y `careActionPhotos.deleteByIds` dentro de la transacción de la reversión; devuelve las claves. Ambos casos de uso la llaman justo después de `careLog.update`, y las claves se pasan a `purgeObjects` DESPUÉS del commit (`purgeObjects` borra el objeto y retira la fila de la cola; si falla, `recordFailure` y el mantenimiento reintenta sin tope). Sin foto devuelve `[]`: la reversión sin foto no cambia. Atomicidad: reversión, borrado de fila y encolado comparten transacción; si algo lanza, todo revierte (la clave no queda en cola ni la foto borrada). No quedan fila ni objeto huérfanos: si el proceso muere tras el commit, la fila de cola `DELETE` persiste y el barrido la completa. Pruebas: care-photo-deshacer-023 (sin almacén: fila fuera y cola DELETE; con almacén: objeto y fila de cola retirados; sin foto o foto de otra acción: intactas). `await` de `purgeObjects` fuera de la transacción no la alarga.

## (b) Prueba de cascada de baja de cuenta: defensiva, INFO
El tercer caso de care-photo-baja-hogar-023 (DeleteAccountUseCase con hogar en cascada) comprueba 204 y que la foto de la cuenta cae por FK; la guarda de baja impide cuidadores ACTIVE en un hogar en cascada, por lo que el recálculo de `eraseAccountInTransaction` (pares leídos antes, filtrados `userId !== userId`, evaluados tras `deleteWithMemberships`) es defensivo y no se ejercita con cuidadores reales. La cobertura real de H-ORC-FOT-01 está en DeleteHouseholdUseCase (caso 1: foto de la cuidadora cae a `NOW`) y en el caso 2 (pares antes, estado posterior). El orden en ambas rutas es correcto (listar antes, capear tras borrar). Clasificación: **INFO**.

## (c) Prueba de deshacer por enlace (RevertViaCareLinkUseCase): BAJA
No hay prueba que ejerza `RevertViaCareLinkUseCase` con foto (la búsqueda de `careActionPhotos` en pruebas de reversión solo da los cuatro archivos de la ruta de cuenta y el API t3694). El código es simétrico al de cuenta y la función compartida está probada, pero la integración del enlace (`photoKeys` y `purgeObjects` tras el commit) no tiene prueba propia. El veredicto T3700 no la exigía de forma expresa. Clasificación: **BAJA** (no bloquea; añadir un caso en el siguiente lote o aceptar).

## (d) Textos: CONFORMES, con un cambio señalado
- Cuenta `CARE_PHOTO_RETENTION_ACCOUNT` = «Se borra sola cuando termine tu acceso de cuidador a esta mascota o en 90 días, lo que pase primero.»: idéntico al §3 de claude/texto-retencion-foto-cuidador-cuenta-2026-12-11.md y a lo indicado por Neo.
- Titular `CARE_PHOTO_RETENTION_OWNER` = «Se borra sola en 90 días.»: se mantiene.
- Aviso al dueño `CARE_PHOTO_OWNER_NOTICE(fecha)` = «Foto del cuidador. Se borra sola el {fecha} o antes, si se revoca su acceso.». **CAMBIO frente al borrador de /rama** («...si se revoca el acceso de {nombre del cuidador}»): ya no usa el nombre del cuidador. Es coherente con la duda de /rama (nombres de cuentas ajenas) y lo aprobó Neo; debe quedar señalado.
- Enlace `CARE_PHOTO_RETENTION_LINK` sin cambio («...cuando termine tu enlace o en 90 días.»; la variante «lo que pase primero» no entra en la orden). Sin marcadores `_PENDING` en src; CareOccurrences y CarePhoto usan las constantes nuevas; t3696 verde.

## (e) Contratos, flags, archivos de Neo: CONFORME
- `privacy-content.ts`, `contracts/**` y `src/generated/**`: sin diff en 7e7c9e0..HEAD. ALTA-3 (Política) sigue abierta, bloquea activar.
- Flags apagadas: `CARE_PHOTO_UI_ENABLED = false` (care-photo-view.ts:13); `app-config.ts` sin diff (`ARGOS_CARE_PHOTO_ENABLED` solo con `true`).
- Archivos de Neo (FinderContactsPanel.tsx, finder-contact-texts.ts, notification-routes.ts, t3656, .claude/settings.json) fuera de los commits del rango; los cuatro commits no tocan `claude/` salvo log-keymaker.

## Hallazgos por severidad
- CRIT 0, ALTA 0, MEDIA 0.
- BAJA: falta prueba de RevertViaCareLinkUseCase con foto (c).
- INFO: prueba de cascada de cuenta defensiva (b); cambio del texto al dueño frente al borrador de /rama (d).

## Pendientes (de Neo o previos a activar)
ALTA-3 (Política de Privacidad), BAJA-1 anterior (415 por dimensiones), PG real (0074, bumpDay, listObjectKeysByUser, enqueueObjectsOfPet, y ahora `deleteByIds` y cola en PG) antes de encender `ARGOS_CARE_PHOTO_ENABLED`. `[x]` de T3693..T3700: potestad de Neo.

Sin push. Sin `[x]`.
