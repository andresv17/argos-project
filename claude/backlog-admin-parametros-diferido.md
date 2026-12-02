# Backlog diferido — Reorganización de Parámetros en /admin

**Prioridad:** Diferido. No interrumpe ni reabre la Feature 017. Ejecutar cuando haya capacidad o al cerrar los bloques en curso.

## A. Partir /admin → Parámetros en bloques claros
Subsecciones, pestañas o acordeones con resumen, agrupados en:
1. Presupuesto y costos de escenas
2. Cuota por usuario
3. Protección antiabuso
4. Límites de escena / otros parámetros de plataforma

## B. Quitar el tope duro de 5,00 USD y aclarar «Techo mensual» vs «Techo absoluto»
- `scene.monthly_cap_micro_usd` muestra "Entre 0,000001 y 5,00 USD" por tope duro en código (`5_000_000` micro-USD). 5,00 USD debe ser solo el valor inicial, no un máximo. Debe admitir 100 USD o más sin cambios de código.
- Evaluar unificar «Techo mensual» y «Techo absoluto» en un único «Techo mensual de gasto», sin tope de 5 USD; o, si se conserva una segunda barrera, quitar el tope y explicar en lenguaje simple la diferencia práctica.

## C. Claridad, rango y alcance de «Cuota por usuario»
- `scene.user_quota.period` muestra "Entre 0 y 5000000." aunque es selector (Día/Semana/Mes). Mostrar valores permitidos en texto.
- Describir `period` como cada cuánto se reinicia el número de generaciones por usuario.
- `scene.user_quota.max` dice "Alcance: Cada usuario, por mes según el período". Quitar "por mes" o reflejar el período activo.

**Origen:** requerimiento pegado por Neo durante la sesión del 2026-12-01 (Logos iter 97 en adelante). Registrado sin ejecutar.

---

## Ampliación de Neo (2026-12-01): pulido UI/UX diferido, sin afectar la 017

Mantener en backlog. Aplicar cuando haya tiempo; no retrasa los puntos en desarrollo de la feature 017.

1. **Modo cuidador de mascotas, texto explicativo.** Agregar al inicio de la sección una explicación clara de su finalidad. Hoy quien entra no entiende de qué trata ni para qué sirve.
2. **Escena: ocultar cuota global y quitar «Generaciones tuyas».** No mostrar la cantidad global de imágenes disponibles en la plataforma. Quitar el título «Generaciones tuyas», porque sin contraste con globales no tiene sentido. Mostrar la disponibilidad del usuario de forma directa.
3. **Modo cuidador de mascotas, organización en bloques.** La sección tiene demasiados elementos apilados en vertical y se ve desordenada. Reorganizarla en bloques visuales claros, sin crear más subsecciones.

---

## Directiva de alcance de Neo (2026-12-01): OBLIGATORIO en Feature 017

- Este requerimiento SÍ forma parte de la Feature 017. Es requisito previo al cierre de la feature (T2390+).
- No se puede iniciar el cierre de la feature (T2390 en adelante) sin haberlo incorporado, implementado y validado.
- Terminar Bloque H primero, sin interrupciones (T2384 → T2385 → T2386).
- Después de T2386: integrar este requerimiento como bloque nuevo (Bloque I) en `specs/017-pulido-post-pruebas-reales/` con /architect (y /sati para copy y diseño), implementar con /keymaker, y cerrar con /oracle antes del cierre de feature.
- «Sin afectar los otros puntos» = no interrumpir Bloque H mientras está en curso. No significa sacarlo de la 017.
