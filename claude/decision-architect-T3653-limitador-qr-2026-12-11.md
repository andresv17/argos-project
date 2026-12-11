# Decisión /architect T3653 — limitador del contacto del lector QR (2026-12-11)

Feature 023, Bloque G, [GH:#141]. REQ-QRC23-001/003, EDGE-023-008/009, D23-14 (3 envíos por IP y token por hora).

## Opción elegida: (b) contar sobre la propia tabla `pet_finder_contacts`

### 1. Privacidad y retención
- (b) no crea ningún almacén nuevo con IP: la clave del limitador vive en la fila del contacto y muere con ella (purga de 45 días, REQ-QRC23-004). Una sola política de retención, un solo lugar que auditar en /rama (T3659).
- (a) crearía filas en `ip_rate_events` con su propia retención (hoy sin purga atada a 45 días) y un `CHECK` de alcance ampliado; dos almacenes con IP hasheada.
- Cómo se guarda la IP en (b): nunca en claro. Columna `limit_key` (HMAC-SHA256 hex) = HMAC(secreto de IP existente `sharing.ipHmacSecret ?? auditHmacSecret`, `"qrc23:" + ip normalizada (IPv6 a /64) + ":" + token_hash`). Es irreversible sin el secreto, está ligada al token (no sirve para seguir a una IP entre fichas) y no es la HMAC de IP de los otros limitadores (dominio distinto, no correlacionable). Mejora opcional barata: el barrido de purga pone `limit_key = NULL` a las filas de más de 2 h (la ventana es 1 h), así la clave no vive 45 días. IP no resuelta: se cuenta bajo clave fija `qrc23:unknown` (falla cerrada para este endpoint, a diferencia del limitador de lectura; es un POST con escritura).
- Solo cuentan envíos ACEPTADOS (filas escritas); los rechazados (404, 422, 429) no dejan rastro ni suman. Es coherente con 015 («el rechazo no suma») y con la barrera general de 30/min por IP, que sigue en memoria como primera defensa contra inundación (EDGE-023-009).

### 2. Atomicidad con el consumo del QR
- (b): en una sola UoW, se resuelve la ficha por `token_hash` con `SELECT ... FOR UPDATE` sobre `pet_emergency_cards` (guarda `status='ON'`), se cuenta `limit_key` en la última hora, y se inserta la fila. El bloqueo de fila serializa envíos concurrentes del mismo token (sin carrera que permita 4 de 4) y a la vez serializa contra el apagado (EDGE-023-008): o el apagado gana y el POST da 404 uniforme, o el POST escribe antes y el contacto queda guardado con QR aún válido. No quedan filas huérfanas (FK `ON DELETE CASCADE` a la mascota).
- (a): comprobar+registrar en `ip_rate_events` es otra tabla; hay que meterla en la misma UoW o aceptar que un contacto fallido consuma cupo (o al revés, que un contador sume sin contacto). Más piezas para la misma garantía.
- Orden de respuesta: 404 uniforme primero (token/QR), 422 después, 429 al final del chequeo; nunca 429 con QR apagado (no filtra estado).

### 3. Coste de migración y pruebas
- (b): una sola migración `0067` (PG y espejo SQLite) que ya es obligatoria para la tabla: añade `limit_key text` e índice `(limit_key, created_at)`; sin tocar `ip_rate_events`. Pruebas: un spec de repositorio (conteo por ventana, 4.º envío = 429, ventana deslizante, purga que anula la clave), uno de ruta (404 uniforme con QR apagado, 202 de cuerpo fijo, `Retry-After`).
- (a): `0067` de tabla más migración extra del `CHECK` de `scope` (patrón `0006`/`0031`, con riesgo en PG de reescribir constraint) y ampliar el puerto `ip-rate-events.port.ts`, el tipo y sus pruebas de paridad PG, más ajuste de la purga de `ip_rate_events`. Mayor superficie y paridad PG omitida sin `TEST_DATABASE_URL`.
- Límite: el conteo es por IP y token, no total por token; un atacante con muchas IPs no lo supera con este limitador, pero lo contiene el tope general por IP y el saneo (alcance aceptado por D23-14). `Retry-After` se calcula como `created_at` del envío más antiguo de la ventana + 1 h - ahora (mínimo 1).
- Parámetro: constante de dominio `QR_CONTACT_MAX_PER_IP_TOKEN_PER_HOUR = 3` (no entra a `/admin`; evita tocar el catálogo de 44 claves y sus oráculos de conteo).

## ¿Enmienda al contrato 0.1.0?
Sí, menor y solo de precisión (sin campos ni rutas nuevas). 0.1.0 sigue DRAFT sin firma, pero se prefiere el patrón del Bloque F (enmienda DRAFT separada, sin tocar el original):
- 429 sin `Retry-After` ni problema tipado: añadidos header `Retry-After` (entero >= 1), `Cache-Control: no-store` y `application/problem+json` con `ERR-RATE-LIMITED`; se documentan las dos barreras y que solo los envíos aceptados cuentan.
- 404 uniforme con QR apagado (EDGE-023-008): descripción explícita (mismo `ERR-PET-NOT-FOUND`, `instance` `/emergency`, sin decir «apagado»; el 404 gana al 429).
- 413 añadido (tope de cuerpo, sin reflejar valores) y nota derivada (c) sobre atomicidad y purga a 45 días.
Borrador: `specs/023-invitaciones-carne-novedades-pulido/contracts/openapi/emergency-finder-contact-0.1.1.openapi.yaml` (`DRAFT`, `approval: null`, `supersedes` 0.1.0); fila añadida a `contracts/README.md`. YAML validado con `ruby -ryaml`. Neo firma 0.1.0 y 0.1.1 en T3652 (o solo 0.1.1 y descarta 0.1.0).

## Nota para /keymaker (T3653)
Añadir `contact`, `displayname`, `note` a `SENSITIVE_FIELDS` (ya detectado en T3650); `QR_CONTACT_LEFT` con `dedupeKey` = id de contacto; no coalescer.
