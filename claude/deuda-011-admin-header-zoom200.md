# DEUDA-011-ADMIN-HEADER-ZOOM200

- **Origen:** Feature 013, Bloque D (T1847). Decisión Neo 2026-11-28: registrar como deuda, fuera de alcance 013.
- **Qué:** con texto al 200 % a 320 px, el bloque de cabecera de /admin desborda horizontalmente (scrollWidth 478 > 320). Afecta a t1269 y t1305 («texto al 200 % a 320 px»).
- **Causa probable:** logo h-12 + texto «Administración» + botón en la misma fila, con fuente al 200 %. El Bloque D no tocó la cabecera; viene de 010/011.
- **Acción:** revisar la cabecera en un ticket aparte.
