# Acta de decisiones de Neo (Nivel 2) — Feature 013, Bloque B (copy «Tipi»), 2026-11-28

Fuente: orden de Neo transmitida por `/morpheus`. **Esta orden prevalece sobre la decisión D2 previa de Neo** y sobre el escáner rígido original de `INV-TIP13-001`.

| # | Decisión | Afecta |
|---|---|---|
| 1 | Se RETIRA el escáner rígido `INV-TIP13-001` (prohibición de la palabra «hogar» en la UI). Neo nunca pidió prohibir la palabra en español. Nuevo `INV-TIP13-001` acotado: «Hogar/Hogares» NO aparece en etiquetas de navegación, títulos de entidad ni encabezados de sección (p. ej. «Hogares» en el menú, «Mi hogar» como título de la entidad). Texto natural (copy, descripciones, consentimientos, referencias al espacio físico) queda FUERA. | spec `INV-TIP13-001`, `SC-013-003`; tasks T1821 |
| 2 | Criterio de copy (vinculante): «Tipi» es el nombre de la entidad en la app (el hogar compartido). «hogar» se mantiene cuando se refiere al ESPACIO FÍSICO real del que sale la foto de referencia (p. ej. «foto de tu hogar»). Evitar repetir «Tipi» donde sobra. | spec `REQ-TIP13-003`; tasks T1823; quickstart §B |
| 3 | Revisión de `33c0065` (D2): se REVIERTE el cambio «hogar»→«Tipi» donde se refiere al espacio físico de la foto (consentimiento «foto de tu hogar»; etiqueta «Foto del Hogar»). Modifica la decisión D2 previa de Neo; la orden nueva prevalece. Lo implementa `/keymaker` según la tabla de `/sati`. | aviso IA/consentimiento (D2), `scene-view`/formularios de foto |
| 4 | T1821 pasa a prueba acotada (navegación y títulos de entidad). T1826 sigue siendo el texto legal (`Q13-03` (2)), sin cambios. | tasks |
| 5 | El copy concreto de pantallas lo define `/sati` en una tabla aparte; el arquitecto no lo redacta. | `/sati` |

## Ejemplos de Neo (regla de referencia para `/sati`)
- «Hubo cambios en tu Tipi o en tus mascotas. Puedes volver a generarlo para ver los cambios.»
- «Generaciones restantes este mes: 9 de 10. Se renuevan el 1 de diciembre.»
- «Crear imagen» (en vez de «Crear imagen del Tipi»)
- «Consentimiento para la escena: Diste tu consentimiento para enviar la foto de tu hogar y los avatares de tus mascotas al servicio de inteligencia artificial. Puedes retirarlo cuando quieras.»
- «Foto del Hogar: Es opcional: sirve de referencia para dibujar la escena. No subas fotos donde aparezca alguien, en especial menores.»
- «Ya hay una foto guardada» / «Ver foto» / «Elegir foto».

Nota: las excepciones E1/E2/E3 de `research.md` (lista del escáner rígido) quedan obsoletas como mecanismo; ya no hay lista de excepciones.
