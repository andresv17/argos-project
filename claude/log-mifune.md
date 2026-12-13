# Bitacora de /mifune

2026-11-15 Mifune: gate 003 emitido: 16 hallazgos (2 altos, 8 medios, 6 bajos) + lista no-recortar. Informe .specify/memory/audits/gate-mifune-003.md. Sin ediciones de specs ni commit.

2026-11-18 Mifune: revisa diseno 006 (plan, data-model, research, contracts) con filtro KISS; 13 hallazgos H-MIF-006-01..13 (1 alto, 4 medios, resto bajos/conservar).
2026-11-18 Mifune: principal H-01: status persistido obliga ganchos recomputeSceneStatus en casos de uso LOCKED 002/004/005; derivar en lectura. H-02/03 fold de scene_images y scene_attempts en home_scenes (EDGE-016 por comprobar).
2026-11-18 Mifune: H-04/05 (REGENERATE y 4 modos incrementales) contradicen REQ-015/D6-08: no se recomiendan. H-09: no anadir tope global ahora (condicion de activacion). Informe .specify/memory/audits/mifune-006-diseno.md; sin ediciones de specs ni commit.

2026-11-19 Mifune: T1002 gate KISS sobre 007 (plan ADR-007-01..06, tasks, spec). 17 hallazgos M7-01..M7-17 (alta: M7-01 maquina de estados, M7-02 error existente, M7-09 sin constante de opcion, M7-10 acotar D7-02 a 4 modulos). Acta .specify/memory/audits/mifune-007-kiss.md. Sin ediciones de specs/src, sin commit ni push. Conteo propuesto 49 -> 44.

2026-11-20 Mifune (008 KISS): revision de spec/plan/tasks 008 en 7614387.
- Hallazgos clave: registro con correo y vinculación por enlace son el mayor coste; D8-05=C (OIDC Core 3.1.3.7) evita jose; portal /admin sin modulo (flag en users + guard); cookie argos_oauth necesaria; callback 302 a validar en T1123; fake de correo en memoria, sin fake-SMTP.
- Acta: .specify/memory/audits/mifune-008-kiss.md. Sin commit, sin [x].

2026-11-23 Mifune (T1205 KISS 009): revision de plan.md 009 con spec y tasks (solo lectura). 10 hallazgos MIF-01..10 (2 alto, 4 medio, 4 bajo). Veredicto PASS CON CAMBIOS.
- Principales: MIF-01 tres mecanismos de cuota (ADR-01/16) -> una via; MIF-02 tres puertos para platform_parameters -> uno; MIF-04 enmienda 009-B de lista de modelos a app-config (pregunta a Neo).
- Acta .specify/memory/audits/mifune-009-kiss.md. Sin ediciones de spec/plan/tasks, sin [x], sin commit ni push.

2026-11-25 Mifune (T1504 KISS 011): revision de plan/spec/tasks 011 y acta D11 (solo lectura). Veredicto PASS CON CAMBIOS; 10 recortes MIF-011-01..10 (alta: MIF-011-04 retirar echo; media: auditoria sin migracion, #78 en columnas de users, album sin ruta nueva si D11-11 es por mascota, orden de migraciones).
- Conserva: tabla de delegados (sub desconocido antes del login), repos en 3 implementaciones, #72 solo texto, #74/#64 sin migracion.
- Acta .specify/memory/audits/mifune-011-T1504-kiss-2026-11-25.md. Preguntas a Neo: D11-11 global o por mascota; migraciones juntas (N2). Sin commit, sin [x], sin ediciones de specs.

2026-11-26 Mifune (Fase 0 Feature 012, filtro KISS previo): revision de plan (8 ADR, no 6), research, data-model y acta D12 en solo lectura. Veredicto PASS CON CAMBIOS.
- Principales podas: 9 tablas nuevas a 7 (una tabla owner_requests para aprobaciones y reclamaciones; sin version, sin idempotency_key, sin position); VIEW_ONLY/BASIC_LOG como concesion (sin fila = VIEW_ONLY); QR de version fija 6-M, PNG en cliente; aviso CHIP_CONFLICT como flag + banner, sin canal.
- Riesgo: la comprobacion de duplicado no debe filtrar chip_conflict (corrección P-06). Acta .specify/memory/audits/mifune-012-fase0-2026-11-26.md. Sin ediciones de specs, sin [x], sin commit ni push.

2026-11-28 Mifune (T1691 KISS sobre ENM-005-E, DRAFT 0.1.0, solo lectura): veredicto PASS CON CAMBIOS. Las 5 operaciones nuevas y la enmienda de revokeShareLink se mantienen (cada una cubre REQ-VET12-001..007); recortes R-01 quitar PET_WITHDRAWN (REQ-VET12-007 solo exige auditar la creacion; evita ampliar el CHECK de 005), R-02 quitar position (orden total REQ-PET-005), R-03 espejo PetsPreviewView -> SharedSummaryView + required petIds (el espejo es open-object y no valida nada), R-04 quitar ruta duplicada de revokeShareLink en OpenAPI, R-05 quitar bloque REVALIDATION del schema; R-06 opcional (ERR-VET12-PETS-EMPTY -> 404/422 estandar, requiere Neo).
- Ningun recorte cambia REQ-VET12-001..008 ni INV-VET12-001..004. N-01 (listado por hogar) y N-02 (listado por mascota) no se pueden quitar: caso de enlace huerfano con tope ocupado.
- Acta .specify/memory/audits/mifune-012-T1691-2026-11-28.md. Sin ediciones de contratos, sin [x], sin commit ni push.

2026-11-28 Mifune (T1691 ronda 2, KISS sobre ENM-005-E 0.2.0, solo lectura): veredicto PASS CON CAMBIOS. Aplicados R-01 (sin PET_WITHDRAWN), R-02 (sin position) y R-06 (decision Neo a). R-03 aplicado pero sobredisenado; R-04 NO aplicado (DELETE revokeShareLink repetida con operationId duplicado respecto de 005, ALTA); R-05 parcial (constante REVALIDATION sigue).
- Propuesta: K-01 borrar path duplicado; K-02 quitar REVALIDATION y prosa de AUDIT_EVENTS; K-03 stub TEMPORAL a objeto de referencia sin validar (conviene referencia, no esquema). K-04..K-07 BAJA (puerto/where, historial x4, maxItems 200, trazas inline).
- Acta .specify/memory/audits/mifune-012-T1691-r2-2026-11-28.md. Sin ediciones de contratos, sin [x], sin commit ni push.

2026-11-28 Mifune (T1691 r3, KISS delta sobre ENM-005-E DRAFT 0.2.1, solo lectura): veredicto PASS CON CAMBIOS, sin ALTA ni MEDIA bloqueante.
- Aplicados: K-01 (DELETE duplicada fuera), K-02 (REVALIDATION fuera, AUDIT_EVENTS sin rule), K-04 (sin where ni puerto), K-06 (sin maxItems 200). K-03 parcial (stub sin propiedades, pero description de ~900 caracteres duplica annex 10.3). K-05 y K-07 NO aplicados.
- Complejidad 0.2.1: §8.5 inventario con numeros de linea (no es norma, caduca) y §8.2.2 bandera con redundancias; la bandera en si se conserva (E-5). Recortes R3-01..R3-06 (MEDIA 1, BAJA 5). Ninguno toca REQ-VET12-001..008 ni INV-VET12-001..004.
- Acta .specify/memory/audits/mifune-012-T1691-r3-2026-11-28.md. Sin ediciones de contratos, sin [x], sin commit ni push.

2026-11-29 Mifune (T2101 [GOV] feature 015, solo lectura de src/tests/contratos): revision de sobreingenieria y deuda abierta. Informe claude/mifune-015-T2101-2026-11-29.md.
- Poda: S1 duplicado isSafeQrSvg/svgDataUri/svgToPngDataUrl en admin/promo-view.ts y web/emergency-view.ts (SIMPLIFICAR, prioridad alta); S2 svgBlob sin usos (ELIMINAR); S5 countPublicStats en el puerto de visitas (SIMPLIFICAR, diferir); S6 limitadores de ventana deslizante repetidos (SIMPLIFICAR, diferir a fase B con S-3).
- Deuda: consolidada. Bloqueante real: consulta de duplicados PG 0041 sin evidencia de ejecucion. Decision Neo abierta: S-3 (max_instance_count 1 o fase B). B-G3 resuelta por Neo (Escanéame).
- entorno-y-lecciones.md reescrito: 22 lineas (wc -l). Sin commit, sin push, sin ediciones de src/tests/contratos.

2026-11-30 Mifune (T2205 [ARCH] feature 016, solo lectura de plan.md, data-model.md, tasks.md y contratos; sin commit): dictamen anti-sobreingenieria en .specify/memory/audits/mifune-016-plan-2026-11-30.md.
- Podas R: P1 retirar dictamenes repetidos T2220/T2280 y reducir T2230/T2240; P2 fundir T2226 en T2221; P3 una migracion por motor (0048/0044 se funden, T2293 cierra los tres Issues en un PR); P4 un solo puerto de repositorio; P5 CHECK de type fuera de SQL.
- Decision Neo (D): P7 Q16-07 sin sondeo de 60 s. Opcionales O: P6 indices, P8 resumen fundido, P9/P10 fusion de archivos. Cero dependencias npm nuevas (@axe-core/playwright ya en devDependencies).
2026-11-30 Mifune (T2287 [GOV] feature 016, solo lectura de src/tests/package.json/terraform/logging.tf y actas; sin commit): hallazgos clasificados (podar ya / deuda / aceptado); podas no aplicadas.
- Podar ya (propuesta a /keymaker): `resolveNotificationsBySource` (notification-emitter.ts:124, envoltorio sin llamadores) y vestigio `lastLimitAction 'ACCEPT'` en HouseholdsPage.tsx (H-A-01); desexportar símbolos de uso interno. Podas P3, P4, P9, P10 del plan verificadas como aplicadas.
- Lecciones: 6 líneas añadidas a claude/entorno-y-lecciones.md (23 → 29 líneas, wc -l, 015 intacto). Deuda sin registro en disco: hallazgos BAJA de Bloques B-G (ver DETAILS de la respuesta).

2026-12-01 Mifune (T2392 [GOV] feature 017, solo lectura de src/tests/specs; sin [x], sin push): revision de sobreingenieria desde 3e011b0 (inicio A2) a HEAD (170 commits, 130 ficheros src/tests alterados).
- Hallazgo principal: `decideGenerationBlock` (src/domain/scene/scene-limits.ts:152) solo lo usan pruebas (t2403, t2445); la produccion ordena los bloqueos en scene-use-cases.ts (166/180/529), cubierta por t2404. Copia paralela, riesgo de deriva, no bloquea T2393.
- Duplicacion: copia del estado de pestanas para admin (admin-url-tab-state.ts, 206 l) con prueba de paridad t2322; y aritmetica civil copiada (care-history.ts) de care-view.ts, pese a domain/shared/date-utils.ts.
- Exports internos sin uso externo (~25) y alias `countrySelectLabelOf`. Entregable en claude/mifune-017-T2392-sobreingenieria-2026-12-01.md.
- Entregable escrito: claude/mifune-017-T2392-sobreingenieria-2026-12-01.md. Veredicto: ningun hallazgo bloquea T2393 (NO). Clasificados H-1..H-11 (ELIMINAR, SIMPLIFICAR, MANTENER) y 6 deudas propuestas; sin contratos LOCKED tocados.
- Correccion: REQ-UI-002 (specs/001 spec.md:206) no contiene la regla "sin Date" que cita care-view.ts; queda anotado en H-3. Sin ediciones de src/tests, sin [x], sin push.

2026-12-02 Mifune (T2504 gate Fase 0, feature 018; solo lectura de specs, vite.config.ts, verify-traceability.sh; sin [x], sin push):
- Hallazgo: verify-traceability.sh --feature 018 ya da CUMPLE (FEAT18/OWNED_018 ya existen); T2501 se reduce a la matriz de amenazas. Riesgo: IDs solo de proceso fallaran en SDD_STRICT_EVIDENCE=1 (T2591); fijar lista de exclusion en T2501.
- Podas M18-01..M18-18 (T2501, T2503, T2504, T2510, T2516, T2518-T2520, T2537, T2545, T2538, T2580-T2587, vite.config.ts). Ninguna reduce criterios de Neo (95 % ramas, pre-autorizaciones).
- Entregable: claude/mifune-018-fase0-2026-12-02.md. Veredicto APTO CON PODAS. Decision pendiente de Neo/Morpheus: ubicacion de /rama y /lock/mifune (tasks Fase 0 vs plan B5/B6/C).

2026-12-04 Mifune (filtro KISS de plan.md, feature 021; solo lectura, sin [x], sin APPROVED, sin codigo):
- Hallazgo: D2 ya tiene patron vigente (CO_OWNER_UNRESOLVED_RETENTION_DAYS=30 en feature-015-limits.ts; purga en maintenance-use-cases.ts:297). Propuesta: reusar ese patron, sin modulo ni lotes/presupuesto.
- Hallazgo: Q21-01 (aceptar residual), Q21-02 (sin cambios), Q21-03 (Compartir), Q21-06 (borrado duro) vacian los bloques D y E y los contratos household-invite-expiry y care-time-display.
- Entregable: lista priorizada de recortes entregada por SubagentHandback. Sin cambios en disco salvo esta bitacora.

2026-12-07 Mifune (T3206 [AUDIT] feature 022, filtro KISS sobre alcance y contratos; solo lectura de spec/plan/tasks/contracts README; sin [x], sin commit, sin push):
- Hallazgo principal: G (T3380..T3387) y contrato ai-assistant 0.2.0 siguen en el documento pese al diferimiento; quedan 2 contratos en el nucleo (ai-assistant 0.1.0, suggestions 0.1.0).
- Sobrediseno: 3 mecanismos para PENDING en F2 (T3332 barrido, boton Reclasificar, sincrona), 5 mecanismos de cuota (REQ-IAD22-011), 3 copias de terms.ts, cadenas de fusion F1. Propuestas H-01..H-13; decisiones para Neo en seccion 5.
- Entregable: claude/mifune-022-T3206-kiss.md. Sin cambios en specs ni src.

2026-12-07 Mifune (T3206 [AUDIT] feature 022, filtro KISS sobre alcance y contratos; solo lectura de spec/plan/tasks/contracts README; sin [x], sin commit, sin push):
- Hallazgo principal: G (T3380..T3387) y contrato ai-assistant 0.2.0 siguen listados como activos en tasks.md pese al diferimiento aprobado (1ae968d); quedan 2 contratos en el nucleo (ai-assistant 0.1.0, suggestions 0.1.0).
- Sobrediseno: 3 mecanismos para PENDING en F2 (T3332 barrido, boton Reclasificar, sincrona), 5 mecanismos de cuota (REQ-IAD22-011), 3 copias de terms.ts, cadenas de fusion F1. Propuestas H-01..H-13; decisiones para Neo en seccion 5.
- Entregable: claude/mifune-022-T3206-kiss.md. Sin cambios en specs ni src.

2026-12-10 Mifune (T3538 [AUDIT] feature 023, Bloque B, filtro de simplicidad; solo lectura de src/tests/specs; sin [x], sin commit, sin push):
- Hallazgo ALTA (no simplificar aun): contrato ai-assistant 0.5.0 (AssistantStatusDelta, openapi:39-45) usa dailyQuota/dailyRemaining planos, distinto de v44 quota.dailyLimit/remaining (src/generated/v44/api/openapi-types.ts:573-581); el tipo a mano (ai-assistant-use-cases.ts:33, :116; assistant-api.ts:16-18) se mantiene hasta que /architect lo aclare. Riesgo de compilar tal cual: tipo que no coincide con el runtime.
- Simplificar ahora (BAJA): monthOf duplicada (shared-assistant-use-cases.ts:53 y ai-assistant-use-cases.ts:80) y MONTH_NAMES (assistant-view.ts:81 vs date-calendar.ts:10). MEDIA: AssistantChat.tsx:477 recalcula monthlyRemaining en cliente con la regla de rechazo del servidor (ai-assistant-use-cases.ts:266-267) porque la respuesta no trae el mensual; propuesta: reconsultar /assistant/status.
- Diferir (BAJA): botones duplicados AiParametersPanel.tsx:35-40 vs SceneLimitsPanel.tsx:78-80; wrappers ParamGroup.tsx:8 vs LimitBlock SceneLimitsPanel.tsx:416; textos con rangos fijos ai-parameters-view.ts:45-47 (duplican ai-limits.ts:11-15); PARAMETER_KEYS hand-typed parameters-api.ts:8. INFO: SceneAllowancesPanel y bloque «Tu disponibilidad» en paralelo por spec (D23-09 A); usedInMonth en 3 adaptadores exigido por el puerto.

2026-12-11 Mifune (T3675 [AUDIT] feature 023, Bloque H carné digital, alcance 408bfd2..6384e96; solo lectura, sin [x], sin push, sin cambios de código):
- Decisión PDF: cumple (sin código PDF, package.json sin cambios en el rango, PNG en cliente según D23-13).
- Hallazgos: CRIT 0, ALTA 0, MEDIA 1 (M-1: dos carnés tras activar, uno con nota contradictoria), BAJA 9 (exports sin uso, tres copias base64→Blob, keys sin efecto, montaje ilegible, vista previa que parpadea, pruebas de montaje por regex), INFO 5.
- Entregable: claude/informe-mifune-T3675-bloque-h-2026-12-11.md. Veredicto APTO CON AJUSTES MENORES.

2026-12-11 Mifune (T3716 [AUDIT] feature 023, Bloque J Novedades, alcance efec0ee..2646ea2 + 301282a; solo lectura, sin [x], sin push, sin cambios de código):
- Veredicto APTO CON AJUSTES MENORES: 0 CRIT, 0 ALTA, 1 MEDIA (M-1 el servidor descarta el titular del cuerpo cuando hay catálogo; contrato no lo dice), 12 BAJA, 1 INFO-bloque.
- Recortes propuestos: eliminar NovedadesRoute.tsx (la página decide por sesión), borrar NOVEDADES_HEADLINE_MAX (muerta y duplicada), reutilizar NovedadesNoticeResult generado en el cliente admin, renombrar formatCivilDate de Novedades.
- Sin formulario público y sin dependencias nuevas (verificado). Entregable: claude/informe-mifune-T3716-bloque-j-2026-12-11.md.
