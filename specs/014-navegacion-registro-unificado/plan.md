# Implementation Plan: Navegación y Registro unificado (Feature 014)

**Branch**: `014-navegacion-registro-unificado` | **Date**: 2026-11-28 | **Spec**: `specs/014-navegacion-registro-unificado/spec.md`
**Estado**: `APPROVED` (Fase 0 firmada por Neo Nivel 2, 2026-11-28). **Input**: `spec.md` y `claude/inbox-feature-014.md`.

## Summary
Cuatro bloques por GitHub Issue. Orden de ruta crítica propuesto (`Q14-01`): **A `#115` → B `#92` → C `#93` → D `#94`**. B y D comparten la sección Registro; C crea el destino de «Modo cuidador» que D necesita antes de retirarlo de la vista del Tipi. Cada bloque exige **verificación local primero** (`npx tsc --noEmit`, Vitest dirigido a los archivos afectados y, en UI, validación a 320/1024/1280 px) **antes** de cualquier compuerta (`npm run test:gate`, `verify-oracles`, `verify-traceability --feature 014`), que van solo al cierre del bloque. Sin dependencias npm, sin migraciones, sin cambios de OpenAPI ni de esquemas (salvo `Q14-06` = B).

## Technical Context
**Language/Version**: TypeScript 5 estricto, Node 22, React (Vite), `react-router-dom`. **Testing**: Vitest (`renderToStaticMarkup`, patrón de `tests/unit/presentation/`) + Playwright (`es-CO`, puertos aislados `E2E_API_PORT`/`E2E_WEB_PORT`; prohibido `pkill`/`killall`). **Storage**: N/A. **Dependencies**: ninguna nueva (Principio VI).

## Constitution Check
- **Nivel 2**: sin dependencias externas nuevas, sin cambio de estructura de repositorio (archivos nuevos dentro de `src/presentation/web/`), sin edición de contratos APPROVED/LOCKED. Las decisiones `Q14-NN` esperan a Neo.
- **INV-ARCH-004**: solo presentación; ningún import nuevo de `domain` hacia presentación.
- **Principio II**: IDs propios `NAV14|REG14|CUI14|CON14` y `*-014-NNN`; requiere extender `scripts/verify-traceability.sh` (`OWNED_014`, T1900) como se hizo para 011, 012 y 013.
- **Principio IV**: pruebas rojas antes de implementar; compuertas al cierre de bloque.
- **Lecciones permanentes** (`claude/entorno-y-lecciones.md`): prohibido `api = create*Api()` como valor por defecto de props (usar `useMemo`/`useRef`); `tests/unit/presentation/no-unstable-default-api-prop.spec.ts` debe seguir verde con los componentes nuevos; sin `pkill`.

## Decisiones de diseño (`D14-NN`, de `/architect`; los `[Q]` esperan a Neo)
- `D14-01` **Modelo de pestañas de la ficha como módulo puro** `src/presentation/web/pet-sections.ts`: `PetSection = 'registro'|'share'|'owners'|'care'|'album'`, `RecordSubTab = RecordModule|'history'`, `toSection(activeTab: ActiveTab)` (compatibilidad: los valores actuales de `ActiveTab` siguen siendo la entrada pública de `PetDashboard`, así `onTabChange('owners')` de «Ir a Propietarios» no cambia), `visibleSections(flags)` y `visibleSubTabs(flags)`. Es testeable sin DOM y concentra la regla de existencia (`showShare`, `showOwners`, `showCare`, `showAlbum`, `showHistory`, edición).
- `D14-02` **Subnavegación de Registro**: componente `RegistroPanel` (en `components/`) con `tablist` anidado (`aria-label="Tipo de registro"`), roving tabindex con `nextFocusIndex` de `view-model.ts`, `flex-wrap` (sin `overflow-x`) y los ids `module-tab-<id>`/`module-panel-<id>` que ya usan las pruebas. El contenido de cada subpestaña es el bloque actual de `PetDashboard` (`RecordForm`, `ModuleContent`, `mediaSlot`) **movido sin reescribir**. La última subpestaña se guarda en un `useRef`/estado local del dashboard (reinicia al cambiar de mascota por la `key` actual). El diseño visual (segmentado vs. selector en móvil) lo fija `/sati` (T1920).
- `D14-03` **Encabezado**: `ShellHeader` pasa de `NavLink` «Perfil» a un `NavLink to="/cuenta"` que envuelve `UserAvatar` + nombre (`aria-label="Perfil de {displayName}"`, `aria-current` por `NavLink`, `min-h-12`). `tipisLabel(n)` e `invitationsCount` en `view-model.ts` junto a `invitationsLabel`. `AuthLayout`: se elimina el `<p>` de «Pet Health Tracker» (el `h1` con la marca queda).
- `D14-04` **Modo cuidador por Tipi**:
  - `care-api.ts`: `householdToday(householdId)` → `GET /households/{id}/care/today` (misma capa `send`, `X-Argos-Request`, `notifyActivity`); tipo `CareHouseholdTodayView = { date, timezone, pets: { petId, petName, criticalAllergies, items }[] }`.
  - Refactor **sin cambio de comportamiento** de `CarePanel.tsx`: extraer `OccurrenceCard` y la lógica de registrar/revertir/conflicto de `TodaySection` a un módulo reutilizable (`CareOccurrences.tsx`, props `api`, `petId`, `access`), de modo que `CarePanel` (ficha) y `HouseholdCarePanel` (Tipi) compartan una sola implementación. `t1656-modo-cuidador-012.spec.ts` debe estar verde **antes y después** del refactor.
  - `HouseholdCarePanel`: una carga de `householdToday`; por cada mascota del grupo, `myAccess(petId)` perezoso (concurrencia 4, resultado en caché de la sesión de la pestaña) para decidir si se ofrecen acciones; filtro «Todas / {mascota}»; para mascotas sin pendientes hoy, `listRoutines(petId)` y `nextCareOccurrence`.
  - `nextCareOccurrence(routines, nowBogota, horizonDays=7)` pura en `care-view.ts`, en `America/Bogota` (`D12-12`), respetando `active`, `startDate`, `endDate`, `ongoing`, `daysOfWeek`, `timesOfDay` y versión vigente.
  - `HOUSEHOLD_TABS` suma `{ key: 'cuidador', label: 'Modo cuidador' }` entre «Compartir» y «Álbum»; `HouseholdDetailView` renderiza `HouseholdCarePanel` con `householdId`; `HouseholdTabKey` y `DEFAULT_TAB` (`'miembros'`) no cambian.
- `D14-05` **Política de consulta** `consultPolicy(dashboard, ctx)` pura (`src/presentation/web/consult-policy.ts`): en contexto `HOUSEHOLD` devuelve `{ showProfileActions: false, readOnlyRegistro: boolean, manageLink: boolean }`. Con `Q14-04` = B: `readOnlyRegistro = esTitular(mascota)` (propia o co-poseída ACTIVE); roles no titulares usan `permissions.writeHealthEvents`/`deleteHealthEvents` tal cual llegan del servidor. `PetsPage` calcula `slots` por contexto: en Tipi solo pasa `mediaSlot` (y el bloque de alergias, `D14-06`); en «Mis mascotas» pasa los cuatro slots actuales.
- `D14-06` `[Q14-05]` **Alergias críticas en el contexto Tipi**: `CriticalAllergiesEditor` se extrae del `shareSlot` a un bloque propio mostrado en la cabecera de la ficha del Tipi (editable si `myRole` ∈ {OWNER, ADMIN}; de lectura si no). En «Mis mascotas» se conserva dentro de «Compartir» (sin cambio).
- `D14-07` `[Q14-06]` **Permiso por mascota**: opción A (sin contrato). Si Neo elige B, se detiene el bloque C y vuelve a `/architect` (Caso B) para redactar la enmienda MINOR y la tarea de servidor.
- `D14-08` **Destinos de lo que se retira de la vista del Tipi** (`INV-CON14-001`):

| Retirado del contexto Tipi | Destino | Prueba |
|---|---|---|
| Compartir (enlaces veterinario) | Tipis > Compartir (ya existe, `canShare`) | existente `t1562` + nueva de destino |
| Álbum | Tipis > Álbum (`HouseholdAlbum`, ya existe) | existente `t1566`/`t725-t726` |
| Modo cuidador | Tipis > Modo cuidador (bloque C) | `SC-014-004` |
| Propietarios | Mis mascotas > Propietarios (solo titulares) | `SC-014-005` |
| Alergias críticas (ADMIN) | bloque en la ficha del Tipi (`D14-06`) | `REQ-CON14-005` |
| Editar / Eliminar / Transferir mascota | Mis mascotas | `EDGE-014-007` |

## Project Structure (archivos previstos, sin tocar `src/` hasta implementar)
- Nuevos: `src/presentation/web/pet-sections.ts`, `consult-policy.ts`; `components/RegistroPanel.tsx`, `components/CareOccurrences.tsx` (extraído de `CarePanel.tsx`), `components/HouseholdCarePanel.tsx`.
- Modificados: `pages/AppShell.tsx`, `pages/AuthPages.tsx`, `view-model.ts` (`tipisLabel`, plural de invitaciones), `components/PetDashboard.tsx`, `pages/PetsPage.tsx`, `pages/HouseholdsPage.tsx` (`HOUSEHOLD_TABS`, `HouseholdDetailView`), `care-api.ts`, `care-view.ts`, `components/CarePanel.tsx`, `scripts/verify-traceability.sh` (T1900).
- Pruebas afectadas (actualizar, no borrar cobertura): `tests/unit/presentation/{components,rebanada6-permisos,t1037-pestana-historial-007,t1562-pestana-compartir-ficha-011,t1566-pestana-album-ficha-011,t1656-modo-cuidador-012,t611-panel-archivos,t725-t726-album-ui,t732-t733-panel-archivos-clinicos}.spec.ts`, `tests/unit/t1831-enlaces-legales-013.spec.ts` (si asierta «Perfil»), `tests/unit/presentation/aviso-cuenta-sin-contrasena-008.spec.ts`, `tests/e2e/{visual/pestanas-007,visual/estado-vida-007,visual/roles-ayuda-008,album/album,archivos/archivos-clinicos,cancelar/cancelar-edicion,media/reexportacion-fotos,accessibility/medios-csp-wcag}.spec.ts`, `tests/security/exploits/{care-012,ui-invitation-logs}.security.spec.ts`.
- Sin cambios: `package.json`, `src/generated/`, `specs/001..013`, contratos, migraciones, infraestructura, `logos.json`/`logos.py`.

## Riesgos
- R1: las pruebas e2e que hacen clic en pestañas de módulo por nombre fallarán por el nivel extra → actualizar con un helper (`abrirRegistro(page, 'Vacunas')`) en la misma tarea; mantener los ids `module-tab-*`.
- R2: refactor de `CarePanel` puede regresionar la ficha → `t1656` y `care-012.security` verdes antes y después (T1933).
- R3: N+1 de `access/me`/`listRoutines` (máx. 50 mascotas, cubos de tasa de lectura) → concurrencia 4, solo mascotas con grupo, sin sondeo automático (`EDGE-014-006`); si se mide problema, `Q14-06` = B.
- R4: CAREGIVER quedaría sin acceso si #94 llega antes que #93 → orden `Q14-01` y dependencia dura de T1942 sobre T1938.
- R5: 013 sin merge: 014 se ramifica desde `29755af`; el PR de 014 depende del PR de 013 (decisión de Morpheus/Neo).
