# Cumplimiento contra ADN-superdesign.md — dos alternativas (rehechos 2026-12-11, 2.ª ronda)
Fuentes: `claude/prototipos-023-parametros/ADN-superdesign.md`, `tailwind.config.ts`, `styles.css` (tipografía global), `Field.tsx` (Button), `PetDashboard.tsx` (STAT_CARD, hero). CSS compilado con el `tailwind.config.ts` real; en `carne-render.js` los colores salen de `TOKENS` (una línea por token con su origen). Regla de Neo: sin crema/clay como relleno, sin forest junto a crema, una sola familia por pieza, cuerpo blanco / cool-gray.

Archivos: `novedades-a.html`, `novedades-b.html`, `carne-a.html`, `carne-b.html` (tema por `data-theme` del body), `carne-render.js`, `base.css`, capturas `captura-{novedades,carne}-{a,b}-{320,1024,1280}.png`, PNG `png-carne-{a,b}-{luna,milo,largo,memoria}-1080x1440.png`.

## Común a A y B
| Elemento | Token / clase | Origen |
|---|---|---|
| Fondo de página | `bg-slate-50` (sin page-gradient: `[background-image:none]`) | ADN slate-50 |
| Tarjetas | `rounded-panel border border-hairline bg-white p-card shadow-glass` | radio panel, hairline = slate-200 del ADN, shadow glass |
| Bloques internos | `rounded-block border-hairline bg-slate-50 p-4` | radio block; slate-50 ADN (antes clay) |
| Titulares | `font-display tracking-tight` (Tipi Display 800, -0.02em) | styles.css base + fontFamily.display |
| Cuerpo / énfasis | Inter 400 / `font-semibold` 600; cero 700 | fontWeight map |
| Texto | `text-text-primary`, `text-text-muted`, `text-white/80` en hero | colors |
| Pastilla «Última versión» y tipo de carné | `bg-lime` | colors.lime |
| Foco | `focus-visible:ring-2 ring-terracota ring-offset-2` | ADN |
| Radios de botón | `rounded-panel` (píldora a 48 px) | tailwind radius; Neo |
| PNG: fondo | slate-50 sólido; sin marco ni barras | ADN slate-50 |
| PNG: tarjetas/mosaicos | blanco, borde #E2E8F0 (hairline) 2 px, radios 3U-4U, sombra rgba(15,23,42,.1) | hairline, shadow-glass |
| PNG: tipografía | Tipi Display 800 (titulares), Inter 400/600 | ADN |
| PNG: QR | módulos midnight sobre blanco | colors.midnight |
| PNG: foto de ejemplo | hairline, white, terracota-soft + cuerpo de la familia | colors |
| «En memoria» | pastilla blanca con texto midnight | white, midnight |

## Alternativa A — familia midnight, acento terracota
| Elemento | Token / clase |
|---|---|
| Encabezado /novedades y de versión | `rounded-hero bg-midnight shadow-hero p-card md:p-12 text-white` (sólido, sin forest) |
| Primario | `bg-midnight text-white hover:bg-midnight/90 rounded-panel shadow-lg shadow-midnight/10` |
| Secundario / enlaces | `border-midnight bg-white text-midnight hover:bg-slate-100` |
| Última versión | `ring-2 ring-terracota` + pastilla lime con texto midnight |
| Carné UI | casillas `accent-midnight`; títulos `text-midnight` |
| PNG cabecera | midnight sólido (sin degradado), símbolo y «Tipi» blancos, sombra rgba(18,22,35,.2) |
| PNG acento | pastilla y punto terracota; títulos del QR midnight; cuerpo de la mascota de ejemplo midnight |

## Alternativa B — familia forest (degradado hero), acento lime
| Elemento | Token / clase |
|---|---|
| Encabezado | `rounded-hero bg-hero-gradient shadow-hero text-white` (midnight → forest 135°) |
| Primario | `bg-midnight text-white hover:bg-forest` |
| Secundario / enlaces | `border-primary text-primary` (forest) `hover:bg-slate-100` |
| Última versión | `ring-2 ring-lime` + pastilla `bg-lime text-forest` |
| Carné UI | casillas `accent-forest` |
| PNG cabecera | degradado midnight → forest 135°, símbolo blanco, sombra rgba(18,22,35,.2) |
| PNG acento | pastilla y punto forest; títulos del QR forest; mascota de ejemplo con cuerpo forest |

Hex fuera de tokens: ninguno (HTML y CSS 0; JS solo dentro de `TOKENS`). Crema/clay/cream: 0 usos en HTML, JS y PNG. Texto «Lo nuevo que hicimos…»: 0 (grep).
Viñetas `marker:text-terracota` y el logo SVG de marca (forest, `public/brand`) se conservan en ambas.

## Chat del asistente IA (chat-a.html; capturas `captura-chat-a-{320,1024,1280}.png`)
Texto de cabecera sin cambios («Asistente IA», «Pregúntale al asistente», aviso de privacidad). Sin crema ni verde en burbujas.

| Parte | Hoy (src) | Propuesto (token oficial) | Origen |
|---|---|---|---|
| AssistantChat.tsx:284 — fondo de la conversación | `bg-cream/60` + `border-hairline` | `bg-slate-50 border-hairline` | ADN slate-50 / colors.hairline |
| SharedAssistant.tsx:56 — contenedor de chat | `bg-cream/60` | `bg-slate-50` | ADN slate-50 |
| SharedAssistant.tsx:47 — aviso de privacidad | `bg-cream` | `bg-slate-50` | ADN slate-50 |
| SharedAssistant.tsx:57 — área del log | `bg-white` | sin cambio (`bg-white`) | colors.surface-solid |
| AssistantChat.tsx:140 — burbuja del usuario | `bg-primary text-cream` (forest) | `bg-midnight text-white` | colors.midnight; ADN: midnight es el primario |
| SharedAssistant.tsx:61 — burbuja del usuario | `bg-midnight/10 text-midnight font-semibold` | `bg-midnight text-white font-semibold` (igual que el portal) | colors.midnight |
| AssistantChat.tsx:144 — burbuja del asistente | `bg-accent-soft text-slate-800 border-hairline` (crema) | `bg-white text-text-primary border-hairline shadow-sm` | surface-solid, text-primary #14231F, hairline |
| SharedAssistant.tsx:62 — burbuja del asistente | `bg-white text-slate-800 border-hairline` | `bg-slate-50 text-text-primary border-hairline` sobre el log blanco (en el portal blanca sobre slate-50) | slate-50, text-primary |
| Etiquetas «Tú» / «Asistente IA» | `text-text-muted text-xs font-semibold` | sin cambio | colors.text-muted |
| Campo de pregunta | `border-border-strong bg-white text-slate-800` | `text-text-primary` (resto igual) | border-strong, text-primary |
| Enviar pregunta | `Button` primary (midnight, hover forest) | `bg-midnight text-white hover:bg-midnight/90` en la alternativa A (o `hover:bg-forest` si se mantiene el Button real) | Button / ADN |
| AssistantHerdPanel.tsx | sin colores propios (selector y avisos con `slate-*`) | sin cambio | n/a |
| Foco | `ring-terracota ring-offset-2` | sin cambio | ADN |

## Tarjeta «Estado de vacunación» (vacunacion-a.html; capturas `captura-vacunacion-{320,1024,1280}.png`)
Una sola propuesta. Justificación: hoy es forest sólido con texto crema, pegada al hero (midnight→forest) y rompe la regla «sin crema, sin forest junto a crema»; ninguna otra tarjeta de la ficha es verde. La pasa a la familia blanca de Edad y Último peso (ADN: tarjeta blanca, borde slate-200, título Tipi Display midnight) y deja el color solo en los iconos de estado, que es el uso que el ADN reserva a terracota/danger/emerald. Texto («Estado de vacunación», recuentos, «Todo al día») y estructura (section, h3, p, ul, 3 filas) sin cambio; solo clases en `PetDashboard.tsx` AlertsCard.

| Parte (PetDashboard.tsx, AlertsCard) | Actual | Nuevo | Origen |
|---|---|---|---|
| Fondo de la tarjeta | `bg-primary` (forest) | `bg-white` | colors.surface-solid; ADN «tarjeta blanca» |
| Borde | ninguno | `border border-hairline` | colors.hairline = slate-200 del ADN |
| Texto base | `text-cream` | `text-text-primary` (#14231F) | colors.text-primary |
| Sombra | `shadow-hero` | `shadow-glass` (igual que Edad/Peso) | boxShadow.glass |
| Título h3 | `text-lg font-semibold` | `font-display text-lg tracking-tight text-midnight` (Tipi Display 800, -0.02em) | fontFamily.display, colors.midnight |
| Recuento «N alertas activas» | `text-2xl font-bold` (hereda crema) | `text-2xl font-bold text-midnight` (Inter 600) | colors.midnight |
| Filas de la lista | heredan crema | `text-sm` heredando `text-text-primary` | colors.text-primary |
| Icono vencidas | crema | `text-danger` | colors.danger |
| Icono próximas | crema | `text-terracota` (icono, permitido por la regla de Neo) | colors.terracota |
| Icono al día | crema | `text-emerald-700` (estado activo del ADN) | ADN emerald-700 |
| Radio, relleno, rejilla (`rounded-panel p-card col-span-2 lg:col-span-5 lg:row-span-2`) | — | sin cambio | — |

Hex sueltos: 0. Crema/clay/forest como relleno: 0. Pesos: Inter 400/600 y Tipi 800; cero 700. Contraste sobre blanco: danger ~6,5:1, emerald-700 ~5,5:1, text-primary >12:1, midnight >16:1; terracota solo en icono (no texto). Sin desborde horizontal a 320, 1024 y 1280 (scrollWidth = viewport). `base.css` recompilado con el `tailwind.config.ts` real.
