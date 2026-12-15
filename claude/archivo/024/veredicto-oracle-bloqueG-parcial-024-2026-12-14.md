# Veredicto /oracle — Feature 024, Bloque G parcial (T4030-T4033) — 2026-12-14
Alcance: f787b29 (T4030, T4031, T4032) y 20f321b (T4033). Rama 024-pulido-ux-gestion-admin. Sin [x], sin APPROVED, sin push.

## Veredicto: PASS CON CONDICIONES

## Gates (etapa 1)
- npx tsc --noEmit: exit 0.
- vitest dirigido (t879, t3815, t3518, t2714, t878, t4031, t4032 + suites que importan ai-parameters-view: t3618, t3319, t3241, t3607, t3271): 12 archivos, 97 tests, 0 fallos.
- verify-oracles.sh: 1293 archivos, 0 oraculos debiles, CUMPLE.
- verify-traceability.sh --feature 024: 138/138 IDs propios mapeados, pureza 0 violaciones, CUMPLE.

## Verificacion por punto
1. Criterios de tasks.md: T4031 cumple (EMAIL_HINT eliminado de birth-date.ts, AuthPages.tsx, AccountPage.tsx; etiqueta y ayuda exactas). T4032 cumple. T4033 cumple (lista en research.md R-UXC24 y Anexo 3). T4030 cumple en codigo (max-w-prose reemplazado por min-w-0 break-words en HouseholdPhoto.tsx:79) pero su prueba local (320/1024/1280 px) es visual y no esta evidenciada.
2. T4032: solo cambian las etiquetas AI_FIELD (ai-parameters-view.ts:64,68); las claves `*_micro_usd_*` y el contrato no se tocan; aiFormValue/aiShownValue ya convertian con microToUsdField/usdAmount (aritmetica de texto, sin flotante). Grep en src/presentation: ninguna palabra "micro-USD/micro USD" visible; solo identificadores (`capacityMicroUsd`, etc.).
3. T4033 vs codigo: OwnerRequestAction (co-ownership.ts:70) = DELETE_PET, TRANSFER_PRINCIPAL, CHANGE_PRINCIPAL, INVITE_CO_OWNER, CLAIM_CO_OWNERSHIP, CHIP_DISPUTE; requiresJointApproval(n>=2) en co-ownership.ts:121; sealApproverSet en owner-request-use-cases.ts:117 y chip-claim-use-cases.ts:81; spec 012 REQ-OWN12-004 lista las mismas 5 (CLAIM via REQ-CHP12-003), CHIP_DISPUTE se resuelve en /admin (REQ-OWN12-009), LEAVE sin aprobacion (REQ-OWN12-006), sin expulsion (D12-04). Coincide.
4. Anexo 3: ver MEDIA-1.
5. Oraculos: t879 (asserts positivo y negativo sobre clase y texto), t3815 (positivo + `not (opcional)`), t4032 (valores exactos de etiquetas, conversion 250000 -> usdAmount, barrido de literales sin comentarios) no son debiles. t4031 es aceptable pero ver BAJA-2.

## Hallazgos
- MEDIA-1 — specs/024-pulido-ux-gestion-admin/spec.md:286-291 (Anexo 3). /keymaker edito texto normativo de spec.md (propiedad de /architect) y modifico la frase que el propio comentario llama "literal de Neo": "la aprobacion de todos" paso a "todos los demas propietarios", se elimino el parentetico de la marca y se anadio una segunda frase con la lista. La lista esta verificada y es correcta, pero la reescritura de la frase literal y la anotacion "La primera frase es literal de Neo" son inexactas. Condicion: /architect confirma el cambio de Anexo 3 (o restituye la literal "de todos" y deja la lista solo como segunda frase); Neo ya delego la lista a T4033, no la frase literal.
- BAJA-1 — specs/024-pulido-ux-gestion-admin/spec.md:146 y tasks.md:150 citan "spec 021" como fuente; la regla vive en la spec 012 (la 021 no la redefine, segun research.md). Corregir la referencia en la proxima pasada de /architect.
- BAJA-2 — tests/unit/presentation/t4031-copy-cuenta-registro-024.spec.ts:18-23. La ausencia de "Cualquier dominio sirve." se verifica leyendo codigo fuente de 4 archivos, no el markup renderizado de RegisterPage ni ProfileSection. Aceptable para esta etapa; reforzar en T4037 con render.
- BAJA-3 — T4030: no hay evidencia automatizada de ausencia de corte en "aparezca" a 320/1024/1280 px; queda como prueba manual [HUM]/Sati.
- INFO-1 — specs/024-pulido-ux-gestion-admin/research.md:60 ("con 1 propietario no hay aprobacion") es cierto para las acciones propias, pero CLAIM_CO_OWNERSHIP si requiere al unico propietario (approver_set = todos los ACTIVE; solicitante no es propietario). La fila de la tabla ya lo refleja; matizar la frase si se reutiliza.

## Confirmaciones
tasks.md sin [x] nuevos; sin APPROVED/LOCKED; sin cambios de codigo por /oracle.

RECOMMENDED NEXT STEP: /architect confirma o ajusta Anexo 3 (MEDIA-1) y corrige la cita 021->012 (BAJA-1); luego /keymaker continua T4034+ (T4036 depende de esa lista).
