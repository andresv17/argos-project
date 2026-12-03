# Bloque B (020) — evidencia Keymaker

- `base/` (T2750): linea base previa a los cambios (`resultado.txt`). Ficha publica `/e/:token` con y sin foto de perfil (hoy sin `<img>`), ficha (badge fijo «Perfil activo»), pestana Compartir con QR; 320/640/1024, desborde horizontal 0.
- `capturas.ts`: `E2E_API_PORT=3700 E2E_WEB_PORT=5700 npx tsx claude/evidencia-020-B/capturas.ts base|final` (harness 3800/5800).
- `final/` (T2757): mismo recorrido tras T2751..T2756. Pestaña QR tras Álbum con aviso de privacidad; aviso literal en Compartir; badge «Emergencia activa» con el QR encendido; /e/:token con foto (1 `<img>`, carga real naturalWidth=600) y sin foto (0 `<img>`); desborde horizontal 0 en todas las capturas (320/640/1024). El panel de vista previa del resumen solo aparece con el formulario de creación abierto (no capturado).
