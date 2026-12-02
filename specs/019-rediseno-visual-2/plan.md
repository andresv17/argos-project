# Implementation Plan: Rediseño Visual 2.0 de Tipi (Feature 019)

**Estado**: `LOCKED` (Firmado por Neo, Nivel 2, 2026-12-02 — T2600; `Q19-01..06` resueltas; `/mouse` T2601 PASS) · **Spec**: `spec.md` · **Tasks**: `tasks.md` · **Input**: `claude/inbox-feature-019.md` `[GH:#29]`

## Resumen técnico
Cambio solo de capa de presentación (`src/presentation/web/`, `src/presentation/admin/`, `tailwind.config.ts`, `styles.css` de ambos portales, `public/brand/`, `index.html`/`admin.html` para título y metadatos). Sin dominio, aplicación, infraestructura ni contratos. Pila vigente: React + Vite + Tailwind v3; fuentes locales ya declaradas con `@font-face` en ambos `styles.css`; `fontFamily.display` ya definido en `tailwind.config.ts` (L41).

## Constitution Check
- Capas (INV-ARCH): solo `presentation/`; sin imports nuevos hacia `domain`/`infra`.
- SDD: ningún contrato LOCKED ni `src/generated/**` se toca; 019 no declara contratos (`contracts/` omitido, como 018).
- Nivel 2: sin dependencias externas nuevas (Tailwind, React y fuentes ya vigentes). Si el HTML de Superdesign exige una librería nueva, escala a Neo (Nivel 2).
- Cero *Dead UI* (regla de `entorno-y-lecciones.md`): ningún control sin respaldo funcional existente.
- Lecciones vigentes: sin `api = create*Api()` como default de props; puertos aislados `E2E_API_PORT`/`E2E_WEB_PORT`; sin `pkill`; `bash -c` para barridos en zsh.

## Decisiones de arquitectura (AD-19-NN)
- **AD-19-01 Tokens primero**: bloque A deja paleta, degradados, radios, sombras y familias en `tailwind.config.ts` + `styles.css`; los bloques B..D solo consumen tokens (sin hex sueltos). Evita retrabajo por pantalla.
- **AD-19-02 Tipografía global por capa base**: `body` = Inter 400; `font-semibold` = Inter 600; `h1..h6` y clase `font-display` = Tipi Display 800. Prohibido `uppercase`; las 0 apariciones actuales de `uppercase` en `src/presentation` se verifican con barrido (hoy `grep` = 0) y los títulos en MAYÚSCULAS literales se corrigen en texto.
- **AD-19-03 Fidelidad a Superdesign**: `superdesign get-design --draft-id <ID>` es la referencia por pantalla; `/sati` redacta la acta de fidelidad (diferencias aceptadas y por qué) y `/keymaker` implementa sin alterar props, handlers, `aria-*` ni `data-testid` usados por pruebas.
- **AD-19-04 Escena en Mascotas por interruptor de presentación** (`Q19-02`): `PetsPage` deja de montar `HomeSceneImage` (constante de módulo o prop explícita, comentada con la referencia a `Q19-02` y a Hogares); el componente, `scene-api.ts` y `scene-view.ts` no se tocan.
- **AD-19-05 Logo crema sin fondo** (`Q19-01`=b): se usa `public/brand/` actual; T2606 quita el `<rect fill="#1F3D36">` de `tipi-logo-horizontal-crema.svg` y de cualquier otro `*-crema.svg` con ese fondo, y se verifica visualmente sobre `#121623`.
- **AD-19-06 Marca**: solo texto visible/accesible; `brand.ts` (web y admin) es el punto único de nombre. Claves técnicas intactas (`Q19-06`).
- **AD-19-07 «Volver» único**: se unifica en un componente/clase compartido de cabecera (`AppShell`/`LegalLayout`) para garantizar posición superior izquierda; no cambia rutas ni destinos.
- **AD-19-08 Pruebas locales antes de gates**: cada bloque abre con una tarea `[LOCAL]` de línea base (`Keymaker`, local, puertos aislados) y cada `[IMPL]` de pantalla repite la prueba de funcionalidad local de esa pantalla antes de tsc/vitest/oráculos.
- **AD-19-09 Versión**: `package.json` a `0.19.0` solo en el cierre (`Q19-05`), junto con los pins `version-unica-015` / `t778`, con la prueba de versión existente (`GET /api/version`) como evidencia.
- **AD-19-10 Trazabilidad**: `verify-traceability.sh` gana soporte `--feature 019` (`OWNED_019`, `FEAT19`, `NO_OWN_CATALOG`, `CONTRACTS_OPTIONAL`) con evidencia informativa hasta el cierre (T2604); no se añaden ramas fuera de ese patrón.

## Estructura de bloques y orden
`Fase 0 (T2600..T2606)` → `A Base global (T2610..T2619)` → `B Portal Web principal (T2620..T2628)` → `C Portal Web secundario (T2640..T2653)` → `D Portal /admin (T2660..T2669)` → `Cierre (T2680..T2692)`.
Dependencias duras: A antes de B/C/D (tokens y cascarón). B, C y D pueden ir en cualquier orden entre sí tras A; el orden pedido por Neo es B, C, D. Logo (T2605/T2606) antes de T2613 y de las pantallas de acceso.

## Compuertas (CLAUDE.md §7)
- Bloques intermedios: `npx tsc --noEmit`, `vitest run <specs del bloque>`, `bash scripts/verify-oracles.sh`, `bash scripts/verify-traceability.sh --feature 019`. Sin `test:gate`.
- Cierre (T2690, una sola vez): responsividad 320/768/1024/1280, axe-core WCAG 2.1 AA, `npm run test:gate`.
- Auditoría: `/oracle` por bloque; sin rondas por hallazgos BAJA/INFO.
- `/mouse`: una sola compuerta estructural de spec (T2601), antes de iniciar el bloque A.

## Riesgos
- **R19-01** Pruebas existentes que fijan clases/textos de estética: se actualizan solo si verifican estética explícita; cualquier aserción funcional queda intacta.
- **R19-02** Blueprint v2.5 contradice partes del nuevo diseño: T2602 lo versiona (v3.0) antes de implementar.
- **R19-03** (cerrado por `Q19-01`=b): ya no hay dependencia de zip externo.
- **R19-04** Pantallas grandes (`HouseholdsPage` 855 líneas, `AccountPage` 615): se parten en tareas por sección para no mezclar cambios.
- **R19-05** CSP (018): cualquier recurso externo de los HTML de Superdesign (CDN de Tailwind, Google Fonts, imágenes) se descarta; todo local.

## Fuera del plan
Contratos, migraciones, API, texto nuevo, Apple, mover `HomeScene` a otro lugar (queda «lista para reubicarse», no reubicada).
