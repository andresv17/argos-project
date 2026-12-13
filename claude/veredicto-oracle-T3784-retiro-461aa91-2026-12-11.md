# Veredicto /oracle — T3784 retiro de tipos manuales (461aa91) — 2026-12-11

**Veredicto: PASS CON CONDICIONES** (0 CRIT/ALTA/MEDIA/BAJA nuevas; 3 INFO; H-T3784-A sigue abierto, ajeno al commit).
Hashes: auditado 461aa91 (padre ca15fef); lista de /architect 4caae5a; HEAD al auditar 461aa91.

## Verificaciones en disco
1. Solo RETIRABLES: el commit toca 8 archivos de src (email-sender.port, email-webhook.port, email-lists, notification-email-preferences, novedades-notice, transactional-email, email-lists-api, notifications-api) mas 2 bitacoras. Corresponden a las 8 entradas/filas 1-11 de la lista (la fila 6 aporta 2 simbolos: EmailStatus y NotificationEmailPreferencesView; el conteo de simbolos es 12 si se cuentan EmailStatus de presentacion y de aplicacion por separado). Nada fuera de la lista.
2. N1..N12 intactos: FinderContactItem/FinderContactView (finder-contact-api.ts, finder-contact-use-cases.ts), EMAIL_TOPICS, UNSUBSCRIBE_TOPICS, catalogo transaccional, InviteKind, PrimaryEmailSource, validadores, SUPPRESSION_REASONS y DomainErrorV45 no aparecen en el diff. H-T3784-A (note null vs note?: string) queda como hallazgo de contrato, no defecto del commit.
3. Solo tipos: el diff solo cambia declaraciones type/interface por alias e imports type; sin cambio de funciones ni valores. Unico import no solo-tipo-puro: email-lists.ts amplia el import existente de v46 con `type components` (sin efecto en runtime).
4. Compatibilidad de alias: se conservan los nombres exportados, asi los importadores no cambian; tsc 0 prueba asignabilidad en todos los usos. Matiz readonly (el generado es mutable) sin efecto en consumidores de lectura; tsc lo confirma.
5. contracts/** y src/generated/**: sin diff en el commit. PetsPage.tsx sin diff; los 4 archivos sin commitear de Neo (FinderContactsPanel, finder-contact-texts, notification-routes, t3656) y .claude/settings.json siguen solo como modificados en el arbol, no incluidos en 461aa91.
6. Capas: presentacion importa solo generated/v46/api/openapi-types.ts (permitido; presentation-architecture 4/4 verde); aplicacion importa generated/v46/index.ts (patron ya usado).

## Gates (etapa 1)
tsc --noEmit: 0. vitest dirigido (t3754, t3764, t3752, t3753, t3761, t3768 x2, t3772, t3747, presentation-architecture; 12 archivos incl. emparejados por nombre): 12/12, 118 tests verdes. verify-oracles: 1233 archivos, 0 debiles, CUMPLE. verify-traceability --feature 023: CUMPLE. Sin terraform ni gcloud; sin test:gate.

## Hallazgos
- INFO-1 (cosmetico, solicitado): en email-sender.port.ts y email-webhook.port.ts el import queda tras el bloque de doc del archivo y antes del primer export, correcto. En novedades-notice.ts el import de generated queda entre imports locales (despues de admin-users-use-cases y antes de email-lists); el orden no esta normado, sin accion.
- INFO-2: conteo "once tipos / ocho entradas" es aproximado: la tabla tiene 11 filas, 12 simbolos (fila 6 doble); sin impacto.
- INFO-3: el commit lleva trailer Haiku 5.5 en un refactor de keymaker; trazabilidad de bitacora presente (log-keymaker, registro).
- Abierto previo: H-T3784-A (BAJA/MEDIA, drift contrato-codigo en note nullable) pendiente de Neo/architect; 4 imports v45 en tests y DomainErrorV45 en problem-details son decision pospuesta.

Sin [x], sin push, sin edicion de codigo ni contratos.
