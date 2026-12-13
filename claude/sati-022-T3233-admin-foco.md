# Sati — T3233 foco del h2 en /admin (MEDIA-1 oracle T3237) — 2026-12-07
Sin cambios en src/tests/specs. Solo recomendación.

## Hallazgo
966b197 quitó el foco programático al h2 en TODAS las secciones (AdminPortal.tsx: efecto + goTo). REQ-ADM13-004 pedía "foco al h2 (anunciado)". Hoy el cambio de sección solo es perceptible visualmente; `role="status"` "Cargando…" (l.238) no nombra la sección y desaparece.

## Decisión: opción (c), región live sr-only, sin mover el foco
- WCAG 4.1.3 (Mensajes de estado, AA): el cambio de contenido debe poder anunciarse por tecnología de apoyo SIN recibir foco; es la técnica prevista (ARIA22/ARIA19). Cumple REQ-ADM13-004 en su intención ("anunciado") y REQ-PUL22-002 (ningún foco programático, ningún cuadro azul).
- WCAG 2.4.3 (Orden del foco): el foco permanece en el botón de la barra que la persona activó; el orden es lógico y predecible. Mover foco sin acción explícita es lo que molestaba; no se exige mover foco al contenido.
- (a) limitar a Parámetros: deja una incoherencia (solo una sección con foco) y mantiene el cuadro azul tras clic en el resto; descartada.
- (b) foco tras acción del usuario: es exactamente el estado previo a 966b197; con `focus()` por script Chromium/Safari muestran el anillo tras clic en algunos casos (el motivo de la queja) y el h2 con tabindex=-1 añade un destino no interactivo; descartada.
- El `focus-visible` del h2 queda inerte (h2 no recibe foco). Se puede dejar (inocuo) o retirar en ParametersPanel.tsx; no es obligatorio.

## Cambio exacto — src/presentation/admin/AdminPortal.tsx (Shell)
1. Estado y efecto (junto a `sectionRef`, tras `useAdminSection`):
```tsx
const [announce, setAnnounce] = useState('');
const seenActive = useRef<AdminSectionId | null>(null);
useEffect(() => {
  if (active === null) return;
  // Solo cambios posteriores al primero (no anuncia carga inicial ni corrección de URL); cubre clic, teclado y Atrás/Adelante.
  if (seenActive.current !== null && seenActive.current !== active) {
    setAnnounce(`Sección ${sectionLabel(active)}`);
  }
  seenActive.current = active;
}, [active]);
```
   `sectionLabel(id)` = `label` de la tabla de admin-sections.ts (l.24-31); exportar un helper `sectionLabel` allí si no existe.
2. Región SIEMPRE montada (antes del contenido, dentro de `<main>`, junto al `<div id="admin-section-…">`):
```tsx
<div aria-live="polite" aria-atomic="true" className="sr-only" data-testid="admin-section-announcer">{announce}</div>
```
   Atributos: `aria-live="polite"` (no `role="alert"`), `aria-atomic="true"`, clase `sr-only`. No usar `role="status"` además (ya hay otro "Cargando…"; evita doble anuncio). Si se re-selecciona la misma sección no se anuncia (id === active no cambia).
3. Opcional BAJA-1: borrar `consumeUserNav/markUserNav` de admin-sections.ts (código muerto) y actualizar t1841.

## Prueba que lo fija (tests/unit/t1841-portal-admin-secciones-013.spec.ts, reemplaza el `it` l.93-98)
- Estática: `portal` contiene `aria-live="polite"` y `sr-only` y `admin-section-announcer`; sigue `not.toMatch(/tabIndex = -1|\.focus\(\)/)` sobre el efecto del h2.
- Comportamiento (jsdom/RTL, si hay harness): montar Shell con self cargado; al montar el anunciante está vacío; `fireEvent.click` en la pestaña «Parámetros» → anunciante tiene texto "Sección Parámetros" y `document.activeElement` es el botón de la pestaña (no un h2, `document.querySelector('h2:focus')` nulo); Atrás (popstate) → texto de la sección previa.
- Retitular el `it` (hoy dice "foco al h2 solo tras acción", desfasado).
- Verificación manual/axe en navegador (VoiceOver/NVDA): clic en pestaña anuncia "Sección X"; sin cuadro azul; axe 0 violaciones.

## Trazabilidad
Requiere enmienda mínima textual de REQ-ADM13-004 ("foco al h2" -> "anuncio de la sección sin mover el foco") o nota en la spec 022 (REQ-PUL22-002 la supera). Es spec: decisión de Neo/architect, no la hice.
