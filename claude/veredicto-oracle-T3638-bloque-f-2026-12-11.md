# Veredicto /oracle — T3638 (feature 023, Bloque F, [GH:#76]) — 2026-12-11

Objeto: 362a759..c89c37d. Veredicto: **PASS CON CONDICIONES** (0 CRIT, 0 ALTA, 2 MEDIA, 3 BAJA, 3 INFO). T3638 queda en REVIEW; no se marca [x].

## Gates de etapa 1 (en disco)
- `npx tsc --noEmit`: rc=0.
- vitest dirigido (30 specs tocados 362a759^..c89c37d, sin tests/security): 30/30 archivos, 433 pasan, 14 omitidos (INFO: omitidos por entorno, no se inspeccionaron uno a uno).
- `bash scripts/verify-oracles.sh`: CUMPLE (1201 archivos, 0 oráculos débiles).
- `bash scripts/verify-traceability.sh --feature 023`: CUMPLE (147/147 IDs mapeados, pureza 0).
- Actas previas presentes: informe-trinity-T3634, informe-lock-T3635, dictamen-rama-T3636 (todas en claude/).

## 1. Correcciones de c89c37d
- H-01 (ALTA): CUBIERTA. Reenvío responde 404 uniforme si `expiresAt <= now`; tope de activas aplicado al reenviar (`countActive - 1 >= maxActive` -> ERR-INV23-LIMIT-REACHED); la UI oculta Reenviar en EXPIRED. Sin regresión: la fila reenviada no vencida sigue contando, la rotación de token y el 404 de ajena/otro correo no cambian. Spec t3635 la cubre.
- H-02: CUBIERTA. Con verificación exigida y sin envío no se emite token y `approvalBlockedByVerification` bloquea la aprobación (409). Ver B-1.
- H-07: CUBIERTA (pausa reevaluada dentro de la tarea diferida, antes de enviar).
- H-08: CUBIERTA (instante tomado dentro de la transacción en enviar/reenviar y fresco al consumir en el registro).
- H-10: CUBIERTA (purga SQLite y PG excluye tokens de cuentas PENDING; paridad de ambos repositorios).
- T-3: CUBIERTA (CONTROL amplía bidireccionales, ancho cero, soft hyphen, BOM).
- Purga/reenvío/verificación: sin regresión observada en código ni en las 433 pruebas.

## 2. Contratos
- email-invitations 0.1.1 y admin-parameters 1.15.4: APPROVED, compilados en v45 y alineados con el código.
- 0.1.2, 1.15.5 y admin-registrations 1.8.1 siguen DRAFT. Pero el código YA implementa lo que declaran (ver M-1).

## 3. Decisiones de Neo abiertas
H-03, H-04, H-05, H-06, T-1, T-2, C-1, C-4, C-5, C-6: el código NO las resuelve (purga por created_at intacta, plantilla sigue en `/register?invite=` sin fragmento, sin tope de resend_count, secreto HMAC compartido sin cambios, sin aviso de privacidad). Están anotadas en los informes y en el log de keymaker («sin tocar H-03..H-06, T-1, T-2»), pero NO en tasks.md ni en un registro único (B-2).

## 4. EMAIL_DRIVER
Código correcto: sin `EMAIL_DRIVER` -> `null`, aviso al arrancar y 503 ERR-INV23-SENDING-PAUSED; `resend` exige RESEND_API_KEY y EMAIL_FROM válidos o la app no arranca (falla cerrado); sin adaptador nulo/memoria en runtime. Ver M-2.

## Hallazgos
- **M-1 (MEDIA, decisión de Neo)**: el código usa contratos DRAFT: ruta `POST /api/auth/google/start-invite` (0.1.2), claves `email.verification_required` y `email.verification.ttl_hours` en el catálogo de 44 (1.15.5; el catálogo del código comenta «Pendiente de enmienda»), y `emailVerified` en /admin Solicitudes (1.8.1). Los borradores admiten que describen lo ya implementado, pero hasta que Neo los firme (y se compilen) hay deriva código-contrato. Acción: Neo firma o rechaza los tres; no requiere cambio de código si firma.
- **M-2 (MEDIA, decisión/acción de Neo)**: `.env` local (ignorado por git, no versionado) define `EMAIL_DRIVER=resend` con RESEND_API_KEY real y `EMAIL_FROM=Tipi <no-reply@tipi.pet>`. Contradice la condición C-1 del dictamen de /rama («EMAIL_DRIVER no se define en ningún entorno» hasta decidir proveedor). Terraform/CI/Docker no lo definen. Acción: Neo comenta esas variables hasta decidir C-1 (la API key queda a su criterio; no se toca desde aquí).
- **B-1 (BAJA, corrección menor de código opcional)**: `approvalBlockedByVerification` con verificación exigida y sin correo disponible bloquea toda aprobación, incluso cuentas sin correo (solo teléfono) o ya existentes. Es falla cerrada y por defecto está apagado; conviene exceptuar `account.email == null`.
- **B-2 (BAJA, documental)**: las decisiones abiertas no figuran en tasks.md; recomendado añadir nota en T3637/T3638 o bitácora de Morpheus.
- **B-3 (BAJA, correción de código pendiente C-2/C-3)**: siguen sin corregirse M-1 de /rama (cutoff expires_at), el ejemplo de remitente del adaptador (`invitaciones@tipi.pet`) y la plantilla con `?invite=` en query (exclusión de logs inexistente en terraform/logging.tf). Ya figuraban como pendientes antes del PR de cierre.
- INFO: 14 pruebas omitidas; fixture de pruebas de la UI muestra advertencias de useLayoutEffect SSR (ruido); T3638 depende además de T3637 (/link) aún no ejecutada.

## Clasificación
- Requieren decisión de Neo: M-1 (firma de 3 borradores), M-2 (EMAIL_DRIVER local), y las abiertas H-03, H-04, H-05, H-06, T-1, T-2, C-1, C-4, C-5, C-6.
- Requieren corrección de código (no bloquean T3638): B-1 y B-3 (/keymaker antes del PR de cierre).

FROM: Oracle · TO: Morpheus · STATUS: PASS con condiciones
