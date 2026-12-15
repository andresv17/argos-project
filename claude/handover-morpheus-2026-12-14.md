# Handover Morpheus — 2026-12-14 (cierre de sesión por orden de Neo)

## Estado físico
- **Carpeta de trabajo única:** `/Users/andresvalejo/Documents/Tecnica/Proyecto Argos`, rama `024-pulido-ux-gestion-admin` @ `2b0fc7f`. **Sin push, sin PR, sin `test:gate`.** Regla permanente de Neo: **no se crean worktrees** (el de `argos-wt-024` se eliminó; trabajo a medias de M web guardado en `claude/wip-m-web-keymaker-2026-12-14/`, ya aplicado después en `f92df4e`).
- `main` @ `687b5e6` (= `origin/main`). `.env` y `data/argos.sqlite` locales intactos.
- **Logos:** el canal quedó en `PAUSE_NEO` (la espera salió con código 2). No lo he reanudado ni apagado; solo Neo lo reactiva («Morpheus: enciende la Logos»).
- **Procesos:** sin `logos.py wait`, sin `vitest`. Solo quedan helpers de Chrome del navegador de Playwright usado por los agentes (no son del proyecto).
- **Árbol sin commitear (de Neo y bitácoras, no tocar):** `.claude/settings.json`, `claude/entorno-y-lecciones.md`, `claude/inbox-feature-024.md`, `claude/inbox-feature-025.md` (con las deudas 025 anotadas), `claude/log-keymaker.md`, `claude/log-morpheus.md`, `claude/registro-proceso-argos.md`, `.claude/hooks/logos-stop-guard.mjs`, `.claude/skills/superdesign/`, `Carné/` (referencia, no subir), y varias actas de oráculo/trinity/sati en `claude/`.

## Mapa de progreso Feature 024 (gates de etapa 1; sin `test:gate`)
Todo lo de abajo está en `REVIEW` (agentes no firman `[x]`) y con `/oracle` PASS o PASS CON CONDICIONES ya cerradas:
- **E** callback c/d (`778575e`, delta `google-callback-failure-0.1.0` firmado por Neo `8d6440e`), **F** (`9192017`, `e03e069`), **G** (`cd2be7e`, `21c6b3f`), **H** color y calendario, **I** «Acerca de» (`ccba4fe`), **J** logo y scroll (`10323c4`, `d26a107`), **K** Próximamente, **L** carné CR80 con reverso como la referencia (`3357c3f`, `75bb7d9`), **M** estadísticas (`f92df4e`), **N** costo mensual (`7194efc`, `be4b920`, `b327426`), **O** HKDF T4173 (`63dc51b`) y T4174 parcial (`4f7c3b1`).
- Vocabulario «Manada/Manadas» restaurado (`3ea0917`); registro sin hint de novedades (REQ-UXC24-011).
- **Hallazgos HUM de Neo, puntos 1..7:** `db159af`, `f5e4d82`, `5784a69`, `17e4aea`, `0b77095`, `f4c26ba`, `a5dfa10`; correcciones `2c37dd4`.
- **Pestañas y scroll:** solo las pestañas SUPERIORES de la barra de la app suben al inicio sin recargar (`3219603`) y al cambiar de pestaña superior arrancan arriba (`6c913c8`); las internas (ficha, Manadas, Cuenta, contexto, login) conservan scroll estable (`aabb244`). /admin queda como estaba (recarga y sube). Cursor de mano global (`61a3086`).
- **Versión 1.5.0** y Novedades depuradas (`80bd8ac`, `46f1a52`, `5c50686`, `a5a93e1`, `391e253`, `be0291f`, `2b0fc7f`): 1.4.0 incluye asistente IA y sugerencias como novedades; «Próximamente» en frases naturales; 1.5.0 con 6 ítems.
- **Contratos:** `admin-users-0.2.1` (`actorName`) en **DRAFT sin firmar** (`7166226`).
- **Lista `[HUM]`:** `claude/checklist-HUM-024.md` (60 puntos).

## Pendiente de Neo (Nivel 2)
1. **Firmar** el DRAFT `specs/024-pulido-ux-gestion-admin/contracts/openapi/admin-users-0.2.1.openapi.yaml` (o pedir 0.3.0).
2. **Reiniciar `npm run dev`:** el pie de página sigue mostrando `v1.4.0` porque Vite fija `__APP_VERSION__` al arrancar; `/api/version` ya responde 1.5.0.
3. **Novedades de 1.4.0:** decidir si se quita «Puedes verificar tu correo cuando quieras desde Mi cuenta», y si los dos ítems de «Próximamente» de 1.4.0 (carné, eliminar cuenta) se dejan o se quita la sección (ajustar `t4114`). Pendiente confirmar si el ítem «mascotas en adopción» de «Próximamente» 1.5.0 se queda.
4. **Logo:** confirmar que el cursor de texto tras el primer clic quedó resuelto (la barra superior ahora solo sube al inicio, sin la pantalla «Cargando…»); sati diagnosticó la causa en `claude/diagnostico-logo-cursor-2026-12-14/`.
5. **Pruebas `[HUM]` pendientes** y firmas `[x]` de lo que está en REVIEW.
6. **Antes de desplegar:** cargar versiones de `argos-master-key` (T4172 ya está como código, sin `terraform apply`) y de `argos-phone-hmac-key` (el deploy aborta sin ella mientras `MIGRATION_WINDOW_OPEN`); T4175 solo con orden de Neo. Ejecutar la migración PG 0081/0083 en una base desechable o staging.
7. **Cierre de 024 (orden de Neo, no antes):** `test:gate` único tras sus `[HUM]`, `entorno-y-lecciones.md` commiteado, PR y push los ejecuta Neo en un solo PR (T4207). `npm run test:gate` y bump ya no son parte del "antes" (bump hecho a 1.5.0 por orden suya).

## Deudas abiertas
- ~~`DEUDA-024-HKDF-RESIDUAL`~~ CERRADA 2026-12-15 (orden de Neo): `audit`, `share-ip`, `scene-quota` migrados a HKDF en 024 (T4174 al 100%); ventana de migración cerrada. «Emergencia activa» solo tras escaneo del QR → 025 (en `claude/inbox-feature-025.md`).
- `DEUDA-LEGAL-PRIVACIDAD-024` (extendida con el reverso del carné con datos del responsable y alertas médicas; `/rama` antes de T4208). `privacy-content.ts` dice «(opcional)» en fecha de nacimiento (legal, no tocado).
- Dirección y condición del carné salen siempre vacías (no existen en el modelo).
- Pruebas `t4201`/`t4200` son de inspección de fuente, no de comportamiento (BAJA del oráculo).

## Reglas vigentes de Neo
- Sin `git push`, PR, `terraform apply`, `test:gate` completo antes de `[HUM]`; no tocar `legal/**`. Agentes no marcan `[x]` ni estampan APPROVED. Sin worktrees. **No cambiar vocabulario visible por cuenta propia.** Si Neo pregunta algo, no lo tomes como orden: pregunta antes de cambiar.

## Despertar
Abrir Claude Code en la carpeta principal y escribir «morpheus wake up». Leer este handover y `claude/registro-proceso-argos.md`. Retomar por las decisiones 1–7 de Neo.
