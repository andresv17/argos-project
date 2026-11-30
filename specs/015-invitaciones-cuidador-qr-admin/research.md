# Research: Feature 015 (Invitaciones, Cuidador 2.0, Ficha QR y gobernanza /admin)

**Estado**: `DRAFT` · Hallazgos verificados en disco en `e5878bc`. Lo no verificado se marca **HIPÓTESIS**.

## 1. `#110` Sesión «zombie» tras reiniciar el navegador
- **Hecho**: cookie `argos_session` `HttpOnly`, `SameSite=Strict`, `Max-Age` 24 h (`session-auth.ts`); inactividad 30 min en servidor (`REQ-AUTH2-001`). Sobrevive al reinicio mientras el servidor la considere vigente.
- **Hecho**: `session.tsx` llama `GET /auth/me` una vez y trata **cualquier** error como `ANONYMOUS`; no hay reacción a un `401` posterior. `api.ts` expone `unwrap` y `ApiProblem` sin middleware global.
- **Hecho**: la cabecera CSRF `X-Argos-Request` es un valor constante (`CSRF_PARAMS`), no un token por sesión: no hay estado CSRF que se desincronice al reiniciar.
- **Causa raíz confirmada en disco (`/architect`, 2026-11-29, HEAD `8aab1b5`; T2011 rojo `8aab1b5`)**: (1) `session.tsx:48-59`: `GET /auth/me` solo distingue `.then` (200 → `AUTHENTICATED`, líneas 49-54) y `.catch(() => ANONYMOUS)` (líneas 55-59) **sin mirar el código**: red caída y `5xx` se tratan como anónimo (falta el estado «no verificada»; `REQ-SES15-004`). (2) `api.ts:17-19` (`createWebApi` = `createApiClient(baseUrl)` sin `client.use` de middleware; el único `use` está en `createRawTransport`, `api.ts:32-37`, y solo conserva una copia de la respuesta) y `api.ts:113-122` (`unwrap` lanza `ApiProblem` con `result.error`/`!response.ok` sin tocar el estado de sesión): no existe reacción global al `401`. (3) Consecuencia: un `401` tras un `200` en `/auth/me` deja `status = 'AUTHENTICATED'` (zombie, `EDGE-015-001`): cada acción falla y la UI conserva datos y rutas autenticadas. (4) No existe contador de generación ni comparación de identidad (`session.tsx:42-44` solo guarda `user`, `status`, `times`; `grep sessionGeneration` en `src/` sin resultados): `EDGE-015-042/043` sin cobertura. (5) Servidor: `GET /auth/me` y `GET /pets` no fijan `Cache-Control` (`auth.routes.ts` y `pets.routes.ts` sin `no-store`; solo `care.routes.ts:46` lo hace): `EDGE-015-044`. Las hipótesis (a) y (b) de abajo quedan **ambas confirmadas** por lectura; no contradice el contrato de sesión (`REQ-SES15-001`): **no es Caso B**. Diseño del arreglo: `ADR-015-14` (`plan.md`).
- ~~HIPÓTESIS (confirmar en T2011)~~ (resuelta arriba): el «zombie» es (a) sesión invalidada/vencida en servidor mientras la SPA conserva `AUTHENTICATED` (cada acción devuelve `401` sin limpieza) o (b) un fallo transitorio de `/auth/me` tratado como anónimo, con la UI mostrando restos en memoria. Si la prueba roja no reproduce ninguna, volver a `/architect` (Caso B) antes de implementar.
- **Alternativa descartada**: sondeo o renovación al foco (contradice `INV-AUTH2-002`, regla permanente de 014).
- **Dictamen**: `/trinity` (T2002); `/lock` (T2004).

## 2. `#97` Teléfono, QR y A6
- **Hecho**: PR #100/#102/#116 ya dejaron la hoja A6 bajo `body` por portal, `@page qr-a6`, `body.printing-qr` y descarga por `data:`/canvas. **No se rehace.**
- **Hecho**: `SessionState` no tiene `refresh`; sí `setUser`. `AccountPhone` actualiza su propio estado (`setValue`, `setSaved`) pero no el contexto.
- **Pendiente verificable**: la previsualización visible (`qrSrc` ya existe en el estado de `EmergencyCard`) y el conteo de páginas impresas (nunca medido con PDF; HIPÓTESIS: ya sale en 1 página por `display:none` global bajo `body.printing-qr`; la prueba T2025 lo confirma o falla).
- **Prefijos telefónicos** (lista corta, `Q15-02`): `+57`, `+52`, `+1`, `+34`, `+54`, `+56`, `+51`, `+593`; prefijo más largo coincidente para descomponer (`+593` antes que `+5`).

## 3. `#88` Invitaciones enviadas y autocompletado
- **Hecho**: Tipis ya tienen `searchInvitees` con límite de 30 por minuto y por usuario, y `cancelInvitation`. Co-propiedad: `REQ-OWN12-002` y `INV-OWN12-004` (respuesta uniforme, residual de oráculo aceptado por Neo, 5 intentos por día).
- **Riesgo**: un autocompletado de co-propiedad escala el oráculo de existencia de `username` de 5 intentos/día a 30 consultas/min (un barrido de 17 576 prefijos de 3 letras tardaría ~10 h, `EDGE-015-055`). Mitigación en `Q15-03` (mínimo 3 caracteres, prefijo, tope de 8, solo `ACTIVE`, límite existente, solo titulares) **más tope diario ~300 por usuario e IP** (`D2`, Neo 2026-11-29). La lista saliente era un segundo oráculo (fila solo para destinos reales): ahora toda invitación aceptada con `202` deja una fila uniforme (`INV-INV15-001`).
- **Datos**: la lista de filas reales sale de tablas existentes (`pet_co_owners` e invitaciones de hogar guardan estado, fechas y vida de datos efímeros `E-3`); las filas uniformes de destinos no resueltos requieren la tabla aditiva `co_owner_invitation_unresolved` (`data-model.md`).

## 4. `#89` Modo Cuidador
- `nextCareOccurrence(routines, nowMs, horizonDays)` es pura y probada (014). Se **importa**; prohibido duplicar. `MAX_ROUTINES_PER_PET = 20` y `MAX_ROUTINE_ROWS_PER_PET = 100` ya están en dominio. Sin contrato nuevo.

## 5. `#90` Enlace temporal
- **Patrón reutilizado**: token de 32 bytes `base64url`, `SHA-256` en el dominio (`hashToken`), comparación en tiempo constante, ruta pública con 404 uniforme (`REQ-VET-003`, `INV-005-007`).
- **Diferencia con el enlace veterinario**: este **escribe** (registra tomas). De ahí la autoría por enlace, la tasa por token y la ventana de reversión de 10 minutos (`CARE_LOG_UNDO_MINUTES`).
- **Autoría**: `care_log_entries` hoy referencia al usuario autor. Se añade `performed_by_link_id` (nullable, FK `SET NULL`) y `performed_by_label` (snapshot) con `CHECK` de tres casos válidos (usuario | enlace | anonimizada), ver data-model.md:44; migración aditiva en dos pasos para despliegue rodante.
- **Token en URL (resuelto por `D5` = A, Neo 2026-11-29)**: el token va en el **fragmento** `/c/#<token>` (el navegador no lo envía al servidor ni en `Referer`) y la SPA lo envía en el **cuerpo** de `POST /api/care-links/open|log|log/revert`; ya no aparece en ninguna ruta. Se mantiene la redacción por forma de `/c/<seg>` y `/api/care-links/<seg>`, `Referrer-Policy: no-referrer`, `history.replaceState`, `noindex` y `no-store` en toda respuesta del espacio.
- **Alcance clínico** (`/maggie`, T2051): registrar medicación sin cuenta; HIPÓTESIS: el aviso «Registrar la toma no la impide» de 012 se conserva en la vista pública.
- **Alternativas descartadas**: enlace con PIN adicional (fricción), cuenta temporal (contradice el objetivo), JWT firmado sin estado (no revocable al instante).

## 6. `#91` Gobernanza
- **Parámetro**: el catálogo de `/admin` es cerrado (6 claves); añadir una exige tocar catálogo, siembra y contrato (`INV-CFG9-003`). `platform_parameters` guarda texto: **sin migración**.
- **Cambio de defecto**: sembrar 30 en vez de 14 cambia el comportamiento vigente (`absence-trigger.ts:61`); si Neo elige `Q15-09` = A debe confirmarlo explícitamente.
- **`person_id`**: ya existe con `CHECK` 8–64 y `UNIQUE` parcial (`0037` SQLite, `0033` PG); solo falta superficie en `/admin` y auditoría enmascarada (solo si longitud ≥ 24; `H-08`).
- **Admin único**: la regla de 012 «el árbitro no es parte» y el control dual fallan cerrado sin `person_id`. La vía solitaria es una excepción acotada: solo raíz, doble step-up, ventana extendida (`Q15-10`), cancelable, tope de rehabilitaciones y transición automática a dual por conteo en lectura.

## 7. `#111` Versión, métricas y fuentes
- **Versión**: `package.json#version`; política pre-1.0 en `Q15-14`.
- **Métricas**: `COUNT` agregado; cache de servidor; umbral y redondeo evitan inferencia por diferencias.
- **Visitas**: tabla `(src, día)` con `UPSERT`; sin IP/agente/cookie; la tasa por IP usa estructura efímera en memoria (no persistida).
- **QR promocional**: reutiliza el codificador propio de 012 y la descarga por `data:` URI (lección PR #102).

## 8. Decisiones registradas como `Q15-NN`
Ver `spec.md` (última sección): Q15-01..Q15-14, **resueltas por Neo** (todas A salvo `Q15-10` = B) y adenda `D1..D9` (2026-11-29).
