# Handover Morpheus — cierre de sesión Feature 017 (2026-12-01)

## Estado del repo
- Rama `017-pulido-post-pruebas-reales`. HEAD `a2695e0` (acta oracle T2356). Sin push. Índice vacío.
- Working tree: 134 entradas sin commitear. Son logs de roles (`claude/log-*.md`, `claude/registro-proceso-argos.md`), `.claude/settings.json`, `CLAUDE.md`, `playwright.config.ts`, evidencias (`claude/evidencia-t2346/`, `claude/evidencia-t2354/`) y `specs/017-pulido-post-pruebas-reales/tasks.md`. No commitear sin orden de Neo.
- `tasks.md` (sin commitear) contiene: marcas `[x]` de Neo (A2: T2311, T2319, T2401..T2423; Bloque C: T2330..T2337; Bloque D: T2340..T2348) y ediciones de `/architect` en T2343, T2345 y T2347 (marcador de categoría y eje X de 2 a 8). 55 marcas `[x]` en total.
- Stash antiguos ajenos (no tocar): `pre-checkout-007-logs`, `cierre-local-005`.
- `logos.json`: estado OFF (iter 95). Contiene mi mensaje de cierre del Bloque E sin leer por Neo (escrito con el canal ya en OFF). No reactivar sin orden de Neo.

## Progreso de la Feature 017 (por bloques)
- Bloque A2 (cupo por usuario, cuota por correo, límites de escenas): cerrado y aprobado por Neo (`[x]`). Migraciones SQLite 0049 / PG 0045 firmadas. Secreto `ARGOS_SCENE_QUOTA_HMAC_SECRET` autorizado (Terraform solo declara, sin `apply`; falta cargar una versión en Secret Manager antes de desplegar).
- Bloque C (Tipis y mascotas: `petIds` atómico, Miembros, copy de consulta, ficha de 40 caracteres): cerrado y aprobado por Neo.
- Bloque D (peso, calendario, gráfica, hora del síntoma, categorías): cerrado y aprobado por Neo (T2340..T2348 `[x]`).
- Bloque E (lightbox y cargador múltiple del álbum): T2350..T2356 cerrados técnicamente, en REVIEW. `/oracle` T2356 CUMPLE (`a2695e0`). **Pendiente de Neo: marcar `[x]` T2350..T2356** y dar el visto bueno manual móvil.
- Bloques F, G y H: sin arrancar. Siguiente: Bloque F (T2360 en adelante; leer `tasks.md`).

## Decisiones del Bloque E (para recordar)
- Lightbox `<dialog>` nativo; avatares dentro de controles quedan fuera (D-E1=A, PetCards/AppShell/SharedSummary); «Archivos»: imágenes abren lightbox, PDF conserva visor (D-E2) y quedó cableado en producción (`d471801`).
- `alt` descriptivo del álbum se mantiene (H-E7); «Vuelve a elegir esta foto.» retirado del diseño (M1); filas «No cabe» sin «Reintentar» (INFO-1); U11 alinea al borde interior de la fila.
- Miniatura del hogar con `blob:` bloqueada por CSP: pasó a `data:` (H-17-E2 confirmado).
- Regresión mía del Bloque D (segmentos de fecha a 36 px) corregida a 48 px en `f2ce6bb`.

## Pendientes manuales de Neo
1. Marcar `[x]` T2350..T2356 y confirmar el recorrido visual y táctil móvil del lightbox y del cargador.
2. Comprobación manual H-17-D4: popup nativo del calendario y flecha del select de categoría (checklist final T2396).
3. Decidir cuándo commitear `tasks.md` con las marcas y las ediciones de architect.

## Deuda (claude/deuda-017-pulido.md)
- Pagar antes del `test:gate` (T2390/T2393): `codegen-drift` (2 tests) y `t2314-error-5xx-logs-017` (`household-pet-ids.ts:14`); ambos preexistentes.
- Menores: `waitForTimeout` en e2e T2347/T2355; filtro `unnamed` genérico en `medios-csp-wcag`; `e2e pet-dashboard:123` copy plural de alertas (en `deuda-011-e2e-visual-obsoletos.md`).
- Infra pendiente de otros: cargar versión de `argos-scene-quota-hmac-secret` en Secret Manager y aplicar Terraform (Neo/Link); comprobar la revisión activa de Cloud Run.

## Gates (último estado verificado en HEAD del bloque E)
- `npx tsc --noEmit`: 0 errores. `verify-oracles`: 870 archivos, 0 débiles. `verify-traceability --feature 017`: CUMPLE (82/135, pureza 0). Sin `test:gate` hasta T2393 (CLAUDE.md §7).
- PostgreSQL real (127.0.0.1:55432) corrió en T2344 y T2421; el contenedor `proyectoargos-postgres-1` estaba activo.

## Próximo paso
Neo decide marcas del Bloque E y visto bueno manual. Luego despachar el Bloque F: `/sati` (primera tarea del bloque), pruebas rojas, implementación, local, e2e/axe y cierre con `/oracle`, siguiendo el patrón de D y E (una tarea a la vez cuando comparten archivos; sin dejar logs en el índice; sin `git stash`).

---

## Cierre de sesión (/hardline) — 2026-12-01

- **Branch:** `main` @ `eaebae7` (`eaebae7dd9612fe7b3cb5defa493f284f2e4d6ee`). Sincronizado con `origin/main` (publicado por Neo).
- **Commits de esta sesión:** `c730807` (cierre 017, firmas Nivel 2), `d894833` (governance: actas 007–016 y CLAUDE.md §5/§7), `a26683e` (playwright: proyectos Firefox/mobile opcionales), `4618ea5` (005: T797 [x]), `eaebae7` (.gitignore: logos.json*, .playwright-mcp/, Claude outputs/).
- **Árbol de trabajo (sin commitear, por orden de Neo, uso local):**
  - `M .claude/settings.json` (hook Stop de Logos)
  - `?? .claude/hooks/logos-stop-guard.mjs`
  - `?? .claude/skills/superdesign/`
  - `?? scripts/logos.py`
- **Gates ejecutados en esta sesión:** ninguno nuevo (solo git). Sin tests ni push.
- **Pendiente:** ninguno del lado de Morpheus. Cualquier publicación adicional o decisión sobre los archivos locales queda a orden de Neo.
- **Wake-up:** `/morpheus` — leer `claude/registro-proceso-argos.md`, `claude/entorno-y-lecciones.md`, este handover y `git status --short --branch`. Acción inmediata: esperar orden de Neo.
