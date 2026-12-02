# oracle 017 — T2386 [GOV] cierre del Bloque H (#123), 2026-12-01

Rama 017-pulido-post-pruebas-reales, HEAD 3c80441. Sin [x], sin APPROVED, sin push; no se corrió test:gate (§7). Solo se escribe esta acta.

## Veredicto: CUMPLE CON ESCALADA (0 CRIT, 0 ALTA, 0 MEDIA, 2 BAJA, 3 INFO)

Las BAJA son la decisión pendiente de «Mostrar más rutinas» (D-H1) y un aviso de proceso (logs sin commit). Ningún hallazgo cambia código ni contrato; no se exige revalidación (§7.3).

## Gates etapa 1 (ejecutados por oracle)
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | 0 errores |
| `bash scripts/verify-oracles.sh` | 879 archivos, 0 oráculos débiles, CUMPLE |
| `bash scripts/verify-traceability.sh --feature 017` | CUMPLE (86/135 IDs, pureza 0) |
| vitest t2381 (parser 42 + presentación 43) | 85/85 |
| vitest suites care-* + t1931/t2041/t2058 | 11 archivos, 274/274 |
| e2e t2385 (`env -u PHONE_HMAC_KEY`, `ARGOS_PUBLIC_BASE_URL=https://argos.example.test`, puertos 3971/5971, chromium) | 9/9 (320/1024/1280 x filtro, historial, VIEW_ONLY/BASIC_LOG) |

## Auditoría forense (90858a7, 710826a, 94876a3, 40b3510, bf11d07, 58750f7, 3c80441)
- 90858a7: solo spec.md (AD-17-37, AD-17-08 con `mascotas`) y tasks.md (T2380/T2382/T2383). Sin contratos ni enmienda de `care.openapi.yaml`.
- 710826a: pruebas rojas t2381 (parser + presentación).
- 94876a3 / 40b3510: `use-url-tab-state.ts` (parser puro `parsePetFilter`, `buildPetFilterUrl`, `selectPets`, `writePetFilter`), `care-view.ts` (copy, `togglePet`, `petFilterStatus`), `care-api.ts` (`listLog`, solo lectura GET), `care-history.ts` (composición en cliente), `HouseholdCarePanel.tsx`. Sin dependencias nuevas, sin tocar servidor.
- Ajustes a t1931/t2041/t2058: cambio de forma (props `selected`/`history`, `<select>` -> `<fieldset>`, `listLog` en la lista de endpoints del cliente, espejo de retención anclado a dominio). Ninguna aserción relajada; se añade un anclaje (365/1095 días).
- bf11d07: evidencia T2384. 58750f7: e2e t2385 (sin `skip`, `only` ni `waitForTimeout`). 3c80441: fix de fecha + caso en t2381.
- `git status` en src/ y tests/: limpio.

## Verificaciones puntuales
- **(a) EDGE-017-001 cumplido.** `parsePetFilter` (use-url-tab-state.ts) valida por igualdad exacta contra `petIds` (lista cerrada), solo con `tab=cuidador`, tope 20 valores por parámetro, sin repetidos; vacío/inválido/ajeno/equivalente a «todas» -> `selected = null` y `canonical` reescribe con `replace` (`readPetFilter` en el panel). «No existe» y «no autorizado» dan el mismo resultado. El valor nunca se interpola: la UI se arma desde `petList` (nombres del servidor) y t2381 cubre `<script>`, `javascript:`, `%00`, mayúsculas, mezcla válido+hostil; el e2e comprueba `page.content()` sin el valor inyectado (`<b>x</b>`), id ajeno, recarga. `buildTabUrl` además elimina `mascotas` al salir de `cuidador`; la escritura usa `replaceState` (nunca push).
- **(b) VIEW_ONLY/BASIC_LOG sin escritura.** `HistoryEntry`/`HistoryCard`/`HistorySection` solo renderizan texto y botones de lectura (expandir, «Mostrar más tomas», «Reintentar» de carga); el panel solo llama `listRoutines(..., true)` y `listLog` (GET). t2381 [2] prohíbe Registrar/Marcar/Omitir/Revertir/Editar/Desactivar/Eliminar y espía mutaciones (`logEntry|revertEntry|deactivateRoutine|...` = 0 llamadas); e2e caso 3 confirma ambos niveles a 3 anchos, con 403 aislado por mascota. El servidor excluye tomas revertidas por defecto (`includeReverted` falso), así que no se muestra una toma deshecha como «Hecha».
- **(c) El historial no inventa tomas.** `buildRoutineHistory` solo emite entradas que devuelve `listLog` filtradas por `routineId` de la serie; los horarios (`timesOfDay`) se muestran como pauta, nunca como toma; sin entradas -> «Sin tomas registradas en el periodo que Tipi conserva» (o «Aún no se cargaron...» si hay cursor). El aviso de retención usa 365/1095 días, espejo anclado por t2058. e2e «horario sin registro» verde.
- **(d) `toBogotaCivilDate` correcto.** UTC-5 fijo (Colombia sin DST): `Date.parse(v) - 5 h` y `toISOString().slice(0,10)`; sin `T` devuelve el valor intacto (fechas civiles `startDate`/`endDate`). `effectiveTo` lo emite el servidor como `now` ISO con `Z` (care-routine-use-cases.ts:90). t2381 cubre `2026-12-01T22:03Z` -> 12-01 y `2026-12-02T03:30Z` -> 12-01 (cruce de medianoche). Dato no parseable cae a `slice(0,10)`.
- **(e) D-H1 = no y «Solo lectura».** No hay «Mostrar más rutinas»: queda registrado como `DEUDA-017-H-MOSTRAR-MAS-RUTINAS` en `claude/deuda-017-pulido.md:23` (origen keymaker T2382, desvío 2). El texto «Solo lectura» no aparece en el historial: coherente con EDGE-012-049 (`care-view.ts:108`: `VIEW_ONLY` nunca se presenta como «solo lectura» general); la propiedad se garantiza por construcción y por t2381 [2]/e2e, no por rótulo.

## Cobertura REQ/SC
| ID | Evidencia |
|---|---|
| REQ-CUI17-001 (historial, retención, sin inventar, permisos) | t2381 presentación + e2e historial (desactivada con tomas, sin registro, retención, Actualizar, axe) |
| REQ-CUI17-002 (multiselección, estado en URL, «Todas») | t2381 parser + presentación; e2e filtro (2 de 4, replace, recarga, id ajeno, última marcada restablece todas, teclado, medidas) |
| SC-017-009 (parte Bloque H) / NFR-017-004 | e2e axe 0 serious/critical a 320/1024/1280 |
| EDGE-017-001 (`mascotas`) | t2381 (5) + e2e |
| NFR-017-001 | tsc 0, sin dependencias, sin contrato |

## Hallazgos
- **BAJA-1 Desvío de T2382 sin decisión de Neo: «Mostrar más rutinas» no implementado.** El texto de T2382 dice «rutinas paginadas en cliente» y el acta sati §3.4 pide «Mostrar más rutinas» (10 en 10); se renderizan todas las series inactivas/finalizadas (tope servidor 100 filas por mascota). La deuda está documentada, pero ni el spec ni tasks.md se enmendaron. No incumple REQ-CUI17-001 (que no exige paginar), pero deja la tarea con un texto no cumplido a la letra. Recomendación: Neo decide (a) aceptar la deuda y que architect ajuste T2382 a «sin paginar» o (b) incluirla en el pulido final / Bloque I. No bloquea.
- **BAJA-2 (proceso) logs sin commit.** `log-keymaker.md`/`registro` quedaron sin commitear en los commits de T2382..T2385 (según el registro del propio keymaker); es lo correcto frente a c3f8ff7 (Bloque G), pero obliga a un commit de logs aparte antes del cierre. Sin acción de código.
- **INFO-1** `toBogotaCivilDate` usa `Date.parse` y asumiría hora local del navegador si un `effectiveTo` llegara sin `Z`/offset; hoy el servidor siempre emite `Z`. Sin acción.
- **INFO-2** `onMoreHistory` fusiona sobre el estado capturado en el cierre; dos clics muy seguidos reutilizan el mismo cursor y el resultado es idempotente (sin duplicados). Sin acción.
- **INFO-3** El historial se carga solo con la sección abierta y las mascotas visibles (carga perezosa con concurrencia 4, AD-17-37); «Actualizar» invalida la caché. Coste 1+N documentado.

## Pendiente humano (Neo, Nivel 2)
1. Decidir BAJA-1 (aceptar deuda D-H1 y ajustar texto de T2382, o incorporar «Mostrar más rutinas»).
2. Marcar [x] T2380..T2386 (solo Neo). `/morpheus` ejecuta `gh-project-sync.mjs sync` tras las marcas.
3. Visto manual móvil del filtro y del historial (quickstart §H).
4. Bloque I (backlog obligatorio, Neo) sigue pendiente tras T2386; T2390 depende de él.
