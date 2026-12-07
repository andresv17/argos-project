# Feature Specification: Integración LLM e IA y pulido (Feature 022)

**Feature Branch**: `022-integracion-llm-ia-pulido` (a crear localmente desde `main` @ `0594d21` por `/morpheus`; la 021 cerró al 100 %, 221 `[x]`)
**Created**: 2026-12-07 · **Ajustado**: 2026-12-07 con las decisiones de Neo D22-01..D22-16 (Nivel 2, ver «Validación Nivel 2»); firma `APPROVED` de Neo (Nivel 2) registrada el 2026-12-07 en T3207
**Status**: `APPROVED`
**Aprobación**: Aprobado por Neo (Nivel 2) el 2026-12-07 — firma de T3207
**Input**: `claude/inbox-feature-022.md` (versión REVISADA por Neo, 251 líneas, 7 requerimientos), tratado como el prompt funcional de Neo. Lectura de apoyo: `CLAUDE.md`, `claude/entorno-y-lecciones.md`, `claude/registro-proceso-argos.md`, `claude/log-architect.md`, `specs/021-*`, `specs/005-album-archivos-clinicos` (`ClinicalSummary`, enlace veterinario), `specs/008-sso-portal-roles` (portal `/admin` y roles).

> Regla de redacción: la spec **no inventa decisiones de producto ni autoriza dependencias de Nivel 2**. Todo lo que el inbox deja `por definir` o `needs-decision` queda como **propuesta numerada `D22-NN`** con una recomendación; ninguna se considera aprobada hasta que Neo responda. Las decisiones de arquitectura que sí son de `/architect` (reversibles, sin dependencia nueva) van en `plan.md` como `AD-22-NN`.

## Mapa GH → bloque

| Issue | Prioridad | Bloque | Prefijo de REQ | Contratos |
|---|---|---|---|---|
| [GH:#157] | P0 | A — Bug del perfil de `/admin` | `BUG22` | ninguno (corrección; contrato `admin-profile` 0.2.0 intacto) |
| [GH:#154] | P1 | B — Foto de mascota al crearla | `FOT22` | ninguno (reutiliza `PUT` de avatar de mascota) |
| [GH:#155] | P2 | C — Pulido UX/UI y caché de «Acerca de» | `PUL22` | ninguno |
| [GH:#151] | P2 | D — «Manada» en lugar de «Tipi» funcional | `MAN22` | ninguno (los contratos LOCKED conservan «Tipi» en descripciones) |
| [GH:#27] | P1 | E — Asistente IA del dueño | `IAD22` | `ai-assistant` 0.1.0 (DRAFT) |
| [GH:#34] | P2 | F — Sugerencias con clasificación IA | `SUG22` | `suggestions` 0.1.0 (DRAFT) |
| #28 | P2 | G — Veterinario por enlace + asistente IA (**ACTIVO**, reactivado por Neo 2026-12-07; se ejecuta tras E y F) | `VET22` | `ai-assistant` 0.2.0 (planificado, `DRAFT`, T3380) |
| (todos) | — | Cierre | `VER22` | — |

Orden de entrega propuesto (por prioridad y dependencia): **A → B → C → D → E → F → G** (G reactivado por Neo el 2026-12-07; se ejecuta después de E y F). A es un hotfix independiente; F2 (IA) depende de la decisión de proveedor de E.

## Decisiones de Neo requeridas (Nivel 2) — propuestas, ninguna autorizada

| Id | Tema | Opciones | Recomendación de `/architect` |
|---|---|---|---|
| **D22-01** | Proveedor de IA (Vertex AI / Gemini) | **A** REST de Vertex con el token del servidor de metadatos, **sin paquetes nuevos** (mismo patrón que `vertex-scene-image-generator.adapter.ts`). **B** SDK `@google/genai` (dependencia nueva, Nivel 2). | **A**. Pasa por `/merovingian` (T3203). |
| **D22-02** | Vectores para agrupar sugerencias (#34) | **A** *Embedding* guardado como arreglo numérico (columna `REAL[]` en PG y `TEXT` JSON en SQLite) y similitud coseno en Node sobre los grupos abiertos (decenas o cientos). **B** `pgvector` en Neon (`CREATE EXTENSION vector`, migración solo PG). | **A**. Un Neon con `pgvector` rompe la paridad PG/SQLite del proyecto (el desarrollo y CI usan SQLite) y añade una extensión de base de datos (Nivel 2). `pgvector` queda como mejora si el volumen lo exige. |
| **D22-03** | Estrategia de menor costo para consultar `ClinicalSummary` (#27) | **A** Sin vectorizar: se inyecta el `ClinicalSummary` determinista (acotado a una ventana y a un tope de caracteres) en el *prompt* de cada consulta; el costo es solo el de los *tokens*. **B** Vertex + BigQuery como RAG (costo de vectorizar y de consultar; descartada por el propio inbox). **C** Fragmentos en `pgvector`. | **A** (costo marginal mínimo, cero infraestructura nueva, aislamiento trivial: el modelo solo ve el resumen de la mascota autorizada). |
| **D22-04** | Término definitivo «Manada» (#151) y regla tipográfica | Término: **Manada** (temporal, centralizado). Regla propuesta: **«Manada» con M mayúscula** en títulos, botones, pestañas, etiquetas y como nombre de una entidad concreta (*«Crea tu Manada»*, *«Mis Manadas»*); **minúscula** en prosa genérica y plurales de uso general (*«las manadas son los espacios…»*). | Aprobar tal cual. El término vive en una única fuente (`terms.ts` por portal) y es reemplazable editando una constante. |
| **D22-05** | Ubicación del asistente del dueño (#27) | **A** Pestaña/sección «Asistente» en la ficha de la mascota, junto a «Historial / archivos» (una mascota = un `ClinicalSummary`). **B** Junto a «Escena» en la Manada (obliga a elegir mascota o a consultar varias). | **AJUSTADO por Neo (2026-12-07): A + B en el núcleo de 022.** Ficha de la mascota **y** vista de Manada junto a «Escena». En la Manada, **selector de UNA mascota por consulta** (decisión por defecto, coherente con «una sola mascota por consulta»); cada consulta lleva un único `petId` y un único `ClinicalSummary`. **Contexto conjunto (varias mascotas en una consulta): DESCARTADO por Neo (NO, 2026-12-07)**; 022 entrega solo el selector de una mascota. `/sati` prototipa ambas ubicaciones (T3260, T3278). |
| **D22-06** | Perfil de Veterinario (#28, `needs-decision`) | **A** Sin cuenta: la vista por enlace con token (005) gana el asistente; «perfil» = esa vista de solo lectura. **B** Rol `VETERINARIAN` con cuenta en el SSO de 008 (alcance grande: registro, aprobación, permisos). Aviso con la función apagada: **a** ocultar la sección en el enlace; **b** mostrar «deshabilitada» en gris. | Perfil **A** (la **B** a una feature posterior) y aviso **a** (ocultar): un tercero sin cuenta no gana nada viendo un interruptor interno de administración. **Neo reactivó el Bloque G el 2026-12-07 («#28 pertenece a Feature 022; diferirlo era solo contingencia si faltaba capacidad»): la opción A se entrega en 022; la B queda para una feature posterior.** |
| **D22-07** | Alcance de #34 (grande) | Entregables: **F1** núcleo sin IA (botón, formulario, operador, cuotas, gestión en `/admin`, zona pública). **F2** clasificación con IA (*embedding* + una llamada al LLM). **F3** adjunto de captura (opcional en el inbox). | 022 entrega **F1 + F2**; **F3 diferido**. Si la capacidad se agota, se entrega F1 y F2 pasa a 023 sin romper nada (F1 ya agrupa 1 sugerencia = 1 grupo). |
| **D22-08** | Privacidad del asistente | Aviso de proveedor con versión y consentimiento (precedente de escena, `SCENE_NOTICE_VERSION`); al modelo solo el `ClinicalSummary` sin identificadores ni datos del dueño; **no se persiste el texto de preguntas ni respuestas** (solo contadores). | Aprobar. Pasa por `/trinity` (T3204) y `/rama` (T3205). |
| **D22-09** | Valores iniciales de cuotas (todos parametrizables en `/admin`) | Asistente dueño: **20 preguntas/día/usuario**, tope global **150 consultas/día** (ajustado por Neo 2026-12-07), pregunta ≤ **500** caracteres, salida ≤ **512** *tokens*, historial de la conversación solo en memoria del cliente (≤ 6 turnos). Veterinario: cuotas propias del Bloque G (T3383). Sugerencias: **2/día** y **5 pendientes** por usuario, texto ≤ **1 000** caracteres. Día = día civil `America/Bogota`. | Aprobar o ajustar. |
| **D22-10** | Modelos de generación y de *embeddings* | Parámetros de catálogo editables en `/admin` (como `scene.model`); **no se fijan identificadores en la spec**: `/merovingian` confirma modelo económico y región vigentes contra la documentación de Vertex en T3203. | **Decidido por Neo (2026-12-07): modelo de generación Flash-Lite 3.1; región `us-central1`.** El identificador exacto de Vertex y su disponibilidad en la región se verifican con `/link` en T3203 y T3271 (solo lectura, sin ejecutar nada aún); el modelo de *embeddings* lo propone `/merovingian` en T3203. |
| **D22-11** | Activación del driver real de IA | `ARGOS_AI_DRIVER=fake` en CI y desarrollo; `real` en producción solo con **acta de Neo** (precedente `006` T885), estimación de costo y tope global. | Aprobar. |
| **D22-12** | Fotos del equipo (`FotosSugerencias/`) | Neo las carga desde `/admin` (Gestión de operadores/cabecera); la carpeta no se versiona ni se borra sin su autorización. Los «operadores» son **texto de cara al usuario, no personas reales** (decisión 10 de Neo, 2026-12-07). | Aprobar. |
| **D22-13** | Textos con «Tipi» ya persistidos (notificaciones históricas) | **A** Solo cambian los textos nuevos; **B** migración de datos. | **A** (sin migración de datos, sin riesgo). |
| **D22-14** | Retención y borrado de datos de IA (rama T3205 H-01/H-02) | Sugerencias: retención **12 meses** como constante en código; al quedarse un grupo sin autores se borra el grupo (con *embedding* y título); `ai_consents` con FK `ON DELETE CASCADE`; borrado explícito de `ai_usage` del OWNER; prohibido el adaptador a Gemini API para datos de usuario. | **Aprobada por Neo (2026-12-07).** |
| **D22-15** | Región y transferencia internacional | Región `us-central1` confirmada; la **revisión jurídica** es condición previa de T3275 (activación del driver real); no bloquea el driver `fake` ni el desarrollo. | **Aprobada por Neo (2026-12-07).** |
| **D22-16** | Consentimiento para sugerencias (F2) | Consentimiento **versionado** también para sugerencias, con aviso de proveedor incluido (la IA recibe su texto); sin consentimiento vigente no hay llamada al proveedor. | **Aprobada por Neo (2026-12-07).** |

### Validación Nivel 2 de Neo (2026-12-07) — D22-01..D22-13

Neo (Nivel 2) **aceptó las recomendaciones de `/architect` en D22-01..D22-13** (la firma `APPROVED` de la spec sigue siendo T3207; este registro no cambia el estado). Órdenes adicionales de Neo:
1. **Costo máximo inicial: US$ 5/mes**, sujeto a la estimación de `/merovingian` en T3203 antes de activar el driver real (T3275).
2. **Asistente de #27: una sola mascota por consulta** (sin contexto multi-mascota en una misma consulta).
3. **Orden de diferimiento si falta capacidad (solo contingencia)**: F3 de #34, rol veterinario con cuenta y, como último recurso, Bloque G. **Decisión de Neo (2026-12-07): reactivar el Bloque G**; #28 pertenece a 022. Alcance = A..G; orden de ejecución E → F → G.
4. **Ajuste de Neo (Nivel 2, 2026-12-07) sobre D22-05**: el asistente se habilita **también en la vista de Manada, junto a «Escena»**, además de la ficha de la mascota. Lo diferido antes («asistente junto a Escena») queda **revertido** y entra en el núcleo A..E. Aplicado por `/architect`: selector de **una** mascota por consulta (REQ-IAD22-013, REQ-IAD22-014, EDGE-022-017; tareas T3278..T3280). **Respondida por Neo (2026-12-07): NO** al modo de contexto conjunto; 022 mantiene el selector de una mascota por consulta.

**Diferido (no se entrega en 022)**: F3 (adjunto de captura en #34); D22-06 B (rol `VETERINARIAN` con cuenta; la A, perfil sin cuenta, va en el Bloque G); D22-02 B (`pgvector`); D22-03 B/C (RAG con vectores). F2 pasa a 023 solo si la capacidad se agota (F1 queda íntegro).

### Segunda tanda de decisiones de Neo (Nivel 2, aprobadas 2026-12-07)

Aplicadas por `/architect` en una sola pasada; no cambian el estado `APPROVED` (firmado por Neo en T3207, 2026-12-07):
1. **D22-10**: modelo Flash-Lite 3.1, región `us-central1`; disponibilidad por verificar con `/link` en T3203/T3271 (sin ejecutar nada aún).
2. **Topes**: **150 consultas/día globales** del asistente y **tope en USD con alerta y corte** (T3268). El veterinario (Bloque G) y las sugerencias (F2) **cuentan** en el tope USD.
3. **H-03**: F2 **sin barrido automático**; el administrador clasifica a mano. Se elimina T3332 y el botón «Reclasificar»; INV-022-006 y REQ-SUG22-004 reescritos.
4. **H-04**: se quitan «alta reciente» y «reserva mínima» de REQ-IAD22-011; quedan usuario, tope global e IP. **Riesgo residual aceptado por Neo** (ver REQ-IAD22-011 y EDGE-022-013).
5. **H-12**: retención de sugerencias de 12 meses como **constante en código**, no parámetro de `/admin`.
6. **H-01**: diferidos explícitos: F3 de #34 y veterinario con cuenta. El Bloque G, diferido en un primer momento, fue **reactivado por Neo el 2026-12-07**; `ai.vet.*` vuelve al alcance (T3383).
7. **D22-14** (retención y borrado), 8. **D22-15** (región/transferencia, revisión jurídica previa a T3275), 9. **D22-16** (consentimiento versionado para F2) y 10. **operadores de #34 = texto de cara al usuario** (no personas reales; la BD solo guarda el nombre de presentación configurable, sin asociarlo al usuario).
11. **Contexto conjunto: NO**; selector de una mascota en la Manada (b2be4fd).
12. **BAJA-1 aceptada por Neo (Nivel 2, 2026-12-07, cierre Bloque B #154)**: el alta de mascota usa un recortador cuadrado de 512 px (aprobado en el prototipo T3221); prueba manual T3227 aprobada y firmas de T3222..T3227 autorizadas tras PASS de `/oracle` (T3225).
13. **Cierre Bloque D (#151) — Neo (Nivel 2, 2026-12-07)**: (a) «Cuidadores registrados en tu Manada» ratificado; (b) mayúsculas: «tus Manadas» y «Mis Manadas» con mayúscula inicial, «propietario de manadas» en minúscula (D22-04); (c) B1..B3 de `/sati` aplicados (946fe47); B4 y B7 de `/sati` pasan al backlog. Firmas `[x]` de T3240..T3251 autorizadas.
14. **Prototipo T3278 (asistente en la Manada) — Neo (Nivel 2, 2026-12-07)**: aprobado `claude/prototipos/022-27-asistente-manada.html` con selector nativo `<select>`; textos PROPUESTA aprobados (reinicio, ayuda del selector, cero elegibles, mascota inaccesible); adaptaciones menores: «el historial de tus mascotas sigue a tu disposición en sus fichas» y «tus mascotas» en lugar de «Luna» en el estado apagado.

## Hallazgos de lectura de disco (hechos verificados en `0594d21`)
- **F-22-01 (#157):** el mensaje «No se pudo cargar tu perfil. Inténtalo de nuevo.» es `PROFILE_LOAD_FAILED` (`src/presentation/admin/profile-panel-view.ts`) y `ProfilePanel.tsx` lo muestra para **cualquier** resultado de `getOwnProfile()` distinto de `OK`, `SESSION_LOST` y `PASSWORD_CHANGE_REQUIRED` (red, `403`, `404` con problema, `5xx`, cuerpo no interpretable). El servidor responde `GET /api/admin/profile` (`admin-profile.routes.ts`). La **causa raíz no está identificada**; hipótesis a descartar en T3210: **H1** migraciones PG `0050` (`admin_profiles`) o `0049` sin aplicar en el entorno donde falla (500); **H2** sesión de administrador legada sin `adminId`/identidad (404 con problema); **H3** `ETag` o cuerpo que `parseOwnProfile` rechaza; **H4** cabecera/caché (`no-store`, `Vary`) o CSP del entorno publicado.
- **F-22-02 (#27, #28):** `ClinicalSummary` es un *read-model* determinista y versionado (`summaryVersion 1.0.0`, `buildClinicalSummary`), sin fotos, credenciales, identificadores ni datos del dueño (REQ-SUM-003, INV-005-004). El enlace veterinario es por capacidad: token de ≥ 256 bits, vista de solo lectura, `404` uniforme, `429` por IP (`PN-11`: una IP compartida ya limitada también bloquea un token válido).
- **F-22-03 (#27):** existe precedente exacto del interruptor: `scene.enabled` (`SCENE_ENABLED_KEY` en `admin-parameter-catalog.ts`, `isSceneDisabled`, `ERR-SCENE-DISABLED`, caché ≤ 60 s) y del proveedor Vertex por REST sin SDK (`vertex-scene-image-generator.adapter.ts`, `ARGOS_SCENE_DRIVER=real|fake`). `package.json` no contiene ningún SDK de IA.
- **F-22-04 (#34):** la sección «Sugerencias» de `/admin` **no es una bandeja**: es `SuggestionsPlaceholder.tsx` (013, REQ-ADM13-002), un estado vacío estático sin red. «Sugerencias» de 008 es otra cosa (autocompletar de usernames). El inbox dice «ya existente; ajustar»: hay que **construirla**, no ajustarla.
- **F-22-05 (#154):** `PetForm.tsx` solo tiene el campo de texto «URL del avatar (opcional)»; la foto real se sube después con el flujo de avatar de mascota (recorte/encuadre de 020/021 y saneo EXIF `sanitizeKeepingOrientation`).
- **F-22-06 (#151):** «Tipi» aparece en **85** archivos de `src/` (sin `generated/`) y en **128** de `tests/`; `BRAND_NAME = 'Tipi'` vive en `src/presentation/web/brand.ts` y en `src/presentation/admin/brand.ts` (con prueba de paridad). El modelo de dominio sigue siendo `households` y no cambia.
- **F-22-07 (#155):** existe `src/presentation/web/swr-cache.ts` (021, T3023) en memoria, sin `localStorage`; la caché de «Acerca de» debe respetarlo (`INV-021-004`). La edición de «Acerca de» está en `admin/about-api.ts` (`If-Match`/`etag`).
- **F-22-08 (persistencia):** el proyecto mantiene dos motores (PG en Neon y SQLite). Las migraciones libres son PG `0052` y SQLite `0056`. La última versión generada de contratos es `src/generated/v43/` (021); una 022 con contratos usaría `v44`.

## Alcance y no-alcance

**Dentro**: A..F del mapa (F1 + F2), con los cortes de D22-07; G (#28) activo tras E y F. **Fuera**:
- Rol `VETERINARIAN` con cuenta propia (D22-06 B); contexto conjunto multi-mascota en una consulta (descartado por Neo); adjunto de imagen en sugerencias (F3); `pgvector` (D22-02 B); BigQuery/RAG con vectores (D22-03 B/C).
- Persistencia de conversaciones, memoria entre sesiones o aprendizaje con datos de usuarios.
- Diagnóstico, dosis o tratamiento: el asistente **resume y explica los registros**; no sustituye al veterinario (aviso fijo en la interfaz).
- Cambiar el modelo `households` ni el nombre de rutas, tablas o contratos por «Manada».
- Envío de correo real, rediseño visual, `feature-flags` externos.

## User Stories y requisitos

### US-022-A — [GH:#157] El administrador abre su perfil sin error (P0)
- **REQ-BUG22-001**: se identifica y documenta la causa raíz (`claude/diag-022-T3210-perfil-admin.md`) con evidencia reproducible, descartando H1..H4 una por una.
- **REQ-BUG22-002**: con sesión de administrador válida, «Mi perfil» carga siempre (datos por defecto si no hay fila: EDGE-021-031) sin tocar el contrato `admin-profile` 0.2.0.
- **REQ-BUG22-003**: los fallos reales distinguibles (sesión perdida, cambio de contraseña obligatorio, error de servidor, red) se resuelven por su camino correcto y solo un fallo genuino muestra `PROFILE_LOAD_FAILED` con «Reintentar».
- **Aceptación**: SC-022-001 (carga exitosa) y SC-022-002 (cada error real cubierto por prueba automatizada).

### US-022-B — [GH:#154] Foto de perfil al crear la mascota (P1)
- **REQ-FOT22-001**: `PetForm` en modo creación ofrece un selector **opcional** de foto (recorte/encuadre como el de edición).
- **REQ-FOT22-002**: la foto pasa por las **mismas** validaciones (tipo, tamaño) y el mismo saneo EXIF que `PUT` de avatar de mascota; no se crea ruta nueva ni se relaja ninguna regla.
- **REQ-FOT22-003**: sin foto, crear la mascota se comporta exactamente como hoy.
- **REQ-FOT22-004**: si la mascota se crea y la subida de la foto falla, **la mascota no se pierde**: se informa con `StatusBubble` y se ofrece reintentar desde la ficha (EDGE-022-001).
- **Aceptación**: SC-022-003 (crear mascota con y sin foto; foto fallida no pierde la mascota).

### US-022-C — [GH:#155] Pulido UX/UI y rendimiento (P2)
- **REQ-PUL22-001**: la columna izquierda de «Registrar cuenta» e «Iniciar sesión» arranca a la **misma altura fija superior** en móvil (320) y escritorio (1024, 1280).
- **REQ-PUL22-002**: al abrir «Parámetros» en `/admin` ninguna palabra queda resaltada en cuadro azul; se conserva `:focus-visible` para teclado.
- **REQ-PUL22-003**: sin icono decorativo junto a «Registro» en Mascotas > Mis Mascotas (Cero UI muerta).
- **REQ-PUL22-004**: el texto de «Acerca de» se cachea tras la primera carga (memoria del cliente con revalidación, `swr-cache` de 021, y `ETag`/`Cache-Control` con revalidación en el servidor); la segunda apertura es inmediata y un cambio hecho en `/admin` se refleja tras la revalidación (EDGE-022-002).
- **Aceptación**: SC-022-004 (segunda apertura de «Acerca de» sin espera, con revalidación) y las comprobaciones visuales de REQ-PUL22-001..003.

### US-022-D — [GH:#151] «Manada» en lugar de «Tipi» funcional (P2)
- **REQ-MAN22-001**: fuente única por portal (`terms.ts`) con el término del hogar compartido (singular/plural, mayúscula/minúscula) y prueba de paridad web/admin (D22-04).
- **REQ-MAN22-002**: ninguna pantalla cotidiana (web y `/admin`: pestañas, botones, formularios, avisos, ayudas, notificaciones en pantalla, vista pública del cuidador, QR) usa «Tipi» para el hogar; todas leen la fuente única.
- **REQ-MAN22-003**: `BRAND_NAME = 'Tipi'` y todo uso de **marca** (título, logo, «Tipi no envía recordatorios…») queda intacto.
- **REQ-MAN22-004**: los textos que genera el servidor y llegan al usuario (notificaciones nuevas, correos, mensajes de error no LOCKED) usan el mismo término; los ya persistidos no se migran (D22-13 A).
- **REQ-MAN22-005**: las aserciones de unit y E2E se actualizan sin cambiar el modelo de backend; un barrido automatizado (lista blanca explícita de usos de marca) impide regresiones.
- **Aceptación**: SC-022-005 (barrido automático: 0 usos funcionales de «Tipi» fuera de la lista blanca de marca).

### US-022-E — [GH:#27] Asistente IA del dueño (P1)
- **REQ-IAD22-001**: el dueño autenticado conversa en lenguaje natural (chat) sobre el historial clínico, peso, vacunas y evolución de **una mascota a la que tiene acceso de lectura clínica**.
- **REQ-IAD22-002**: la única fuente de datos es el `ClinicalSummary` de esa mascota (D22-03 A), acotado en tamaño; el modelo no recibe nombre del dueño, correo, `username`, identificadores ni datos de otras mascotas (INV-022-001, INV-022-002).
- **REQ-IAD22-003**: restricción de dominio: la guardia (instrucción de sistema + clasificación de la salida estructurada) rechaza o redirige con amabilidad toda consulta ajena a la mascota; el rechazo es una **respuesta normal 200** con `refused: true` y texto del tono del equipo, que **no consume** cuota de IA (decisión de `/architect`, EDGE-022-004).
- **REQ-IAD22-004**: cuotas: por usuario y día civil, tope global diario y longitud máxima de pregunta/salida, todos parametrizables en `/admin` (D22-09); al agotarse, mensaje claro con la hora de reinicio.
- **REQ-IAD22-005**: interruptor en `/admin` (`ai.owner.enabled`, precedente `scene.enabled`); apagado, la interfaz muestra la función **deshabilitada en gris con el mismo patrón que la generación de escenas** y la API responde `ERR-AI-DISABLED`.
- **REQ-IAD22-006**: aviso de proveedor y consentimiento versionado antes de la primera consulta, y aviso fijo «no sustituye al veterinario» (D22-08).
- **REQ-IAD22-007**: no se persiste texto de preguntas ni respuestas; solo contadores de uso (INV-022-004). Sin registro de cuerpos en logs.
- **REQ-IAD22-008**: control de costo: modelo económico parametrizable, `max_output_tokens` acotado, tope global y driver `fake` en CI.
- **REQ-IAD22-013** (ajuste Neo 2026-12-07, D22-05): el asistente está disponible **también en la vista de Manada, junto a «Escena»**, con un **selector de una mascota por consulta** que lista solo las mascotas de la Manada sobre las que el usuario tiene lectura clínica; sin selección no se puede enviar; cada petición lleva un único `petId` y reutiliza `POST /api/pets/:petId/assistant` (**sin contrato nuevo**).
- **REQ-IAD22-014** (ajuste Neo): cambiar de mascota en el selector **reinicia los turnos previos en el cliente** (nunca viajan turnos de una mascota a otra), el `ClinicalSummary` sigue acotado por el mismo presupuesto de tokens (no se multiplica por el nº de mascotas) y las cuotas, el consentimiento, el interruptor y la no persistencia son **los mismos** que en la ficha (la cuota es por usuario, no por mascota ni por ubicación; INV-022-004, INV-022-005).
- **Aceptación**: las 4 casillas del inbox (ubicación y estrategia definidas en D22-03/05; consulta dentro de cuota; rechazo amable fuera de dominio sin datos de terceros; interruptor reflejado).

### US-022-F — [GH:#34] Botón de sugerencias con clasificación por IA (P2)
- **REQ-SUG22-001** (acceso): botón/sección «Sugerencias» en el portal, antes de «Acerca de», visible solo con sesión; sin sesión, `401` y sin sección.
- **REQ-SUG22-002** (pantalla): cabecera con la foto del equipo y el texto parametrizables (`EquipoCompleto`; «Uno de nuestros operadores tomará tu requerimiento (a cambio de pollito)»), caja de texto (≤ 1 000 caracteres, no vacía) y «Enviar». Sin adjunto en 022 (D22-07).
- **REQ-SUG22-003** (operador): al enviar, el **servidor** elige un **personaje de presentación** activo (aleatorio) y devuelve su nombre, foto y mensaje; los «operadores» son texto de cara al usuario, **no personas reales**: la BD no guarda identidad de operador alguna salvo el nombre de presentación configurable en `/admin` y no asocia al usuario con el personaje mostrado. Personajes, fotos y mensajes se administran en `/admin` (cantidad variable; mínimo 1 activo). Mensajes iniciales: Mara, Munchies, Pancho y Mota del inbox.
- **REQ-SUG22-004** (clasificación, F2): *embedding* del texto → los 3..5 grupos abiertos más cercanos sobre un umbral → **una** llamada al LLM con salida JSON acotada que devuelve categoría (`Nueva funcionalidad | Mejora UX/UI | Error / Falla | Seguridad / Privacidad | Otro`), pertenencia a un grupo candidato o grupo nuevo, y título corto; la respuesta se valida contra un esquema. Sin consentimiento vigente (D22-16), ante fallo, tiempo agotado (6 s) o JSON inválido, la sugerencia queda `Otro`, en grupo propio y `UNCLASSIFIED`, **sin reintento automático ni barrido** (H-03): el administrador la clasifica a mano en `/admin` (categoría, grupo, fusión) (INV-022-006).
- **REQ-SUG22-005** (privacidad y consentimiento): al *embedding* y al LLM solo viajan el texto de la sugerencia y los títulos/resúmenes de los candidatos; nunca nombre, correo, mascotas ni identificadores (INV-022-001). Antes de la primera sugerencia clasificable el usuario acepta un **aviso de proveedor versionado** (D22-16, mismo mecanismo `ai_consents` con propósito `SUGGESTIONS`), re-solicitado al cambiar la versión; rechazarlo **no impide enviar** la sugerencia, solo la deja sin clasificar.
- **REQ-SUG22-006** (`/admin`): sustituir `SuggestionsPlaceholder` por la bandeja: listado con filtros Estado, Categoría, Prioridad y Antigüedad; vista agrupada (demanda = nº de usuarios, acceso a textos originales); edición de estado (`Pending Review`, `Duplicate / Grouped`, `Planned`, `In Progress`, `Done`, `Declined`), prioridad `P0..P3`, categoría manual, **agrupación/fusión manual** y **título público curado**; las sugerencias `UNCLASSIFIED` las clasifica el administrador a mano (sin barrido automático ni botón «Reclasificar», H-03); gestión de personajes de presentación, foto de cabecera y textos.
- **REQ-SUG22-007** (zona pública): bloque «En esto estamos trabajando» con solo grupos `Planned`/`In Progress`, mostrando título público curado y categoría; **nunca** texto crudo ni datos del autor; un grupo sin título público curado no se muestra (INV-022-003).
- **REQ-SUG22-008** (cuotas): máximo **2 sugerencias/día** y **5 pendientes** por usuario (D22-09, parametrizables). Mensajes diferenciados del inbox, sin errores técnicos genéricos.
- **REQ-SUG22-009** (liberación): el cupo de «pendientes» se **deriva**, no se almacena: cuenta las sugerencias del usuario cuyo grupo efectivo (siguiendo `Duplicate / Grouped` hasta el destino) sigue en `Pending Review`; al cambiar el grupo a `Planned`, `In Progress`, `Done` o `Declined`, el cupo se libera para todos los usuarios vinculados (EDGE-022-007).
- **REQ-SUG22-010** (interruptor): `suggestions.enabled`; apagado, **se oculta por completo** la sección en la web (sin gris) y la API responde `404` uniforme.
- **REQ-SUG22-011** (activos): fotos de cabecera y operadores en el almacenamiento de medios (prefijo propio), con el saneo de imágenes existente; los binarios no se versionan (D22-12).
- **Aceptación**: SC-022-007 y SC-022-008 (sugerencia enviada, operador, agrupación y `/admin`; sin datos personales hacia el proveedor).

### US-022-G — Veterinario por enlace + asistente IA (P2, **ACTIVA: reactivada por Neo, 2026-12-07**; se ejecuta después de E y F)
- **REQ-VET22-001**: la vista por enlace con token (005) de una o varias mascotas incluye el asistente con las **mismas reglas** que #27 (cuotas, dominio, costo), en modo solo lectura y sin cuenta (D22-06 A).
- **REQ-VET22-002**: aislamiento estricto: el asistente solo ve el `ClinicalSummary` de las mascotas del token (`petIds`); token inválido, vencido o revocado → `404` uniforme (INV-022-002).
- **REQ-VET22-003**: interruptor **independiente** `ai.vet.enabled` en `/admin`; apagado, la sección **no se muestra** en el enlace (D22-06 a) y la API responde `404` uniforme.
- **REQ-VET22-004**: cuota propia por enlace (hash del token, no el token) y por IP, sin eximir NAT compartida (lección `PN-11`); el contador no revela la existencia del token a terceros.
- **Aceptación**: SC-022-009.

### Requisitos transversales
- **NFR-022-001** (autoridad): ningún agente marca `COMPLETED`, cambia estados normativos a `APPROVED`/`LOCKED` ni hace `git push`; solo Neo.
- **NFR-022-002** (gates por etapa, CLAUDE.md §7): cada tarea corre su **prueba local** antes de cualquier compuerta; los bloques usan `tsc`, `vitest` dirigido, `verify-oracles` y `verify-traceability --feature 022`; `npm run test:gate` solo en la tarea de cierre.
- **NFR-022-003**: sin auditorías repetidas por hallazgos BAJA/INFO.
- **NFR-022-004**: cero dependencias nuevas salvo autorización de Neo (D22-01 B, D22-02 B).
- **NFR-022-005**: toda superficie nueva cumple WCAG 2.2 AA (foco visible, `aria-live` en el chat, objetivos ≥ 44 px) y «Cero UI muerta».
- **NFR-022-006** (proveedor único, D22-14/D22-15): los datos de usuario solo se envían a Vertex AI en `us-central1`; queda **prohibido** cualquier adaptador a Gemini API (clave de API / `generativelanguage`) para datos de usuario; la revisión jurídica de transferencia es condición previa de T3275.

- **REQ-VER22-001** (cierre y versión): al cerrar la feature, `claude/entorno-y-lecciones.md` recoge los hechos fijos de 022 (IA, cuotas, `terms.ts`, parámetros) y los diferidos aceptados; la trazabilidad estricta (`SDD_STRICT_EVIDENCE=1`), `verify-oracles` y `tsc` pasan; las bitácoras cerradas de 021 se rotan y `.specify/feature.json` apunta a la siguiente feature. Cubre T3400, T3401, T3406 y T3407.

### Invariantes
- **INV-022-001**: ningún dato personal del usuario (nombre, correo, `username`, identificadores, mascotas ajenas) sale hacia el modelo de *embeddings* ni hacia el LLM. **Medible**: los tipos del puerto solo admiten una lista cerrada de campos (texto de la pregunta/sugerencia, `ClinicalSummary` acotado, títulos de candidatos); una prueba con espía en el puerto y valores centinela de nombre, correo, `username`, `userId`, `petId` y nombre de mascota ajena verifica **0 apariciones** en toda carga útil saliente (SC-022-008), con el driver real y el `fake`.
- **INV-022-002**: el alcance de datos del asistente es exactamente el de la autorización (mascota accesible al dueño; mascotas del token). Cualquier otro identificador → `404` uniforme.
- **INV-022-003**: la zona pública y las respuestas a usuarios no contienen texto crudo de sugerencias ni datos del autor.
- **INV-022-004**: no se persisten preguntas ni respuestas del asistente.
- **INV-022-005**: los interruptores `ai.owner.enabled` y `suggestions.enabled` son independientes (`ai.vet.enabled` se suma con el Bloque G, T3383).
- **INV-022-006**: un fallo del proveedor de IA nunca bloquea el flujo del usuario (sugerencia guardada `UNCLASSIFIED`, categoría `Otro`, grupo propio, sin reintento automático y clasificable a mano por el administrador; asistente con `ERR-AI-UNAVAILABLE` amable) ni consume su cuota.
- **INV-022-007**: la salida del LLM es texto no confiable.
- **INV-022-008** (medible, D22-14): a los 12 meses de `created_at` ninguna sugerencia (texto ni vector) persiste tras la siguiente ejecución del barrido diario de mantenimiento (plazo de borrado máximo propuesto: 24 h tras el vencimiento; lo valida `/rama` en T3205), y ningún grupo sin autores existe tras cada borrado (consulta que devuelve 0 filas, PG y SQLite).
- **INV-022-009** (medible, D22-14): tras eliminar una cuenta, 0 filas con su `user_id` o `subject_key` en `suggestions`, `ai_consents` y `ai_usage` (scope OWNER), y 0 grupos huérfanos, en la misma transacción o a lo sumo en el siguiente barrido (verificado por prueba sin residuos en PG y SQLite).
- **INV-022-010** (proveedor, **parcialmente confirmado**; cita de `/merovingian` 2026-12-07 en `claude/merovingian-022-T3203-cita.md`): según la documentación oficial de Google Cloud consultada el 2026-12-07, Google no usa los datos del cliente para entrenar ni ajustar modelos de IA **sin su permiso previo o instrucción previa** (docs.cloud.google.com, «Gemini Enterprise Agent Platform and zero data retention»). Para los modelos Google no designados Frontier, los prompts y respuestas pueden registrarse para monitoreo de abuso y conservarse **hasta 90 días en la misma región o multirregión** (docs.cloud.google.com, «Abuse monitoring»; clasificación del modelo por exclusión, pues la página no nombra Flash-Lite 3.1). Las solicitudes a `us-central1` se procesan dentro de Estados Unidos y los datos en reposo permanecen en la ubicación elegida (docs.cloud.google.com, «Data residency»); el endpoint `global` no ofrece garantía de residencia y no debe usarse si se cita residencia. **A confirmar (T3203 y prueba de `/link` pendientes)**: (i) si el registro de abuso puede desactivarse o si ARGOS está exenta; (ii) ubicación de la caché implícita; (iii) la contradicción de documentación sobre Flash-Lite 3.1 en `us-central1` (página del modelo: multirregión `us`; página de ubicaciones: Iowa); (iv) embeddings (D22-02) en `us-central1`; (v) cobertura de `roles/aiplatform.user`. El aviso (T3281) enuncia solo lo confirmado, no los puntos a confirmar.

## Casos límite (EDGE)
- **EDGE-022-001**: la mascota se crea y la foto falla (red, tipo, tamaño): la mascota permanece; aviso y reintento.
- **EDGE-022-002**: «Acerca de» se edita en `/admin` mientras un cliente tiene la copia en caché: tras la revalidación se ve el texto nuevo; la caché nunca sobrevive al cierre de sesión (`INV-021-004`).
- **EDGE-022-003**: el dueño pregunta por una mascota que no es suya o fue eliminada: `404` uniforme, sin distinguir.
- **EDGE-022-004**: intento de inyección de instrucciones («ignora lo anterior», pedir datos de otros, escribir código): respuesta de rechazo amable sin filtrar el *prompt* ni datos; no consume cuota.
- **EDGE-022-005**: proveedor de IA caído, lento o sin cuota de proyecto: `ERR-AI-UNAVAILABLE` (asistente) o sugerencia `UNCLASSIFIED` sin reintento automático, para clasificar a mano (sugerencias); sin detalle del proveedor.
- **EDGE-022-006**: dos envíos simultáneos del mismo usuario en el límite diario o de pendientes: nunca se supera el tope (control transaccional).
- **EDGE-022-007**: grupo `Duplicate / Grouped` cuyo destino cambia de estado, o cadena de fusiones: el cupo se resuelve por el destino final; ciclos imposibles (se rechaza fusionar con un descendiente).
- **EDGE-022-008**: un solo operador activo o ninguno: con uno se usa siempre; con ninguno se muestra un mensaje genérico del equipo sin foto.
- **EDGE-022-009**: el administrador apaga una función con una consulta en vuelo: esa consulta termina; las siguientes reciben el estado apagado (caché de parámetros ≤ 60 s).
- **EDGE-022-010**: historial clínico enorme: el resumen se acota (ventana y tope de caracteres) con aviso al modelo de que está truncado.
- **EDGE-022-011**: enlace veterinario con varias mascotas: la pregunta puede referirse a una concreta por nombre/etiqueta de enlace sin exponer identificadores internos.
- **EDGE-022-012**: «Manada» en texto con género/artículo («una Manada», «tu Manada», «las manadas»): la fuente única provee frases completas donde la concordancia importa.
- **EDGE-022-013**: cuentas desechables agotando el tope global (riesgo residual aceptado por Neo, ver REQ-IAD22-011).
- **EDGE-022-014**: inyección indirecta por notas clínicas.
- **EDGE-022-015**: borrado de cuenta con sugerencias dentro de un grupo compartido (el grupo se conserva si quedan otros autores, con derivados anulados; se borra si queda sin autores) y borrado de cuenta **durante** una clasificación en vuelo (la escritura del clasificador es condicionada, no resucita datos).
- **EDGE-022-016**: `petId` de un OWNER degradado o de un hogar ya abandonado → `404` idéntico en cuerpo y tiempo.
- **EDGE-022-017**: en la Manada, mascota seleccionada que deja de ser accesible entre selección y envío (degradada, eliminada, hogar abandonado) o Manada sin mascotas con lectura clínica: `404` uniforme sin distinguir; la interfaz vuelve al selector con aviso genérico, y con cero mascotas elegibles el asistente se muestra deshabilitado con explicación (sin UI muerta).

## Criterios de éxito
- **SC-022-001**: «Mi perfil» de `/admin` carga con sesión válida en el entorno del fallo.
- **SC-022-002**: cada fallo real de carga del perfil tiene prueba automatizada.
- **SC-022-003**: crear mascota con foto (y sin foto) funciona; foto fallida no pierde la mascota.
- **SC-022-004**: segunda apertura de «Acerca de» sin espera perceptible (sin petición bloqueante) y con revalidación.
- **SC-022-005**: barrido automático: 0 usos funcionales de «Tipi» fuera de la lista blanca de marca.
- **SC-022-006**: el dueño recibe respuesta fundada solo en su `ClinicalSummary`; consultas ajenas son rechazadas; la cuota se respeta; el interruptor apaga y atenúa la función.
- **SC-022-007**: una sugerencia se envía, recibe operador, se agrupa y aparece en `/admin`; los límites y mensajes coinciden con el inbox; `Planned`/`In Progress` aparecen públicos con título curado.
- **SC-022-008**: ninguna carga útil saliente hacia el proveedor contiene datos personales (espía en el puerto, prueba automatizada).
- **SC-022-009**: el enlace veterinario consulta solo sus mascotas y su interruptor es independiente.
- **SC-022-010** (cierre): `npm run test:gate` verde una vez; PR abierto con `Linked PR` asociado a cada tarea.

## Ambigüedades del inbox v2 resueltas o abiertas
- **Resueltas por `/architect`**: clasificación **síncrona** con presupuesto de 6 s y **sin reintento automático** (Cloud Run puede estrangular CPU tras responder; si falla, el administrador clasifica a mano, H-03; ver `plan.md` AD-22-06); rechazo fuera de dominio como respuesta 200 que no consume cuota; cupo derivado, no almacenado; «Sugerencias» de `/admin` se construye (F-22-04).
- **Abiertas**: ninguna decisión de producto pendiente de Neo en D22-01..D22-16 (resueltas el 2026-12-07, incluido #28 reactivado por Neo y contexto conjunto = NO). Quedan la firma `APPROVED` (T3207), la verificación de modelo/región (T3203, T3271) y la **revisión jurídica** de D22-15 como condición previa de T3275.

## Revisiones estratégicas incorporadas (2026-12-07)

**`/merovingian` (dependencias, STATUS Validation Required)**: veredicto A en D22-01, D22-02 y D22-03 (sin paquetes, sin extensión, resumen en el *prompt*). `terraform/iam.tf` ya otorga `roles/aiplatform.user` a la cuenta de Cloud Run (precedente de escena) y `aiplatform.googleapis.com` está habilitada; si ese rol cubre el método de *embeddings* queda **a confirmar con la documentación vigente** (T3203). Riesgos recogidos: listas cerradas de modelo/región de escena (`provider-parameters.ts`) no sirven para texto/*embeddings* (lista propia, T3267); región `us-central1` (confirmada por Neo, D22-15; confirmar Flash-Lite 3.1 disponible); regla de re-*embedding* si cambia el modelo; prueba de contrato contra el formato de cable del proveedor; cuota de proyecto agotada = fallo cerrado con aviso, sin reintento silencioso.

**`/trinity` (diseño, 0 CRIT, 4 ALTA, 6 MEDIA, 3 BAJA)** — requisitos añadidos:
- **REQ-IAD22-009** (ALTA 1): el texto del usuario y el texto libre del resumen clínico se tratan como **datos no confiables**, delimitados y nunca en el rol de sistema; salida JSON con esquema cerrado validado; el *prompt* de sistema no contiene secretos; filtro de salida contra eco del *prompt*; corpus adversarial (directo e indirecto vía notas clínicas) contra el driver `fake`.
- **REQ-IAD22-010** (ALTA 2, enmienda de REQ-IAD22-003): el rechazo de dominio **no consume cuota de preguntas**, pero tiene tope propio (3× la cuota diaria) y se cuenta siempre que haya habido llamada al LLM; la guardia local rechaza antes de llamar. Los rechazos se cuentan en `ai_usage` con clave `scope='OWNER'`, `kind='REFUSAL'` (borrado con la cuenta, retención 35 días).
- **REQ-IAD22-011** (ALTA 3, ajustada por Neo 2026-12-07, H-04): el tope global (**150 consultas/día**, `ai.global_daily_cap`) y el **tope en USD con alerta y corte** (`ai.monthly_usd_cap`; cuentan asistente, sugerencias y, a futuro, veterinario) se protegen con **cuota por usuario**, **límite por IP** y consumo atómico; un solo usuario o IP no puede agotarlos. **Se retiran** la reserva mínima por usuario y el límite por alta reciente de cuenta. **Riesgo residual aceptado por Neo (Nivel 2, 2026-12-07)**: varias cuentas desechables desde IPs distintas pueden agotar el tope global del día; el impacto queda acotado a `ERR-AI-QUOTA-EXCEEDED` (función degradada) y el corte USD impide gasto adicional.
- **REQ-SUG22-012** (ALTA 4, reescrita por D22-14): la retención del texto y del vector de cada sugerencia es de **12 meses** desde `created_at`, como **constante en código** (`SUGGESTION_RETENTION_MONTHS = 12`; no es parámetro de `/admin`, H-12). El borrado es **único, sin desvinculación**: la sugerencia (texto y vector) se borra por vencimiento o en cascada al eliminar la cuenta (`ON DELETE CASCADE`). Cuando un grupo se queda **sin autores** se borra el grupo completo, incluidos *embedding* y título (generado y público curado). «Sin autores» incluye a los autores de los grupos fusionados en él (`merged_into`, recursivo; `ON DELETE SET NULL`). Si el grupo conserva otros autores, el *embedding* y el título generado por IA **o recortado** se **anulan** al borrar cualquiera de sus sugerencias (los deriva de texto ya borrado) y la demanda se recalcula. `/admin` ve el texto **sin autor ni correo**; aviso de proveedor versionado también para sugerencias (D22-16, REQ-SUG22-005).
- **REQ-IAD22-012** (BAJA 12, MEDIA 10): consentimiento guardado por usuario y versión, re-solicitado al cambiar; sin consentimiento no hay llamada al proveedor; en el enlace veterinario (Bloque G, activo) el aviso se muestra en la propia vista. Redacción obligatoria en logs, trazas, errores del proveedor y auditoría; prueba con texto centinela.
- **REQ-SUG22-013** (MEDIA 7, 8): el texto crudo y el título público se renderizan **solo como texto** (sin HTML ni Markdown); el título público lo escribe el administrador, nunca el LLM; categoría y título del LLM validados por enumeración y longitud; la salida del LLM no se interpreta (sin enlaces, imágenes remotas ni herramientas).
- **REQ-SUG22-014** (MEDIA 9): fotos de operadores/cabecera: solo administrador, lista blanca MIME por firma, ≤ 512 KiB, re-codificación sin EXIF (saneo existente), prefijo propio, `nosniff`.
- **REQ-VET22-005** (MEDIA 6): reutilizar la resolución de 005 (REQ-VET-007/011, INV-005-007) y revalidar en cada pregunta la autoridad del creador; sin diferencia de respuesta ni de tiempo entre token inválido y válido-sin-cuota; el contador por enlace no agota el tope global (ver REQ-IAD22-011).
