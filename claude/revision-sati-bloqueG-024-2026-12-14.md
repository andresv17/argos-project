# Revision visual /sati — Feature 024, Bloque G (cd2be7e, 21c6b3f) — 2026-12-14

Alcance real: la app completa exige login y API/BD, no hay servidor sencillo. Se montó un arnés Vite temporal (fuera del repo, en scratchpad) que renderiza el componente REAL `HelpCard.tsx` con los 5 textos reales de `help-copy.ts` y Tailwind real, más el párrafo de «Foto del Hogar» copiado de `HouseholdPhoto.tsx:80`. NO se vio la integración en la ficha (barra de pestañas, márgenes del contenedor real, HomeScene); eso queda sin verificar visualmente.
Medido con Playwright (anchos 320/1024/1280). Capturas: `claude/captura-sati-bloqueG-{320,1024,1280}.png`.

| Vista | Ancho | Resultado |
|---|---|---|
| HelpCard Modo cuidador | 320 | OK (sin scroll horizontal; scrollWidth 320) |
| HelpCard Compartir | 320 | OK |
| HelpCard Propietarios (viñetas) | 320 | OK |
| HelpCard Registro | 320 | OK |
| HelpCard QR (lista 1..3) | 320 | OK, ver BAJA-1 (columna de texto angosta) |
| Las 5 tarjetas | 1024 | OK (tarjeta 992 px, texto 655 px = 65ch) |
| Las 5 tarjetas | 1280 | OK (texto 655 px = 65ch, sin scroll) |
| Estilo tarjeta | 320/1024/1280 | OK: fondo rgb(241,246,242)=#F1F6F2, borde izq. 6 px #1F3D36, icono «?» aria-hidden |
| Nota «Foto del Hogar» (T4030) | 320 | OK en arnés: 4 líneas, `break-words`, «aparezca» no se corta |
| Nota «Foto del Hogar» | 1024 / 1280 | OK: 1 línea |
| Contraste texto/tarjeta | todos | OK: texto 16.3:1, título 10.8:1, «?» blanco/Bosque 11.8:1 (AA >= 4.5) |
| Texto base | todos | OK 16 px (nota Foto del Hogar 14 px, 16.3:1 aprox. sobre blanco) |
| Pestañas de la ficha, objetivo táctil | n/a | OK por código: `min-h-12` (48 px) en `PetDashboard.tsx:410`; no medido en vivo |
| Integración real de las 5 pestañas en la ficha | 320/1024/1280 | NO VERIFICADO (sin servidor con login/BD) |

## Defectos
- BAJA-1 `HelpCard.tsx:31` (grid `grid-cols-[auto_1fr]` con icono de 36 px + gap-x-4 + p-4): a 320 px el texto queda en 197 px de 288 (~25 caracteres por línea), tarjetas largas (QR ~1000 px de alto). Legible y sin desborde; el prototipo es la referencia aprobada. Opcional: icono junto al título y texto a todo el ancho de la tarjeta en < md.
- BAJA-2 `HelpCard.tsx:46`: los `children` (avisos operativos de CarePurpose) van a `text-sm` (14 px); verificar contraste del color real de esos avisos en la ficha (no medido).
- Sin defectos CRIT, ALTA ni MEDIA en lo verificable.

## Pendiente de ojo humano (Neo, [HUM])
Recorrer la ficha real a los 3 anchos: las 5 pestañas, la nota de Foto del Hogar dentro de HomeScene y los avisos hijos de HelpCard.
