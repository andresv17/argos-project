# Acta Sati — 020 pestaña «Propietarios» en tarjetas (v2, con correcciones de Neo, 2026-12-03)
Prototipos: `claude/prototipos-020-propietarios/index.html` (2+ propietarios) y `un-solo-propietario.html` (1 propietario). Capturas de index: `captura-320/640/1024.png`. Medido: desborde 0 px, hueco título→primera fila 16 px, padding-bottom del panel 96 px (compensación de scroll conservada).

## Cómo queda (tres tarjetas, en este orden)
1. **Propietarios de X**: solo la lista. Cada propietario es una fila-mosaico idéntica a la de miembros de un Tipi (`rounded-2xl border-white bg-white/60 shadow-sm hover:bg-accent/30`, avatar `h-12 w-12 rounded-full bg-forest text-lime` con iniciales, nombre + @usuario, rol como etiqueta: Propietario principal en midnight, Co-propietario en accent/forest, «Tú» en texto). Texto del rol sin cambios.
2. **Invitar** (tarjeta propia, en medio): label, campo, ayuda y «Enviar invitación», tal cual el formulario actual.
3. **Invitaciones enviadas** (tarjeta propia): fila-mosaico con avatar, @usuario, estado como etiqueta, fechas y «Cancelar» si `canCancel`.
- Acción «Pasar el principal a @usuario» (texto real, CoOwners.tsx:220) en la fila del co-propietario, solo con 2+ propietarios y solo si quien mira es el principal; con un solo propietario no hay acción (ver `un-solo-propietario.html`).
- «Acciones que necesitan la aprobación…»: pasa al estilo estándar de tarjeta de la página (mismo contenedor CareBlock: fondo blanco, borde blanco, sombra, título `text-lg font-semibold`, hueco 16 px; sin terracota). Conserva su texto, su botón «Pedir eliminar la mascota» y su aparición solo con co-propietarios. «Salir de esta mascota» queda como botón suelto debajo, sin cambios.

## Reutiliza (sin tokens nuevos)
Tarjeta de `CareBlock` (`rounded-block border-white bg-white p-5 shadow-glass md:p-6`); fila de miembro de `HouseholdCard` (HouseholdsPage.tsx:150-178, con `petInitials()`); `Button secondary size sm`; `SentInvitationsView`.

## Riesgos WCAG
- Foco: conservar `tabIndex=-1` y refs de los títulos (OwnersPanel `headingRef`, SentInvitations) al dividir en tarjetas: devuelven el foco tras salir, cancelar o cerrar confirmaciones. El `SentInvitations` ya trae su propio `h4`: pasaría a `h3` de tarjeta.
- Contraste: etiquetas 10 px midnight/blanco ~17:1, forest/accent ~8:1, «Vencida» slate-800/blanco >10:1; AA.
- Nombres accesibles: avatar `aria-hidden`; mantener los `aria-label` actuales de los botones («Pedir que @x sea el propietario principal», «Cancelar la invitación a @x»); el texto visible «Pasar el principal a @x» está contenido en su nombre accesible (2.5.3 correcto). Estado siempre en texto.
- A 320 el botón «Pasar el principal a @usuario» envuelve a 2 líneas (44 px mín.); un @usuario largo usa `[overflow-wrap:anywhere]` en nombres; verificar el botón con usuarios de 20+ caracteres.
- Botones sm: 44 px a 320/640, 36 px a 1024 (patrón existente; 2.5.8 AA cumple).
- Mantener regiones `role=alert/status` montadas (bajo el título de la tarjeta 1).

## Dudas para Neo
1. La tarjeta 2 necesita un título (lo pide el estándar «cada sección en su tarjeta»). Propuesto «Invitar a otro propietario» (texto nuevo; repite el label del campo). ¿Vale, o prefieres tarjeta sin título?
2. El borde blanco de la fila-mosaico sobre tarjeta blanca casi no se ve (igual que en Tipi sobre fondo crema). ¿Aceptas, o añadimos borde `border-border-strong` solo aquí?
3. ¿«Acciones…» y «Salir» quedan debajo de las tres tarjetas, o prefieres «Salir» dentro de la tarjeta Propietarios?
