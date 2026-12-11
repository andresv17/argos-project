# Informe de /merovingian T3775: revalidación del proveedor de correo con volumen ampliado (feature 023, R7, [GH:#76])

- **Fecha de consulta:** 2026-12-11 (WebFetch sobre documentación oficial; búsquedas genéricas, sin datos del proyecto en ninguna consulta).
- **Alcance:** solo investigación documental. No se tocaron `src/`, `tests/`, `contracts/`, `package.json` ni `package-lock.json` (`git diff --stat` vacío). No se marcó ninguna tarea, no hay push.
- **Relación:** continúa el veredicto `claude/veredicto-merovingian-T3623-proveedor-correo-2026-12-10.md` (T3623, D23-03). T3624 sigue `[HUM]` abierta: el proveedor real lo decide Neo.
- **Requisitos afectados:** REQ-INV23-030, NFR-023-003, REQ-INV23-022/023/024 (cabeceras y firma del webhook y baja RFC 8058), REQ-INV23-011 (condición de producción).

## 1. Volumen de referencia

- Envío de Novedades de hasta **5.000 destinatarios** por envío (dato de producto, no de proveedor).
- Por Resend, cada llamada de lote acepta hasta 100 correos: 5.000 correos = **50 llamadas** de lote.
- Por Mailgun, un lote de mensajes con `recipient-variables` admite hasta 1.000 destinatarios: 5.000 = **5 lotes**.
- Por SES, la cuota se cuenta por destinatario (ver §4).

## 2. Cabeceras List-Unsubscribe y List-Unsubscribe-Post (RFC 8058)

Fuente normativa: RFC 8058, https://www.rfc-editor.org/rfc/rfc8058 (leída 2026-12-11), sección 3.1 y 3.2:

- `List-Unsubscribe-Post` "MUST contain the single key/value pair `List-Unsubscribe=One-Click`".
- La cabecera `List-Unsubscribe` "MUST contain one HTTPS URI"; puede incluir además un `mailto:`.
- La URI "MUST contain enough information to identify the mail recipient and the list", de modo que la baja "can complete automatically". La petición POST "MUST NOT include cookies, HTTP authorization, or any other context information".
- La sección 3.2 indica que el cuerpo del POST es el par `List-Unsubscribe=One-Click`; el contenido "SHOULD be sent as multipart/form-data". El receptor "MUST NOT perform a POST ... without user consent".
- Si el mensaje no tiene firma DKIM válida, el receptor "SHOULD NOT offer a one-click unsubscribe".

**Implicaciones para Argos:**
1. El token de baja de cada destinatario debe ir en la URI HTTPS, ser único por (usuario, tema) y no depender de cookies ni sesión (coherente con la baja HMAC de R4).
2. El endpoint de baja debe aceptar POST sin sesión ni CSRF y dar baja sin confirmación adicional.
3. DKIM debe estar alineado para `tipi.pet` (SPF/DKIM/DMARC, REQ-INV23-011) o los clientes no ofrecerán baja en un clic.

**Resend (cabeceras por correo):** la página https://resend.com/docs/dashboard/emails/custom-headers (leída 2026-12-11) indica que se pueden añadir cabeceras propias en el objeto `headers`, y cita `List-Unsubscribe` como caso de uso ("Include a shortcut for users to unsubscribe with the `List-Unsubscribe` header"). **No verificado:** que `List-Unsubscribe-Post` esté permitida; la página no la menciona. Se debe probar con un envío real a una cuenta de prueba antes de depender de ella.

**SES:** la página de referencia que se intentó leer (`sending-email-list-unsubscribe`) no devolvió contenido útil. **No verificado** en esta consulta. Por diseño, con `Content.Raw` (SESv2 `SendEmail`) las cabeceras las construye la aplicación.

**Mailgun:** no se consultó la sección de cabeceras de baja en esta ronda. **No verificado.**

## 3. Webhooks: firma, eventos bounce y complaint

**Resend:**
- Firma (https://resend.com/docs/dashboard/webhooks/verify-webhooks-requests, leída 2026-12-11): cabeceras `svix-id`, `svix-timestamp` y `svix-signature`. La firma se calcula sobre el **cuerpo crudo**; advierte "Make sure that you're using the raw request body when verifying webhooks". El secreto es **por endpoint**. Verificación con `resend.webhooks.verify()` o con la librería Svix `Webhook.verify`.
- **No verificado en la página:** algoritmo (lo remite a Svix) y tolerancia de timestamp (anti-repetición). Hay que confirmarlo en la documentación de Svix antes de implementar.
- Eventos (https://resend.com/docs/dashboard/webhooks/event-types, leída 2026-12-11): `email.bounced` ("permanently rejected"), `email.complained` ("marked it as spam"), `email.delivery_delayed` (fallo temporal), `email.failed`, `email.suppressed`, entre otros.
- La página indica que una dirección se añade a supresión "automatically after a hard bounce or spam complaint", pero **no define** "hard bounce" ni el payload de `email.complained`. Pendiente: leer la página de payloads.

**Mailgun y SES:** no se revalidó en esta ronda la firma de webhooks. Pendiente para un eventual cambio de proveedor.

**Implicación para el diseño de R4 (T3763):** tratar `email.bounced` y `email.complained` como supresión inmediata; `email.delivery_delayed` solo como señal, sin supresión. Verificar firma sobre el cuerpo crudo con tolerancia de timestamp definida por nosotros si Svix no la fija.

## 4. Cuotas, límites de tasa y de lote

**Resend (https://resend.com/docs/api-reference/introduction, leída 2026-12-11):**
- Límite por defecto de **10 peticiones por segundo por equipo**, compartido por todas las claves de API. Se puede subir pidiéndolo; el valor vigente aparece en Settings > Usage. Exceso: HTTP **429**.
- No se menciona cuota diaria en esa página. Pero la tabla de precios (https://resend.com/pricing, leída 2026-12-11) indica para el plan **Free: 3.000 correos/mes y límite diario de 100**.

**Resend, envío por lote (https://resend.com/docs/api-reference/emails/send-batch-emails, leída 2026-12-11):**
- Hasta **100 correos por llamada** de lote; máximo **50 destinatarios** en el campo `to` de cada correo.
- `Idempotency-Key`: única por petición, caduca a las **24 h**, máximo **256 caracteres**. Usar una clave por lote para reintentos seguros.
- El endpoint de lote **no admite adjuntos** (`attachments` "isn't supported yet"). Las cabeceras por correo (`headers`) sí van por correo, así que cada correo puede llevar su propio `List-Unsubscribe`.

**Resend, precios (leídos 2026-12-11):**

| Plan | Precio mensual | Correos/mes | Límite diario | Excedente por 1.000 |
|---|---|---|---|---|
| Free | $0 | 3.000 | 100 | no indicado |
| Pro | $20 | 50.000 | sin límite | $0.90 |
| Scale | $90 | 100.000 | sin límite | $0.90 |

(Filas Pro y Scale adicionales hasta 2,5 M/mes en la página oficial.)

**Implicación clave:** el plan Free no sirve para un envío de 5.000 (límite diario 100). Pro ($20/mes, 50.000 correos) cubre 10 envíos de 5.000 al mes sin excedente.

**SES (documentación de cuotas, https://docs.aws.amazon.com/ses/latest/dg/manage-sending-quotas.html, leída 2026-12-11):**
- Cuota de 24 h (rolling) y tasa por segundo, separadas **por región**.
- Cuenta en **sandbox**: 200 mensajes por 24 h y 1 mensaje por segundo, y solo a direcciones verificadas.
- Las cuotas se cuentan por **destinatario**. AWS recomienda llamar a `SendEmail` una vez por destinatario.
- Subir de sandbox y subir cuotas se pide en el soporte de AWS; plazo inicial de respuesta de **96 horas** según la guía de producción.
- Precios (de la ronda de T3623): Essentials desde $0.16 por 1.000 correos hasta 10 M/mes. A 5.000 por envío, el costo es marginal.

**Mailgun (https://documentation.mailgun.com/docs/mailgun/user-manual/sending-messages/batch-sending, leída 2026-12-11):**
- Máximo **1.000 destinatarios por lote** con variables de destinatario.
- No se publican límites de tasa en esa página. **No verificado** el límite por segundo.
- Advertencia oficial: sin variables de destinatario, todos los destinatarios ven las demás direcciones en `to`. Para Novedades, usar siempre lote con variables o un correo por destinatario.

## 5. Conclusiones accionables

1. **Cabeceras:** el diseño de R4 (RFC 8058) es correcto en su forma. Confirmar con un envío real de prueba que el proveedor elegido acepta `List-Unsubscribe-Post` (en Resend no está documentado).
2. **Webhooks:** verificar firma sobre el cuerpo crudo. Antes de implementar, leer en Svix el algoritmo y la tolerancia de timestamp. Supresión inmediata en `bounced` y `complained`.
3. **Lote:** a 5.000 destinatarios, Resend necesita 50 llamadas de 100 correos. Con el límite de 10 req/s del equipo, son unos 5 s de ejecución sin reintentos. Diseñar con `Idempotency-Key` por lote y reanudación tras 429.
4. **Plan:** el plan Free de Resend no cubre un envío de 5.000 (límite diario 100). Si se elige Resend, se necesita Pro ($20/mes) como mínimo.
5. **Residencia de datos:** según la página de Resend, los datos se almacenan en EE. UU. y la región solo afecta al origen del envío (ver T3623). Mailgun guarda datos en la región elegida (UE disponible). Esto sigue siendo la decisión de D23-03 de Neo.
6. **Precios de SES:** a este volumen el costo es bajo, pero SES exige cuenta AWS nueva (el proyecto corre en GCP) y salir del sandbox antes de Novedades. Plazo de hasta 96 h.
7. **Pendiente antes de producción:** (a) leer en Svix el algoritmo y la tolerancia; (b) prueba real de `List-Unsubscribe-Post` en el proveedor elegido; (c) leer el payload de `email.complained`; (d) confirmar límites por segundo de Mailgun.

## 6. Limitaciones de esta consulta

- SES: las páginas de RFC 8058 para SES y de envío con `List-Unsubscribe` no devolvieron contenido útil; se usaron las páginas de cuotas.
- No se revalidaron precios de Mailgun y Postmark en esta ronda (siguen los de T3623, 2026-12-10).
- No se leyeron los DPA de los proveedores en esta ronda; siguen pendientes según T3623.
- Ninguna cifra de entregabilidad fue citada: no hay fuente oficial comparable.
- Sin dictamen jurídico sobre la LOPD ni el RGPD.

## 7. Decisiones para Neo (Nivel 2)

- D23-03 (proveedor real): sigue abierta. Este informe no cambia la recomendación de T3623 (Mailgun región UE preferido, SES región UE alternativo), pero añade el límite de Free de Resend y el tope de 1.000 por lote de Mailgun.
- Confirmar si Novedades usa lote con variables (recomendado) o un correo por destinatario.

**Recomendación siguiente:** antes de T3624, `/link` ejecuta una prueba real de cabeceras y firma con el proveedor elegido en una cuenta de prueba. Sin envío a usuarios reales.
