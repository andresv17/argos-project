# Diagnóstico T2720 — alertas en Tipi ajeno (REQ-UXM20-009, INV-020-002, AD-20-01)

Fecha: 2026-12-03 · Autor: Keymaker (revisión de guardas del servidor pendiente de `/trinity`, T2723). Método: lectura de código; la regla de referencia es `ALERT_MATRIX.READ_ALERTS = [OWNER, ADMIN, CAREGIVER]` (`domain/access/rbac.ts:43`); `READER` no la tiene. Nota sobre T2710: la cuenta `miembro020` era ADMIN de hogar, que SÍ tiene `READ_ALERTS`; ver «0 alertas» ahí es correcto. El defecto afecta a `READER`.

## Servidor (017 ya filtra; no hay fuga de datos)
`sanitaryAlertViewFor(role, …)` (`use-case-support.ts:469`) pone `alert: null` en cada registro y devuelve `alertsSummary` de ceros sin `READ_ALERTS`; lo usan `buildPetCard` (lista `/pets`, `/households/{id}/pets`) y el dashboard (`pet-use-cases.ts:244`). `criticalAllergies` se devuelve `[]` sin leer (`pet-use-cases.ts:242`). Notificaciones de alertas (`notification-sweep.ts`) van solo a titulares. No existe endpoint de alertas aparte. `globalAlertStatus` solo lo calcula el servidor (ningún lector en cliente). Filtro `WITH_ALERTS` (`keepsCard`): con ceros no devuelve nada a un READER (sin fuga). Conclusión: el servidor filtra bien; el fallo es de CLIENTE: pinta el «neutro» (ceros) como si fuera dato.

## Matriz rol × vista (cliente) — qué ve hoy un visitante de Tipi ajeno
| Vista | OWNER | ADMIN | CAREGIVER | READER (hoy) | Defecto |
|---|---|---|---|---|---|
| Riel de mascotas: «Alertas: 0 vencidas · 0 próximas» (`PetCards.tsx:135`) | real | real | real | muestra ceros | falso consuelo |
| Tarjeta «Estado de vacunación»: «0 alertas activas», conteos y «Todo al día» (`PetDashboard.tsx` `AlertsCard`) | real | real | real | ceros + «Todo al día» | falso consuelo |
| Hogares > Mascotas: línea por mascota (`HouseholdsPage.tsx:615`) | real | real | real | ceros | falso consuelo |
| Hogares > Resumen: `householdAlertsText` «Ninguna mascota requiere atención» (`view-model.ts:544`) | real | real | real | frase de «sin alertas» | falso consuelo (suma por mascota con rol mixto) |
| Registro: `AlertBadge` con `alert = null` → «Sin próxima fecha» (`RegistroPanel.tsx`) | semáforo | semáforo | semáforo | «Sin próxima fecha» junto a un refuerzo con fecha | texto incorrecto |
| Alergias críticas: «No hay alergias críticas registradas…» (`CriticalAllergiesBlock`) | real | real | real | `[]` del servidor → frase de vacío | falso consuelo |
| Hero (foto/estado), `globalAlertStatus`, notificaciones, filtro `WITH_ALERTS`, endpoints | sin alerta / sin lector / titulares / sin fuga / ninguno | — | — | OK | ninguno |

## Corrección (T2721, solo cliente)
Función pura `canSeeAlerts(role)` (`role !== 'READER'`, espejo de `READ_ALERTS`; el servidor sigue siendo la autoridad) y, sin permiso: se oculta la línea del riel y de la lista del Tipi, la tarjeta «Estado de vacunación», el `AlertBadge` del registro y el bloque de alergias; `householdAlertsText` suma solo mascotas legibles y devuelve `null` (se oculta la frase) si ninguna lo es. No se toca contrato ni servidor.
Pregunta de producto abierta (no decidida): cuando la tarjeta «Estado de vacunación» se oculta al lector, ¿se deja un texto neutro («Estado reservado a quienes gestionan la salud») o simplemente se retira? Se retira (REQ-UXM20-009: «se oculta el bloque»).
