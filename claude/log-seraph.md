# Bitácora de Seraph

- 2026-11-14 T294: suite tests/e2e/accessibility ejecutada (14 passed, 0 failed) a 320/768/1024/1280 px en /, /households, /backup, /cuenta, ficha, login y registro. 0 critical/serious. Evidencia: tests/e2e/accessibility/T294-evidencia-axe.md. Sin cambios de código; sin commit; T294 sin marcar.

- 2026-11-14 T299 y T300 (Fase 8): escritas dos suites nuevas, sin tocar src/, specs/ ni contratos.
  - tests/security/exploits/session-audit-import.security.spec.ts (30 pruebas): V14 (4 personas con actividad cada 29 min 59 s; tope 24 h exacto; cookie vieja no revive; lo rechazado no mueve lastActivityAt), V15 (userId eliminado en 3 formas: 0 apariciones en audit_log, volcado completo y vistas de otros), V16 (matriz 3 versiones x 8 campos falsos: 422 ERR-BACKUP-SCHEMA-INVALID o, en 2.0.0 ownerUserId y exportedByUserId, ignorados con propiedad de la sesión).
  - tests/security/exploits/nine-vectors-four-roles.security.spec.ts (37 pruebas): los 9 vectores con OWNER, ADMIN, CAREGIVER y READER (IDOR sobre mascota sin relación, hogares ajenos, sin sesión, expirada, CSRF, enumeración por verify espiado, prototype pollution, 10 MB + 1, XSS almacenado renderizado en la SPA).
  - Resultado: 67 de 67 en verde a la primera, 0 rojos propios (no hay hallazgo nuevo en src/). tsc limpio; verify-oracles CUMPLE (116 archivos, 0 débiles). Pendiente ajeno: audit-secret.security.spec.ts (T298) tiene 3 rojos de arranque en producción.
  - Sin commit; T299 y T300 sin marcar (techo REVIEW).

- 2026-11-14 T297/T298/T301 (Seraph A, Fase 8): escritas pruebas en tests/security/exploits/: backup-token.security.spec.ts (V10/V11, 10 pruebas), audit-secret.security.spec.ts (V12, 11), session-csrf.security.spec.ts (+4 de V13), ui-invitation-logs.security.spec.ts (T301, 8). tsc exit 0; verify-oracles CUMPLE (0 débiles). Resultado: 44 verdes, 3 rojas (todas V12). Hallazgo: loadAppConfig acepta en NODE_ENV=production tanto el secreto de pruebas de los fixtures (AUDIT_SECRET_HEX) como la clave fija de desarrollo ('de'x32); el servidor arranca (verificado a mano). Rojos: 'secreto de pruebas' y 'clave fija' (arranque) y 'se rechazan con NODE_ENV=production' (loadAppConfig). Lección: tsx lanza un nodo hijo; matar solo el wrapper deja puertos ocupados y da falsos verdes por EADDRINUSE: usar detached + process.kill(-pid) y puerto libre del SO, y exigir que la salida nombre la variable. Sin commit, sin marcar tasks.

- 2026-11-14 T303 (Seraph + Dojo): stryker.conf.json ya apuntaba a src/domain/** y src/application/** (sin cambios). `npm run test:mutation` NO arranca: dry-run con 27 pruebas rojas preexistentes en 11 archivos (pendientes de T304). Medido con config temporal en scratchpad que excluye esos 11 archivos solo del dry-run: score 88.00 % (cubiertos 90.16 %), Killed 1717, Timeout 79, Survived 196, NoCoverage 49; pasa break 85. Peores: superseded-guard.ts 0 %, pet-use-cases 58.33 %, use-case-support 58.93 %, record-use-cases 58.18 %, household-use-cases 73.94 %. Sin pruebas nuevas ni cambios en src/. Detalle en claude/hallazgos-t303-mutacion.md. Sin commit; T303 sin marcar.

- 2026-11-17 T460 (Seraph): recorrido contra Cloud Run. Tramo solo lectura ejecutado y PASA (readyz 200, SPA 200, CSRF 403, weak-pw 422, 401 sin sesion, login generico 401, maintenance 401). Pasos 2-7 y SC-CLD-012 NO EJECUTABLES: el clasificador denego escrituras en produccion (cuentas, mascotas, hogar) y no se eludio. Sin datos creados. Informe: .specify/memory/audits/seraph-T460-aceptacion.md. T460 sin marcar.

- 2026-11-17 T460 (Seraph): recorrido completo contra Cloud Run autorizado por Neo. Pasos 1-7 y SC-CLD-012 PASS (HTTP, dos jarras de cookies); cuentas zee.t460.a y kid.t460.a eliminadas (204) y login 401 en ambas. Informe: .specify/memory/audits/recorrido-aceptacion-003.md. Hallazgo menor: paso 7 exige transferir tambien el hogar. Limitacion: sin verificacion visual del boton. Sin tocar src/contracts/specs/tasks.md.

- 2026-11-17 T592 (Seraph): escrito tests/e2e/accessibility/medios-csp-wcag.spec.ts (4 pruebas Chromium, 4 verdes). SPA compilada con vite build y servida bajo buildContentSecurityPolicy(host GCS simulado); axe wcag2a/aa/21a/21aa a 320/1024/1280 sobre PetForm (alta, errores, edicion), recortador y visor (imagen y PDF); teclado, foco visible, objetivos 44 px, violaciones CSP = 0 y host ajeno bloqueado. Hallazgos en src/ (no corregidos): H-S-T592-1 AvatarCropper.tsx l.47-54 (#avatar-file) y H-S-T592-2 MediaPanel.tsx (#media-file, FIELD) desbordan a 320 px (321 px, WCAG 1.4.10); las pruebas fijan ese unico desbordamiento. axe sin violaciones. tsc 0, verify-oracles 004 CUMPLE. Sin [x], sin push.

- 2026-11-23 T1253 (Seraph, parte QA Fase 4): PASS CON OBS. Codigo: ningun camino crea sesion/cookie para PENDING/REJECTED (registro, login, Google callback, username, /me, cuenta); decision admin exige sesion admin propia + X-Argos-Request; CAS atomico (PG17 verde); 409 uniforme. Vitest pedido: corrida paralela 26 archivos rojos por `ajv/dist/runtime/equal` transitorio y un timeout de t1245-purga; serial: 113 archivos, 1520 passed, 0 failed. OBS-1/2/3 y casos de uso sin guarda: no explotables hoy. Acta audits/seraph-009-T1253.md. Sin [x].

- 2026-11-23 T1272 (Seraph, acceso y QA Fase 5): PASS CON OBS. tests/security serie 31 archivos 623/623; sentinels T1271/T1238 4 archivos 101/101; t1258/t1260/t1262/t1228/t1268/t1269u 157/157; t1229 18/18; Playwright Chromium t1269+t1305 28/28. SEN-01 cerrado; SEN-01b (Referer sin Origin: PUT 200/reset 200) aceptable BAJO por SameSite=Strict + preflight. OBS-A: renovacion de sesion antes de validar Origin. Multi-navegador no ejecutado: no bloquea T1272, obligatorio en T1273. Acta audits/seraph-009-T1272-fase5.md. Sin [x], sin commit.
- 2026-11-25 T1526 (Seraph): PASS CON OBS. t1525 5 specs 110 verdes/9 omitidas PG/3 rojas = 2 errores de prueba (reinvite esperaba expiry viejo 11-08 vs correcto 11-11; loginAs sin retryBusy, anclaje 500 SQLITE_BUSY). Gaps: sesión 30/10 min sin prueba t1525, EDGE-011-019 positivo, PG sin entorno. Acta .specify/memory/audits/seraph-011-T1526-sesiones-2026-11-25.md

## 2026-11-27 — T1619 (012 Bloque A) auditoria de acceso cruzado
- Ejecutado vitest co-ownership-012.security.spec.ts: 17/17. Revisadas 14 rutas y casos de uso (requireOwner, CSRF global, requireSession).
- Hallazgos S-1..S-6 (ninguno critico/alto); acta en .specify/memory/audits/seraph-012-T1619-2026-11-27.md.

## 2026-11-27 T1658 (seraph)
Auditoria acceso/autenticacion Modo Cuidador 012: CUMPLE CON RESERVAS. Acta seraph-012-T1658-2026-11-27.md. Sonda desechable (borrada) confirmo 401/CSRF/403 roles/404 uniforme/cache headers. Hallazgos S-1..S-7, sin CRITICA/ALTA.

## 2026-11-28 T1678 (seraph)
Auditoria de acceso del QR de emergencia 012: CUMPLE CON RESERVAS. 293 pruebas verdes (31 PG omitidas), verify-oracles 0 debiles; sonda desechable (fuera del repo) confirmo 404 uniforme a ADMIN/CAREGIVER/READER en activar/regenerar/desactivar/consentimiento/estado, 401 y CSRF 403, token viejo 404 tras regenerar. Hallazgos S-1..S-3 (BAJA, cobertura de oraculos) y S-4/S-5 informativos. Acta seraph-012-T1678-2026-11-28.md. Sin ediciones de src ni commits.

## 2026-11-28 T1699 (seraph)
Auditoria de acceso del alcance PETS 012: CUMPLE CON RESERVAS. 52 pruebas verdes (5 archivos), verify-oracles 0 debiles. 404 uniforme a no titular, 403 creador, bandera fail-closed (solo true), sesion/CSRF, sin PII y idempotencia por (usuario,clave) verificados. Hallazgos S-1/S-2 (BAJA, cobertura), S-3 (BAJA, bloqueo previo a autoridad en retirar), S-4 (info). Acta seraph-012-T1699-2026-11-28.md. Sin ediciones ni commits.

## 2026-11-28 T1846 (013 Bloque D) — /seraph
- Prueba de no regresión tests/integration/t1846-rutas-admin-por-rol-013.spec.ts (9 casos, verde): matriz rol x ruta (30 filas registro), 403 ERR-ADM11 intacto, cero endpoints nuevos, hash UI, sesión vencida. Commit 42c0589. Sin fugas.

## 2026-11-28 T1936 (014 Bloque C, GH #93) — /seraph
- Nueva prueba tests/security/t1936-modo-cuidador-tipi-014.security.spec.ts (8 casos, verdes): VIEW_ONLY 403 en registrar/omitir/deshacer sin rastro; ADMIN/MEMBER/READER cuerpo identico con y sin rutina; ajeno 404 ERR-HOUSE-NOT-FOUND uniforme (existente/inexistente/malformado); sin ids/usuarios/correos; 409 y 429 sin datos ajenos; panel sin botones de escritura (VIEW_ONLY, cargando, fallido, sin acceso).
- care-012.security (13) y care-routes-012.api (8) verdes; tsc=0. Hallazgos: S-5 info (note del registro visible a todo lector con canViewRoutines), S-6 info (performedByDisplayName = username). Sin defectos bloqueantes. Sin [x].

## 2026-11-29 T1944 (014 Bloque D, GH #94) — /seraph
- Nueva prueba tests/integration/api/t1944-consulta-tipi-014.security.spec.ts (17 casos, verdes): permisos por rol (READER/CAREGIVER/ADMIN) = matriz del servidor; consultPolicy nunca amplía; escrituras forzadas 403 sin rastro; ADMIN 404 uniforme en activar/regenerar/desactivar/consentimiento QR (token del titular intacto); PUT alergias 403 READER/CAREGIVER, ADMIN 200 y 404 tras ser retirado; ajeno 404 idéntico a mascota inexistente sin fuga.
- care-012.security (13) verde; ui-invitation-logs 1 rojo: H-1 MEDIA (INV-AUTH2-002 vs visibilitychange de HouseholdCarePanel, Bloque C 5e3b829), ajeno a T1944. Sin ediciones de src. Sin [x].

## 2026-11-29 T2015 (015 Bloque A, GH #110) — /seraph
- Auditoria sesion/autenticacion: CUMPLE CON RESERVAS. Acta seraph-015-blocA-2026-11-29.md. Cookie HttpOnly/Strict/24h, no-store global, CSRF, 401 sin zombie verificados; 118 pruebas verdes, tsc/oracles/trazabilidad rc=0. S-1 BAJA (readMe 401 sin generacion), S-2/S-3 INFO. Sin ediciones de src. Sin [x].

## 2026-11-29 — T2036 auditoría Bloque C (HEAD 6d24717)
- Revisión en disco de invitations-sent.routes/use-cases, getPetOwnership, logging.tf, cloud-logging, web Bloque C. Sin ediciones en src/tests/specs.
- Veredicto CUMPLE CON RESERVAS: M-1 (Tipi invitees sin filtro ACTIVE ni tope diario), B-1 pendingInvitations residual 012, B-2 TOCTOU/422 gasta cupo.
- Gates: tsc 0, vitest dirigido 102 ok/6 skip, oracles 0, traceability 015 0. Acta claude/seraph-015-blocC-2026-11-29.md. T2036 sin marcar.

## 2026-11-29 T2059 (015 Bloque E, GH #90) — /seraph
- Auditoria de abuso del token del enlace temporal (HEAD effde5e): CUMPLE CON RESERVAS. 0 CRIT, 0 ALTA, 1 MEDIA, 2 BAJA, varios INFO. Sin ediciones en src/contracts/tests (sonda desechable de 7 casos creada y borrada; no queda en el arbol).
- Vitest dirigido 144/144 (care-link-015.security 32, t2011 cache 1, unit care-link 111); tsc 0, oracles 0 debiles, traceability CUMPLE. Reuso tras revocar/caducar, revert ajeno, medicacion sin opt-in, titular ajeno, CSRF/415, XFF y 10 carreras log/revoca: sin brecha.
- MEDIA S-1: /open y el primer resolveLink de /log y /revert corren en runInTransaction (candado asesor global PG) antes de validar el token: DoS por rotacion de IP; corregir con runReadOnly. BAJA S-2 etiqueta invisible (U+200B), S-3 limites en memoria por instancia. Pendiente T2057/T2058 (SPA): Referer, storage, render de etiqueta/instrucciones.

## 2026-11-29 T2059 revalidacion S-1/S-2 (015 Bloque E) — /seraph
- S-1 CERRADO: care-link-use-cases.ts open usa readOnly (l.182, 207); log/revert llaman precheckToken (l.254, 318) antes de runInTransaction; token valido revalida bajo lockPet (resolveLocked l.173). postgres-unit-of-work.ts runReadOnly (l.67) sin candado asesor. 404 sigue siendo el mismo DomainError ERR-ENL15-LINK-NOT-FOUND.
- S-2 CERRADO: care-link.ts l.40 ZERO_WIDTH_CHARS elimina U+200B..200D, U+2060, U+FEFF; l.44-47 rechaza longitud < 1.
- Vitest dirigido 3 archivos, 72/72 verdes. Sin ediciones en src/tests.

## 2026-11-29 T2058 + H-E4 (015 Bloque E) superficie publica — /seraph
- Auditoria de care-link-token/public-api/CareLinkPage/CareLinkPublic, ruta /c/* fuera de SessionProvider, care-links.routes y care-support (HEAD bb22001): CUMPLE CON RESERVAS. 0 CRIT, 0 ALTA, 0 MEDIA, 2 BAJA, INFO. Sin ediciones en src/tests.
- Vitest dirigido 3 archivos, 58/58 verdes (t2058 22, authorship 4, care-link-015.security 32).
- BAJA P-1: 409 de sesion (care-log-use-cases.ts l.81-83) muestra «{etiqueta} (enlace temporal)» a cualquier rol con sesion, no solo titular. BAJA B-5: «Usuario eliminado» tras purga es copy, no fuga (solo titular; sin ids). INFO: forgetLinkToken sin uso en produccion.

## 2026-11-29 T2079 (015 Bloque F, GH #91) gobernanza /admin — /seraph
- Auditoria de matriz de roles, grants, person_id, CSRF/cookie, enumeracion, tasa, parametro de ausencia y TOCTOU (HEAD 6213c88): CUMPLE CON RESERVAS. 0 CRIT, 0 ALTA, 0 MEDIA, 3 BAJA, INFO. Sin ediciones en src/tests.
- Vitest dirigido 4 archivos, 94/94 verdes (security 22, solo 21, personid 25, parameter 26). Sin test:gate.
- BAJA G-1: en enable/execute solo el grant se consume (routes l.176-180) antes del 429 (gate en use case), se pierde el grant. BAJA G-2: razon del parametro de ausencia solo-espacios cuenta como motivo (admin-parameter-use-cases.ts l.149). BAJA G-3: fallos de grant (403) y 409 del solo no cuentan en el limitador (inconsistente con M-2 de step-up/person-id). INFO: OPERATOR y SUPER_ADMIN no raiz SI editan el parametro (INV-ADM15-002/TRI-F-04), grants en memoria por instancia, limite por adminId+IP.

## 2026-12-02 T2536/T2538/T2542/T2543 (018 Bloque B, GH #30) — /seraph
- Matriz rol×accion contrastada con el codigo: CUMPLE, 0 hallazgos (tabla dorada de `can()`/`canActOnPet`, barrido anonimo de ~170 rutas `/api/**` = 401 salvo 17 publicas por diseno, analisis estatico de `onRequest`). Acta: claude/seraph-018-bloqueB-2026-12-02.md.
- Hallazgos con prueba roja (7): ALTA H-S2-02 login sin limitador por IP (auth.routes.ts:27, auth-use-cases.ts:137-160; cierra T2567); MEDIA H-S4-02 scrypt N=2^14 (scrypt-password-hasher.adapter.ts:23), H-S4-04 COOKIE_SECURE default false aceptado en prod (app-config.ts:214,607); BAJA H-S1-01 approve/reject sin Origin (admin.routes.ts:166), H-S2-01 CSRF sin QUERY (csrf-guard.ts:13), H-S4-01 oidc-verify sin exp (oidc-verify.ts:54), H-S4-03 sin lista de contrasenas comunes; BAJA H-S2-03 sin revocacion global (requiere contrato). 0 CRIT.
- Archivos: tests/security/t2536|t2538|t2542|t2543-*-018.security.spec.ts (55 pruebas: 48 verdes, 7 rojas esperadas). Sin edicion de src/terraform/.github/tasks.md; sin commit. Gates: tsc 0, oraculos 0 debiles, traza 018 CUMPLE. Pendiente T2556 (tras T2555).

## 2026-12-02 Seraph — Caso B1 t2538 b2
- Edite SOLO el bloque (b2) de t2538: clase CSRF (admin.routes) y clase 403 generico (11 ops gobernanza/disputas/person-id) con aserciones de forma, no-store, sin id/ruta e igualdad.
- Resultado: 11/12 verdes; 1 roja real: instance con ruta+UUID en forbidden de admin-disputes.routes.ts:47 (H-B1-01 MEDIA, para keymaker). Gates: tsc 0, oraculos 0 debiles, traza 018 CUMPLE. Acta claude/seraph-018-casoB1-2026-12-02.md. Sin commit.

## 2026-12-02 Seraph — Comparación E2E origin/main vs HEAD (DEUDA-018-E2E-PREEXISTENTES)
- Worktree aislado eaebae7 vs árbol 018, 22 archivos E2E fallidos, workers=1. main: 85 ok/59 fallos; HEAD: 90 ok/56 fallos. 55 fallan en ambos; 1 solo-HEAD (pulido-017-bloque-b:109) falla también aislado en main => preexistente; 4 solo-main (timeouts de carga). Regresiones de 018: 0.
- Evidencia: claude/evidencia-018-cierre/e2e-comparacion-origin-main.md. Worktree eliminado; sin cambios en src/tests/terraform/.github/specs/tasks.md; sin commit.

## 2026-12-05 T3164 (021 Bloque P, GH #139) aislamiento por sujeto, sin PII, sin cruce entre admins — /seraph
- Auditoria de 99c4e14, c387ffb, 5e0ab37, f682680, 1ad419d, d5ed46b: CUMPLE, 0 CRIT/ALTA/MEDIA, 0 BAJA, 2 INFO. Sin ediciones en src/tests.
- Sujeto = session.adminId (admin.routes.ts l.247-268); dominio rechaza adminId/propiedades extra (admin-notification-read.ts l.46-61); 404 uniforme antes de 403 y 422 (onRequest, antes del cuerpo); auditoria objectRef=String(marked) (use-cases l.38); claves REGISTRATION|DISPUTE:<id opaco>; cliente sin localStorage/cookies.
- Vitest dirigido 4 archivos: 101 pasan, 11 omitidas (PG sin TEST_DATABASE_URL; PG ya verde por /link 18/18 y 115/115). Sin test:gate.

## 2026-12-05 T3146 (021 Bloque I-bis, GH #139) aislamiento de sesion, sujeto, foto, PII — /seraph
- Auditoria de dd84fcc, e0ced7d, 77888ff, 5ebfd34, 374d1e9, bf6fd4f (servidor en admin-profile.routes.ts y admin-profile-use-cases.ts): CUMPLE, 0 CRIT/ALTA/MEDIA/BAJA, 3 INFO. Sin ediciones en src/tests/contratos.
- Sujeto = session.adminId en las 6 rutas (routes l.34-85); parseAdminProfileUpdate rechaza adminId/email/role como extra (admin-profile.ts l.63-64); 404 uniforme por puerta unica (admin-gate.ts) y writeGate; auditoria objectRef null salvo conteo de revoke-others; email solo en GET /profile con identidad Google (use-cases l.139); cliente sin storage/cookies (profile-api.ts, credentials same-origin).
- Vitest dirigido 8 archivos: 99/99 verdes (t3134 24, t3112 26, t3143 19, t3140, t3131 10, t3091 4, t1525 5, idor 2). Sin test:gate.
- INFO: limites reales de la foto de admin = 512 KiB, cuadrada 64..1024 (contrato admin-profile), no 2 MiB/4096/8 MP (eso es Bloque N, REQ-PRF21-008); DELETE avatar y PUT profile sin limitador propio.

## 2026-12-11 T3742 (023 R1, GH #76) restablecimiento de contraseña — /seraph
- Auditoría de 873f560/ca5b3c9: CUMPLE CON OBSERVACIONES, 0 CRIT/ALTA, 2 MEDIA, 2 BAJA, 3 INFO. Sin ediciones en src/tests/contracts; mutaciones en worktree desechable.
- S-R1-01 MEDIA: prueba de carrera débil (cola de SQLite serializa; quitar el CAS sobrevive 14/14). S-R1-02 MEDIA: reset no limpia login_attempts (login con clave nueva = 429 reproducido).
- Vitest dirigido t3738 14/14 + t3740 6/6. Acta: claude/informe-seraph-R1-restablecer-2026-12-11.md
