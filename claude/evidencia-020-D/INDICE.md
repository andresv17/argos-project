# Evidencia 020 — Bloque D (tooltips y localización)
Sin capturas PNG (decisión de Neo): las mediciones salen del DOM en `base/resultado.txt` y `final/resultado.txt`.
Reproducir: `E2E_API_PORT=3700 E2E_WEB_PORT=5700 npx tsx claude/evidencia-020-D/capturas.ts base|final`.
Línea base (T2790): Solicitudes sin botones de ayuda; selector de indicativo con 8 «Frecuentes» (CO, MX, US, ES, AR, CL, PE, EC) + alfabético + «Otro país» (250 opciones); `GET /api/account/country-hint` = 404; zona del navegador `America/Bogota` con 418 zonas IANA soportadas.
Formulario de síntoma (código): campo `occurredTime` (HH:mm) sin zona visible ni selector; la hora se guarda como hora de pared sin zona.
Final (T2797): InfoTip en los 4 grupos de Solicitudes (panel 288 px dentro de 320, Esc devuelve el foco, clic fuera cierra); selector de indicativo sin «Frecuentes» ni «Otro país» (249 opciones, «Tu país» + «Todos los países»); `GET /api/account/country-hint` = 200. T2801 parcial (ver log-keymaker).
