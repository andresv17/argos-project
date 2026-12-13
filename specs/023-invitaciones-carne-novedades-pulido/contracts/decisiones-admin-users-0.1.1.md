# Decisiones pendientes de Neo — enmienda admin-users 0.1.1 (DRAFT)

Estado: PROPUESTA del Architect (2026-12-10), sin firma. Contrato asociado: `openapi/admin-users-0.1.1.openapi.yaml` (DRAFT, approval null, enmienda 0.1.0 APPROVED, que no se edita). Origen: informe de /keymaker, commit bcef8a0.

## Ya resuelto en el borrador (sin decisión de producto; Neo solo firma)
1. `userRef` en `AdminUserSummary`: la implementación (`admin-users-use-cases.ts`, `viewOf`) lo devuelve = `users.id` (ACTIVE) o id de fila de traza (INACTIVE). Es coherente con la spec (D23-23, INV-023-001: opaco, sin PII) y con el `targetId` del step-up de admin-governance 0.4.0. Se declara requerido.
2. `locked` (boolean, solo ACTIVE, derivado de `isLockedOut`): la UI ofrece Desbloquear solo si true. No expone intentos ni instantes.
3. Código del 409 «no bloqueada»: la spec NO exige código propio (REQ-USR23-009/D23-11 no lo mencionan; el catálogo 023 solo tiene USR23-NOT-FOUND y USR23-GOOGLE-ONLY). Se documenta `ERR-ADM11-INVALID-TRANSITION` (409 vigente de 011). No se crea código nuevo.
4. Roles: lectura = OPERATIONS (SUPER_ADMIN y OPERATOR), acciones = SUPER_ONLY, 403 de rol = `ERR-ADM11-ROLE-NOT-AUTHORIZED`. Documentado. Discrepancia con la spec, ver D-1.

## D-1 (Nivel 2 / producto) — «ADMIN» de D23-11 vs. roles reales
- Spec D23-11: lectura «`ADMIN` y `SUPER_ADMIN`». Los roles de plataforma reales son SUPER_ADMIN, OPERATOR y SUPPORT; no existe `ADMIN`. La implementación mapea ADMIN -> OPERATOR (SUPPORT no lee usuarios).
- Recomendación: confirmar ADMIN = OPERATOR y anotarlo en spec D23-11 (edición de spec es de Neo/Architect con su orden). Alternativa: abrir la lectura también a SUPPORT (no recomendada: mínimo privilegio).

## D-2 (seguridad/producto) — «cambio forzado» de la clave temporal (T3579 pendiente)
Spec D23-10 A exige «cambio forzado». Hoy el reset solo emite la clave temporal y revoca sesiones; falta que el login de usuarios finales lo imponga. Esto toca el contrato de login (auth), no admin-users, por eso va aquí y no en el contrato.
Forma mínima recomendada:
- Persistencia: columna `users.must_change_password` (boolean, default false); `adminResetUserPassword` la pone en true. Cambiar la contraseña la pone en false.
- Login: con credenciales correctas y flag true, el login responde 200 con sesión RESTRINGIDA y cuerpo `{ passwordChangeRequired: true }` (sin código de error: no es un fallo). Alternativa descartada: 403 con código nuevo, porque obliga a crear catálogo y confunde a clientes.
- Sesión restringida: solo autoriza `POST` de cambio de contraseña (sin pedir la actual, ya que se acaba de autenticar con la temporal) y logout; cualquier otra ruta responde 403 con el código ya existente de sesión insuficiente (a verificar en el catálogo, sin crear uno nuevo).
- Caducidad: la clave temporal vence a las 24 h (parámetro; propuesta) y es de un solo uso en el sentido de que al cambiarla se invalida.
- Alcance: requiere enmienda del contrato de auth vigente (versión nueva DRAFT) y nueva tarea; no entra en 0.1.1.
- Alternativa más barata: sin flag; la clave temporal caduca a las 24 h y la UI de usuario sugiere cambiarla. NO cumple «cambio forzado»: solo viable si Neo relaja D23-10.
- Recomendación: la forma mínima (flag + sesión restringida), como enmienda aparte, o diferir T3579 explícitamente con orden de Neo.

## D-3 (menor) — firma
Si Neo aprueba 0.1.1, firmar el contrato (status APPROVED lo fija solo Neo). El código ya devuelve userRef; falta que `locked` se implemente en `viewOf` y en `src/presentation/admin/users-api.ts` (tarea para /keymaker tras la firma).
