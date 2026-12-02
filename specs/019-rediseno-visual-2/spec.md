# Feature Specification: Rediseño Visual 2.0 de Tipi (Feature 019)

**Feature Branch**: `019-rediseno-visual-2` (a crear localmente desde `main` por `/morpheus`; la 018 cerró en `c37fee0`, PR #132 mergeado)
**Created**: 2026-12-02
**Status**: `APPROVED` (Firmado por Neo, Nivel 2, 2026-12-02 — T2600; `Q19-01..06` resueltas; `/mouse` T2601 PASS).
**Input**: `claude/inbox-feature-019.md` (GitHub Project #5; 1 ítem: `[GH:#29]` P2, label `area:ux-ui`), tratado como el prompt funcional de Neo. Lectura de apoyo: `ui_blueprint.md` v2.5 (se actualiza en T2602), `.specify/memory/constitution.md`, `claude/entorno-y-lecciones.md`.
**Diseños aprobados**: proyecto Superdesign `c4169b5a-ca54-4c44-b7f2-e63a850edd47` (14 drafts, tabla en «Mapa de pantallas»). HTML/Tailwind exacto: `superdesign get-design --draft-id <ID>`.

> Regla de redacción: la spec **no inventa decisiones de producto ni textos**. Donde el inbox deja una elección abierta se fija una recomendación `Q19-NN` con valor por defecto (la tarea no queda bloqueada salvo que se indique).

## Alcance y no-alcance

**Dentro (solo estética y organización visual)**: tipografía global, paleta y degradados, barra superior flotante oscura, componentes base, logos y marca Tipi, capitalización de títulos, y aplicación fiel de los 14 diseños sobre las pantallas existentes del portal web (`src/presentation/web/`) y de `/admin` (`src/presentation/admin/`).

**Fuera**: lógica de negocio, endpoints, validaciones, contratos (`specs/*/contracts/**` LOCKED y `src/generated/**` no se tocan; 019 no declara contratos propios), textos reales (los textos de muestra de Superdesign para *Acerca de*, legales, etc. NO se copian; se conservan los reales), botones o secciones inventados (cero *Dead UI*), eliminación de `HomeScene`/`HomeSceneImage` o de su API, Apple como proveedor de acceso, renombrar claves técnicas (`ARGOS_*`, cabeceras, claves de `localStorage`).

## Mapa de pantallas ↔ drafts Superdesign (14)

| # | Pantalla / componentes reales | Draft ID | Bloque |
|---|---|---|---|
| 1 | Dashboard de Mascotas (`PetsPage`, `HomeScene`/`HomeSceneImage`, `CarePanel`, `EmergencyCard`) | `1dcbfc54-b78a-4fe4-9381-0cacf01c2975` | B |
| 2 | Acceso `/login` y `/register` (`AuthPages`) | `e8b16ff2-5422-4ccd-8c19-c9e558e103e0` | B |
| 9 | Vistas públicas (`EmergencyPublicPage`, `CareLinkPage`, `SharedPage`) | `10978514-53e2-4a12-b0ae-c12cf740d62e` | B |
| 3 | Gestión de Hogares (`HouseholdsPage`) | `48349e68-6a63-4082-b77d-347a18d82b24` | C |
| 4 | Respaldo de datos (`BackupPage`) | `a5112b0d-d7f2-41c5-931e-95aa700395fa` | C |
| 5 | Perfil y cuenta (`AccountPage`) | `85fc293c-6ee0-47ab-b54c-1208b5a868ad` | C |
| 6 | Álbum de mascota (`AlbumPage`, `PhotoAlbum`) | `287ad7e7-6fd2-406a-b450-a1b3eb2a1521` | C |
| 7 | Resumen clínico (`SummaryPreviewPage`) | `b5f09117-47e2-4fd8-93d7-5154b5bf7b63` | C |
| 8 | Solicitudes (`SolicitudesPage`) | `87416cd0-c40c-47ef-8ce1-92d1c41ce099` | C |
| 10 | Onboarding, estado de cuenta y legales (`ChooseUsernamePage`, `AccountStatusPage`, `SessionUnverifiedPage`, `TermsPage`, `PrivacyPolicyPage`, `AboutPage`) | `344d158d-b286-45a9-a89c-19dabed6e7cb` | C |
| 11 | Acceso Google Admin (`AdminPortal`) | `555027e4-7304-4495-86ac-4d7960f256ff` | D |
| 12 | Solicitudes, disputas y perfiles/roles (`RegistrationsPanel`, `DisputesPanel`, `AdministratorsPanel`) | `19fb0ead-6e1a-4c9c-91ac-8f1dc9da5944` | D |
| 13 | Parámetros y límites (`ParametersPanel`, `SceneLimitsPanel`) | `cc7f91c7-e7fd-417c-a29d-c67c245c8435` | D |
| 14 | Visitas QR, sugerencias, legal y acerca de (`PromoPanel`, `SuggestionsPlaceholder`, `LegalReferencePanel`, `AboutPanel`) | `34faf259-5197-4040-8da4-1811b19694b0` | D |

## User Stories

### US-019-A — Base global y cascarón compartido `[GH:#29]` (P2)
Como visitante o administrador, veo toda la plataforma con la misma identidad Tipi: tipografía propia, paleta cálida, barra superior flotante oscura y componentes base coherentes.
- **REQ-VIS19-001**: `Tipi Display` 800 (titulares) e `Inter` 400/600 (cuerpo y énfasis) se aplican de forma global en `web/` y `/admin`, con las fuentes locales de `public/fonts/` (sin CDN). Verificación: toda familia efectiva de texto resuelve a esas tres, sin otras.
- **REQ-VIS19-002**: tokens de paleta, degradados cálidos, radios y sombras del diseño se centralizan en `tailwind.config.ts` y en los `styles.css` de web y admin (sin colores sueltos por pantalla).
- **REQ-VIS19-003**: barra superior flotante oscura (`#121623`) y componentes base (`Field`, tarjetas, botones píldora) comunes a web y `/admin`.
- **REQ-VIS19-004**: capitalización uniforme: solo mayúscula inicial en títulos; ningún título totalmente en mayúsculas (ni por texto ni por `uppercase`/`text-transform`). Ver `Q19-04`.
- **REQ-VIS19-005**: el «Volver» ocupa siempre la misma posición (superior izquierda) en todas las vistas que lo tienen.
- **REQ-BRA19-001**: marca visible «Tipi» en toda la plataforma (textos visibles, `<title>`, `alt`, `aria-label`); ninguna referencia visible residual a «Argos». Las claves técnicas quedan fuera (`Q19-06`).
- **REQ-BRA19-002**: logos y símbolos en `public/brand/` actual (sin zip externo; `Q19-01`=b). `tipi-logo-horizontal-crema.svg` (y cualquier otro `*-crema.svg` con ese fondo) NO debe llevar `<rect fill="#1F3D36">` sobre la barra `#121623` (tarea de resolución explícita).

### US-019-B — Portal Web principal `[GH:#29]` (P2)
- **REQ-MAS19-001**: Mascotas (draft 1) aplica el diseño sobre los datos y textos reales de `PetsPage`, `CarePanel` y `EmergencyCard`.
- **REQ-MAS19-002**: la ficha mantiene la foto de perfil en el cuadro principal y la misma foto difuminada como fondo del Hero.
- **REQ-MAS19-003**: en la vista Mascotas la escena (`HomeSceneImage`, y `HomeScene` si aplicase) queda OCULTA sin eliminar el componente, su lógica ni su API; en Hogares permanece intacta (`HouseholdsPage` L597 y L765) y reubicable a futuro (`Q19-02`).
- **REQ-ACC19-001**: `/login` y `/register` (draft 2): solo Google (sin Apple), logo Tipi abajo, indicador `+N dueños confían en nosotros` conservando el comportamiento existente de `PublicStatsBlock` (visible solo con umbral +50, `public.stats_threshold`).
- **REQ-PUB19-001**: vistas públicas (draft 9: Emergencia QR, Enlace cuidador, Ficha compartida) con el nuevo diseño y sus textos reales.

### US-019-C — Portal Web secundario `[GH:#29]` (P2)
- **REQ-SEC19-001**: Hogares, Respaldo, Perfil y cuenta, Álbum, Resumen clínico, Solicitudes, Onboarding, Estado de cuenta y Legales (drafts 3..8 y 10) con el diseño aprobado, textos reales (los textos legales y *Acerca de* de Superdesign son solo muestra) y sin controles nuevos.

### US-019-D — Portal `/admin` `[GH:#29]` (P2)
- **REQ-ADM19-001**: pantalla de acceso Google admin (draft 11) y las siete secciones administrativas (drafts 12..14: Solicitudes, Disputas, Perfiles/roles, Parámetros y límites, Visitas QR, Sugerencias, Legal, Acerca de) con el diseño aprobado, sin cambiar secciones, permisos ni textos reales.

### US-019-E — Verificación y cierre `[GH:#29]` (P2)
- **REQ-VER19-001**: responsividad sin desbordes ni pérdida de contenido en 320, 768, 1024 y 1280 px (web y admin).
- **REQ-VER19-002**: accesibilidad WCAG 2.1 AA con `axe-core` (0 violaciones serias/críticas) en las pantallas rediseñadas.
- **REQ-VER19-003**: no regresión funcional: la suite existente pasa sin relajar aserciones; solo se actualizan pruebas que verifiquen estética explícita (clases, textos de marca), con justificación en el acta.
- **NFR-019-001** (proceso): etapas de compuerta según `CLAUDE.md` §7; `npm run test:gate` una sola vez al cierre (T2690).
- **NFR-019-002** (proceso): cada tarea de pantalla incluye su prueba de funcionalidad local ANTES de cualquier test/compuerta (Neo, punto 4).

## Edge cases
- **EDGE-019-001**: la foto de la mascota no existe: el Hero usa el fondo de marca sin imagen difuminada y el cuadro principal conserva el avatar actual (sin texto nuevo).
- **EDGE-019-002**: el contador de dueños no supera el umbral: el indicador permanece oculto (comportamiento actual).
- **EDGE-019-003**: título con nombre propio o acrónimo (p. ej. «Tipi», «QR»): se respeta; «solo mayúscula inicial» aplica a la forma del título, no a nombres propios (`Q19-04`).
- **EDGE-019-004**: `prefers-reduced-motion` y foco visible se conservan (REQ-UI2 / blueprint §2.7).
- **EDGE-019-005**: CSP vigente (018): sin fuentes ni imágenes externas; fuentes y logos solo locales.

## Preguntas abiertas para Neo (`Q19-NN`, con valor por defecto)
- **Q19-01 (logo/zip)** — RESUELTA por Neo (Logos, 2026-12-02): opción (b). Se usa `public/brand/` actual y se quita el `<rect fill="#1F3D36">` de `tipi-logo-horizontal-crema.svg` y de cualquier otro `*-crema.svg` con ese fondo; sin zip externo.
- **Q19-02 (escena)** — RESUELTA por Neo: opción (1). `PetsPage` no monta `HomeSceneImage`; componente, lógica, API y `HouseholdsPage` intactos.
- **Q19-03 (+50)** — RESUELTA por Neo: opción (1). Solo se reubica y estiliza `PublicStatsBlock`; lógica y umbral sin cambios.
- **Q19-04 (capitalización)** — RESUELTA por Neo: opción (1). Capitalización tipo frase («Mis tipis», «Salud al día»), respetando nombres propios y acrónimos («Tipi», «QR»).
- **Q19-05 (versión)** — RESUELTA por Neo: opción (1). `package.json` a `0.19.0` en el cierre, junto con los pins `version-unica-015` / `t778`.
- **Q19-06 (marca residual)** — RESUELTA por Neo: opción (1). Solo texto visible y accesible de marca («Tipi»); cabeceras, claves de storage y `ARGOS_*` intactas.

## Trazabilidad
IDs propios: `REQ-(VIS19|BRA19|MAS19|ACC19|PUB19|SEC19|ADM19|VER19)-NNN`, `(NFR|EDGE|SC)-019-NNN`. Sin `ERR-*` ni contratos (como 013/014/018): `scripts/verify-traceability.sh --feature 019` requiere soporte nuevo (T2604). Los IDs de proceso `NFR-019-001/002` y `SC-019-*` de verificación manual pueden entrar en una lista cerrada de exclusión que fija Neo/`/oracle` en T2604, como en 015..018.

## Success Criteria
- **SC-019-001**: 14 de 14 drafts aplicados, cada uno con acta de fidelidad de `/sati` (capturas 320/768/1024/1280).
- **SC-019-002**: 0 familias tipográficas distintas de las tres en web y admin; 0 títulos en mayúsculas.
- **SC-019-003**: 0 textos visibles con «Argos».
- **SC-019-004**: `HomeScene` intacta en Hogares y fuera de la vista Mascotas; sin archivos borrados.
- **SC-019-005**: `/login` y `/register` sin Apple y con logo Tipi al final.
- **SC-019-006**: axe-core WCAG 2.1 AA sin violaciones serias/críticas.
- **SC-019-007**: `tsc`, `verify-oracles`, `verify-traceability --feature 019` en CUMPLE; `npm run test:gate` verde una vez al cierre.
