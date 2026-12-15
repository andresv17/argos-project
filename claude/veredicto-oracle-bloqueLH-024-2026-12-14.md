# Veredicto /oracle — Feature 024, Bloques L (#183, 1738604) y H (#191, 6f0cdb6) — 2026-12-14

Rama 024-pulido-ux-gestion-admin. Auditoría forense en disco; sin push, sin PR, sin [x], sin editar código/contratos/specs.

## Gates etapa 1
- `npx tsc --noEmit`: exit 0.
- vitest dirigido: 16 archivos, 204 tests, 0 fallos (t4065, t1131, t1528, t3012, t1411, t1407, t1810 [legal-013], t2651 [fixtures legal-013], t2361 x1, t2794, t3674-render/vista/ficha, t3692, lote-13dic-item9).
- `verify-oracles.sh`: 1298 archivos, 0 oráculos débiles, CUMPLE.
- `verify-traceability.sh --feature 024`: CUMPLE (44/152 IDs trazados, pureza 0 violaciones).

## Bloque L — PASS CON CONDICIONES
1. T4122/T4123 cumplen tasks.md: render Canvas rediseñado, opciones de 023 conservadas, suites y asserts actualizados. OK.
2. CR80: 2022x1276 (ratio 85,6/54 verificado en test), frente+reverso apilados en PNG 2144x2735 (margen 61). Paleta Tipi (midnight, forest, mint, terracota solo en línea de cabecera y aviso). Sin datos del dueño ni insignias ni alertas médicas (test con regex; modelo sin campos de dueño). Sin crema/clay en el render. OK.
3. Aviso literal M-02 en `PET_CARD_TEXTS.noQrNote`, dibujado solo con `back.kind==='noQr'` (pet-card-render.ts, bloque `model.back.alert`); sin QR ni módulos (test: 0 fillRect #000000). Con QR el aviso no aparece (test negativo). OK. Contraste aviso 5,96:1.
4. PetCardDownload.tsx:51-52 `includeChip=false`, `includeBirth=true` sin cambio (t3674-carne-ficha-023.spec.ts:23). OK.
5. Pruebas: no débiles en lo esencial (dimensiones, translate de caras, texto literal, QR módulos == modelo, nombre largo M-03, memorial). Hallazgo BAJA-L1: ninguna prueba fija la paleta del render (hex Tipi) ni prohíbe clay/crema; BAJA-L2: el regex de "sin dueño/insignias" es una lista corta de palabras.
6. Carpeta `Carné/`: `git ls-files | grep -i '^Carn'` = 0; no existe en el worktree ~/argos-wt-024 (solo untracked en el árbol principal). No está en el repo. OK.

Hallazgos:
- MEDIA-L1 (procedural): T4121 [HUM] (aprobación visual de Neo) sigue `[ ]` en tasks.md y el registro no deja constancia de aprobación; el código afirma "aprobado por Neo" (pet-card-render.ts:4, pet-card-view.ts:14). Condición: Morpheus/Neo registran la aprobación en disco antes de dar T4122 por buena.
- BAJA-L1/L2 arriba. INFO: capturas del carné real (T4123 "capturas actualizadas") no se regeneraron; solo existen las del prototipo (claude/prototipos-024-bloque-l/). No bloquea: la prueba local de T4123 es vitest.

## Bloque H — PASS CON CONDICIONES
7. T4062 (plugin Tailwind con fuente única `panel-box`, `inset-box`, `confirm-box`, `field`, `aviso`), T4063 (36 archivos migrados), T4065 (t4065, 5 tests) cumplen. T4064 CUMPLE PARCIAL: Field.tsx y FIELD admin migrados a `field`, pero ver MEDIA-H1.
8. `grep -rE "(bg|from|to|via|border|ring)-(cream|pastel-cream|admin-cream)" src`: solo restan `bg-admin-cream` en líneas `min-h-screen` (CareLinkPublic:29, EmergencyPublicPage:159, SharedPage:45, AdminPortal:113/227/347) = fondos de página. OK.
9. `bg-amber-50` en src: 0 ocurrencias; el ámbar vive solo en `.aviso` (tailwind.config.ts, `aviso.bg #FFFBEB`). OK.
10. Contrastes calculados: text-primary/blanco 16,28; sobre surface-sunken 14,86; text-muted/blanco 7,58 y sobre sunken 6,92; border-strong/blanco 4,76 (>=3); foco terracota/blanco 4,48 y sobre sunken 4,09 (>=3, regla de Neo permite terracota en anillo de foco); danger 6,47; aviso texto 14,44, borde 4,84; cream como texto sobre midnight 14,77 y sobre forest 9,67. border-panel 1,48 y border-disabled 2,34 son decorativos/deshabilitado (exentos 1.4.11; confirm-box usa border-strong 2px). Todo AA. OK.
11. DESVIACIÓN pastel.cream retirado y `cream` conservado solo como texto: SE ACEPTA, sin cambio exigido. Razón: `text-cream` sobre bg-primary/midnight lo exige t1407 (no text-white), el uso es texto (14,77:1 y 9,67:1), ninguna superficie lo usa (grep y t4065 línea "pastel.cream undefined" y `(bg|from|to|via)-cream` = 0), y el comentario en tailwind.config.ts lo documenta. Recomendación BAJA: renombrar a `text-on-dark` en una feature posterior.
12. DESVIACIÓN fixtures legal-013: verificado por diff palabra a palabra que en `terms-baseline.html` y `privacy-baseline.html` solo cambió `bg-cream` -> `bg-clay` en el atributo class del div exterior; texto legal intacto. Ningún archivo bajo `legal/**` ni `privacy-content.ts` aparece en el commit (la regla de Neo, entorno-y-lecciones.md:56 DEUDA-LEGAL-PRIVACIDAD-024, protege el contenido legal). Los hashes de legal no se derivan de la clase del layout; t1810, t2651, t1411 y t3519-terminos pasan. DICTAMEN: el cambio ESTÁ PERMITIDO (es presentación, no contenido legal) y se acepta. Observación: LegalLayout pasó a `bg-clay` (#F4EFE8, tono cálido) como fondo de página; es lista blanca, pero Neo puede preferir otro neutro.

Hallazgos:
- MEDIA-H1: barrido T4064 incompleto en campos de acceso: Field.tsx:46-47 (`AUTH_INPUT` login/register) conserva `bg-clay/30` y `focus:ring-4` propio en vez de `field`; el aviso/confirm de los tres flujos y varios controles sueltos (PetDashboard.tsx:52, ChipRegisteredDialog.tsx:75 textarea, CareLinksPanel.tsx:180) usan clases propias blancas. `bg-clay/30` es un tinte crema en una caja de texto (REQ-UXS24-002 "ninguna caja crema"); la prueba t4065 no lo detecta porque solo busca cream/pastel-cream/admin-cream. Además `bg-meadow` (#E8E6D5), `bg-accent-soft` (#F6F1E4) y `sky` (#F7F3E8) son tonos crema residuales en superficies (HouseholdPhoto.tsx:268, PetCards.tsx:95, NotificationCenter.tsx:112 bg-clay/50); el inventario de 36 no los incluía. Condición: Neo/Morpheus deciden si esos tintes quedan (probable decisión de producto) o se barren en un ajuste corto; si quedan, anotar en tasks.md.
- BAJA-H1: la prueba t4065 es estática por regex de línea: la lista blanca `min-h-screen` ignora fondos en la misma línea de otras clases, y solo escanea src/presentation; los tests de contraste no cubren `border-disabled` ni foco sobre `sunken` (aquí verificados a mano).
- BAJA-H2: el log del keymaker cita ajustes en t2361 y t2794, pero el commit no modifica esos specs (ambos pasan sin cambio); inexactitud documental.
- INFO: T4061 [DESIGN] sin aprobación de Neo registrada en disco (registro:5624 "pendiente aprobacion Neo"), mismo criterio que MEDIA-L1.

## Resumen
- Bloque L: PASS CON CONDICIONES (MEDIA-L1 aprobación T4121 sin constancia).
- Bloque H: PASS CON CONDICIONES (MEDIA-H1 tintes crema residuales en campos de acceso y superficies; aprobación T4061 sin constancia).
- Desviación 11: aceptada. Desviación 12: permitida y aceptada.
- No se marcó [x]; techo REVIEW.
