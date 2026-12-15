# Veredicto /oracle — lote scroll y recarga 024 (61a3086, 3219603, aabb244, 0565661, 6c913c8) — 2026-12-14

VEREDICTO: PASS CON CONDICIONES (0 CRIT, 0 ALTA, 1 MEDIA-duda-Neo, 2 BAJA, 2 INFO)

## Gates etapa 1
- npx tsc --noEmit: OK (0 errores)
- vitest t4200, t4201, t4300, t2712b, t2814, t4096, t1842, t2322: 8 archivos, 170 tests, todos verdes
- verify-oracles.sh: CUMPLE (1315 archivos, 0 debiles)
- verify-traceability.sh --feature 024: CUMPLE (purity 0)

## Verificacion de la regla
1. Cumple en codigo. use-url-tab-state.ts sin reloadAtTop/navigate/scrollTo (clic en activa = no-op); PetsPage `if (id === contextId) return;` (PetsPage.tsx ~326-332); AuthPages onClick solo preventDefault (AuthPages.tsx:83); PetDashboard vuelve a conservar scroll con planTabScroll (PetDashboard.tsx:243-251). AppShell.tsx:283-291 sube a 0 solo si cambia pathname y no hay hash; search/pestanas no disparan. AppShell envuelve solo rutas autenticadas, login/registro quedan fuera.
2. Suben al inicio (sin recargar, reloadIfSameRoute -> scrollToTop): NavLink fijos (AppShell.tsx:102,110,124,140,158), Sugerencias (:149), Perfil (:244). Ninguna otra pestana usa reloadAtTop (solo queda la definicion y withoutFragment).
3. Cursor: regla en @layer base con :where() (especificidad 0), excluye :disabled y [aria-disabled=true]; las utilidades cursor-grab/not-allowed/default ganan; file-selector-button deshabilitado = not-allowed. Sin ruptura. Sin comprobacion visual (solo inspeccion de fuente).
4. Pruebas: no debilitadas. Los cambios invierten expectativas por la nueva regla y agregan negativos (not.toContain reloadAtTop, assign no llamado, scrollTo(0,0) llamado). Unico retiro: test [REQ-NAV24-003] de ancla en t4096 (ver H-3).
6. Sin cambios en contratos, src/generated, legal/** ni privacy-content.ts (git diff 61a3086^..6c913c8: solo src/presentation, 2 CSS, specs/024 spec.md y research.md, tests, log-keymaker).

## Hallazgos
- H-1 MEDIA / DUDA PARA NEO (no decidida): pestanas de /admin tratadas como superiores por keymaker. admin-url-tab-state.ts:126-130 (clic en activa recarga via env.navigate -> window.location.assign, :156-166) y :218 (cambio de seccion sube al inicio). Neo debe confirmar: ¿las secciones de /admin son "superiores" (recargan) o internas (no recargan ni suben)? Ademas, divergencia: la barra superior de la app ahora NO recarga (solo sube), mientras /admin si recarga; t4200 fija ese comportamiento admin.
- H-2 BAJA / RIESGO t4201: t4201 y t4200 son inspeccion de fuente (regex sobre AppShell/reload-at-top/hook) mas pruebas unitarias del helper con window stub; ninguna monta el DOM ni ejercita scroll real. No prueban que el onClick este cableado al NavLink correcto en ejecucion, ni el efecto de AppShell. Cubrir con HUM de Neo o prueba de render.
- H-3 BAJA: t4096 perdio el test de ancla [REQ-NAV24-003] (PetsPage fichaAnchorDone, PetsPage.tsx:474-480 sigue en codigo, ahora sin cobertura directa). La compensa parcialmente la rama `hash === ''` de AppShell (cubierta por regex en t4201), pero el ancla de aviso dentro de la ficha ya no tiene guardia.
- H-4 INFO: AppShell.tsx:76 comentario obsoleto ("recarga y sube al inicio"); reload-at-top.ts conserva reloadAtTop/withoutFragment, usados solo por admin y por pruebas.
- H-5 INFO: el efecto de pathname en AppShell sube a 0 en CUALQUIER cambio de ruta (incluido boton Atras del navegador y enlaces internos a /mascotas/:id/album, /resumen), no solo por la barra superior; coherente con "pagina nueva empieza arriba", pero Atras ya no restaura posicion. El logo (Link to "/") tambien sube al inicio (no listado por Neo; consistente con 3219603).

## Conteos
CRIT 0 / ALTA 0 / MEDIA 1 (duda Neo) / BAJA 2 / INFO 2. Archivos de codigo tocados: 9 src + 2 CSS; pruebas: 8 archivos verdes.

FROM: Oracle
TO: Morpheus (para Neo, Nivel 2: decision H-1)
STATUS: Validation Required
DETAILS: PASS CON CONDICIONES. Gates etapa 1 verdes. Pendiente decision de Neo sobre pestanas de /admin y HUM visual de scroll/cursor.
RECOMMENDED NEXT STEP: Neo responde H-1 (admin: ¿superiores o internas?); luego HUM manual de scroll en barra superior, ficha, Manadas, Cuenta, login/registro y cursor de mano.
