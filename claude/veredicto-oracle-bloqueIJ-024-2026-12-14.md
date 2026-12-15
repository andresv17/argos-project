# Veredicto /oracle — Bloques I (#177) y J (#178), Feature 024 — 2026-12-14
Commits: ccba4fe (I, T4080..T4082), 10323c4 (J, T4090..T4096). Rama 024-pulido-ux-gestion-admin, worktree ~/argos-wt-024. Sin push, sin PR, sin [x], sin test:gate, sin editar codigo ni specs.

## Gates etapa 1
- npx tsc --noEmit: 0 errores.
- vitest dirigido (t4082, t4096, t2058, t1249, t2361 x3 + 58 specs que tocan PublicHeader/AppShell/AboutPage/AboutPanel/AdminPortal/LegalLayout/paneles de notificacion): 72 archivos OK, 2 FALLAN (ver H-J-01 y H-X-01).
- verify-oracles.sh: 0 debiles, CUMPLE. verify-traceability.sh --feature 024: CUMPLE (pureza 0).

## Bloque I — PASS CON CONDICIONES
- T4080/T4081 cumplen: AboutPhoto (AboutPage.tsx:32-46) devuelve null en onError (figura y pie ocultos, sin fallback de Escenas, key por URL); AboutPanel.tsx:211 oculta img rota y deja «Aún no hay foto.» sin «?».
- MEDIA I-01 tests/unit/presentation/t4082-acerca-sin-imagen-024.spec.ts:19-30: onError se verifica por regex sobre el codigo fuente (readFileSync), no por comportamiento; `not.toMatch(/>\s*\?\s*</)` es debil. Solo el caso null se prueba renderizando. Prueba semidebil frente a SC-024-009. Recomendado: render con jsdom/testing-library o disparar onError.
- BAJA I-02 AboutPanel.tsx:119: sin reset de brokenUrl al subir otra foto con la misma URL (cache-busting `?v=` lo mitiga).
- Conteo I: CRIT 0, ALTA 0, MEDIA 1, BAJA 1.

## Bloque J — FAIL (1 ALTA que rompe un gate previo; corregible en un cambio pequeno)
- ALTA J-01 src/presentation/web/notification-destinations.ts:3 y :31: los comentarios contienen «/admin»; tests/integration/api/t1235-portal-admin-ui-009.api.spec.ts:80 (SC-009-010/A14, «la app de usuarios no contiene rastro del portal») FALLA. Ademas ADMIN_NOTIFICATION_DESTINATIONS (:32-35) vive en el bundle de la app de usuarios (src/presentation/web) pese a ser dato del portal admin: viola el aislamiento NFR-009-001. Fix: mover la matriz admin a src/presentation/admin/ (o quitar la mencion y el dato admin de web/) y re-ejecutar t1235. El keymaker lo omitio por correr solo `--changed`.
- MEDIA J-02 research.md §R-NAV24-01/02 (specs/024-pulido-ux-gestion-admin/research.md:51-52) sigue «por llenar»; T4090 y T4093 exigen la tabla alli. Las tablas estan solo en claude/log-keymaker.md (~l.347-348) por la regla de no tocar specs. Pendiente de transcribir por /architect; T4090/T4093 no se pueden dar por cumplidas hasta entonces.
- MEDIA J-03 REQ-NAV24-001 («paginas de estado» incluidas) vs excepcion AuthLayout sin enlace: la justificacion (t1249:65/69, NFR-009-001: pantallas de estado con lista exacta de enlaces sin `/`) es valida y LegalLayout sin cambio es correcto (ya es Link a `/`, fixture legal-013 intacta). Pero hay contradiccion de spec: REQ-NAV24-001 exige logo enlazado tambien en paginas de estado. Requiere decision de /architect o Neo (enmendar REQ-NAV24-001 o t1249). Login/registro (no estado) podrian enlazar sin romper t1249; no evaluado por el keymaker.
- MEDIA J-04 tests/unit/presentation/t4096-notificaciones-scroll-024.spec.ts:36-43: la comprobacion de `scroll-mt` busca el patron en TODO el archivo (no en el titulo del id), asi que pasa aunque el titulo no lo tenga; :51-54 verifica por strings de codigo fuente; :49-52 `ADMIN_NOTIFICATION_DESTINATIONS.every(section==='solicitudes')` es tautologico (prueba el dato contra si mismo). La matriz tampoco se contrasta con el catalogo real de tipos (`types[]` no validados), ni EDGE-024-016 (destino inexistente sin scroll) tiene prueba.
- BAJA J-05 AdminPortal.tsx:229-231: el efecto depende de `active`; tras el primer aviso (noticeScroll>0), cualquier cambio posterior de seccion por navegacion normal tambien hace scrollIntoView. Comportamiento inesperado menor.
- BAJA J-06 matriz: faltan columnas pedidas por REQ-NAV24-002 (informativa si/no, subpestana, estado); solo implicitas via titleId null. Contenido coincide con R-NAV24-02 del log (informativas: PET, PET_CARE, PET_RECORDS, PET_ALBUM, HOUSEHOLD; PET_QR y SOLICITUDES y ACCOUNT_NOTIFICATIONS con ancla).
- Verificaciones OK: PublicHeader.tsx:14 enlace `/` con referrerPolicy no-referrer (sin parametros; test lo comprueba); AppShell.tsx:88 Link con no-referrer; AdminPortal.tsx:243 logo a /admin (portal sin enlaces a la app, correcto); FinderContactsPanel scroll al titulo con lg:scroll-mt-24; t2058 ajustado NO es debil: solo exime el enlace del logo (LOGO_LINK) y mantiene la prohibicion de otros `<a>`/href/nav; t1249/t2361 pasan. T4097 (/trinity) y T4098 pendientes.
- Conteo J: CRIT 0, ALTA 1, MEDIA 3, BAJA 2.

## Punto 5: sin cambios en contratos, src/generated, legal/**, privacy-content.ts (git diff ccba4fe~1..10323c4: ninguno). OK.

## Fuera de alcance I/J (observado)
- H-X-01 tests/unit/presentation/t3241-manada-terms-022.spec.ts:83 FALLA por src/presentation/web/help-copy.ts:33 («Gestionar Manadas»), introducido en cd2be7e (T4035-T4037, otro bloque). Reportar a /morpheus.

## Resumen
Bloque I: PASS CON CONDICIONES (0/0/1/1). Bloque J: FAIL (0/1/3/2), reintento MAX_RETRY=1 tras corregir J-01 (mover/limpiar matriz admin) y re-correr t1235; J-02/J-03 requieren /architect.
