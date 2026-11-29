# DEUDA-011-ADMIN-E2E-429-CUOTA

- **Origen:** Feature 013, Bloque D (T1847). Decisión Neo 2026-11-28: registrar como deuda, fuera de alcance 013.
- **Qué:** t1270 «reinicio de cuota» recibe 429 ERR-RATE-LIMITED cuando se ejecuta dentro de la corrida completa del archivo (acumulación de límite de frecuencia). Pasa aislado (`-g "reinicio"`).
- **Acción:** aislar el contador de cuota por prueba o reiniciar el límite entre casos. Ticket aparte.
