# ADN de Superdesign para /admin (aprobado en 019) — fuente del prototipo de Parámetros

Fuentes: draft 13 «Parámetros y Límites» (`cc7f91c7-e7fd-417c-a29d-c67c245c8435`, bajado con `superdesign get-design`); `tailwind.config.ts` (tokens oficiales 019); `src/presentation/admin/` (AdminCard, AccordionBlock, ParametersPanel, AbsenceParameterEditor, styles.css). Los drafts 11, 12 y 14 dieron «Internal server error» en el CLI; se cubrieron con el código real.

- **Paleta:** midnight `#121623` (botón primario, encabezado, títulos); forest `#1F3D36` (hover primario); cream `#EFE8D8` (texto sobre midnight); admin-cream `#FAF9F6` (fondo plano); meadow `#E9F1EF` (hover outline); terracota `#C4552D` (solo anillo de foco e iconos); texto `#14231F`; muted `#475569`; danger `#B91C1C`; slate 50/100/200/500 `#F8FAFC/#F1F5F9/#E2E8F0/#64748B`; emerald-100/700 `#D1FAE5/#047857` (insignia/estado activo).
- **Tipografía:** Tipi Display 800 en todos los h1-h6 (tracking -0.02em); Inter 400 cuerpo y 600 énfasis; nada de 700. Escala: título tarjeta 1.5rem, h1 1.5-2.25rem, fila/título de bloque 1rem, apoyo y botones 0.875rem, campo 1rem.
- **Radios:** tarjeta 1.5rem (draft 13, rounded-3xl); bloques internos y mosaicos 1rem (rounded-2xl); botones y campos 0.75rem (rounded-xl); insignias/pastilla 9999px.
- **Sombras:** tarjeta `0 4px 20px -2px rgba(18,22,35,.05)` (shadow-admin); encabezado `0 25px 50px -12px rgba(18,22,35,.2)`; botón primario shadow-sm.
- **Bordes:** tarjeta slate-200 1px; campos slate-500 1px; peligro 2px danger.
- **Espaciado:** tarjeta p 1.25rem (móvil) / 2rem (>=640); hueco entre tarjetas 1rem / 1.5rem (>=1024); controles min-h 48 px.
- **Tarjeta:** blanca, borde slate-200, título Tipi Display midnight. Mosaico de valor: slate-50, borde slate-200.
- **Botones:** primario midnight + texto cream, hover forest; contorno blanco + texto midnight, hover meadow; peligro contorno danger; deshabilitado slate-100 con texto muted (como «Guardado» del draft 13).
- **Campos:** borde slate-500, rounded-xl, texto base; **foco** = anillo 2 px terracota con separación 2 px; **error** = texto danger 600 (role=alert) + borde danger.
- **Encabezado contraíble:** botón de ancho completo, min-h 56 px, título 600 (o Tipi Display en tarjeta), chevrón muted 20 px que gira 180°, hover slate-50, borde slate-200 rounded-2xl; panel con `hidden`.
