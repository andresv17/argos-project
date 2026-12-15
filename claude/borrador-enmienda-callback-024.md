# BORRADOR (DRAFT) — Enmienda del callback de Google: tarjeta de fallo Tipi (024, Bloque E, #190, T3993)

Autor: /architect, 2026-12-14. Estado: DRAFT. No es contrato, no esta firmado, no edita ningun contrato APPROVED ni LOCKED. La firma es decision de Neo (Nivel 2).

## 1. Hechos en disco
- Contrato vigente de `GET /auth/google/callback` (`completeGoogleLogin`): `specs/004-catalogos-registros-archivos/contracts/openapi/pet-tracker-api.openapi.yaml` (v3.6.0, APPROVED; heredado de 002). Declara `200 text/html` y `400 $ref Problem` (problem+json). La descripcion dice: "Cualquier fallo responde 400 con el mismo codigo, cuerpo y estado (ERR-AUTH-GOOGLE-FAILED)".
- Implementacion: `google-auth.routes.ts:81-109`; en `catch` limpia `argos_oauth` y relanza; el manejador de errores emite problem+json. `oauth-landing.ts` solo cubre exitos/estados (200) con destinos constantes.
- Tests que fijan el 400 uniforme: `t1120-google-use-cases-008`, `t1125-fallo-uniforme-google-008`.
- Callback de /admin (`009 admin.openapi.yaml`): todo fallo = 404 `text/plain` uniforme, decision deliberada anti-existencia. NO entra en esta enmienda.

## 2. Dictamen (1): el 400 en HTML ¿rompe contrato?
SI. Cambiar el Content-Type del 400 de `application/problem+json` a `text/html` contradice la respuesta `400 $ref Problem` y el texto "mismo codigo, cuerpo y estado". Un 200 con tarjeta de fallo tambien lo rompe (el contrato dice que todo fallo es 400) y ademas haria que fallos reales parezcan exitos para monitoreo y pruebas. Un 302 igual. Ninguna variante de la tarjeta es compatible sin enmienda. Lo que SI es compatible sin enmienda: nada visible (se queda el JSON crudo en el navegador, que es el defecto que Neo quiere corregir).

## 3. Opciones
| Op | Descripcion | Coste | Riesgo |
|---|---|---|---|
| A | Delta contractual MINOR: mismo `400` y mismo `ERR-AUTH-GOOGLE-FAILED`, pero negociado: `text/html` cuando la peticion es una navegacion (`Accept` incluye `text/html`), `problem+json` en el resto. Archivo nuevo `contracts/openapi/google-callback-failure-0.1.0.openapi.yaml` que enmienda al vigente (patron del README 024: ningun contrato 001..023 se edita) | Bajo-medio: 1 YAML, rama en el manejador del callback (reutiliza `applyOauthLandingHeaders` y CSP de INV-024-008), 1 plantilla HTML, tests nuevos; t1120/t1125 no cambian (inject sin `Accept: text/html` sigue en JSON) | Bajo. Cuidar: cuerpo HTML identico para todo fallo (anti-oraculo, INV de fallo uniforme), `Vary: Accept`, no reflejar `error`/`code`/`state`, boton con destino constante, sin script, 429 y 500 sin cambio |
| B | Pantalla de fallo en ruta propia: el callback responde 200 con meta refresh a una ruta constante de la SPA (p. ej. `/acceso-fallido`), como ya se hace con PENDING/REJECTED | Medio: ruta SPA nueva, destino nuevo en `OAUTH_LANDING_DESTINATIONS`, y aun asi enmienda del texto "todo fallo es 400" | Medio. Un fallo responde 200; t1120/t1125 deben reescribirse; el estado deja de distinguir fallo de exito en logs; pierde la uniformidad de estado |
| C | No enmendar; dejar el problem+json | Cero | Incumple lo aprobado por Neo (tarjeta blanca, icono rojo, boton «Volver a iniciar sesion») |

## 4. Recomendacion
Opcion A (delta MINOR, 400 intacto, negociacion por `Accept`). Es el unico camino que conserva el codigo de estado, el codigo de error y los tests de uniformidad, y que entrega la tarjeta. Decision de Neo (Nivel 2): firmar el delta. Resoluble internamente tras la firma: plantilla, CSS, texto exacto del boton, tests (Keymaker/Sati/Trinity). Hasta la firma, /keymaker NO implementa c/d; el Bloque E queda cerrado con A/B de exito.

## 5. Borrador del delta (a crear como archivo NUEVO tras la decision; NO existe aun)
```yaml
# specs/024-pulido-ux-gestion-admin/contracts/openapi/google-callback-failure-0.1.0.openapi.yaml  (DRAFT, approval: null)
openapi: 3.0.3
info: { title: Callback de Google — fallo navegable, version: 0.1.0 }
x-sdd-amends: "pet-tracker-api 3.6.0 /auth/google/callback (completeGoogleLogin), respuesta 400"
x-sdd-change: MODIFIED   # MINOR aditivo: mismo status y mismo codigo; solo cambia la representacion
paths:
  /auth/google/callback:
    get:
      operationId: completeGoogleLogin
      responses:
        '400':
          description: "Mismo ERR-AUTH-GOOGLE-FAILED y mismo estado para todo fallo. Si Accept incluye text/html: tarjeta Tipi unica (sin ARGOS, sin script, sin recursos externos; CSP exacta INV-024-008; no-store; no-referrer; nosniff; Vary: Accept), icono rojo y enlace a destino constante '/' con el texto «Volver a iniciar sesion»; el cuerpo es identico para cualquier causa y no refleja code, state ni error. En cualquier otro caso: application/problem+json como en 3.6.0."
          headers:
            Vary: { schema: { type: string, const: Accept } }
            Cache-Control: { schema: { type: string, const: no-store } }
          content:
            application/problem+json: { schema: { $ref: '#/components/schemas/Problem' } }
            text/html: { schema: { type: string, maxLength: 4096 } }
```
Aplica solo al callback de usuario. El callback de /admin conserva su 404 text/plain uniforme.

---

# BORRADOR — Desviacion de T4015 (reserva en `registration_summary_state`)

## Dictamen (B): APROBAR la desviacion (resoluble internamente; sin decision de Neo)
- Permitida? El plan ADR-024-09 y `data-model.md:42` dicen "reserva por clave `REGISTRATION_SUMMARY:<next_due_at>` en `notification_email_dispatch`". Esa tabla es `(user_id FK -> users ON DELETE CASCADE, dedupe_key, sent_at)` (migraciones 0071/0075): exige un usuario, y los destinatarios del resumen son correos de `ARGOS_ADMIN_EMAILS` sin id. Insertar es inviable sin tocar el esquema de 023. La literalidad del texto es incumplible; el requisito (EDGE-024-014, REQ-PAR24-004) no menciona esa tabla, solo "una sola reserva por clave".
- Un envio como maximo entre instancias? SI: `UPDATE registration_summary_state SET next_due_at = NULL, pending_count = 0 WHERE id = 1 AND next_due_at = $1` es atomico en PostgreSQL y SQLite; `rowCount === 1` identifica un unico ganador por valor de `next_due_at` (equivale a la clave `<next_due_at>`). Dos barridos o instancias: uno gana, el otro ve 0 filas.
- Enmienda de data-model? No cambia el esquema ni el contrato: la tabla `registration_summary_state` ya esta en el data-model; solo hay que corregir la prosa de `data-model.md:42` y de ADR-024-09 (plan.md:34). Ambos son DRAFT del propio Architect (T3907 sin firma de Neo), asi que se corrige como erratum no decisivo, sin nivel 2. Texto propuesto para `data-model.md:42`: "Una fila ... El barrido existente la revisa al vencer `min_interval_minutes` y reserva el envio con un `UPDATE` condicional sobre `next_due_at` (un unico ganador entre instancias); no usa `notification_email_dispatch` porque esta es por usuario con FK y los destinatarios son correos de `ARGOS_ADMIN_EMAILS` sin id." Aplicarlo en la proxima edicion del paquete por el Architect (no hecho en este analisis).
- Observaciones BAJA (no bloquean, sin ronda de oracle): (i) si el proceso cae tras reservar y antes de enviar se pierde ese resumen (mismo criterio "sin reintento" de 023); (ii) un registro que cuente entre `find` y `claim` queda sin aviso propio hasta el siguiente `hold`, porque `hold` reabre `next_due_at` solo si es NULL: verificar en T4016 que `hold` posterior al `claim` arma un nuevo vencimiento (el `COALESCE` lo hace); (iii) nota `NO VERIFICADO EN VIVO contra PostgreSQL` es correcta: queda como verificacion de CI con `TEST_DATABASE_URL`.
