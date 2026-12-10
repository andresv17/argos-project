# Acta de fidelidad visual bloque A (T2723, Sati) — 2026-12-03

Script `capturas-sati.ts` (Playwright, es-CO, fullPage). Harness aislado user 3500/5500 y admin 3600/5600, SQLite temporal. Crudo en `resultado.txt`. 14 pantallas x 320/640/1024 = 42 capturas, desborde horizontal 0 px en todas. Sin tocar codigo.

| Prefijo (`-320/-640/-1024.png`) | Pantalla | Veredicto |
|---|---|---|
| riel-mas-cerrado / riel-mas-abierto / riel-mas-recerrado | Riel con +: cerrado, abierto, 2do clic | CUMPLE (REQ-001): aria-expanded true/false, formulario cierra, foco vuelve al + |
| aviso-ficha-visible / aviso-tras-cambiar-pestana | Aviso «Ficha de Luna en Mis mascotas.» y tras cambiar a Album | CUMPLE (REQ-002): aviso desaparece; contraste 9.23:1 |
| beta-appshell / beta-admin-acceso / beta-admin-portal / beta-login | Beta en AppShell, /admin (acceso y portal), /login | CUMPLE con observacion 320 (ver abajo) |
| escena-sin-mascotas | Tipis > Escena en hogar sin mascotas | CUMPLE (REQ-005/006): sugerencia de fotos, «Crear imagen» deshabilitado + motivo «Agrega al menos una mascota a este Tipi antes de generar la escena.» |
| tipis-burbuja-dueno / tipis-reader-burbuja-dueno | Tipis titular y READER | Sin burbuja «Dueño» en Tipis; ver pregunta Q1 |
| estado-vacunacion-titular | Mis mascotas: Estado de vacunacion | CUMPLE (REQ-008): «Dueño» solo junto a la foto (riel + cabecera), no al final de la tarjeta |
| tipi-ajeno-reader | READER en Tipi ajeno | CUMPLE (REQ-009): 0 «Alertas:», 0 «Sin alertas», 0 «alertas activas», 0 «Estado de vacunación»; hueco sin texto de reemplazo |

## WCAG 1.4.3 (texto normal, AA 4.5:1)
| Elemento | Ratio | Resultado |
|---|---|---|
| Beta en AppShell (crema #EFE8D8 sobre #1D212D, 12 px/600) | 13.17 | AA |
| Beta en /admin (crema sobre #121623) | 14.77 | AA |
| Beta en /login (crema sobre foto oscura; medido por pixel #294748) | 8.24 | AA (la medicion automatica dio 1.14 por fondo de imagen; es artefacto) |
| Aviso Ficha de X (#064E3B sobre #ECFDF5) | 9.23 | AA |
| Sugerencia de fotos (#1F3D36 sobre #EBF8C9) | 10.58 | AA |
| Motivo NO_PETS (#1E293B sobre blanco) | 14.63 | AA |
| «Crear imagen» deshabilitado (gris visual) | exento 1.4.3 (componente inactivo) | informativo |
Borde de Beta (crema 50% / bosque 40%): decorativo; el texto + `aria-label` «Plataforma en fase Beta» (role=img, no enfocable) lo identifican; sin requisito 1.4.11.
