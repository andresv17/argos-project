# Veredicto /oracle — cierre de Bloque F (023, [GH:#76]) — 2026-12-11

Objeto: 2bb8019..1d722aa (508ac17, 1d722aa de /keymaker) y 231bd77 (T3637 de /link). Veredicto: **FAIL** (0 CRIT, 1 ALTA, 1 MEDIA, 1 BAJA, 3 INFO). Sin push, sin [x].

## Gates de etapa 1 (en disco)
- `npx tsc --noEmit`: rc=0.
- vitest dirigido (19 specs tocados, incluye t3636 x2, t3635, t3810, t3629, t3632, retención, persistencia, t1247 api/persistencia, t1810, t3519, t3633 contratos, 4 pins terraform): 19/19 archivos, 217 pasan, 2 omitidos (INFO).
- `verify-oracles.sh`: CUMPLE (1203 archivos, 0 débiles). `verify-traceability.sh --feature 023`: CUMPLE (147/147, pureza 0).

## 1. Orden de Neo, punto por punto
1. Plantilla `#invite=`: CUBIERTA (`invitationLink` en fragmento; la UI acepta fragmento y mueve la consulta antigua al fragmento).
2. T-2: CUBIERTA (60 s con frontera a 60 s exactos, tope 5 -> ERR-INV23-LIMIT-REACHED, 429 ERR-RATE-LIMITED con Retry-After; spec t3635).
3. Purga por `expires_at` y «Invitado por X» en PENDING_APPROVAL: CUBIERTA (SQLite y PG conservan la CONSUMED de cuenta PENDING; memoria no ve cuentas, documentado; `listInvitersOfConsumers` en /admin Solicitudes).
4. H-04: CUBIERTA (`sendingPaused` reevaluado al enviar la verificación).
5. H-05: CUBIERTA (el contexto se enlaza en `linkApprovedAccountContext` al aprobar; la ventana de 7 días corre desde la aprobación).
6. C-4: CUBIERTA en código (`ARGOS_INVITE_HMAC_SECRET` mín. 32, distinta de la de auditoría, versión 1..9999, columna `email_hash_version`, retiro de otras versiones en mantenimiento; falla cerrado con resend y con NODE_ENV=production). Ver A-1: choca con el workflow.
7. C-5: CUBIERTA (`anonymizeForUser`: PENDING -> REVOKED, inviter -> seudónimo, consumed_by -> NULL, email_hash -> ceros, en los tres repositorios).
8. C-6: CUBIERTA (bloque 12 de privacy-content.ts con proveedor, qué se guarda y supresión; fixture legal actualizado).

## 2. Coherencia código-contratos
Código y tipos generados v45 usan 0.1.2, 1.15.5 y 1.8.1; la firma de Neo (APPROVED, 2026-12-11) está en el árbol de trabajo. Ver M-1: esa firma no está commiteada.

## 3. Terraform y workflow
- Nombre inyectado `ARGOS_INVITE_HMAC_SECRET` = el que lee el código: OK.
- Sin `secret_version`, sin `latest`, solo versión numérica validada, `::add-mask::`; sin secretos reales (grep de patrones re_/AKIA/PRIVATE KEY: 0). Contenedores con `prevent_destroy`; run = secretAccessor, deployer = viewer. Pins de terraform-*.spec.ts en verde.
- Ver A-1.

## Hallazgos
- **A-1 (ALTA, corrección de /link, workflow)**: el Dockerfile fija `ENV NODE_ENV=production` y `loadInviteHmacConfig` lanza error si `ARGOS_INVITE_HMAC_SECRET` falta con NODE_ENV=production. `deploy-argos.yml` (231bd77) inyecta ese secreto SOLO si existen versiones de AMBOS secretos (Resend y HMAC); si no, imprime «la app arranca con el correo desconectado» y despliega sin él. Resultado: mientras Neo no cargue ambos secretos, la nueva revisión no arranca (el despliegue falla; Cloud Run conserva la anterior). El comentario del workflow y de preparacion-T3637 son falsos con este código. Opciones: (a) el workflow inyecta el HMAC siempre que exista su versión y falla con mensaje claro si no existe; o (b) /keymaker permite el HMAC de desarrollo en producción solo con correo desconectado (decisión de Neo: C-4 pidió fallo cerrado en producción, así que (a) es lo coherente). Además, Neo debe cargar el HMAC antes del primer despliegue de esta rama. Ningún test cubre la combinación.
- **M-1 (MEDIA, documental/proceso)**: HEAD (1d722aa) todavía tiene los tres contratos en `x-sdd-status: DRAFT`; las firmas APPROVED y README/tasks.md están sin commit (árbol de trabajo). 1d722aa compiló v45 contra borradores. Acción: /morpheus commitea las firmas de Neo antes del PR (no cambia código).
- **B-1 (BAJA)**: README de contratos línea 18 conserva una fila «DRAFT 0.1.1» duplicada junto a la APPROVED (línea 17).
- **INFO**: nota (a) de email-invitations 0.1.0 y 0.1.1 sigue diciendo que el token viaja en el query (documental, no bloquea; no se repite ronda). 2 pruebas omitidas por entorno. La exclusión de logs `/register?invite=` de Terraform es transición correcta (solo correos antiguos); retirar al vencer.

## Siguiente
/link corrige el workflow (A-1) y sus comentarios; /keymaker o /link agrega un spec de pin del workflow si procede; /morpheus commitea las firmas (M-1). Revalidación corta solo de A-1 (cambia despliegue) y luego cierre. Neo: cargar `argos-invite-hmac-secret` (y Resend) antes del primer despliegue.

FROM: Oracle · TO: Morpheus · STATUS: FAIL (1 ALTA)
