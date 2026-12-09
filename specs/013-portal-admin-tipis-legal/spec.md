# Feature Specification: Portal /admin modular, Tipis y Legal (Feature 013)

**Feature Branch**: `013-portal-admin-tipis-legal` (a crear desde `origin/main`, post PR #99/#100/#101)
**Created**: 2026-11-28
**Status**: `DRAFT` (borrador de `/architect`; sin aprobar por Neo, Nivel 2; decisiones Q13-01..Q13-09 resueltas el 2026-11-28, ver sección "Decisiones de Neo"; pasa a `APPROVED` solo por firma de Neo).
**Input**: `claude/inbox-feature-013.md` (GitHub Project #5; 4 ítems: `[GH:#83]`, `[GH:#84]`, `[GH:#85]`, `[GH:#86]`), tratado como el prompt funcional de Neo. Lectura de apoyo: `specs/010-tipi-identidad-legal-borde/` (`REQ-LEG10-*`, `REQ-MEN10-*`, `INV-LEG10-001`), `specs/009-aprobacion-admin-correo/` y `specs/011-pulido-portal-hogares-admin/` (`REQ-ADM9-*`, `REQ-ADM11-*`, roles `SUPER_ADMIN|OPERATOR|SUPPORT`), `specs/012-multiduenio-microchip-cuidador/` (`DEUDA-012-LEGAL-DISPUTAS-QR`).

> Regla de redacción: la spec **no inventa decisiones de producto ni texto jurídico**. Lo que requiere a Neo (Nivel 2) queda como `Q13-NN` (sección final) y como tarea `[HUM]`. Los IDs nuevos son `REQ|INV-(LEG13|ADM13|TIP13|NAV13)-NNN`, `NFR|EDGE|SC-013-NNN`.

## Alcance y no-alcance

- **Dentro**: (A) contenido legal de `/terminos` y `/privacidad` fuera de los componentes TSX, en archivos de contenido versionados en Git; (B) renovación de la terminología visible «Hogar/Hogares» → «Tipi/Tipis» en la capa de presentación; (C) enlaces a privacidad y términos en el portal autenticado y retorno claro desde las páginas legales; (D) `/admin` con navegación por secciones.
- **Fuera**: CMS o editor legal en `/admin`; tablas o migraciones; dependencias npm nuevas; redacción o validación jurídica (`DEUDA-012-LEGAL-DISPUTAS-QR`, abierta, de Neo); renombrar tablas, rutas de API, tipos o contratos `households`; cambios de OpenAPI; las deudas de 012 `DEUDA-012-TERRAFORM-LOGS-QR`, `DEUDA-012-WITHDRAW-AUDIT`, `DEUDA-012-ADMIN-STEPUP-PROD` y ClamAV (no se resuelven aquí; ver "Interacción con las deudas de 012").
- **Sin cambio de API ni de modelo de datos**: la feature es 100% presentación + un módulo de contenido puro. Ver `contracts/README.md` y `data-model.md` no aplica.

## Interacción con las deudas de 012 (solo lo que toca)

- `DEUDA-012-LEGAL-DISPUTAS-QR`: #83 **no** valida ni redacta texto jurídico. Mueve el texto existente tal cual; los placeholders (`[NOMBRE DEL RESPONSABLE O PROYECTO]`, `[PAÍS / JURISDICCIÓN]`, `[FECHA DE ÚLTIMA ACTUALIZACIÓN]`) se conservan en los metadatos hasta que Neo los entregue. Se conserva `0.1.0` con los placeholders actuales (decidido por Neo, `Q13-03`); el texto queda sujeto a revisión legal final (tarea `T1803`, no bloqueante).
- `DEUDA-012-ADMIN-STEPUP-PROD`: #84 reorganiza la UI y **no** cambia la autenticación ni el step-up de `/admin`; si la deuda se resuelve antes, las secciones heredan el guardado existente.
- `DEUDA-012-WITHDRAW-AUDIT` y `DEUDA-012-TERRAFORM-LOGS-QR`, ClamAV: sin relación con 013; no se tocan. La sección «Auditoría» opcional de #84 queda **fuera** por defecto (`Q13-06`) para no solaparse con `WITHDRAW-AUDIT`.

## User Stories

### US-013-A — Contenido legal desacoplado del TSX `[GH:#83]` (P1)
Quien mantiene el proyecto actualiza cláusulas, fecha, versión, responsable, jurisdicción o contacto editando solo archivos de contenido legal.

**Requisitos**
- `REQ-LEG13-001`: el texto y los metadatos de `/terminos` y `/privacidad` viven en archivos de contenido estructurados (TS con datos `readonly`, sin Markdown ni parser, sin dependencias) bajo `src/presentation/web/content/legal/` (decisión de Neo `Q13-01` = B, diseño `D13-01`); la versión legal vive solo en `src/domain/legal/` como única fuente de verdad; `TermsPage.tsx` y `PrivacyPolicyPage.tsx` no contienen texto legal.
- `REQ-LEG13-002`: un módulo compartido declara, por documento, `version` (SemVer), `updatedAt`, `owner`, `jurisdiction` y `contact`. Valores iniciales **idénticos** a los de hoy (`0.1.0`, placeholders literales, `contacto@tipi.pet`).
- `REQ-LEG13-003`: el render usa `LegalLayout`, `LegalSection` y `LegalList` sin `dangerouslySetInnerHTML`. El énfasis en línea (negritas, `<code>`) se expresa con un modelo de segmentos de texto cerrado (tipos `text|strong|code`), nunca con HTML ni Markdown crudo.
- `REQ-LEG13-004`: `/terminos` y `/privacidad` siguen sin sesión, sin llamadas a API y sin tablas nuevas.
- `REQ-LEG13-005`: `ADULT_NOTICE_VERSION` se **deriva** de la versión de Términos de uso (decisión de Neo `Q13-02`), sin duplicar el literal. Los avisos de QR (`EMERGENCY_NOTICE_VERSION`) y de escena **no** se tocan y mantienen versionado independiente.
- `INV-LEG13-001`: la versión legal tiene una sola fuente de verdad en el repositorio (`src/domain/legal/`); una prueba falla si dos módulos declaran literales distintos de la versión de Términos. No aplica a `EMERGENCY_NOTICE_VERSION` ni a los avisos de escena (versionado independiente, `Q13-02`).
- `INV-LEG13-002`: la salida renderizada de `/terminos` y `/privacidad` es textualmente equivalente (misma estructura `h1/h2`, mismo texto) a la anterior a la migración (prueba de regresión de contenido, tomada antes de mover).
- `REQ-LEG13-006` **(obligatorio, decidido por Neo en `Q13-03` (2))**: las secciones legales con «hogar/hogares» pasan a «Tipi/Tipis» **después** de la migración de #85, editando solo el contenido y sin cambiar versión ni placeholders.

### US-013-B — «Hogar» → «Tipi/Tipis» en la interfaz `[GH:#85]` (P1)
- `REQ-TIP13-001`: la pestaña superior de `AppShell` dice «Tipis» (y los textos accesibles de contadores, «1 Tipi» / «N Tipis»).
- `REQ-TIP13-002`: en la escena de Mascotas, «Mi hogar» y «Escena del hogar» pasan a «Mi Tipi».
- `REQ-TIP13-003`: **(acotado por directiva de Neo, 2026-11-28, ver acta `claude/decisiones-neo-013-bloqueB-copy-2026-11-28.md`)** «Tipi» es el nombre de la **entidad** en la app (el hogar compartido): etiquetas de navegación, títulos de entidad y encabezados de sección usan «Tipi/Tipis» con concordancia de género y número (el Tipi, los Tipis, «Mi Tipi»). El texto natural (copy, descripciones, consentimientos, ayudas, mensajes) usa «Tipi» solo donde designa la entidad y evita repetirlo donde sobra; **«hogar» se conserva cuando designa el ESPACIO FÍSICO real** del que sale la foto de referencia (p. ej. «foto de tu hogar», «Foto del Hogar»). El copy concreto de cada pantalla lo fija `/sati` en una tabla aparte. Alcance medido (oracle 2026-11-28, `grep -rniE hogar`, insensible a mayúsculas): 227 líneas (286 ocurrencias) en 38 archivos de `web/` y 6 líneas (7 ocurrencias) en 2 archivos de `admin/`; verificado en `378a6bb`, ver `research.md`; incluyen identificadores y comentarios que **no** se tocan.
- `REQ-TIP13-004`: **no** cambian identificadores de código, nombres de archivo, rutas de API, claves JSON, tablas, contratos ni tipos (`households`, `householdId`, etc.).
- `REQ-TIP13-005`: se **conserva** la ruta de frontend `/households` (y `/households/:householdId/resumen`); no se renombra a `/tipis` ni hay redirección (decisión de Neo `Q13-04`; el issue #85 solo exige el cambio a nivel de visualización).
- `INV-TIP13-001` (acotado; sustituye al escáner rígido anterior por orden de Neo, 2026-11-28): la palabra «Hogar/Hogares» NO debe aparecer en **etiquetas de navegación, títulos de entidad ni encabezados de sección** de la app (p. ej. «Hogares» en el menú, «Mi hogar» como título de la entidad). El texto natural (copy, descripciones, consentimientos, referencias al espacio físico) queda **fuera** del invariante; no se prohíbe la palabra en español. La prueba solo inspecciona esas superficies (navegación y títulos/encabezados de entidad).
- `EDGE-013-001`: textos que llegan del servidor (títulos y detalles del catálogo de errores, `schema-messages.ts`) y que contienen «hogar»: **no** se editan en esta feature (contratos normativos); se mapean en presentación si el texto se muestra tal cual, o se registran como `DEUDA-013-HOGAR-COPY-SERVIDOR` (`Q13-05`).

### US-013-C — Enlaces legales en el portal autenticado `[GH:#86]` (P1)
- `REQ-NAV13-001`: el layout autenticado (`AppShell`) incluye un pie de página global con enlaces «Términos de uso» (`/terminos`) y «Política de privacidad» (`/privacidad`), sin recargar la barra principal.
- `REQ-NAV13-002`: la página «Perfil» (`/cuenta`) repite ambos enlaces en una sección «Legal» (o equivalente, a decidir por `/sati`).
- `REQ-NAV13-003`: al abrir `/terminos` o `/privacidad` con sesión activa, `LegalLayout` ofrece retorno al portal («Volver a Tipi» → `/`; copy unificado con `D13-03`, afinable por `/sati`, `Q13-09`) sin perder la sesión; sin sesión el retorno sigue siendo `/login`. La decisión sesión/no sesión no hace llamadas a API desde la página legal (REQ-LEG13-004): se resuelve con el estado de sesión que ya mantiene la app envolvente, si existe; si no, con un enlace neutral a `/` (que redirige a `/login` sin sesión). Detalle de diseño en `plan.md` (`D13-03`).
- `NFR-013-001`: contraste, tamaño táctil mínimo (≥ 24 px, objetivo 44 px), foco visible y navegación por teclado conforme a WCAG 2.2 AA a 320, 1024 y 1280 px.

### US-013-D — Portal `/admin` por secciones `[GH:#84]` (P1)
- `REQ-ADM13-001`: `/admin` presenta una navegación por secciones (`<nav aria-label>` con enlaces y `aria-current="page"` en la activa) y renderiza **solo** la sección activa. La sección activa se refleja en el hash de la URL (`/admin#solicitudes`), sin dependencia nueva de enrutado (el entry de admin no tiene router).
- `REQ-ADM13-002`: secciones y contenido (reutilizan los paneles existentes sin cambiar su lógica):

| Sección | Hash | Contenido | Visible para |
|---|---|---|---|
| Solicitudes pendientes | `#solicitudes` | `RegistrationsPanel` + `DisputesPanel` | `SUPER_ADMIN`, `OPERATOR`, `SUPPORT` (`RegistrationsPanel`, verificado en el acta de `/sati` de Bloque D); `DisputesPanel`: `SUPER_ADMIN` y `OPERATOR` (`canSeeParameters`) |
| Parámetros de escena | `#parametros` | `ParametersPanel` | `SUPER_ADMIN`, `OPERATOR` (`canSeeParameters`) |
| Perfiles y roles | `#perfiles` | `AdministratorsPanel` | solo `SUPER_ADMIN` (`canSeeAdministrators`; servidor `SUPER_ONLY`, `admin-role-registry.ts:48-53`; `AdministratorsPanel` devuelve `null` para otros roles; corrección H-D1) |
| Sugerencias | `#sugerencias` | estado vacío «próximamente» (no existe bandeja ni API; ver `Q13-07`) | según `Q13-07` |
| Términos y privacidad | `#legal` | solo lectura: versión, fecha de actualización, estado de validación y enlaces a `/terminos` y `/privacidad` (lee el módulo de contenido de US-013-A) | todos los roles |
| Acerca de | `#acerca-de` | `AboutPanel` | `SUPER_ADMIN`, `OPERATOR` (`canSeeParameters`) |

- `REQ-ADM13-003`: la visibilidad por rol es la actual de los paneles (`SUPER_ADMIN`, `OPERATOR`, `SUPPORT`); una sección no visible no aparece en la navegación **y** abrirla por hash redirige a la primera sección visible. El servidor ya autoriza cada endpoint por rol (INV-ADM11-*); 013 no añade ni relaja endpoints, y una prueba **de integración o e2e (nivel precisado en `T1846`)** confirma que un rol sin permiso recibe el mismo rechazo del servidor aunque fuerce el hash.
- `REQ-ADM13-004`: al cambiar de sección se anuncia la sección mediante una región `aria-live="polite"` sin mover el foco (enmendado 2026-12-07, ver «Enmiendas»), la sesión y el aviso de caducidad (`SessionExpiryNotice`) son comunes al shell y no se reinician.
- `INV-ADM13-001`: ninguna sección nueva introduce endpoint, escritura ni dato nuevo; la sección legal es de solo lectura.
- `EDGE-013-002`: hash desconocido o sección no permitida → primera sección visible, sin error.
- `EDGE-013-003`: sesión vencida durante una sección → comportamiento existente (`onSessionLost`).
- `NFR-013-002`: WCAG 2.2 AA: navegación por teclado, estado activo anunciado, foco, reflow a 320/1024/1280 px, objetivo táctil.

## Criterios de éxito medibles
- `SC-013-001`: cambiar versión, fecha, responsable o una cláusula modifica solo archivos de contenido legal (revisión de `git diff` en la prueba local de A).
- `SC-013-002`: `grep` de texto legal en `TermsPage.tsx`/`PrivacyPolicyPage.tsx` = 0 y `package.json` sin cambios.
- `SC-013-003`: la prueba acotada `INV-TIP13-001` pasa con 0 apariciones de «Hogar/Hogares» en navegación, títulos de entidad y encabezados de sección.
- `SC-013-004`: usuario autenticado llega a `/terminos` y `/privacidad` en ≤ 2 interacciones desde cualquier pantalla del portal y regresa en 1.
- `SC-013-005`: `/admin` muestra una sola sección por vez; en móvil (320 px) sin desplazamiento horizontal.
- `SC-013-006`: cero regresiones en `npm run test:gate`.

## Decisiones de Neo (Nivel 2) — acta `claude/decisiones-neo-013-2026-11-28.md`

| ID | Pregunta | Decisión |
|---|---|---|
| `Q13-01` | Ubicación del contenido legal (decisión de diseño `D13-01`, `plan.md:20`). Cambio de estructura de repositorio (Nivel 2). Contexto: la regla de capas es `INV-ARCH-004` (`constitution.md:225-230`; `INV-ARCH-002` es la prohibición de entropía, `constitution.md:220`); `ADULT_NOTICE_VERSION` ya vive en `src/domain/auth/adult-declaration.ts:14`; hoy solo `src/presentation/web/scene-notice.ts` importa de `domain` (precedente mínimo; presentación→dominio no está prohibida ni permitida de forma expresa y Neo debe confirmar esa interpretación). Alternativas con coste: **(A)** todo en `src/domain/legal/`: una sola fuente, módulo puro testeable sin DOM; coste: `src/domain/` exige cobertura ≥95 % y mutation score ≥85 % (`constitution.md:269-270`) y cientos de literales de texto añaden mutantes de cadena sin valor (verificar el `mutate` real de Stryker); además el texto es contenido de presentación y cada edición de cláusula toca la capa de dominio. **(B)** contenido en `src/presentation/web/content/legal/` (ruta sugerida por el issue) y solo la versión en `src/domain/` como fuente única, importada por presentación: cumple el criterio 5 del issue sin mover texto al dominio y sin inflar mutación; coste: presentación importa de dominio (como `scene-notice.ts`) y la sección admin importa de `web/content/` (cruce entre entries, a validar). **(C)** ruta del issue con versión declarada en el contenido y `ADULT_NOTICE_VERSION` duplicada en dominio, con prueba de igualdad de versiones: cero carga en dominio y ruta literal del issue; coste: dos literales sincronizados solo por prueba (debilita `INV-LEG13-001`). | **DECIDIDO por Neo (2026-11-28): opción B.** Contenido legal en `src/presentation/web/content/legal/`; solo la versión (`LEGAL_DOCUMENTS`) en `src/domain/legal/` como única fuente de verdad, importada por presentación y por la sección admin. Neo resuelve la interpretación de `INV-ARCH-004` (presentación puede importar de dominio, precedente `scene-notice.ts`). Alternativas A y C descartadas. |
| `Q13-02` | ¿Qué versiones de aviso entran en «misma versión»? Hoy: `ADULT_NOTICE_VERSION = '0.1.0'` (registro 18+) y `EMERGENCY_NOTICE_VERSION = '0.1.0'` (ficha QR, con `EMERGENCY_NOTICE_EFFECTIVE_AT` y reglas MAJOR/MINOR de 90 días) más los avisos de escena. **Y además: `ADULT_NOTICE_VERSION` ¿deriva de la versión de Términos, de la de Privacidad o de ambas?** (cada documento tiene versión propia, `REQ-LEG13-002`; el comentario de `adult-declaration.ts:3-4` dice que cambia «por decisión de `/architect` junto con la enmienda de los textos 18+»). | **DECIDIDO por Neo:** solo `ADULT_NOTICE_VERSION` deriva de la versión de Términos de uso. `EMERGENCY_NOTICE_VERSION` y los avisos de escena NO se tocan (versionado e independencia propios). |
| `Q13-03` | (1) Paso a `1.0.0`, fecha de actualización real, responsable, jurisdicción y contacto definitivos: contenido jurídico y decisión de Nivel 2. (2) **¿Se edita el texto legal «hogar»→«Tipi» (`REQ-LEG13-006`, `T1826`) o se deja como «alinear si corresponde» del issue #85 punto 4?** Cambiar cláusulas es modificar texto jurídico aún sin validar (`DEUDA-012-LEGAL-DISPUTAS-QR`). | **DECIDIDO por Neo:** (1) se conserva `0.1.0` y los placeholders actuales, sin bloquear el cierre técnico (texto sujeto a revisión legal final, `T1803`). (2) SÍ se alinea «hogar/hogares» → «Tipi/Tipis» en los textos legales tras la migración (`REQ-LEG13-006`, `T1826` obligatorios). |
| `Q13-04` | ¿Renombrar la ruta `/households` → `/tipis` con redirección, o conservar la URL actual? El issue #85 no exige renombrar (basta con la visualización). | **DECIDIDO por Neo:** conservar la URL `/households`; no se renombra a `/tipis` ni hay redirección. |
| `Q13-05` | Mensajes «hogar» que vienen del catálogo de errores del servidor (contratos normativos): ¿se edita el catálogo (cambio de contrato, Nivel 2) o queda como deuda? | Deuda `DEUDA-013-HOGAR-COPY-SERVIDOR`, sin tocar contratos; solo se corrigen los textos que la presentación mapea localmente. **(Aceptada por Neo, 2026-11-28.)** |
| `Q13-06` | Sección «Auditoría / Registro» y «Configuración general / Límites» de #84 (punto 7 «a evaluar»). | No incluirlas en 013: no hay endpoint de lectura de auditoría y se solaparía con `DEUDA-012-WITHDRAW-AUDIT`. Se anotan en `claude/backlog-fase-4b.md` a decisión de Neo. **(Aceptada por Neo, 2026-11-28.)** |
| `Q13-07` | «Sugerencias»: no existe bandeja ni API de sugerencias en el código. ¿La sección se entrega como estado vacío «próximamente» (sin API) o se difiere a otra feature? | Estado vacío «Aún no hay bandeja de sugerencias» visible para todos los roles, sin API, listo para recibir el panel en una feature futura (cumple «se prepara sin romper flujos»). **(Aceptada por Neo, 2026-11-28.)** |
| `Q13-08` | Orden de los bloques. | A `#83` → B `#85` → C `#86` → D `#84` (A y B antes de D: la sección «Términos y privacidad» consume el contenido de A; B termina el vocabulario antes de pulir pantallas nuevas; C toca `AppShell` y `LegalLayout`, que A y B ya modificaron). **(Aceptada por Neo, 2026-11-28.)** |
| `Q13-09` | Texto del pie y de la sección «Legal» (copy), y ubicación exacta de los enlaces en móvil. | Delegado a `/sati`; el pie global es la ubicación principal y `/cuenta` la secundaria. **(Aceptada por Neo, 2026-11-28.)** |

## Trazabilidad con el inbox
| Issue | User Story | IDs |
|---|---|---|
| `[GH:#83]` | US-013-A | `REQ-LEG13-001..006`, `INV-LEG13-001/002`, `SC-013-001/002` |
| `[GH:#85]` | US-013-B | `REQ-TIP13-001..005`, `INV-TIP13-001`, `EDGE-013-001`, `SC-013-003` |
| `[GH:#86]` | US-013-C | `REQ-NAV13-001..003`, `NFR-013-001`, `SC-013-004` |
| `[GH:#84]` | US-013-D | `REQ-ADM13-001..004`, `INV-ADM13-001`, `EDGE-013-002/003`, `NFR-013-002`, `SC-013-005` |
| Transversal | todas | `SC-013-006` |

## Enmiendas
- **2026-12-07 — REQ-ADM13-004:** antes «al cambiar de sección el foco se mueve al `h2` de la sección (anunciado)»; ahora «se anuncia la sección mediante una región `aria-live="polite"` sin mover el foco». Motivo: el foco programático al `h2` provocaba el resaltado en cuadro azul al abrir «Parámetros» (REQ-PUL22-002 de la 022, #155). Decisión de Neo (Nivel 2) del 2026-12-07 tras revisión visual y con lector de pantalla. No se cambia ningún otro requisito.
