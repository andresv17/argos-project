# T2759 (020, Bloque B) — evidencia Sati (HEAD a468ba7)
Script: `E2E_API_PORT=3700 E2E_WEB_PORT=5700 npx tsx claude/evidencia-020-B/sati/capturas-sati.ts` (harness 3800/5800). `resultado.txt` trae overflow, textos con contraste y controles medidos. Capturas 320/640/1024, desborde horizontal 0 en todas (27 archivos).
- `qr-*`: pestana QR tras Album, aviso de privacidad de la foto (7 de 14 pestanas: Registro, Compartir, Propietarios, Modo cuidador, Album, QR, Peso...).
- `compartir-*`, `vista-previa-cta-*` (+ `vista-previa-foco-1024.png`): aviso literal de Compartir; boton de acento (lime #C5F35A sobre forest #1F3D36 = 9.19:1, 232x48 px, foco anillo terracota 2 px).
- `badge-emergencia|perfil|memoria-*`: Emergencia activa (9.19), Perfil activo (9.19), En memoria (blanco sobre blanco/20 en hero oscuro; el 1.14 del script es falso positivo de fondo translucido, real ~8:1).
- `publica-con-foto-*` (1 img, alt «Foto de Luna», sin datos del dueno) y `publica-sin-foto-*` (0 img, sin marco ni texto).
Hallazgos: ver log-sati.md (2026-12-03 T2759).
