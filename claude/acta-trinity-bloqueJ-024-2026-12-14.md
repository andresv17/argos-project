# Acta /trinity — Bloque J (T4097), Feature 024 — 2026-12-14
Alcance: commit 10323c4 (logo como enlace, scroll de notificaciones, `notification-destinations.ts`, `/admin`). Solo lectura del diff, cabeceras y rutas; no se ejecutaron pruebas ni se editó código. Rama `024-pulido-ux-gestion-admin`.

## Veredicto: APTO (sin CRIT, ALTA ni MEDIA)

## Evidencia por pregunta
1. **Fuga de tokens o parámetros en enlaces: no.** Los tres enlaces nuevos son constantes: `PublicHeader` `href="/"`, `AdminPortal` `href="/admin"`, `AppShell` `<Link to="/">`. Sin query, sin hash, sin interpolación de datos. No se construye ninguna URL a partir de `location`, del token ni de la mascota.
2. **Vistas con token sin Referer: sí, en dos capas.** (a) Atributo `referrerPolicy="no-referrer"` en el ancla del logo. (b) Cabecera `Referrer-Policy: no-referrer` en TODA respuesta (`security-headers.ts:38`, hook `onRequest` global), reafirmada en `care-links.routes.ts:43` (también estáticos) y `shared.routes.ts:42`. `PublicHeader` lo usan CareLinkPublic, SharedPage, EmergencyPublicPage, AboutPage y NovedadesPage: las tres vistas con token (cuidador, veterinario, QR/emergencia) quedan cubiertas aunque el atributo fallara. El `<img>`/fondo del logo es del mismo origen y hereda la política de la cabecera.
3. **Matriz de destinos sin rutas sensibles: sí.** Solo contiene rutas ya existentes del portal autenticado con marcadores `<id>`/`<grupo>`; los ids son UUID de mascota, no credenciales. No hay tokens, ni rutas de API, ni rutas de `/admin` dentro de la matriz web. La resolución real sigue en `notification-routes.ts` (tabla cerrada, UUID v4 validado, `encodeURIComponent`, ref desconocido da pantalla neutra), sin cambios en este commit.

## Hallazgos
- **CRIT:** ninguno.
- **ALTA:** ninguno.
- **MEDIA:** ninguno.
- **BAJA-1 — Rutas de archivo fuente en la matriz.** `WEB_NOTIFICATION_DESTINATIONS.source` guarda rutas de `src/`. Hoy el módulo solo lo importa `tests/unit/presentation/t4096-notificaciones-scroll-024.spec.ts` (no entra al bundle). Condición: no importarlo desde código de la app; si se hace, separar `source` en la suite. Sin acción inmediata.
- **BAJA-2 — Enlace del logo `/` desde la vista con token es navegación completa.** Correcto para evitar estado del router con token; la entrada previa con el token sigue en el historial del navegador (comportamiento preexistente, no introducido por el commit). Sin acción.
- **INFO-1:** `<Link referrerPolicy>` en AppShell es redundante (navegación SPA del mismo origen no emite Referer); inofensivo.
- **INFO-2:** el ancla del logo repite `aria-label` y el `div role=img` interior (nombre accesible duplicado); tema de `/sati`, no de seguridad.
- **INFO-3:** el scroll (`scrollIntoView`, `scroll-mt`) no toca datos ni red; sin superficie de seguridad.
- **INFO-4:** no se verificó en vivo la cabecera con un navegador; la conclusión se apoya en el código de los plugins y rutas. La suite t2058 se actualizó en el mismo commit.

## Recomendación
T4097 puede pasar a REVIEW (el cierre `[x]` es de Neo). Sin cambios de código requeridos. /oracle puede proceder con T4098.
