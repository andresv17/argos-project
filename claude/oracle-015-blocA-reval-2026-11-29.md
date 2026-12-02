# Acta /oracle — 015 Bloque A, revalidación corta (267b82b..6b28e85) — 2026-11-29
Veredicto: CUMPLE CON RESERVAS. CRIT 0 / ALTA 0 / MEDIA 0 / BAJA 1 (+1 INFO).
Cierra H-O1, H-O2 y H-O3 (MEDIA) del acta oracle-015-blocA-2026-11-29.md.

## Verificación en disco
- H-O2: session-core.ts:136-156 (readMe). `unreadable()` solo pasa a UNVERIFIED si el estado previo no es AUTHENTICATED; con AUTHENTICATED devuelve {ok:false} sin tocar user/generation/notice. 401 -> expire() (AUTHENTICATED) o toAnonymous. Cuerpo inválido/!ok/data undefined cubiertos. t2012-refresh-conserva-sesion-015.spec.ts:36-52 aserta status, user, generation, notice, {ok:false} y consumeNavigation null para red, 503 y cuerpo inválido (comportamiento real). LOADING/UNVERIFIED -> UNVERIFIED cubierto (l.67-80). CUMPLE.
- H-O1: app.ts:99-107 fija `private, no-store` + `Vary: Cookie` solo con url /api/, userId no vacío y sin cache-control previo. Hooks de ruta posteriores (care.routes.ts:44, pets.routes.ts:36, auth.routes.ts:42, households.routes.ts:56, scene-headers.ts:15) siguen mandando. Test t2012-cache-control-global-015.api.spec.ts: 7 rutas autenticadas, 1 pública, 1 401 sin sesión. CUMPLE.
- H-O3: grep `userId` en src/presentation/web/session*.ts* y t201*-015.spec.ts: 0 coincidencias; identityOf devuelve user.id (session-core.ts:98-100); t2011 usa `id`. CUMPLE.
- INV-AUTH2-002: grep setTimeout|setInterval|addEventListener|visibilitychange en session-core.ts: 0. Escáner ui-invitation-logs verde. CUMPLE.
- Caso (9) de t2011 (l.266-274): el cambio a AUTHENTICATED tras refresh fallido es coherente con ADR-015-15 y NO debilita: sigue aserta, tras retry() con otra identidad, user.id=B y notice 'identity-changed' (lastUserId se conserva, que es justo lo que exige EDGE-015-043). Oráculo fuerte; verify-oracles 0 débiles.

## Hallazgos
- H-O4 (BAJA) t2012-refresh-conserva-sesion-015.spec.ts:54-59: el test titulado «401 ... con aviso expired» no aserta notice='expired' ni la navegación a /login (solo status y user). El comportamiento sí existe (session-core.ts:140-142) y está cubierto por t2011 caso (1). Sugerencia opcional, sin revalidación (CLAUDE.md §7.3).
- INFO: warnings React useLayoutEffect en SSR de t2011 (preexistentes, no fallan).

## Gates etapa 1
tsc --noEmit rc=0 | vitest dirigido (4 archivos, 44 tests) rc=0 | verify-oracles rc=0 (733 archivos, 0 débiles) | verify-traceability --feature 015 rc=0. Sin test:gate ni e2e (§7).
