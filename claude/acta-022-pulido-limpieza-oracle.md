# Acta Oracle 022 — PULIDO UX/UI (#27/#34) y LIMPIEZA de sugerencias (suggestions 0.3.0)
Fecha: 2026-12-08. Rama 022-integracion-llm-ia-pulido, HEAD 22a667f (rango 1df5a22..HEAD). Etapa 1 (sin test:gate). Sin cambios de codigo, sin [x].

## Veredicto: CUMPLE (0 CRIT, 0 ALTA, 0 MEDIA; 4 BAJA; 4 INFO)

## Gates (ejecutados por Oracle)
- `npx tsc --noEmit`: rc 0.
- vitest dirigido (suggestion*, t3319*, t3313*, t3314*, t3315*, t3271*, t3241*; sin e2e): 21 archivos, 186 pass, 8 skipped (PG real sin TEST_DATABASE_URL), 0 fail.
- `bash scripts/verify-oracles.sh`: 1124 archivos, 0 debiles, CUMPLE (pureza 0).
- `bash scripts/verify-traceability.sh --feature 022`: CUMPLE.
- `npm run verify:notice`: rc 0 (sin marcadores PENDIENTE).
- `bash scripts/compile-contracts.sh --feature 022`: rc 0, sin diff en src/generated.
- E2E sugerencias-022 (chromium, puertos 4011/6011): 7/7 en 3 corridas seguidas.

## Verificaciones
| Punto | Resultado | Evidencia |
|---|---|---|
| Orden CSRF -> 404 -> 403 rol -> 422 | OK | admin-gate.ts:28-45 (X-Argos-Request hook previo, sesion 404, rol 403 ERR-SUG-ADMIN-FORBIDDEN por prefijo); registro SUPER_ONLY admin-role-registry.ts:101; t3319 api test 1 (CSRF 403, 404, OPERATOR/SUPPORT 403, 422) |
| Frase VACIAR SUGERENCIAS | OK | admin-suggestions-use-cases.ts:295; test con minusculas y espacio final = ERR-SUG-CLEANUP-NOT-CONFIRMED, sin borrar ni auditar |
| Auditoria SUGGESTION_CLEANUP sin PII | OK | admin-suggestions-use-cases.ts:~300 (objectRef = scope; metadata solo scope y cifras); test: sin texto/titulo/autor/correo/userId/groupId. Las 8 previas: solo nombres de campo; object_ref = id del recurso por diseno 0.2.0 (t3313-auditoria) |
| Borrado en 3 bases | OK (PG por lectura) | memoria, SQLite: ejecutados (persistence t3319); PG: `DELETE ... WHERE group_id = ANY($1::text[]) RETURNING group_id` y `DELETE FROM suggestions RETURNING group_id`, columna TEXT (0054_suggestions.sql:26). Cero residuos en suggestions y suggestion_groups (reconcile borra huerfanos hoja-primero; ALL reconcilia tambien grupos ya vacios); cupo diario y pendientes en 0; operators, cabecera intactos |
| assistant-2 / suggestions-2 | OK | ai-notice.ts:7, suggestion-limits.ts:11, assistant-view.ts:13, suggestions-view.ts:12; servidor compara en suggestions-use-cases.ts:252; verify:notice OK |
| Legal | OK | privacy-content.ts:279 (§12 IA, renumera 13/14); terms-content.ts:96 (§7.1 remite a §12) |
| Selector de modelos / embeddings | OK | ai-parameters-view.ts:101-111 (3 candidatos, default gemini-2.5-flash-lite; embeddings 002 default y 005); sufijo « — NO VERIFICADO» en PromoParameterEditors; ayuda exacta AI_OPTIONS_HELP |
| Bloques plegados / anclas | OK | ParamGroup defaultOpen=false; ParametersPanel.tsx:308-331 «En esta pantalla:» con anclas AI y Sugerencias (ids ai-heading y suggestions-heading existen) |
| Contrato 0.3.0 | OK | APPROVED; ArgosRequest y NotFoundUniform identicos a 0.1.0 (descripcion y esquema); compilacion rc 0 |
| Accesibilidad limpieza | OK por lectura | SuggestionsCleanup.tsx: foco a la frase al abrir, Escape cancela (onKeyDown en grupo, no durante busy), foco vuelve al boton, label/aria-labelledby, StatusBubble role alert/status; la tarjeta es hermana de la lista, no se desmonta al refrescar |

## Hallazgos
| ID | Sev | Archivo:linea | Detalle |
|---|---|---|---|
| H-01 | BAJA | src/application/use-cases/admin-suggestions-use-cases.ts:288-295 | `scope GROUPS` con `confirmPhrase` presente no se rechaza; el contrato 0.3.0 lo prohibe (`not: required confirmPhrase`). Mas laxo que el contrato; sin impacto de seguridad (no borra mas). Sugerencia: invalidShape('confirmPhrase no aplica con GROUPS') y un caso en la prueba |
| H-02 | BAJA | tests/unit/presentation/t3319-limpieza-sugerencias-ui-022.spec.ts | La UI de limpieza solo se prueba con markup estatico; no hay prueba conductual de Escape ni de retorno de foco (cumple por lectura) |
| H-03 | BAJA | src/presentation/web/components/SuggestionsScreen.tsx:4 y tests/e2e/sugerencias-022/sugerencias-portal.spec.ts:4 | Docblocks aun dicen `suggestions-1`; la version vigente es `suggestions-2` |
| H-04 | BAJA | src/presentation/admin/AiParametersPanel.tsx:55 y ai-parameters-view.ts:45 | Con `ai.embedding_model` sin fijar, el selector muestra preseleccionado el default, mientras la ayuda dice «Sin fijar, no se agrupan con IA». Puede inducir a creer que ya esta activo sin guardar |
| I-01 | INFO | scripts/compile-contracts.sh (2d012eb) | Registro de suggestions 0.2.0 y 0.3.0 en CONTRACT_FILES y FILES; `inherited` acepta codigos de documentos previos de la 022; comparacion de `securitySchemes` ignora `description`. Autorizado de forma implicita por Neo para compilar; no es CRIT |
| I-02 | INFO | tests persistence t3319 | PostgreSQL real no corrio (sin TEST_DATABASE_URL, 8 omitidas); el SQL PG se reviso solo por lectura. Cubrirlo en CI de PR |
| I-03 | INFO | generated/v44 openapi-types.ts:502 | El comentario generado aun dice `suggestions-1` (viene de 0.1.0, no se edita) |
| I-04 | INFO | E2E sugerencias | Ver abajo |

## Intermitencia del E2E de sugerencias (primera corrida «1 failed»)
No reproducible: 7/7 en 3 corridas consecutivas sobre base SQLite nueva cada una. El spec es serial y comparte estado; no depende de reloj (cupo por dia de Bogota, sin cruce de medianoche a las 17:3x). Causa mas probable: arranque en frio (Vite re-optimiza dependencias y recarga la pagina en la primera corrida tras cambios) y esperas con timeout por defecto de 5 s en el paso `page.reload()` + axe a 3 anchos. Riesgo de producto: ninguno (ruta de codigo de la app estable). Riesgo de CI: bajo; si reaparece, aislar con `--trace on` en el primer fallo y aumentar la espera tras reload en el test 6/7.

## Revalidacion
No requerida (sin CRIT/ALTA/MEDIA). Las BAJA no activan ronda (CLAUDE.md §7.3).
