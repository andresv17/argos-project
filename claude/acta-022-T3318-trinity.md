# Acta 022 T3318 — Revision de seguridad Bloque F (#34, sugerencias) — /trinity
Fecha: 2026-12-08. HEAD 7b3f178 (rango 1df5a22..HEAD). Una ronda, solo lectura; sin cambios de codigo, sin [x], sin commit. No se ejecuto `npm run test:gate`.

## Veredicto
APTO CON 1 MEDIA (0 CRIT, 0 ALTA, 1 MEDIA, 3 BAJA, 4 INFO). La MEDIA es de coste/disponibilidad (amplificacion de lectura), no de confidencialidad ni integridad.

## Foco 1 — XSS (sin hallazgo)
- Cliente y /admin pintan texto de usuario, titulo publico, nombre/mensaje de personaje y cabecera como nodos de texto React: sin `dangerouslySetInnerHTML`, `innerHTML` ni `href` dinamico en SuggestionsScreen.tsx, SuggestionsPanel/TeamPanel y los *-view.ts (grep vacio). Solo `<img src>` con URL firmada (SuggestionsScreen.tsx:231,300; SuggestionsTeamPanel.tsx:82), todas con `referrerPolicy="no-referrer"`.
- CSP: security-headers.ts:10 `default-src 'self'` (sin `script-src 'unsafe-inline'`): un `<script>` o `onerror` inyectado no ejecutaria; API admin con `default-src 'none'` (admin.routes.ts:40) y `nosniff`. Con host de bucket `img-src` admite solo `https://<bucket>.storage.googleapis.com` (security-headers.ts:26-31).
- Cubierto por t3317-gate-f1-flujo-xss-022.spec.ts (SCRIPT/IMG en todas las superficies).

## Foco 2 — Fotos (conforme, con MEDIA-1)
- Prefijo propio `suggestions/` en OBJECT_KEY (media-keys.ts:14) y LIST_PREFIXES (media-storage-guards.ts:50), UUID v4 forzado (`requireUuid`); el cliente nunca elige la clave.
- preparePhoto (admin-suggestion-operators-use-cases.ts:164-175): <=512 KiB, firma por contenido (JPEG/PNG/WebP), dimensiones/pixeles acotados y `stripImageMetadata` (sin EXIF/XMP). La ruta devuelve 413 sobre 512 KiB (routes:44-48) y solo `SUPER_ADMIN` llega al bodyLimit de 2 MiB (la puerta corre en onRequest, antes del cuerpo).
- URL firmada de lectura con TTL `ARGOS_MEDIA_SIGNED_URL_TTL_SECONDS` (30..900, defecto 300; app-config.ts:264), nombre neutro `foto.<ext>`; falla = `null` sin romper envio.

## Foco 3 — Borrado (conforme)
- Cuenta: `suggestions.user_id ON DELETE CASCADE` (PG 0054); `reconcileSuggestionGroups` en la misma transaccion (account-use-cases.ts:301-303) borra grupos sin autores (recursivo por `merged_into`, hojas primero) y anula `embedding`/`title` de los que continuan (suggestion-retention.ts:19-52); `ai_consents` cae por cascada. Retencion 12 meses constante en codigo (suggestion-retention.ts:62-67), nunca lanza, traza sin PII (:70-71).
- Cabecera: clave fija `suggestions/header/<uuid fijo>` reemplazada en sitio; `suggestions/` NO esta en RECONCILED_PREFIXES (media-keys.ts:89), correcto: de estar, la conciliacion la trataria como huerfana. Borrados explicitos: personaje (use-cases:149-154) y reemplazo de foto (:202,207) via cola `DELETE` + `purgeObjects`.

## Foco 4 — Autorizacion (conforme)
- 12 entradas SUPER_ONLY en admin-role-registry.ts:95-107 (coinciden con las 12 rutas de admin-suggestions.routes.ts:52-78); deny-by-default (ruta no declarada = 404). admin-gate.ts:42-46: otro rol = 403 `ERR-SUG-ADMIN-FORBIDDEN` solo bajo `/api/admin/suggestions`. Orden: CSRF global -> sesion (404) -> rol (403) -> origen ajeno (403) -> 404 recurso -> 422 (forma y regla).
- Auditoria: `objectRef` = id de recurso, `metadata` = solo NOMBRES de campos (suggestion-admin-audit.ts:29-37; cuerpos ya validados con claves cerradas). Sin texto, titulo, nombre de personaje, autor ni correo. El autor nunca sale por la API admin.

## Foco 5 — Rate limit y consentimiento (conforme, con BAJA-1)
- `POST /api/suggestions`: `SUGGEST_IP` 40/h + `SUGGEST` por usuario 10/h (scene-rate-limit.ts:31-32) como `onRequest` antes de tocar la base (suggestions.routes.ts:109-112,129), mas cupos diario/pendientes en transaccion. Consentimiento: version vigente exigida (`ERR-SUG-NOTICE-OUTDATED`), retiro 200 siempre.

## Hallazgos
- MEDIA-1 — Amplificacion de lectura de almacenamiento. `signedPhotoUrl` llama `storage.get(key)` solo para conocer el MIME (admin-suggestion-operators-use-cases.ts:47); el adaptador GCS hace `getMetadata` + `download` completo (gcs-media-storage.adapter.ts:92-94, hasta 512 KiB). Se ejecuta en `GET /api/suggestions/config` (suggestions-use-cases.ts:100, SIN limitador: suggestions.routes.ts:123), en el listado admin (una descarga por personaje, use-cases:62,93) y en cada envio. Cualquier cuenta autenticada puede forzar descargas/egress y latencia en bucle. Correccion minima: derivar el MIME de la extension fija o de `getMetadata` (sin `download`), y/o limitar `config` y cachear la URL firmada hasta la mitad del TTL.
- BAJA-1 — `POST /consent`, `POST /consent/withdraw`, `GET /config|mine|consent` sin limitador (suggestions.routes.ts:123-128); mutaciones idempotentes y con CSRF+sesion; riesgo de carga menor.
- BAJA-2 — `CONTROL` (suggestion-limits.ts:25) deja pasar bidi (U+202E), ancho cero y saltos de linea en nombre de personaje/titulo publico/mensaje; el titulo sale en la zona anonima. Solo lo escribe un `SUPER_ADMIN` (suplantacion visual propia). Igual que BAJA-1 de T3126; coordinar un unico saneo.
- BAJA-3 — PUT de foto de cabecera: `put` en clave fija y auditoria en transaccion posterior sin INTENT (use-cases:248-252); un fallo entre ambos deja la imagen cambiada sin fila de auditoria. Sin DELETE de cabecera (no hay ruta para retirarla).
- INFO-1 — `suggestions/operators/*` no se concilia (decision 3 solo cubre la cabecera): un objeto huerfano solo se limpia por la cola INTENT/DELETE; aceptable.
- INFO-2 — `objectRef` de auditoria guarda ids de sugerencia/grupo que sobreviven al olvido: seudonimos sin vinculo al autor (cascada borra la fila de origen).
- INFO-3 — `urlOrNull` del cliente (web/suggestions-api.ts:76) acepta cualquier cadena como URL de foto; la origina el servidor firmado y la CSP + `<img>` impiden ejecucion; endurecer con `https:` es opcional (el panel admin solo limita a 2048).
- INFO-4 — limitadores en memoria por instancia (leccion 015); `img-src` incluye el bucket solo si hay `mediaHost` (con memoria, imagenes `self`).

## Siguiente
Neo/morpheus: decidir si MEDIA-1 se corrige antes del cierre de F1 (cambio pequeno, revalidacion corta con tsc + vitest dirigido) o se difiere con registro; BAJA/INFO sin nueva ronda de oracle (CLAUDE.md §7.3).

## Revalidacion corta MEDIA-1 (commit a06bdb3, 2026-12-08)

- Veredicto: **MEDIA-1 CERRADA**. Sin nuevos hallazgos CRIT/ALTA/MEDIA.
- `signedPhotoUrl` ahora usa `storage.contentTypeOf(key)` (solo metadatos); ya no llama a `get`. `null` ante ausencia, fallo del almacenamiento (catch) o sin media; TTL, nombre neutro y extension sin cambios.
- Adaptador GCS `contentTypeOf`: solo `getMetadata()`, sin `download`; 404 -> `null`; cualquier otro fallo pasa por `guarded` y se relanza como `MediaStorageUnavailableError(op, FORBIDDEN|OTRO)` (se descarta el error original: sin rutas ni detalles del bucket).
- Prueba `t3318-media1-url-foto-sin-descarga-022.spec.ts`: contra `a06bdb3^` (worktree temporal) 3/4 FALLAN; con la implementacion actual 4/4 pasan.
- Gates: tsc OK; vitest media1 4/4; suites `*suggestion*` 7 archivos, 51 passed/6 skipped; verify-oracles CUMPLE (0 debiles); verify-traceability --feature 022 CUMPLE.
- Sin regresion de seguridad en el resto del diff (puerto, memoria, harness de prueba).
