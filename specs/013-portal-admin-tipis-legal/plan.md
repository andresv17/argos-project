# Implementation Plan: Portal /admin modular, Tipis y Legal (Feature 013)

**Branch**: `013-portal-admin-tipis-legal` | **Date**: 2026-11-28 | **Spec**: `specs/013-portal-admin-tipis-legal/spec.md`
**Estado**: `DRAFT` (sin aprobar por Neo, Nivel 2). **Input**: `spec.md` y `claude/inbox-feature-013.md`.

## Summary
Cuatro ítems en cuatro bloques, orden propuesto (`Q13-08`): A `#83` → B `#85` → C `#86` → D `#84`. Cada bloque exige una **prueba local manual** (`npm run dev`, la levanta Neo) **antes** de cualquier test o compuerta (`npx tsc --noEmit`, `npm run test:gate`, `verify-oracles`, `verify-traceability`), que van solo al cierre del bloque. Sin dependencias npm, sin migraciones, sin cambios de OpenAPI ni de contratos.

## Technical Context
**Language/Version**: TypeScript 5 estricto, Node 22, React (Vite), `react-router-dom` en el portal web; el entry `admin` (`src/presentation/admin/main.tsx`) **no** usa router. **Testing**: Vitest + Playwright (`es-CO`). **Storage**: N/A (sin cambios). **Dependencies**: ninguna nueva (Principio VI, `package.json` intacto).

## Constitution Check
- **Nivel 2 (requieren a Neo)**: (1) la carpeta nueva `src/domain/legal/` (cambio de estructura de repositorio, `Q13-01`); (2) paso de versión a `1.0.0` y valores jurídicos (`Q13-03`); (3) cualquier edición de contratos (`Q13-05`, no prevista). No hay dependencias externas nuevas ni migraciones.
- **INV-ARCH-002 (pureza de capas)**: el contenido legal es un módulo de datos puros en `src/domain/legal/` (sin imports de presentación ni de infraestructura); `ADULT_NOTICE_VERSION` se **deriva** de él. Presentación (web y admin) importa del dominio, dirección permitida.
- **Principio II (trazabilidad)**: IDs propios `LEG13|ADM13|TIP13|NAV13` y `*-013-NNN`; requiere extender `scripts/verify-traceability.sh` (OWNED_013, T1801) como se hizo para 011 y 012.
- **Principio IV (compuerta por tarea)**: tests rojos antes de implementar; cierre de bloque con compuertas.
- **Sin `dangerouslySetInnerHTML`** (REQ-LEG13-003); sin CMS; sin llamadas API en páginas legales (REQ-LEG13-004).

## Decisiones de diseño (`D13-NN`, de `/architect`; los marcados `[Q]` esperan a Neo)
- `D13-01` `[Q13-01]` **Contenido legal como datos TS** en `src/domain/legal/`: `legal-documents.ts` (`LEGAL_DOCUMENTS = { terms: {version, updatedAt, owner, jurisdiction, contact, validationStatus}, privacy: {...} }`, `as const`), `terms-content.ts` y `privacy-content.ts` (secciones: `{ heading, blocks: Block[] }` con `Block = {kind:'p', segments} | {kind:'list', items: Segment[][]}` y `Segment = string | {strong: string} | {code: string}`). Los placeholders se interpolan con tokens cerrados (`{owner}`, `{jurisdiction}`, `{contact}`) resueltos por el render desde los metadatos; el contenido no repite literales. Motivo: reutiliza `LegalLayout/LegalSection/LegalList`, no necesita parser ni dependencia (KISS), tipa el contenido y se prueba sin DOM. Alternativa descartada: Markdown parseado (exige parser o `dangerouslySetInnerHTML`); JSON (necesita `resolveJsonModule` y pierde tipado de segmentos).
- `D13-02` `[Q13-02]` `ADULT_NOTICE_VERSION` pasa a `export const ADULT_NOTICE_VERSION = LEGAL_DOCUMENTS.terms.version`. Una prueba verifica igualdad y que no quede otro literal `'0.1.0'` de aviso legal fuera de `src/domain/legal/`, `feature-012-limits.ts` (QR) y los avisos de escena.
- `D13-03` **Retorno desde las páginas legales**: las rutas `/terminos` y `/privacidad` están **fuera** del `Guard` y sin consultar `/auth/me` (REQ-LEG10-003). Para REQ-NAV13-003 `LegalLayout` recibe un enlace de retorno fijo «Volver a Tipi» → `/` (en vez de `/login`): con sesión llega al portal, sin sesión `/` ya redirige a `/login` por el `Guard`. Sin API nueva ni lectura de sesión; la sesión no se pierde porque es cookie de navegación normal. Sustituye el `Link to="/login"` actual.
- `D13-04` **Pie global**: componente `LegalFooter` dentro de `AppShell` (no en la barra), con dos enlaces `NavLink`/`Link`; mismo marco en `/cuenta` bajo una sección «Legal». Copy y distribución móvil: `/sati` (`Q13-09`).
- `D13-05` **Ruta `/tipis`** (`Q13-04`): `<Route path="/tipis">`, `/tipis/:householdId/resumen`; `/households` y `/households/:householdId/resumen` pasan a `<Navigate replace>` a las nuevas; actualizar los `NavLink`/`navigate()` internos. Los parámetros siguen llamándose `householdId`.
- `D13-06` **Migración de copy «Hogar»→«Tipi»**: inventario generado con `grep -rniE "hogar" src/presentation/web src/presentation/admin` clasificado en (a) literal visible (se cambia), (b) identificador/comentario/nombre de archivo (no se cambia), (c) texto de servidor (`Q13-05`). Reglas de concordancia: «el hogar» → «el Tipi», «los hogares» → «los Tipis», «Mi hogar»/«Escena del hogar» → «Mi Tipi», «miembros del hogar» → «miembros del Tipi», «hogar compartido» → «Tipi compartido», «Hogar con foto/sin foto» (parámetros admin) → «Tipi con foto/sin foto» (**ojo**: afecta al texto del prompt visible en admin, no a las claves `HOUSEHOLD_*`). Pruebas existentes que asertan el texto viejo se actualizan en la misma tarea (TDD: primero rojo con el texto nuevo). La ficha de `INV-TIP13-001` es un test de presentación que escanea `src/presentation/**` con lista de excepciones explícita.
- `D13-07` **Navegación de `/admin` por hash** (`REQ-ADM13-001`): hook local `useAdminSection(visibleSections)` que lee/escribe `location.hash` (`hashchange`), valida contra las secciones visibles y cae a la primera (`EDGE-013-002`); `AdminNav` (`<nav aria-label="Secciones de administración">` con `<a href="#…" aria-current>`); `AdminPortal.Shell` renderiza solo el panel activo. Los paneles existentes no cambian su lógica (solo se montan/desmontan; un panel desmontado pierde su estado local y se recarga al volver: aceptable, igual que hoy tras recargar). Foco: al cambiar de sección se enfoca el `h2` de la sección con `tabIndex={-1}`.
- `D13-08` **Visibilidad por rol**: función pura `visibleSections(self)` en `administrators-view.ts` (o módulo hermano) reutilizando `canSeeParameters`; prueba de matriz rol × sección. La autorización real sigue en el servidor (sin cambios); la prueba de seguridad confirma que forzar el hash no concede datos.
- `D13-09` **Sección «Términos y privacidad»**: componente `LegalReferencePanel` de solo lectura que lista, por documento, `version`, `updatedAt`, `validationStatus` («Pendiente de validación legal» mientras `0.1.0`/DRAFT) y enlaces a `/terminos` y `/privacidad` (se abren en pestaña nueva con `rel="noopener"`), importando de `src/domain/legal/`.
- `D13-10` `[Q13-07]` **Sugerencias** como estado vacío sin API.

## Project Structure (archivos previstos, sin tocar `src/` hasta implementar)
- Nuevos: `src/domain/legal/{legal-documents,terms-content,privacy-content,legal-segments}.ts`; `src/presentation/web/components/{LegalFooter,LegalContent}.tsx`; `src/presentation/admin/{AdminNav,LegalReferencePanel,SuggestionsPlaceholder}.tsx`, `admin-sections.ts`.
- Modificados: `TermsPage.tsx`, `PrivacyPolicyPage.tsx`, `LegalLayout.tsx`, `AppShell.tsx`, `AccountPage.tsx`, `App.tsx`, `adult-declaration.ts`, `AdminPortal.tsx`, y los ~34 archivos con copy «hogar».
- Pruebas: `tests/unit/` (contenido legal, inventario Tipi, secciones admin) y `tests/e2e/` (recorrido de `/admin` y pie legal si el entorno e2e lo permite).
- Sin cambios: `package.json`, `specs/012-*`, `src/generated/`, contratos, migraciones, infraestructura.

## Riesgos
- R1: regresión de texto legal al mover (mitigación: `INV-LEG13-002`, snapshot de texto previo a mover, T1810).
- R2: copy «Tipi» rompe pruebas que asertan «hogar» (mitigación: actualizar en TDD, lista de excepciones).
- R3: el pie global duplica enlaces en `/login` (que ya los tiene): no se toca `/login`.
- R4: desmontar paneles de admin pierde borradores sin guardar al cambiar de sección (mitigación: aviso o conservar montados con `hidden` si `/sati` lo prefiere; decisión de diseño `D13-07` revisable en la prueba local).
