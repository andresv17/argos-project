# Veredicto /oracle tres ajustes UX (feature 023, Bloque H) — revalidación corta

- Fecha: 2026-12-11 · Rama: `023-invitaciones-carne-novedades`
- Alcance: `dd547e4` (intro del carné retirada), `ccb777b` (foto de perfil al inicio de la edición), `0b8da9b` (pestaña «Carné» `?tab=carne`); bitácora `4619763` solo leída.
- Modo: auditoría en disco y gates de etapa 1 (CLAUDE.md §7.1). Sin editar código ni contratos. Sin `[x]`, sin push.

## Veredicto: PASS CON CONDICIONES

0 CRIT, 0 ALTA, 0 MEDIA, 0 BAJA, 3 INFO. Condición: los 4 fallos de t2618/t3014 son preexistentes (confirmados en base limpia); su corrección o ajuste de topes queda como deuda del Bloque H, no de estos commits.

## Las tres órdenes de Neo
1. Intro retirada (`dd547e4`): `PET_CARD_UI.intro` y su `<p>` eliminados; grep sin referencias restantes; pin de t3674-ficha ajustado. CUMPLE.
2. Foto de perfil (`ccb777b`): `PetForm` recibe `photoSlot` y lo pinta en la celda izquierda de «Foto de perfil» (solo en edición, `profile !== null`); la celda derecha sigue siendo «URL del avatar» con su ayuda y enlace. `PetsPage` pasa `AvatarEditor` como `photoSlot` y lo retira de debajo del formulario (sin duplicado). El alta conserva `PetPhotoPicker`. CUMPLE.
3. Pestaña «Carné» (`0b8da9b`): `PetSection`/`ActiveTab` + `SECTION_LABEL.card='Carné'`, `AUX_SECTIONS` termina `…qr, card`; `?tab=carne` ↔ `card` (mapa cerrado, `PET_TABS`, `petAllowance`). Una sola instancia del carné: se retira `{cardSlot}` del bloque superior y se renderiza solo en el panel `activeSection === 'card'`. Visibilidad `consult === undefined && myRole !== 'READER'` conservada en `cardSlot`; `showCard: cardSlot !== undefined` (y `!consulting` en el dashboard); oculta en edición. QR-1 intacto (`issuedQr`/`setIssuedQr`, `onIssued` en `EmergencyCardPanel`, `qrSvg` por petId) y aviso `qrCardOff` intacto en la misma instancia. CUMPLE.

## Gates de etapa 1
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | rc 0 |
| vitest dirigido (t2751, t2321, t2322, t3270 x4, t2758c, t1921, t3674 x3, t1617, t530, t3561, t3222c, t2775, t3692-ajustes-ux-carne-pestana, t2618, t3014: 19 archivos) | 407 verdes, 4 fallos (solo t2618 y t3014, preexistentes) |
| `bash scripts/verify-oracles.sh` | 1237 archivos, 0 débiles, CUMPLE |
| `bash scripts/verify-traceability.sh --feature 023` | pureza 0, CUMPLE |

## Fallos preexistentes en base limpia
Worktree desechable en el scratchpad de la sesión, en `dd547e4^` (= `6349b63`, sin los tres ajustes; ya retirado), sin tocar el árbol ni stash de Neo:
- t2618: FALLA IGUAL (2 pruebas: «hex sueltos» por `pet-card-render.ts`; «capitalización» por `pet-card-render.ts:136,212` y `pet-card-view.ts:154`). Origen: Bloque H (`408bfd2`, `587f247`).
- t3014: FALLA IGUAL (2 pruebas; topes excedidos `NotificationEmailPreferences.tsx` 9, `UnsubscribePage.tsx` 1, `PetCardDownload.tsx` 8 sobre tope 0). `PetCardDownload` tenía 8 antes y tiene 8 después: los ajustes no los empeoran.
- Conclusión: los 4 fallos son preexistentes, no los introducen estos commits; no bloquean. Defecto a reportar contra el Bloque H (excepciones de t2618 para el render PNG por canvas/hex y tope de t3014), no del trío UX.

## Contratos y archivos de Neo
- `git diff dd547e4^..4619763` sin entradas en `contracts/**` ni `src/generated/**`. CUMPLE.
- Los 10 archivos del rango son solo del alcance (6 src/tests UX, 2 tests, 2 bitácoras). No entran `FinderContactsPanel.tsx`, `finder-contact-texts.ts`, `notification-routes.ts`, t3656 ni `.claude/settings.json` (siguen modificados sin commitear en el árbol). CUMPLE.

## Hallazgos
- INFO-1: al cambiar de pestaña se desmonta `PetCardDownload` (opciones de microchip/fecha y PNG generado se pierden); aceptable por diseño de pestañas, el QR emitido sí persiste (estado en la página).
- INFO-2: pruebas de cableado por regex sobre el fuente (patrón conocido, deuda B-8 de mifune).
- INFO-3: t2618/t3014 en rojo en la rama arrastran ruido a quien lance esas suites; conviene que `/keymaker` o Neo decidan ajustar excepciones antes del `test:gate` de cierre (no antes).

Hashes: `dd547e4`, `ccb777b`, `0b8da9b` (bitácora `4619763`).
