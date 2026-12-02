# Oracle 018 — Validación corta de compuerta verify-traceability (2026-12-02)
Objeto: git diff scripts/verify-traceability.sh (D-1=A de Neo). Veredicto: CUMPLE.
1. No debilita 017/otras: diff solo añade 018 (líneas 106-108, 128-129, 159-160, 186, 459); ramas 006..017 intactas. `--feature 017` => CUMPLE 181/181, RC=0.
2. CONTRACTS_OPTIONAL (l.108, 186): solo 018; exige SPEC, CONSTITUTION, TASKS. walk(CONTRACTS) (l.238) tolera dir ausente. NO_OWN_CATALOG ampliado a 018 (l.106): catalogCodes=[] (l.273), coherente sin catálogo.
3. OWNED_018 (l.160): REQ-(COV18|IAC18|SEC18) y (NFR|EDGE|SC)-018; spec.md contiene 39 IDs propios, todos mapeados 39/39; no hay IDs ajenos en spec. 45 vigentes = 39 propios + 6 de Constitución §II (no propios, evidencia informativa) — coherente.
4. Idempotente (dos corridas, salida idéntica), sin red/escrituras (grep fetch/curl/spawn/write: 0).
5. `--feature 018` RC=0, CUMPLE, trazados 6/45 (informativo). T2591 (tasks.md l.112) documenta SDD_STRICT_EVIDENCE=1 y verificación estricta en el cierre.
Hallazgos: INFO-1 verify-traceability.sh l.39-42 (comentarios de cabecera) no mencionan 018; cosmético. INFO-2 la estricta 018 fallará hasta que haya anclas en src/ (esperado, T2591). Sin CRIT/ALTA/MEDIA/BAJA.
