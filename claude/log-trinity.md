# Bitácora de Trinity


## 2026-11-10 — Checkpoint F4 (insumo de seguridad, Feature 002)
- Entregado `.specify/memory/audits/f4-insumo-trinity-seguridad.md`: sesiones (cambios propuestos a STATE-AUTH-SESSION-001, sin editarla), auditoría HMAC/SHA-256, respaldo (token y no escalada).
- 14 PROPUESTAS (P-01..P-14), 7 vectores nuevos (V10..V16), 6 decisiones para Neo (D1..D6). Sin edición de specs/contratos/src; sin commit.

## 2026-11-11 — Checkpoint T223 (vectores sesión expirada y CSRF, Feature 002)
- `session-csrf.security.spec.ts`: 14/14 pasan; sin it.skip/it.todo/toBeTruthy. Mutación 1 (quitar EXPIRED_IDLE en `src/domain/auth/session-policy.ts`): fallan 3. Mutación 2 (anular la comprobación en `csrf-guard.ts`): fallan 4.
- Ambos archivos restaurados idénticos (hash y git diff vacíos); 14/14 de nuevo. Sin vectores débiles. Sin commit ni marca de tarea.

## 2026-11-14 — T302 batería V1..V16 (Feature 002, Fase 8 ola 2)
- `npx vitest run tests/security`: 13 archivos, 267/267 estable (6 corridas); un fallo transitorio de V14 D1 durante edición concurrente de Keymaker (mtime 16:28:39), no reproducible.
- SAST: Semgrep no instalado (no se instaló); grep manual de las 4 reglas sobre src/: 0 coincidencias; npm audit: 0 vulnerabilidades.
- Hallazgos: Caso A solo M-1 (V9 con 1 prueba); Caso B ninguno. Informe: `claude/hallazgos-t302-trinity.md`. Sin cambios en src/specs/tests; sin commit; T302 sin marcar.

## 2026-11-18 — Revisión de seguridad del diseño de la feature 006 (escena pixel art)
- Auditoría de solo lectura de plan.md, spec.md y contracts/ (openapi, schemas, errors, state-machines) de specs/006; contraste con oidc-verify.ts y maintenance-routes.ts. Informe: `.specify/memory/audits/trinity-006-diseno.md`.
- Hallazgos: 0 CRÍTICO, 3 ALTO (H-TRI-006-01 worker sin igualdad de email/audiencia propia; -02 DoS económico por intentos fallidos y cuotas por alcance; -03 normalizador por lista negra), 8 MEDIO, 5 BAJO. NFR-ESC6-001 no queda acotado hasta resolver -02.
- Sin cambios a specs/src/tests, sin commit ni push; STATUS Validation Required para Morpheus/Architect.

## 2026-11-20 — T955 parte seguridad (Fase 14, Vertex + token metadata)
Auditados metadata-token-client.ts y vertex-scene-image-generator.adapter.ts. Dictamen PASS CON OBS (1 BAJO, 3 OBS; 0 CRITICO/ALTO/MEDIO). SAST: semgrep no disponible; scan-secrets 0 hallazgos, tsc 0. Acta: .specify/memory/audits/trinity-006-fase14-vertex.md. Sin ediciones en src/specs/tests.

## 2026-11-21 — T1193 (Feature 008, #24): enumeración, tiempos, fuerza bruta, logs y caché de searchInvitees
- Auditoría de solo lectura de SearchInviteesUseCase, invitee-search.ts, limitador, ruta y cloud-logging. Acta: `.specify/memory/audits/trinity-008-T1193-enumeracion.md`. Dictamen PASS CON OBS (1 MEDIO: limitador en memoria con max 2 instancias; 2 BAJO: rotación de IP/cuentas y URL en log de plataforma Cloud Run).
- Pruebas: t1188 15/15; tests/security 413/413. Sin cambios en src/specs/tests; sin commit; T1193 sin marcar.

## 2026-11-21 — T1133 (Feature 008, #17): seguridad de la vinculación de Google
- Auditoría de solo lectura de google-auth.routes.ts y google-auth-use-cases.ts. Nuevo `tests/security/t1133-vinculacion-google-008.security.spec.ts` (29 pruebas: V-A pre-hijacking, V-B CSRF de startGoogleLink/callback/username, V-C uniformidad y enumeración, V-D coste determinista sin reloj de pared). 29/29 en 3 corridas; tests/security 24 archivos 457/457; flujo Google existente 78/78; tsc 0; verify-oracles OK.
- Dictamen PASS CON OBS: 0 defectos de producción; OBS-1 coste del callback desigual por diseño (fallos previos al canje no llaman a Google), OBS-2 riesgo residual DEUDA-008-GOOGLE-LINK-2STEP (cookie argos_oauth sin prefijo __Host- y callback sin prueba de posesión de la sesión). Sin cambios en src/specs/tasks; sin commit; T1133 sin marcar.

## 2026-11-21 — T1133 ajustes de Oracle (Feature 008, #17)
- V-B1: 6 rechazos CSRF (> MAX_FAILED_ATTEMPTS=5) antes del login correcto (200). V-A7: título honesto (inactividad 31 min) y aserción de code. V-D4: título acotado a límite de /link.
- Aserciones exactas: V-A6 (422/422/401/422 con code), V-A8 204, V-C4 400 ERR-AUTH-GOOGLE-FAILED sin sesión ni identidad, V-C5 401 ERR-AUTH-INVALID-CREDENTIALS y cuerpo igual salvo instance. 29/29 x3, tsc 0, verify-oracles OK. Sin src/specs; sin commit.

## 2026-11-21 — T1185 (Feature 008, #21): biografía como texto libre (XSS, inyección en el API, privacidad, escena)
- Auditoría de solo lectura de PetDashboard/PetForm/PetCards, pet-invariants, rutas de mascota, respaldo, resumen veterinario y módulos de escena. Nuevo `tests/security/t1185-biografia-texto-libre-008.security.spec.ts` (45 pruebas: V-A XSS con 6 cargas en ficha y campo, sin innerHTML en src/presentation; V-B tipos, control C0/DEL, 280 por puntos de código, 1 MiB, recorte/vacío; V-C no en logs, auditoría, resumen veterinario, listado ni a terceros; V-D la biografía solo en módulos de ficha/persistencia/respaldo, no en escena ni IA, buildImagePrompt la ignora).
- Dictamen PASS CON OBS: 0 defectos ALTO/MEDIO. OBS BAJO: NEL U+0085, LS U+2028 y RLO U+202E pasan el patrón (solo excluye C0 y DEL); inertes al mostrarse, pero permiten salto de línea Unicode y spoofing visual en una línea «sin saltos». t1185 45/45 x3, tests/security + t1182 + t1183 518/518, tsc 0, verify-oracles OK. Sin cambios en src/specs; sin commit; T1185 sin marcar.

## 2026-11-23 — T1222 (009, deuda #17) auditoría AppSec
- Acta: .specify/memory/audits/trinity-009-T1222-reautenticacion.md. Veredicto PASS CON CAMBIOS (0 ALTO, 1 MEDIO TRI-01 auth_time de Google real, 6 BAJO).
- Pruebas t1218 + t1130: 30/30 verdes. Sin cambios de código.
- 409 detail con nombres de hogares: aceptable; ruta de borrado sin rate limit: proponer bucket por usuario (TRI-02).

## 2026-11-23 — T1238 (009) AppSec portal /admin
- Acta: .specify/memory/audits/trinity-009-T1238.md. Semgrep 1.186.0 sobre archivos admin: 0 hallazgos.
- Nueva suite tests/security/t1238-portal-admin-009.security.spec.ts: 28/28 verdes (7 vectores); tests/security completo 537/537.
- Hallazgos: 0 ALTO/MEDIO; 4 BAJO/INFO (origen tras sesión, docstring 1.1.0, límite por instancia, trustProxy a confirmar). Sin cambios en src/.
- Enjambre /sentinels no corrido.

## 2026-11-23 — T1252 (009, #18) AppSec Fase 4
- Acta: .specify/memory/audits/trinity-009-T1252.md. PASS CON OBS: CAS atomico, rol admin, CSRF global, guarda ACTIVE y respuestas sin fuga OK; Semgrep (reglas repo) 0 hallazgos; t1245/t1247/t1288 45/45.
- OBS BAJO: sin Origin en POST approve/reject; 409 de registro no consume cupo (sondeo de username sin tope); limite en memoria por instancia. trustProxy=1 salto en Cloud (server.ts:233). Sin cambios de codigo.

## 2026-11-23 — T1271 (009, #20) AppSec Fase 5b (parte /trinity)
- Acta: .specify/memory/audits/trinity-009-T1271-fase5b.md. PASS CON OBS (0 CRITICO/ALTO, 1 MEDIO, 5 BAJO). Solo lectura; sin [x], sin commit.
- Semgrep (reglas repo) sobre dirs T1271 y src/: 2 hallazgos entropia (server.ts:167 nuevo Date.now(); SessionExpiryNotice.tsx:15 de 5a) => CI rojo hasta inyectar reloj o nosemgrep justificado. tests/security 574/574.
- SSRF, CSRF/IDOR, privacidad y tope 5 USD sin defecto; prompt.blocks aun no alcanzable (isCanonical false, runtime usa defecto): reauditar al cablear.

## 2026-11-24 T1418 (010, Bloque C) revisión IP/XFF
- Solo lectura; verificación empírica con Fastify inject en scratchpad (sin tocar repo).
- HOPS=2 detrás de Cloudflare CUMPLE; run.app directo RIESGO ACEPTADO con hallazgos nuevos H-T1418-01 (IPv6 /64), -02 (claves/memoria de limitadores), -03 (DoS dirigido admin).
- Dictamen: .specify/memory/audits/trinity-010-T1418-ip-xff-2026-11-24.md. Pendiente: decisión de Neo y /sentinels.

## 2026-11-25 T1432 (010, Bloque E) AppSec «Acerca de» (parte /trinity)
- Acta: .specify/memory/audits/trinity-010-T1432-about-2026-11-25.md. PASS CON CAMBIOS: 0 CRIT/ALTO, 2 MED de compuerta, 3 BAJO, 2 INFO. Solo lectura; sin [x], sin push.
- XSS (render web + sanitizador), CSRF/404 uniforme, SSRF (sin fetch remoto), rutas no expuestas, fotos hostiles y EXIF/XMP/tEXt (PNG/WebP/JPEG) PASS con sondas propias.
- MED: Semgrep (reglas repo) 2 blocking dangerouslySetInnerHTML en AboutPage:37 y AboutPanel:213 (CI rojo); tests/security 639 ok/2 rojas (t1185 y ui-invitation-logs) por T1431. Pruebas about 108/108.

## 2026-11-25 T1505 (011) AppSec roles de plataforma/delegados/2FA
- Acta: .specify/memory/audits/trinity-011-T1505-appsec-2026-11-25.md. Aceptable con cambios: 0 CRIT, 2 ALTO (invitación sin ancla; último SUPER_ADMIN con carrera/lista vacía), 5 MED, 2 BAJO, 1 INFO.
- Verificado en src: sin roles, sin lectura de amr/acr/hd; EDGE-011-004 contradice el código (deniega si el correo cambia). Recomendación D11-02: sin 2FA técnico ahora, controles operativos y compensatorios. Solo lectura; sin [x], sin push.
## 2026-11-25 K-2 (011) revocación entre gestores
- Acta: .specify/memory/audits/trinity-011-K2-revocacion-2026-11-25.md. No es fallo: REQ-VET-005 (D5-12) y contrato openapi 005 permiten revocar al creador, dueño legal (PET) y dueño/ADMIN del hogar (HOUSEHOLD); mayRevoke lo implementa; 404 uniforme a terceros. Severidad INFO. DEUDA-011-K2 (mostrar "Creado por", cambio de contrato 005 con revisión de privacidad), fuera de #64; no bloquea Bloque A. Solo lectura.
- 2026-11-25 trinity: T1523 (Bloque C #73) saneado inputs_snapshot v2 y retiro del prompt: PASS CON OBS (3 bajos, 1 info). Acta: .specify/memory/audits/trinity-011-T1523-bloqueC-2026-11-25.md. Sin cambios de codigo.
- 2026-11-25 trinity: T1526 (Bloque D #63) AppSec backend roles de plataforma (T1527): PASS CON OBS (3 bajos, 3 info; 0 crit/alto/medio). Derivada UNIQUE(provider,provider_subject) WHERE ACTIVE: segura, sin enumeración ni bloqueo explotable, se recomienda. Acta: .specify/memory/audits/trinity-011-T1526-backend-2026-11-25.md. Sin cambios de código.
- 2026-11-25 trinity: T1534 (Bloque E #31) AppSec ruta GET /shared/{token}/pets/{petId}/avatar: PASS CON OBS (diseño; 1 ALTA TR-1 el avatar se guarda crudo con EXIF, T1535 debe sanear en lectura con stripImageMetadata y fallar cerrado; 2 MEDIA; excepcion INV-005-002 aceptable con condiciones). Acta: .specify/memory/audits/trinity-011-T1534-avatar-2026-11-25.md. Solo lectura, sin codigo.

## 2026-11-25 reverificacion T1534
R-1/R-2/R-3 y TR-1 releidos en spec 005 ENM-005-3.5.0 y OpenAPI getSharedPetAvatar: CUMPLE. Acta actualizada; sin ediciones de codigo ni estados.

- 2026-11-25 [T1535 código] CUMPLE CON RESERVAS; acta trinity-011-T1535-codigo-2026-11-25.md. R-1: <img> real vs credentials:omit de spec; residual cookie aceptado.
- 2026-11-25 Cierre R-1 T1535: CERRADA con evidencia (texto==UI; sin falsa seguridad; INFO getSharedAvatar muerto). Ver acta.

- 2026-11-25 T1555 AppSec avatar de usuario: acta trinity-011-T1555 emitida; CUMPLE CON RESERVAS (4 MEDIAS H-1/H-3/H-6/H-8, 5 BAJAS). Solo lectura.

## 2026-11-25 — AppSec código T1556 (avatar de usuario, #78)
Veredicto CUMPLE CON RESERVAS (R-1 ventana 15 min vs 24 h del anexo, R-2 endurecer prueba de lista fetch, R-3 nota de migración NOT VALID). Excepción fetch de user-avatar-api.ts aceptable. Acta en .specify/memory/audits/trinity-011-T1556-avatar-usuario-codigo-2026-11-25.md.

## 2026-11-26 Fase 0 (012) auditoría de amenazas multidueño/microchip/QR/enlaces
- Acta: .specify/memory/audits/trinity-012-fase0-2026-11-26.md. CUMPLE CON RESERVAS: 6 ALTOS (H-01..H-06), 9 MEDIOS, 4 BAJOS, 2 INFO. Solo lectura; sin [x], sin push.
- Destacados: veto que impide salida/supresión (H-01), disputa destruible por cascada (H-03), teléfono de co-propietario publicado sin opt-in por mascota (H-05), `redactSecrets` no cubre `/e/{token}` (H-06), SC-012-049 vs SC-012-070 (H-12).
- Propone INV-OWN12-001..005, INV-CHP12-001..008, INV-QR12-001..008, INV-VET12-001..004 y textos enmendados de INV-ACC-001/002. qr-encoder.ts aún no existe en disco.

## 2026-11-26 — Re-auditoría dirigida Fase 0 de 012 (MAX_RETRY = 1)
- Acta: .specify/memory/audits/trinity-012-reauditoria-2026-11-26.md. CUMPLE CON RESERVAS: H-01..H-21 cerrados en texto; 9 residuales R-01..R-09. Solo lectura; sin [x], sin push.
- Cifras propuestas: MICROCHIP_LOOKUP_MAX_PER_IP_PER_DAY=30 (CGNAT), GLOBAL=1000/día con alerta al 70 % y sin bloquear altas sin chip. END_CO_OWNERSHIP: NO acotado del todo (R-01: objetivo, precondición objetiva, aviso al afectado, anclaje por mascota).
- Otros destacados: chip liberable al borrar la cuenta durante la disputa (R-05), vida del opt-in de teléfono (R-06), respuesta con el token sin almacenar (R-07).

## 2026-11-26 — Revisión dirigida Fase 0 de 012 (R-02, R-03, R-09, supresión con disputa, PRINCIPAL_ABSENT, designación inválida)
- Acta: .specify/memory/audits/trinity-012-dirigida-2026-11-26.md. R-02 CERRADO CON RESERVA; R-03 ABIERTO (importación de respaldo evade la reserva; apertura de disputa sin precondiciones); R-09 ABIERTO (una cuenta agota el contador global; atomicidad; importación no cuenta).
- PRINCIPAL_ABSENT ABIERTO (ventana móvil de 60 días anula el caso; disparador fabricable; 404 uniforme); designación inválida y supresión con disputa: CERRADO CON RESERVA. Cambios C-1..C-5 listados para /architect; 3 puntos para Neo (preferencia del reclamante al liberar reserva, endurecer N2-R1, mantener variante).
- Solo lectura sobre specs/012; sin [x], APPROVED, commit ni push.

## 2026-11-26 T1612 AppSec contratos Bloque A de 012 (co-propiedad, #22)
- Acta: .specify/memory/audits/trinity-012-T1612-bloqueA-2026-11-26.md. Veredicto APTO CON RESERVAS: 1 ALTA (H-01 OwnerRequestView sin cierre por acción x rol), 9 MEDIAS (oráculo de username por fila INVITED, autorización antes del bloqueo, petId duplicado ruta/cuerpo, 403 sin causa, 204 engañoso en cancel/decline, historial tras LEAVE, purga de 90 días vs trigger_request_ids, disparador fabricable con ~8 días, sin límites de creación), 5 BAJAS, 2 INFO.
- Los 4 códigos derivados no revelan información (reservas en H-03/H-14). Cambios de texto listados para /architect; H-09 requiere decisión de Neo. Solo lectura; sin [x], APPROVED, commit ni push.

## 2026-11-26 T1612 re-verificación dirigida (012, Bloque A)
- Acta: .specify/memory/audits/trinity-012-T1612-reverif-2026-11-26.md. H-01, H-03..H-06, H-08 CERRADOS; H-02, H-07, H-09 CERRADOS CON RESERVA (texto). Global: APTO CON RESERVAS.
- «DELETE_PET nunca cuenta»: correcto, sin abuso; redacción exacta propuesta (ignorar la fila pero contar la prueba de vida del target). Contratos (schema, catálogo, máquina y también OpenAPI openAbsenceDispute) aún con el disparador viejo: no bloquea el veredicto, sí un pase corto de /architect antes de T1613.
- Solo lectura; sin [x], APPROVED/LOCKED, commit ni push.

## 2026-11-27 — Segunda revisión Bloque B v0.3 (012, T1630..T1632)
- Verificados en texto H-A1, H-A3, H-A4, M-1, M-2, M-4, B-5: todos CERRADOS (H-A2 sigue PENDIENTE NEO).
- Nuevos MEDIO: N-1 canal de tiempo en el 202, N-2 subida de evidencia bajo candado global, N-3 step-up y id de administrador sin soporte (DM:66 FK users; 011 sin step-up). Discrepo en registrar el intento bloqueado en su contador.
- Veredicto APTO CON RESERVAS. Acta: `.specify/memory/audits/trinity-012-bloqueB-v03-2026-11-27.md`. Sin cambios en contratos, src ni commit.

## 2026-11-27 — Re-auditoría Bloque B v0.4 (012, T1630..T1632)
- Orden nuevo de openChipDispute sin oráculo ni DoS nuevo; 503 de subida idéntico; 411 y CHIP_MULTIPART sin existencia.
- Cerrados N-2, B-N1, B-N3, B-N4, B-N5; abiertos N-1 y H-A2 (PENDIENTE NEO), N-3 (T1648); B-N2 parcial. Nuevos: 5 BAJO (B-N8..B-N12).
- Veredicto APTO CON RESERVAS. Acta: `.specify/memory/audits/trinity-012-bloqueB-v04-2026-11-27.md`. Sin cambios en contratos ni commit.

## 2026-11-27 — Revisión Bloque C (012, T1651)
- Contratos care.openapi + 3 schemas DRAFT 0.1.0: IDOR, aislamiento por hogar, careUntil, idempotencia por autor, límites H-C1, campos clínicos, H-C3.
- Veredicto APTO CON RESERVAS: 7 MEDIO (mismo autor con status distinto, nivel que revive al reinvitar, borde careUntil, orden 404/403/409, roles READER sin regla, SKIPPED que bloquea, cursor/filtros del historial), 8 BAJO, 3 INFO.
- Acta: `.specify/memory/audits/trinity-012-bloqueC-T1651-2026-11-27.md`. Solo lectura; sin commit.

## 2026-11-27 T1647 (Bloque B, 012)
- Re-auditoria solo lectura de admin-disputes.routes, chip.routes, chip-dispute-admin-views y casos de uso de arbitraje.
- Veredicto APTO CON RESERVAS; T-01 (step-up) = DEUDA-012-ADMIN-STEPUP-PROD; T-02..T-06 menores/info.
- Semgrep (p/typescript + p/security-audit) rc=0, 0 hallazgos; sin script en scripts/.
- Acta: .specify/memory/audits/trinity-012-bloqueB-T1647-2026-11-27.md

## 2026-11-27 T1671 [GOV] seguridad QR Bloque D
- Veredicto CUMPLE CON RESERVAS: T-01 instance constante, T-02 redactSecrets /e/, T-03..T-07 medias.
- Huecos 1..8 decididos; piden Neo: hueco 2 (ADMIN de hogar) y hueco 4 (constantes de tasa privada).
- Acta: .specify/memory/audits/trinity-012-T1671-2026-11-27.md

## 2026-11-27 - T1671 r2 (re-auditoria Bloque D #32, DRAFT 0.2.0)
- Solo lectura. Veredicto CUMPLE CON RESERVAS: T-01..T-10 y huecos 1..8 cerrados en contrato; 0 ALTA.
- Nuevos: N-01 MEDIA (redactSecrets por 43 chars deja pasar tokens truncados/extendidos), N-02 MEDIA (reconciliacion perezosa sin orden/idempotencia; GET que escribe no es riesgo alto), N-03 MEDIA (ediciones de alergias sin aviso derivado), N-04..N-08 BAJA, N-09 INFO.
- Acta: .specify/memory/audits/trinity-012-T1671-r2-2026-11-27.md

## 2026-11-28 T1683 (re-auditoria INV-QR12-001..008, Bloque D, HEAD 6581ea2)
- Solo lectura. Veredicto CUMPLE CON RESERVAS: 0 CRITICA/ALTA/MEDIA de codigo; R-01 = DEUDA-012-TERRAFORM-LOGS-QR (logging.tf sin exclusion; PHONE_HMAC_KEY sin aprovisionar) condicion de release; B-01 sin prueba de Host forjado; B-02 limiter en memoria.
- Semgrep (p/typescript + p/security-audit) 18 archivos, 0 hallazgos; vitest emergency-012 219/219.
- Acta: .specify/memory/audits/trinity-012-T1683-2026-11-28.md

## 2026-11-28 T1691 (revision DRAFT 0.1.0 ENM-005-E, Bloque E #81, HEAD f4f9ed1)
- Solo lectura. Veredicto CUMPLE CON RESERVAS: 0 CRITICA, 1 ALTA, 4 MEDIA, 4 BAJA, 5 INFO. INV-VET12-001..004 cumplidos en lo normativo.
- ALTA-1: el lector actual trata todo scope != PET como HOUSEHOLD (shared-view-use-cases.ts, share-link-use-cases.ts mayRevoke, share-access.ts); un PETS en pod viejo expondria todas las mascotas; anexo §7 ("404 uniforme") es falso. MEDIA: 403 vs 422 oraculo, withdraw 204/404 contradictorio, PET_WITHDRAWN vs CHECK event_type de audit (T1692), lista con 0 visibles.
- Punto abierto 1 (ID repetido): recomiendo ratificar rechazo con mismo 422 (sin uniqueItems en PetIdList).
- Acta: .specify/memory/audits/trinity-012-T1691-2026-11-28.md

## 2026-11-28 T1691 r2 (re-auditoria ENM-005-E DRAFT 0.2.0, Bloque E #81)
- Solo lectura. Veredicto CUMPLE CON RESERVAS: ALTA-1, MEDIA-1..4 y BAJA-1..4 previos cerrados; 0 ALTA nuevas. PN-08 con revocacion del enlace entero: sin oraculo ni fuga.
- Nuevos: MEDIA-N1 (Uuid de 001 solo minusculas: la normalizacion y la prueba LK-06 son inalcanzables), BAJA-N2 (preview vacio vs schema), BAJA-N3 (disparador de rol vs creacion sin candado de hogar), BAJA-N4 (inventario de ramas por scope y bandera sin definir), BAJA-N5 (title no neutro), 4 INFO.
- Acta: .specify/memory/audits/trinity-012-T1691-r2-2026-11-28.md

## 2026-11-28 T1691 r3 (re-auditoria delta ENM-005-E DRAFT 0.2.1, Bloque E #81)
- Solo lectura. Veredicto CUMPLE CON RESERVAS: 0 CRITICA/ALTA/MEDIA, 4 BAJA, 3 INFO. MEDIA-N1 (mayusculas) y BAJA-N2 (vacio vs ausente) cerradas; bandera fail-closed y switch default-deny de las cuatro funciones confirmados contra src/.
- BAJA-R3-1 parseo/semantica de la bandera (loadAppConfig falla con valor invalido, es por proceso no por peticion); R3-2 posicion del chequeo OFF en el orden de errores; R3-3 "ya normalizados" residual en §6; R3-4 inventario §8.5 omite shared-view-use-cases.ts.
- Acta: .specify/memory/audits/trinity-012-T1691-r3-2026-11-28.md

## 2026-11-29 T2002 (dictamen de amenazas Feature 015: #90, #110, #91; HEAD 5143c12)
- Solo lectura sobre spec/plan/contratos 015 + codigo vigente (cloud-logging, security-headers, session-auth, admin-stepup-store). No se edito specs/contracts/src/tests.
- Veredicto CUMPLE CON RESERVAS: 0 BLOQUEANTE, 4 ALTA, 9 MEDIA, 7 BAJA, 4 INFO. ALTA: H-01 redaccion de logs sin /c/ ni /care-links/ (ni `instance` del problem+json); H-02 ex titular conserva el enlace (EDGE-022); H-03 step-up sin acciones nuevas ni emision definida; H-04 desenlace del arbitraje solitario no sellado.
- Acta: claude/trinity-015-2026-11-29.md (tasks.md pide .specify/memory/audits/; Morpheus indico claude/).

## 2026-11-29 T2030 (Bloque C, dictamen anti-enumeracion y lista saliente; HEAD e090388)
- Solo lectura sobre contrato invitations 0.2.0, schema invitations-sent, spec REQ-INV15-001..004, N2=A. Sin ediciones en src/tests/specs.
- CUMPLE CON RESERVAS: 0 BLOQUEANTE, 1 ALTA (marcador N2 vs maxLength 32; Caso B), 4 MEDIA (formato username real vs normalizado, orden de comprobaciones, 403 vs 404, IP efectiva), 3 BAJA.
- Enmascarado debe ser en servidor. Acta: claude/trinity-015-blocC-2026-11-29.md.

## 2026-11-29 Bloque E, revalidación corta N4 (token en cuerpo; HEAD ce21e46)
- Solo lectura sobre contrato care-links 0.2.0, esquema, spec REQ-ENL15-002/007, INV-ENL15-005..010 y cloud-logging/csrf-guard/security-headers. Sin ediciones en src/tests/specs.
- CUMPLE CON RESERVAS: 0 BLOQUEANTE, 0 ALTA, 2 MEDIA (redactor y campo `token` sin implementar; norma de memoria para la SPA receptora), 3 BAJA, 2 INFO. CSRF residual bajo (sin cookie, 256 bits, X-Argos-Request, límites IP+token).
- Acta: claude/trinity-015-blocE-N4-2026-11-29.md.

## 2026-11-29 Trinity 015 Bloque E: excepcion lista blanca fetch
- Dictamen APROBADO con aserciones (acta claude/trinity-015-blocE-lista-blanca-fetch-2026-11-29.md). Sin cambios en src/ ni tests.

## 2026-11-30 Trinity 016 Fase 0 / Bloques B-D: dictamen de seguridad del paquete SDD
- Lectura de spec, plan, tasks, data-model, openapi, schemas y error-catalog de 016; contraste con 012 (REQ-QR12-007, REQ-CHP12-005, REQ-QR12-009).
- CUMPLE CON RESERVAS: 0 BLOQUEANTE, 3 ALTA (H-16-01 params por type, H-16-02 revalidacion de acceso, H-16-03 QR/chip fuera de tx), 7 MEDIA, 5 BAJA/INFO.
- Acta: .specify/memory/audits/trinity-016-dictamen-2026-11-30.md. Sin cambios en specs ni src/, sin commit.

## 2026-11-30 Trinity 016 T2230 (Bloque C): verificacion ligera de vigencia del dictamen T2202
- Spec y contratos 016 sin cambios desde 7016cb6; H-16-01/03/09 siguen cerradas (tabla params por type, REQ-EMI16-009, matriz tipo x rol, REQ-EMI16-001 excluye autor y no ACTIVE, ADR-016-02 misma UoW). Sin acta nueva.
- VIGENTE con 1 reserva MEDIA a Caso B (/architect): CARE_ROUTINE_DONE exige R (routineName) en la tabla de params, pero REQ-EMI16-003, Q16-08 y T2231(5) lo prohiben; ademas REQ-EMI16-003 dice "siete tipos B" y el catalogo lista seis (editorial).
- Solo lectura; sin cambios en specs/src, sin commit ni [x].

## 2026-11-30 Trinity 016 T2240 (Bloque D): verificacion ligera de vigencia del dictamen T2202
- Spec/schema sin cambio relevante a D desde Bloque C (solo 0.1.2: CARE_ROUTINE_DONE R opcional, reserva de T2230 cerrada); H-16-01/03/09 siguen cerradas para QR_SCANNED, QR_AUTO_DEACTIVATED y Actividad (REQ-EMI16-004/005/009/011, INV-NOT16-006, EDGE-016-008)
- VIGENTE, 0 hallazgos nuevos ni cambio de contrato; nota no bloqueante: Q16-17 (DISPUTE_RESOLVED) sigue ABIERTA, fuera del alcance D. Pendiente para T2241-T2243: pruebas de cero escrituras por intento invalido y sin token/hash en dedupe_key/params
- Solo lectura; sin cambios en specs/src, sin commit ni [x].

## 2026-11-30 Trinity 017 T2302 [ARCH]: dictamen de seguridad (alertas READER, traductor de errores sin PII, petIds de Tipi)
- Lectura de src/ (rbac, pet/household use cases, notification-sweep, problem-details, cloud-logging, api.ts de la SPA, assignment-use-cases). 0 BLOQUEANTE, 3 ALTA (H-17-01 alertas sin guarda RBAC en /api/pets, /dashboard y /households/:id/pets; H-17-02 oraculo WITH_ALERTS; H-17-03 SPA solo conoce catalogo 002: 77 codigos degradan a genérico), 4 MEDIA, 2 BAJA.
- Hallazgo clave de spec: el "limite de mascotas por Tipi (household-limit.ts)" no existe (es el tope de 5 hogares por persona).
- Acta: claude/trinity-017-T2302-2026-11-30.md. Solo lectura; sin commit ni [x].

## 2026-12-02 Trinity 018 Bloque B [GH:#30]: T2530-T2534, T2539, T2541, T2542, T2552-T2554, T2567
- B0 NIST 800-115 + SAST (semgrep propias 0, cwe-top-25/owasp 1 FP dev-media), SCA (npm audit prod 2 moderadas glob/minimatch; dev 4 CRIT vitest/tinypool; red OK; npm ls inutilizable por symlink), secretos (gitleaks 36 candidatos = fixtures, trufflehog 0 verificados, SIN PARADA), IaC (checkov 5 fallos BAJA, trivy Dockerfile LOW), prod pasiva tipi.pet (sin HSTS), tokens/hashing, SQLi PASS, entorno PASS.
- 1 ALTA (login sin limitador por IP, H18-B-13), 5 MEDIA, 6 BAJA, 5 INFO. Acta: claude/trinity-018-bloqueB-2026-12-02.md. Sin cambios en src/tests/specs/terraform; sin commit ni [x].

## 2026-12-03 Trinity 020 T2723: guarda de escena y filtro de alertas
- scene-use-cases.ts:499-508: orden acceso/rol -> ERR-SCENE-DISABLED -> limites -> NO_PETS (409, sin insert de escena) -> consentimiento (510) -> cuota/antiabuso -> generador. Cuerpo del 409 = plantilla fija del catalogo v42, sin ids ni params.
- Alertas: servidor sanitaryAlertViewFor (use-case-support.ts:469-470, READ_ALERTS) y cliente canSeeAlerts (view-model.ts:547) cubren las 6 vistas de la matriz. Reserva BAJA: householdAlertsText trata myRole undefined como legible (view-model.ts:556).
- tsc 0 errores; vitest dirigido (t2709,t2717,t2716,t2721,t2312,t853) 78/78. CUMPLE. Sin cambios en src, sin commit ni [x].

## 2026-12-03 Trinity 020 T2758 (parte trinity): auditoria de GET /api/emergency/{token}/photo (761d5ba, 3082658)
- emergency.routes.ts:140-157 (apiTarget solo token o token/photo literal; hash siempre; notFound uniforme; CSP default-src none, Content-Disposition inline) + emergency-use-cases.ts:331-355 (misma guarda que la ficha, tipo por firma, stripImageMetadata, falla cerrada a null, try/catch total). Limitador sin cambios (ultimo commit 3861257, 012).
- tsc 0 errores; vitest t2755 + public-route-012 + emergency-routes-012: 30/30. 0 CRIT/ALTA/MEDIA. CUMPLE. Sin cambios en src/tests, sin commit ni [x].

## 2026-12-03 Auditoría 020 bloques C (T2782) y D (T2798), solo lectura
- Revisados about-use-cases.ts:206, about.routes.ts, user-avatar.routes.ts:60 (sin cambios), country-hint(.routes).ts, occurred-time-zone.ts, scene-rate-limit.ts, cloud-logging.ts:160. tsc limpio; vitest t2776/t2795/t2801 ejecutado.
- Resultado CUMPLE: 0 CRIT/ALTA/MEDIA; INFO: limitador en memoria por instancia; occurredTimeZone aún sin cablear (T2801 espera firma).

## 2026-12-03 Trinity 020 T2907 (parte trinity): saneador de orientacion, uso, migracion y zona horaria
- Revisados sanitize-keeping-orientation.ts (7604118), image-metadata-stripper.ts (lista blanca, CRC, topes, animados, truncado tras EOI/IEND/RIFF), usos 1962d5c/84a6a90/569431b, sanitize-stored-media-use-cases.ts, scripts/sanitize-stored-images.ts, occurred-time-zone.ts. Falla cerrada en todos los llamadores; salida solo APP1/eXIf de 36/26 bytes con Orientation.
- tsc 0 errores; vitest t2901/t2902/t2905 + sanitize-keeping-orientation 38/38. 0 CRIT/ALTA/MEDIA. CUMPLE. Sin cambios en src, sin commit ni [x].

## 2026-12-03 — T2821 bloque F (invitar por correo, edicion de reemplazados, Modo cuidador, textos)
- Lectura solo; tsc limpio; vitest t2815, t2816, t2812 (11 verdes). Sin cambios de codigo, sin [x].
- Tipi (household-use-cases.ts:246-263) y co-propiedad (co-ownership-use-cases.ts:83-181): sin enumeracion por respuesta (202/RECEIVED), correo no se guarda/sella/audita (etiqueta `por correo <id8>`), 422 por esquema sin eco.
- HALLAZGO H-T2821-1 MEDIA: invitations-sent-use-cases.ts:132-133 muestra al invitador el username real de la fila real (cuenta elegible) vs `por correo xxx` de la inerte; en 2+ propietarios owner-request-use-cases.ts:53 muestra targetUsername real vs null. Oraculo correo->username/existencia. Mitigacion minima sin migracion: marcar y enmascarar (ver reporte).
- Notificacion solo con cuenta real: visible solo al titular del correo, no al invitador: INFO. 08cb969: INV-REG-002 y 409 intactos; BAJA: editar fecha de un reemplazado puede reordenar la cadena derivada (sin prueba). c86af1f/9a2e8ce: sin datos sensibles.

## 2026-12-03 — Revalidación corta H-T2821-1 (a5fb955, b504225)
- Lectura de código: eligible/inerte ambos con `por correo xxxxxxxx` en INVITED (enviadas y solicitudes); aprobación INVITE_CO_OWNER conserva marca en userPseudonym; ACTIVE usa accounts (username). Pattern username `^[a-z0-9._-]+$` rechaza espacios. b504225 solo lanza 409 si cambia la vigencia.
- Gates: tsc limpio; vitest t2815, t2816, t2812, cov18-invitaciones-enviadas verdes (17 tests). Hallazgo H-T2821-1 CERRADO.

## 2026-12-04 Trinity 021 compuerta AppSec previa al codigo (D2, D3, ilegibles/animadas), solo lectura
- Leidos spec/plan/tasks/contratos 021, scripts/sanitize-stored-images.ts, workflow sanitize-stored-images.yml, terraform iam.tf/buckets_media.tf. Sin cambios en src ni estados.
- H-T021-1 MEDIA: D2/Q21-07 defecto (solo filas inertes) reabre el oraculo correo->cuenta de H-T2821-1 via reinvitacion (tras 30 d la inerte desaparece y reinvita 202; la de cuenta real persiste y da 409).
- H-T021-2 MEDIA: iam.tf solo da roles/storage.objectUser a argos-run; deployer sin rol en el bucket y WIF atado a deploy-argos.yml@main: causa probable de los 65 errores. H-T021-3 MEDIA (residual): fotos ilegibles/animadas intactas conservan EXIF/GPS y el album se sirve por URL firmada sin sanear.
- Veredicto CUMPLE CON ESCALADA. Sin commit ni [x].

## 2026-12-04 Trinity 021 T2938 (AppSec Bloque B, 64401d4), solo lectura
- purgeEmailInvitedBefore (SQLite/PG/memoria) enlazado ($1/?), borra EMAIL+INVITED con o sin cuenta (uniforme, cierra H-T021-1); solo runMaintenance -> POST de mantenimiento con OIDC + email del Scheduler; inviteChannel solo lo fija el caso de uso (sin rastro en http/generated); logs solo conteo; semgrep owasp+typescript 0 hallazgos.
- 0 CRIT/ALTA/MEDIA; INFO: ventana hasta el siguiente barrido (ambas filas persisten por igual), PG cast created_at::timestamptz sin indice. CUMPLE. Sin cambios de codigo, sin [x].

## 2026-12-04 Trinity 021 T3068 (AppSec T&C #149, contrato DRAFT terms-acceptance), solo lectura
- Revisados contrato DRAFT (3 archivos), auth-use-cases.ts:105-135, google-auth-use-cases.ts:270-340, auth.routes.ts, google-auth.routes.ts, canonical-view.ts, adult-declaration.ts. Semgrep owasp+typescript 79 reglas, 0 hallazgos. Solo 2 puntos de users.insert (ambas vias cubiertas).
- 0 CRIT/ALTA/MEDIA. BAJA: strip de termsAccepted antes del esquema cerrado; snapshot de auditoria incluira terms_*. CUMPLE (con condiciones de implementacion). Sin cambios, sin [x].

## 2026-12-04 — Auditoría AppSec Bloque N (foto de perfil sin recorte, commits 773cc1b y 01790d7), solo lectura — /trinity
- Veredicto: CUMPLE (0 CRIT, 0 ALTA, 0 MEDIA, 3 BAJA). No se ejecutaron suites; semgrep con reglas locales `tests/security/sast-rules` sobre los archivos del bloque: 0 hallazgos.
- Foco: `parseAvatarFocusBody` (objeto cerrado, 2 claves, enteros 0..100) y `parseAvatarFocusQuery` (regex ^[0-9]{1,3}$, ambos o ninguno) validan en `onRequest` antes del cuerpo; CHECK de par/rango en SQLite 0052 y PG 0048. PASS.
- Imagen: `sanitizeAvatarImage` comprueba 2 MiB, firma y cabeceras (lado 64..4096, <= 8 MP, todas las cabeceras tras el saneado) sin decodificar píxeles en servidor; no hay superficie de bomba de descompresión en servidor. `bodyLimit` del PUT = 2 MiB + 1 (ambas rutas). PASS.
- Rutas PATCH: CSRF global `X-Argos-Request` cubre PATCH (verbo no seguro); sesión; mascota `requirePetAction EDIT_PET_BASICS` (404/403 de catálogo), cuenta usa `request.userId` de sesión (sin id en la ruta, sin IDOR); UPDATE con `avatar_object_id IS NOT NULL`, parametrizado. PASS.
- Errores: `AvatarProblemError` con cuerpo fijo del catálogo, sin reflejar entrada ni rutas. PASS.
- Cliente: sin innerHTML/dangerouslySetInnerHTML/eval/blob:; canvas + `createImageBitmap`; foco en query construido con enteros; CSP 'self' data: respetada (e2e en Chromium). PASS.
- BAJA-1: PATCH de foco sin `bodyLimit` propio (hereda 1 MiB de Fastify) para un JSON de ~13 bytes (`media.routes.ts`, `user-avatar.routes.ts`). BAJA-2: el cliente decodifica con `createImageBitmap` sin pre-verificar tamaño/píxeles (solo autoataque del propio navegador; `AvatarFramer.tsx` decode). BAJA-3: paridad viva de PG 0048 OMITIDA (sin TEST_DATABASE_URL): verificar en CI.

## 2026-12-04 — Auditoría AppSec Bloques O e I-bis servidor (commit a0c0551), solo lectura — /trinity
- Veredicto: CUMPLE CON ESCALADA (0 CRIT, 0 ALTA, 0 MEDIA, 4 BAJA, 3 INFO). Sin suites; semgrep con `tests/security/sast-rules` sobre los archivos del commit: 1 hallazgo en `NotificationBell.tsx` (`Date.now()`), archivo NO tocado por a0c0551 (preexistente).
- OK: hash/verify único en todas las ramas con `dummyPasswordHash` (EDGE-021-025); bloqueo, política y límite por IP importados (`auth-policies`, `password-policy`, `LOGIN_IP_LIMIT`), sin constantes propias; 429 por IP solo consulta; cookie HttpOnly SameSite=Strict, token nuevo CSPRNG por login, solo SHA-256 en BD; cambio de contraseña con CAS sobre la huella vieja y revocación de las demás sesiones (ambos orígenes); CSRF global `X-Argos-Request` cubre POST/PUT/PATCH/DELETE y `hasForeignOrigin` en cada ruta; puerta única con 403 mientras `must_change`; SQL parametrizado; sin logs ni vista con la huella; clave `admins/<uuid>/avatar/<uuid>` nunca sale y el GET sirve solo la foto propia con nosniff.
- BAJA-1 el cambio de contraseña no rota el token de la sesión en curso; BAJA-2 un login por contraseña no revoca una cookie previa del navegador; BAJA-3 `invalid(..., extra)` refleja el nombre de la propiedad sobrante en `field` (JSON, sin HTML); BAJA-4 el bloqueo por usuario permite DoS dirigido a un usuario conocido (igual que el portal). INFO: limitador por IP del admin es otra instancia (cubo propio); `/me/credential` sin límite propio (mitiga sesión Google + SUPER_ONLY); contrato `admin-credentials` aún DRAFT/pendiente T3111.
- Sin cambios de código, sin [x].

## 2026-12-05 — Auditoría AppSec T3131 (admin-profile 0.2.0 DRAFT, commit 77888ff), solo lectura — /trinity
- Veredicto: CUMPLE (0 CRIT, 0 ALTA, 0 MEDIA, 2 BAJA, 4 INFO). Semgrep con `tests/security/sast-rules` sobre admin-profile.routes.ts, admin-profile-use-cases.ts, admin-profile.ts y media-keys.ts: 0 hallazgos. Sin suites.
- Autorización: las 6 rutas en el registro central (ALL_ROLES, deny-by-default) y tras la puerta única (sesión desde BD, 404 uniforme, 403 de rol, bloqueo con contraseña temporal). Sujeto siempre `session.adminId`; sin adminId en rutas ni cuerpos (esquema cerrado). Sin IDOR.
- CSRF: `X-Argos-Request` global + `hasForeignOrigin` en `writeGate` (onRequest, antes del cuerpo) en PUT/DELETE/POST. revoke-others: cookie del token actual, filtra por admin_id de la sesión, `token_hash <> keep` parametrizado en SQLite/PG, ambos orígenes, audita solo el conteo.
- Avatar: bodyLimit 512 KiB+1, tipo declarado = firma (415), sanea 64..1024 cuadrada, limitador antes del cuerpo (429), clave `admins/<uuid>/avatar/<uuid v4>` sin PII, nunca en respuestas; `nosniff`, `Vary: Cookie`, `private`.
- 412/428: cuerpos fijos del catálogo, sin reflejar entrada ni versión; etag opaco por administrador.
- BAJA-1 etag derivado solo de adminId+version (sin secreto), predecible; solo concurrencia, no autorización. BAJA-2 GET avatar `private max-age=300` sigue cacheable tras DELETE (versión no baja), hasta 5 min en el navegador.
- INFO: email propio y authMethods en GET /admin/profile solo al propio admin con no-store; cuerpos > bodyLimit dependen del 413 por defecto de Fastify (no el catálogo); limitador en memoria x2 instancias (lección 015); 428 con cabecera If-Match de forma inválida devuelve 422 (conforme al orden documentado).
- Sin cambios de código, sin [x], sin commit.

## 2026-12-05 — Auditoría AppSec T3164 (bloque P: PII y filtración entre administradores, INV-021-014; commits 99c4e14, c387ffb, 5e0ab37, f682680, 1ad419d, d5ed46b), solo lectura — /trinity
- Veredicto: CUMPLE (0 CRIT, 0 ALTA, 0 MEDIA, 2 BAJA, 4 INFO). Semgrep `tests/security/sast-rules` sobre 9 archivos: 1 hallazgo `Date.now()` en NotificationBell.tsx:194, PREEXISTENTE (commit 9ba3719, fuera del rango); 0 nuevos. Sin suites.
- Aislamiento: sujeto siempre `session.adminId` (admin.routes.ts:251,266); cuerpo cerrado rechaza adminId (admin-notification-read.ts:43,51); SQL SQLite/PG con admin_id parametrizado en list/insert/delete; sin IDOR. Auditoría solo conteo (use-cases:40); logs de mantenimiento sin mensaje ni ids; cliente sin storage ni console.
- BAJA-1: `createdAt` lo fija el cliente (sin tope futuro): un valor lejano evita la purga de 90 d (NFR-021-010). BAJA-2: sin tope de filas por administrador ni límite de frecuencia del PUT; claves arbitrarias (sin comprobar existencia) crecen la tabla; solo autoinfligido.
- Sin cambios de código, sin [x], sin commit.

## 2026-12-05 — Auditoría AppSec T3126 (Bloque O: acceso y alta de administradores con usuario y contraseña; a0c0551, 937d6f9, 82b02e2, fcb3c9c, e119263), solo lectura — /trinity
- Veredicto: CUMPLE (0 CRIT, 0 ALTA, 0 MEDIA, 2 BAJA, 4 INFO). Semgrep `tests/security/sast-rules` sobre los archivos de O (use-cases, dominio, rutas, gate, repos, `src/presentation/admin`): 0 hallazgos en O; 1 preexistente `NotificationBell.tsx:194` (`Date.now()`), fuera del rango. Sin suites.
- OK: scrypt N=32768 del adaptador del portal con verificación ficticia en TODAS las ramas (admin-credential-use-cases.ts:145-159); política, bloqueo (5/15) y LOGIN_IP_LIMIT importados, sin constantes propias; 429 por IP solo consulta; fallos registrados también para usuarios inexistentes (bloqueo indistinguible); usuario de formato inválido sin persistir; contraseña temporal solo en el 201 `no-store`, auditoría con acción fija y sin valores, logs redactan `temporarypassword/currentpassword/newpassword/sessiontoken`; cliente sin storage ni console, temporal solo en estado React y se desmonta al cerrar; gate responde 403 ERR-ADM21-PASSWORD-CHANGE-REQUIRED salvo cambio y cierre (admin-gate.ts:39); cambio de contraseña con CAS sobre huella, rota el token y revoca las demás sesiones (PASSWORD y Google); deshabilitar borra sesiones; migraciones PG 0049/SQLite 0053 solo CREATE TABLE/INDEX, SQL parametrizado. Cierran BAJA-1/2/3 del informe previo (rotación, cookie previa, `field` fijo).
- BAJA-1: la contraseña temporal no caduca (must_change=1 indefinido hasta el primer acceso); una temporal filtrada sirve sin límite de tiempo. BAJA-2: `navigator.clipboard.writeText(temporal)` (PasswordAdminCreate.tsx:226) la deja en el portapapeles del SO sin limpieza.
- INFO: `admin_credential_attempts` crece por usuario de formato válido (acotado por LOGIN_IP_LIMIT y purga); scrypt dentro de la transacción (igual que el portal); la copia previa de `/rama` es procedimiento de despliegue, no verificable en código; limitador en memoria x2 instancias (lección 015).
- Sin cambios de código, sin [x], sin commit.

## 2026-12-05 — Auditoría AppSec T3146 (Bloque I-bis «Mi perfil»: SAST y PII; 374d1e9, bf6fd4f, 64fb058 y servidores dd84fcc, e0ced7d, 77888ff, 5ebfd34), solo lectura — /trinity
- Veredicto: CUMPLE (0 CRIT, 0 ALTA, 0 MEDIA, 1 BAJA, 4 INFO). Semgrep `tests/security/sast-rules` (6 reglas) sobre los 7 archivos: 0 hallazgos. Sin suites.
- PII: auditoría con `objectRef: null` y acciones cerradas (admin-profile-use-cases.ts:204,249,292); revoke-others audita solo el conteo (:309). Sin logger en rutas ni casos de uso; errores 422 con texto fijo sin eco de valor (admin-profile.ts:38-64); 412/428 cuerpos de catálogo. Nombre, correo y zona nunca salen de GET propio (no-store).
- Foto: bodyLimit 512 KiB+1, limitador antes del cuerpo, tipo declarado = firma (routes:57), sanea con `sanitizeKeepingOrientation` (TIFF de 26 bytes creado desde cero, solo orientación 1..8) y re-valida dimensiones de todas las cabeceras tras el saneo (user-avatar-image.ts:93-96); clave `admins/` sin PII.
- Cliente: sin localStorage/sessionStorage/IndexedDB/cookie/console/innerHTML/blob: en los 3 archivos de vista; vista previa en canvas; solo `fetch` same-origin con `X-Argos-Request`; el etag se guarda en estado de React, no en disco.
- BAJA-1: `DISPLAY_NAME_PATTERN` (admin-profile.ts:14) excluye solo C0, DEL, `<`, `>`: admite C1, U+202E/bidi y caracteres de ancho cero; suplantación visual solo del propio nombre (hoy solo lo ve el propio admin).
- INFO: etag sin secreto (ya registrado en T3126/I-bis seraph); GET avatar cacheable 5 min tras DELETE; 400/413 por defecto de Fastify fuera del catálogo; limitador en memoria x2 instancias (lección 015).
- Sin cambios de código, sin [x], sin commit.

## 2026-12-05 — Revisión de excepciones de keymaker para test:gate (5795eda, 7e96faf; 021), solo lectura — /trinity
- (1) ACEPTABLE: household-photo-thumb.ts sin storage/cookie/URL absoluta/timers/XHR/notifyActivity (aserciones en el spec); un único fetchImpl, X-Argos-Request, same-origin, GET sin cuerpo (se cancela). Único llamador HouseholdPhoto.tsx:180 con `exists && isDevEnvironment() && probe`, una vez por montaje (useEffect sin timers). Acotación DEV por bandera estática de Vite (producción la reemplaza por false). INV-AUTH2-002 no se abre: no hay renovación de sesión. Aserciones solo añadidas.
- (2) ACEPTABLE: Date.now() solo alimenta nowMs de antigüedad mostrada (precedente SessionExpiryNotice.tsx:16); import.meta.env es la bandera DEV, regla `argos-no-process-env` lo cubre con patrón propio. No tapan riesgo real. Nota: la regla argos-no-process-env aplica a import.meta.env; el motivo escrito es correcto.
- (3) ACOTAR (BAJA): `(?!\s+type\b)` también excluye `import type from 'playwright'` (import por defecto llamado `type`, runtime real). Propuesta: `(?!\s+type\s+[\w{*])`. Resto de la guarda intacto; los 3 specs con `import type` usan HAS_CHROMIUM/skipIf. Sigue sin cubrir `import()`/`require` (preexistente).
- Sin cambios de código, sin [x], sin commit.

## 2026-12-07 — Revisión SAST/privacidad de diseño F022 (US-E/F/G)
- Solo lectura de spec 022 y 005; sin cambios en specs/src. Hallazgos: 0 CRIT, 4 ALTA, 6 MEDIA, 3 BAJA. Entregados a architect/morpheus vía sobre.

## 2026-12-08 — T3318 revision de seguridad Bloque F (#34, sugerencias), HEAD 7b3f178 — /trinity
- Solo lectura; acta en claude/acta-022-T3318-trinity.md. Resultado: 0 CRIT, 0 ALTA, 1 MEDIA, 3 BAJA, 4 INFO. APTO con MEDIA.
- XSS: render como texto y CSP `default-src 'self'` sin hallazgos; fotos: saneo, 512 KiB, prefijo `suggestions/` y TTL conformes; borrado en cascada y retencion conformes; 12 rutas SUPER_ONLY con 403 ERR-SUG-ADMIN-FORBIDDEN; rate limit POST conforme.
- MEDIA-1: `signedPhotoUrl` descarga el objeto completo para saber el MIME (admin-suggestion-operators-use-cases.ts:47; gcs adapter:92-94) en `GET /api/suggestions/config` sin limitador.
- BAJA-1 consent/GET sin limitador; BAJA-2 bidi/ancho cero/saltos en nombres y titulo publico; BAJA-3 cabecera sin INTENT ni auditoria atomica.
- Sin cambios de codigo, sin [x], sin commit.

## 2026-12-08 - T3318 MEDIA-1 revalidacion (a06bdb3)
MEDIA-1 CERRADA: contentTypeOf por metadatos, 404=null, error saneado; prueba falla antes (3/4) y pasa despues; 4 gates OK. Acta actualizada.

## 2026-12-08 — T3386 revision de seguridad Bloque G (#28)
- Lectura estatica de 5d8e545 y 6b3ec08 (use case compartido, rutas, UI, parametros). Sin cambios de codigo ni commits.
- Veredicto: apto con 1 MEDIA (M-1: reembolso por rechazo del modelo sin tope REFUSAL, a diferencia del dueno), 2 BAJA (B-1 costo no contabilizado con salida invalida; B-2 rechazo local sin tope) y 4 INFO.
- Acta: claude/acta-022-T3386-trinity.md.

## 2026-12-10 — T3522 auditoria de seguridad Bloque A (#169), HEAD 22c25e8 — /trinity
- Solo lectura; revision manual (semgrep 1.186 presente pero `--config auto` exige metricas y no hay reglas locales; sin SAST automatico). 0 CRIT, 0 ALTA, 2 MEDIA, 3 BAJA, 4 INFO. APTO con MEDIA.
- Conformes: error 401 uniforme y verificacion con hash ficticio (auth-use-cases.ts:164-177), birthDate fuera de auditoria (audit-support.ts:49-61), de logs (cloud-logging.ts:97) y de toSelfProfile (use-case-support.ts:341), login dual tras vincular Google (google-auth-use-cases.ts:239-262, sin tocar el hash).
- MEDIA-1 correo sin verificar ni unicidad en el alta permite ocupar el correo ajeno y anular el login por correo (auth-use-cases.ts:123-127, :93-97). MEDIA-2 releaseUnverifiedEmail deja la cuenta local sin correo pese a ser obligatorio (google-auth-use-cases.ts:324).
- Sin cambios en src/ ni tests/, sin commit, sin [x].

## 2026-12-10 — T3805 cierre de M-1 y M-2 (HEAD 908287c) — /trinity
- Solo lectura, analisis estatico y de flujo (sin Semgrep). M-1 y M-2 CERRADOS en codigo: isEmailInUse en registro, Google, vinculacion y PATCH; indices users_email_unique y auth_identities_email_unique; bloqueo consultivo PG (postgres-repositories.ts); migracion 0058 con detencion si hay duplicados; releaseUnverifiedEmail retirado; users.email nunca se toca.
- Hallazgos nuevos: 0 CRIT, 0 ALTA, 1 MEDIA, 3 BAJA, 3 INFO. MEDIA-1: el limitador por IP de registro solo cuenta cuentas creadas, por lo que el 409 de correo no lo consume y la enumeracion queda sin freno (auth.routes.ts:22-24; registration-rate-limit.ts:4).
- BAJA: PATCH /account/profile sin limitador (account.routes.ts:23); REJECTED no libera el correo (EDGE-023-022); correo local conserva emailVerifiedAt al cambiarlo. Sin cambios en src/ ni tests/, sin commit, sin [x].

## 2026-12-10 — T3522 auditoria Bloque A tras D23-23/D23-24 (HEAD 5b25104) — /trinity
- Solo lectura, analisis estatico (sin Semgrep). Alcance: registro sin fecha + 409 correo con EMAIL_PROBE_LIMIT, PUT /account/birth-date, birthDateSet en SelfEmails, ruta Google chooseUsername.
- Conformes: rejectBirthDateAtSignup antes de toda consulta (birth-date.ts:78; auth-use-cases.ts:133; google-auth-use-cases.ts:290); limitador de sondeos en registro y Google (auth.routes.ts:24-30; google-auth.routes.ts:110-116); PUT con sesion+CSRF global+no-store, cuerpo cerrado, 422 uniforme (account.routes.ts:29; birth-date.ts:91-98); auditoria sin birthDate (audit-support.ts:53-56); birthDateSet es solo booleano (self-emails.ts:20), sin inferencia de fecha ni edad.
- Hallazgos: 0 CRIT, 0 ALTA, 0 MEDIA, 2 BAJA (PATCH profile/PUT primary-email/PUT birth-date sin limitador; limitador en memoria por instancia), 4 INFO. Sin cambios en src/ ni tests/, sin commit, sin [x].

## 2026-12-10 — T3582 auditoria de seguridad Bloque C (4a6fe9f, bcef8a0) — /trinity
- Solo lectura. Semgrep p/default (--metrics=off) sobre routes/ y casos de uso admin-users: 0 hallazgos del bloque (1 ajeno: dev-media.routes.ts:37, preexistente).
- Conformes: baja con step-up ligado a (admin, users.id, accion, sesion) de un solo uso, 429 antes de reverificar, raiz obligatoria, doble confirmacion, auditoria con HMAC y motivo cerrado; referencias INACTIVE = id de traza (sin IDOR); username ASCII (sin colisiones por acentos).
- Hallazgos: 0 CRIT, 0 ALTA, 1 MEDIA (password-reset sin step-up ni limitador, SUPER_ADMIN delegado toma cualquier cuenta), 3 BAJA, 3 INFO. Sin cambios en src/tests, sin commit.

## 2026-12-10 — Reverificacion MEDIA-1 y B-1 (HEAD 828ab84) — /trinity
- Solo lectura. CERRADOS en codigo: limited() (admin-users.routes.ts:31-37) corre tras gate(true) (sesion, origen) y antes del efecto; cuenta todo intento (consume antes del caso de uso) y aplica a password-reset, sessions/revoke, unlock y quota/reset (lineas 45-57); cupo 10/15 min (feature-023-limits.ts:8). Prueba 429+Retry-After en intento 11 por accion y aislamiento por cubo (t3589 spec).
- Sin bypass por userRef (no esta en la clave, admin-governance-rate-limit.ts:36). Residual BAJA: la clave incluye IP, un admin con sesion valida que rote IP obtiene cubo nuevo; limitador en memoria por instancia. Abierto (decision de Neo): step-up de password-reset. Sin cambios en src/tests, sin commit.

## 2026-12-10 — Cierre Bloque C: auditoria T3579 (05f0e76, 7b94724) — /trinity
- Solo lectura. Semgrep p/default (--metrics=off) sobre rutas, guarda de sesion, casos de uso y web tocados: 0 hallazgos. La restriccion vive en authenticate por userId (no por sesion): ninguna ruta con requireSession(DENY) la salta; /auth/me da 403; notifications usa authenticate por defecto (DENY). Grant reset_password de un solo uso (claim ligado a admin, users.id, accion, sesion), limitador 429 antes, raiz obligatoria, no-store.
- Hallazgos: 0 CRIT, 0 ALTA, 0 MEDIA, 3 BAJA (sin limitador en changeTemporaryPassword; cuenta Google+clave queda sin acceso tras 24 h con marca vencida; 409 GOOGLE-ONLY revela metodo de acceso a raiz), 3 INFO. No bloquea el cierre. Sin cambios en src/tests, sin commit.

## 2026-12-10 — T3611 revision de seguridad Bloque D (94c62fd, ea51d7b, 0df2ccc, 69b8832, 5fb0eeb) — /trinity
- Solo lectura. Semgrep p/default (--metrics=off) sobre rutas, casos de uso, repos y migraciones tocadas: 0 hallazgos. Conformes: reinicio ai/suggestions SUPER_ONLY en registro + assertSuperAdmin; resetOwner solo scope OWNER (GLOBAL intacto); tope por enlace atomico (UPDATE ... count<max), ligado a share_links.id resuelto por token; tabla solo entero, CASCADE, sin IP ni texto; auditoria sin ids.
- Hallazgos: 0 CRIT, 0 ALTA, 2 MEDIA (scene-quota/reset OPERATIONS: OPERATOR reinicia su cuota y la de la raiz, admin.routes.ts:213, admin-role-registry.ts:58; sin limitador por accion en los 3 reinicios), 2 BAJA, 3 INFO. Sin cambios en src/tests, sin commit.

## 2026-12-11 T3634
Auditoria Bloque F (362a759..b23b30a): T-1 MEDIA token en consulta del primer GET /register?invite= (sin exclusion en terraform); T-2 MEDIA sin tope por destinatario ni enfriamiento de reenvio. 0 CRIT/ALTA. Informe en claude/informe-trinity-T3634-bloque-f-2026-12-11.md, commit 0fa35b8.

## 2026-12-11 T3658
Auditoria contacto lector QR 6d7611e..a9aaa55: 0 CRIT, 0 ALTA, M-01 sin tope por ficha, M-02 vista titular pendiente (T3656). Informe claude/informe-trinity-T3658-qr-2026-12-11.md.

### 2026-12-11 — T3742 auditoría SAST y de seguridad de R1 (restablecimiento de contraseña)
- Alcance 873f560 + ca5b3c9; semgrep con las 5 reglas del repo: 0 hallazgos en 8 archivos. Revisión manual de request/confirm, limitadores, logs, sesiones y canal de correo.
- Resultado: 0 CRIT, 0 ALTA, 2 MEDIA (token no invalidado por otros eventos de credencial; enlace a correo local no verificado), 4 BAJA, 6 INFO.
- Acta: claude/informe-trinity-R1-restablecer-2026-12-11.md. Sin cambios en src, contracts, logos; sin [x], sin push.

## 2026-12-11 — T3766 auditoría R4 (listas, baja RFC 8058, supresión, webhook Svix)
- Auditados 5bb1bb3, ba5ca9d, 4bbf8ca (solo lectura). Semgrep con tests/security/sast-rules/: 0 hallazgos en 14 archivos.
- Conteo: CRIT 0, ALTA 0, MEDIA 2 (límite IP de baja puede dar 429 a clientes de correo; Novedades sin titularidad del correo, para R5), BAJA 3, INFO 6.
- Acta: claude/informe-trinity-R4-2026-12-11.md. Sin push, sin [x], sin tocar src/ ni contracts/.

## 2026-12-11 — T3698 auditoría subida por enlace de la foto del cuidador (Bloque I)
- Alcance d79c4b1, eebfc70, da6d1a6, 2860278, 3881e05; lectura estática + 28 pruebas locales verdes. Sin cambios en src/tests/contracts.
- Resultado: CRIT 0, ALTA 0, MEDIA 0, BAJA 4 (reversión deja foto; sin tope concurrencia/rechazos por usuario; carrera cuota entre mascotas; pruebas IP/token/CSRF), INFO 8.
- Acta: claude/informe-trinity-T3698-bloque-i-2026-12-11.md. Sin [x], sin push.
- 2026-12-13 trinity: T3837 auditoria verificacion bajo demanda (0743734..HEAD): APROBADO CON CONDICIONES, BAJA 2 (oraculo 429 vs 202, timing), INFO 3; MEDIA-2 intacta; guardia compile-contracts acotado. Acta: claude/veredicto-trinity-verificacion-bajo-demanda-2026-12-13.md.
