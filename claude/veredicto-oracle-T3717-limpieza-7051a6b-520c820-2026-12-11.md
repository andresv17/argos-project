# Veredicto Oracle T3717 — Revalidación corta, lote de limpieza del Bloque J (7051a6b..520c820)

Fecha: 2026-12-11 · Rama 023-invitaciones-carne-novedades · Alcance: 7051a6b, 21cf4a6, 873bfc2, 44b0751, 520c820 · Solo lectura de código; sin [x], sin push.

## Veredicto: PASS (con 1 BAJA de historial y 1 INFO)
0 CRIT, 0 ALTA, 0 MEDIA, 1 BAJA, 1 INFO. El lote atiende B-1..B-9 y H-ORC-NOV-04 de Mifune/Oracle sin cambio de comportamiento visible salvo el copy de baja.

## Gates de etapa 1 (CLAUDE.md §7.1, maxForks 2, solo archivos dirigidos)
- `npx tsc --noEmit`: exit 0 en HEAD 520c820 (con el WIP de Neo presente en disco, ajeno).
- `vitest` dirigido: 26 archivos, 244 verdes / 4 omitidos (tests/unit/novedades x3, t3715 UI y API, t3768 x2, t3772 unit y api, t1831, version-unica-015, t3561, t3014, t1269, t2461, t3231a, t3270 x4, logging, log-redaction x2, t558). `ui-invitation-logs.security` NO ejecutado (preexistente de Bloque H).
- `verify-oracles.sh`: 1249 archivos, 0 débiles, CUMPLE. `verify-traceability.sh --feature 023`: CUMPLE (pureza 0).
- Sin terraform, gcloud ni test:gate.

## Verificaciones
- (a) HEAD compila. `grep` de `NovedadesRoute`/`NovedadesBySession` en `src` y `tests`: solo queda el tipo `NovedadesRoute` (unión `list|version|not-found`) dentro de `NovedadesPage.tsx`, que es otra cosa y no el archivo borrado. Sin imports del módulo eliminado.
- (b) **BAJA-1 (historial):** 7051a6b borra `NovedadesRoute.tsx` mientras `App.tsx` aún lo importa (el cambio de App.tsx llega en 520c820), así que 7051a6b aislado no compila ni pasa t3713. Solo afecta a bisect entre 7051a6b y 520c820; HEAD está sano. Clasificada BAJA de historial; no se reescribe.
- (c) B-7: `ApplicationDeps.novedadesCatalog` es obligatorio (`ReadonlyArray | null`). `server.ts:275` sigue pasando `NOVEDADES` (prueba t3715 lo fija con regex). Los 5 harnesses (`application-harness`, logging, log-redaction, t558, ui-invitation-logs) declaran `null` explícito; tsc 0 confirma que la composición compila y que omitirlo ya no compila. El caso `undefined` desapareció: la guarda ahora es `!== null`, sin fail-open silencioso. Con `null` se conserva el comportamiento 0.1.0 (prueba t3715 API verde).
- (d) B-8: `EmailParametersCard` recibe `children`; `ParametersPanel` monta `NovedadesNoticeBlock` solo con `canSeeAdministrators(self)` (mismo predicado que antes, `showAdminReset`). Prueba estática t3715 UI actualizada y verde. `NovedadesNoticeResult` viene de `components['schemas']` del v46 (existe en generated), sin diff en generated.
- (e) B-9: el `nav aria-label="Novedades"` pasa a `div`. El enlace conserva el texto «Novedades», el `sr-only` «: hay una versión nueva», el punto `aria-hidden` y «· Nuevo». No se pierde texto ni nombre accesible del enlace. **INFO-1:** desaparece el landmark `navigation` «Novedades» (con un único enlace; el pie ya tiene el nav «Legal»); decisión KISS de Mifune, aceptable.
- (f) H-ORC-NOV-04: el copy «Abres el enlace y confirmas con «Confirmar baja».» coincide con `UnsubscribePage` (`confirm: 'Confirmar baja'`) y con el pie del correo («Darte de baja»).
- (g) Sin diff en `contracts/**`, `src/generated/**`, `package.json`, `privacy-content.ts`, pines ni specs. WIP de Neo (FinderContactsPanel, finder-contact-texts, notification-routes, t3656, .claude/settings.json) fuera de los 5 commits; solo toca `claude/log-keymaker.md` aparte de src/tests.
- (h) Sin cambio de comportamiento visible: `NovedadesPage` deriva `portal` de `useSession()` (`AUTHENTICATED`) igual que la envoltura borrada; `formatCivilDateLong`, constantes no exportadas y `try` único en `novedades-seen.ts` mantienen salidas (pruebas t3712/t3714 verdes). Único cambio visible: el copy de baja.

## Hallazgos
| ID | Sev | Hallazgo |
|---|---|---|
| H-ORC-NOV-05 | BAJA | 7051a6b no compila aislado (NovedadesRoute borrado antes de cambiar App.tsx). Solo historial; HEAD OK. |
| H-ORC-NOV-06 | INFO | Landmark nav «Novedades» eliminado; el nombre accesible del enlace se conserva. |

Pendientes anteriores sin cambio: H-ORC-NOV-01 (MEDIA, contenido 1.3.0 para Neo) y las BAJA 02/03 del acta 2646ea2.
