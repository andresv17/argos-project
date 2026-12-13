# Handover Morpheus — 2026-12-11 (cierre de sesión por orden de Neo)

## Estado físico
- Rama `023-invitaciones-carne-novedades` @ `ab7dce6`, 392 commits sobre `origin/main`, **sin push**.
- Logos: canal en `PAUSE_NEO`, iteración 300/300 (límite alcanzado). La espera salió con código 2. No he tocado `logos.json` en el cierre. Sin `vitest`, `tsc` ni `logos.py wait` activos (verificado con `ps`).
- Sin commitear: **WIP de Neo** (no auditado): `FinderContactsPanel.tsx`, `finder-contact-texts.ts`, `notification-routes.ts`, `t3656-contacto-lector-ui-023.spec.ts`, `.claude/settings.json`. Más bitácoras (`claude/log-morpheus.md`, `registro-proceso-argos.md`) y archivos de trabajo no rastreados (prototipos de 023-auth, `FotosSugerencias/`, `.claude/skills/superdesign/`, varios `veredicto-oracle-*` y `dictamen-rama-*` de 2026-12-10/11).

## Mapa de progreso (feature 023)
- **Ampliación #76 (D23-26, R1..R7)**: R1..R6 cerrados y con `/oracle` PASS. R5 con ruta síncrona de Novedades (contrato `admin-novedades-notice` 0.1.0 firmado). R7: T3784 compilación `v46` + migración de imports + retiro de 11 tipos manuales (PASS, `T3784` en REVIEW), T3774 infraestructura de secretos (hecha en código; `[HUM]` pendiente), T3775 marcada por Neo, T3776 consolidado `/oracle` bloqueado por dependencias de Neo.
- **Bloque H (carné digital #103)**: cerrado. Pestaña «Carné» `?tab=carne`, QR-1, `PetCardDownload`, aviso al desactivar, correcciones de `/lock` y `/mifune`, deuda `t2618`/`t3014` corregida (`8641e46`). `[x]` T3670..T3677 de Neo.
- **Bloque I (foto del cuidador #112)**: cerrado técnicamente, **apagado por defecto** (`ARGOS_CARE_PHOTO_ENABLED`, `CARE_PHOTO_UI_ENABLED=false`). `care-action-photo` 0.1.0 firmado. Purga al deshacer, cascada de hogar, retención recalculada, PG real sin correr. `[x]` T3693..T3700 de Neo.
- **Bloque J (Novedades #113)**: cerrado. `/novedades` y `/novedades/v1-4-0`, `content/novedades.json` (1.3.0, texto condicional), indicador con `localStorage` (`tipi.novedades.visto`), aviso validado contra el JSON. `[x]` T3712..T3717 de Neo.
- **Bloque K (caché de Sugerencias)**: cerrado, PASS CON CONDICIONES (`fff2f29`). `[x]` T3730..T3734 de Neo. H-ORC-K-01 aceptado como BAJA.
- **Cierre**: trazabilidad estricta `CUMPLE` 201/201 con exclusión acotada NFR-023-001..004 (`12c601e`..`4959f20`, `/oracle` `ab7dce6`). Borrador consolidado de Términos y Política en `e0261da` (`claude/borrador-terminos-politica-consolidado-2026-12-11.md`).

## Pendiente de Neo (sin respuesta al último informe)
1. **H-CONS-12**: `legal-documents.ts` ya está en 0.2.0. ¿Versión de cierre 0.2.0 o 0.3.0?
2. Frase de visibilidad de la foto: ¿se queda en el selector del cuidador y en el historial del dueño?
3. Pendientes para abogado (A1..A10 del borrador): bases de consentimiento (foto, teléfono), excepción de `localStorage`, plazos, jurisdicción, transferencias.
4. Pendientes de la sección 4 del borrador: borrado a petición (V-6), retirada del consentimiento de ficha, deshacer (H-CONS-05), rótulo del autor (H-RAMA-FOT-04), línea de borrado al eliminar cuenta (MEDIA-1).

## `[HUM]` y cierre (potestad de Neo)
- T3790 recorrido manual de los once bloques (incluye Bloque K: volver a la pestaña, cortar red, apagar interruptor); T3795 pruebas físicas (carné en móvil, QR con teléfono, foto del cuidador, correo real); T3808 retirar aviso de borrador tras abogado; T3624 proveedor real (Resend, D23-03; Free no alcanza para 5.000, Pro mínimo); T3637 y T3774 pre-despliegue (dominio `tipi.pet` SPF/DKIM/DMARC, secretos en Secret Manager, `terraform plan` y `apply`, carga de versiones; la exclusión de logs fuerza destroy/create); PostgreSQL real (migraciones 0067..0074 y SQL nuevo) en CI o `TEST_DATABASE_URL`.
- Después de las respuestas y de los `[HUM]`: bump `1.4.0` (T3794) con entrada 1.4.0 en `content/novedades.json`, bump legal único (TERMS y PRIVACY), `npm run test:gate` una sola vez (T3792), `/oracle` de etapa 2 (T3793), `Linked PR` y cierre de issues en GitHub, PR (T3796, con autorización de Neo). **Sin push hasta orden de Neo.**

## Reglas vigentes (Neo)
- Pruebas acotadas al bloque, `maxForks: 2`, sin `test:gate` en bloques intermedios (CLAUDE.md §7.1). No bump `1.4.0` ni `test:gate` hasta cerrar `[HUM]` y T3808.
- Agentes no marcan `[x]`, no hacen push, no firman contratos. No tocar el WIP de Neo sin orden. No usar `git stash` con su WIP.
- Ante «detén» o apagado: parar por PID y verificar con `ps`. Logos solo si Neo lo ordena.

## Despertar
Abrir Claude Code en esta carpeta y escribir «morpheus wake up». Morpheus lee este handover y `claude/registro-proceso-argos.md`, y retoma por las respuestas de Neo a las decisiones 1..4 de arriba. Si Neo quiere el canal, debe reanudarlo con un límite nuevo (el actual se agotó en 300/300).
