---
handover_id: HANDOVER-MORPHEUS-2026-12-03-F020
character: morpheus
functional_role: Technical Mission Lead (Tech Lead), orquestador de tasks.md y Spec Kit
date: 2026-12-03
branch: 020-pulido-ux-qr-localizacion (local; remota borrada, PR #144 MERGED)
head_commit: 71484c5
active_task: Feature 020 desplegada en producción (v1.1.0). Quedan T2707, T2857 (commit solo local) y T2908.
status: READY_FOR_NEO_APPROVAL
---

# Session Handover — Morpheus (2026-12-03, cierre Feature 020)

## 1. Resumen para Neo (Nivel 2)
- Feature 020 (pulido UX, QR/Medios y Localización) cerrada y desplegada: PR #144 fusionado, `npm run test:gate` EXIT=0 (12 079 pruebas, ramas 95 %), acta de `/oracle` en `claude/acta-cierre-020.md`, versión 1.1.0.
- Los seis Issues de Projects (#133, #134, #135, #136, #142, #143) están en *In Progress*, no *Done*, porque `tasks.md` aún tiene 3 tareas `[ ]`: T2707, T2857 y T2908.

## 2. Estado real en disco
- **Rama local:** `020-pulido-ux-qr-localizacion` @ `71484c5`. La rama remota fue borrada a petición de Neo tras el merge.
- **Commit `71484c5` (T2857, Linked PR #144) existe SOLO en local.** No está en `main`. Si se quiere que `tasks.md` de `main` lleve `Linked PR: #144`, hay que llevarlo a `main` (PR nuevo, lo hace Neo).
- **PR #145** (flujo manual «Sanear fotos guardadas»): fusionado en `main`.
- **Working tree sin commitear (fuera de código/specs):** `.claude/settings.json`, `claude/handover-morpheus-2026-12-01.md`, bitácoras `claude/log-*.md` y `claude/registro-proceso-argos.md`, evidencias y prototipos en `claude/`.
- **Logos:** `OFF` (iteración 173). No tocar hasta que Neo lo ordene.

## 3. Pendientes
1. **T2707 (Neo / `/link`):** activar «Add visitor location headers» (`CF-IPCountry`) en la zona de Cloudflare. No bloquea; sin ella el país del teléfono sale solo del navegador.
2. **T2908 — migración de fotos (fase futura, decisión de Neo):** el ensayo del flujo «Sanear fotos guardadas» (Actions) corrió y las 65 fotos dieron `errores_de_almacenamiento`. Causa probable: la identidad de despliegue (`GCP_DEPLOY_SA`) no tiene permiso sobre el bucket `argos-<project_id>-media`. Opciones: (1) dar a esa cuenta administración de objetos sobre el bucket; (2) correr el flujo con `argos-run`. Nada se escribió en producción. La migración real es irreversible (sin copia previa) y exige `IRREVERSIBLE` en el campo de confirmación.
3. **Decisiones menores de Neo sin resolver:**
   - Quitar «hora de Bogotá» de la pestaña «Hoy» y de «Vigente hasta» (Niveles de cuidadores); hay pruebas que lo exigen (`t1656`, `t1931`).
   - Caducidad de 30 días para invitaciones por correo a un hogar sin aceptar (filas inertes sin TTL, H-RAMA-T2821-03).
   - Fotos ilegibles o animadas: tratamiento (se listarán en el ensayo real de T2908).
4. **Deudas BAJA:** `wcag.spec.ts:132` sin clic previo en «Mis Tipis»; selectores Día/Mes/Año y InfoTip < 44 px; Safari/Firefox no probados en el scroll de pestañas; cobertura de `scene-use-cases`/`emergency-use-cases` (23 y 8 ramas sin cubrir).

## 4. Decisiones de Neo registradas hoy
Q20-01=A (hora de pared + zona IANA, respaldo 3.5.0); versión **1.1.0**; saneo de EXIF al guardar (todo salvo orientación) con migración (pospuesta); enmienda ENM-004-AVA-SANEO y ENM-013 (endpoint `DELETE /api/admin/about/photo`, pin 43); barra superior estática en móvil y `md:sticky`; botón «Mis Tipis» junto a «Mis mascotas» (solo si hay Tipis) y «Gestionar Tipis» en cabecera; regla de scroll: la página no se mueve mientras haya contenido debajo.

## 5. Lecciones del día
- Los agentes reportaron «CUMPLE» sobre pruebas de código y mediciones con poca profundidad; el fallo real (scroll profundo en pestañas) solo lo vio Neo en navegador. Antes de dar un bloque de UI por validado hay que reproducir el caso del usuario con scroll profundo y revisar a mano.
- Neo pide **un solo reporte consolidado** por bloque (memoria `feedback-agrupar-mensajes-a-neo`).
- Las credenciales de producción no pasan por la sesión: las ejecuciones contra producción van por GitHub Actions o las corre Neo.

## 6. Wake-up
- Personaje: `/morpheus`. Leer primero: `claude/registro-proceso-argos.md`, `claude/entorno-y-lecciones.md`, este handover, `specs/020-pulido-ux-qr-localizacion/tasks.md` (T2707, T2857, T2908).
- Acción inmediata: esperar la orden de Neo (fase de migración de fotos o nueva feature).
