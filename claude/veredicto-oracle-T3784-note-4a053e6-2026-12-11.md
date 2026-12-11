# Veredicto /oracle — T3784 note omitido en listado finder-contacts (4a053e6)
Fecha: 2026-12-11 | Rama 023 | HEAD auditado: 4a053e6beddf06cbb70ca0874bedf7d2c9ecf024 (padre 10fbe07)

## Veredicto: PASS (0 CRIT, 0 ALTA, 0 MEDIA, 0 BAJA, 2 INFO)

## Verificaciones en disco
- ListFinderContactsUseCase omite la clave note cuando r.note es null o ''; FinderContactView.note es `note?: string` (finder-contact-use-cases.ts). Un solo punto de proyeccion (listado a titulares).
- emergency.routes.ts, src/domain, src/infrastructure (repositorios memory/sqlite/postgres): sin diff en 4a053e6 y sin diff entre 4a053e6^ y HEAD. Persistencia sigue guardando note null; solo cambia la proyeccion de salida.
- Cliente: finder-contact-api.ts pasa de `note?: string | null` a `note?: string` (alineado con contrato 0.2.1 / v46). FinderContactsPanel no esta en el commit; su manejo `undefined|null|''` -> T.noNote es compatible (el diff de ese archivo en el arbol es WIP de Neo, no del commit).
- Nota no oculta a nadie: la nota con contenido sigue emitiendose; el listado es de titulares (ERR-ACC-FORBIDDEN para el resto). Otros usos de note (alta del contacto L75, PetsPage, EmergencyPublicPage, maintenance-use-cases) no tocados.
- t3654 ajustado: contacts[1].note undefined y claves exactas sin note; contacts[0] conserva note.
- contracts/** y src/generated/**: sin diff (4a053e6^..HEAD).
- El commit contiene solo 5 archivos: log-keymaker.md, registro-proceso-argos.md (+1 linea propia del keymaker, sin lineas ajenas), finder-contact-use-cases.ts, finder-contact-api.ts, t3654. Los 4 archivos sin commitear de Neo (FinderContactsPanel, finder-contact-texts, notification-routes, t3656 UI) y .claude/settings.json NO entraron.

## Gates etapa 1
- npx tsc --noEmit: 0 errores.
- vitest dirigido t3653, t3654, t3656 (integracion) y t3656 UI: 4 archivos, 45 verdes, 17 omitidos (motores condicionales), 0 fallos.
- verify-oracles.sh: 1233 archivos, 0 debiles, CUMPLE (pureza 0).
- verify-traceability.sh --feature 023: CUMPLE.

## Hallazgos
- INFO-1: tsc/vitest se ejecutaron con el arbol de trabajo que incluye el WIP sin commitear de Neo (FinderContactsPanel y t3656 UI); la validez del commit aislado se apoya en que esos archivos no cambian la semantica del listado. Revalidar al commitear ese WIP.
- INFO-2: H-T3784-A (divergencia note null vs ausente) queda cerrado en el servidor y el cliente; FinderContactItem/View siguen siendo declaraciones manuales (N-lista), ahora equivalentes a v46 y candidatas a retiro posterior.

Sin push, sin [x]. Commit local solo de este acta y bitacora.
