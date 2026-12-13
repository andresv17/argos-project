
### 2026-11-14 — Sati: ui_blueprint.md generado (raíz). Sin cambios de código.
- Tokens HEX/RGB/CMYK verificados; matriz de contraste calculada con WCAG 2.1.
- Hallazgo: lima #c5f35a sobre blanco = 1.29:1 → uso solo como fondo con texto oliva (7.32:1).
- Única adición: [FIX B-1] select roleOnJoin (valor inicial READER) en Invitar miembro.
- Presupuesto blur: máximo 2 capas (L1 marco, L2 diálogo abierto).
- Pantone solo orientativo (familia cromática); no se inventan códigos sin catálogo.
- Renderizado real no verificado (requiere implementación + E2E/axe).

### 2026-11-14 — Sati: auditoría de ui_blueprint.md (v1.0 → v1.1), sin cambios de código
- Cobertura 1-a-1: v1.0 tenía 17 omisiones (ids E2E, data-alert-status, data-ui-badge, aria-selected, caption/scope, textos) + 10 en opciones/títulos de formularios. Añadida sección 3.7 (contrato de preservación) y tabla de campos de RecordForm. Cobertura final: 0 faltantes.
- Corregido: velo/segunda capa de blur inventada (los diálogos son en línea, aria-modal=false); presupuesto de blur = 1 capa en tablet/escritorio, 0 en móvil.
- Corregido: scroll automático inventado al seleccionar mascota; referencia errónea a §4.3 (los campos están en §3.4).
- Contraste: script de 59 pares, 0 fallos; OWNER_COLORS y UI_BADGE_STYLE verificados contra view-model.ts; colores Tailwind verificados contra la librería instalada.
- Lección propia: al "enriquecer" una etiqueta se rompió el texto exacto ("URL del avatar (opcional)"); detectado por la segunda pasada de cobertura.

### 2026-11-14 — Sati: Neo aprobó los 5 puntos del Apéndice C de ui_blueprint.md v1.1
- Aprobados: paleta y 60-30-10; lima solo como fondo; pila de fuentes del sistema; [FIX B-1] con etiquetas en español; Pantone orientativos.
- Orden de Neo: NO despachar a Keymaker todavía. Sin cambios de código.

### 2026-11-14 — Sati: propuestas A y B de estructura (ui_propuestas_estructura.md). Sin cambios de código.
- Leídos architecture_spec.md y ui_blueprint.md §1; tokens v1.1 se reutilizan sin cambios.
- A = riel vertical de avatares + bento; B = tira de tarjetas + riel de navegación. Recomendada: A.
- Riesgo detectado: pet-dashboard.spec.ts:58-85 rellena #weights-* y #vaccinations-* sin clic y en bucle. Regla propuesta "abierto si vacío, no se cierra solo" para no tocar pruebas; no ejecutada.
- Riesgo: dos botones "Nueva mascota" romperían el modo estricto de Playwright; debe haber uno.
- Pendiente de Neo: A/B, D1 avatarUrl (privacidad, revisar con /rama), D2 formularios, D3 upToDateCount/myRole.

### 2026-11-14 — Sati: ui_blueprint.md v2.0 + ui_maqueta_v2.html (Propuesta A aprobada por Neo). Sin cambios en src/.
- v1.1 archivada en claude/archivo/ui_blueprint-v1.1.md. Tokens y paleta sin cambio de valor.
- Desviación declarada C2: navegación en flujo superior también en móvil (sin barra inferior fija), por orden de foco WCAG 2.4.3.
- Avatar D1 con glifo de huella genérica (glifos por especie diferidos). Riesgo E2E del <details> cerrado en módulos con registros, pendiente de verificación de Keymaker.
- Maqueta verificada en Chromium (servidor local): 320 px sin desbordamiento tras corregir columna implícita de .layout; 1024 y 1280 px sin desbordamiento; 1 solo backdrop-filter; 1 solo "Nueva mascota".
- Capturas en .playwright-mcp/maqueta-{320,1024,1280}.png. axe-core no ejecutado.

### 2026-11-14 — Sati: pre-verificación para la auditoría de Oracle (no es veredicto). Sin cambios en src/.
- Contraste recalculado con script WCAG 2.1 sobre 16 pares de v2.0: 15 OK; 1 fallo = lima sobre blanco (1.29:1), prohibido por diseño.
- Cobertura: data-* y ARIA del contrato §4.2 presentes en ui_blueprint.md; "roleOnJoin" en 3 secciones.
- Maqueta: un único "Nueva mascota"; un único backdrop-filter (en @supports).
- No verificado aún: axe-core y E2E sobre la maqueta.

### 2026-11-14 — Sati: enmienda v2.1 (rebote único de Oracle) + decisión de Neo sobre H-BP2-4 (Opción A)
- v2.0 archivada en claude/archivo/ui_blueprint-v2.0.md. Veredicto leído completo (claude/veredicto-auditor-blueprint-v2.md).
- Aplicados: H-BP2-1 (riel con 6 líneas de datos, columna de 156 px), H-BP2-2 (main#main-content y div#pet-panel separados, 0 ids duplicados), H-BP2-3 (D2: open local, init al montar, no se recalcula), H-BP2-5 (excepciones D3), H-BP2-6 (indicador 2 px primary), H-BP2-7 (kg y U+2212), H-BP2-8, 9, 10, 11.
- Neo (Nivel 2): H-BP2-4 = Opción A (riel flex/scroll); 768 px verificado; barra inferior descartada ratificada; /cuenta definida (§5.4) solo con contrato 002; enlace "Perfil" en la cabecera. Maqueta nueva ui_maqueta_cuenta.html.
- Contraste recalculado por script: pares nuevos todos >= 4.5 (texto) y >= 3 (no-texto; indicador 7.32 sobre lima, 8.71 sobre marco 70 %).
- Chromium a 320/768/1024/1280: sin desbordamiento, 1 "Nueva mascota", blur 0 en <640 y 1 en >=640, pet-panel existe, sin ids duplicados. Capturas en .playwright-mcp/*-v21-*.png. Sin cambios en src/, tests/, specs/, logos.json; sin commits.

## 2026-11-14 — Cierre de bajos H-BP2-13/14/15
- H-BP2-13: Apéndice A (ui_blueprint.md:672) ahora indica que cuenta/perfil/contraseña están definidos en §5.4.
- H-BP2-14: etiquetas `label.field` envuelven texto y asterisco en un `<span>` (ui_maqueta_v2.html 2, ui_maqueta_cuenta.html 5). Chromium: asterisco en la línea del texto a 320/768/1024/1280.
- H-BP2-15: "Usuario: {username} (no editable)" en blueprint L499 y maqueta. Sin desbordamiento; 1 "Nueva mascota" en v2. Sin commits.

## 2026-11-14 — Blueprint v2.2 (enmiendas H-K-3/4/5, orden de Neo)
- Archivada v2.1 en claude/archivo/ui_blueprint-v2.1.md; cabecera a v2.2.
- §4.3 (hero y acción "Registrar peso"), §4.6 (EDIT sustituye hero, sin "Editar"), §5.2 (tu rol: {rol real} + " (Propietario)"), §5.7 estados (aviso de sesión sin "Mantener sesión"). Sin tocar specs/src/tests/logos. Sin commits.

## 2026-11-14 — Blueprint v2.3 (H-V22-2, H-V22-3, H-V22-5)
- Archivada v2.2 en claude/archivo/ui_blueprint-v2.2.md; cabecera a v2.3.
- §3.2: "Cuatro NavLink"; L226/L240, C15 y fila 7 de Apéndice B reescritas como decisión cerrada (REQ-UI2-001 enmendado). Apéndice C ordenado (1.0, 1.1, 2.0, 2.1, 2.2, 2.3); Apéndice E añade "Perfil". H-V22-1 (§4.5) intacto. Sin commits.

## 2026-11-14 — N-1 (blueprint L201)
- ui_blueprint.md L201: nav del esquema ASCII ahora "Mascotas · Hogares · Respaldo · Perfil" (coincide con los cuatro enlaces de §3.2). Nada más tocado; §4.5 y H-V22-6 pendientes de Neo. Sin commits.

## 2026-11-14 — Blueprint v2.4 (H-V22-1 A, H-V22-6)
- Archivada v2.3 en claude/archivo/ui_blueprint-v2.3.md; cabecera a v2.4 (+ fila 2.4 en Apéndice C).
- §4.5 L388: bloque de registro por permiso granular (weights/measurements -> writeWeightsAndMeasurements; vacunas/desparasitación -> writeHealthEvents; consultas/parámetros -> writeAppointmentsAndParameters), según architecture_spec §4.1 y RECORD_WRITE_PERMISSION. editPetBasics solo para editar mascota. B-3 retirada de §4.5 y del Apéndice A.
- Fila del aviso de sesión: disparador = un temporizador en idle-notice.ts a 5 min de idleExpiresAt, sin sondeo, reinicia con actividad real. Sin commits.

## 2026-11-14 — T295: revisión de lo construido contra el blueprint v2.4
- Revisé App.tsx, AppShell, PetAvatar, PetsPage/PetCards/PetDashboard, Account, Households y Backup contra §3 a §6.
- Verifiqué en navegador (API 3190, web 5190; 3180/5180 ocupados) 4 rutas a 320/768/1024/1280: sin desborde, 1 "Nueva mascota", blur 0 en 320 y 1 desde 768, 0 zonas táctiles < 48 px.
- Resultado: 0 bloqueantes, 3 a corregir (D1 cabecera móvil, D2 campo de contraseña estrecho a 768, D3 avatar del hero a 320), 6 aceptables. Contradicción: blueprint §5.3 no recoge REQ-UI2-007 (reportada, sin editar).
- Entrega: claude/entrega-T295-pieza-sati.md; capturas en .playwright-mcp/pieza-T295/. Recomendación: aprobar con correcciones. Sin commit; T295 sigue abierta.

## 2026-11-14 — Blueprint v2.5 (§5.3 /backup, REQ-UI2-007)
- v2.4 archivada en claude/archivo/ui_blueprint-v2.4.md. ui_blueprint.md sube a v2.5, REVIEW, por decisión de Neo (opción C de T295).
- §5.3 reescrita: barra de fases (ol, aria-current, sin progressbar), zona de arrastre + selector por teclado, previsualización [UI] (sourceSchemaVersion, counts, collisions, affectedSharedPets; fileDigest no se muestra), role="status"/"alert" conservados.
- Apéndice A: la fila "Vista previa de importación" contradecía §5.3; se cambió a "fileDigest no se muestra". §9: desviaciones aceptadas D4 a D9. Apéndice C: fila 2.5. Sin tocar specs, src, tests ni colores. Sin commit.

## 2026-11-14 — Corrección H-V25-2 (D4) y H-V25-3 (D8) en §9
- D4 reescrita con el dato del CSS real (styles.css:20, min-width 1024 px; §1.2 prevé 640 px; trazo 8 %, sin texto ni controles).
- D8 reescrita: snap-x es proximity en Tailwind 3.4.19 (corePlugins.js:1501-1509), ajusta al soltar; sin efecto en teclado, WCAG ni contrato.
- Solo esos dos textos; versión sigue v2.5, sin commit.

## 2026-11-18 — Revisión retroactiva escena del hogar (006)
- Informe `.specify/memory/audits/sati-006-escena-revision.md` y prototipo `specs/006-escena-hogar-pixel-art/prototype/escena-hogar.html`; 14 desviaciones (2 Altas: foco en confirmaciones, OUTDATED sin acción).
- Solo lectura sobre src/ y tests/; sin commit; nada APPROVED; pendiente de Neo.

## 2026-11-19 — T1003 prototipo DateField (feature 007, GH #11)
- Entrega: specs/007-ux-ficha-mascota-fallecimiento/prototipos/date-field.html (HTML+CSS+JS demo autocontenido, sin dependencias).
- Diseño: fieldset/legend visible, 3 segmentos con aria-label (día/mes/año), alto 48 px, foco 2 px primary con offset, estado de error con borde 2 px + icono + texto (color no solo), separadores aria-hidden; tokens del repo; sin tocar src/tests/contracts/tasks.md.
- Contraste: borde #64748b 4.76:1, placeholder/ayuda #475569 7.5:1, error #991b1b 8:1 sobre blanco (calculado, no medido con herramienta).
- Pendiente: aprobación de Neo del aspecto; T1003 sigue [ ]. Sin commit.

## 2026-11-19 — T1045 verificación visual tarjeta «Estado de vacunación» (feature 007, GH #15)
- Worktree argos-007 @98fad49. Capturas con Playwright/Chromium existente (puertos propios 3191/5191, BD temporal, config en scratchpad; sin tocar src/tests). 12 PNG en specs/007-.../prototipos/vacunacion-{sin-registros,con-alertas}-{320,1024,1280}-{tarjeta,pagina}.png.
- Resultado: sin botón/enlace (0 controles), título correcto, blanco sobre #1d4f3a (~9.6:1), axe WCAG 2.1 AA 0 violaciones en 6 combinaciones, sin desbordamiento horizontal.
- Observaciones: (1) «Todo al día» con 0/0/0 (sin registros) afirma algo no sabido; (2) «1 vencidas/1 próximas» sin concordancia singular; (3) «Dueño:» duplica el hero; (4) rótulo vs recuento que incluye desparasitaciones (D7-03, aceptado).
- Veredicto: PASS CON OBS. Sin commit; T1045 no marcada.

## 2026-11-19 — Revisión visual ficha Vivo/Fallecido (feature 007, worktree argos-007 @6e7f0a3)
- Servidor propio (3192/5192, BD temporal); 15 PNG en /private/tmp/claude-501/-Users-andresvalejo-Documents-Tecnica-Proyecto-Argos/f6cbc75c-cf86-4555-842c-009e06c67b7b/scratchpad/sati1068/out (ficha, formulario, foco y confirmación ámbar a 320/1024/1280). Solo lectura sobre src/tests/specs/contracts.
- axe WCAG 2.1 AA: 0 violaciones en 9 combinaciones; sin desbordamiento de página; foco 2 px visible en segmentos de fecha. Insignias y selector Estado sin prototipo (M7-13).
- Hallazgos: M1 segmentos de fecha desbordan la tarjeta del formulario ~20 px a 320 (DateField.tsx:118/PetForm.tsx:272); M2 tarjeta vacunación dice «Todo al día» en fallecida (PetDashboard.tsx:268). 3 menores. Veredicto: PASS CON CAMBIOS. Sin commit.

## 2026-11-21 — Revisión T1191 combobox de colaboradores (feature 008, HEAD d320b1d)
- Acta `.specify/memory/audits/sati-008-T1191-combobox.md`. Servidor 3200/5273 no estaba activo; revisión por lectura de código (sin capturas ni axe). Solo lectura sobre src/tests/contracts.
- Layout 320/1024/1280, táctil 44 px, contraste (7.58, 8.31, 15.5, 4.76), roles ARIA y anti-Slop: PASS.
- Hallazgo Media H-T1191-S1 (= H-T1192-2): InviteeCombobox.tsx:99 vacía la región `status` en «sin coincidencias» y el `<p>` visible no es región viva, luego no se anuncia el mensaje D8-11. Fix mínimo: `{inviteeAnnouncement(state)}` en :99. No aplicado. Sin commit.

## 2026-11-21 — Revisión T1122 UI de Google (feature 008, HEAD 65e80e6)
- Acta `.specify/memory/audits/sati-008-T1122-acceso-google.md`. Servidor propio 3200/5273 (detenido), Chromium existente; 15 capturas en el scratchpad; axe 0 violaciones; sin desbordamiento de página a 320/1024/1280.
- Contraste calculado: Google 9.41:1, apoyo 14.63:1, error 8.31:1/9.16:1, aviso 17.85:1. Perfil sin contraseña verificado con /auth/me simulado.
- Hallazgos: H-T1122-S1 Media (error de campo en /elige-usuario sin role=alert ni foco, Field.tsx:52); H-T1122-S2 Baja preexistente (PasswordField 4 px a 320); O-1 enlaces de pie 17 px de alto. Solo lectura sobre src/tests; sin commit.

## 2026-11-21 — Revisión T1131 «Vincular Google» (feature 008, HEAD 4619d32, sin commit)
- Acta `.specify/memory/audits/sati-008-T1131-vincular-google.md`. Servidores propios 3200/5273 (detenidos), me y /google/link simulados; 15 capturas en el scratchpad (out/); axe 0 violaciones; sin desbordamiento; foco al campo con 401 y con envío vacío (sin temporizadores); contraste >= 4.76:1, controles 48-50 px.
- H-T1131-S1 ALTO: el error de contraseña incorrecta muestra el detailTemplate crudo del catálogo (nota de desarrollador) en vez de texto llano (google-link… googleLinkFeedback, google-login.ts:62). H-T1131-S2 BAJO: role=status en tarjeta estática.
- Veredicto PASS CON CAMBIOS. Solo lectura sobre src/tests; sin commit.

## 2026-11-21 — Re-revisión T1131 (S1/S2) (feature 008, HEAD 4619d32, sin commit)
- Sección de re-revisión añadida a .specify/memory/audits/sati-008-T1131-vincular-google.md. Vite propio 5273 (detenido), me y /google/link simulados; 15 capturas en el scratchpad (out2/); axe 0 violaciones; sin desbordamiento; foco al campo con 401 y vacío.
- S1 CERRADO: texto «La contraseña actual no es correcta.» bajo el campo, sin detailTemplate. S2 CERRADO: sin role=status en GoogleLinkedStatus. Sin hallazgos nuevos. Veredicto PASS. Solo lectura sobre src/tests; sin commit.

## 2026-11-21 — Revisión visual escena del hogar F/G (T1165, T1169, T1172; feature 008, HEAD 95b5a08, sin commit)
- Acta `.specify/memory/audits/sati-008-F-G-escena.md`. API 3210 y Vite 5283 propios (detenidos); 75 archivos en el scratchpad (sati-fg/out/); Chromium, WebKit y Firefox a 320/1024/1280.
- axe 0 violaciones en Chromium y WebKit (Firefox sin axe por crash del navegador de prueba, limitación); sin desbordamiento; objetivos 48 px; contraste >= 9.41:1 (botones), figcaption 17.61:1; foco visible 2 px.
- Hallazgos solo BAJOS (mensajes de cambios duplicados, preexistente). No cubierto: cuota agotada R=0. Veredicto PASS. Solo lectura sobre src/tests; sin commit.

## 2026-11-21 — Revisión T1183 biografía de la mascota (feature 008, HEAD 2359021, sin commit)
- Acta `.specify/memory/audits/sati-008-T1183-biografia.md`. API 3220 y Vite 5293 propios (detenidos); 40 PNG + res.json en /private/tmp/claude-501/-Users-andresvalejo-Documents-Tecnica-Proyecto-Argos/94aa146e-0fb5-44f0-85f4-dc067ef30f48/scratchpad/sati-bio/out; Chromium; propietario, Cuidador y Lector reales.
- axe 0 violaciones; contraste >= 7.58:1; campo 50 px, Editar 48 px; foco 2 px visible; Cuidador/Lector sin campo ni Editar; texto tipo HTML se muestra literal.
- H-T1183-S1 ALTO: texto sin espacios (280 seguidos) no se parte: a 320 desborda la página (705 px, Reflow 1.4.10), a 1024/1280 sale de la tarjeta (PetDashboard.tsx:383, break-words no basta en grid). S2 MEDIO: error de excedido sin role=alert ni foco y copy «falta». S3/S4 BAJO. Veredicto FAIL (S1). Solo lectura; sin commit.

## 2026-11-21 — Re-revisión T1183 biografía (S1-S4) (feature 008, HEAD 2359021, sin commit)
- Sección de re-revisión añadida a .specify/memory/audits/sati-008-T1183-biografia.md. API 3230 y Vite 5303 propios (detenidos; no se tocaron 3700/5773 ajenos); artefactos en /private/tmp/claude-501/-Users-andresvalejo-Documents-Tecnica-Proyecto-Argos/94aa146e-0fb5-44f0-85f4-dc067ef30f48/scratchpad/sati-bio2/out; Chromium, WebKit y Firefox a 320/1024/1280.
- 280 sin espacios: sin desbordamiento (320/320, 1024/1024, 1280/1280) y texto dentro de la tarjeta en los 3 motores. 285 enviado: «La biografía admite hasta 280 caracteres.» con role=alert, foco en el campo, sin «falta…». axe 0 violaciones en Chromium y WebKit (Firefox sin axe, limitación).
- S1, S2, S3, S4 CERRADOS; sin hallazgos nuevos. Veredicto PASS. Solo lectura sobre src/tests; sin commit.

## 2026-11-21 — Revisión T1197 ayuda de rol (feature 008, HEAD 42aa256, sin commit)
- Acta .specify/memory/audits/sati-008-T1197-ayuda-rol.md. API 3230 y Vite 5303 propios (detenidos); capturas en /private/tmp/claude-501/-Users-andresvalejo-Documents-Tecnica-Proyecto-Argos/94aa146e-0fb5-44f0-85f4-dc067ef30f48/scratchpad/sati-rol/out; Chromium, 5 roles, 320/1024/1280.
- axe 0 violaciones; sin desbordamiento; contraste 7.58:1; foco 2 px; descripción accesible verificada por CDP (frase exacta); aviso presente a propietario/Admin y ausente a Cuidador/Lector.
- H-T1197-S1 MEDIO: selector «Rol de X» de miembros 40 px (<44). S2-S4 BAJO. Veredicto PASS CON CAMBIOS. Solo lectura; sin commit.

## 2026-11-21 — Re-revisión T1197 (S1 selector Rol de miembro 44 px) (feature 008, HEAD 3239b81, sin commit)
- Sección de re-revisión añadida a .specify/memory/audits/sati-008-T1197-ayuda-rol.md. API 3240 y Vite 5313 propios (detenidos); artefactos en /private/tmp/claude-501/-Users-andresvalejo-Documents-Tecnica-Proyecto-Argos/94aa146e-0fb5-44f0-85f4-dc067ef30f48/scratchpad/sati-rol3/out; Chromium, 320/1024/1280; propietaria, Administrador, Cuidador y Lector reales.
- Selector «Rol de X»: 44 px en los 3 anchos (antes 40), sin desbordamiento, dentro de fila y viewport; aria-describedby intacto (IDs únicos, descripción accesible = frase aprobada); axe 0 violaciones; foco 2 px visible. Cuidador/Lector no ven selectores.
- S1 CERRADO; sin hallazgos nuevos. Veredicto PASS. Solo lectura; sin commit.

## 2026-11-23 — T1173 OBS-1 combobox invitados (medicion real)
- Servidor real 3100/5173, Chromium+WebKit, 320/1024/1280: axe 0/24, caja 50 px, opciones 44 px, sin desbordamiento. Veredicto PASS; 1 BAJO (salto de ancho). Acta: .specify/memory/audits/sati-008-T1173-combobox-invitados.md

## 2026-11-23 — T1235 diseño UI portal /admin (feature 009, HEAD 82ae495, solo diseño)
- Acta .specify/memory/audits/sati-009-T1235-admin-ui.md: pantalla de acceso (enlace «Entrar con Google» a /api/admin/auth/google/start) y shell vacío (cabecera, «Cerrar sesión», aviso «Sin funciones habilitadas») a 320/1024/1280; fondo plano, sin decoración.
- Copy en español, checklist WCAG 2.1 AA y 17 comprobaciones axe/Playwright (axe = 0 violaciones, 6 ejecuciones mínimas) para keymaker; sin mensajes de error de acceso (EDGE-009-008).
- Decisiones abiertas D-S1 (contador de pendientes en el shell) y D-S2 (botón relleno vs. contorno). Sin cambios en src/tests/specs; sin commit.
- 2026-11-23 Sati T1249: revision diseno estado de solicitud a 320/1024/1280 con Chromium real+axe (0 violaciones); 1 ajuste (objetivo 48 px y anillo de foco del enlace «Volver al acceso»); acta .specify/memory/audits/sati-009-T1249-estado-solicitud.md

## 2026-11-23 — Revisión de diseño T1250 solicitudes en /admin (feature 009, HEAD 82a9cdc, sin commit)
- Lectura de RegistrationsPanel/registrations-view/AdminPortal; unit 11/11 y E2E Chromium t1250 14/14 (axe 0, sin desborde 320/1024/1280, botones 48 px, texto 200 %). Sin cambios en src/tests.
- Hallazgos de diseño (sin decidir): S1 MEDIO éxito de aprobar/rechazar solo en sr-only (sin confirmación visible); S2 BAJO foco tras «Cargar más» no se mueve; S3 BAJO botones apilados a 320 con 8 px de separación (Aprobar/Rechazar contiguos; mitigado por confirmación). Español sin caracteres rotos.

## 2026-11-23 — Revisión de diseño T1266 caja «Función deshabilitada» (feature 009, HEAD 895e233, sin commit)
- Medición real: HTML estático de SceneBlockView + Tailwind del proyecto, Chromium+axe a 320/1024/1280 (scratchpad .../f85c1aa5.../scratchpad/t1266); no hay E2E propio de T1266 (se usó fixture). axe 0 (solo page-has-heading-one por el fixture), sin desborde, caja texto 16:1, botón 48 px, imagen visible.
- Ajuste en SceneBlock.tsx: la caja lleva id y el botón deshabilitado la referencia con aria-describedby (antes, con canRegenerate=true, el botón quedaba sin descripción). Unit t1260 5/5, tsc limpio.
- Dudas sin decidir: S1 BAJO motivo «La imagen no se puede crear ahora.» redundante bajo la caja; S2 BAJO caja slate (azulada) vs «gris» neutro; S3 BAJO la caja no se anuncia al aparecer por sondeo.

## 2026-11-23 — Revisión de diseño T1269 editor de parámetros /admin (feature 009, HEAD 895e233, sin commit)
- Medición real Chromium 320/1024/1280 (spec temporal borrado; puertos 3141/5241 porque 3100/5173 estaban ocupados por otro proceso, lo que causó 1 fallo ENOENT de trazas en la primera corrida paralela). Unit 12/12, E2E t1269 15/15 (axe 0, sin desborde, 200 %, aviso 25 min); objetivos táctiles todos >=44 px (salvo enlace «Saltar al contenido», oculto); orden de lectura coherente.
- Ajuste en ParametersPanel.tsx: al guardar un tope inválido el foco pasa al campo y el campo referencia el error con aria-describedby (antes el foco quedaba en el botón y la alerta estaba 217 px arriba del campo a 320). tsc limpio; unit 12/12; E2E t1269+t1250 29/29.
- Sin decidir: S1 tarjeta de escenas sin «Valor por defecto»; S2 aviso de sesión al final de la página (2600 px abajo a 320); S3 redundancias «Sin ediciones»/«Sin ediciones desde este portal»; S4 h3 y label idénticos.

## 2026-11-23 — Revisión formal T1269 (OBS-6 de oracle; feature 009, sin commit)
- Medición real Chromium (API simulada del E2E, puertos 3141/5241, en serie) a 320/1024/1280: sin desborde (scrollWidth = viewport), objetivos todos >= 44 px (botones/campo 48), contraste real 7.04–17.85:1 (muted sobre cream 7.04, muted/blanco 7.58, danger/blanco 6.47, blanco/primary 9.41), foco = anillo 2 px, orden de lectura h1 > aviso > solicitudes > parámetros, aviso de sesión visible sin mover foco, axe 0.
- S1 y S2 de keymaker verificados. Ajuste en ParametersPanel.tsx: éxito y errores ahora en línea dentro de su tarjeta (bajo el botón / bajo el campo); antes el texto visible quedaba en el borde superior del panel (a 320: 386 px fuera de vista tras guardar). Unit 12/12, E2E t1269 16/16, tsc limpio (sin temporales).
- OBS-5: mantener la tarjeta; sugerida (sin aplicar) una sola línea en lugar de «Sin rango definido / Sin ediciones…». Decisión de copy para Neo.

## 2026-11-23 — T1305 parte de presentación (feature 009, sin commit)
- Copy aplicado en ParametersPanel.tsx/parameters-view.ts: S3 una sola línea «Última edición: Sin ediciones desde este portal» cuando fecha y autor son null; S4 h3 «Fotos del álbum» (la etiqueta del campo sigue «Máximo de fotos por mascota», así los E2E por etiqueta no cambian); OBS-5 tarjeta de bloques con solo «Texto interno, no se muestra aquí.».
- Claves 5b: el panel ya no depende de writable para listarlas (antes writable=true las hacía desaparecer); se muestran en «Otros parámetros» con nota «edición en preparación». Marcador T1305 en el código. Editor real (selector modelo/región, techo derivado, EDGE-009-036, bloques) NO construido: depende de contrato/API de keymaker.
- Verificación: tsc limpio, unit 12/12, E2E t1269 16/16 en serie (axe 0, sin desborde 320/1024/1280, 200 %).

## 2026-11-23 — T1305 editor 5b en /admin (feature 009, sin commit)
- Nuevo src/presentation/admin/SceneParameterEditors.tsx (ModelEditor, RegionEditor, QuotaEditor, BlocksEditor); ParametersPanel.tsx los monta si la clave es writable (si no, «Otros parámetros» sin campos); parameters-api.ts distingue 422 ERR-ADMIN-SCENE-COST-CAP-EXCEEDED (kind COST_CAP); parameters-view.ts con textos, listas cerradas (modelos 2.5/3.1; región us-central1) y validadores. Máximo del tope (111) y maxBlockLength (1000) leídos de constraints. Sin cifras de coste.
- Copy 5a (S3, S4, OBS-5) intacto. Pruebas nuevas tests/e2e/admin/t1305-editor-5b.spec.ts (API simulada): 12 casos; junto a t1269 28/28 en serie (3141/5241), axe 0, sin desborde y objetivos >= 44 px a 320/1024/1280, 200 % sin desborde. tsc limpio en presentation.

## 2026-11-23 — Select model/region >= 44 px en WebKit/iOS (feature 009, sin commit)
- SceneParameterEditors.tsx: nuevo SELECT_CONTROL (CONTROL + h-12 min-h-[48px] appearance-none py-2 pr-10) y flecha propia por style (SVG data-URI). Solo los select; textos, aria, foco 2 px y lógica intactos.
- t1305 webkit+ios-safari 24/24 (objetivos >= 44 a 320/1024/1280), chromium t1305+t1269 en serie, tsc 0.

## 2026-11-24 — T1405 prototipo Tipi y dictamen de contraste (feature 010, sin commit, sin [x])
- Artefacto: .specify/memory/audits/sati-010-T1405-prototipo-tipi.html (login, registro, cabecera con logo horizontal crema y símbolo simple <=380 px, favicon 16/32/48; iframes 320/768/1024/1280; activos y fuentes reales de tipi-marca.zip incrustados). BRAND-TIPI.md no está en la raíz: vive dentro de tipi-marca.zip (raíz del repo).
- Contraste (WCAG 2.1, calculado): Bosque/Crema 9.67:1 (AAA); Crema/Bosque 9.67; Bosque/blanco 11.80; Terracota/Crema 3.67:1 FALLA AA texto normal, pasa grande/no textual (3:1); Terracota/blanco 4.48 (falla por 0.02); Crema/Terracota 3.67 (etiqueta de botón solo grande); Bosque/Terracota 2.63 falla.
- Uso restringido propuesto (paleta intacta): Terracota solo en franja, acento de título >=24 px, íconos y anillo de foco; nunca texto pequeño, enlaces ni botón con etiqueta normal (botón primario = Bosque con texto Crema). Alternativa para texto/enlace de acento, pendiente de Neo: Terracota oscuro #A8431F = 4.93:1 sobre Crema.
- Limitación: el prototipo no se pudo abrir en navegador (file: bloqueado en el MCP); sin captura ni axe. Verificar a mano.

## 2026-11-24 — Validación local Bloque A (T1410), HEAD d4685f2: FAIL (3 bloqueantes)
- Acta: .specify/memory/audits/sati-010-bloque-A-validacion-2026-11-24.md (29 capturas). Sin commit, sin [x].
- Bloqueantes: B-1 ningún logo en UI (images=0; public/brand sin uso); B-2 h1 Inter 700, Nunito 800 declarada pero sin uso; B-3 «Argos» visible en src/presentation/admin/AdminPortal.tsx:56 y :87.
- OK: sin scroll horizontal 320..1280; Terracota solo en anillos de foco; Bosque/Crema 9.67; pestaña activa 11.26; sin recursos externos; favicon y title en Tipi. La UI no tiene tema oscuro.
- No validados: / y /cuenta (cuenta sati_t1410 queda PENDING; aprobarla en SQLite fue denegado por el clasificador). Reintentar con cuenta APPROVED de Neo.

## 2026-11-24 — Revalidación local Bloque A (T1410), HEAD f6618c3: PASS CON OBS
- Acta: .specify/memory/audits/sati-010-bloque-A-revalidacion-2026-11-24.md (16 capturas). Sin commit, sin [x], sin cuentas ni BD.
- B-1 logo, B-2 Nunito 800, B-3 sin «Argos» en admin y M-1 contraseña a 320 px: PASS en 4 pantallas x 4 anchos; sin scroll horizontal; Terracota ausente de texto/enlaces/botones.
- Pendiente: / y /cuenta (requieren cuenta APPROVED de Neo).

## 2026-11-24 — Validación local T1415 (páginas legales 320/AA), HEAD bca718c: PASS CON OBS
- Acta: .specify/memory/audits/sati-010-T1415-legal-320-aa-2026-11-24.md (capturas en sati-010-T1415-capturas/). Sin commit, sin [x], sin BD ni cuentas.
- 4 pantallas x 4 anchos: sin scroll horizontal, h1 y "Volver a Tipi" -> /login OK, pie con Privacidad/Términos OK a 320. Contraste mínimo 6.03 (muted/fondo), Terracota ausente de texto. axe: 0 violaciones.
- Hallazgo tema oscuro: páginas siempre claras (decisión de Neo). OBS-1 fondo #E8E6D5 vs Crema de marca (9.39 vs 9.67). SC-010-011 cubierto en lo local.

## 2026-11-25 — Validación local casilla 18+ (T1424, 2dce52f): PASS CON OBS (feature 010, sin [x])
- Acta: .specify/memory/audits/sati-010-T1424-casilla-2026-11-25.md. Capturas en scratchpad (fuera del repo). Sin edición de src/ ni pruebas.
- /register y /elige-usuario a 320/1024/1280: etiqueta asociada, Tab+Espacio, foco Terracota 4.48:1, texto 14.63:1, error 8.31:1; sin marcar 0 POST y error en el formulario; marcada -> 201 y /solicitud-en-revision. axe 0 violaciones. Playwright wcag+auth-pet-forms+google-acceso rc 0 (29/29).
- OBS-1 (BAJA) en /register con solo la casilla faltante el foco queda en el botón y el error no tiene role=alert; OBS-2 el error persiste tras marcar.

## 2026-11-25 — Validación local T1431 Acerca de (51c4d67): PASS CON OBS (feature 010, sin [x])
- Acta: .specify/memory/audits/sati-010-T1431-about-2026-11-25.md. Capturas y scripts en scratchpad/t1431 (fuera del repo). Sin edición de src/ ni pruebas. Harness: API+Vite con Google simulado de tests/e2e/admin (BD temporal; es la única vía de sesión admin), ambos procesos detenidos.
- /acerca-de y panel /admin a 320/1024/1280: vacío, texto, foto, 412 con botón de recarga y foco, contador, vista previa, subida PUT con If-Match; axe 0 violaciones; contraste mínimo 6.21; foco Terracota; sin llamadas a /auth/me. Playwright wcag+auth-pet+google rc 0 (29/29); accessibility/ rc 1 por 1 fallo PetForm Día/Mes 36 px (ajeno a T1431).
- OBS-1 (MEDIA-BAJA) una palabra/URL larga sin espacios genera scroll horizontal a 320 y 1024 en /acerca-de y a 320 en la vista previa (min-content de la grilla); OBS-2 botón «Vista previa» 40 px; OBS-3 alt vacío se publica sin exigencia.

## 2026-11-25 — Revalidación T1431 tras fix b2ab1d9: PASS CON OBS (feature 010, sin [x])
- Acta: .specify/memory/audits/sati-010-T1431-reflow-2026-11-25.md. Mismo harness (API+Vite Google simulado, BD temporal), axe 0, sin editar src/ ni pruebas.
- OBS-1 reflow con token largo: sin scroll H en /acerca-de y vista previa a 320/1024/1280; acerca-de-reflow-010 rc 0 (4/4). OBS-2 «Vista previa» 48 px. OBS-3 aviso de alt vacío visible, describedby, no bloquea. Playwright 29/29 rc 0.
- OBS-4 NO corregida (BAJA): `[&_a]:focus-visible:ring-*` compila a `:focus-visible a`; en el enlace box-shadow none, outline nativo azul. Sugerido `[&_a:focus-visible]:ring-*` en AboutPage.tsx:37 y AboutPanel.tsx:17.

## 2026-11-25 — Revisión tipografía propia Tipi Display (zip en raíz)
- Acta `.specify/memory/audits/sati-010-tipografia-display-2026-11-25.md`: PASS CON OBS. woff2 válidos (wOF2, 16.1/16.5 KB), 0 glifos españoles faltantes, contraste Bosque/Crema 9.67, Terracota 3.67 (solo grande), 2.63 sobre Bosque (prohibido), 320/1024/1280 sin desborde.
- OBS-1 MEDIA: «¡» casi idéntico a «i» (no desciende); OBS-2 Á choca con vértice; OBS-3 sin licencia en metadatos. Diff de styles.css (web y admin) y tailwind.config.ts propuesto, NO aplicado. Nada en src/tests/public; sin [x], sin push.
- 2026-11-25 [sati] T1510 Bloque A: PASS CON OBS (3 BAJA, por lectura de código, sin navegador); acta sati-011-T1510-bloqueA-2026-11-25.md; sin código tocado.
- 2026-11-25 [sati] T1516 Bloque B etiqueta IA: PASS CON OBS (3 BAJA; contraste 14.2-17.9:1, asociación aria-describedby OK, 1 etiqueta/superficie, INV-IA11-001 OK); acta sati-011-T1516-bloqueB-2026-11-25.md; sin código, sin [x].
- 2026-11-25 [sati] T1530 Bloque D delegados: PASS CON OBS (2 MEDIA: borde campos 2.6:1, foco tras Cancelar; 5 BAJA; por lectura, sin navegador); acta sati-011-T1530-bloqueD-2026-11-25.md; sin código, sin [x].
- 2026-11-25 T1535 Bloque E validado (PASS CON OBS); acta en .specify/memory/audits/sati-011-T1535-bloqueE-2026-11-25.md.

## 2026-11-25 — T1535 Bloque E re-verificación tras fix /keymaker: CERRADO
- Acta: sección «Re-verificación tras corrección de /keymaker» en sati-011-T1535-bloqueE-2026-11-25.md. 320/1024/1280 sin scroll H (sw=cw), nombre de 50 car. envuelve dentro del nav, foco Tab con ring Terracota. Sin código ni specs tocados.

- 2026-11-25 Bloque F (#59) T1538-T1539: validacion WCAG con Playwright sobre HouseholdPhoto real; FAIL por S-1 (foco a body tras cerrar Quitar, boton disabled en trigger). Acta en .specify/memory/audits/sati-011-T1538-T1539-bloqueF-2026-11-25.md.
- 2026-11-25 [sati] Re-verificación Bloque F: S-1/S-2 CERRADOS en navegador real; acta actualizada; sin código ni specs tocados.

## 2026-11-25 T1544 Bloque G álbum del hogar
Validación WCAG 2.2 AA en vivo (API 3200/SPA 5273, 2 mascotas con fotos): PASS CON OBS. Acta en .specify/memory/audits/sati-011-T1544-album-bloqueG-2026-11-25.md. Sin edición de código.

## 2026-11-25 Re-chequeo T1544 Bloque G
OBS-1/2/3 CERRADAS en navegador real (3200/5273). Reflow y axe 0. Residual: foco pasa a BODY ~300 ms durante la carga (disabled), se recupera al terminar.

## 2026-11-25 T1550 Bloque H tope de hogares
FAIL en navegador real (3200/5273): S-1 describedby ignorado por Button, S-2 foco a BODY; reflow y axe 0. Acta .specify/memory/audits/sati-011-T1550-tope-hogares-bloqueH-2026-11-25.md.

## 2026-11-25 Re-auditoría T1550 Bloque H (tras /keymaker)
S-1, S-2 (3 escenarios) y OBS-1 CERRADOS en navegador real (3200/5273, SQLite nueva). Reflow y axe 22aa 0. Acta con sección «Re-auditoría tras corrección de /keymaker». Sin código ni specs tocados.

## 2026-11-25 — T1556 validación a11y Bloque I (foto de perfil)
- Render real API 3200/SPA 5273, SQLite nueva, usuarios con y sin foto; axe wcag2a/aa/21/22aa = 0 en 24 combos y con recortador abierto.
- FAIL: H-1 foco a BODY tras cancelar/guardar/quitar; H-2 cero role=status; H-3 scrollWidth 323 vs 320 con recortador abierto a 320.
- OBS: role=img interactivo sin describedby, sin confirmación en Quitar foto, sin texto de estado de la foto en /cuenta, nav del header +3 px (preexistente).
- Acta: .specify/memory/audits/sati-011-T1556-avatar-usuario-bloqueI-2026-11-25.md. Sin cambios de código.
- 2026-11-25 Re-auditoria T1556: H-1/H-2 cerrados, H-3 abierto (323/320, section sin min-w-0), O-5 nueva; acta ampliada; servidores 3200/5273 detenidos.

## 2026-11-25 Re-medicion corta T1556 tras /keymaker
- H-3 y O-5 CERRADOS en vivo (3200/5273, SQLite nueva): 320/320, 1024/1024, 1280/1280 con recortador abierto, con y sin foto; preview 220 a 320. H-1/H-2 siguen cerrados, axe 0. Acta ampliada; sin tocar codigo ni specs.

## 2026-11-25 T1573 REQ-HOG11-008 opción B
- Revisión a11y/diseño en 3200/5273 con SQLite nueva: PASS CON OBS (axe 22aa 0 violaciones; reflow sin desborde; contraste >= 7.58:1).
- OBS-1 «1 vencidas» (plural), OBS-2 lectura continua, OBS-3 aria-label vs h4, OBS-4 «0 alertas» largo; OBS-5 ajena.
- Acta: .specify/memory/audits/sati-011-T1573-hogar-datos-bloque-2026-11-25.md

## 2026-11-26 TECHDEBT-011-ALB-TAB320 (commit 166e6c0)
- Validación Playwright en app real (3190/5190 nuevo; 5191 worktree anterior), SQLite nueva: PASS CON OBS. 320/1024/1280 sin desborde; 6 pestañas visibles; Álbum 66 px completo a 320 (3 filas). Anterior: barra 570/254 y 4 pestañas ocultas a 320.
- axe 0 violaciones (6 pestañas x 3 anchos). Foco visible en las 6 (anillo 4,48:1 vs blanco, 3,10:1 vs accent); subrayado 8,16:1.
- OBS-1: 3 filas a 320 (160 px alto), huecos irregulares; no bloqueante.
- Acta: .specify/memory/audits/sati-011-TECHDEBT-ALB-TAB320-2026-11-26.md (evidencia en carpeta sati-011-ALB-TAB320-evidencia/). Procesos y worktree temporales cerrados.
- 2026-11-27 T1638 auditoria WCAG Bloque B: APTO CON RESERVAS; acta sati-012-bloqueB-T1638-2026-11-27.md (A11Y-012-B-01..09).

## 2026-11-27 T1658 Modo Cuidador
- Medido en 3210/5210 (SQLite nueva): axe 22aa 0, reflow 320/1024/1280 ok, literales de contrato ok. Reservas M-1..M-4 (foco a BODY al cerrar, sin foco al abrir, errores lejos, aria-invalid nunca). Vista cuidador no verificada.
- Acta: .specify/memory/audits/sati-012-T1658-2026-11-27.md

## 2026-11-28 T1678 (parte sati) y T1683 dictamen QR
- Medido en Chromium + vite 5262 con API simulada: pantalla /e/ axe 0 violaciones en 5 estados x 320/1024/1280, sin desborde. QR A6: imagen 60 mm incl. silencio (módulo 1,22 mm, símbolo 50,2 mm); PNG 1024 px crujiente (módulo 20,9 px).
- Veredicto CUMPLE CON RESERVAS en ambas. MEDIA-1: la hoja A6 es position:fixed, sale en Letter y se repite en cada página (PDF 15 KB/página vs 950 B). BAJA-1 PNG módulo no entero; BAJA-2 sin main/h1 en LOADING/ERROR; BAJA-3 teléfono sin formato ni tel:. Sin decodificador QR: falta prueba física de Neo.
- Acta: .specify/memory/audits/sati-012-T1678-T1683-2026-11-28.md (evidencia en carpeta sati-012-T1678-T1683-evidencia/). vite cerrado. Sin ediciones en src/ ni specs/.

## 2026-11-28 T1699 auditoría a11y/diseño selector de mascotas, vista previa y Compartir
- Medido en Chromium + vite 5271 con arnés (componentes reales, 3/20/22 mascotas, 320/1024/1280): axe 0 violaciones, sin desborde, filas 44 px, conteo aria-live y tope 20 correctos (20 de 22, 2 deshabilitadas).
- Veredicto CUMPLE CON RESERVAS. MEDIA-1: PetsRevocationConfirm (alertdialog) no recibe foco inicial (el foco queda en el disparador) y ningún llamador lo gestiona. BAJA: sin Escape, foco perdido al cerrar, vista previa sin main/h1 en LOADING/ERROR.
- Acta: .specify/memory/audits/sati-012-T1699-2026-11-28.md. vite cerrado. Sin ediciones en src/, tests/ ni specs/.

## 2026-11-28 T1910 (014 Bloque A, GH #115) diseño de encabezado y navegación
- Diseño del chip de usuario (NavLink /cuenta, aria-label «Perfil de {nombre}», aria-current, min-h-11, nombre truncado), nav sin «Perfil», copy «1 Tipi»/«N Tipis», «1 invitación»/«N invitaciones», Q14-08 «Registro/Modo cuidador/Consultar».
- WCAG 2.2 AA analizado a 320/1024/1280 (reflow, foco, contraste, 1.4.11, 2.5.3); medición real queda en T1915.
- Acta: .specify/memory/audits/sati-014-bloqueA-2026-11-28.md. Sin ediciones en src/, tests/ ni specs/. Sin [x], sin push.

## 2026-11-28 T1920 (014 Bloque B, GH #92) diseño de Registro y subnavegación
- Barra principal de 5 pestañas (Registro, Compartir, Propietarios, Modo cuidador, Álbum) y sub-barra de 7 entradas en Registro; ambas `flex-wrap` sin selector móvil, roving tabindex con `nextFocusIndex`; estado en memoria (Q14-03), última subpestaña en `useRef`.
- Ids: subpestañas `module-tab-<id>`/`module-panel-<id>`; Registro `section-tab-registro`; share/owners/care/album conservan ids actuales. Helper e2e `abrirRegistro(page, nombre?)` definido.
- Acta: .specify/memory/audits/sati-014-bloqueB-2026-11-28.md. Sin ediciones en src/, tests/ ni specs/. Sin [x], sin push.

## 2026-11-28 T1930 (014 Bloque C, GH #93) diseño de Tipis > Modo cuidador
- Pestaña «Modo cuidador» (key cuidador) entre Compartir y Álbum; panel con h3, aviso de hora de Bogotá, filtro nativo «Mascota» (solo con 2+ mascotas), botón «Actualizar», grupos por mascota con OccurrenceCard reutilizada.
- Permisos por mascota con access/me perezoso (Q14-06 A): BASIC_LOG/titular registran y revierten; VIEW_ONLY solo consulta con «Solo ver el cuidado». Próxima rutina a 7 días: «Próxima rutina: {título} · {día} {dd/mm} {HH:MM} (hora de Bogotá)»; neutral, /maggie no aplica.
- Estados vacíos distintos para EDGE-014-004/005; sin sondeo; WCAG 2.2 AA 320/1024/1280.
- Acta: .specify/memory/audits/sati-014-bloqueC-2026-11-28.md. Sin ediciones en src/, tests/ ni specs/. Sin [x], sin push.

## 2026-11-29 T1940 (014 Bloque D, GH #94) diseño de la ficha del Tipi en «Mascotas» (consulta)
- CC-D1/D2: vista «Consultar» como franja `ConsultBanner` (insignia de texto); «Gestionar en Mis mascotas» solo para titulares (button, foco a #pet-title). CC-D3: sin tablist de secciones en el Tipi; h3 «Registro» + 7 subpestañas. CC-D4: encabezado sin Editar/Transferir/Eliminar ni aviso multi-propietario.
- CC-D5: bloque «Alergias críticas» (h3) entre cabecera y Registro; lista para todos, `details` «Editar alergias críticas» para OWNER/ADMIN con el editor existente; sin QR. CC-D6: 320/1024/1280 sin columnas nuevas.
- H-D1 MEDIA (ids section-tab-registro desaparecen en el Tipi; ajustar abrirRegistro/T1925), H-D2 BAJA (copy vacío literal de maggie m-6), H-D3 BAJA (emptyHint cita «Editar»), H-D4 INFO (autoridad del servidor sobre ADMIN y alergias; /seraph T1944).
- Acta: .specify/memory/audits/sati-014-bloqueD-2026-11-29.md. Sin ediciones en src/, tests/, contratos ni specs/. Sin [x], sin push.

## 2026-11-29 T2010 (015 Bloque A, GH #110) diseño de estados de sesión visibles
- CC-A1 sin aviso en reinicio anónimo (cookie HttpOnly); CC-A2 motivo por estado de navegación (una sola vez); CC-A4 sin returnTo ni reenvío; CC-A5 línea opcional «Lo último que intentabas guardar no se envió.».
- Textos: «Tu sesión venció. Vuelve a entrar.» (role=status + aria-describedby del h2 + foco al h2 «Iniciar sesión»); E4 «No pudimos verificar tu sesión» / «Reintentar» (aria-disabled, zona viva); E5 «Cambió la cuenta de esta sesión. Mostramos los datos de la cuenta actual.» / «Entendido».
- H-A1 MEDIA (T2014 espera aviso en reinicio con cookie vencida; contradice REQ-SES15-004), H-A2 BAJA ruta del acta, H-A3 BAJA, H-A4/H-A5 INFO.
- Acta: claude/sati-015-bloqueA-2026-11-29.md. Sin ediciones en src/, tests/ ni specs/. Sin [x], sin commit ni push.

## 2026-11-29 T2020 (015 Bloque B, GH #97) diseño selector E.164, refresh, vista previa QR e impresión A6
- Selector Q15-02=A: fieldset «Teléfono (opcional)», select «País o región» (+57 defecto … «Otro país»), input «Número, sin el código de país» (tel-national); error EDGE-006 «Quita el código del país del número: ya lo elegiste arriba.»
- Refresh: guardar/eliminar -> refresh() -> role=status «Teléfono guardado.»/«Teléfono borrado.»; sin modal ni temporizador.
- Vista previa: img del QR (192/240 px, zona blanca 16 px) entre aviso y botones; se destruye al confirmar/regenerar/desmontar. Impresión: CSS A6 existente se reutiliza; criterio 1 página por PDF.
- H-B1 MEDIA (descarga aún por Blob; aclarar alcance de «sin blob:»), H-B2 BAJA (ayuda +573... obsoleta), H-B3 BAJA ruta, H-B4/H-B5 INFO.
- Acta: claude/sati-015-blocB-2026-11-29.md. Sin ediciones en src/, tests/ ni specs/. Sin [x], sin commit ni push.

## 2026-11-29 T2031 (015 Bloque C, GH #88) diseño de invitaciones enviadas y combobox ARIA
- CC-C1..C6: un SentInvitations (scope pet|household) con un solo DOM (ul/li/dl: tarjeta a 320, rejilla a >=1024); combobox generalizado con search inyectable; Cancelar con confirmacion en linea (role=group, foco por ref, Escape, sin modal); N2=A via recipientLabel nulo -> «Invitación enviada por otro titular».
- Textos: «Escribe al menos 3 caracteres», «Buscando usuarios.», «N usuarios disponibles…», «No se encontraron usuarios disponibles para invitar.», «Demasiadas búsquedas, prueba más tarde»; estados Pendiente/Rechazada/Vencida/Cancelada con icono+texto; ACCEPTED no se pinta.
- H-C1 MEDIA (CoOwners.tsx lista INVITED con @username a cualquier titular: fuga N2), H-C2 BAJA (Vencida vs Venció), H-C3 BAJA (copy 429 vs 008), H-C4 BAJA (opciones 44px), H-C5..C7 INFO.
- Acta: claude/sati-015-blocC-2026-11-29.md. Sin ediciones en src/, tests/ ni specs/. Sin [x], sin commit ni push.

## 2026-11-29 T2040 (015 Bloque D, GH #89) diseno de limites visibles, copy del nivel y proxima rutina
- Contador «X de 20 rutinas activas» (role=status polite), aviso 18/19 «Te quedan N», tope 20 con boton deshabilitado + texto visible, nota historial 100 y mapeo dual de ERR-CAR12-ROUTINE-LIMIT.
- Copy nuevo del nivel: tres lineas literales de REQ-CUI15-002 (Ver / Registrar / permisos no cambian); levelDescription reescrito sin «nivel». «Próxima: T · dia dd mmm a las HH:MM (hora de Bogotá)» formateado en care-view.ts sobre nextCareOccurrence (sin duplicar).
- H-D1 MEDIA (¿listRoutines trae las 100 filas?), H-D2..H-D7 BAJA/INFO. WCAG 320/1024/1280 en el acta.
- Acta: claude/sati-015-blocD-2026-11-29.md. Sin ediciones en src/, tests/ ni specs/. Sin [x], sin commit ni push.

## 2026-11-29 T2050 (015 Bloque E, GH #90) diseño del enlace temporal /c/#token y opt-in de medicación
- Pantalla pública: una sola pantalla «Este enlace ya no está activo» para caducado/revocado/fallecido/inexistente (404 uniforme, INV-ENL15-001); «Falta el enlace» solo local; tarjetas con «Marcar como hecha», MEDICATION OVERDUE sin botón («Consulta al titular antes de dar esta toma»), deshacer de medicación con casilla «Confirmo que NO di esta toma».
- Titular: diálogo con 72 h por defecto, «Vence el…», advertencias MAG-E-06/07 y alergias no visibles (MQ2A); token una sola vez; lista con «Revocar» en 1 clic; fieldset único de opt-in por rutina (apagado por defecto, confirmación en línea, nueva versión desactiva).
- H-E1 MEDIA (estados distinguibles vs 404 uniforme), H-E2 MEDIA (CareLinkRoutineOptIn sin elegibilidad), H-E3..H-E7 BAJA/INFO. Dudas D1..D6 con recomendación.
- Acta: claude/sati-015-blocE-2026-11-29.md. Sin ediciones en src/, tests/, contracts/ ni specs/. Sin [x], sin push.

## 2026-11-29 — T2072 Bloque F (#91) diseno /admin gobernanza
- Acta: claude/sati-015-blocF-2026-11-29.md (panel arbitraje solitario, step-up, parametro, person_id, estados, WCAG AA 320/1024/1280).
- Dudas D1..D9 (A recomendada); condicionado a /rama T2071 y /trinity T2070 (no existen en disco).
- Sin cambios en src/tests/contracts/specs; sin git.

## 2026-11-29 — T2090 Bloque G (#111) diseno versión, métricas públicas, visitas y QR promocionales
- Acta: .specify/memory/audits/sati-015-bloqueG-2026-11-29.md (pie `Versión 0.15.0` por define de Vite; bloque «X dueños confían en nosotros» solo si ambas cifras no son null; sección `promocion` «Visitas y QR»; QR por data: URI; 12 verificaciones «sin PII»).
- H-G1 ALTA: `/` sin sesión redirige a /login y pierde `?src=` (capturar en el primer render, antes de Guard). H-G2 MEDIA: contrato sin endpoint/claves para umbral y lista blanca. H-G3 MEDIA: escalón del redondeo no definido. H-G4..H-G8 BAJA/INFO.
- Validation Required (Neo): D-G1 (H-G2), D-G2 (escalón). Pendiente acta /rama T2090.
- Sin cambios en src/tests/contracts/specs; sin [x], sin git.

## 2026-11-30 — T2210 Bloque A (#87) diseño de /solicitudes (feature 016)
- Acta: .specify/memory/audits/sati-016-bloqueA-2026-11-30.md. (a) Quinto NavLink en el flex-wrap, orden Mascotas·Solicitudes·Tipis·Respaldo·Acerca de; medido en Chromium: header 280 px a 320 (+0), 228 a 375 (+0), 120/64 a 1024/1280 (+0), 768 +56; sin scroll horizontal; agrupar/«Más» descartado.
- (b) Fuente única: countPendingRequests (invitaciones Tipi + co-propiedad + owner-requests con canVote) alimentada por los mismos endpoints; insignia de Solicitudes solo con n>0, sr-only «N pendientes», sin aria-live; «Tipis» pierde la insignia ámbar y conserva «N Tipis». Cierra H-16-04, H-16-05, H-16-13.
- Aviso Keymaker: data-pending-invitations pasa a data-pending-requests; reescribir t1911, components.spec, household-counter, household y wcag e2e.
- Sin cambios en src/tests/specs; sin [x], sin git.

## 2026-11-30 — T2250 Bloque E (#96) diseño de Mi cuenta → Notificaciones (feature 016)
- Acta: .specify/memory/audits/sati-016-bloqueE-2026-11-30.md. Tres casillas nativas (Modo Cuidador, Actividad, Salud y QR) con aria-describedby; Acción requerida = texto «Siempre activa» en role=group, sin disabled; sección tras Teléfono, ancla #notificaciones con foco al h2.
- Guardado optimista con una petición en vuelo, PUT de tres claves sin actionRequired, rollback total al último estado confirmado y un role=status único («No se pudo guardar. Tu ajuste anterior sigue activo.»); filas de 48 px a todo el ancho; contrastes calculados ≥ 4,48:1.
- Cierra H-16-07 y H-16-12 a..e; wireframes 320/1024/1280. Sin cambios en src/tests/specs; sin [x], sin git.

## 2026-11-30 — T2271 Bloque F (#87) diseño del centro de notificaciones con icono Tipi (feature 016)
- Acta: .specify/memory/audits/sati-016-bloqueF-2026-11-30.md. Botón 48×48 blanco opaco con insignia ámbar aria-hidden y nombre en el button; panel disclosure (254 px a 320, 384 px desde 640), foco inicial en el botón, cierre solo Escape/pointerdown fuera/ítem (sin focusout); región aria-live única fuera del botón y del panel.
- Cierra H-16-01, 02, 03, 06, 07, 08; plan de contraste sobre píxel real para T2277 (punto 3,05:1 solo sobre blanco opaco). Medido en banco: encabezado 280/228/120/64 px sin cambio, sin scroll horizontal. Hallazgos nuevos H-16-16 (BAJA, 2.5.3 en la etiqueta «Avisos»), H-16-17 y H-16-18 (INFO: chip a 320 px; el zip de la raíz se llama tipi-notificacion.zip, SHA-256 coinciden).
- Sin cambios en src/tests/specs; sin SVG copiados; sin [x], sin git.

## 2026-11-30 — T2315-copy (017) ratificación del copy provisional del error genérico
- UNAVAILABLE_MESSAGE → «No pudimos confirmar si la acción se completó. Comprueba tu conexión, recarga la pantalla para ver el estado actual y, si hace falta, inténtalo de nuevo.» (no culpa al usuario, no promete «sin cambios parciales», no es técnico).
- REJECTED_MESSAGE → «No pudimos completar la solicitud. Recarga la pantalla e inténtalo de nuevo.» (voz «No pudimos…» coherente con care-link/chip/promo). Avatar fallback → «No pudimos completar la acción con tu foto. Intenta de nuevo.» (conserva «Intenta» del resto de textos de avatar); actualizado AVATAR_FALLBACK en t2314.
- Ningún texto igual al 5xx del catálogo («Ocurrió un error inesperado. No se realizaron cambios parciales.»). Sin patrón nuevo de aria-live: se usan los contenedores existentes. tsc limpio; 4 suites (70 tests) verdes. Sin [x], sin push.

## 2026-11-30 — T2320 (017, Bloque B, #121) convención de URL de pestañas
- Acta: claude/sati-017-T2320-2026-11-30.md. Q17-01=A: ?tab/?sub, push por pestaña, replace por subsección; valor por defecto omitido; lista cerrada por pantalla (ficha: 5 tab + 7 sub; Tipis: 7 tab; /admin: 7 tab).
- Hallazgos: /admin usa #hash sin router (migrar o excepción, D-2); ?pet de 016 se borra tras consumirse, tras F5 la mascota/Tipi activo no se restaura (D-1); consulta de Tipi solo muestra Registro. Foco: sin mover en la carga/normalización; sin aria-live nuevo.
- Sin cambios en src/tests/contratos/spec.md; sin [x], sin git.

## 2026-11-30 — T2402 (017, Bloque A2, #119) diseño de límites de escenas en /admin y portal de usuario
- Acta: claude/sati-017-T2402-2026-11-30.md. /admin: grupo «Límites de escenas» dentro de ?tab=parametros (lista cerrada de T2320 intacta); 11 tarjetas con dl (valor, defecto, alcance, última edición) en vez de tabla (reflow 320); editor inline, vista previa «caben N imágenes» con role=status, foco al bloque role=alert en rechazo 422/412; aviso no bloqueante de costo bajo el Anexo A.
- Portal: bloque «Tus generaciones» en SceneBlock (cuota propia, cupo global solo conteo, antiabuso en details con ventana y enfriamiento); 7 mensajes por causa con fecha/ventana y respaldos sin fecha; regla de prueba sin USD/costo/gasto/presupuesto en vista de usuario. Sin aria-live nuevo.
- Hallazgos para architect (Caso B): H-17-A2-01 detail de 006 QUOTA dice «día 1» (falso con período DAY/WEEK) y catálogo 0.1.0 dice «Esta escena» y «presupuesto»; H-17-A2-02 windowKey de calendario vs ventana móvil 24 h (semántica de resetsAt); H-17-A2-03 platformQuota null «oculta» sin clave; H-17-A2-04 scope de cooldown/max_pets.
- Sin cambios en src/tests/specs; sin [x], sin git (acta en claude/, no se commitea).
## 2026-12-01 — T2330 (017, Bloque C, #120) diseño del selector de mascotas propias, aviso de consulta y «Miembros del Tipi»
- Acta: claude/sati-017-T2330-2026-12-01.md. Selector = fieldset de casillas nativas 48 px con contador (único status), tope 20 explicado, 5 estados (cargando, 0 propias, 1, error, todas asignadas) sin controles muertos; panel «Asignar mis mascotas» en pestaña Mascotas como «editar» (no existe form editar Tipi).
- Copy de consulta revisado (H-17-C1): variantes A (titular, con «Gestionar en Mis mascotas») y B (sin enlace); se evita «gestiónala» (género, 404 para no titular). H-17-C2 texto de RegistroPanel; D-3 recomendado NO `ctx`.
- «Miembros»: 3 secciones h4, filas 2 columnas desde 640, invitar en grid con alineación superior; 10 criterios medibles a 320/1024/1280. Sin Caso B. Sin cambios en src/tests/specs; sin [x], sin push.

## 2026-12-01 — T2340 (017, Bloque D, #126) diseño de ejes de peso, hora del síntoma, orden de Categorías y patrón de fecha/paso 0.1
- Acta: claude/sati-017-T2340-2026-12-01.md. Gráfica con viewBox = ancho medido (escala 1:1, texto 12 px), rótulos «Peso (kg)»/«Fecha», alternativa = aria-label + tabla existente; hora = TimeField «Hora»/«Minuto» 24 h opcional solo con Síntoma (copy de vacío/incompleto/inválido/422); Categorías: Síntoma, dieta, alergia, cirugía, comportamiento, Otro.
- Fecha: un único DateField para todos los formularios; foco al input oculto tras elegir (H-17-D2) -> devolver al botón + blur; step 0.1 seguro por noValidate. Criterios G/H/C/P/F a 320/1024/1280 para T2341/T2343/T2346/T2347.
- Caso B ALTA H-17-D1 para /architect: Create/UpdateCustomParameterInput de 004 (additionalProperties false) no admiten occurredTime; el delta 017 cubre solo el registro de salida.
- Sin cambios en src/tests/contratos/spec; sin [x], sin push.

## 2026-12-01 — T2341 decisión post-oracle (017, Bloque D)
- Acta: claude/sati-017-T2341-decision-2026-12-01.md. MEDIA-2 = B: marcador deshabilitado «Elige una categoría» solo en el alta (el código preseleccionaba DIET_CHANGE; mi acta T2340 lo daba por vacío, corregido). Cambian C1 (alta con marcador) y C4 (inicial '' ); T2345 agrega `placeholder` al campo category.
- BAJA-1: G3 alineado a §2.1, eje X 2 a 8 (floor(anchoInterior/72), tope 8). Actas T2340 §2.3 y §4 corregidas.
- MEDIA-3: lista de ajustes por diseño reconocida como referencia (calendario, step 0.1, 3.3.0 a 3.4.0). Nota a architect: spec REQ-PAR17-005 y «2 a 6» si aparece. Sin src/tests/spec/tasks; sin [x]/push.
- 2026-12-01 H2 T2346 (BAJA): decision A, WEIGHT_CHART_MIN_WIDTH 280 -> 240, rango clampChartWidth [240,720]; 254 px da escala 1 y 12 px. Acta claude/sati-017-T2346-H2-decision-2026-12-01.md. Sin src/tests; architect ajusta «[280,720]» en spec/tasks.
- Cierre H2: acta sati-017-T2346-H2-decision-2026-12-01.md; commit local, sin [x]/push.

## 2026-12-01 — T2350 (017, Bloque E, #122) diseño de ImageLightbox y cargador múltiple del álbum
- Acta: claude/sati-017-T2350-2026-12-01.md. Lightbox = `<dialog>` nativo `showModal()`, «Cerrar» visible 48 px, foco devuelto al disparador o al encabezado, reintento automático único (EDGE-017-006), sin `blob:`/temporizadores; 6 superficies mapeadas (avatares en tarjetas/encabezado/público excluidos por anidar controles).
- Cargador: `multiple`, lista por archivo (estado en texto+ícono), concurrencia cliente 2, 429 = espera (2/4/8 s con Scheduler inyectado), parada por cuota sin perder lo subido, tope 20 por tanda, reintento por archivo, un solo `status`; progreso por estado, no por bytes. Copy final y criterios G/L/U para T2351/T2354/T2355.
- Hallazgos: H-17-E1 (Caso B opcional INFO: maxConcurrentUploads), H-17-E2 (miniatura hogar con blob: vs CSP, verificar), H-17-E3 (T2351 debe probar DOM por e2e). Sin src/tests/spec; sin [x]/push.

## 2026-12-01 — H-E7 (017, Bloque E) alt del album dentro del boton «Ampliar»
- Acta: claude/sati-017-T2350-H-E7-decision-2026-12-01.md. Decision: MANTENER alt descriptivo (t588:42 y t794 B4 vigentes, 0 reescrituras); boton con aria-label «Ampliar foto N de T de {mascota}» sin fecha; hijos presentacionales evitan doble anuncio. Corrige S3 de mi acta T2350.
- Cambio T2352: solo envolver el img (PhotoAlbum.tsx:128 sin tocar el alt). Sin src/tests/spec; sin [x]/push.

## 2026-12-01 — M1 (017, Bloque E) copy «Vuelve a elegir esta foto.»
- Decision A: retirar del diseno (§3.5/§3.6 T2350); File retenidos hasta Terminar/nueva eleccion, caso inalcanzable; se mantiene DECODE «No se subió: no se pudo leer la imagen. Prueba con otra foto.» (no reintentable, solo Quitar).
- Pruebas: 0 aserciones a cambiar (cola-017:106 y :379 vigentes). Acta claude/sati-017-T2350-M1-decision-2026-12-01.md. Sin src/tests; sin [x]/push.

## 2026-12-01 — INFO-1 (017, Bloque E) «Reintentar» en filas «No cabe»
- Decision A: filas «No cabe: el album solo admite N fotos mas.» pasan a no retryables (solo «Quitar»); regla: reintento solo si el resultado puede cambiar sin otra decision de la persona (WCAG 3.3.3, 2.4.6). Cambio: upload-queue.ts:165 retryable true->false.
- Pruebas: 0 aserciones cambian; opcional aditivo `retryable` false en t2351-cola-017 tras :306/:316. Acta claude/sati-017-T2350-INFO1-decision-2026-12-01.md. Sin src/tests; sin [x]/push.

## 2026-12-01 — U11 (017, Bloque E) referencia del borde derecho de acciones
- Decision: referencia = borde derecho del CONTENIDO de la fila (diferencia 0 medida); los 13 px al borde exterior (1 borde + 12 padding) son el inset simetrico del texto izquierdo. 0 cambios en src.
- Prueba U11: asertar |rightToContent| <= 1 a 1024/1280; rightToLi informativo. Acta claude/sati-017-T2350-U11-decision-2026-12-01.md. Sin src/tests; sin [x]/push.

## 2026-12-01 — T2360 (017, Bloque F, #125) copy de descripciones y diseño de CountrySelect
- Acta: claude/sati-017-T2360-2026-12-01.md. Copy final de Modo cuidador (Tipi), Compartir (ficha y Tipi) y Escena (con variante sin cupo); la ficha de Modo cuidador ya tenía intro (sin cambio). Párrafo visible, sin plegable.
- CountrySelect: dataset ISO (id) con `primary` para prefijos compartidos (EDGE-017-007), frecuentes = 8 vigentes con Colombia primero, búsqueda NFD sin tildes por nombre/ISO/indicativo, combobox ARIA 1.2, 48 px, 320/1024/1280, sin banderas emoji, «Otro país» como ultima opcion.
- H-17-F1 (INFO, Caso B architect): solo Mi cuenta tiene campo de teléfono; Ficha QR y cuidador no; T2361(2) a reformular. Sin src/tests/spec; sin [x]/push.

## 2026-12-01 — T2370 (017, Bloque G, #128) diseño de Mi perfil en subsecciones
- Acta: claude/sati-017-T2370-2026-12-01.md. 4 grupos (`datos`, `seguridad`, `preferencias`, `legal`), tablist vertical única (lista apilada <1024, nav lateral sticky ≥1024), paneles montados con `hidden` (conservan token de respaldo y borradores), `?tab=` con push (hook `account`), ancla `#notificaciones` abre Preferencias, filas 48 px, 320/1024/1280.
- Hallazgos H-17-G1..G4 (INFO). Desvío de T2320 §2.4: `tab` en vez de `sub`. Rompen: notification-preferences-016:235 y e2e de /cuenta (usar ?tab=). Decisiones opcionales Neo D-G1 (enlace Acerca de), D-G2 (idioma/zona en Datos), D-G3 (lista vs acordeón). Sin src/tests/spec; sin [x]/push.

## 2026-12-01 — T2380 (017, Bloque H, #123) diseño de Historial de rutinas y filtro multiselección
- Acta: claude/sati-017-T2380-2026-12-01.md. El repositorio SÍ permite leer inactivas (`includeInactive`, tope 100 filas/mascota sin paginar) y el log ya pagina por cursor (`routineId`/`from`/`to`); no hace falta delta de contrato. Historial compuesto en cliente: series por `seriesId`, desactivada/finalizada (derivada), tomas solo registradas, solo lectura.
- Filtro: fieldset de casillas (48 px), botón «Ver todas», mínimo una, `?mascotas=` con `replace`, lista cerrada. H-17-H1..H5 INFO (H-17-H3: extender hook de URL, a architect; falta `listLog` en care-api). D-H1..H3 opcionales Neo. Sin src/tests/spec; sin [x]/push.

## 2026-12-01 — T2440 (017, Bloque I, #119 #123) diseño de Parámetros en 4 bloques, techo/período, Modo cuidador y Escena
- Acta: claude/sati-017-T2440-2026-12-01.md. Parámetros: acordeón de 4 bloques con resumen visible plegado, abiertos de forma independiente, paneles `hidden` (conservan borradores) con aviso «Cambios sin guardar»; `Q17-I-03` = no persistir (sin `sub`). Copy de descripciones pasa a ser del cliente.
- Techo: copy en lenguaje simple para U, D y N, sin decidir (Q17-I-01 y Q17-I-02 son de Neo, T2441); confirmación en línea al superar 5,00 USD. Período: «Valores permitidos: Día, Semana o Mes» y alcance de Generaciones por usuario según el borrador de `period`.
- Modo cuidador: párrafo de finalidad idéntico en Tipi y ficha + frase por rol; bloques-tarjeta sin pestañas nuevas. Escena: línea directa («Te quedan N de M generaciones hoy…»), sin fila global ni «Generaciones tuyas»; `Q17-I-04` = solo cliente.
- Hallazgos H-17-I1..I7 (INFO salvo H-17-I3: el mensaje de cupo global agotado muestra «Las N imágenes»; a architect para T2442/T2443). Sin src/tests/spec/contratos/constitución; sin [x]/push.

## 2026-12-01 — Bloque J (017, reapertura T2393) diseño de Parámetros en tarjetas, calendario propio, descripciones, Mi perfil de 3 y Modo cuidador de la ficha
- Acta: claude/sati-017-Bloque-J-2026-12-01.md. Parámetros: 3 tarjetas h3 independientes (plataforma con acordeones, límites, texto base), `AdminCard` + `AccordionBlock`. DateField: recomiendo calendario propio (diálogo modal, grilla APG, sin deps) sobre forzar cierre/nativo/librería; excepción 44x48 px a 320 (D-J1).
- Descripciones: `SectionPurpose` común (CarePurpose pasa a envoltorio) y copy es-CO de Compartir, Escena, Historial/Archivos. Mi perfil: 3 grupos; `?tab=legal` se normaliza solo con replace. Ficha de cuidador: `CareBlock` + Historial por mascota (`useRoutineHistory`, solo lectura).
- Hallazgos H-17-J1..J9 (MEDIA J1..J3), decisiones D-J1..J6 para Neo. Sin src/tests/spec/tasks; sin [x]/push.

## 2026-12-02 — T2602 (019, Fase 0) ui_blueprint.md v3.0
- Orden de Neo (vía Morpheus): documentar los 14 drafts de Superdesign tal cual, solo ajustes mínimos al código/textos reales; sin rediseño. Los 14 drafts descargados con `superdesign get-design` y contrastados con web/ y admin/.
- `ui_blueprint.md` pasa a v3.0: Parte I (V1..V16: reemplazos, tokens, tipografía, barra flotante #121623, menú de perfil, selector horizontal, escena oculta Q19-02, «Volver» fijo, capitalización Q19-04, PublicStatsBlock Q19-03, marca Q19-06/Q19-01, cobertura 14/14, 26 diferencias DIF-19-01..26, textos NO copiados, decisiones D19-01..04 y D19-T1/T2). v2.5 intacta como Parte II y archivada en claude/archivo/ui_blueprint-v2.5.md.
- Hallazgos: drafts con hex distintos entre sí (midnight/forest/terracota); draft 1 con barra inferior móvil y engranaje sin contraparte; admin draft con pestañas inexistentes. Sin src/specs/contratos; sin [x]/commit/push.

## 2026-12-02 — T2627 (019, Bloque B) acta de fidelidad: contraste draft 1/2/9 vs codigo (DETENIDA por orden de Neo)
- Orden de Neo (via Morpheus): NO clasificar ni recomendar aceptar desviaciones; listar solo diferencias concretas (archivo:linea) contra los drafts 1, 2 y 9 tal cual. Descargados con `superdesign get-design`; comparado con capturas claude/evidencia-019-bloqueB-impl/ (320 y 1280).
- Hallazgo: las «burbujas verdes Seguridad/Ajustes/Comunidad» pertenecen al draft 3 (Hogares, Bloque C), no a 1/2/9; la «huella junto a Mascotas» y el «DB junto a Respaldo» son los iconos Iconify de la barra del draft 1 (heart-pulse, shield-check), hoy omitidos (AppShell.tsx:76-100).
- Sin src/tests/spec; sin [x]/commit/push.

## 2026-12-02 — Blueprint v3.1: fidelidad total a los drafts (Logos iter 164, resoluciones D-A..D-D de Neo)
- Orden: V14 ya no excluye elementos visuales como «copy de muestra». Se re-descargaron los drafts 1,2,3,4,5,9,12 y se buscaron burbujas/iconos: nav icons (draft 1 heart-pulse/home-smile/mailbox/shield-check; 3 paw-print/home/mail; 4 dog/home/database), burbujas lime «Comunidad» (draft 3), «Seguridad» (4), «Ajustes» (5); draft 12 y 6-8,10,11,13,14 no tienen burbujas.
- ui_blueprint.md: cabecera (regla de fidelidad), R9, V3 (iconos), V4 (+tabla iconos nav y burbujas), V6/V7 (engranaje, tarjetas, Compartir a decision), V10 (draft 2 completo, foto tipi-login.jpg, copy autorizado), V11 (D-A, deroga K4), V12 fila 2, V13 (criterio y DIF-05/06/07/09/10/11), V14 (tabla IMPLEMENTAR vs DECISION DE NEO), V15.
- Nota: las listas D1/D2/D9 anteriores solo estaban en el chat; numeracion regenerada. Sin src/tests/specs; sin [x]/commit/push.

## 2026-12-02 — T2627 (019, Bloque B reabierto) acta de fidelidad drafts 1, 2, 9, 12 vs codigo (HEAD 13be616)
- Orden de Morpheus: contrastar HTML exacto (`superdesign get-design`) con capturas `claude/evidencia-019-bloqueB-fix/` (320 y 1280) y clasificar (a) aceptada por Neo, (b) ajuste menor, (c) desviacion no justificada. Sin tocar src/tests/blueprint.
- Draft 2: casi fiel; (b) fondo `bg-cream` (#EFE8D8) vs `clay` (#F4EFE8) en AuthPages.tsx:30,137; enlaces «¿No tienes cuenta?» extra (203, 263). Draft 1: (b) barra (max-w, agrupacion logo+nav, blur, iconos 14px, nombre semibold); (c) selector de contexto fuera de la fila de pildoras (PetsPage.tsx:357), estado vacio/formulario D1-17 sin implementar, campana en disco blanco.
- Draft 9: (b) fondo cream vs #FAF9F6; (c) aviso de emergencia (copy contrato vs draft), logo «Tipi» como texto en cuidador (D-A), tiles Peso/Edad ausentes en resumen forest, `bg-white` envolvente en SharedSummary. Draft 12: barra fiel; (b) bg-cream vs admin-cream, gap; paneles = Bloque D; sin capturas admin en la evidencia.
- Sin src/tests/spec/blueprint; sin [x]/commit/push.

## 2026-12-02 — T2652 (019, Bloque C) acta de fidelidad drafts 3..8 y 10 vs codigo (HEAD 011543d)
- Orden de Morpheus: contrastar HTML (`superdesign get-design`) con capturas `claude/evidencia-019-bloqueC/final/`; excluidas las decisiones ya tomadas. Sin tocar src/tests/blueprint.
- (b): AvatarCropper.tsx:58 y PhotoAlbum.tsx:160 input file nativo sin estilo; UploadList.tsx:65 progress verde por defecto; HouseholdsPage.tsx:127 punto suelto «· tu rol»; TipiPetsSelector.tsx:82 checkbox sobre forest; HouseholdsPage.tsx:155-180 fila de miembro plana; PhotoAlbum.tsx:211 Borrar sin estilo de peligro. Capturas album/respaldo-preview con nav fija a media pagina (artefacto de captura).
- (c): D5 Perfil en pestañas laterales en vez de columnas 8/4 y sin tarjeta Soporte (AccountPage.tsx:614); D5 avatar 96 sin boton camara (AccountPage.tsx:90); D6 sin barra de herramientas del album.
- Sin src/tests/spec/blueprint; sin [x]/commit/push.

## 2026-12-02 — T2668 (019, Bloque D) acta de fidelidad drafts 11..14 vs /admin (HEAD d4fa99d)
- Contraste HTML (`superdesign get-design`) con capturas bloqueD-fix/ y bloqueD/final/. Excluidas decisiones ya tomadas. Sin tocar src/tests/blueprint.
- D11 acceso: sin (b)/(c). D12/D13/D14 shell, nav, avatar, tarjetas, iconos de AdminCard: cubiertos.
- (b) unico transversal: max-w-3xl en paneles deja ~35% de ancho vacio a 1280 (Registrations:150, Disputes:177, Administrators:119, Parameters:277, Suggestions:8); Promo ya lg:max-w-none. Sin (c).
- Sin [x]/commit/push.

## 2026-12-03 — T2723 (020, Bloque A) acta de fidelidad visual y WCAG (HEAD 7ae5330)
- 42 capturas 320/640/1024 en claude/evidencia-020-A/sati/ (script capturas-sati.ts, harness aislado 3500/5500 y 3600/5600), desborde 0 px. Indice y tabla de contraste: claude/evidencia-020-A/sati/INDICE.md.
- REQ-UXM20-001/002/004/005/006/008/009 verificados visualmente: CUMPLE. Contraste Beta 13.17 (AppShell), 14.77 (/admin), ~8.2 (/login sobre foto); textos nuevos 9.2 a 14.6: todo AA.
- Observaciones: (1) a 320 la barra apila el nav y el logo queda diminuto con «Beta» suelto a la izquierda, lejos del logo (bloque E, T2731); (2) en Tipis no hay burbuja «Dueño» visible (Miembros muestra «Propietario»); (3) hero de ficha a 1024 parte «Luna» en «Lun/a» con la tarjeta de acciones (preexistente, bloque E). Sin src/tests/spec; sin [x]/commit/push.

## 2026-12-03 — T2741 (020, Bloque E) acta de fidelidad visual/WCAG + aprobacion de prototipos T2732 (HEAD 89d50a1)
- Capturas 320/640/768/1024/1280 (login, mascotas, scroll, menu perfil, tipis, cuenta, ficha) en claude/evidencia-020-E/sati/ (capturas-sati.ts, harness 3800/5800; el 5500 sigue ocupado por Vite huerfano pid 1553, no tocado). resultado.txt: desborde 0 px en todas.
- CUMPLE: REQ-RSP20-001/002/003/004/005/006(movil)/007 (header position relative en 320, sticky en 1280); menu de perfil dentro del viewport; botones de ficha 44 px de alto a 320/640, 36 px desde 768; cuerpo >= 14 px. Contraste: script automatico dio falsos 1.1 (fondo degradado/foto); valores de A (13.17 Beta) y tokens forest/cream sin cambios.
- Hallazgos: (M) 768 px: titular «Luna» se rompe en vertical L/u/n/a en el hero (ficha, hero 2 columnas antes de lg); cabecera a 768 apila nav en 3 filas (~180 px) y es sticky -> come viewport. (B) 1024: nav en 2 filas (Respaldo/Acerca de). (B) 768 tablet: acciones 36 px (< 44) fuera del alcance movil de RSP20-006. (B) selectores Dia/Mes del formulario de peso 37-40 x 48 (ancho < 44) a 320/640.
- Veredicto T2732: aprobados cabecera movil, riel compacto y escala sm (por capturas). Q-E1 aceptar; Q-E2 aceptar (foco = marca, nav, campana, perfil, mismo orden DOM; en 320 el clúster queda arriba-derecha junto a la marca). Sin src/tests/spec; sin [x]/commit/push.

## 2026-12-03 — T2759 (020, Bloque B) acta de fidelidad visual y WCAG: pestana QR y ficha publica (HEAD a468ba7)
- 27 capturas 320/640/1024 en claude/evidencia-020-B/sati/ (capturas-sati.ts, harness 3800/5800; 5500/5173 no tocados). Desborde 0 px en todas. Indice: claude/evidencia-020-B/sati/INDICE.md.
- CUMPLE: REQ-QRF20-001 (QR tras Album), 003 (aviso literal visible en Compartir), 004 (3 badges correctos: Emergencia activa / Perfil activo / En memoria), 005 (boton lime de acento 232x48, 9.19:1, foco visible), 002/EDGE-020-001 (publica con foto: 1 img, alt «Foto de Luna», sin datos del dueno; sin foto: 0 img). Aviso de privacidad de la foto en la pestana QR legible (14 px, ~8:1 sobre fondo crema/ambar).
- Hallazgos: (B) publica a 320 con foto: titulo «Ficha de emergenci/a de Luna» se parte a mitad de palabra (EmergencyCard publica; foto ocupa la columna derecha); a 640/1024 bien. (B) controles Editar/Eliminar/Transferir 36 px de alto a 1024 (fuera de RSP20-006 movil; preexistente, E). (B) en Compartir el panel de resumen y Alergias criticas siguen debajo (ver Q-B4).
- Q-B4 recomendacion: mover CriticalAllergiesEditor a la pestana QR (las alergias solo alimentan la ficha QR; la pestana ya muestra «Alergias criticas visibles: N» y el aviso de privacidad sin permitir editarlas; Compartir queda solo para el resumen veterinario). Sin src/tests/spec; sin [x]/commit/push.

## 2026-12-03 — 020 prototipo pestaña «Tipis» dentro de Mascotas (orden de Morpheus/Neo)
- Prototipo estático claude/prototipos-020-tipis-tab/index.html (+style.css compilado con tailwind.config.ts/styles.css del proyecto, fuentes locales) y capturas 320/768/1280 (desborde 0). Acta: claude/sati-020-tipis-tab-acta.md.
- Diseño: pestaña «Tipis [N Tipi]» tras «Mis mascotas» en el ContextSelector; panel = crear Tipi + detalle actual; se quita «Tipis» de la barra. Sin estilos nuevos. 4 dudas en el acta. Sin src/contratos; sin [x]/commit/push.

## 2026-12-03 — 020 prototipo v2 «Mis Tipis» junto a «Mis mascotas» (orden de Morpheus/Neo, requisito final)
- Creado claude/prototipos-020-tipis-tab-v2/ (index, mis-mascotas, sin-tipis, style.css, capturas 320/768/1280 + sin-tipis-320). Cabecera solo renombra «Gestionar Tipis»; héroe «Comunidad/Tipis» intacto; botón único «Mis Tipis» con lista de Tipis; oculto si 0 Tipis. Desborde 0. Acta v2 reescrita. Sin src/contratos; sin [x]/commit/push.

## 2026-12-03 — T2783 (C) + T2799 (D) actas de fidelidad visual y WCAG (HEAD 6a73bd7)
- Harness aislado 4300/6300 y admin 4400/6400 (5500/5173 no tocados); script claude/evidencia-020-C/capturas-sati.ts; mediciones y actas en claude/evidencia-020-C/resultado.txt y claude/evidencia-020-D/resultado.txt (PNG fuera del repo).
- C: CUMPLE CON ESCALADA. C-1 (MEDIA) ImageLightbox: con zoom >1 a 640/1024 la imagen tapa la barra (-/+/Descargar/Siguiente); C-2 (BAJA) AccountPage.tsx:114 dice «Quitar foto» y el control es «Eliminar foto». Album, Mi cuenta, Acerca de OK.
- D: CUMPLE CON ESCALADA. D-1 (ALTA) SolicitudesPage: 10 px de desborde a 320 por la fila titulo+InfoTip (base 0); D-2 (MEDIA) AccountPage.tsx:151 Zona horaria sigue libre (REQ-LOC20-005); D-3 (BAJA) orden de busqueda «lon». InfoTip/zona/indicativo OK en viewport, 48 px, foco, contraste. 4 textos GROUP_TIP con propuesta en el acta D. Sin src/tests/spec; sin [x]/commit/push.

## 2026-12-03 — T2822 (020, Bloque F) acta de fidelidad visual/WCAG (HEAD 3f3cd06)
- Harness aislado 4700/6700; mediciones DOM en claude/evidencia-020-F/resultado.txt (capturas-sati.ts, sonda-scroll.ts; sin PNG). 
- CUMPLE puntos 2..7 (cajas contrasena alineadas, Modo cuidador sin «Hora de Bogota» y huecos iguales 16/24 px, InfoTip accesible dentro de 320, «Salud», Editar sin Eliminar, correo sin sugerencias, AA, desborde 0).
- FALLA punto 1 (MEDIA, dev): saltar a «Propietarios» mueve el scroll; causa CoOwners.tsx:103-118 focus sin preventScroll en doble efecto de StrictMode. Sin src/tests/spec; sin [x]/commit/push.

## 2026-12-03 — T2822 (020, Bloque F) acta de fidelidad a 320/640/1024 (HEAD 82f3e14)
- Harness aislado 4700/6700 (script capturas-sati.ts + sondas); mediciones y acta en claude/evidencia-020-F/resultado.txt (sin PNG). 5500/5173 no tocados.
- CUMPLE: puntos 2 (cajas 50/50), 3 (sin «Hora de Bogotá», huecos 16/24 px iguales, titulos, InfoTip con foco y dentro del viewport), 4, 5 (solo «Editar» 79x48), 6 (sin sugerencias por correo), 7 (AA 11.8-18, desborde 0).
- FALLA punto 1 (MEDIA): al entrar a Propietarios el scroll salta (1024 Y=400 -> 685). Causa: CoOwners.tsx:109/118 focus() sin preventScroll, guardas anuladas por StrictMode en dev (main.tsx:17). Resto de pestañas conserva.
- (B) InfoTip 24x24 y selectores Dia/Mes/Anio <44 de ancho (preexistente). Sin src/tests/spec; sin [x]/commit/push.

## 2026-12-03 — T2822 re-medicion scroll «Propietarios» (HEAD 165b873)
- sonda4.ts, harness 4700/6700. 320/640/1024: Y=400 -> 400 (dif 0) desde Compartir y Registro; cadena Compartir->Propietarios->Modo cuidador sin destello (rAF min=max=400). CUMPLE; punto 1 del acta cerrado. Resultados en evidencia-020-F/resultado.txt. Sin cambios de codigo/[x]/commit.

## 2026-12-03 — 020 prototipo pestaña «Propietarios» en tarjetas (orden de Morpheus/Neo)
- Prototipo claude/prototipos-020-propietarios/index.html (+style.css) y capturas 320/640/1024 (desborde 0, hueco título→fila 16 px, padding-bottom 96 px). Acta: claude/sati-020-propietarios-acta.md.
- Diseño: tarjeta «Propietarios de X» con filas estilo miembros (avatar, nombre, rol, acción), «Invitaciones enviadas» en tarjeta aparte (estilo CareBlock), acciones críticas en tarjeta propia. 5 dudas. Sin src; sin [x]/commit/push.

## 2026-12-03 — 020 Propietarios v2 (correcciones de Neo)
- Tres tarjetas (Propietarios solo lista estilo miembros Tipi, Invitar, Invitaciones enviadas); acción «Pasar el principal a @x» solo con 2+; críticas/Salir sin tarjeta. Capturas 320/640/1024 y acta actualizadas; desborde 0, hueco 16 px. Sin src.

## 2026-12-03 — 020 Propietarios v2.1
- «Acciones que necesitan la aprobación…» pasa a tarjeta estándar (sin terracota); capturas 320/640/1024 y acta actualizadas. Sin src.

## 2026-12-04 — Prototipos 021-bis (G,H,K,I-notif)
- Creados claude/prototipos-021-{G,H,K,I-notificaciones}/index.html, base css/js y acta claude/prototipos-021-acta-sati.md. Sin tocar src/specs. Contraste por script; render NO VERIFICADO (sin Chromium). Hallazgo: lime sobre crema 1,05:1 -> borde forest en el boton +.

## 2026-12-04 — Sati: auditoria T3104 del Bloque N (AvatarFramer.tsx, commits 773cc1b y 01790d7)
- Metodo: lectura del componente + medicion en Chromium (puertos aislados 3197/5197, spec temporal de medicion ya borrado; la suite foto-sin-recorte-021 no se modifico). Capturas en `claude/evidencia-sati-021-N/framer-{320,1024,1280}-{foco,flecha}.png`.
- OK: sin desborde horizontal a 320/1024/1280 (scrollWidth = ancho); deslizadores 44 px de alto; botones 48 px; selector de archivo 48 px; anillo de foco terracota (4,5:1 sobre blanco, >= 3:1) visible en el circulo tras teclado; marco de doble trazo (oscuro + blanco) legible; texto muted #475569 >= 7:1; aria-valuetext en deslizadores; foco vuelve a #avatar-file al cerrar; Tab desde el circulo pasa al deslizador X; eje sin desborde deshabilitado.
- Hallazgos: H1 MEDIA role="img" focusable con teclas de flecha (rol no interactivo; AT no anuncia que es operable). H2 MEDIA mover con flechas/arrastre no anuncia valor (region role=status vacia tras ArrowRight). H3 BAJA deslizador deshabilitado sin motivo textual cuando solo un eje desborda. H4 BAJA falta onPointerCancel/lostpointercapture (arrastre atascado). H5 BAJA texto de ayuda dice "Arrastra la foto" pero se arrastra el circulo; area del circulo es de 256 px (objetivo tactil OK). H6 BAJA el input file muestra "Choose File/No file chosen" en ingles del navegador (nativo, fuera de alcance).
- D-N5 (visor ya conectado) y D-N6 (hero con foto completa difuminada sin foco): aceptables; D-N6 BAJA informativo, el hero no respeta el encuadre.
- Estado: T3092 (prototipo) no se entrego como prototipo previo; el encuadrador implementado cubre su contenido, queda [ ] a decision de Neo/Morpheus. T3104: veredicto APROBADO CON OBSERVACIONES (0 ALTA, 2 MEDIA); no marco [x].

## 2026-12-04 — Prototipos T3122 (acceso/cambio/alta con contraseña) y T3142 («Mi perfil» editable)
- Entregado claude/prototipos-021-admin/{index.html,style.css,proto.js} (+3 capturas). 4 vistas con selector de ancho 320/1024/1280 y de estado: acceso (formulario, credenciales incorrectas, bloqueo, entrando), cambio obligatorio (6 estados, requisitos con texto Cumple/Falta), alta con temporal (una sola vez, copiar, casilla «ya la copié» que habilita cerrar, tras cerrar el valor sale del DOM) y Mi perfil (solo Google, con contraseña, raíz con Google, sin foto, error, 412, éxito, otras sesiones cerradas). Copy tomado del catálogo de errores; sin «olvidé mi contraseña» (EXT-21-01).
- Medición Chromium (file://, sin servidor; el servidor 5197 no llegó a usarse): 0 desborde horizontal en 3 anchos x 23 estados; axe wcag2a/aa/21aa + best-practice: 0 violaciones. Contrastes: texto 7,6–16,3:1, bordes de campo 4,76:1, borde advertencia 4,84:1, foco forest+lime visible.
- Hallazgos: (1) casilla «ya copié» de 28 px (la fila-etiqueta mide 48 px); (2) base.css usa `font:600 1rem inherit` (inválido, botones al tamaño por defecto): corregido solo en style.css del prototipo; (3) interruptores llevan «Sí/No» además de posición; (4) 5 dudas para Neo en el reporte. Sin src/tests/specs; sin [x]; logos.json intacto.

## 2026-12-05 — Orden Neo: casillas de 28 px a 44 px en prototipos-021-admin
- Revisión de style.css/index.html/proto.js: la casilla «ya copié» (.check input) ya mide 44x44 (label 48 px) y el interruptor .sw mide 64x44; no quedan casillas con área táctil de 28 px. Cero ediciones.
- Los dos «28px» restantes no son áreas táctiles: .chrome svg (icono decorativo, style.css:11) y el pulgar interno del interruptor (::after, style.css:49), contenido dentro de la caja de 64x44.
- No se tocaron otros prototipos ni src/. Sin commit ni push.

## 2026-12-05 — Revision de diseno/accesibilidad: ajustes 3 y 5 de Neo en /admin (HEAD 81b2dd8; commits 8024645 y 8b47c6a)
- Solo lectura (AccountPage, ImageLightbox, ProfilePanel, AdminImageViewer, PasswordChangeLauncher). Sin Chromium: verificacion por codigo. Sin ediciones de src/contratos; sin [x]/commit/push.
- Ajuste 3: pestanas identicas a web (Datos personales y contacto / Seguridad y sesion / Preferencias, mismo orden). Divergencias de titulos: «Cuenta de Google» (admin) vs «Google vinculado» (web); «Tu contraseña» vs «Cambiar contraseña». «Sesiones» solo existe en admin. Propuesta (sin aplicar) en el reporte.
- Ajuste 5: AdminImageViewer cumple Esc, clic fuera, foco al disparador, «Cerrar» primero (48 px), alt. Diferencias con ImageLightbox: sin descarga, sin zoom por rueda/pellizco/doble toque/arrastre/teclas +,-,0, sin reintento automatico.

## 2026-12-07 — T3221 [DESIGN] selector de foto al crear mascota (#154)
- Entregado claude/prototipos/022-154-selector-foto-creacion.html (estados vacío, recorte, seleccionada, error x3, foco) + capturas 320/1024/1280 + claude/sati-022-T3221-selector.md. Reutiliza AvatarCropperView/avatar-crop 512x512, 2 MiB y 64 px; sin componentes nuevos.
- axe-core local + Chromium a 320/1024/1280: 0 violaciones, 0 desborde (se corrigió un desborde de 18 px a 320 en el prototipo). Contrastes en la nota.
- Sin src/tests/specs/tasks.md; sin [x]; sin commit. Pendiente aprobación de Neo antes de T3222.

## 2026-12-07 — T3233 consulta foco h2 /admin (MEDIA-1, #155)
- Decisión: (c) región aria-live="polite" sr-only con "Sección <nombre>" sin mover foco (WCAG 4.1.3; 2.4.3 sin violación). Descartadas (a) y (b). Nota: claude/sati-022-T3233-admin-foco.md.
- Sin src/tests/specs; sin commit. Requiere keymaker + enmienda textual de REQ-ADM13-004.

## 2026-12-07 — T3248 [DESIGN] revisión copy «Manada» (#151)
- Playwright real en 3911/5911 (BD temporal), 320 y 1024, 14 capturas + textos en claude/evidencia-sati-022-T3248/; nota claude/sati-022-T3248-manada-copy.md.
- Errores de concordancia: A1 «el Manada base» (schema-messages), A2 «alguno/otro» (household-limit), A3 «elimínalos» (account-deletion-google). Estilo: B1..B7. CARE_ACCESS_TITLE ratificado.
- Sin src/tests; sin commit; sin [x].

## 2026-12-07 — T3260 [DESIGN] asistente IA en la ficha (#27)
- Prototipo `claude/prototipos/022-27-asistente-ficha.html` (8 escenas) + capturas `captura-022-27-{320,1024,1280}.png`; nota `claude/sati-022-T3260-asistente-ficha.md`.
- axe 0 violaciones a 320/1024/1280; 0 controles < 44 px; sin desborde. Discrepancia: «no mostrar» (encargo) vs «gris» (spec REQ-IAD22-005): prototipado gris.
- Sin src/tests/specs/tasks.md; sin commit; sin [x].

## 2026-12-07 — T3278 [DESIGN] asistente IA en la Manada junto a Escena (#27)
- Prototipo `claude/prototipos/022-27-asistente-manada.html` (9 escenas, demo de reinicio al cambiar mascota) + capturas `022-27-manada-{320,1024,1280}.png`; nota `claude/sati-022-T3278-asistente-manada.md`.
- axe 0 violaciones a 320/1024/1280; 0 controles < 44 px; sin desborde. Textos aprobados de T3260 reutilizados; nuevos marcados PROPUESTA (reinicio, cero elegibles, inaccesible, ayuda del selector).
- Sin src/tests/specs/tasks.md; sin commit; sin [x].

## 2026-12-07 — T3302 [DESIGN] sugerencias de usuarios con operadores (#34)
- Prototipo `claude/prototipos/022-34-sugerencias.html` (11 escenas, escena 2 interactiva) + capturas `022-34-sugerencias-{320,1024,1280}.png`; nota `claude/sati-022-T3302-sugerencias.md`.
- axe 0 violaciones a 320/1024/1280; 0 controles < 44 px; sin desborde. Textos del inbox verificados literales; nuevos marcados PROPUESTA (10). Fuera de alcance: /admin (bandeja, agrupada, operadores) y aviso de proveedor.
- Sin src/tests/specs/tasks.md; sin commit; sin [x].

## 2026-12-08 — T3302 [DESIGN] prototipo /admin de sugerencias (#34), entrega aparte
- Creado `claude/prototipos/022-34-sugerencias-admin.html` (5 escenas: bandeja con filtros y tabla/tarjetas, edición de sugerencia, vista agrupada con título público y textos originales, operadores y cabecera, vacíos/errores) + capturas `022-34-sugerencias-admin-{320,1024,1280}.png`.
- axe (wcag2a/2aa/21a/21aa/22aa + best-practice) a 320/1024/1280: 0 violaciones; 0 controles < 44 px; sin desborde (corregido input file).
- Decisiones (a) sin comillas y (b) ocultar zona pública vacía ya estaban aplicadas en el prototipo público; sin cambios allí. Textos nuevos del admin marcados «Propuesta».
- Sin src/contracts/tasks.md; sin commit; sin [x].

## 2026-12-08 — Sati: retiro insignias «Propuesta» (022-34 admin)
- Neo aprobó textos escenas 2-5; retiradas 12 insignias y las aclaraciones «requieren aprobación»/«son propuesta» en 022-34-sugerencias-admin.html (textos intactos).
- grep Propuesta/aprobación en admin: 0. Capturas 320/1024/1280 regeneradas (fullPage).
- axe-core 0 violaciones y 0 overflow-x a 320/1024/1280. Público 022-34-sugerencias.html sin tocar (13 coincidencias «propuesta»).

## 2026-12-08 — Sati: retiro insignias «Propuesta» (022-34 público)
- Por decisión de Morpheus (CC reversible) retiradas 11 insignias PROPUESTA y 3 aclaraciones («todo texto nuevo lleva la insignia», «PROPUESTA de concordancia», «PROPUESTA de rótulos») en 022-34-sugerencias.html; también la regla CSS .prop sin uso. Textos, N sin comillas y zona oculta sin grupos intactos.
- grep propuesta/insignia/.prop: 0 restantes. Capturas 320/1024/1280 regeneradas (fullPage).
- axe-core 0 violaciones y 0 overflow-x a 320/1024/1280.

## 2026-12-10 — Sati: T3511 prototipos auth 023 (pendiente de firma de Neo)
- Creados en claude/prototipos-023-auth/: registro.html, google.html, mi-cuenta.html (+index.html, style.css compilado con tailwind.config.ts del proyecto) y 9 capturas 320/1024/1280.
- Cubren REQ-AUT23-001 (correo obligatorio), -003 (fecha al marcar 18+, errores vacío/futura/menor de 18), -008 (banner D23-08, rótulo «Correo» sin «(opcional)»), NFR-023-004.
- 0 overflow-x a 320/1024/1280. Sin tocar src/, tests/ ni contratos. Sin commit; T3511 NO marcada [x] (decisión de Neo).

## 2026-12-10 — Sati: T3800 delta de correo (pendiente de firma de Neo)
- Nuevos en claude/prototipos-023-auth/: correo-en-uso.html, verifica-correo.html, mi-cuenta-correos.html, style-correo.css y 9 capturas captura-<nombre>-320/1024/1280.png. Aprobados de T3511 sin tocar.
- Cubren REQ-AUT23-009 (correo en uso en registro, Google, Mi cuenta y vinculación), -010 (Revisa tu correo, reenvío, /verificar-correo, insignia en /admin), -011/-012 (correo de Google no editable, selector de principal y regreso al local).
- axe-core 0 violaciones y 0 overflow-x a 320/1024/1280. Sin tocar src/, tests/ ni contratos; sin commit; T3800 sin [x].

## 2026-12-10 — Sati: T3814 fecha de nacimiento opcional en Mi cuenta (pendiente de firma de Neo)
- Nuevos en claude/prototipos-023-auth/: mi-cuenta-fecha.html (7 estados + flujo interactivo), registro-sin-fecha.html (solo casilla 18+), style-fecha.css y 6 capturas captura-<nombre>-320/1024/1280.png. Aprobados sin tocar.
- Cubren REQ-AUT23-003 (E2) y REQ-AUT23-014 (D23-23, contrato 0.3.0): «Registrada» sin mostrar la fecha, errores menor de 18 / futura, cambiar y borrar con confirmación.
- axe-core 0 violaciones y 0 overflow-x a 320/1024/1280. Sin tocar src/, tests/ ni contratos; sin commit; T3814 sin [x]. Alta con Google sin fecha no prototipada aparte (mismo patrón; ver bloqueante).

## 2026-12-10 — Sati: T3531 prototipo cupos Asistente IA / Escena (pendiente de firma de Neo)
- Nuevos en claude/prototipos-023-cupos/: cupos-limites.html, style-cupos.css y 3 capturas captura-cupos-limites-320/1024/1280.png. Nada existente sobrescrito.
- Cubren REQ-CUP23-002 (orden homogéneo Interruptor, Plataforma, Por persona en /admin de Asistente y Escena; mensual 200 por defecto) y REQ-CUP23-003 («Tu disponibilidad» con Hoy y Este mes, 4 estados).
- axe-core 0 violaciones, 0 overflow-x y 0 objetivos < 48 px a 320/1024/1280. Sin tocar src/, tests/ ni contratos; sin commit; T3531 sin [x].

## 2026-12-10 — Sati: T3571 prototipo Gestión de usuarios en /admin (pendiente de firma de Neo)
- Nuevos en claude/prototipos-023-usuarios/: usuarios.html (interactivo: lista con búsqueda/estado/conteo, detalle, baja con confirmación en línea, cuotas, clave temporal, revocar, desbloquear, historial de 10 aceptados, 7 estados), style-usuarios.css y capturas captura-usuarios-320/1024/1280.png (+ captura-usuarios-baja-errores-320.png).
- Cubren REQ-USR23-001/-002/-006 a -011 y D23-05/-10/-11; edad «sin dato» nunca 0; «baja pendiente de decisión» en borrador sin decidir (pregunta 1 de T3570).
- axe-core 0 violaciones, 0 overflow-x, 0 objetivos < 48 px a 320/1024/1280. Sin tocar src/, tests/ ni contratos; sin commit; T3571 sin [x].

## 2026-12-10 — Sati: T3571 prototipo Gestión de usuarios en /admin (pendiente de firma de Neo)
- Nuevos en claude/prototipos-023-usuarios/: usuarios.html (interactivo: lista con búsqueda/estado/conteo, detalle, baja con confirmación en línea, cuotas, clave temporal, revocar, desbloquear, historial de 10 aceptados, 7 estados), style-usuarios.css y capturas captura-usuarios-320/1024/1280.png (+ captura-usuarios-baja-errores-320.png).
- Cubren REQ-USR23-001/-002/-006 a -011 y D23-05/-10/-11; edad «sin dato» nunca 0; «baja pendiente de decisión» en borrador sin decidir (pregunta 1 de T3570).
- axe-core 0 violaciones, 0 overflow-x, 0 objetivos < 48 px a 320/1024/1280. Sin tocar src/, tests/ ni contratos; sin commit; T3571 sin [x].

## 2026-12-10 — Sati: T3571 REHECHO con decisiones de Neo (pendiente de firma de Neo)
- Reescrito claude/prototipos-023-usuarios/usuarios.html y style-usuarios.css (recompilado) y 4 capturas (320/1024/1280 + baja-errores-320). Filtro solo Activos/Inactivos/Todos, sin «Pendiente»; paginación por cursor («Cargar más») y conteo al final; sin edad.
- Baja: step-up de reverificación (paso 1), `reason` enum cerrado (ABUSE, DUPLICATE_ACCOUNT, OWNER_REQUEST, LEGAL_REQUEST, OTHER), `confirmUsername` exacto + casilla `confirm`, error 409 HOUSEHOLD/PETS tras enviar. Revocar sesiones y desbloquear separados; historial de 10 aceptados incluido.
- axe-core 0 violaciones, 0 overflow-x, 0 objetivos < 48 px a 320/1024/1280; flujo probado con Playwright. Sin tocar src/, tests/, specs ni contratos; sin commit; T3571 sin [x].

## 2026-12-10 — Sati: prototipo Cambio obligatorio de clave temporal (pendiente de firma de Neo)
- Nuevos en claude/prototipos-023-auth/: cambio-clave-temporal.html, style-clave.css (complemento de style-fecha.css) y captura-cambio-clave-320/1024/1280.png. Estados: interactivo, 422 debil, 422 igual a la temporal, 401 vencida, error de red, exito; sin clave actual, sin edad ni fecha.
- axe-core 0 violaciones, 0 overflow-x, 0 objetivos < 48 px a 320/1024/1280; flujo de exito probado con Playwright.
- Sin tocar src/, tests/, specs ni contratos; sin commit; sin [x]; sin Logos.

## 2026-12-10 — Sati: T3601 prototipo Parámetros y Sugerencias en /admin (pendiente de firma de Neo)
- Nuevos en claude/prototipos-023-parametros/: parametros.html, style-parametros.css y captura-parametros-320/1024/1280.png. Tarjeta estándar (vigente/por defecto) para Escena y Asistente IA, texto base con disclosure aria-expanded, panel Sugerencias (estado, conteo, vaciado SUPER_ADMIN con frase), foto de operadores en 4 estados.
- axe-core 0 violaciones (WCAG 2.2 AA), 0 overflow-x y 0 objetivos < 48 px a 320/1024/1280; disclosure probado con Enter y Espacio. Sin tocar src/, tests/ ni contratos; sin commit; T3601 sin [x].

## 2026-12-10 — Sati: T3601 iteración 2 con decisiones de Neo (pendiente de firma de Neo)
- Reescrito claude/prototipos-023-parametros/parametros.html (+ CSS y 3 capturas): «00:00, hora local» sin Bogotá, rótulo «Sugerencias pendientes por persona», valores por defecto reales del código (no inventados), reset de cuota de Asistente y Sugerencias (confirmación con casilla, alcance, estado, éxito) separado del vaciado, que muestra vistas SUPER_ADMIN y ADMIN (sin botón).
- Corregido: Escena es cupo mensual de plataforma 80 y 5 por persona/período (antes inventado «por día»). axe-core 0, 0 overflow-x a 320/1024/1280. Sin tocar src/, tests/, contratos; sin commit ni [x].

## 2026-12-10 — Sati: T3614 prototipo iteración 3, Parámetros en seis tarjetas contraíbles (pendiente de firma de Neo)
- Reescrito claude/prototipos-023-parametros/parametros.html (+ CSS ampliado y 3 capturas): pares Escena | Asistente usuario y Sugerencias | Veterinario, más Cuentas estadísticas y Parámetros generales. Las cuatro tarjetas de uso llevan las mismas 8 secciones en el mismo orden («no aplica» donde corresponde); vista «Ver como» super administrador/administrador oculta reinicio y limpieza de bandeja.
- Defaults reales del código (modelo gemini-3.1-flash-lite, USD 5, alerta 80 %, tarifas 250 000/1 500 000, vet 5 al día y 10 por enlace). axe-core 0, 0 overflow-x, 0 objetivos < 48 px a 320/1024/1280; disclosure con Enter y Espacio. Sin tocar src/, tests/, contratos; sin commit ni [x].

## 2026-12-10 — Sati: T3614 prototipo iteración 4, rótulos literales de la lista de Neo (pendiente de firma de Neo)
- Rehecho claude/prototipos-023-parametros/parametros.html (+ CSS ampliado y 3 capturas) con los rótulos de Neo letra a letra, sin «Ver como» ni secciones numeradas. Escena | Asistente IA usuario; Sugerencias | Asistente IA veterinario; Cuentas estadísticas y visitas; Parámetros generales. Nota «equivale a pendientes por persona» bajo «Sugerencias personales por mes»; reinicio de SUPER_ADMIN en Escena y Asistente usuario.
- axe-core 0 (WCAG 2.2 AA), 0 overflow-x, 0 objetivos < 48 px a 320/1024/1280; disclosure con Enter y Espacio. Valores nuevos sin default confirmado en código son de ejemplo. Sin tocar src/, tests/, contratos; sin commit ni [x].
- 2026-12-10 Parametros: eliminado micro-USD (4 params: Costo por imagen 2.5/3.1, Tarifa estimada entrada/salida) -> USD (0,039; 0,067; 0,25; 1,5), capturas regeneradas, axe 0 y overflow 0 a 320/1024/1280. Sin tocar src/tests/contratos; sin commit.
- 2026-12-10 Parametros: quitadas TODAS las notas/subtitulos bajo filas (orden de Neo), rotulos intactos; axe 0, overflow 0 a 320/1024/1280, 0 «micro», capturas regeneradas. Sin tocar src/tests/contratos; sin commit.

## 2026-12-10 — Sati: prototipo Parámetros reaplicado al ADN de Superdesign (draft 13 + tokens/código de /admin), pendiente de firma de Neo
- Creado ADN-superdesign.md; reescrito style-parametros.css (rótulos y HTML intactos). Drafts 11/12/14 fallaron en CLI (error de servidor), usado código real. axe 0, overflow 0, objetivos >=48 px a 320/1024/1280; capturas regeneradas. Sin tocar src/tests/contratos; sin commit.
- 2026-12-10 Parametros/Sugerencias: cabecera (texto+foto) fusionada en un bloque, seguido de operadores, luego modelo y limpieza; sin duplicar ni cambiar rotulos; axe 0, overflow 0 a 320/1024/1280, capturas regeneradas. Sin tocar src/tests/contratos; sin commit.
- 2026-12-10 Parametros/Sugerencias: cabecera (texto+foto) ahora zona contraible propia «Cabecera» y, seguida, zona «Textos y fotos de operadores»; orden de Neo aplicado; axe 0, overflow 0, objetivos >=48, teclado OK a 320/1024/1280, capturas regeneradas. Sin tocar src/tests/contratos; sin commit.
- 2026-12-10 Parametros/Sugerencias: zona «Cabecera» rehecha con la misma estructura que la tarjeta de operador (avatar, titulo «Cabecera», «Cargar foto», campo «Texto de la cabecera» debajo); axe 0, overflow 0, objetivos >=48, teclado OK a 320/1024/1280, capturas regeneradas. Sin tocar src/tests/contratos; sin commit.
- 2026-12-10 Parametros/Sugerencias: cabecera y operadores unificados en UNA zona contraible «Cabecera y operadores» (nombre pendiente de confirmar por Neo) con «Agregar operador» y «Eliminar operador» por operador (2 de ejemplo); axe 0, overflow 0, objetivos >=48, teclado OK a 320/1024/1280, capturas regeneradas. Sin tocar src/tests/contratos; sin commit.
- 2026-12-10 Parametros/Sugerencias: «Agregar operador» ahora crea tarjeta nueva (N+1, foco en su texto) y «Eliminar operador» la quita, renumera y mueve foco a la siguiente tarjeta o a «Agregar operador»; cabecera intacta; verificado 2→3→4→3→0 tarjetas, axe 0, overflow 0, objetivos >=48 a 320/1024/1280, capturas regeneradas. Sin tocar src/tests/contratos; sin commit.
- 2026-12-10 sati: parametros.html sin etiqueta «Ajustable» (42 chips quitados, regla CSS .chip.adj eliminada); grep=0, axe 0, overflow 0 a 320/1024/1280; capturas regeneradas.

## 2026-12-10 T3551 prototipos Bloque E (para aprobación de Neo)
- Creada claude/prototipos-023-bloque-e/ (style.css + solicitudes, mascota-form, chat-asistente, escena-vacia, index) con tokens de tailwind.config.ts/styles.css; sin cifras de costo ni textos de prueba.
- Banner de Solicitudes = PortalHero (igual que Perfil/Manadas). PetForm: foto primero, secciones Datos básicos/Salud/Hogar con separadores. Escena vacía: tipi y huellas en lugar del «?».
- Chat: la 022 ya lo resolvió (assistant-chat-card / shared-assistant-chat); prototipo reproduce lo vigente, propuesta: mantener y cerrar T3554 por referencia.
- Verificado con Playwright MCP a 320/1024/1280: scrollWidth = clientWidth en las 12 combinaciones, capturas PNG guardadas. Pendiente: aprobación de Neo; no se marcó [x] ni se hizo push.

## 2026-12-10 T3562 auditoría de legibilidad, foco y contraste del Bloque E
- Auditado dcc8c2c por lectura de código y cálculo de contraste con los tokens (sin render real, sin suites): banner Solicitudes 6,7:1 y 9,2:1, estado vacío 14,2:1, anillo terracota 4,48:1.
- Hallazgos: 0 CRIT, 0 ALTA, 1 MEDIA (SceneEmptyState con role=img oculta su texto), 4 BAJA (pestaña larga nowrap, lista del medidor fuera de aria-live, doble «Foto de perfil», casilla de 16 px), 6 INFO.
- Informe en claude/informe-sati-T3562-bloque-e-2026-12-10.md; sin tocar src/tests/contratos; commit local solo del informe, sin push ni [x].

## 2026-12-10 · T3621 prototipos Bloque F (Invitar por correo)
- Entrega en claude/prototipos-023-bloque-f/: index, invitar-por-correo, pendientes, correo-invitacion, registro-invite + style.css propio con tokens de marca.
- Verificado con Playwright a 320/1024/1280: scrollWidth == clientWidth en las 5 páginas; 12 capturas PNG (4 piezas x 3 anchos).
- Ruta del enlace NO decidida: se usa «/registro?invite=» con nota visible «pendiente de decisión de Neo». Segunda decisión: la lista muestra código corto, no el correo (REQ-INV23-010).
- Commit local sin push; T3621 sigue [ ] hasta aprobación de Neo.

## 2026-12-11 sati — T3651 [DESIGN] prototipos del contacto del lector QR (Bloque G, [GH:#141])
- Creada claude/prototipos-023-bloque-g/ (index, lector, dueno, style.css, 9 capturas PNG): formulario público /e/:token con aviso de finalidad (qué, para qué, 45 días, quién lo ve, 3 envíos/hora), estados 422, éxito 202, 429, error de red y 404 uniforme; vista del dueño con campana, listado, leído, borrar con confirmación y vacíos.
- Verificado con Playwright a 320/1024/1280: scrollWidth == clientWidth en las 3 páginas; controles >= 44 px; interacción (leído, borrar, contador) probada.
- Pendiente de Neo: el contrato 0.1.0 no tiene endpoints de marcar leído ni borrar (pedirían 0.2.0); alcance del leído (compartido o personal) y quién borra; texto «no se comparte con terceros» a validar por /rama. Sin [x], sin push.

## 2026-12-11 sati — T3736 (R1) y T3743 (R2) [DESIGN] prototipos de #76 ampliado
- Creados en claude/prototipos-023-r1r2/: restablecer-clave.html (solicitar 202 neutro, enviada, 429, definir clave con política visible, 404 uniforme vencido/usado, éxito, error), correos-restablecer.html (enlace, solo-Google, aviso de cambio) y correos-cuenta.html (aprobación, rechazo, Google vinculado, cuenta eliminada, resumen a administradores). 9 capturas a 320/1024/1280.
- axe wcag2a/2aa/21aa + best-practice 0 violaciones, sin desborde horizontal, objetivos >=44 px; mensajes con role=status/alert; foco movido al aviso. Hallazgo propio: `const top` choca con window.top (corregido a hdr). Pendiente aprobación de Neo; sin tocar src/tests/contratos/tasks.md; sin [x] ni firmas.

## 2026-12-11 sati — Marca Tipi en prototipos de #76 (directiva 258, REQ-INV23-004)
- En correos-cuenta, correos-restablecer y restablecer-clave (claude/prototipos-023-r1r2/): ARGOS -> Tipi, argos.example -> tipi.pet (De, asuntos, marca, enlaces, pies). Ejemplo de clave «Argos-2026-Luna» -> «Tipi-2026-Luna»; «ARGOS_ADMIN_EMAILS» -> «correos configurados» (nombre interno fuera de la maqueta). Estructura y estados intactos.
- grep -i argos: 0 coincidencias. 9 capturas regeneradas a 320/1024/1280 con Playwright, sin desborde horizontal. Sin [x], sin push.

## 2026-12-11 sati — T3750 [DESIGN] prototipo Mi cuenta → Preferencias de correo (R3, directiva 258)
- Creado claude/prototipos-023-r3/preferencias-correo.html (+ base.css, correo.css reutilizados de r1r2, pref.css nuevo): cinco temas (QR_CONTACT_LEFT «activado por defecto», QR_SCANNED, ACTION_REQUIRED, HEALTH_REMINDERS, CAREGIVER; sin ACTIVITY), switches role=switch con aria-checked y guardado por interruptor; estados cargando, error, no verificado, sin correo principal; correo mínimo de QR_CONTACT_LEFT. Marca Tipi / tipi.pet, 0 coincidencias de «argos».
- axe wcag2a/2aa/21aa + best-practice 0 violaciones a 320/1024/1280; sin desborde horizontal; objetivos >=44 px. 3 capturas captura-preferencias-correo-{320,1024,1280}.png. Pendiente aprobación de Neo; sin [x], sin firmas.

## 2026-12-11 — R3 T3750: quitar «Reenviar confirmación» (directiva 260, decisión 3b)
- Editado claude/prototipos-023-r3/preferencias-correo.html: estado no verificado ahora dice «Confirma tu correo para recibir correos… Esto se gestiona desde tu cuenta.» sin acción de reenvío.
- Confirmado 3a (interruptores disabled + aviso sin correo verificado/principal) y 3c (pie «Apagar este tipo de correos»).
- Capturas 320/1024/1280 regeneradas; grep «Reenviar» = 0; axe 0 violaciones; sin desborde en 320/1024/1280.

## 2026-12-11 sati — T3758 [DESIGN] prototipos R4 (directiva 266): baja de correo, casilla de registro, pies de baja, Novedades en Mi cuenta
- Creada claude/prototipos-023-r4/ (baja-correo, registro-novedades, correos-baja, preferencias-novedades .html + base/correo/pref/r4.css + 12 capturas 320/1024/1280). /baja-correo: botón «Confirmar baja» (prefetch no baja), cargando, éxito sin correo ni nombre, 404 uniforme, error de conexión. Casilla «Quiero recibir las novedades de Tipi» sin premarcar (normal, marcada, sin correo, error). Pies «Darte de baja» y «Apagar este tipo de correos». Mi cuenta: lista Novedades con switch role=switch y guardado por interruptor, coherente con R3.
- axe wcag2a/2aa/21aa + best-practice 0 violaciones (4 páginas x 3 anchos; 1 contraste propio corregido en .mx-hdrs); scrollWidth == clientWidth; objetivos >= 44 px; grep argos = 0. Sin tocar src/tests/contratos/tasks.md; sin [x], sin firmas, sin push. Pendiente aprobación de Neo.

## 2026-12-11 sati — T3758 R4: retirar variante «sin correo» de registro-novedades (directiva 268, decisión 1c)
- Editado claude/prototipos-023-r4/registro-novedades.html: eliminada la sección «Sin correo escrito» (casilla deshabilitada) y su script; «Error» renumerada a 3. Estados restantes: sin marcar, marcada, error 422 (valor ilegible) y aviso «cuenta creada, suscripción no guardada». Correo obligatorio (REQ-AUT23-001).
- grep «sin correo» = 0; axe 0 violaciones y sin desborde a 320/1024/1280; 3 capturas regeneradas. Sin [x], sin firmas, sin push.

## 2026-12-11 sati — T3671 [DESIGN] prototipo del carné digital (Bloque H, [GH:#103])
- Creada claude/prototipos-023-carne/ (carne.html, carne.css, carne.js, base.css, 3 capturas 320/1024/1280). Carné PNG 1080x1440 (3:4) con identidad Tipi; demo en la ficha (Descargar PNG, Compartir), 5 variantes (completo, sin foto, nombre largo, sin QR ni microchip, mínimo) y 7 estados de botones; especificación para T3672.
- Dependencia: T3670 (diagnóstico en research.md) aún no existe; diseñé desde spec.md (REQ-CAR23-001..005, EDGE-023-010). Revisar contra T3670 cuando salga.
- axe wcag2a/2aa/21aa + best-practice 0 violaciones a 320/1024/1280; sin desborde horizontal; botones >= 56 px. Hallazgo propio: desborde del QR en la tarjeta (corregido compactando). Sin tocar src/tests/contratos/tasks.md; sin [x], sin firmas, sin push.

## 2026-12-11 sati — T3691 [DESIGN] prototipo foto opcional del cuidador (Bloque I, [GH:#112])
- Creada claude/prototipos-023-foto-evidencia/ (foto.html, foto.css, foto.js, base.css, 3 capturas 320/1024/1280): recorrido interactivo, 10 estados del cuidador (sin foto, con foto, subiendo, hecha, 413 peso, 415 formato, error de subida, hecha sin foto guardada, 429 cuota, 409 ya adjunta), vista del dueño (miniatura, diálogo, foto eliminada) y especificación para T3696.
- axe wcag2a/2aa/21aa + best-practice 0 violaciones a 320/1024/1280 (2 propias corregidas: orden de encabezados y nombre accesible de «Quitar foto»); sin desborde; objetivos >=44 px. T3690 aún sin research.md: diseñé desde spec.md. 7 decisiones para Neo en la sección 5. Sin tocar src/tests/contratos/tasks.md; sin [x], firmas ni push.

## 2026-12-11 sati — T3711 [DESIGN] prototipo de la página pública /novedades (Bloque J, [GH:#113])
- Creada claude/prototipos-023-novedades/ (index.html, styles.css, base.css, 3 capturas 320/1024/1280): listado (última resaltada, titular, cuerpo corto, fecha), estado vacío, lectura de una versión (anterior / ver todas), enlace a la lista NOVEDADES (alta en Mi cuenta, baja en un clic del correo) y pie con indicador (punto + texto). Contenido de ejemplo inventado; T3710 (research.md) aún no existe.
- axe wcag2a/2aa/21aa + best-practice 0 violaciones a 320/1024/1280; sin desborde; objetivos >= 44 px; grep argos = 0. Sin tocar src/tests/contratos/tasks.md; sin [x], sin firmas, sin push. Decisiones para Neo en el sobre de entrega.

## 2026-12-11 sati — T3711 ajuste: subruta /novedades/v1-4-0 (decisión de Neo)
- Editado claude/prototipos-023-novedades/index.html: título y texto de la sección 3 pasan de «/novedades#1.4.0 o /novedades/1.4.0» a «/novedades/v1-4-0» (guion en lugar de punto); retirada la frase «lo decide /keymaker». Resto del diseño intacto (los «Versión 1.4.0» visibles son SemVer, no URL).
- 3 capturas regeneradas a 320/1024/1280; axe wcag2a/2aa/21aa + best-practice 0 violaciones; scrollWidth == clientWidth. Sin [x], firmas ni push.

## 2026-12-11 sati — Rehecho visual Bloque J (/novedades) y Bloque H (carné UI + PNG) con el ADN real (orden de Neo)
- Creada claude/prototipos-023-rehechos-2026-12-11/ (novedades.html, carne.html, carne-render.js, base.css compilado con tailwind.config.ts real, 6 capturas 320/1024/1280, 4 PNG 1080x1440, cumplimiento-adn.md). Hero bg-hero-gradient/shadow-hero/cream, tarjetas rounded-panel, Tipi Display 800, cero hex sueltos; PNG con degradado midnight->forest, sin marco ni barras, mosaicos hairline, acento terracota/lime.
- Orden extra de Neo: eliminado «Lo nuevo que hicimos… Sin tecnicismos.» de claude/prototipos-023-novedades/index.html y recapturadas sus 3 imágenes; ausente en el rehecho (grep = 0).
- Sin src/tests/tasks.md/contratos; sin commit, push, [x] ni logos. Pendiente revisión visual de Neo.

## 2026-12-11 sati — Rehecho 2.ª ronda: dos alternativas A (midnight) y B (forest) sin crema (feedback de Neo)
- Neo rechazó el crema/clay dominante y la mezcla forest+crema. Reemplazado en claude/prototipos-023-rehechos-2026-12-11/: novedades-a/b.html, carne-a/b.html, carne-render.js con tema a|b (fondo slate-50, cuerpo blanco, cabecera midnight sólida en A y degradado midnight->forest en B), 12 capturas 320/1024/1280, 8 PNG 1080x1440 y cumplimiento-adn.md con filas por alternativa. Borradas las versiones de la 1.ª ronda.
- 0 usos de cream/clay; 0 hex fuera de tokens; sin texto «Lo nuevo…». Sin src/tests/tasks.md/contratos; sin commit, push, [x], bump ni logos. Neo elige A o B.

## 2026-12-11 sati — Chat del asistente IA con la paleta real (orden de Neo)
- Creado claude/prototipos-023-rehechos-2026-12-11/chat-a.html + captura-chat-a-{320,1024,1280}.png y sección «Chat» en cumplimiento-adn.md: fondo slate-50, usuario midnight/blanco, asistente blanca con borde hairline; sin crema ni verde; cabecera sin cambios. Sin src/commit/push/[x].
2026-12-11 sati: prototipo vacunacion-a (tarjeta Estado de vacunacion blanca, familia STAT_CARD) en rehechos-2026-12-11; pendiente Neo

### 2026-12-12 — Sati: revisión paleta commit 0f15c23 (023) -> APROBADO; crema/Bosque 9,67:1; obs. BAJA slate-500+crema 3,9:1. Acta: claude/revision-sati-paleta-023-2026-12-12.md
