---
handover_id: HANDOVER-MORPHEUS-2026-11-27-CIERRE-CARE
character: morpheus
functional_role: Captain / Tech Lead
date: 2026-11-27
branch: 012-multiduenio-microchip-cuidador
head_commit: b1016b1 (feat(012): purga por retención del Modo Cuidador, T1661)
active_feature: 012-multiduenio-microchip-cuidador
logos: OFF (apagada por Neo; modo manual)
status: BLOQUE_A_Y_B_CERRADOS_BLOQUE_C_EN_CURSO_PENDIENTE_DECISIONES_NEO
---

# Handover — Morpheus (cierre 2026-11-27, Bloque C del Modo Cuidador)

## 1. Resumen en lenguaje claro para Neo
- Bloques A y B de la feature 012 cerrados: Neo firmó T1644, T1647 y T1652 `[x]` (46 `[x]` en total).
- Bloque C (Modo Cuidador, #26) en curso:
  - T1650/T1651: contratos 0.1.2 APPROVED (commit `7a269b9`, firma D3), con CASCADE y retención techo aprobados.
  - T1652: migraciones SQLite 0039 y PG 0035 con paridad (commits `c9b7f7f`, `4146607`, `ec77ba2`), NUMERIC(9,3) aprobado.
  - T1653 (dominio, 57 pruebas verdes), T1654 (paridad en 3 motores) y T1655 tramos 1 y 2 (dominio, repos y casos de uso) en local, con gates verdes y PG real (`dba20eb`, `efb0835`, `c439f73`, `f75f0f0`, `7eb8b58`, `7f61dbf`, `ec4573b`).
  - T1661 (purga por retención 1095/365/30/365) en local: `b1016b1`, PG real 164/164.
  - T1662 (auditoría de alergias críticas): BLOQUEADA por decisión de Neo.
  - T1656 (HTTP, UI y límites 120/60/30 con 429): pendiente.

## 2. Decisiones pendientes de Neo (Nivel 2)
- D-A: orden de comprobación en rutinas (propuesta: 403, 404, 422, 409 en crear y editar; hoy crear valida antes que capacidad y editar al revés).
- D-B: mapeo especie a grupo de dosis (propuesta: CANINE y FELINE a CANINE_FELINE; el resto a OTHER_SPECIES). Implementado como pendiente en `src/domain/care/care-species-group.ts`.
- D-C: T1662, PET_CRITICAL_ALLERGIES_UPDATED. El código de auditoría no existe en el catálogo ni en el enum; `critical_allergies` es del Bloque D. Opciones: añadir código y campo en este bloque (con migración) o mover T1662 al Bloque D.
- D-D: cascada al purgar una rutina inactiva (365 días) que también borra sus registros de medicación con menos de 1095 días. SC-012-089 dice que se conservan 1095 días. ¿Cascada como techo (como aprobaste) o guarda?
- Reservas de Architect (no bloquean): plazo de rutinas inactivas (data-model 365 desde desactivación frente a x-sdd-constants desde última ocurrencia); redacción de «grupos vacíos» en care.openapi.yaml.

## 3. Estado de la cola (tasks.md de 012)
- `[x]`: 46. Open: 47.
- Bloque C pendiente: T1656 (HTTP, UI y limitadores), T1659 (oracle de cierre del bloque), T1660 y T1651 (revisión final con /maggie y /trinity tras cambios), y las firmas de T1653, T1654 y T1655 cuando Neo las dé.

## 4. Riesgos y deuda
- DEUDA-012-ADMIN-STEPUP-PROD (bloqueante de release: step-up sin reautenticación OIDC y en memoria).
- DEUDA-012-LEGAL-DISPUTAS-QR (incluye A-R2: PII en evidencia documental, aceptada por Neo como riesgo residual).
- DEUDA-012-VALIDACION-VET-UMBRALES (umbrales de dosis y 15 min de DONE, pendientes de validación veterinaria).
- 0035 PG se editó in situ (NUMERIC(9,3)); si algún entorno la aplicó antes, haría falta migración nueva. No verificable desde disco.
- Pruebas que necesitan PG real: `TEST_DATABASE_URL=postgres://argos_test:argos_test@127.0.0.1:55432/argos_test` (contenedor `proyectoargos-postgres-1`).
- Stash antiguos de otras ramas (`stash@{0}`, `stash@{1}`) intactos; no tocados.
- Keymaker usó `git stash`/`pop` en tramos anteriores; Neo prohibió esa práctica. No se ha vuelto a usar en la última fase.

## 5. Árbol de trabajo (sin commitear, ajeno a 012)
- H-01 de repo: `.env.example`, `.github/workflows/deploy-argos.yml`, `src/infrastructure/config/app-config.ts`, `src/infrastructure/http/app.ts`, `src/infrastructure/http/server.ts`, `terraform/iam.tf`, `terraform/secret_manager.tf`, `origin-verify*`. Neo lo gestiona en su rama aparte.
- `specs/005/tasks.md` (T797). Excluido.
- Bitácoras y bus `claude/*.md` y actas de otras sesiones. Decisión de Neo: no van al historial de la rama.
- Git: la rama `012-multiduenio-microchip-cuidador` tiene 93 commits de ventaja sobre `origin/main`. No hay push. Antes de cualquier push hay que apuntar el upstream a `origin/012-multiduenio-microchip-cuidador` y es decisión de Neo.

## 6. Procesos y estado
- Logos OFF (apagada por Neo). Modo manual. `logos.json` no se toca.
- Ningún subagente activo con trabajo a medias en la última ronda (último informe recibido: Oracle sobre `b1016b1` en marcha).
- `.git/index.lock`: no verificado en esta sesión.

## 7. Para despertar en la siguiente sesión
- Abrir Claude Code en esta carpeta y decir: "morpheus wake up" / "Morpheus: enciende la Logos" (o "Morpheus: inicia automático").
- Leer primero: este handover, `claude/registro-proceso-argos.md`, `claude/entorno-y-lecciones.md`, `claude/log-morpheus.md` y `specs/012-multiduenio-microchip-cuidador/tasks.md`.
- Acción inmediata: responder D-A, D-B, D-C y D-D. Con ellas, Architect cierra el contrato y Keymaker sigue con T1656 (HTTP, UI y límites de escritura) y el oracle de cierre del Bloque C (T1659).
