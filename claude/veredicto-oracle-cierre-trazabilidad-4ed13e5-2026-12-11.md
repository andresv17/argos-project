# Veredicto /oracle — Revalidación corta de cierre 023 (4ed13e5, 12c601e, 4acc055, 4959f20) — 2026-12-11

**Veredicto: PASS CON CONDICIONES** (0 CRIT/ALTA/MEDIA, 1 BAJA, 2 INFO)

## Verificaciones
- (a) CARE_PHOTO_VISIBILITY = «La ven el titular o co-propietario de la mascota y quien la subió.» es idéntica a la frase del borrador consolidado (Política, «quién la ve») y a la regla del servidor (care-action-photo-use-cases.ts). Solo se concatena al `<p>` del selector y al de la vista del dueño; no toca purgeAfter, retención ni el aviso `CARE_PHOTO_RETENTION_*`. t3696 afirma el literal y su presencia (18 verdes).
- (b) Exclusión de trazabilidad: rama `feature === '023'` con lista cerrada de 4 IDs (NFR-023-001..004); `--feature 022` sigue CUMPLE sin exclusiones nuevas. Sin debilitar otras features.
- (c) 4acc055: las únicas líneas cambiadas en src/ son `@implements` en comentarios (58 archivos, 98+/98-). 4959f20: solo se antepone ID al título de `it`/`test` (58 archivos); ninguna línea de cuerpo cambió. Los IDs añadidos existen en spec.md de 023.
- (d) No se inventaron pruebas: ninguna prueba nueva ni aserción modificada en 4959f20.
- (e) contracts/**, src/generated/**, package.json, privacy-content.ts, legal-documents.ts: sin diff. WIP de Neo (FinderContactsPanel, finder-contact-texts, notification-routes, t3656, .claude/settings.json) fuera de los commits (siguen como M en el árbol).

## Hallazgos
- BAJA H-ORC-TRZ-01 (condición): anclas débiles reportadas por keymaker, no equivalen a cobertura funcional: REQ-INV23-030 (solo ancla de clave HMAC + prueba de IaC; el resto es [HUM]/terraform) y SC-023-006/007/008 (anclas de escenario). El gate estricto las da por trazadas; su verificación real queda en [HUM]/E2E de Neo. No cerrar esas filas como cubiertas por código.
- INFO-1: terms-content.ts tiene diff en 4acc055, solo el comentario `@implements` (+REQ-AUT23-004); el texto legal y TERMS_VERSION no cambian.
- INFO-2: las exclusiones NFR-023-001..004 son decisión de Neo (Nivel 2) documentada en el propio script; conviene registrarla en tasks.md/cierre. Lectura de test: dos ejecuciones con warnings de useLayoutEffect SSR (ruido preexistente).

## Gates
tsc 0; vitest: t3696 (18), care-action-photo-023, care-photo-deshacer-023, t3694 api (32) y muestreo de 10 de los 58 archivos tocados (93 verdes); verify-oracles 1250 archivos, 0 débiles CUMPLE; SDD_STRICT_EVIDENCE=1 --feature 023 CUMPLE (201/201, 179/179 spec→tasks); --feature 023 CUMPLE; --feature 022 CUMPLE. Sin terraform/gcloud. Sin [x], sin push.
