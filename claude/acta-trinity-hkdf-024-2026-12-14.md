# Acta /trinity — Diseño HKDF (T4171), DEUDA-024-CONSOLIDAR-SECRETS-GCP, Feature 024 — 2026-12-14
Entradas: `claude/log-keymaker.md` (commit 8daad04, inventario T4170), `research.md` §R-SEC24, REQ-SEC24-001..003, INV-024-006, `terraform/secret_manager.tf`, config de `src/infrastructure/config/*`, `registration-ticket.ts`, y mi dictamen previo `claude/veredicto-trinity-024-2026-12-14.md` §2.5 y §3 (T24-03/12/13/14). Solo lectura; no se implementó nada. Este documento es el acta que exige T4171.

## Veredicto: DISEÑO APROBABLE con condiciones C1..C8 (sin CRIT; ninguna ALTA nueva)
La separación criptográfica por propósito se mantiene. T4173/T4174 quedan habilitadas cuando Neo emita T4172 y se cumplan las condiciones.

## (a) Clasificación: correcta, 8 + 7 = 15
- **Derivables (8):** audit, share-ip, phone, scene-quota, invite, invite-email-enc, unsubscribe, suppression. Son bytes aleatorios propios con un único uso. Correcto.
- **No derivables (7):** database-url, google-oauth-client-secret, gemini-api-key, resend-api-key (credenciales de tercero); email-webhook-secret (lo emite Resend, `whsec_`); origin-verify-secret (se comparte con Cloudflare); admin-emails (configuración y PII, no clave). Correcto: ninguno puede o debe derivarse. `admin-emails` ni siquiera es secreto criptográfico; tratarlo como configuración.
- **Discrepancia a corregir (BAJA):** `research.md` §R-SEC24 resume «7 + 1 = 8 secretos»; consistente con 7 no derivables + maestra. El log de keymaker no la contradice. Sin acción.
- **Adición necesaria (MEDIA-1):** el ticket de registro (`argos|v1|registration-ticket`, hoy `auditHmacSecret`) es un **noveno propósito** y el enum cerrado de REQ-SEC24-001 solo lista 8. Hay que añadir `registration-ticket` al enum (enmienda de spec/INV-024-006 por `/architect`; yo no edito specs). No reutilizar `audit` para firmarlo tras migrar.

## (b) Diseño HKDF — aprobable
1. **Maestra** `argos-master-key`: 32 bytes aleatorios decodificados de base64url (rechazar longitud distinta, caracteres inválidos, y valores conocidos de desarrollo/prueba en producción). Contenedor sin `secret_version` en Terraform (no entra al state), `secretAccessor` solo para la cuenta `argos-run`, alerta de accesos.
2. **Derivación:** `HKDF-SHA256(ikm = maestra, salt = constante fija del servicio, info = "argos|v1|<propósito>|k<N>", L = 32)` con `node:crypto.hkdfSync`, sin dependencias. El `salt` es el mismo para todos; la separación la da `info`. (El código actual del ticket usa un salt propio `argos-registration-ticket`; al migrar, unificar el salt para evitar dos convenciones, o mantenerlo si se prefiere dejar el vector actual — decidir y documentar, ver C5.)
3. **Enum cerrado:** `type Purpose = 'audit'|'share-ip'|'phone'|'scene-quota'|'invite'|'invite-email-enc'|'unsubscribe'|'suppression'|'registration-ticket'`; `deriveSecret(purpose: Purpose, k: number)` no acepta `string`; `info` se arma solo desde la constante tipada; `k` entero 1..9999 validado. Prueba de unicidad: las 9 claves derivadas son distintas por pares y distintas del IKM; vectores RFC 5869 (SHA-256) para el módulo.
4. **Sin reutilización de la raíz entre propósitos:** la maestra nunca se usa directamente como clave HMAC ni de cifrado; todo uso pasa por `deriveSecret`. `invite-email-enc` (AES-GCM) y los HMAC usan propósitos distintos y nunca la misma salida. Regla de lint/SAST: prohibir `createHmac`/`createCipheriv` con la maestra o con un `info` no tipado.
5. **Versiones:** la versión de la maestra va en el nombre/versión del secreto y en `ARGOS_MASTER_KEY_VERSION`, no en `info`; cada dato guardado se etiqueta `(versión de maestra, versión de propósito k)`. Rotación por propósito = subir `k<N>` (barata); rotación de la maestra = `ARGOS_MASTER_KEY_PREV[_VERSION]` y doble cálculo.
6. **Falla cerrada:** sin maestra válida en producción la app no arranca y NO cae a los secretos legados (INV-024-006). En desarrollo/test, maestra constante con prueba de que ninguna clave de producción coincide y de que la constante se rechaza en `NODE_ENV=production`.

## (c) `_PREV` en T4174: SÍ para audit, share-ip, phone, scene-quota e invite
Matiz importante: en la migración el **papel de `_PREV` lo cumple el secreto legado** (el valor actual de cada variable pasa a ser la clave «vieja»), mientras la derivada pasa a ser la «nueva». Por eso:
- **audit** (36 meses, correlación de auditoría), **share-ip**, **phone** e **invite** son hashes de búsqueda de larga vida: `_PREV` (legado + versión) es **obligatorio** y no se retira hasta la purga más larga; las consultas usan `IN (h_nueva, h_prev)`. Sin esto se pierde la correlación o se reabre el acceso a datos ya registrados (T24-03).
- **scene-quota**: la clave de cuota es de ventana corta; `_PREV` obligatorio solo durante esa ventana (si no, el contador se reinicia y un usuario recupera cuota al migrar). Retirable al vencer la ventana (CAUTELA: el patrón actual exige que scene-quota y audit sean distintos; la derivada lo cumple por `info`, mantener la prueba de distinción).
- **unsubscribe, suppression, invite-email-enc** ya tienen `_PREV`; deben pasar por el mismo mecanismo (legado como `_PREV`), sin romperlo. En especial **suppression**: una dirección suprimida debe seguir suprimida (EDGE-024-018).
- **registration-ticket** (cookie de 14 días): al migrar, verificar con la derivada y luego con la clave legacy (la derivada de `audit`) durante 14 días; después retirar.

## Hallazgos
- **CRIT:** ninguno. **ALTA:** ninguno nuevo (T24-03 sigue cubierto por el plan de doble búsqueda).
- **MEDIA-1:** añadir `registration-ticket` al enum cerrado (arriba) — enmienda de spec por `/architect`.
- **MEDIA-2 — Comentario/invariante preexistente contradictorio.** `invite-email-enc-config.ts` declara «NUNCA derivado de otra clave» y `email-lists-config.ts` exige secretos DISTINTOS entre sí. Con HKDF por propósito la independencia se mantiene en sentido criptográfico, pero el código y sus pruebas de gobernanza actuales rechazarían una derivada o se contradirían. T4174 debe actualizar esas reglas/validaciones y mover la comprobación de «distintos» a «derivados con propósitos distintos». Sin hacerlo, rompe pruebas existentes o deja una invariante falsa.
- **BAJA-1:** el valor de seguridad neto es nulo o ligeramente negativo (radio de compromiso mayor para quien lea solo Secret Manager; la SA ya los lee todos). La decisión es operativa; Neo ya ratificó D24-14 = A, aquí no se reabre.
- **BAJA-2:** `DEUDA-023-AUDIT-HMAC` sigue fuera del lote.
- **INFO-1:** costo: centavos al mes; el ahorro real es operativo.
- **INFO-2:** la clave vieja no se retira hasta la purga más larga (36 meses); T4175 no retira legados en 024.

## Condiciones para habilitar T4173/T4174
C1 enum cerrado tipado y con `registration-ticket`. C2 maestra en base64url de 32 bytes, validada. C3 `info = argos|v1|<propósito>|k<N>`, versión de maestra fuera de `info`. C4 etiquetado `(maestra, k)` en cada dato nuevo. C5 salt único y documentado. C6 `_PREV` según la sección (c), con `IN (h_nueva, h_prev)` en búsquedas de hash. C7 falla cerrada en producción sin retorno a legados y desarrollo distinto de producción. C8 pruebas de T4176: RFC 5869, unicidad por pares, rechazo de clave de otro propósito, transición `_PREV`, arranque abortado. Requisito de proceso: orden explícita de Neo (T4172) antes de implementar.

## Recomendación
Aprobar el diseño con C1..C8. Escalar MEDIA-1 a `/architect` (enmienda de enum) y pedir a `/keymaker` que trate MEDIA-2 dentro de T4174. T4171 puede pasar a REVIEW; `[x]` y T4172 son de Neo.
