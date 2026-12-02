# T2605 — Inventario del logo (019, Q19-01=b) — Keymaker, 2026-12-02

## public/brand/ (12 SVG, estado en commit da2194b)
| Archivo | `<rect>` | Nota |
|---|---|---|
| tipi-logo-horizontal-crema.svg | 1 (`266x150`, `fill="#1F3D36"`) | CANDIDATO T2606 |
| tipi-logo-vertical-crema.svg | 1 (`160x232`, `fill="#1F3D36"`) | CANDIDATO T2606 |
| tipi-icono-app.svg | 1 (`120x120 rx=27`, `#1F3D36`) | NO crema: icono de app con fondo redondeado; fuera de alcance |
| tipi-simbolo-crema.svg, tipi-simbolo-simple-crema.svg | 0 | ya transparentes |
| tipi-logo-horizontal.svg, tipi-logo-vertical.svg, tipi-simbolo.svg, tipi-simbolo-simple.svg | 0 | variantes verdes |
| tipi-notif-con-novedades.svg, tipi-notif-sin-novedades.svg | 0 | iconos de notificacion |

## Referencias en codigo
- `/brand/*` usados hoy: tipi-simbolo.svg (AppShell, AuthPages, LegalLayout, AboutPage), tipi-logo-horizontal.svg (AdminPortal), notif-*.svg. NINGUN `*-crema.svg` se referencia aun en src/ (se usaran en T2613/T2624).
- Prueba existente `tests/unit/t1407-paleta-tipi-dominio-010.spec.ts` solo exige existencia de los archivos crema (no su contenido) y `#1F3D36` en `public/favicon.svg`: la edicion no la rompe.

## Dockerfile
`COPY public public` (linea 13) precede a `RUN ... vite build` (linea 15): OK, `/brand/*` se empaqueta en produccion.
