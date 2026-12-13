# Veredicto de /merovingian: proveedor de correo transaccional (T3623, feature 023, Bloque F, [GH:#76])

- **Fecha de consulta de todas las fuentes:** 2026-12-10 (WebSearch modo standard; WebFetch sobre páginas oficiales cuando fue posible).
- **Alcance:** solo investigación documental. No se instaló nada, no se tocó `package.json`, `src/`, `tests/`, contratos ni `logos.json`, no se ejecutaron suites y no se marcó ninguna tarea.
- **Requisitos que aplican:** REQ-INV23-001 (puerto `EmailSenderPort`, proveedor real tras el puerto), REQ-INV23-004 (correo desde `tipi.pet`), REQ-INV23-010 (sin correos ni tokens en claro en logs), REQ-INV23-011 (dominio, SPF/DKIM/DMARC y secreto como condición previa de producción), NFR-023-003 (ninguna dependencia nueva sin este veredicto y firma de Neo), D23-03 (el proveedor real se elige tras este veredicto).

## 1. Opciones candidatas

Se evaluaron cuatro proveedores transaccionales y el SMTP propio.

### 1.1 Amazon SES (AWS)

- **Costo (oficial):** https://aws.amazon.com/ses/pricing/ (consultado 2026-12-10). Planes con tarifa por 1.000 correos según volumen mensual (0–10M / 10–100M / >100M): Essentials $0.16 / $0.14 / $0.11 sin cuota fija; Pro $0.22 / $0.17 / $0.12 con $105 por cuenta y región al mes; Enterprise $0.23 / $0.18 / $0.13 con $500 por cuenta y región al mes. La misma página lista à la carte "$0.10 / 1,000 emails" de salida, más $0.12 por GB de adjuntos. Según la página, las cuentas nuevas empiezan en Essentials desde el 21 de julio de 2026.
- **Costo ilustrativo (cálculo a partir de la tarifa oficial, no es una cifra de proveedor):** con Essentials 0–10M, 10.000 correos al mes equivalen a 10 × $0.16 = $1.60 al mes de correo, antes de impuestos y de otros servicios AWS.
- **Crédito gratuito:** "up to $200 in AWS Free Tier credits" (misma página); no es un plan gratuito permanente de SES.
- **Entregabilidad:** la documentación oficial de SES cubre configuración de identidades DKIM/SPF y gestión de rebotes y quejas; no se citó una cifra de entregabilidad comparable, así que no se afirma ninguna.
- **Región de datos y DPA:** AWS documenta que el cliente elige la región donde se almacenan sus datos ("Determine where their customer data will be stored... geographic region", https://aws.amazon.com/compliance/gdpr-center/, consultado 2026-12-10). El DPA de AWS incluye las SCC de la Comisión Europea de junio de 2021 y se aplican automáticamente (misma fuente). **No verificado:** la lista exacta de regiones de SES en la UE y si la región elegida aplica a los datos de cada correo; hay que confirmarlo en la documentación de SES antes de decidir.
- **Cumplimiento:** AWS se presenta como encargado y responsable según GDPR (misma fuente). La LOPD española no se evaluó por separado; se asume el mismo marco GDPR, sin dictamen jurídico.
- **Dependencia nueva:** cuenta AWS nueva (el proyecto corre en GCP) y, si se usa el SDK, una dependencia npm nueva. Alternativa sin SDK: la API HTTP de SES, mismo patrón REST sin SDK que el driver Vertex de la feature 022 (propuesta de diseño, no dato de proveedor).

### 1.2 Postmark (ActiveCampaign)

- **Costo (oficial):** https://postmarkapp.com/pricing (consultado 2026-12-10). Free: $0/mes, 100 correos/mes, sin excedentes. Basic: $15.00/mes desde 10.000 correos/mes, excedente $1.80 por 1.000. Pro: $16.50/mes desde 10.000, excedente $1.30 por 1.000. Platform: $18.00/mes desde 10.000, excedente $1.20 por 1.000.
- **Entregabilidad:** no se encontró en la documentación pública una cifra comparable; no se afirma ninguna.
- **Región de datos:** **no se encontró** una opción de región UE en la documentación consultada. Una fuente de terceros (cur.at, sin fecha) dice que los datos están en un centro de datos cerca de Chicago y en AWS, y que no hay planes de servidores en la UE; es una fuente débil y sin fecha, y debe contrastarse con Postmark.
- **DPA:** Postmark ofrece DPA conforme a GDPR, alojado en https://wildbit.com/dpa (última actualización citada: 21 de marzo de 2024), referenciado desde https://postmarkapp.com/euprivacy. Su FAQ de GDPR reconoce la invalidez del Privacy Shield y cita medidas complementarias (https://postmarkapp.com/support/article/1218-gdpr-faq). **No se pudo abrir** la página del DPA (404 en la prueba); el texto del DPA no fue leído.
- **Dependencia nueva:** cuenta nueva; la API HTTP evita un SDK.

### 1.3 Resend

- **Costo (oficial):** https://resend.com/pricing (consultado vía búsqueda 2026-12-10; la página no se pudo leer completa). Las fuentes de terceros dan Pro a $20/mes por 50.000 correos; no se citó como cifra oficial porque la página no se leyó entera. **Costo oficial no confirmado en esta consulta.** Free y el límite exacto de correos no se confirmaron (las fuentes dan cifras distintas).
- **Región de datos (oficial):** https://resend.com/enterprise (consultado 2026-12-10): "Stored data is held in the United States." y "The region you pick when adding a domain controls where mail is sent from, not where it is stored." Es decir, los datos se almacenan en EE. UU. aunque el envío pueda salir desde la UE.
- **DPA (oficial):** "The DPA is pre-signed by Resend and fully executed when you sign up"; las transferencias UE/RU usan SCC (misma fuente). GDPR se describe como "supported by a signed DPA and Standard Contractual Clauses, not a certification" (misma fuente).
- **Entregabilidad:** no se encontró cifra pública comparable; no se afirma ninguna.
- **Dependencia nueva:** cuenta nueva; API HTTP sin SDK posible.

### 1.4 SendGrid (Twilio)

- **Costo (oficial):** https://www.twilio.com/en-us/products/email-api/pricing (consultado 2026-12-10): Essentials "starting at $19.95/mo"; Pro "starting at $89.95/mo"; Premier a medida. **No se encontró** en la página el número de correos incluidos por plan ni la tarifa de excedente por correo; la página indica que "overage charges may apply" y remite a otro artículo, que no se consultó.
- **Región de datos:** la página muestra la fila "Data Residency (EU)", pero las celdas por plan no se leen en la captura. **No determinado:** qué plan incluye residencia UE no se pudo confirmar con la documentación oficial consultada. Fuentes de terceros se contradicen (una dice solo Pro/Premier; otra dice Essentials).
- **DPA:** no se consultó la página del DPA de Twilio/SendGrid en esta ronda; **no se encontró** el texto.
- **Entregabilidad:** no se encontró cifra pública comparable.

### 1.5 Mailgun (Sinch)

- **Costo (oficial):** https://www.mailgun.com/pricing/?currency=eur (consultado 2026-12-10). Free: €0, 100 correos/día, sin excedente. Basic: €14/mes, 10.000 correos/mes, desde €1.80 por 1.000 de excedente. Foundation: €32/mes, 50.000 correos/mes, desde €1.30 por 1.000. Scale: €82/mes, 100.000 correos/mes, desde €1.10 por 1.000. Foundation y Scale tienen un mes gratis según la página.
- **Región de datos (oficial):** https://www.mailgun.com/regions (consultado 2026-12-10): "Mailgun processes and stores region-bound data in the region you choose, not just the sending traffic." Se puede elegir Norteamérica o Europa; el endpoint UE es `api.eu.mailgun.net` (cita de búsqueda, de documentación de terceros; no verificada en la página oficial). Los dominios, mensajes, logs de eventos, listas de supresión, estadísticas e IP están alojados por región. La cuenta es global y el dominio es regional. La página **no** dice si los datos regionales se replican a otras regiones.
- **DPA:** la página oficial solo enlaza un "DPA" que lleva a una página de Sinch; **no se encontró** un DPA específico de Mailgun con sus términos. El texto que aparece en búsquedas corresponde a Mailjet (también Sinch). Queda pendiente obtener el DPA vigente de Mailgun.
- **Entregabilidad:** no se encontró cifra pública comparable.
- **Dependencia nueva:** cuenta nueva; API HTTP sin SDK posible.

### 1.6 SMTP propio (servidor propio o VM)

- **Costo:** **no se encontró una fuente oficial** de costo para un servidor propio; no se pone cifra. El costo real depende de infraestructura (VM, IP) que no se cotizó.
- **Entregabilidad:** exige IP dedicada con reputación, PTR, SPF/DKIM/DMARC y gestión de rebotes y listas negras. Es el riesgo operativo más alto; no se afirma cifra.
- **Región de datos:** controlada por Argos (puede elegirse UE), pero sin evidencia de costo ni de entregabilidad.
- **DPA:** no aplica con proveedor externo; Argos sería el único responsable.
- **Dependencia nueva:** un cliente SMTP (p. ej. `nodemailer`) añade una dependencia npm, o se implementa sin librería; cualquier dependencia npm nueva requiere veredicto y firma de Neo (NFR-023-003).

## 2. Comparación (datos verificados frente a no verificados)

| Criterio | SES | Postmark | Resend | SendGrid | Mailgun | SMTP propio |
|---|---|---|---|---|---|---|
| Costo oficial citado | Sí | Sí | No confirmado | Parcial (sin excedente) | Sí | No |
| Región UE de datos | Sí, elegible (regiones no listadas aquí) | No encontrada | No (datos en EE. UU.) | No determinado | Sí (región UE) | Sí (si se aloja en UE) |
| DPA | Sí, con SCC (oficial) | Sí, en wildbit.com/dpa (no leído) | Sí, pre-firmado (oficial) | No consultado | No encontrado (enlace a Sinch) | No aplica |
| Entregabilidad | No citada | No citada | No citada | No citada | No citada | Riesgo alto |
| Dependencia nueva | Cuenta AWS + SDK o HTTP | Cuenta + HTTP | Cuenta + HTTP | Cuenta + HTTP | Cuenta + HTTP | Depende |

## 3. Recomendación

1. **Preferencia técnica: Mailgun con región UE**, porque es el único proveedor cuya documentación oficial consultada dice que los datos regionales se procesan y almacenan en la región elegida (la UE), con precios oficiales en EUR. Condición previa: obtener y leer el DPA vigente de Mailgun (hoy solo se encontró un enlace a Sinch) antes de cualquier contrato.
2. **Alternativa a validar: Amazon SES en una región UE**, con DPA y SCC oficiales. Condición previa: confirmar en la documentación de SES qué región UE usar y que el correo y sus metadatos queden en esa región. Requiere cuenta AWS, que hoy no existe en el stack (GCP).
3. **Descartar por ahora para datos personales de la UE: Resend** (datos oficialmente en EE. UU.). **Postmark** queda sin región UE comprobada. **SendGrid** queda sin determinar la residencia UE por plan.
4. **SMTP propio:** no recomendado en esta fase por el riesgo de entregabilidad y de operación, sin costo ni fuente que lo respalde.
5. **Implementación:** cualquiera de las opciones se integra tras `EmailSenderPort` por API HTTP, sin SDK; mantener solo los adaptadores nulo y memoria hasta que Neo decida (D23-03, T3624). Esta recomendación de diseño es análisis, no dato del proveedor.
6. **Privacidad (REQ-INV23-010):** independientemente del proveedor, el correo y el token nunca van en claro a logs ni auditoría; solo el hash, como ya indica el research T3620.

## 4. Decisiones que necesita Neo (D23-03)

Dirigido a: **TO: Neo (Andrés Vallejo — Level 2)**

1. **Proveedor:** elegir entre Mailgun (región UE, preferido por esta investigación) y Amazon SES (región UE), o pedir una tercera ronda para Postmark/SendGrid con confirmación directa del proveedor. Se requiere firma de Neo para la dependencia de Nivel 2.
2. **Cuenta AWS** para SES: ¿se acepta abrir una cuenta AWS fuera del stack GCP actual? Si no, Mailgun.
3. **DPA:** autorizar a `/rama` o a Neo a obtener y firmar el DPA del proveedor elegido antes de cualquier envío real (la página de Mailgun no dio el texto del DPA).
4. **Región UE obligatoria:** ¿confirma Neo que los datos de invitaciones deben quedar en la UE (criterio de esta recomendación)? Si la respuesta es no, Resend y Postmark pasan a ser opciones válidas sin este filtro, con verificación adicional.
5. **Costo:** autorizar el presupuesto mensual del proveedor elegido (tarifa oficial de la sección 1); el volumen esperado de invitaciones aún no está definido en la spec.
6. **Modo de activación:** confirmar que el proveedor real sigue tras `EmailSenderPort` y que hasta la firma solo existen nulo y memoria (coincide con T3624).
7. **Dependencias:** confirmar si se acepta una API HTTP sin SDK (sin dependencia npm) o un SDK del proveedor (una dependencia npm nueva, que exige veredicto y firma).

## 5. Pendientes y límites de este veredicto

- No se verificaron regiones UE exactas de SES, el DPA de Postmark ni el de Mailgun, el costo oficial de Resend, ni la residencia UE por plan de SendGrid. Figuran como "no encontrado / no determinado" y no se rellenaron.
- No se hizo prueba de entregabilidad ni se consultó un dictamen jurídico sobre LOPD o GDPR; el análisis es documental.
- Ninguna cifra de costo de este documento es una estimación propia salvo donde se indica "cálculo a partir de la tarifa oficial".

## 6. Fuentes consultadas (fecha de consulta 2026-12-10)

- Amazon SES pricing: https://aws.amazon.com/ses/pricing/
- AWS GDPR Center: https://aws.amazon.com/compliance/gdpr-center/
- Postmark pricing: https://postmarkapp.com/pricing
- Postmark GDPR (búsqueda): https://postmarkapp.com/euprivacy ; https://wildbit.com/dpa ; https://postmarkapp.com/support/article/1218-gdpr-faq
- Resend enterprise (datos y DPA): https://resend.com/enterprise
- Resend pricing (no leída completa): https://resend.com/pricing
- Twilio SendGrid pricing: https://www.twilio.com/en-us/products/email-api/pricing
- Mailgun pricing (EUR): https://www.mailgun.com/pricing/?currency=eur
- Mailgun regions: https://www.mailgun.com/regions
- Specs: `specs/023-invitaciones-carne-novedades-pulido/spec.md` (D23-03, REQ-INV23-001, REQ-INV23-004, REQ-INV23-010, REQ-INV23-011, NFR-023-003); `tasks.md` (T3623, T3624); `research.md` sección T3620.
