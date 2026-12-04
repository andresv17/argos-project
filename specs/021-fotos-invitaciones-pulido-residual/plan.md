# Implementation Plan: Fotos guardadas, invitaciones y pulido residual (Feature 021)

**Estado**: `LOCKED` (firmado por Neo, Nivel 2, T2915, 2026-12-04) · **Spec**: `spec.md` · **Tasks**: `tasks.md` · **Input**: `claude/inbox-feature-021.md` (GH: pendiente de Neo; #137, #138, #139, #147..#150 fuera: D-F)

## Resumen técnico
Feature pequeña y de riesgo operativo, no de interfaz. **0 contratos nuevos** (D-E 5). Cambios acotados:
1. **D1** (cliente): quitar el rótulo «hora de Bogotá» en `CarePanel.tsx`, `CareLinkPublic.tsx` y helpers (`TIMEZONE_INLINE`, `conflictText`, `nextRoutineText`); actualizar `t1656` y `t1931` y añadir una spec de ausencia. Sin tocar payloads ni el cálculo del día.
2. **D2** (servidor, mantenimiento): barrido de caducidad a 30 d de las filas `INVITED` de canal `EMAIL` (con o sin cuenta resuelta, D-A); reutiliza `CO_OWNER_UNRESOLVED_RETENTION_DAYS`; discriminador explícito `inviteChannel` con una migración aditiva por motor.
3. **D3** (operación): diagnóstico `gsutil ls` con `GCP_DEPLOY_SA` tras el PASS de `/mouse`, clasificación `FORBIDDEN|OTRO` en `scripts/sanitize-stored-images.ts`, IAM mínimo a nivel de bucket, dry-run en CI, acta y, solo con acta de Neo, el `apply` sin respaldo.
4. **Notas de cierre** (Q-B1/Q-B2 y Q-B3/Q-B4): documentales, sin código.
5. **Deudas BAJA**: `wcag.spec.ts:132`, 44 px y `householdAlertsText`.

## Constitution Check
- Capas (INV-ARCH): el barrido vive en `application` (caso de uso) con puertos de repositorio; el script de migración es adaptador (`scripts/`).
- SDD: sin contratos nuevos; estado de los documentos lo fija solo Neo.
- Nivel 2: **0 dependencias nuevas**; cualquier cambio de IAM/Terraform o migración PG que no sea aditiva se escala a Neo.
- Cero Dead UI; sin `api = create*Api()` por defecto en props; puertos aislados; sin `pkill`; barridos con `bash -c`.
- Límites en memoria ×2 (S-3): el barrido es por base de datos, no por proceso.

## Decisiones de arquitectura (AD-21-NN)
- **AD-21-01 D3 es compuerta**: orden diagnóstico (T2950, tras PASS de `/mouse`) → causa (T2951) → remedio IAM aprobado por Neo (T2952) → pruebas rojas e implementación del clasificador (T2953/T2954) → gate (T2955) → dry-run CI en 0 errores (T2957) → acta de autorización (T2958) → `apply` + reversión del rol (T2959) → revisión (T2960) → acta final (T2961). Ninguna tarea de `apply` antes de T2950.
- **AD-21-02 Solo lectura primero**: el diagnóstico no escribe nada; si `gsutil` no está disponible para la identidad de despliegue, se usa un job de CI de solo lectura bajo WIF aprobado por Neo.
- **AD-21-03 Causas sin detalle**: el script clasifica el error del proveedor solo en `FORBIDDEN` u `OTRO`, sin imprimir mensaje, ruta ni nombre de objeto.
- **AD-21-04 D2 = borrado duro** (Q21-06): no cambia `STATE-HOUSE-MEMBERSHIP-001` (004). Sin estado `EXPIRED`, sin rama B.
- **AD-21-05 Q-B1 como nota**: el saneo de `PutAvatarUseCase` ya existe; el inventario va a la nota N-21-01 y no hay código (residual Q21-01 aceptado).
- **AD-21-06 D1 solo texto**: el cálculo del día civil permanece; los helpers conservan su zona interna (`America/Bogota`) sin rotularla.
- **AD-21-07 Cero contratos**: el acta de migración es Markdown; `verify-traceability --feature 021` opera sin `contracts/` (precedente 018: opcional, sin catálogo propio). `compile-contracts.sh` no se toca.
- **AD-21-08 Discriminador de origen**: `inviteChannel` (`EMAIL`|`USERNAME`) explícito en el registro y en una columna aditiva (`invite_channel`, `NOT NULL DEFAULT 'USERNAME'`, `CHECK`), con relleno único de las filas `por correo …` existentes. La etiqueta de texto deja de ser criterio de lógica. Es la **única** migración de la feature (la fecha `created_at` ya existe).
- **AD-21-09 IAM mínimo (D-B)**: `roles/storage.objectViewer` en el bucket para el dry-run; `roles/storage.objectUser` temporal en el bucket solo para el `apply` (necesita crear, actualizar y borrar objetos), revertido en la misma ventana y verificado; sin llaves JSON; ningún binding de proyecto; comprobar que el WIF cubre el workflow «Sanear fotos guardadas».
- **AD-21-10 `apply` sin respaldo y reanudable (D-C)**: sin copia de originales (aceptado por Neo y firmado en el acta); orden de escritura según F-21-07; cada imagen es una unidad; relanzar o `--scope`/`--after` converge; el segundo dry-run da `a_sanear = 0`.
- **AD-21-11 Un gate por bloque**: cada bloque con código cierra con una sola tarea que reúne prueba local y compuertas de etapa 1; los bloques D y E son documentales y no llevan gate.

## Riesgos y mitigaciones
| Riesgo | Mitigación |
|---|---|
| `apply` irreversible sobre fotos reales (sin respaldo) | INV-021-001, `IRREVERSIBLE` + acta con aceptación escrita, dry-run en 0 errores, `/rama` y `/trinity` antes y después |
| IAM insuficiente (65 errores) | T2950/T2951 antes de nada; remedio mínimo y reversible solo con Neo |
| Barrido D2 como oráculo correo→cuenta | D-A: ambas filas desaparecen a la misma edad; EDGE-021-001/002; `/trinity` T2913/T2938 |
| Notificación de una invitación con cuenta resuelta apunta a una fila borrada | EDGE-021-002 con prueba; revisión de `/rama` en T2938 |
| Paridad PG omitida sin `TEST_DATABASE_URL` | no cuenta como verde local; se declara en el gate del bloque B |
| Migración aditiva `invite_channel` | consulta previa en producción (T2930), relleno único, `/rama` T2912; si no fuera aditiva, escalar a Neo |
| Alcance GH sin Issues | sin etiquetas inventadas; #137..#150 fuera por D-F |

## Compuertas y strategic gates
Un gate por bloque con código (prueba local + etapa 1: tsc, vitest dirigido, verify-oracles, `verify-traceability --feature 021`); `test:gate` solo en T3001. `/mouse` una re-validación (T2911), `/rama` (T2912; T2938, T2960), `/trinity` (T2913; T2938, T2960), `/mifune` ya emitido (T2914).

---

# DELTA 021-bis — Plan de los 7 Issues de GitHub Project #5 (pendiente de firma de Neo)

**Estado del delta**: `DRAFT — pendiente de firma de Neo` (T3005). Lo anterior de este plan (`LOCKED`) no cambia. Origen: `claude/inbox-feature-021.md` (directiva de Neo del 2026-12-04: «mantener todo»; D-F superada para #137, #138, #139, #147, #148, #149, #150). Spec: delta de `spec.md` (DD-21-01..13, REQ-UXM21/PER21/ADM21/PRF21/REG21/CIC21/BUG21). Tareas: T3005..T3089.

## Resumen técnico del delta
| Bloque | Issue | Cambio | Capas |
|---|---|---|---|
| J | [GH:#147] | Limpiar el título autogenerado al salir de `SYMPTOM` | presentación (`RecordForm.tsx`, `symptoms.ts`) |
| M | [GH:#150] | Umbrales de cobertura por entorno | tooling (`vite.config.ts`) |
| G | [GH:#137] | Catálogo único de mensajes con 4 variantes cerradas | presentación compartida (web y `/admin`) |
| I | [GH:#139] | Tooltip `person_id`, avatar/rol propio, notificaciones admin, estado vacío único | `src/presentation/admin/` + endpoints admin existentes |
| K | [GH:#148] | Estado vacío, botón verde acento, tooltips, ubicación en otros Tipis, nota de proporción | presentación (`PetsPage`, `PetsRailAddButton`, `PetForm`) |
| H | [GH:#138] | Caché SWR en memoria, paralelización, skeletons, aviso de espera, «Acerca de» SPA | presentación (módulo de caché, router cliente) |
| L | [GH:#149] | Casilla de T&C en servidor y UI + medidor de contraseña | dominio/aplicación/repos/API + presentación + contrato DRAFT |

## Decisiones de arquitectura del delta (AD-21-12..21)
- **AD-21-12 Catálogo de mensajes (G)**: un módulo de presentación compartido, 4 variantes cerradas (`error`, `guide`, `success`, `warning`), tokens por variante y roles ARIA fijos; sin props visuales libres; guard de regresión. No se tocan textos.
- **AD-21-13 Caché SWR (H)**: módulo de memoria del proceso del navegador (sin storage), clave `(userId, recurso)`, `generation` incrementada al cerrar sesión/cambiar de cuenta para descartar respuestas en vuelo; invalidación por mutación; solo lecturas de pestañas visitadas; excluye `/admin` y enlaces de cuidador. Sin dependencias nuevas (no TanStack Query).
- **AD-21-14 Aviso de espera (H)**: temporizador de 4 s sobre la petición en vuelo, `role="status"`, sin texto de nivel gratuito; transiciones condicionadas a `prefers-reduced-motion`.
- **AD-21-15 «Acerca de» SPA (H)**: ruta cliente dentro del layout con cabecera persistente; el contenido y el contrato `about` no cambian.
- **AD-21-16 `/admin` aislado (I)**: el avatar sale de datos de la sesión admin ya disponibles (nombre, rol); las notificaciones se derivan de endpoints `/api/admin/*` existentes; reutiliza solo componentes **visuales** del portal web, nunca su cliente de API. Si hace falta un endpoint nuevo: escalar a Neo con contrato DRAFT.
- **AD-21-17 T&C (L)**: `termsAccepted` se valida antes de la existencia (uniformidad, como 010); `terms_accepted_at` y `terms_version` se guardan en el registro de usuario con una migración aditiva por motor; versión tomada de `legal-documents.ts` por el servidor; el contrato `terms-acceptance` es DRAFT y precede al código (T3069 antes de T3070).
- **AD-21-18 Medidor (L)**: función pura en cliente que espeja `password-policy.ts`; sin llamada de red.
- **AD-21-19 Ubicación en otros Tipis (K)**: diagnóstico primero; se reutiliza el control de permisos existente; el campo no viaja sin permiso.
- **AD-21-20 Proporción de foto (K)**: sin cambio de código; nota N-21-03 y decisión de Neo.
- **AD-21-21 Cobertura (M)**: umbral calculado desde `process.env.GITHUB_ACTIONS`; la dispensa de Neo precede al cambio; la constitución no se edita.

## Constitution Check del delta
- Capas: la validación de T&C vive en `application`; el medidor y la caché son presentación pura; ningún cambio de dominio salvo el dato de aceptación.
- Nivel 2: **0 dependencias nuevas**; 1 contrato DRAFT que firma Neo; migración aditiva (si no lo fuera, escalar); cambio de umbral de CI con dispensa de Neo.
- Cero Dead UI; sin `api = create*Api()` por defecto en props; puertos aislados; sin `pkill`.
- Límites en memoria ×2: la caché del cliente no es compartida; el servidor no añade limitadores nuevos.

## Riesgos y mitigaciones del delta
| Riesgo | Mitigación |
|---|---|
| Caché sirve datos de otra cuenta | clave por usuario, `generation`, vaciado en logout/cambio de cuenta, prueba EDGE-021-017, `/trinity` T3034 |
| Notificaciones admin cruzan sesión web | solo `/api/admin/*`, prueba EDGE-021-018, `/seraph` T3045 |
| T&C como oráculo de existencia o rodeo por Google | validar antes de existencia en ambas vías, EDGE-021-015/016, `/trinity`+`/seraph` T3078 |
| Migración de T&C no aditiva | solo columnas NULL; consulta previa; escalar a Neo si no |
| Migración masiva de mensajes cambia textos | inventario previo, textos sin cambio, guard de regresión |
| Ubicación filtra a roles sin permiso | diagnóstico T3059 y EDGE-021-021 |
| Umbral CI 92 sin respaldo normativo | dispensa soberana de Neo T3081 antes del cambio |
| Colisión con trabajo D3/fotos | los bloques del delta no tocan fotos guardadas ni T2959 |

## Compuertas y strategic gates del delta
Un gate por bloque con código (prueba local + etapa 1); `test:gate` solo en T3001. `/mouse` una re-validación (T3007); `/trinity` y `/rama` (T3008, T3068, T3078 y T3034/T3045); `/seraph` (T3045, T3078); `/sati` (prototipos y WCAG de G, H, K); `/link` (T3085). Sin rondas por hallazgos BAJA/INFO.
