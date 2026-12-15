# Veredicto /trinity — Feature 024, Bloque D (#180), T3979 — 2026-12-14

Alcance: HEAD 42fb4a6 del worktree argos-wt-024. Revisión estática de código en disco; no se ejecutó la suite.
Semgrep local (p/typescript + p/secrets, 8 archivos tocados): 0 hallazgos.

## Resultado: sin CRIT, sin ALTA, sin MEDIA. 2 BAJA, 4 INFO.

### BAJA
- BAJA-1 Carrera de `unlinkGoogle` (dos peticiones simultáneas): `account-credentials-use-cases.ts:122-137`. En Postgres (READ COMMITTED) ambas pueden leer la identidad antes del commit de la otra. La segunda `deleteByUserAndProvider` borra 0 filas y no se comprueba, así que se envían dos avisos `GOOGLE_UNLINKED` y se escriben dos filas de auditoría. No hay escalada de privilegios, porque ambas llevan la contraseña correcta. Mitigación: exigir `deleteByUserAndProvider(...) >= 1` o lanzar `googleNotLinked()`.
- BAJA-2 Bloqueo por contador compartido: `DELETE /api/account/google` (`google-auth.routes.ts:~166`) no tiene limitador por ruta; solo el contador por usuario de `verifyCurrentPassword` (`account-use-cases.ts:70-78`). Quien tenga una sesión robada puede provocar el 429 del propio titular en changePassword y deleteAccount. Es el mismo diseño que ya existía; la sesión robada ya es un compromiso mayor. Aceptable. Opcional: añadir `limiter.consume` como en `createPassword`.

### INFO
- INFO-1 `ConfirmPasswordReset` (`password-reset-use-cases.ts:~123`) escribe con `users.update` incondicional, no con CAS sobre el centinela. Si corre a la vez que `createLocalPassword`, el reset (que prueba control del correo) puede sobrescribir la contraseña recién creada. Es coherente con la recuperación de cuenta y no es una vía de ataque nueva.
- INFO-2 Decisión de producto T24-04 (reset en cuentas solo-Google): quien controle el correo verificado ya puede tomar la cuenta. La mitigación residual (`PASSWORD_CREATED` al correo principal y al local distinto) está implementada en `transactional-email.ts:54-60`. Todas las sesiones se revocan.
- INFO-3 `googleNotLinked()` reutiliza `ERR-AUTH-GOOGLE-LINK-CONFLICT` (comentado en el código, pendiente de /architect). No tiene implicación de seguridad.
- INFO-4 `clean()` de las plantillas no elimina `{`/`}`. Si el username admitiera `{{b:` se podría alterar el marcado en negrita, pero el HTML sigue escapado (`escapeHtml`), así que no hay XSS. Patrón preexistente.

## Verificado (OK)
1. IDOR/autorización: los 3 endpoints nuevos usan `requireSession` (por defecto DENY, así que bloquea sesiones restringidas por clave temporal). `userId` sale de la sesión, nunca del cuerpo. Los casos de uso comprueban `session.userId === userId` y el estado AUTHENTICATED dentro de la transacción. `bodyLimit: 1024`. El esquema es cerrado: `reauthGrantId` y campos extra se rechazan.
2. Intención no intercambiable: `findDeletionProof`, `markDeletionProof` y `consumeDeletionProof` filtran por `intent` en SQLite, Postgres y memoria. La migración 0080/0084 añade `CREATE_PASSWORD` al CHECK con `user_id` y `origin_session_hash` obligatorios. Una prueba DELETE no sirve para CREATE_PASSWORD ni al revés. `proveOwnership` exige sesión de origen viva y de la misma cuenta, cuenta sin contraseña, `sub` vinculado y `auth_time` reciente.
3. Prueba ligada: la consulta usa `user_id` + `origin_session_hash` (hash de ESTA sesión), y luego `pendingSubject` debe coincidir con una identidad vinculada. Si algo falla, el mismo 403 `ERR-CRD24-REAUTH-REQUIRED`. Una sesión distinta del mismo usuario no puede usar la prueba.
4. Carrera de dos crear-contraseña: la prueba se consume con DELETE (compare-and-set por rowCount) y después `UPDATE ... WHERE password_hash = centinela` (rowCount 1). Todo ocurre en una transacción: si cualquiera falla, se revierte también el consumo. El perdedor recibe 403 o 409, nunca sobrescribe. La contraseña débil se rechaza en la fase A, antes de consumir la prueba.
5. Reset 202: la rama solo-Google ejecuta el mismo trabajo interno que una cuenta local (invalidar, insertar token, enviar el mismo tipo `PASSWORD_RESET_LINK`). Se mantiene el descarte de correo no verificado y el limitador por IP y por correo. Ya no se emite `PASSWORD_RESET_GOOGLE_ONLY`, así que desaparece el oráculo método-de-acceso. La respuesta sigue siendo neutra.
6. Desvincular: el 429 se evalúa antes del hash (`assertNotLockedOut` antes de `hasher.verify`) y el fallo se persiste (la transacción confirma y luego se responde 401 uniforme). Los 409 `LAST-ACCESS-METHOD` y `NO-LOCAL-EMAIL` se comprueban antes de tocar nada. El destinatario (correo local verificado) se resuelve antes de borrar la identidad. Las pruebas DELETE/CREATE_PASSWORD del usuario se eliminan. El correo principal vuelve a LOCAL.
7. Fugas: `GOOGLE_UNLINKED` solo lleva `username` y `unlinkedAt`; `PASSWORD_CREATED`, `username`, `createdAt` y `via`. No hay `sub`, correo de Google, token ni contraseña. La lista de campos está cerrada en `transactional-templates.ts:28-29`. El aviso de desvinculación va únicamente al correo local, no al de Google.
8. Logs y auditoría: el módulo no registra nada con contraseñas. El fallo de envío solo registra `type`, `reason` y `providerStatus`. La auditoría usa la vista canónica, que excluye `passwordHash`. Semgrep p/secrets: 0.
9. Sesiones: crear contraseña revoca las demás y conserva la actual. El reset revoca todas. Se invalidan los reset pendientes.
10. CSRF/origen: existen plugins `csrf-guard.ts` y `origin-verify.ts`, y la cookie es SameSite=Strict. Solo verifiqué que existen; no leí su aplicación a DELETE.

## No verificado
- No se ejecutaron tests ni se probó contra Postgres real (el aislamiento READ COMMITTED se asumió).
- No revisé la UI (`AccountPage.tsx`) ni los contratos OpenAPI 0.1.1 con detalle.
- No probé la cobertura del guardia CSRF sobre `DELETE /api/account/google`.
- Timing real del 202 no medido (solo el análisis de la paridad de trabajo).

## Conclusión
Bloque D aprobado desde seguridad. Los BAJA no bloquean. Recomiendo BAJA-1 como ajuste menor antes del cierre y no pedir ronda adicional de /trinity (CLAUDE.md §7.3).
