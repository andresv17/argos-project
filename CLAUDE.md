# CLAUDE.md — Gobernanza y Ecosistema de Skills SDD de ARGOS (Edición *The Matrix*)

## 1. Autoridad Humana Nivel 2: `Neo` (`Andrés Vallejo`)
- En este repositorio (**Proyecto ARGOS — Pet Health & Biometric Tracker**), el usuario humano **Andrés Vallejo es `Neo` (`El Elegido` — Autoridad Nivel 2)**.
- **Potestad Exclusiva de `Neo` (Nivel 2):** Ningún agente ni skill puede:
  1. Marcar una tarea como `COMPLETED` en `specs/001-pet-health-tracker/tasks.md` (el techo de los agentes es `REVIEW`).
  2. Cambiar el estado de documentos normativos a `APPROVED` o `LOCKED`.
  3. Autorizar dependencias externas de Nivel 2 (`.specify/memory/constitution.md`, Technology Stack & Repository Structure).
  4. Ejecutar `git push` o eliminar locks de Git (`.git/index.lock`).
- Todo escalamiento al humano DEBE usar el encabezado: **`TO: Neo (Andrés Vallejo — Level 2)`**.

---

## 2. Regla Inquebrantable de Cierre de Sesión en Lenguaje Natural (`"close session"` / `"cerremos sesión"` → `/hardline`)
Cuando **Neo** escriba en lenguaje natural frases como ***"close session"***, ***"cerremos sesión"***, ***"cerrar sesión"***, ***"cierra la sesión"***, ***"terminemos por hoy"*** o ***"dame salida"*** (incluso si NO escribió `/hardline`):
1. **Activa inmediatamente la skill `/hardline` (`~/.claude/skills/hardline/SKILL.md`).**
2. Detén cualquier tarea o edición nueva en el acto.
3. Inspecciona el estado físico real en disco (`git status --short --branch`, `git log -1 --oneline`, `git diff --stat`).
4. Actualiza la bitácora del personaje activo en `claude/log-<personaje>.md` y genera/actualiza `claude/handover-<personaje>-YYYY-MM-DD.md`.
5. Sincroniza el bus central `claude/registro-proceso-argos.md` y verifica `specs/001-pet-health-tracker/tasks.md`.
6. Imprime el bloque compacto de despertar listo para copiar y pegar en la siguiente ventana.

---

## 3. Bitácora Incremental en Disco (`Write-Ahead Log`) — Cero Dependencia de la Ventana de Contexto
La ventana de conversación es efímera; **el disco es la única fuente de verdad**:
- Cada skill posee su propia bitácora incremental en `claude/log-<personaje>.md`, comparte el bus central `claude/registro-proceso-argos.md` y consulta los hechos fijos en `claude/entorno-y-lecciones.md`.
- **Hooks automáticos (`.claude/settings.json`):** `SessionStart` (`startup|resume|compact`) inyecta automáticamente el estado Git, `claude/entorno-y-lecciones.md` y las últimas entradas del bus al abrir o compactar sesión; `PreCompact` recuerda persistir checkpoints antes de comprimir contexto.
- **Al despertar:** Toda skill DEBE leer primero `claude/registro-proceso-argos.md`, `claude/entorno-y-lecciones.md` y su `claude/log-<personaje>.md`.
- **En cada micro-hito (en caliente):** Cada vez que una skill toma una decisión (`CC-*`), edita un archivo, crea un commit local, ejecuta una compuerta o emite un hallazgo (`H-*`), **primero añade un registro fechado de 3–5 líneas en `claude/log-<personaje>.md` y una línea en `claude/registro-proceso-argos.md` antes de responder en el chat**.
- **Rotación entre features:** Al cerrar una feature (`001` → `002`), `/hamann` o `/morpheus` archivan las bitácoras extensas cerradas para evitar inflar el contexto de sesiones nuevas (*Progressive Disclosure*).

---

## 4. Topología de Llamadas Directas (`MAX_HOPS = 2`) y Sobre Multiversal `FROM: / TO:`
1. **Sobre Estructurado Obligatorio:** Toda respuesta de cualquier skill DEBE cerrar con el bloque canónico:
   ```text
   FROM: <Character / Role>
   TO: <Recipient>
   STATUS: <In Progress | Blocked | Validation Required>
   DETAILS: <Content + disk-backed evidence>
   RECOMMENDED NEXT STEP: <Exact command or action>
   ```
   - **Regla de Cierre en Modo Logos:** Cuando el canal `logos.json` esté activo (`logos.py wait` corriendo en segundo plano), es obligatorio anexar inmediatamente debajo de `RECOMMENDED NEXT STEP:` el banner visual `┌─ Note ─┐` de la skill activa como últimas líneas de la respuesta en terminal.
2. **Cortafuegos contra Bucles Infinitos:**
   - `/keymaker` ↔ `/architect`: Máximo **1 ida y vuelta (`MAX_HOPS = 2`)** para dudas de especificación/contrato (Caso B). Si persiste, escalan a `/zion` o `/morpheus`.
   - `/keymaker` o `/architect` → `/oracle`: Toda entrega pasa por validación en disco de `/oracle` (**`MAX_RETRY = 1`**).
   - **Portavoces ante `Neo`:** Solo **`/oracle`**, **`/morpheus`** y **`/neb`** detienen la cadena para hablar directamente con **Neo**.

---

## 5. FinOps de Modelos — Regla Automática de 3 Niveles (`haiku` N1 → `sonnet` N2 → `opus` N3)
- **Nivel 1 (`haiku` — Consulta rápida y cierre):** Roles de consulta ligera y cierre (`/neb`, `/link`, `/hardline`, etc.) corren en `haiku`.
- **Nivel 2 (`sonnet` — Orquestación y ejecución):** `/morpheus` (orquestador principal), `/architect`, `/keymaker`, `/oracle`, `/sati`, `/trinity`, `/seraph` y `/zion` declaran `model: sonnet` en su `SKILL.md`. Cuando `/morpheus` los despacha como subagentes vía herramienta `Agent`, Claude Code los ejecuta automáticamente en `sonnet` **sin** pedirle a Neo cambiar `/model` manualmente.
- **Nivel 3 (`opus` — Cirugía crítica y ataque adversarial):** `/smith` declara `model: opus` y se despacha automáticamente en `opus` para caos/resiliencia o problemas transaccionales/criptográficos de máxima complejidad.
- **Nota de Portabilidad (`model:` en `SKILL.md`):** El campo `model:` en el frontmatter YAML de las skills es una extensión propietaria de Claude Code. En otros entornos (como Google Antigravity o herramientas de OpenAI) esta propiedad no tiene soporte nativo y se ignora silenciosamente, ejecutando la skill con el modelo activo del entorno.

---

## 6. Mapa de Rutas Canónicas (Spec Kit v2.4.0)
- **Plano de Control SDD:** `spec-system.md` (`LOCKED`)
- **Constitución:** `.specify/memory/constitution.md`
- **Feature 001 (Spec, Plan, Tasks):** `specs/001-pet-health-tracker/{spec,plan,tasks,research,data-model,quickstart}.md`
- **Checklists de Compuerta:** `specs/001-pet-health-tracker/checklists/{requirements,code-review,oracle-validation}.md` y `.specify/memory/audits/spec-review.md`
- **Contratos Formales:** `specs/001-pet-health-tracker/contracts/{schemas,openapi,state-machines,errors}/` (compilados con `bash scripts/compile-contracts.sh` hacia `src/generated/`)
- **Compuertas Automáticas:** `bash scripts/verify-traceability.sh`, `bash scripts/verify-oracles.sh`, `npx tsc --noEmit`, `npm run test:gate` (esta última solo en el cierre, ver §7)
- **Bus de Memoria Viva y Hooks:** `claude/registro-proceso-argos.md`, `claude/entorno-y-lecciones.md`, `claude/log-<personaje>.md`, `claude/handover-<personaje>-YYYY-MM-DD.md`, `.claude/settings.json`
- **Sincronización GitHub Projects (`ARGOS — Roadmap` #5):**
  - Al iniciar una feature desde GitHub Projects: `node scripts/gh-project-sync.mjs pull --fase "Feature NNN"` genera `claude/inbox-feature-NNN.md` (0 tokens).
  - `/architect` debe conservar las etiquetas `[GH:#N]` en los encabezados de User Story/bloque o en tareas de `tasks.md`.
  - Al iniciar o cerrar bloques (`[x]`) en `tasks.md`, `/morpheus` ejecuta `node scripts/gh-project-sync.mjs sync --tasks specs/<NNN-...>/tasks.md` para mover ítems a `In Progress` / `Done` y dejar comentario breve en el Issue.

## 7. Compuertas por Etapa (regla de Neo, Nivel 2, vigente desde Feature 014 y permanente desde Feature 015)
1. **Bloques intermedios (A, B, C, etc.):** se valida solo con `npx tsc --noEmit`, `vitest` dirigido a las suites del bloque o módulo tocado, `bash scripts/verify-oracles.sh` y `bash scripts/verify-traceability.sh --feature NNN`. No se corre la suite completa en cada bloque. En local, `vite.config.ts` limita los workers a `maxForks: 2` (fuera de CI) por la RAM de 8 GB; solo los `.spec.ts` tocados o `npx vitest run --changed`. Prohibidas en bloques intermedios las carpetas enteras (`tests/integration/`, `tests/security/`) y los lotes masivos.
2. **`npm run test:gate` completo:** una sola vez, al cierre final de la feature (tarea `[GOV]` de cierre, p. ej. T1950 en 014), y en la corrida de CI al abrir el PR. No se repite por ajustes cosméticos ni de texto.
3. **Auditoría:** no se repiten rondas de `/oracle` por hallazgos BAJA o INFO. Una revalidación corta solo cuando haya un fallo CRIT/ALTA o MEDIA que cambie código o contrato.
4. **Aplicación por rol:**
   - `/morpheus`: decide la etapa del gate y no pide `test:gate` intermedio.
   - `/keymaker`: ejecuta solo los gates de la etapa; no lanza la suite completa al cerrar un bloque.
   - `/architect`: no define gates de suite completa en `tasks.md` salvo la tarea de cierre.
   - `/oracle`: en tareas intermedias valida con los cuatro gates de la etapa 1; en el cierre ejecuta la etapa 2 una sola vez.
   - `/mouse`: no aplica. Su única compuerta es la estructural de spec (una vez por feature) y no ejecuta tests.
5. **Checklist obligatorio antes del `test:gate` final y PR de cierre (orden soberana de Neo 2026-12-09):**
   - Prohibido lanzar `npm run test:gate` antes de que Neo complete sus pruebas manuales (`[HUM]`).
   - Bump de versión obligatorio en `package.json` (y sus pines `tests/unit/version-unica-015.spec.ts` y `tests/unit/summary/t778-contrato-entrada-ia.spec.ts`) incluido **antes** del `test:gate` final y del PR.
   - Commit obligatorio de `claude/entorno-y-lecciones.md` (y cualquier archivo leído por tests de gobernanza) antes del `git push`.
   - Asociar `Linked PR` en `tasks.md` y cerrar/mover los issues de la feature en GitHub (`Project #5` → `Done`).
