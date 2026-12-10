# Acta de revalidacion corta T3237 (bloque C, #155) - /oracle - 2026-12-07
HEAD bdba6fc. Alcance (CLAUDE.md 7.3): ALTA-1, MEDIA-1 y regresion t1235 A14. Sin edicion de src/tests/specs.

## Gates etapa 1 (literales)
- npx tsc --noEmit: exit 0.
- vitest t3231a + t1841 + t1235: 3 archivos, 42/42 verdes.
- verify-oracles: 1076 archivos, 0 debiles, CUMPLE.
- verify-traceability --feature 022: CUMPLE (pureza 0).
- T3230..T3238: todas siguen en [ ].

## ALTA-1 (REQ-PUL22-001, f8218be): CUMPLE
- AuthPages.tsx: columna izquierda con justify-start, bloque de texto con mt-24 (altura fija desde arriba), aside en mt-auto pt-8; ya no hay justify-between, asi que el texto no depende de la presencia del aside. Columna del formulario de vuelta a justify-center.
- t3231a oraculiza la estructura real: exige justify-start, prohibe justify-between, comprueba una sola mitad oscura compartida por Login y Registro y justify-center del formulario. Suficiente para estructura; la altura renderizada a 1024/1280 sigue siendo comprobacion visual (T3238, Neo).

## MEDIA-1 (REQ-PUL22-002, 5689237): CUMPLE (con pendiente humano)
- AdminPortal: region aria-live="polite" aria-atomic sr-only siempre montada; anuncia "Seccion X" solo en cambios posteriores al primero (clic, teclado, Atras/Adelante); sin foco programatico (la prueba prohibe tabIndex=-1, querySelector('h2'), focus()).
- REQ-ADM13-004 ("foco al h2, anunciado"): el foco queda superado por PUL22-002 (peticion de Neo); se conserva la intencion (anuncio a tecnologia de apoyo) y SessionExpiryNotice/fetchSelf/onSessionLost intactos (prueba t1841 en verde).
- La prueba es estatica (regex sobre fuente): demuestra estructura, no que NVDA/VoiceOver lo lean ni el momento del anuncio. PENDIENTE: verificacion con lector de pantalla por /sati o Neo (no simulada aqui). No bloquea (BAJA/INFO).

## bdba6fc: CUMPLE
Solo 2 lineas de comentario en about-cache.ts (sin /admin ni portal); t1235 A14 en verde.

## Veredicto: ALTA-1 CUMPLE; MEDIA-1 CUMPLE; bloque C T3237 apto para PASS etapa 1. Marcar [x] corresponde a Neo (T3238).
