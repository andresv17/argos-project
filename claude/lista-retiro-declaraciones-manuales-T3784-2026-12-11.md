# Lista de retiro de declaraciones manuales equivalentes a `src/generated/v46` (T3784) — 2026-12-11

Autor: /architect. Solo lectura de código y contratos; no se editó `src/**`, `tests/**`, `contracts/**` ni `src/generated/**`. HEAD de análisis: 1c3a29d.

## Hecho base (verificado en disco)
- `diff` v45 vs v46: `schemas/types.ts`, `schemas/validators.*`, `errors/*` y `api/client.ts` son IDÉNTICOS. Lo único nuevo está en `api/openapi-types.ts` (`components['schemas']`, `paths`, `operations`) para R1..R6.
- Por tanto NO existen validadores ni tipos de `schemas/types.ts` nuevos que dupliquen código: el único material retirable son TIPOS de `components['schemas']` (patrón ya usado en `birth-date-api.ts`, `assistant-api.ts`, `email-invitations-api.ts`). Los validadores manuales de R1..R6 (p. ej. `parseBody` de `novedades-notice.ts`, `email-lists-signup.ts`) no tienen equivalente generado en v46: NO retirables.
- Esquemas nuevos en v46: RegisterUserRequestPatch060, ProviderEvent, UnsubscribeRequest, UnsubscribeTopic, EmailSubscriptions(+Update), EmailNotificationTopic, NotificationEmailPreferences(+Update), FinderContactItem, RateLimited/NotFoundProblem, NovedadesNoticeRequest/Result, EmailTemplateType/Family, EmailSendingMode, InviteKind, PasswordChangedScope.
- Mecanismo de retiro propuesto (para el keymaker): conservar el nombre exportado y sustituir el cuerpo por un alias `type X = components['schemas']['Y']` (o indexado), de modo que ningún importador cambia. `tsc --noEmit` es la prueba estructural: una divergencia rompe la compilación en los consumidores.
- Importar `generated/v46/api/openapi-types.ts` ya está permitido en `presentation-architecture.spec.ts` (línea 29). En `application` ya se importa `generated/v46/index.ts`.

## Candidatos RETIRABLES (mismo tipo estructural, sin divergencia)
| # | Archivo:línea | Símbolo | Equivalente v46 (`components['schemas']`) | Seguro | Pruebas que cubren |
|---|---|---|---|---|---|
| 1 | src/presentation/web/notifications-api.ts:152 | `EmailTopic` | `EmailNotificationTopic` | Sí: las mismas 5 cadenas | tests/unit/presentation/t3754-preferencias-correo-ui-023.spec.ts + tsc |
| 2 | src/presentation/web/notifications-api.ts:153 | `EmailStatus` | `NotificationEmailPreferences['emailStatus']` (enum en línea, sin nombre propio) | Sí: VERIFIED/UNVERIFIED/NO_PRIMARY_EMAIL | t3754 + tsc |
| 3 | src/presentation/web/notifications-api.ts:154 | `NotificationEmailPreferences` | `NotificationEmailPreferences` | Sí. Único matiz: el manual es `readonly`/`Readonly<Record>`; el generado es mutable. El generado es asignable al manual, y los consumidores solo leen | t3754 + tsc |
| 4 | src/presentation/web/email-lists-api.ts:18 | `UnsubscribeTopic` | `UnsubscribeTopic` | Sí: las mismas 6 cadenas | tests/unit/presentation/t3764-listas-baja-ui-023.spec.ts + tsc |
| 5 | src/presentation/web/email-lists-api.ts:19 | `EmailSubscriptions` | `EmailSubscriptions` (`lists.NOVEDADES: boolean`) | Sí (matiz readonly, igual que 3) | t3764 + tsc |
| 6 | src/application/use-cases/notification-email-preferences.ts:16 y :18 | `EmailStatus`, `NotificationEmailPreferencesView` | `NotificationEmailPreferences['emailStatus']`, `NotificationEmailPreferences` | Sí: `topics` = Record de los 5 temas, idéntico. Condición: la vista debe seguir siendo la salida de `viewOf`; no añadir campos (el contrato es cerrado) | tests/integration/api/t3752-preferencias-correo-023.api.spec.ts, t3753-despachador-correo-023.api.spec.ts + tsc |
| 7 | src/application/use-cases/email-lists.ts:149 | `EmailSubscriptionsView` | `EmailSubscriptions` | Sí | tests/integration/api/t3761-listas-baja-supresion-023.api.spec.ts + tsc |
| 8 | src/application/use-cases/novedades-notice.ts:31 | `NovedadesNoticeResult` | `NovedadesNoticeResult` (sent, cap, capReached, failed) | Sí: mismos 4 campos y tipos | tests/integration/api/t3768-aviso-novedades-023.api.spec.ts, t3768-ruta-novedades-notice-023.api.spec.ts + tsc |
| 9 | src/application/use-cases/transactional-email.ts:16 | `EmailSendingMode` | `EmailSendingMode` | Sí: 'ALL' \| 'CRITICAL_ONLY' \| 'PAUSED' | tests/integration/api/t3772-modo-envio-limites-023.api.spec.ts, tests/unit/email/t3747-plantillas-transaccionales-023.spec.ts + tsc |
| 10 | src/application/ports/email-webhook.port.ts:7 | `NormalizedEmailEventType` | `ProviderEvent['type']` | Sí: las mismas 5 cadenas | tests/integration/api/t3761-listas-baja-supresion-023.api.spec.ts (webhook) + tsc |
| 11 | src/application/ports/email-sender.port.ts:15 | literal de `category` | `EmailTemplateFamily` | Sí (3 cadenas); valor bajo, opcional | t3747 + tsc |

Orden sugerido: 1-5 (presentación, un archivo cada par), luego 6-11 (aplicación). Todo el retiro es de tipos: cero cambio de comportamiento en ejecución; reversible por commit.

## Candidatos NO retirables
| # | Archivo:línea | Símbolo | Motivo |
|---|---|---|---|
| N1 | src/presentation/web/finder-contact-api.ts:57 | `FinderContactItem` | DIVERGENCIA real: manual `note?: string \| null`; generado `note?: string` (sin null). El código del servidor emite `note: null` (finder-contact-use-cases.ts:96 `note: string \| null` y :117). El contrato 0.2.1 dice `note: { type: string }` opcional: o se corrige el contrato (nullable, y recompilar v46) o el servidor omite `note` cuando no hay. Hallazgo H-T3784-A (BAJA/MEDIA, drift contrato-código). Además este archivo está en el árbol de Neo sin commitear (t3656 y FinderContactsPanel): no tocar |
| N2 | src/application/use-cases/finder-contact-use-cases.ts:91 | `FinderContactView` | Misma divergencia `note: string \| null` frente a `FinderContactItem.note?: string` (N1). Se retira junto con N1 cuando se decida el contrato |
| N3 | src/domain/notifications/email-topics.ts:11-12 | `EMAIL_TOPICS`, `EmailNotificationTopic` | Fuente de verdad RUNTIME (arreglo `as const` usado por `isEmailTopic`, mapas y defectos); v46 solo genera el tipo, no el arreglo. Retirar el tipo y mantener el arreglo rompería la derivación. Mantener; opcional futuro: prueba de tipos que afirme igualdad con `components['schemas']['EmailNotificationTopic']` |
| N4 | src/domain/email/unsubscribe-token.ts:12-13 | `UNSUBSCRIBE_TOPICS`, `UnsubscribeTopic` | Igual que N3 (arreglo runtime + guardas) |
| N5 | src/domain/email/transactional-templates.ts (`TRANSACTIONAL_TEMPLATE_CATALOG`, `TransactionalTemplateType`) | catálogo | Es un SUBCONJUNTO (8 de 22 tipos de `EmailTemplateType`; los de R3..R5 se agregan después) con datos propios (`mode`, `fields`); `keyof` del catálogo no equivale al enum |
| N6 | src/domain/email/transactional-templates.ts:18 | `TransactionalSendMode` ('CRITICAL' \| 'ALL') | No es `EmailSendingMode`: es el modo por plantilla, otro concepto; unirlo mezclaría semánticas |
| N7 | src/domain/email/notification-templates.ts:57 | `InviteKind` | Coincide con v46 `InviteKind`, pero es del dominio con lógica local; ganancia nula y sin prueba de contrato. Mantener (decisión de bajo valor) |
| N8 | src/domain/auth/email-in-use.ts:37; src/presentation/web/self-emails.ts:12 | `PrimaryEmailSource` | Fuera de R1..R6 (es D23-20/auth E) y el equivalente es un enum en línea de `SelfEmailsDelta` ya existente en v45; no depende de lo nuevo en v46 |
| N9 | src/application/use-cases/email-lists-signup.ts:10-13; novedades-notice.ts `parseBody`; email-lists.ts validadores de token | validadores manuales | v46 no genera validador (`validators.*` idéntico a v45); no hay equivalente que los reemplace |
| N10 | src/domain/email/unsubscribe-token.ts:80 | `SUPPRESSION_REASONS` ('HARD_BOUNCE','COMPLAINT','MANUAL') | Incluye 'MANUAL', ausente de `ProviderEvent.type`; arreglo runtime |
| N11 | src/infrastructure/http/plugins/problem-details.ts:37 | import `DomainErrorV45` | Depende de v45 por compatibilidad (condición 1 del veredicto dab1b7b): decisión pospuesta tras el retiro; no es declaración duplicada |
| N12 | tests/** | mocks y tipos de prueba | No se halló ninguna declaración manual de tipos de R1..R6 en `tests/**` (solo importan los tipos de `src/presentation/web/*-api.ts`); nada que retirar |

## Estado
- Cero código tocado. T3784 sigue en REVIEW; la lista habilita el retiro 1-11 por /keymaker (un commit de tipos, gates de etapa 1) y deja N1/N2 como hallazgo para Neo/architect (contrato `emergency-finder-contact` 0.2.1: `note` nullable o servidor sin null).
- Sin [x], sin firma, sin push.
