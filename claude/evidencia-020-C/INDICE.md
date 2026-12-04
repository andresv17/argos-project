# Evidencia 020 — Bloque C (medios y visor)
Sin capturas PNG (decisión de Neo): las mediciones salen del DOM en `base/resultado.txt` y `final/resultado.txt`.
Reproducir: `E2E_API_PORT=3700 E2E_WEB_PORT=5700 npx tsx claude/evidencia-020-C/capturas.ts base|final`.
Línea base (T2770): el lightbox de mascota y el de la cuenta renderizan igual (288/600 px), solo con «Cerrar»; sin zoom, sin descargar, sin navegar.
Final (T2781): lightbox con zoom 1x -> 2x -> 1x (teclas + y 0, doble clic), barra Cerrar/−/+/Descargar (descarga «Foto de perfil de Luna.jpg»), Mi cuenta con «Eliminar foto» + confirmación y vuelta a iniciales (avatarVersion null).
