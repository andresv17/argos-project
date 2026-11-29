# Research: Feature 015 (Invitaciones, Cuidador 2.0, Ficha QR y gobernanza /admin)

**Estado**: `DRAFT` · Hallazgos verificados en disco en `e5878bc`. Lo no verificado se marca **HIPÓTESIS**.

## 1. `#110` Sesión «zombie» tras reiniciar el navegador
- **Hecho**: cookie `argos_session` `HttpOnly`, `SameSite=Strict`, `Max-Age` 24 h (`session-auth.ts`); inactividad 30 min en servidor (`REQ-AUTH2-001`). Sobrevive al reinicio mientras el servidor la considere vigente.
- **Hecho**: `session.tsx` llama `GET /auth/me` una vez y trata **cualquier** error como `ANONYMOUS`; no hay reacción a un `401` posterior. `api.ts` expone `unwrap` y `ApiProblem` sin middleware global.
- **Hecho**: la cabecera CSRF `X-Argos-Request` es un valor constante (`CSRF_PARAMS`), no un token por sesión: no hay estado CSRF que se desincronice al reiniciar.
- **HIPÓTESIS (confirmar en T2011)**: el «zombie» es (a) sesión invalidada/vencida en servidor mientras la SPA conserva `AUTHENTICATED` (cada acción devuelve `401` sin limpieza) o (b) un fallo transitorio de `/auth/me` tratado como anónimo, con la UI mostrando restos en memoria. Si la prueba roja no reproduce ninguna, volver a `/architect` (Caso B) antes de implementar.
- **Alternativa descartada**: sondeo o renovación al foco (contradice `INV-AUTH2-002`, regla permanente de 014).
- **Dictamen**: `/trinity` (T2002); `/lock` (T2004).

## 2. `#97` Teléfono, QR y A6
- **Hecho**: PR #100/#102/#116 ya dejaron la hoja A6 bajo `body` por portal, `@page qr-a6`, `body.printing-qr` y descarga por `data:`/canvas. **No se rehace.**
- **Hecho**: `SessionState` no tiene `refresh`; sí `setUser`. `AccountPhone` actualiza su propio estado (`setValue`, `setSaved`) pero no el contexto.
- **Pendiente verificable**: la previsualización visible (`qrSrc` ya existe en el estado de `EmergencyCard`) y el conteo de páginas impresas (nunca medido con PDF; HIPÓTESIS: ya sale en 1 página por `display:none` global bajo `body.printing-qr`; la prueba T2025 lo confirma o falla).
- **Prefijos telefónicos** (lista corta, `Q15-02`): `+57`, `+52`, `+1`, `+34`, `+54`, `+56`, `+51`, `+593`; prefijo más largo coincidente para descomponer (`+593` antes que `+5`).

## 3. `#88` Invitaciones enviadas y autocompletado
- **Hecho**: Tipis ya tienen `searchInvitees` con límite de 30 por minuto y por usuario, y `cancelInvitation`. Co-propiedad: `REQ-OWN12-002` y `INV-OWN12-004` (respuesta uniforme, residual de oráculo aceptado por Neo, 5 intentos por día).
- **Riesgo**: un autocompletado de co-propiedad escala el oráculo de existencia de `username` de 5 intentos/día a 30 consultas/min. Mitigación en `Q15-03` (mínimo 3 caracteres, prefijo, tope de 8, solo `ACTIVE`, límite existente, solo titulares). Con 3 caracteres y 8 resultados por consulta, un atacante autenticado puede enumerar prefijos: se acepta como residual de la opción A o se evita con B/C; decide Neo.
- **Datos**: la lista saliente no requiere tabla nueva (`pet_co_owners` e invitaciones de hogar ya guardan estado, fechas y vida de datos efímeros `E-3`).

## 4. `#89` Modo Cuidador
- `nextCareOccurrence(routines, nowMs, horizonDays)` es pura y probada (014). Se **importa**; prohibido duplicar. `MAX_ROUTINES_PER_PET = 20` y `MAX_ROUTINE_ROWS_PER_PET = 100` ya están en dominio. Sin contrato nuevo.

## 5. `#90` Enlace temporal
- **Patrón reutilizado**: token de 32 bytes `base64url`, `SHA-256` en el dominio (`hashToken`), comparación en tiempo constante, ruta pública con 404 uniforme (`REQ-VET-003`, `INV-005-007`).
- **Diferencia con el enlace veterinario**: este **escribe** (registra tomas). De ahí la autoría por enlace, la tasa por token y la ventana de reversión de 10 minutos (`CARE_LOG_UNDO_MINUTES`).
- **Autoría**: `care_log_entries` hoy referencia al usuario autor. Se añade `performed_by_link_id` (nullable, FK `SET NULL`) y `performed_by_label` (snapshot) con `CHECK` «exactamente una autoría»; migración aditiva en dos pasos para despliegue rodante.
- **Token en URL**: aparece en la ruta (`/c/{token}` y `/api/care-links/{token}`); mitigaciones: redacción en el logger, `Referrer-Policy: no-referrer`, `history.replaceState`, `noindex`, `no-store`. Un POST con el token en cuerpo es una alternativa más segura frente a logs, pero rompe la apertura por simple enlace; se mantiene la ruta (decisión de trabajo, a validar por `/trinity`).
- **Alcance clínico** (`/maggie`, T2051): registrar medicación sin cuenta; HIPÓTESIS: el aviso «Registrar la toma no la impide» de 012 se conserva en la vista pública.
- **Alternativas descartadas**: enlace con PIN adicional (fricción), cuenta temporal (contradice el objetivo), JWT firmado sin estado (no revocable al instante).

## 6. `#91` Gobernanza
- **Parámetro**: el catálogo de `/admin` es cerrado (6 claves); añadir una exige tocar catálogo, siembra y contrato (`INV-CFG9-003`). `platform_parameters` guarda texto: **sin migración**.
- **Cambio de defecto**: sembrar 30 en vez de 14 cambia el comportamiento vigente (`absence-trigger.ts:61`); si Neo elige `Q15-09` = A debe confirmarlo explícitamente.
- **`person_id`**: ya existe con `CHECK` 8–64 y `UNIQUE` parcial (`0037` SQLite, `0033` PG); solo falta superficie en `/admin` y auditoría truncada.
- **Admin único**: la regla de 012 «el árbitro no es parte» y el control dual fallan cerrado sin `person_id`. La vía solitaria es una excepción acotada: solo raíz, doble step-up, ventana extendida (`Q15-10`), cancelable, tope de rehabilitaciones y transición automática a dual por conteo en lectura.

## 7. `#111` Versión, métricas y fuentes
- **Versión**: `package.json#version`; política pre-1.0 en `Q15-14`.
- **Métricas**: `COUNT` agregado; cache de servidor; umbral y redondeo evitan inferencia por diferencias.
- **Visitas**: tabla `(src, día)` con `UPSERT`; sin IP/agente/cookie; la tasa por IP usa estructura efímera en memoria (no persistida).
- **QR promocional**: reutiliza el codificador propio de 012 y la descarga por `data:` URI (lección PR #102).

## 8. Decisiones registradas como `Q15-NN`
Ver `spec.md` (última sección): Q15-01..Q15-14, todas **ABIERTAS**.
