# Acta /oracle — Feature 015 Bloque D cierre (T2040..T2046, GH #89) — 2026-11-29
HEAD 084926f. Veredicto: CUMPLE CON RESERVAS. 0 CRIT / 0 ALTA / 0 MEDIA / 4 BAJA (+1 hallazgo de producto para Neo, +1 INFO).

## Gates etapa 1 (rc)
- npx tsc --noEmit: rc=0
- vitest dirigido (t2041, t1931, t1656, t1617, t1191, t1188, t1407, t1033, ui-invitation-logs.security, session-client, no-unstable-default-api-prop, t2021): 13 archivos, 193 tests verdes, rc=0
- e2e modo-cuidador-015 chromium (3425/5425): 6/6, rc=0
- verify-oracles.sh: rc=0 (749 archivos, 0 débiles); verify-traceability.sh --feature 015: rc=0 (CUMPLE). Sin test:gate.

## Verificación
1. Commits: T2040 8623d11 (firma), T2041 c5b1db3, T2042 a17c6a2 + 3e8d182, T2043 3e8d182, T2044 bitácora 0d7fa1d, T2045 3792b56, fix 084926f. OK. tasks.md: T2041..T2046 siguen [ ] (correcto; solo Neo marca).
2. Límites: care-view.ts routineQuota (activas = active && effectiveTo===null; filas = routines.length con listRoutines(petId, true)); CarePanel.tsx RoutineLimits (role=status siempre montado), 18-19 aviso «Te quedan N», 20 «Llegaste al máximo» + botón disabled con aria-describedby; nota con «registros»; aviso 90+ (historyWarning). Topes importados de feature-012-limits. Servidor: includeInactive devuelve todas las filas (care-routine-use-cases.ts:133). OK.
3. Copy: título CARE_ACCESS_TITLE «Qué puede hacer cada cuidador»; líneas literales de spec; cambio «Para dar acceso, el cuidador debe ser miembro activo…» verificado (CarePanel.tsx ~518). Ver BAJA-1.
4. Próxima: NextRoutineLine usa nextCareOccurrence y nextRoutineText de care-view.ts (sin lógica duplicada); Bogotá UTC-5; cuidador usa GET routines (api.listRoutines(petId,true)), sin today.next. Estado vacío HCARE_NO_NEXT «Sin rutinas programadas en los próximos 7 días.» (extiende el literal de spec; aprobado por Neo H4A según log-morpheus:3517). nextCareOccurrence filtra active/effectiveTo/endDate (EDGE-015-013 OK).
5. Observación pendiente confirmada: ver PRODUCTO-1.
6. Aserción e2e línea 107: `expect(describedBy ?? '').toMatch(/\S/)` exige no nulo Y no vacío, y la línea siguiente comprueba que el id apuntado contiene «Llegaste al máximo». No debilita; fortalece (null daba pass solo si ... antes sólo excluía null, ahora también ''). Sin hallazgo.
7. INV-AUTH2-002: en el diff 8623d11..084926f de src no hay setTimeout/setInterval/addEventListener ni cadenas 'focus'/'online'/'pageshow'/'visibilitychange'; se usa browserRenewal.now() (módulo existente). api con useMemo(() => createCareApi(), []) (CarePanel.tsx). t2021 y no-unstable-default-api-prop verdes.
8. Táctiles: DateField.tsx:160 h-12 w-12; HouseholdCarePanel.tsx:43 min-h-12; InviteeCombobox.tsx:75/95 min-h-12; e2e mide < 48 px en 320/1024/1280 sin fallos.

## Hallazgos
- BAJA-1: src/presentation/web/care-api.ts:132 («…pídele al propietario que revise tu nivel.») es texto visible con «nivel»; REQ-CUI15-002 prohíbe la palabra. Preexistente, no cubierto por t2041. Propuesta: «…que revise tu acceso» (misma forma que CarePanel.tsx ~570). Corrección de una línea; decide Morpheus/Neo si entra en este bloque.
- BAJA-2: care-view.ts routineQuota ROUTINE_NEAR_LIMIT_FROM no exportada; CarePanel.tsx RoutineLimits usa `quota.active >= 18` literal (duplica MAX-2). Latente si cambia el tope.
- BAJA-3: tests/unit/presentation/t1931 usa regex tolerante `lunes 30 nov,? a las` (coma opcional); el formato real es sin coma. Oráculo ligeramente laxo (el toBe exacto de mañana sí fija el formato).
- BAJA-4: el cuidador (requireViewer) recibe con includeInactive=true también versiones sustituidas/inactivas; la UI solo las usa para calcular la próxima (que las filtra). Es exposición de datos de lectura ya permitidos por REQ-CAR12; sin impacto de permisos (INV-CUI15-001). Informativo para Trinity si se desea.
- INFO: ROUTINE_ROWS_LIMIT_TEXT y las líneas 4 de CARE_LEVEL_LINES / «7 días.» corresponden a decisiones D2A/H2DA/H4A de Neo registradas solo en claude/log-morpheus.md:3517, no en claude/decisiones-neo-015-*.md.
- PRODUCTO-1 (para Neo, no decidido): CarePanel.tsx:574-577 monta AccessSection solo con access.canManageRoutines; el cuidador no ve el bloque «Qué puede hacer cada cuidador». Ve únicamente levelDescription (su propia descripción, copy nuevo sin «nivel») y el aviso de CARE_LIMITS. Decidir si el cuidador debe ver el bloque general o basta con su descripción individual.

## Conclusión
Bloque D puede pasar a REVIEW para la firma de Neo; 0 CRIT/ALTA/MEDIA. No se tocó src/tests/specs.
