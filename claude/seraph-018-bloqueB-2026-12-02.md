# Acta /seraph — Feature 018, Bloque B [GH:#30] — acceso, autenticación y QA de desafío (2026-12-02)

Alcance: tareas con Agente `/seraph` — T2536, T2538, T2542 (con `/trinity`), T2543. T2556 (ASVS L2, con `/trinity`) depende de T2555 y queda pendiente. Reglas de compromiso: pruebas activas solo `app.inject` local (SQLite en memoria, reloj fijo); producción no tocada. Sin edición de `src/**` (producción), `terraform/`, `.github/`, `tasks.md`; sin commit ni push.

Archivos nuevos (solo `tests/security/`): `t2536-matriz-rol-accion-018`, `t2538-admin-blindaje-018`, `t2542-sesion-sso-oidc-018`, `t2543-cookies-sesiones-018` (`*.security.spec.ts`). 55 pruebas: 48 verdes (regresión de lo correcto) y 7 ROJAS esperadas (una por hallazgo, entrada para T2558).

## 1. Matriz rol × acción (T2536) — contrastada con el código

### 1.1 Roles del dominio y su fuente de verdad
| Rol | Origen | Fuente |
|---|---|---|
| Anónimo | sin cookie | `requireSession` -> 401 |
| Propietario principal | `pets.owner_user_id` | `can-act-on-pet.ts` (OWNER) |
| Co-propietario ACTIVE | `pet_co_owners` ACTIVE | = OWNER salvo respaldo (solo principal, D12-05); `INVITED/DECLINED/CANCELLED/EXPIRED/LEFT/PROMOTED/ENDED` o `user_id` nulo = nada |
| Miembro de hogar ADMIN/CAREGIVER/READER | membresía ACTIVE en hogar con la mascota asignada; mayor rol gana | `effective-role.ts` |
| Sin relación | — | 404 uniforme (`requireReadablePet`), `canActOnPet = false` |
| Cuidador temporal (enlace) | token en el cuerpo, `/api/care-links/{open,log,log/revert}` | capacidad; sin sesión ni CSRF |
| Veterinario (enlace compartido) | token en la ruta `/api/shared/:token/**` | capacidad de solo lectura |
| Admin plataforma SUPER_ADMIN/OPERATOR/SUPPORT | sesión propia `argos_admin_session`, rol leído de BD en cada petición | `admin-role-registry.ts` |

### 1.2 Acciones sobre la mascota (tabla dorada; prueba falla si cambia)
| Acción | OWNER | ADMIN | CAREGIVER | READER |
|---|---|---|---|---|
| EDIT_PET_BASICS | Y | Y | N | N |
| DELETE_PET | Y | N | N | N |
| WRITE_HEALTH_EVENTS | Y | Y | Y | N |
| DELETE_HEALTH_EVENTS | Y | Y | N | N |
| WRITE_WEIGHTS_AND_MEASUREMENTS | Y | Y | Y | N |
| WRITE_APPOINTMENTS_AND_PARAMETERS | Y | Y | N | N |
| DELETE_OTHER_RECORDS | Y | Y | N | N |
| MANAGE_HOUSEHOLD_MEMBERS | Y | Y | N | N |
| TRANSFER_PET_OWNERSHIP | Y | N | N | N |
| ASSIGN_PET_TO_HOUSEHOLDS | Y | N | N | N |
| EXPORT_IMPORT_BACKUP | Y (solo principal para co-propietario: N) | Y | Y | Y (miembros: N, solo principal) |
| READ_MEDIA | Y | Y | Y | Y |
| WRITE_MEDIA | Y | Y | Y | N |
| DELETE_MEDIA | Y | Y | N | N |
| CREATE_SHARE_LINK | Y | Y | N | N |
| READ_ALERTS (017) | Y | Y | Y | N (resumen neutro) |

Nota: `EXPORT_IMPORT_BACKUP` figura Y para todos los roles en `can()`, pero `canActOnPet` lo limita al principal (los demás N). La prueba fija ambas capas.

### 1.3 Matriz `/api/admin/**` (referencia, sin duplicar)
Fuente única: `ADMIN_ROUTE_REGISTRY` (`admin-role-registry.ts`), ya contrastada con las rutas montadas por `t1525-registro-central-rutas-h7-011` (39+ operaciones). SUPER_ADMIN: todas. OPERATOR: parámetros, límites de escena, Acerca de, disputas, reinicio de cuota, más lo de SUPPORT. SUPPORT: aprobaciones, `session`, `me`, `pending-count`, `registrations`, `promo/*`. Solo SUPER_ADMIN: administradores, `person-id`, step-up de gobernanza, arbitraje por administrador único. Inicio/callback de Google = `PUBLIC_PRE_SESSION`. Deny-by-default: ruta montada y no declarada = 404 uniforme.

### 1.4 Contraste con la superficie montada (resultado)
- Barrido anónimo dinámico de ~170 rutas montadas fuera de `/api/admin/**` (con medios, escena y administración conectados): TODAS responden 401 `ERR-AUTH-UNAUTHENTICATED` salvo 17 rutas públicas por diseño (lista cerrada en la prueba; ninguna fantasma). Una ruta nueva sin clasificar rompe la prueba.
- Análisis estático: toda `app.<verbo>('/api/...')` fuera de los archivos públicos declara `onRequest`. Cero omisiones. Veredicto matriz: **CUMPLE, 0 hallazgos**.
- Límites del barrido: `emergency.routes.ts` (requiere `deps.emergency`) y las rutas `/internal/*` y `/healthz` no entran al barrido dinámico; la ficha QR ya tiene su batería (012) y `/internal/*` usa OIDC (T2542). El barrido de lectura horizontal/IDOR con cookie ajena es T2537 (`/sentinels`).

## 2. Hallazgos

Escala CRIT/ALTA/MEDIA/BAJA/INFO. Cada ALTA/MEDIA/BAJA con prueba roja (salvo H-S2-03, que exige contrato).

### ALTA
**H-S2-02 — Login sin limitador por IP ni global; crecimiento sin cota de `login_attempts`** (cierra T2567 como ALTA; primer paso de T2549)
- CWE-307, CWE-770 · OWASP A07:2021 Identification and Authentication Failures · ASVS 4.0.3 V2.2.1 (anti-automatización) · WSTG-ATHN-03.
- Ruta: `src/infrastructure/http/routes/auth.routes.ts:27` (sin limitador); `src/application/use-cases/auth-use-cases.ts:137-160` (contador solo por identificador normalizado; `:156` inserta una fila por cada identificador inexistente). `app.ts` (registerAuthRoutes recibe solo el limitador de registro) solo cablea limitadores a registro y Google, no a login.
- Evidencia: 200 logins fallidos con 200 identificadores distintos desde una misma IP (`203.0.113.9`) devuelven todos 401; ninguna 429; 200 filas en `login_attempts`. Rociado de contraseñas / credential stuffing sin freno más allá del coste scrypt; cada intento escribe en BD (DoS de almacenamiento).
- Prueba roja: `t2543` `[H-S2-02]`. Remediación sugerida: limitador por IP efectiva (con `trustProxyHops`, EDGE-018-009) y tope global, aplicado ANTES de scrypt y de escribir; tope de filas o purga por TTL ya existe (`login_attempts` TTL) pero no acota la ráfaga. Cuidado: no convertir el 429 por IP en bloqueo de la cuenta (ver INFO I-2).

### MEDIA
**H-S4-02 — scrypt por debajo del mínimo de OWASP**
- CWE-916 · OWASP A02:2021 · ASVS 4.0.3 V2.4.4 (hash con coste adecuado) / OWASP Password Storage Cheat Sheet.
- Ruta: `src/infrastructure/adapters/scrypt-password-hasher.adapter.ts:23` (`N=16384, r=8, p=1`). Mínimo: N=2^17 r=8 p=1, o equivalentes (2^16/p2, 2^15/p3, 2^14/p5, 2^13/p10).
- Prueba roja: `t2542` `[H-S4-02]` (r >= 8 y N*p >= 131072). Remediación: subir parámetros y re-hash al iniciar sesión (los hashes viejos siguen verificando porque el tope anti-DoS es el DEFAULT; subirlo no los rompe). Evaluar latencia y memoria en Cloud Run (maxmem = 256*N*r = 32 MiB con N=2^14; ~256 MiB con 2^17: dimensionar concurrencia, relacionado con límites ×2 de EDGE-018-009).

**H-S4-04 — `COOKIE_SECURE` por defecto `false` y aceptado en producción/staging (fail-open)**
- CWE-614, CWE-1188 · OWASP A05:2021 Security Misconfiguration · ASVS 4.0.3 V3.4.1.
- Ruta: `src/infrastructure/config/app-config.ts:214` (default) y `:607` (`cookieSecure: raw.COOKIE_SECURE === 'true'`). El despliegue actual fija `COOKIE_SECURE=true` (`deploy-argos.yml:297`, no modificado por mí), por eso no es explotable hoy; un entorno que omita la variable emitiría `argos_session` y `argos_admin_session` sin `Secure`.
- Prueba roja: `t2542` `[H-S4-04]` (production y staging con variable ausente o `false` deben fallar arranque con `AppConfigError` sobre `COOKIE_SECURE`; con `true` arranca). Remediación: exigirlo como el resto de secretos fail-closed de producción/staging.

### BAJA
**H-S1-01 — Mutaciones `approve`/`reject` de `/admin/registrations` sin verificación de `Origin`**
- CWE-352 · OWASP A01:2021 · ASVS 4.0.3 V4.2.2 (defensa en profundidad) · REQ-ADM9-005 / SC-009-014 (las mutaciones de `/admin` verifican el origen).
- Ruta: `src/infrastructure/http/routes/admin.routes.ts:166-172` (no llama a `hasForeignOrigin`, a diferencia de `parameters`, `scene-limits`, `about`, disputas, gobernanza y promo). Mitigado por `SameSite=Strict`, cookie con `Path=/api/admin` y exigencia de `X-Argos-Request: 1` sin CORS.
- Evidencia: con sesión SUPER_ADMIN y `Origin: https://evil.example` llega a la lógica de negocio (404 `ERR-ADMIN-REGISTRATION-NOT-FOUND` en vez de 403).
- Prueba roja: `t2538` `(b2)` recorre toda la matriz y lista las dos rutas (más INFO I-1). Remediación: `if (hasForeignOrigin(request)) throw ERR-AUTH-CSRF-REJECTED` antes del efecto.

**H-S2-01 — La guarda CSRF enumera verbos mutantes (lista blanca) y omite `QUERY`/verbos no seguros**
- CWE-352 · ASVS 4.0.3 V4.2.2.
- Ruta: `src/infrastructure/http/plugins/csrf-guard.ts:13` (`new Set(['POST','PUT','PATCH','DELETE'])`). Fastify 5 admite `QUERY`; hoy no hay rutas `QUERY` (el comodín `/api/admin/*` responde 404), por eso no es explotable, pero una ruta futura nacería sin CSRF.
- Prueba roja: `t2543` `[H-S2-01]`. Remediación: tratar como mutante todo verbo distinto de `GET/HEAD/OPTIONS`.

**H-S4-01 — `createOidcVerifier` no exige `exp`**
- CWE-613, CWE-345 · OIDC Core 3.1.3.7(9) · ASVS 4.0.3 V3.5.3.
- Ruta: `src/infrastructure/http/oidc-verify.ts:54` (`jwtVerify` sin `requiredClaims`; `google-oidc-verify.ts` sí lo exige). Rutas afectadas: `POST /internal/maintenance` y `/internal/scene-worker`. Solo explotable con un token firmado por Google sin `exp` (Google siempre lo incluye): defensa en profundidad.
- Prueba roja: `t2542` `[H-S4-01]` (hoy acepta, esperado `ERR_JWT_CLAIM_VALIDATION_FAILED`). Remediación: `requiredClaims: ['exp','iss','aud','sub']`.

**H-S4-03 — Política de contraseña sin lista de contraseñas comunes/filtradas**
- CWE-521 · ASVS 4.0.3 V2.1.7 (L1: comprobar contra top comunes/filtradas).
- Ruta: `src/domain/auth/password-policy.ts:26` (solo composición 10–128 + mayúscula + dígito + símbolo). `Password123!`, `Qwerty12345!`, `Welcome2026!` pasan.
- Prueba roja: `t2542` `[H-S4-03]`. Remediación: lista local embebida (pura, sin red) en el dominio; nota INFO: ASVS V2.1.9 desaconseja reglas de composición (decisión de producto, Neo).

**H-S2-03 — Sin listado ni revocación global de sesiones**
- CWE-613 · ASVS 4.0.3 V3.3.4 (L2). Hoy solo el cambio de contraseña revoca las demás sesiones (`revokeOthers`, `account-use-cases.ts:108`); las cuentas solo-Google no tienen contraseña ni otra vía. Sin prueba roja: exige contrato nuevo (Caso B a `/architect`). `t2543` fija que hoy no existe el endpoint para que el cambio sea deliberado. Mitigación existente: caducidad 30 min inactiva / 24 h absoluta.

### INFO (sin prueba roja; sin ronda de /oracle, §7.3)
- **I-1** `POST /api/admin/disputes/:id/step-up` valida el cuerpo antes del origen (`admin-disputes.routes.ts:111-118`): 422 en vez de 403 con origen ajeno; sin efecto porque el grant no se emite. Aparece en la lista de `t2538 (b2)`.
- **I-2** Bloqueo por identificador (`INV-AUTH-005`, 5 fallos / 15 min): por diseño, un atacante puede mantener bloqueada a una víctima conocida (CWE-645). Mitigar con el limitador por IP de H-S2-02 y, si Neo lo decide, bloqueo por par (identificador, IP). Conducta uniforme para usuarios existentes e inexistentes verificada (sin enumeración).
- **I-3** `Vary: Cookie` no se añade a rutas que fijan su propio `Cache-Control` (`app.ts:112`, p. ej. `/api/auth/me`); con `private, no-store` es inocuo.
- **I-4** `POST /api/auth/login` 200 no lleva `Cache-Control` (POST no cacheable por defecto).
- **I-5** Un verbo `QUERY` sin cuerpo responde 422 en cualquier ruta (incluidas inexistentes), idéntico con y sin sesión: no hay diferencial; solo se anota con H-S2-01.
- **I-6** Sesiones concurrentes sin tope por usuario; combinado con H-S2-02 amplía el crecimiento de `sessions` solo para quien conoce credenciales válidas (bajo).
- **I-7** Sin `/api/auth` de recuperación de contraseña: no existe flujo de enlace de recuperación que auditar (T2544 cubre invitaciones/compartir/QR).
- **I-8** En el arnés sin `deps.sharing`, `/api/shared/**` y `GET /api/auth/google/start` sin Google configurado responden 500 `ERR-INTERNAL-UNEXPECTED` (fail-closed por configuración ausente; no ocurre con la composición real).

## 3. Verificado sin hallazgos (regresión verde)
Cookie `argos_session` (`HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=86400`, `Secure` según `cookieSecure`) y expiración simétrica al logout; token 32 bytes CSPRNG base64url (2000 emisiones sin repetir); hash SHA-256 del token en BD (nunca en claro); logout idempotente que revoca en servidor; cambio de contraseña conserva solo la sesión actual y un cambio fallido no revoca; fijación de sesión (login con cookie previa emite token nuevo); inactividad 30 min y tope 24 h; `private, no-store` bajo `/api` con sesión; CSRF exacto (`'1'`; `true`, `0`, `1 `, `yes` rechazados) en 9 mutaciones de usuario; sin CORS; lockout idéntico para usuarios existentes e inexistentes. `/admin`: cabeceras `X-Admin-Role`, `X-Forwarded-User`, `Authorization: Bearer` forjados y cookies inventadas no abren ninguna de las rutas de la matriz (404 idéntico a ruta inexistente); sesión de usuario no abre `/admin` y sesión de admin no abre la API de usuario; CSRF en toda mutación `/admin` con sesión válida; cookie admin `HttpOnly; Secure; SameSite=Strict; Path=/api/admin; Max-Age=1800`; revocación en servidor (DELETE con `Origin`), inactividad 10 min que una lectura no renueva (tope 30), baja del delegado revoca en la petición siguiente; lecturas 200 con `no-store`. OIDC (`/internal/*` y acceso Google): rechazo de `alg:none`, HS256 con la clave pública como secreto, `nbf` futuro, `aud` ajena, `kid` desconocido, firma truncada, `email_verified` como cadena, nonce ausente.

## 4. Gates de etapa 1 (salidas reales)
- `npx tsc --noEmit`: exit 0.
- `npx vitest run` de los 4 archivos nuevos: Test Files 3 failed | 1 passed (4); Tests 7 failed | 48 passed (55). Las 7 rojas son exactamente H-S4-01, H-S4-02, H-S4-03, H-S4-04, `(b2)` origen (H-S1-01 + I-1), H-S2-01 y H-S2-02. t2536 21/21 verde.
- `bash scripts/verify-oracles.sh`: archivos analizados 906; oráculos débiles 0; CUMPLE (tras sustituir `not.toBeNull`/`toThrow()` por aserciones exactas).
- `bash scripts/verify-traceability.sh --feature 018`: CUMPLE (48/48 IDs propios mapeados; pureza 0 violaciones).
- Las 7 rojas son esperadas hasta T2559/T2560 (B9); `/keymaker` las pone en verde y `/sentinels` re-testea (T2561).

## 5. Entrega a /keymaker (B9) y dependencias
1. ALTA H-S2-02 -> T2559 (limitador de login por IP/global; antes de scrypt y de escribir). Coordinar con T2549/T2567/T2564 (`trustProxyHops`, límites ×2).
2. MEDIA H-S4-02, H-S4-04 -> T2560. H-S4-02 con re-hash al login; revisar `maxmem`/concurrencia.
3. BAJAS (H-S1-01, H-S2-01, H-S4-01, H-S4-03) corrección pequeña pre-autorizada por NFR-018-001 cuando toquen el mismo archivo; H-S2-03 requiere `/architect` (contrato).
4. Pendiente mío: T2556 (checklist ASVS L2) tras T2555 de `/trinity`.
