# Evidencia Keymaker — 024 Bloque B (#179), worktree argos-wt-024, rama 024-pulido-ux-gestion-admin

Commits: dfe0ffc (T3908), a1a9221 (servidor B), 9823993 (T3940).

## Auditorias de codigo (sin tocar specs/**; el resultado debe anotarse en research.md por /architect)
- **T3922 / R-USR24-01** (`src/presentation/admin/UsersPanel.tsx`, `users-api.ts`): la UI envia `limit=20` fijo (`fetchUsers`, users-api.ts:161); NO hay Anterior/Siguiente: usa «Cargar mas» acumulativo con `nextCursor` (UsersPanel.tsx:118-129, 209); el total viene del servidor (`countDirectory`, `total` en cada pagina); no hay precarga (una consulta por clic). El servidor ya pagina por cursor de 20 (`ListAdminUsersUseCase`).
- **T3925 / R-USR24-02** (`RevokeUserSessionsUseCase`): revoca TODAS las sesiones de la cuenta (`sessions.revokeOthersByTokenHash(id, '', now)`) y anula los enlaces de restablecimiento de contrasena pendientes (`passwordResets.invalidateForUser`); NO cambia la contrasena, NO desbloquea (accion aparte), NO toca enlaces de cuidador ni tokens de Google. Auditoria `ADMIN_USER_SESSIONS_REVOKED` sin datos personales.
- **T3928 / R-USR24-03** (prueba t3936 «REQ-USR24-005»): tras la baja administrativa el login responde 401 uniforme `ERR-AUTH-INVALID-CREDENTIALS` identico al de un usuario inexistente; el mismo correo se puede registrar de nuevo (201); el nombre sigue reservado 30 dias (023).
- **T3932**: el selector de motivo de baja (UsersPanel.tsx:242-568) es obligatorio («Elige un motivo de la lista.») con los 6 motivos de `DEACTIVATION_REASONS`; cumple, sin cambio.

## Pruebas dirigidas (todas verdes)
- tests/integration/api/t3936-gestion-usuarios-bloque-b-024.api.spec.ts (17), tests/unit/t3935-aislamiento-ultima-actividad-024.spec.ts (6), tests/unit/t3933-ultima-actividad-dominio-024.spec.ts (3).
- Persistencia: schema-parity, postgres-pool, sqlite-repositories (109); t1846 (9); t3575/t3578/t3589/t3579/t3573/t3632 api; account, account-deletion, auth api; legal (t1810, t1411, t3519, t3070, t1841, use-cases).
- Gates: `npx tsc --noEmit` 0; `verify-oracles.sh` CUMPLE (0 debiles); `verify-traceability.sh --feature 024` CUMPLE.

## Hallazgos para Morpheus/Architect
1. `compile-contracts.sh` carecia de rama 024: anadida (tooling). 2. T3931 y T3933 (y T4136) figuran `[x]` en tasks.md antes de esta entrega: Neo lo decide. 3. EDGE-024-026 (autobaja/ultima SUPER_ADMIN con codigo propio en el catalogo) no esta en el catalogo 024 firmado y las cuentas de /admin no son cuentas de usuario: no implementado, requiere decision del Architect. 4. `presentation-architecture.spec.ts` REQ-UI-002 ya fallaba antes de B (Date en `AccountPage.tsx`, Bloque A). 5. El conteo de usuarios activos en la escritura (T4135) es del Bloque M: `touch` ya devuelve el valor anterior.
