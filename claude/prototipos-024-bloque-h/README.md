# Prototipo T4061 — Bloque H (#191 / #195): superficies sin crema

Archivos: `index.html` + `style.css` (abrir a 320, 1024, 1280 px), `tokens.md`, `captura-{320,1024,1280}.png`.
Verificación: axe (wcag2a/2aa/21aa + best-practice) con 0 violaciones a los tres anchos, sin desborde horizontal, objetivos >= 48 px, foco terracota 3 px.

## Decisión de /sati sobre los avisos ámbar
**Quedan como excepción justificada, pero consolidados en una sola clase `aviso`.** Razones: (1) `bg-amber-50` en un `role="alert"` o `status` es significado semántico de advertencia, no decoración de tarjeta; quitarlo deja las advertencias indistinguibles de un cuadro blanco informativo. (2) El fondo #FFFBEB casi no distingue (1.04:1 contra blanco): lo que comunica es el borde 2 px #B45309 (4.84:1), el icono y el título, es decir doble codificación (WCAG 1.4.1, 1.4.11). (3) El texto #451A03 da 14.44:1. (4) El problema de #191 son cajas de texto y paneles crema; los avisos no son cajas de entrada. La prueba estática de T4065 prohíbe `bg-cream`, `bg-pastel-cream`, `bg-admin-cream` fuera de la lista blanca de fondos de página y permite `bg-amber-50` solo dentro de la clase/componente `aviso`. Los chips de estado (ShareLinks EXPIRED, DisputesPanel NONE) no son advertencias: pasan a `chip` neutro.

## Puntos de decisión para Neo
a. Cuadros interiores en blanco con borde: aprobar `surface` #FFFFFF + `border-panel` #CBD5E1 para paneles.
b. Cajas de confirmación (baja, reverificación, aprobación) con borde 2 px `border-control` #64748B, para que se distingan sin color.
c. Cuadros anidados (contraseña temporal, detalle) en `surface-sunken` #F1F5F9, neutro frío, no crema.
d. Campos: blanco, borde 1 px #64748B, alto 48 px, radio 0.75rem, placeholder #475569.
e. Foco: anillo terracota 3 px offset 2 px (ya vigente), también en campos.
f. Deshabilitado: #F1F5F9 + borde #94A3B8 + texto #475569.
g. Error: borde 2 px rojo + icono + texto, nunca solo color.
h. Avisos ámbar: excepción consolidada (clase `aviso`) como se justifica arriba. Alternativa: barrerlos también a blanco con borde y icono ámbar (pierde distinción de gravedad; no recomendada).
i. Fondos de página `clay` y `admin-cream`: sin cambio (identidad; confirmado fuera del barrido). Alternativa: llevar la página admin a blanco; no recomendada.
j. Chips EXPIRED y fase NONE: neutros con texto, sin pastel-cream ni amber-100.
k. `LegalLayout` (min-h-screen bg-cream) es fondo de página: se mantiene como `clay`; basta cambiar el token `bg-cream` por `bg-clay` para que la clase `cream` quede sin uso y se pueda retirar del config.
l. Retirar `cream` (#EFE8D8) y `pastel.cream` del `tailwind.config.ts` tras migrar, para que la prueba estática no tenga excepciones.
m. Un componente/clase compartida (T4062): `.field` y `.confirm-box` con estos tokens como única fuente.
n. #195 (calendario cortado): fuera de este prototipo; es comportamiento de posicionamiento de `CalendarDialog`/`DateField`, se prototipa y verifica en T4066 si Neo lo pide a /sati.

## Pendiente de Neo
Aprobación a..n antes de T4062. No se marcó [x] ni se estampó APPROVED. No se tocó src/, tests ni specs.
