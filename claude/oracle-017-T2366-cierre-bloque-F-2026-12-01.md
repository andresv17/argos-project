# oracle 017 — T2366 [GOV] cierre del Bloque F (#125), 2026-12-01

Rama 017-pulido-post-pruebas-reales, HEAD 5ba470b. Sin [x], sin APPROVED, sin push; no se corrió test:gate (§7). Solo se escribe esta acta.

## Veredicto: CUMPLE (0 CRIT, 0 ALTA, 0 MEDIA, 0 BAJA, 3 INFO)

## Gates etapa 1 (ejecutados por oracle)
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | 0 errores |
| `bash scripts/verify-oracles.sh` | 874 archivos, 0 oráculos débiles, CUMPLE |
| `bash scripts/verify-traceability.sh --feature 017` | CUMPLE (84/135 IDs, pureza 0) |
| vitest dirigido (t2361 x3, t2021, t1676 x2) | 6 archivos, 89/89 verdes |
| e2e dirigido (t2365 + ficha-qr-015, chromium, puertos 3937/5937) | 19/19 verdes (t2365 12/12, ficha-qr-015 7/7) |

Nota de entorno: el e2e requiere `PHONE_HMAC_KEY` (>= 32 ASCII) y `ARGOS_PUBLIC_BASE_URL` (ya documentado en `claude/deuda-016-e2e-env-ci.md`). Sin ellas la primera corrida dio 13 rojas por 404 de `/api/account/phone` (rutas de la ficha QR no registradas), ajeno al código; con ellas 19/19. T2365 no declara este requisito en su comando de evidencia; ver INFO-3.

## Auditoría forense (commits 386e48b, 1689d9d, 699b117, a76fbe3, 819810a, c3e0897, 5131fdb, 5ba470b)
- T2360: R-1 confirmada (solo research.md); acta sati con copy y diseño del combobox. Sin tocar src/contratos.
- T2361: 3 specs rojas (dataset, CountrySelect, descripciones); 32 rojas / 4 guardas.
- T2362: dataset ISO + `CountrySelect` + búsqueda sin tildes + reducer; `AccountPhone` adoptado; `phone-e164.ts` conserva exports. Sin dependencia nueva (NFR-017-003).
- T2363: descripciones en Modo cuidador, Compartir (mascota y Tipi) y Escena (care-view, share-view, scene-view y 3 componentes).
- T2364: evidencia local; T2365: e2e/axe.
- REQ-UXC17-001 cumple (7/7 en la prueba unitaria y e2e sin desborde a 320/1024/1280).
- REQ-UXC17-002/SC-017-008 cumple: `grep type="tel"` en src/ da solo `AccountPhone.tsx:71`; los demás `<select>` de src/presentation (MediaPanel, Field, PetCards, CarePanel, HouseholdCarePanel, HouseholdsPage, admin) no son de países; `ERR-QR12-PHONE-INVALID` verificado por API en e2e (`123`, `+57abc`) y por la prueba F2 (cada país del dataset compone un E.164 que `normalizeE164` acepta como identidad).
- REQ-UXC17-003 cumple: dataset estático documentado en research R-1, sin librería.
- REQ-UXC17-004 cumple: rol combobox, `aria-expanded/controls/activedescendant/selected`, etiqueta asociada, región `status`, teclado ↓/↑/Home/End/Enter/Escape/Tab, 48 px; axe 0 serious/critical con lista cerrada y abierta.
- EDGE-017-007 cumple: ids ISO únicos con `dial` compartido, `primary` en el prefijo; test de prefijos (+1, +7) verde.
- Ajustes a pruebas ajenas (t2021, ficha-qr-015): cambio de FORMA exigido por el diseño aprobado (9 opciones -> dataset de >= 240 con la misma etiqueta de los 8 frecuentes y «Otro país» al final; `<select>` -> combobox; Alemania ya no es «Otro país» y se conserva un caso `+999` que sí lo es). 0 relajaciones: las aserciones sobre valores y orden siguen presentes.

## Hallazgos
- **INFO-1 (a) clic en el campo no abre la lista** (`CountrySelect.tsx:80`, `onFocus={e => e.target.select()}`; sin `onClick`). No incumple REQ-UXC17-003 (es la decisión técnica del dataset, sin relación) ni REQ-UXC17-004 (exige teclado, rol, estado y búsqueda; los cumple). Tampoco el acta sati §3.4: define apertura por botón «Mostrar países» (48x48, visible), ↓/↑, Alt+↓ y escribir; el clic solo selecciona el texto («reemplazar escribiendo»), igual que `InviteeCombobox`. Quien toca el campo en móvil abre el teclado y puede escribir; la flecha visible abre la lista. Es una mejora de descubribilidad, no un defecto. Severidad INFO. Si Neo prefiere apertura al clic, es un cambio de 1 línea con decisión de `/sati` (Caso B, sin reabrir el bloque); recomendado revisarlo en su visto manual móvil.
- **INFO-2 (b) 44 px en `ShareLinks.tsx:404` («Ver vista previa del resumen», min-h-11) y `LegalFooter.tsx:12` (LEGAL_LINK_CLASS min-h-11)**: preexistentes, fuera del alcance de REQ-UXC17-001..004 (el diff del bloque en ShareLinks.tsx solo añade la descripción, 3 líneas); ya registrados en `claude/deuda-017-pulido.md` (INFO-1/INFO-2). Sin acción en F; candidatos a pulido final (Bloque H) o a pagar antes de T2390 si Neo lo decide.
- **INFO-3 comando e2e sin variables de entorno**: la evidencia de T2364/T2365 no deja escrito `PHONE_HMAC_KEY`/`ARGOS_PUBLIC_BASE_URL`; reproducible con la receta de `deuda-016-e2e-env-ci.md`. Sin acción de código.

## (c) Reformulación H-17-F1
Verificada coherente y completa: spec REQ-UXC17-002 y SC-017-008, tasks T2361(2) (prueba de inspección de fuentes), T2362 (CountrySelect único, adoptado en AccountPhone) y T2365 (Ficha QR solo muestra el teléfono); la premisa original («todos los formularios con teléfono») no tenía respaldo en src/ (un solo campo editable). Traza CUMPLE; ningún REQ/SC quedó sin prueba. La reformulación no relaja el requisito: lo hace comprobable y cubre formularios futuros.

## Pendiente humano (Neo, Nivel 2)
Marcar [x] T2360..T2366 y visto manual móvil del selector (clic en el campo vs flecha, INFO-1). `/morpheus` ejecuta `gh-project-sync.mjs sync`. Bloque G no se inicia sin esas marcas.
