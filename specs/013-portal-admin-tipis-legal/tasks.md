# Tasks: Portal /admin modular, Tipis y Legal (Feature 013)

**Estado**: `DRAFT` (todas las tareas `[ ]`; solo Neo, Nivel 2, marca `[x]`/`COMPLETED`). **Spec**: `specs/013-portal-admin-tipis-legal/spec.md` · **Plan**: `plan.md` · **Input**: `claude/inbox-feature-013.md`.

**Linked PR**: cada tarea termina con `· **Linked PR:** _pendiente_`. Cuando se abra el PR, `/morpheus` (con autorización de Neo) reemplaza `_pendiente_` por `#NNN` en las tareas que cubre; **no** cambia `[ ]` a `[x]`. El PR cierra los Issues con `Closes #83`, `Closes #84`, `Closes #85` y `Closes #86` en el cuerpo.

## Format: `[ID] [N2|GOV|HUM|ARCH|LOCAL|TEST|IMPL] [GH:#N] Descripción — REQ/SC; Dep: tareas · Linked PR`

## Reglas transversales (de Neo)
- **Prueba local primero**: en cada bloque la tarea `[LOCAL]` (recorrido manual con `npm run dev`, según `quickstart.md`) precede a `npx tsc --noEmit`, `npm run test:gate`, `bash scripts/verify-oracles.sh` y `bash scripts/verify-traceability.sh --feature 013`, que van **solo en la tarea de cierre del bloque**. Los agentes no levantan `npm run dev` ni ejecutan `test:gate`; las pruebas rojas del TDD se ejecutan con Vitest dirigido por archivo.
- **Cierre de bloque**: incluye `node scripts/gh-project-sync.mjs sync --tasks specs/013-portal-admin-tipis-legal/tasks.md` (lo ejecuta `/morpheus`) y un comentario breve en el Issue.
- **TDD (constitución IV)**: pruebas rojas antes de implementar; cada implementación depende de su tarea de pruebas.
- **KISS y dependencias**: ninguna dependencia npm nueva (`package.json` intacto); sin CMS, sin tablas, sin migraciones, sin cambios de OpenAPI ni de contratos (`contracts/README.md`). Sin `git push`.
- **Deudas de 012**: no se resuelven aquí (`DEUDA-012-TERRAFORM-LOGS-QR`, `DEUDA-012-WITHDRAW-AUDIT`, `DEUDA-012-LEGAL-DISPUTAS-QR`, `DEUDA-012-ADMIN-STEPUP-PROD`, ClamAV); 013 solo las respeta (ver `spec.md`). No se edita `specs/012-*`, `src/generated/` ni infraestructura.
- **H-01**: no se editan `app-config.ts`, `app.ts`, `server.ts`, `.env.example`, `terraform/**` ni `deploy-argos.yml` desde esta feature.
- **Caso B** (contrato vs implementación): vuelve a `/architect` (`MAX_HOPS = 2`).
- **Bitácora**: cada tarea cerrada deja registro en `claude/log-<personaje>.md` y una línea en `claude/registro-proceso-argos.md` antes de responder.

---

## Fase 0: Decisiones de Neo y compuertas previas (sin código de producto)
- [ ] T1801 [GOV] [GH:#83, #84, #85, #86] Extender `scripts/verify-traceability.sh` para reconocer la feature 013 (`OWNED_013`: `REQ|INV-(LEG13|ADM13|TIP13|NAV13)-NNN`, `NFR|EDGE|SC-013-NNN`), como se hizo para 011 y 012; `bash scripts/verify-traceability.sh --feature 013` debe ejecutarse sin error de «feature desconocida» — NFR-013-001, SC-013-006; Dep: —  · **Linked PR:** _pendiente_
- [ ] T1802 [HUM] [GH:#83, #84, #85, #86] Neo (Nivel 2) resuelve `Q13-01..Q13-09` de `spec.md` (ubicación `src/domain/legal/`, versiones incluidas, ruta `/tipis`, copy de servidor, secciones extra, Sugerencias, orden de bloques, copy del pie); `/architect` redacta el acta `claude/decisiones-neo-013-<fecha>.md` y actualiza la spec a `APPROVED` solo por firma de Neo — SC-013-006; Dep: T1801 · **Linked PR:** _pendiente_
- [ ] T1803 [HUM] [GH:#83] Neo entrega (cuando decida, **no bloquea** el cierre técnico) el contenido jurídico definitivo: versión `1.0.0`, fecha de actualización, responsable, jurisdicción, contacto, y marca el documento como validado (`Q13-03`, `DEUDA-012-LEGAL-DISPUTAS-QR`). Es un cambio solo de contenido en `src/domain/legal/` — REQ-LEG13-002, SC-013-001; Dep: T1816 · **Linked PR:** _pendiente_

---

## Bloque A — [GH:#83] Desacoplar textos legales (/terminos, /privacidad) del código UI (P1)
- [ ] T1810 [TEST] [GH:#83] Pruebas rojas y línea base: (1) captura **antes de mover** de la estructura y el texto renderizado de `/terminos` y `/privacidad` (encabezados, párrafos, listas) como fixture; (2) prueba de integridad de `LEGAL_DOCUMENTS` (`version` SemVer, `updatedAt`, `owner`, `jurisdiction`, `contact` presentes); (3) las páginas renderizan desde el contenido y su salida es igual a la fixture; (4) `TermsPage.tsx`/`PrivacyPolicyPage.tsx` sin texto legal y sin `dangerouslySetInnerHTML`; (5) `ADULT_NOTICE_VERSION` igual a la versión del contenido y sin literal duplicado — REQ-LEG13-001, REQ-LEG13-002, REQ-LEG13-003, REQ-LEG13-005, INV-LEG13-001, INV-LEG13-002; Dep: T1802 · **Linked PR:** _pendiente_
- [ ] T1811 [IMPL] [GH:#83] Crear `src/domain/legal/` (`legal-documents.ts`, `legal-segments.ts`): metadatos por documento, tipos `Segment`/`Block` y tokens `{owner}`, `{jurisdiction}`, `{contact}`; módulo puro sin imports; `@implements` de los IDs — REQ-LEG13-001, REQ-LEG13-002, INV-LEG13-001; Dep: T1810 · **Linked PR:** _pendiente_
- [ ] T1812 [IMPL] [GH:#83] Mover el texto de `TermsPage.tsx` a `terms-content.ts` **sin cambiar una sola palabra**; `LegalContent.tsx` renderiza bloques/segmentos con `LegalSection`/`LegalList`; `TermsPage.tsx` solo compone — REQ-LEG13-001, REQ-LEG13-003, REQ-LEG13-004, INV-LEG13-002; Dep: T1811 · **Linked PR:** _pendiente_
- [ ] T1813 [IMPL] [GH:#83] Ídem para `privacy-content.ts` y `PrivacyPolicyPage.tsx` — REQ-LEG13-001, REQ-LEG13-003, REQ-LEG13-004, INV-LEG13-002; Dep: T1811 · **Linked PR:** _pendiente_
- [ ] T1814 [IMPL] [GH:#83] `ADULT_NOTICE_VERSION` deriva de `LEGAL_DOCUMENTS.terms.version` (`Q13-02`; avisos de QR y escena intactos); actualizar comentarios/@implements; sin cambio de comportamiento ni de API — REQ-LEG13-005, INV-LEG13-001; Dep: T1811 · **Linked PR:** _pendiente_
- [ ] T1815 [LOCAL] [GH:#83] **Prueba local manual (antes de compuertas)**: `npm run dev` y recorrido de `quickstart.md` §A: `/terminos` y `/privacidad` idénticos a antes, sin llamadas a `/api`, edición de versión/fecha solo en `src/domain/legal/`, teclado y lectura de `h1/h2`; registro del resultado en `claude/log-keymaker.md` — SC-013-001; Dep: T1812, T1813, T1814 · **Linked PR:** _pendiente_
- [ ] T1816 [GOV] [GH:#83] **Cierre del Bloque A** (solo tras T1815 verde): `npx tsc --noEmit`, `npm run test:gate`, `bash scripts/verify-oracles.sh`, `bash scripts/verify-traceability.sh --feature 013`; `git diff` confirma `package.json` sin cambios y 0 `dangerouslySetInnerHTML` nuevos; `/morpheus` ejecuta `node scripts/gh-project-sync.mjs sync --tasks specs/013-portal-admin-tipis-legal/tasks.md` — SC-013-001, SC-013-002, SC-013-006; Dep: T1815 · **Linked PR:** _pendiente_

---

## Bloque B — [GH:#85] «Hogar» → «Tipi/Tipis» en toda la interfaz (P1)
- [ ] T1820 [ARCH] [GH:#85] Inventario de `grep -rniE "hogar" src/presentation/web src/presentation/admin` (hoy 225 + 6 coincidencias) clasificado en literal visible / identificador-comentario / texto de servidor, con la tabla de concordancia de `plan.md` (`D13-06`); resultado en `specs/013-portal-admin-tipis-legal/research.md`; las dudas de copy van a `/sati` y los textos de servidor a `Q13-05` — REQ-TIP13-003, REQ-TIP13-004, EDGE-013-001; Dep: T1816 · **Linked PR:** _pendiente_
- [ ] T1821 [TEST] [GH:#85] Pruebas rojas: (1) `INV-TIP13-001`: escaneo de `src/presentation/**` que falla con cualquier literal visible «hogar/hogares» fuera de la lista de excepciones documentada; (2) actualizar las aserciones existentes que esperan «Hogares», «Mi hogar» o «Escena del hogar» al texto nuevo («Tipis», «Mi Tipi»); (3) redirección `/households` → `/tipis` (si `Q13-04` = sí) — REQ-TIP13-001, REQ-TIP13-002, REQ-TIP13-005, INV-TIP13-001, SC-013-003; Dep: T1820 · **Linked PR:** _pendiente_
- [ ] T1822 [IMPL] [GH:#85] `AppShell`: pestaña «Tipis», contadores accesibles («1 Tipi» / «N Tipis») y escena de Mascotas «Mi Tipi» (sin «Escena del hogar») — REQ-TIP13-001, REQ-TIP13-002; Dep: T1821 · **Linked PR:** _pendiente_
- [ ] T1823 [IMPL] [GH:#85] Resto de `src/presentation/web/` (páginas, componentes, `*-view.ts`, `*-notice.ts`, `role-help.ts`, `schema-messages.ts`, `styles.css` solo si hay texto `content:`): sustituir los literales visibles; **no** tocar identificadores, rutas de API ni nombres de archivo — REQ-TIP13-003, REQ-TIP13-004; Dep: T1822 · **Linked PR:** _pendiente_
- [ ] T1824 [IMPL] [GH:#85] `src/presentation/admin/` (`parameters-view.ts` «Hogar con foto/sin foto», `RESET_HINT`, `BLOCKS_PHOTOREF_HINT`, `SceneParameterEditors.tsx`): solo la etiqueta visible, las claves `HOUSEHOLD_*` intactas — REQ-TIP13-003, REQ-TIP13-004; Dep: T1821 · **Linked PR:** _pendiente_
- [ ] T1825 [IMPL] [GH:#85] Ruta `/tipis` y `/tipis/:householdId/resumen` con redirección `<Navigate replace>` desde `/households` y `/households/:householdId/resumen`; actualizar enlaces internos (`Q13-04`; si Neo la rechaza, la tarea se cierra sin cambios y se omite la prueba de redirección) — REQ-TIP13-005; Dep: T1823 · **Linked PR:** _pendiente_
- [ ] T1826 [IMPL] [GH:#85] Contenido legal: sustituir «hogar/hogares» por «Tipi/Tipis» **solo** en `src/domain/legal/*-content.ts`; actualizar la fixture de T1810 de forma explícita y revisable (el cambio de texto queda en un commit propio) — REQ-LEG13-006, REQ-TIP13-003; Dep: T1816, T1823 · **Linked PR:** _pendiente_
- [ ] T1827 [LOCAL] [GH:#85] **Prueba local manual (antes de compuertas)**: `quickstart.md` §B: recorrer todas las pantallas (crear Tipi, invitar, miembros, álbum, compartir, respaldo, perfil, estados vacíos, errores) y `/admin`; lista de pantallas con residuos de «hogar» a Neo — REQ-TIP13-001, REQ-TIP13-002, REQ-TIP13-003; Dep: T1822, T1823, T1824, T1825, T1826 · **Linked PR:** _pendiente_
- [ ] T1828 [GOV] [GH:#85] **Cierre del Bloque B** (solo tras T1827 verde): `npx tsc --noEmit`, `npm run test:gate`, `bash scripts/verify-oracles.sh`, `bash scripts/verify-traceability.sh --feature 013`; `grep` final documentado; si hay textos de servidor, registrar `DEUDA-013-HOGAR-COPY-SERVIDOR` (`Q13-05`); `/morpheus` ejecuta `gh-project-sync.mjs sync` — SC-013-003, SC-013-006; Dep: T1827 · **Linked PR:** _pendiente_

---

## Bloque C — [GH:#86] Enlaces a privacidad y términos en el portal principal (P1)
- [ ] T1830 [ARCH] [GH:#86] `/sati`: diseño del pie global y de la sección «Legal» de `/cuenta` (copy, orden, objetivo táctil, 320/1024/1280 px, sin recargar la barra) — decisión `Q13-09`; acta en `.specify/memory/audits/sati-013-bloqueC-<fecha>.md` — REQ-NAV13-001, REQ-NAV13-002, NFR-013-001; Dep: T1828 · **Linked PR:** _pendiente_
- [ ] T1831 [TEST] [GH:#86] Pruebas rojas: `LegalFooter` con los dos enlaces (`/terminos`, `/privacidad`) dentro de `AppShell`; sección legal en `/cuenta`; `LegalLayout` enlaza de vuelta a `/` («Volver a Tipi») sin llamadas a API; `/login` sin cambios — REQ-NAV13-001, REQ-NAV13-002, REQ-NAV13-003, REQ-LEG13-004; Dep: T1830 · **Linked PR:** _pendiente_
- [ ] T1832 [IMPL] [GH:#86] `LegalFooter` en `AppShell` y sección «Legal» en `AccountPage.tsx`, con foco visible y tamaño táctil — REQ-NAV13-001, REQ-NAV13-002, NFR-013-001; Dep: T1831 · **Linked PR:** _pendiente_
- [ ] T1833 [IMPL] [GH:#86] `LegalLayout.tsx`: enlace de retorno «Volver a Tipi» hacia `/` (`D13-03`) conservando un solo `h1` y sin dependencia de sesión — REQ-NAV13-003; Dep: T1831 · **Linked PR:** _pendiente_
- [ ] T1834 [LOCAL] [GH:#86] **Prueba local manual (antes de compuertas)**: `quickstart.md` §C con sesión: pie visible en `/`, `/tipis`, `/cuenta`; abrir ambas páginas y regresar sin perder sesión; 320 px sin desborde; navegación por teclado — SC-013-004, NFR-013-001; Dep: T1832, T1833 · **Linked PR:** _pendiente_
- [ ] T1835 [GOV] [GH:#86] **Cierre del Bloque C** (solo tras T1834 verde): `npx tsc --noEmit`, `npm run test:gate`, `bash scripts/verify-oracles.sh`, `bash scripts/verify-traceability.sh --feature 013`; `/morpheus` ejecuta `gh-project-sync.mjs sync` — SC-013-004, SC-013-006; Dep: T1834 · **Linked PR:** _pendiente_

---

## Bloque D — [GH:#84] Portal /admin en secciones dedicadas (P1)
- [ ] T1840 [ARCH] [GH:#84] `/sati`: diseño de `AdminNav` (patrón del portal principal, `aria-current`, móvil/escritorio), foco al cambiar de sección, estado vacío de Sugerencias y política de borradores al desmontar (`R4`); acta en `.specify/memory/audits/sati-013-bloqueD-<fecha>.md` — REQ-ADM13-001, REQ-ADM13-004, NFR-013-002; Dep: T1835 · **Linked PR:** _pendiente_
- [ ] T1841 [TEST] [GH:#84] Pruebas rojas: matriz rol (`SUPER_ADMIN`, `OPERATOR`, `SUPPORT`) × sección (`visibleSections`); hash válido, inválido y no permitido (`EDGE-013-002`); solo el panel activo montado; foco al `h2`; `aria-current`; la sección legal lee de `LEGAL_DOCUMENTS` y es de solo lectura — REQ-ADM13-001, REQ-ADM13-002, REQ-ADM13-003, REQ-ADM13-004, INV-ADM13-001, EDGE-013-002; Dep: T1840 · **Linked PR:** _pendiente_
- [ ] T1842 [IMPL] [GH:#84] `admin-sections.ts` (`visibleSections`, `useAdminSection` por hash) y `AdminNav.tsx` — REQ-ADM13-001, REQ-ADM13-003; Dep: T1841 · **Linked PR:** _pendiente_
- [ ] T1843 [IMPL] [GH:#84] `AdminPortal.tsx` (`Shell`): sustituir los paneles apilados por navegación + sección activa; `SessionExpiryNotice` y cierre de sesión comunes; sin cambiar la lógica de los paneles ni `onSessionLost` — REQ-ADM13-001, REQ-ADM13-002, EDGE-013-003; Dep: T1842 · **Linked PR:** _pendiente_
- [ ] T1844 [IMPL] [GH:#84] `LegalReferencePanel.tsx` («Términos y privacidad»): versión, fecha, estado de validación y enlaces; solo lectura — REQ-ADM13-002, INV-ADM13-001; Dep: T1842, T1816 · **Linked PR:** _pendiente_
- [ ] T1845 [IMPL] [GH:#84] `SuggestionsPlaceholder.tsx` («Sugerencias», estado vacío sin API, `Q13-07`) — REQ-ADM13-002, INV-ADM13-001; Dep: T1842 · **Linked PR:** _pendiente_
- [ ] T1846 [TEST] [GH:#84] `/seraph`: prueba de seguridad de que forzar el hash de una sección no permitida a un rol sin permiso no devuelve datos (rechazo del servidor intacto) y que ninguna sección añade endpoints — REQ-ADM13-003, INV-ADM13-001; Dep: T1843 · **Linked PR:** _pendiente_
- [ ] T1847 [LOCAL] [GH:#84] **Prueba local manual (antes de compuertas)**: `quickstart.md` §D con `SUPER_ADMIN` y `SUPPORT`: una sección por vez, teclado, foco, `aria-current`, reflow 320/1024/1280 px, aviso de caducidad intacto, sección legal coincide con el contenido — SC-013-005, NFR-013-002; Dep: T1843, T1844, T1845, T1846 · **Linked PR:** _pendiente_
- [ ] T1848 [GOV] [GH:#84] **Cierre del Bloque D** (solo tras T1847 verde): `npx tsc --noEmit`, `npm run test:gate`, `bash scripts/verify-oracles.sh`, `bash scripts/verify-traceability.sh --feature 013`; `/morpheus` ejecuta `gh-project-sync.mjs sync` — SC-013-005, SC-013-006; Dep: T1847 · **Linked PR:** _pendiente_

---

## Fase final: Cierre de la Feature 013
- [ ] T1850 [GOV] [GH:#83, #84, #85, #86] `/oracle` cierre de Feature 013 (worktree limpio): `bash scripts/verify-traceability.sh --feature 013`, `bash scripts/verify-oracles.sh`, `npx tsc --noEmit`, `npm run test:gate`, sin deriva de contratos ni de `package.json`; informe de residuos conocidos de 012 sin tocar — SC-013-006; Dep: T1816, T1828, T1835, T1848 · **Linked PR:** _pendiente_
- [ ] T1851 [HUM] [GH:#83, #84, #85, #86] **PR vinculado a cada Issue**: Neo (o `/morpheus` con su autorización) abre el PR de la rama de la feature con `Closes #83`, `Closes #84`, `Closes #85` y `Closes #86`, y `/morpheus` completa el campo **Linked PR** de cada tarea (sin marcar `[x]`) — Dep: T1850 · **Linked PR:** _pendiente_
- [ ] T1852 [HUM] [GH:#83, #84, #85, #86] Neo marca las tareas `[x]` y cierra la feature (`COMPLETED`/`APPROVED`); `/morpheus` archiva bitácoras extensas de 012 al cerrar — Dep: T1851 · **Linked PR:** _pendiente_
