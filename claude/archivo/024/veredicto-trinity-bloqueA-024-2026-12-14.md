# Veredicto /trinity — Bloque A (eliminar cuenta, GH #192, T3914) — 2026-12-14

Worktree `/Users/andresvalejo/argos-wt-024`, rama `024-pulido-ux-gestion-admin`, HEAD `41130c9`. Solo lectura de código; sin cambios en src/tests/spec/tasks.

## Veredicto: APROBADO sin CRIT/ALTA/MEDIA. 2 BAJA y 3 INFO.

## T3914 (INV-024-001): guardas no debilitadas
- `git diff --stat 687b5e6 HEAD -- src/application src/infrastructure src/domain` está vacío. El Bloque A solo toca `src/presentation/web/account-deletion-readiness.ts` (nuevo, 47 líneas) y `AccountPage.tsx`. Las guardas de contraseña, frase y token del backend no cambian.
- T3916 (regla EDGE-024-021) NO está implementada: sigue bloqueada por la decisión A/B de Neo. T3914 pide ver "solo la regla de co-propiedad en src/application"; hoy ese diff es cero, así que la parte "solo añade un 409" queda pendiente de T3916.

## Verificado
1. Habilitación (`account-deletion-readiness.ts:44-52`): `ready` exige respaldo vigente, contraseña no vacía y `phrase === 'ELIMINAR MI CUENTA'` (exacto, sin trim). Lógica pura, reloj por parámetro. La UI es solo ayuda: el servidor revalida todo (`account-use-cases.ts:231-262`). Un cliente manipulado no obtiene nada que el backend no valide.
2. Vigencia 10 min: `BACKUP_PERMISSION_TTL_MS = 600000` (`:15`), comparación `now >= issued + TTL` (`:46`). Servidor: `CONFIRMATION_TOKEN_TTL_MINUTES`, UPDATE condicional (`sha256-backup-token.adapter.ts`, `consume`: usedAt nulo, mismo usuario, expiresAt > ahora), solo hash en disco, forma validada antes de consumir.
3. Token y contraseña en cliente (`AccountPage.tsx:339-360`): token solo en `useState` (en memoria), sin localStorage/sessionStorage/console/URL (grep limpio). Contraseña en estado del formulario, `autoComplete="current-password"`, tipo `PasswordField`. Se envía solo en el cuerpo del POST con CSRF (`CSRF_PARAMS`).
4. Guardas de backend (`account-use-cases.ts:228-300`): contraseña con limitador (fase A) antes del token; fase B en una transacción (`runOwnershipTransaction`): sesión y cuenta vigentes, consumo condicional del token, cascada y bloqueos. El 409 (`ERR-ACCOUNT-OWNS-SHARED-HOUSEHOLD` / `ERR-ACCOUNT-OWNS-SHARED-PETS`) hace rollback, así que el token no se quema y el reintento es posible sin otra descarga.
5. EDGE-024-021: el código vigente implementa de hecho la Lectura B (`:322-349`): mascota con co-propietario ACTIVE hereda por `chooseSuccessor` (REQ-OWN12-008(c)), 409 por hogar compartido ACTIVE o mascota sin sucesor asignada a hogar con otro miembro ACTIVE. Co-propietario no principal: `applyLeave` retira su vínculo antes de la auditoría. Si Neo elige Lectura A, T3916 debe añadir el 409 y pasar por /trinity de nuevo.
6. EDGE-024-020: la segunda eliminación recibe `ERR-AUTH-UNAUTHENTICATED` (cuenta ausente en `requireAccount`, `:57-61`, o sesión inexistente `:253`) o `ERR-ACCOUNT-CONFIRMATION-MISMATCH` (token ya consumido), nunca 5xx. El aviso `ACCOUNT_DELETED` se envía solo tras el commit (`deliverTransactional`, `:271`), así que no hay segundo correo. Carrera con ambas peticiones pasando la fase A: la transacción serializa y la segunda falla en B2/B3.
7. EDGE-024-019: `finally { setDownloading(false) }` (`AccountPage.tsx:~365`); el error se muestra vía `FormError` y, según el diseño, con `aria-live`; el token solo se fija tras descargar con éxito.
8. SAST: Semgrep local (`p/typescript` + `p/secrets`, métricas off) sobre `AccountPage.tsx` y `account-deletion-readiness.ts`: 110 reglas, 0 hallazgos. No corrí `p/react` ni reglas Pro/taint (el registro gratuito sin login no las incluye). No ejecuté vitest (fuera del alcance de T3914; los gates son de /oracle).

## Hallazgos
- **BAJA-1** `AccountPage.tsx:~362-366`: `issuedAt` se toma con `Date.now()` del cliente DESPUÉS de terminar la descarga, pero el permiso del servidor empieza al emitir el token (antes del blob). En descargas lentas el cliente cree vigente un permiso ya vencido en el servidor. Impacto: el botón se habilita y el servidor responde `ERR-ACCOUNT-CONFIRMATION-MISMATCH`; seguridad intacta (el servidor decide), solo UX. Sugerencia: tomar `issued` antes del `await requestBackupExport` (lado conservador).
- **BAJA-2** `AccountPage.tsx:~346-351`: el vencimiento depende de un `setTimeout` único; los navegadores limitan temporizadores en pestañas en segundo plano, y `now` puede quedar desfasado, dejando el botón habilitado pasados los 10 min. Mismo impacto que BAJA-1 (el servidor rechaza). Opcional: revalidar `Date.now()` en el `onSubmit`.
- **INFO-1** El comentario dice "se descarta el token" al vencer, pero el token sigue en el estado (solo el gating lo ignora). No se envía porque el botón está deshabilitado; sin riesgo, solo exactitud del comentario.
- **INFO-2** La contraseña y la frase quedan en el estado del formulario tras un error (409 o mismatch); es el comportamiento esperado para reintentar. No se persiste ni se loguea.
- **INFO-3** La prueba de EDGE-024-020 (`t3917-...spec.ts`, último `it`) solo exige "no OK ni INTERNAL"; es válida pero no fija el código exacto (401/MISMATCH). Opcional: afinarla.

## Reporte
- Trazabilidad: sin hallazgos que cambien código o contrato; no se requiere revalidación de /oracle por BAJA/INFO (CLAUDE.md §7.3).
