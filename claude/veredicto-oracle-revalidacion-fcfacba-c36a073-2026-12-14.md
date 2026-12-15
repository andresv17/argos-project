# Veredicto /oracle — revalidación corta fcfacba + c36a073 (Feature 024, rama 024-pulido-ux-gestion-admin) — 2026-12-14

**Dictamen: PASS** (0 CRIT, 0 ALTA, 0 MEDIA; 2 BAJA informativas, sin ronda adicional por §7.3).

Gates etapa 1: tsc --noEmit OK (0 errores); vitest 28 archivos / 301 tests verdes (t4065 7, t2361 x3, t1407 14, presentation-architecture 4, t3014, t2794 y todos los specs que referencian AccountPage/AccountEmailVerification/registration-status-api); verify-oracles 1298 archivos, 0 débiles; verify-traceability --feature 024 CUMPLE (pureza 0).

1. MEDIA-H1 cerrada. AUTH_INPUT login/register ahora es `field ...` (sin bg-clay/30 ni AUTH_FOCUS duplicado). t4065 añade (a) detección de bg-clay/NN, bg-meadow, bg-accent-soft (regex con lookbehind: solo se perdonan prefijos hover:/focus:) y (b) campos input/textarea/select con bg-white/clay/cream sin `field`. Lista blanca STATE_OR_MARKER: 6 patrones específicos (opción activa, conmutador, insignia rounded-full, img, marco aspect-square, vacío destacado t3055); acotada y documentada, no laxa. BAJA-1: el prefijo permite también md:/dark: etc.; y la prueba de campos solo ve `<input` con className en la misma línea (inputs multilínea escapan). Informativo.
2. c36a073 no debilita presentation-architecture: el único cambio es añadir 'generated/v47/api/client.ts' (ruta literal, sin comodines) a la lista; las aserciones no se tocaron.
3. AccountPage: Date.now -> browserRenewal.now() (3 puntos, mismo origen que scheduler ya usado en el archivo); prueba sin cambios; verde.
4. t3014: entrada `AccountEmailVerification.tsx` max 1, WHY.A; el componente tiene exactamente un `<p role="status" aria-live="polite" className="sr-only">` (línea 81, anuncio de cuenta atrás). Motivo real, tope = conteo real, no a medida.
5. Sin cambios en contratos, src/generated, legal/** ni privacy-content.ts desde 6f0cdb6 (git diff vacío).

Decisión sobre ampliación de lista blanca de gobernanza (1 módulo, generated/v47/api/client.ts): técnicamente aceptable (mismo patrón que v45/v46 ya listados; cliente generado, solo tipos/funciones de contrato). Nota de gobernanza: la propia lista lleva comentario "Q13-01 = B, decidido por Neo" para la frontera presentación->generated; se recomienda que Neo ratifique en bloque (decisión de Neo, no bloqueante), sin que ello cambie el veredicto técnico.

FROM: Oracle
TO: Morpheus
STATUS: Validation Required
DETAILS: PASS; evidencia arriba; ratificación Neo de la allowlist v47 recomendada, no bloqueante.
RECOMMENDED NEXT STEP: Morpheus continúa el cierre del Bloque H; incluir la allowlist v47 en el reporte consolidado a Neo.
