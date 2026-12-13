# Veredicto /oracle — Bloque G, T3653..T3655 + fix b60c2b7 (2026-12-11)

Alcance: 6d7611e (T3653), 3165683 (T3654), a9aaa55 (T3655), b60c2b7 (fix). Contrato: emergency-finder-contact 0.1.1 (APPROVED). Sin push, sin [x], sin tocar src/tests/contratos.

## Resultado: PASS (0 CRIT, 0 ALTA, 1 MEDIA documental, 2 BAJA, 4 INFO)

## Gates de etapa 1
- npx tsc --noEmit: exit 0.
- vitest dirigido (15 archivos: t3653 x3, t3654 x3, t3655, notification-policy-016, t831, sqlite-repositories, postgres-pool, schema-parity, t3156, t3268, t3311, h07): 237 pasan, 35 omitidos (los de PostgreSQL real), 0 fallan.
- verify-oracles: CUMPLE (0 oraculos debiles). verify-traceability --feature 023: CUMPLE.
- NO ejecutado: PostgreSQL real; la paridad PG (FOR UPDATE, 0067, SQL $n) esta verificada solo por lectura y por schema-parity estatico.

## 1. T3653 — cumple 0.1.1
- 202 cuerpo fijo {received:true}; 404 uniforme (token invalido/mal formado/QR apagado/guardas de la lectura publica) con PUBLIC_PROBLEM_INSTANCE; 422 con nombre de campo y nunca el valor; 413 por bodyLimit 8192 sin eco; 429 ERR-RATE-LIMITED con Retry-After entero >= 1 (calculado desde el envio mas antiguo de la ventana) y no-store.
- Orden 404 -> 422 -> 429 dentro de una sola transaccion (lockByTokenHash con FOR UPDATE en PG; SQLite serializa escritores). 422 y 429 no dejan fila ni suman al contador; el 429 de la barrera 2 nunca se evalua con QR apagado.
- Respuestas sin datos del dueño. limit_key = HMAC con dominio qrc23:, IP nunca en claro. Cuenta la ventana antes de insertar.
- JSON malformado: 422 solo tras resolver el token (probado en api spec).

## 2. T3654 — correcto
- QR_CONTACT_LEFT categoria HEALTH_QR; destino PET_QR; params solo petName y occurredAt (P_O); dedupeKey = id del contacto, sin coalescer; destinatarios = titularsOf (propietario + co-propietarios ACTIVE); post-respuesta y best-effort (no altera el 202).
- GET /pets/{petId}/finder-contacts: requireReadablePet (404 si no visible) y luego ERR-ACC-FORBIDDEN 403 si no es titular; vista sin ids ni limit_key; private, no-store.

## 3. T3655 — correcto
- purgeExpired borra por expires_at <= ahora, en lotes de 200 con lock_timeout 2 s y presupuesto 10 s; clearLimitKeysBefore anula limit_key con created_at < ahora-2h; envuelto en try/catch con reportMaintenanceFailure (solo nombre de error); nunca lanza (probado: fallo y reanudacion).

## 4. cloud-logging
- SENSITIVE_FIELDS incluye contact, displayname y note (comparacion en minusculas, line 146). OK.

## 5. b60c2b7 — la excepcion de h07 es una relajacion LEGITIMA
- La llamada exacta (console.error con texto fijo y error instanceof Error ? error.name : typeof error) esta en user-existence-trace-maintenance.ts:15; la excepcion exige coincidencia literal de archivo y llamada y el test verifica que no quede obsoleta; no oculta ningun fallo (el error se sigue emitiendo con su tipo y la pasada reintenta). Lo que cambia los tres specs de migraciones (posicion -> prefijo) conserva el contenido exacto afirmado.
- Conviene: mantenerla. Mejora opcional (BAJA-2): sustituir ese console.error por reportMaintenanceFailure, como hace purgeFinderContacts, y retirar la excepcion; no bloquea.

## Hallazgos
- MEDIA-1 (documental, para Neo en 0.2.0): el GET 200 de 0.1.1 describe "Lista con displayName, contact, note, createdAt" sin esquema; el codigo devuelve el envoltorio {contacts:[...]}. Fijar en 0.2.0 el esquema {contacts: [...]} (mas id y readAt segun el borrador). Hallazgo de contrato, no de codigo.
- BAJA-1: el 429 de la barrera 1 (30/min por IP, hook onRequest existente) puede preceder al 404 incluso con QR apagado; el contrato 0.1.1 lo admite ("barrera general"), pero la frase "nunca 429" aplica solo a la barrera 2. Precisar la redaccion en 0.2.0.
- BAJA-2: ver punto 5 (console.error unificable).
- INFO-1: 413 se emite en el parser antes de resolver el token; no distingue QR encendido/apagado, no filtra informacion.
- INFO-2: paridad PG sin ejecutar (35 omitidos); correr en el cierre con PG real.
- INFO-3: trailers Co-Authored-By de los commits dicen Haiku 5.5; solo metadato.
- INFO-4: T3653..T3655 siguen sin [x] (potestad de Neo); T3656 (UI) y acciones leido/borrar de 0.2.0 pendientes.

No se repite ronda por BAJA/INFO.
