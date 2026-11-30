# DEUDA-014-E2E-VISUAL — E2E preexistentes fallando (no causados por 016)

Registrada: 2026-11-30 por /morpheus, según decisión de Neo (Logos, Bloque A de la Feature 016).
Estado: ABIERTA. No bloquea la Feature 016.

## Verificación
Confirmados en HEAD `7016cb6` (worktree limpio) por /oracle, con los mismos errores que en la rama 016-centro-notificaciones-tipi.

| Archivo | Línea | Fallo | Causa probable |
|---|---|---|---|
| `tests/e2e/accessibility/wcag.spec.ts` | 77 (prueba 3, serial) | axe `label-content-name-mismatch` sobre `.max-w-full` (18 hallazgos, todas las pantallas autenticadas) | Probablemente el enlace del chip de usuario del encabezado (AppShell) |
| `tests/e2e/visual/household.spec.ts` | 321 (HEAD: 313) | Botón «Editar» ausente (0 elementos, se esperaba 1) en «ADMIN de hogar que no es propietario» | Hipótesis: ficha en modo consulta |
| `tests/e2e/visual/biografia-008.spec.ts` | 88 (HEAD: 86) | Timeout esperando «Editar» en la ficha de Luna | Feature 014: ficha del Tipi en modo consulta (`PetDashboard`/`ConsultBanner`, T1942) |
| `tests/e2e/visual/roles-ayuda-008.spec.ts` | 100 (HEAD: 98) | Timeout esperando la pestaña «Compartir» en la ficha de mascota | Misma causa que el anterior |

Las pruebas posteriores de esos mismos archivos (seriales) no llegan a ejecutarse, así que su cobertura no está verificada.

## Qué hacer
1. Confirmar la causa de cada fallo contra el código de 014 (commit 2533ec6, T1942).
2. Decidir por caso: actualizar la prueba al flujo de consulta del Tipi, o restaurar el control si era requisito.
3. Revisar el hallazgo de axe en el chip de usuario antes de cerrar la deuda.

## Relacionado
- Feature 016, Bloque A: `.specify/memory/audits/oracle-016-bloqueA-cierre-2026-11-30.md` (H-A2-04).
- No se modifica `playwright.config.ts`; sus perfiles Firefox/Android/iOS («007 T1035») son ajenos a esta deuda y a la 016.
