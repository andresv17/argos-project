# Veredicto /oracle — regresiones paso 1 (worktree argos-wt-023, rango 3bcf6c5..HEAD, 14 commits) — 2026-12-12

**Veredicto global: PASS CON CONDICIONES** (0 CRIT, 0 ALTA, 1 MEDIA, 2 BAJA, 3 INFO). Solo lectura; sin cambios de código; sin [x]; sin push.

## Veredicto por commit
| Commit | Veredicto | Evidencia |
|---|---|---|
| a7be525 contratos 0.2.0 | PASS | sha256 email-invitations-0.2.0 = f1b7ae59...a022f y care-action-photo-0.2.0 = bfd58217...aae9d (coinciden). README: +4 líneas (2 filas de tabla, 1 nota + línea en blanco), sin otro cambio. |
| e1322fe pet-card-render | PASS (BAJA-1) | Sin `fetch` ni `setTimeout` directos: usa `browserScheduler.after` (pet-card-render.ts:326, 372) y `fetchImageBlob` (:375). `signal` opcional en media-api.ts:136-139; sin señal el objeto de opciones es idéntico al previo. |
| fc70b27 mover email-cipher | PASS | Renombre 100 % similar (0 líneas cambiadas en el módulo: AAD y fallo cerrado intactos). Sin imports residuales a `domain/invitations/email-cipher`. `src/domain` ya no importa `node:crypto` (solo menciones en comentarios). Puerto `InviteEmailCipherPort` sigue en `src/application/ports/invite-email-cipher.port.ts`. layer-dependencies ya no reporta cipher. |
| 94b2864 audit-secret | PASS | Diff de 1 línea (la corrida de producción): solo añade ARGOS_INVITE_EMAIL_ENC_KEY, ARGOS_INVITE_HMAC_SECRET, ARGOS_UNSUBSCRIBE_HMAC_SECRET, ARGOS_SUPPRESSION_HMAC_SECRET. 0 aserciones tocadas. Las 4 son obligatorias en producción en el código vigente (invite-email-enc-config.ts:46, invite-hmac-config.ts:27, email-lists-config.ts:47). |
| 765b501 build-server | PASS | Filtro: descarta solo líneas vacías o que empiezan por `[email] `; toda otra línea de stderr sigue fallando. Los avisos provienen de server.ts:207 y :218 (console.warn con ese prefijo). |
| 4101f53 postgres part3 | PASS | `RepositorySet` real (src/application/ports/repositories.port.ts) tiene 62 claves; el spec pasa. |
| 4e4e5f8 t1407 | PASS (INFO-3) | Excepción acotada a un único archivo `pet-card-render.ts`, mismo patrón que t2618; el test sigue prohibiendo lime fuera de tailwind.config.ts en el resto. |
| 0f15c23 paleta | PASS CON CONDICIÓN (MEDIA-1) | Solo clases CSS (marker:text-terracota a marker:text-primary; text-white a text-cream sobre bg-primary en NotificationEmailPreferences.tsx:127,159 y PasswordResetPage.tsx:162). Sin cambio de comportamiento. Coherente con la regla Bosque+Crema. Cambio visual: requiere ojo de /sati. |
| f466a58, 79b227f, 430a6a7, 5298d0d, 7ad59f8, b38fe25, 965b877 (5 specs cov23-*) | PASS | 1228 líneas, 5 archivos, 58 `it`. Oráculos fuertes: códigos exactos (ERR-*), filas persistidas, correos enviados, claves de storage. 0 `toBeDefined`/`toBeTruthy`; los 4 `toBeUndefined` son aserciones de estado concreto, no únicas del caso. Los 3 `not`/`toBeUndefined` restantes verificados en contexto. verify-oracles: 0 débiles. |

## Hallazgos
| ID | Clase | Archivo:línea | Descripción |
|---|---|---|---|
| MEDIA-1 | MEDIA | NovedadesPage.tsx:100; NotificationEmailPreferences.tsx:127,159; PasswordResetPage.tsx:162 | Cambio visual de paleta (marcador y texto de botón/icono). Sin lógica. Pasar por /sati para visto bueno; no bloquea. |
| BAJA-1 | BAJA | media-api.ts:137 vía pet-card-render.ts:375 | `fetchImageBlob` invoca `notifyActivity()`; ahora la carga de la foto del carné cuenta como actividad de la persona (antes no). Es acción de la persona (descargar carné), efecto benigno; documentar o aceptar. |
| BAJA-2 | BAJA | pet-card-render.ts:366 | `loadPetCardPhoto` cambió el tipo del parámetro `fetcher` (ahora `fetchImageBlob`'s) y ya no distingue `response.ok` falso de excepción: ambos dan `failed` (igual que antes). Sin impacto. |
| INFO-1 | INFO | mensajes de f466a58 y 79b227f | Mencionan t3801/t3802 aunque los archivos son cov23-*. No se reescribe historia. |
| INFO-2 | INFO | tests/unit/application/cov23-* | cov18-* viven en tests/unit/ (raíz); cov23-* en tests/unit/application/. Convención de nombre coherente, ubicación distinta. |
| INFO-3 | INFO | t1407 | La excepción del canvas del carné queda comentada y limitada a un archivo. |

## Gates (desde el worktree, etapa 1 dirigidos)
- `npx tsc --noEmit`: 1 error, `PetsPage.tsx(669,192)` (`scrollSignal`), PREEXISTENTE: PetsPage.tsx no fue tocado por los 14 commits (0 líneas de diff vs 3bcf6c5); proviene del WIP de Neo (FinderContactsPanel en el árbol principal). No introducido.
- `npx vitest run` con 31 archivos explícitos (tocados, nuevos, dependientes de pet-card-render/media-api/Novedades/Preferencias/Reset/cipher, más layer-dependencies y presentation-architecture): 29 archivos pasan, 2 fallan; 361 tests pasan, 2 fallan, 1 skipped (364).
  - Fallo 1 `layer-dependencies.spec.ts` [INV-ARCH-004]: `src/domain/novedades/novedades-content.ts -> ../../../content/novedades.json (fuera-de-src)`.
  - Fallo 2 `presentation-architecture.spec.ts`: NovedadesFooterLink.tsx, novedades-seen.ts y NovedadesPage.tsx importan `domain/novedades/*`.
  - Ambos son exactamente el ítem 2b de novedades (bloqueado, decisión de Neo). Ninguno toca archivos de estos 14 commits. 0 fallos nuevos.
- `bash scripts/verify-oracles.sh`: 1259 archivos, 0 débiles, CUMPLE.
- `bash scripts/verify-traceability.sh --feature 023`: 201/201 IDs, spec a tasks 179/179, pureza 0 violaciones, CUMPLE.
- Sin cambios en `src/generated/**`, spec.md, tasks.md, plan.md, data-model.md ni contratos APPROVED existentes (solo se añaden los 2 YAML 0.2.0 y 4 líneas de README).

## Condiciones
1. /sati revisa MEDIA-1 antes del merge a la rama de feature.
2. Mientras no se resuelva el ítem 2b de novedades (decisión de Neo), esos 2 specs seguirán rojos; no es regresión de este paso.
