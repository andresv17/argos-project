# Veredicto /oracle — commit 8641e46 (t2618 y t3014 en verde) — 2026-12-11

**Resultado: PASS CON CONDICIONES** (0 CRIT, 0 ALTA, 0 MEDIA, 1 BAJA, 2 INFO)

## Verificaciones pedidas
- (a) PNG sin cambio: `cardCaps` = `toLocaleUpperCase('es')` reemplaza `toUpperCase()` en kindLabel y row.label (constantes en castellano) y la inicial ya usaba `toLocaleUpperCase('es')`. En locale `es` el resultado es idéntico (la diferencia solo existe en tr/az/lt). Tests t3674 render/vista/ficha verdes. CUMPLE.
- (b) Excepción hex acotada: filtro por igualdad exacta con la ruta `src/presentation/web/pet-card-render.ts` (no patrón, no carpeta); cualquier otro archivo con hex de marca sigue fallando. La regla de mayúsculas exige además `cardCaps` en una sola línea de pet-card-view.ts y mantiene la lista exacta de las otras dos excepciones. CUMPLE.
- (c) Cambio visual: NotificationEmailPreferences (aviso de estado, error de guardado de tema y de Novedades) y PetCardDownload (fallo, foto, notice) pasan a `StatusBubble`; UnsubscribePage solo cambia `role="status"` por `aria-live`. Los textos de los mensajes y el comportamiento (reintento de foto, estados, enlace "Ir a Mi cuenta") no cambian. Ver BAJA-1.
- (d) Archivos de Neo, contracts/** y src/generated/** fuera del commit (8 archivos: 3 vistas, pet-card-render/view, t2618, log-keymaker, registro). CUMPLE.
- (e) Accesibilidad: error conserva `role="alert"`; advertencia/éxito/guía `role="status"`; estados de guardado por tema son `aria-live="polite" aria-atomic="true"` en un span siempre presente (mejor para anunciar que un role=status); cargas con `aria-live="polite"`. Sin regresión. Ver INFO-1.

## Hallazgos
- BAJA-1 (decisión de Neo): StatusBubble añade ícono, rótulo visible ("Error", "Advertencia", "Éxito", "Guía"), borde 2px y esquinas mayores, y retira el glifo "⚠" del aviso de correo. Es un cambio de apariencia (y un rótulo nuevo de lectura) en preferencias de correo y descarga de carné, coherente con el catálogo de 021; Neo debe confirmarlo en su prueba manual. Sin cambio de comportamiento.
- INFO-1: los `aria-live` de carga/preparación/cardOffNote se montan junto con su contenido (región insertada ya poblada); algunos lectores no la anuncian. Equivalente al `role="status"` previo; sin regresión.
- INFO-2: el notice de PetCardDownload kind `info` pasa a variante `guide` (azul) y `ok` a `success`; mapeo coherente con NOTICE_VARIANT.

## Gates (etapa 1, §7.1)
- `npx tsc --noEmit`: 0 errores.
- vitest dirigido (t2618, t3014, t3674 x3, t1617, t3692, t3754, t3764): 9 archivos, 100 tests verdes.
- verify-oracles: 1237 archivos, 0 débiles, CUMPLE. verify-traceability --feature 023: CUMPLE.
- Cierra la deuda t2618/t3014 (4 fallos) señalada en el veredicto UX previo.

Sin push, sin [x], sin ediciones de código ni contratos.
