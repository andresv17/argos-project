# T2610 — Línea base local de funcionalidad (019) — Keymaker, 2026-12-02
Servidores aislados: API 3600 y Vite 5600 (E2E_API_PORT=3400/E2E_WEB_PORT=5400, harness Google simulado del admin; SQLite temporal). Sin tocar 3100/5173. Version visible v0.18.0.
Script reproducible: claude/evidencia-019-baseline/baseline.ts. Resultado crudo: claude/evidencia-019-baseline/resultado.txt. Capturas 320 y 1280 (PNG) en la misma carpeta.

| Flujo | Resultado |
|---|---|
| /login (usuario+clave) | OK, entra a / |
| Mascotas (/) + ficha inline de Luna (Registro/Peso) | OK |
| Hogares (/households, titulo "Tipis") | OK |
| Perfil (/cuenta) | OK |
| Respaldo (/backup) | OK |
| Solicitudes, Acerca de | OK |
| /admin acceso + login Google simulado | OK |
| /admin: Solicitudes, Parametros, Visitas y QR, Perfiles y roles, Sugerencias, Terminos y privacidad, Acerca de | 7/7 OK |
| Desbordamiento horizontal 320/1280 | 0 px en todas las vistas web |
| Consola | 4 errores esperados: 401 de /api/auth/me y 404 de /api/admin/session antes de iniciar sesion; 0 pageerror |

Observacion visual (linea base, no defecto nuevo): a 320 la barra superior apila 3 filas de navegacion; es el estado previo al rediseño.
