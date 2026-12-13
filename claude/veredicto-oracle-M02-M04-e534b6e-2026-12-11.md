# Veredicto /oracle M-02 / M-04 (feature 023, Bloque H) — revalidación corta

- Fecha: 2026-12-11 · Rama: `023-invitaciones-carne-novedades`
- Alcance: `e534b6e` (aviso en PetCardDownload, prop `qrCardOff`, cableado en PetsPage) y `0971f0c` (docs: REQ-CAR23-005, D-H-02, bitácora, tasks).
- Modo: auditoría en disco y gates de etapa 1 (CLAUDE.md §7.1). Sin editar código ni contratos. Sin `[x]` por agentes, sin push.

## Veredicto: PASS CON CONDICIONES

0 CRIT, 0 ALTA, 0 MEDIA, 2 BAJA, 3 INFO.

## Gates de etapa 1
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | rc 0 |
| vitest dirigido t3674 (ficha, render, vista) + t1617 | 4 archivos, 60 pruebas verdes |
| `bash scripts/verify-oracles.sh` | 1236 archivos, 0 oráculos débiles, CUMPLE |
| `bash scripts/verify-traceability.sh --feature 023` | pureza 0, CUMPLE |

## Verificación
- Solo texto y cableado: `PetCardDownload.tsx` +1 clave `cardOffNote`, +1 prop `qrCardOff` (por defecto `false`) y un `<p role="status">`; `PetsPage.tsx` amplía `emergencyOn` con `deactivated` y lo pasa. `cardOffNote` solo se renderiza como párrafo; no entra en `buildPetCardView`/render PNG (grep: 4 usos, todos en la ficha). PNG intacto. CUMPLE.
- Fallecida: `qrCardOff && !deceased` oculta el aviso; queda solo la nota «En memoria» (prueba incluida). CUMPLE.
- Solo OWNER: `emergencyPetId` exige `myRole === 'OWNER'` y contexto propio; el estado de emergencia solo se consulta para ese rol. Para CO_OWNER, ADMIN y cuidador `emergencyOn` es `null` y no hay aviso. Es una limitación conocida (ver BAJA-1), documentada aquí.
- Contratos: `git diff e534b6e^..0971f0c` sin entradas en `contracts/**` ni `src/generated/**`. CUMPLE.
- Archivos de Neo: los 8 archivos del rango son solo del alcance; no entran `.claude/settings.json`, `FinderContactsPanel.tsx`, `finder-contact-texts.ts`, `notification-routes.ts` ni `t3656` (siguen sin commitear en el árbol). CUMPLE.
- `0971f0c`: REQ-CAR23-005 y D-H-02 registran READER excluido, OWNER/CO_OWNER/ADMIN/cuidador incluidos; coincide con el código (`myRole !== 'READER'`).

## Hallazgos
- BAJA-1: el aviso solo lo ve el OWNER (consulta de estado solo para ese rol). Un CO_OWNER, ADMIN o cuidador que descargue el carné con la tarjeta desactivada no ve el aviso. Limitación conocida; aceptar y documentar o ampliar en otro bloque con decisión de Neo.
- BAJA-2: `deactivated` depende de `statusReason !== null`, y `buildOwnerView` devuelve `statusReason` solo dentro de la ventana de retención (`EMERGENCY_HISTORY_RETENTION_DAYS`, `emergency-support.ts:198`). Pasada la ventana, o si nunca se activó (reason null), el aviso desaparece aunque la tarjeta siga OFF. Aceptable porque el aviso es informativo; registrar.
- INFO-1: redacción del aviso: «dejará de funcionar al desactivarse» cuando ya está desactivada; leer como «ya no funciona» sería más claro. Cosmético, no repetir ronda.
- INFO-2: `tasks.md` en `0971f0c` marca `[x]` T3670..T3677 en un commit con trailer de agente; el dispatch indica que lo marcó Neo. Oracle no lo marca ni lo revierte; Neo debe confirmar la autoría (potestad exclusiva Nivel 2).
- INFO-3: la prueba de cableado en PetsPage es por regex sobre el fuente (patrón ya anotado, deuda B-8 de mifune).

## Condiciones
- Neo confirma que las `[x]` T3670..T3677 las marcó él (INFO-2).
- BAJA-1 y BAJA-2 quedan registradas como limitaciones conocidas.

Hashes: `e534b6e`, `0971f0c`.
