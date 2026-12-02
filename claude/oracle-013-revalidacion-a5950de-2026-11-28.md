# Acta Oracle — Revalidación borrador Feature 013 (a5950de) — 2026-11-28
Solo lectura. Diff: `git diff 8a14847 a5950de -- specs/013-portal-admin-tipis-legal/` (plan, spec, tasks). Ronda final (MAX_RETRY=1).
Acta previa: claude/oracle-013-borrador-8a14847-2026-11-28.md

## VEREDICTO: CUMPLE CON RESERVAS (0 CRÍTICO, 0 ALTA; reservas solo por decisiones de Neo y 2 BAJA nuevas)

## Estado de hallazgos previos
| ID | Estado | Evidencia |
|---|---|---|
| H-01 INV-ARCH-004 / D13-01 | CERRADO | plan.md:14 cita INV-ARCH-004 (constitution.md:225-230) y aclara que INV-ARCH-002 es entropía; Q13-01 (spec.md:84) igual; D13-01 (plan.md:20) marca ubicación pendiente de Neo y rutas como alternativa A. 0 citas erróneas de INV-ARCH-002 como regla de capas. |
| H-02 / M-01 T1801 | CERRADO (decisión pendiente de Neo) | tasks.md T1801 trae la salida real (`Fuente ausente: .../contracts/errors/error-catalog.json`, rc=2), líneas 37/98 del script, opciones (a)/(b), recomendación (b), criterio rc=0 y dependientes bloqueados. T1802 incluye la decisión. |
| M-02 Q13-04 sin default | CERRADO | spec.md Q13-04 "Sin default: decide Neo"; REQ-TIP13-005 y T1825 marcados pendientes. |
| M-03 Q13-03 (2) / REQ-LEG13-006 / T1826 | CERRADO | Q13-03 (2) pregunta sí/no, sin default; REQ-LEG13-006 y T1826 marcados PENDIENTE; R5 en plan. Ninguna cláusula se edita. |
| M-04 Q13-02 fuente de ADULT_NOTICE_VERSION | CERRADO | Q13-02 pregunta Términos / Privacidad / ambos, sin default; D13-02 ajustado. |
| B-01 "Volver a Tipi" | CERRADO | spec REQ-NAV13-003, plan D13-03 unificados; `grep "Volver al portal"` en el paquete: 0 coincidencias. |
| B-02 RegistrationsPanel | CERRADO | Matriz spec marca verificación pendiente (AdminPortal.tsx:128); T1840 la incluye como paso previo. |
| B-03 225 en 38 archivos | CERRADO | REQ-TIP13-003, T1820 y plan ("~38 archivos") coherentes. |
| B-04 nivel prueba seguridad | CERRADO | REQ-ADM13-003 y T1846 precisan integración (+ e2e opcional). |
| Q13-01 A/B/C | CERRADO | A/B/C con coste cada una; "Decide Neo; sin default". La recomendación de /architect (B) está rotulada no vinculante: aceptable. |
| INFO x4 | Sin cambio (informativos) |

## Hallazgos nuevos
- BAJA N-01: circularidad de dependencia. T1802 declara `Dep: T1801` pero T1801 exige la decisión (a)/(b) que se resuelve en T1802; el texto de T1801 lo salva ("una vez decidida (a)/(b)"). Sugerencia: que T1802 liste (a)/(b) como decisión previa y T1801 pase a `Dep: T1802(a/b)`, o dejar la nota. No bloquea.
- BAJA N-02: `plan.md:32` (Project Structure) y `quickstart.md:7` conservan rutas `src/domain/legal/` sin la nota de "alternativa A" (solo tasks.md la lleva; D13-01 sí lo dice). Riesgo de lectura errónea si Neo elige B/C. Se reajusta en T1802 según decisión.

## Integridad
Sin `[x]` de tareas, spec/tasks en DRAFT, sin APPROVED/LOCKED, 37 tareas intactas, sin texto legal inventado, sin contratos tocados.

## Gate real
`bash scripts/verify-traceability.sh --feature 013`
salida: `[SDD Traceability Gate] Fuente ausente: specs/013-portal-admin-tipis-legal/contracts/errors/error-catalog.json`
rc=2. Esperado hasta que Neo decida T1801 (a)/(b); NO bloquea el veredicto del borrador.

## Decisiones pendientes de Neo (Nivel 2, T1802)
Q13-01 (A/B/C), Q13-02 (documento gobernante), Q13-03 (1 valores jurídicos, 2 editar texto legal), Q13-04 (/tipis), T1801 (a)/(b), Q13-05..09.
