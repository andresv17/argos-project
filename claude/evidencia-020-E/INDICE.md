# Bloque E (020) — evidencia Keymaker

- `base/` (T2730): línea base previa a los cambios, 12 pantallas x 320/360/390/640 (`resultado.txt`: desborde horizontal 0; menú de perfil fuera del viewport l=-61 a 320/360/390).
- `final/` (T2740): mismo recorrido tras T2733..T2739 + `ficha-hero-1024.png`. Desborde horizontal 0 en 52/52 capturas; menú de perfil dentro del viewport a 320/360/390/640; titular de la ficha a 1024: 1 línea (96 px).
- Mínimos a 320 y 640 (línea `MIN` de `resultado.txt`): táctil < 44 px solo el enlace «Saltar al contenido» (sr-only); texto < 14 px solo «Hasta 20 fotos por vez.» (12 px, pre-existente en Álbum).
- `capturas.ts`: `E2E_API_PORT=3700 E2E_WEB_PORT=5700 npx tsx claude/evidencia-020-E/capturas.ts base|final` (harness 3800/5800 porque un Vite huérfano pid 1553 ocupa el 5500 con config Tailwind vieja).
