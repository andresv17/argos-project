# Architect 015 Bloque F - SUPER_ADMIN no raiz en las 7 operaciones de gobernanza (2026-11-29)

Consulta de /keymaker (t1846, matriz rol x fila). Fuente: admin-governance.openapi.yaml 0.3.0.

## Lo que define el contrato
- Cada una de las 7 operaciones: "Solo SUPER_ADMIN raiz" y responde 401/403/404 (+ el resto por operacion), todas con $ref Problem generico.
- ORDEN (linea 13): X-Argos-Request (403) -> sesion (401) -> **rol (403)** -> ... -> existencia (404). El control de rol precede a la existencia; "raiz" es parte del control de rol.
- NO define ningun codigo de "raiz requerida". change_note 0.3.0: "Sin codigos de error nuevos". El unico codigo de rol del catalogo es ERR-ADM11-ROLE-NOT-AUTHORIZED. 404 uniforme NO esta definido para no-raiz (los 404 son de existencia, tras el rol).

## Decision
Ni (a) ni (b). El comportamiento de src es el conforme: 403 ERR-ADM11-ROLE-NOT-AUTHORIZED para SUPER_ADMIN no raiz. Mi acta previa (404 uniforme) fue una prevision erronea: contradice el ORDEN del contrato (rol 403 antes que 404). No hay cambio de contrato ni de src. Sin Validation Required por contrato.

- src: ninguno. src/infrastructure/http/routes/admin-governance.routes.ts:92 (rootActor) ya lanza ERR-ADM11-ROLE-NOT-AUTHORIZED si !isRoot.
- El defecto esta en t1846: asume que "permitido por registro (SUPER_ONLY)" implica "ni 403-de-rol". Para estas 7 filas el registro es condicion necesaria, no suficiente; la raiz la exige el manejador.

## Cambio exacto en tests/integration/t1846-rutas-admin-por-rol-013.spec.ts (segunda prueba, lineas ~67-85)
1. Constante ROOT_ONLY con las 7 claves `${method} ${path}` (GET /api/admin/administrators/persons; PUT /api/admin/administrators/{adminId}/person-id; POST /api/admin/governance/step-up; GET, POST, DELETE /api/admin/disputes/{disputeId}/solo-arbitration; POST /api/admin/disputes/{disputeId}/solo-arbitration/execute).
2. Para fila en ROOT_ONLY y role === 'SUPER_ADMIN' (sesion `sa`, delegado no raiz): esperado `refused(r)` es true (403 + ERR-ADM11-ROLE-NOT-AUTHORIZED). OPERATOR y SUPPORT: sin cambio (refused). Nada se relaja.
3. Anadir la rama positiva con la sesion raiz (`root` de loginRoot) para esas 7 filas: `!refused(r) && !unmounted(r)` (la raiz pasa el rol; 404/409/422 por id/cuerpo ficticio son validos, no 403-de-rol ni ruta no montada).
4. Resto de filas (30 previas): igual que hoy (SUPER_ADMIN delegado no raiz pasa en SUPER_ONLY).
Valores finales por fila ROOT_ONLY: SUPER_ADMIN delegado 403/ERR-ADM11-ROLE-NOT-AUTHORIZED; OPERATOR 403/idem; SUPPORT 403/idem; raiz: distinto de ese 403.
Actualizar el titulo/comentario de cabecera (linea 11) para decir que en las 7 de 015 "dentro" exige ademas raiz.

Nota: no es regresion de permisos; es mas restrictivo, no abre nada a OPERATOR/SUPPORT.
