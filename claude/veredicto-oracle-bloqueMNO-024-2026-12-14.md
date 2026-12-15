# Veredicto /oracle — Bloques M (T4136 web), N (T4152/T4153/T4154), O (T4173, T4174 parcial) y vocabulario Manada — Feature 024 — 2026-12-14
Commits: f92df4e, 7194efc, be4b920, b327426, 63dc51b, 4f7c3b1, 3ea0917 (rama 024-pulido-ux-gestion-admin, HEAD 4f7c3b1). Solo lectura; sin push, PR, test:gate, `[x]` ni edición de código, contratos o specs.

## Compuertas etapa 1
- `npx tsc --noEmit`: exit 0, cero errores.
- vitest dirigido (18 archivos, 183 pruebas): 182 verdes, 1 roja (t1846, ver ALTA-1). Aparte: t1810 (legal), t1220 (account-deletion-google), t2651 (fixtures legal-013) y t3262: 4 archivos, 48 pruebas verdes.
- `bash scripts/verify-oracles.sh`: CUMPLE (1309 archivos, 0 oráculos débiles).
- `bash scripts/verify-traceability.sh --feature 024`: **CUMPLE** (144/144 IDs propios mapeados en tasks.md; pureza 0 violaciones). NO falla, contra lo esperado: REQ-UXC24-011 y EDGE-024-039 ya figuran mapeados (el architect ya lo hizo o la regla los cubre). Sin acción.

## Veredicto por bloque
| Bloque | Veredicto |
|---|---|
| M (T4136 parte web, f92df4e) | PASS CON CONDICIONES (ALTA-1 oráculo t1846 rojo; BAJA-1, BAJA-2) |
| N (T4152, T4153, T4154) | PASS (BAJA-3) |
| O (T4173) | PASS |
| O (T4174 parcial) | PASS CON CONDICIONES (MEDIA-1, BAJA-4); parcial confirmado, sin pérdida de datos |
| 3ea0917 (Manada, sin hint de novedades) | PASS (BAJA-5, INFO) |

## Hallazgos por severidad
Conteo: CRIT 0, ALTA 1, MEDIA 1, BAJA 5, INFO 3.

**ALTA-1 — Oráculo desactualizado, `t1846` rojo.** `tests/integration/t1846-rutas-admin-por-rol-013.spec.ts:122` espera 80 operaciones; el registro tiene 81 por `GET /api/admin/stats/usage` (`src/infrastructure/http/admin-role-registry.ts:119`, añadida por a88cea2, parte servidor de T4136, no por los commits auditados). La parte web de T4136 y T4138 cierran el bloque sin ajustarla. Acción para `/keymaker`: subir a 81, sumar la entrada 024 L al texto del `it` y verificar la matriz de roles (SUPPORT = 403 en esa ruta). Es un fallo de código de prueba, no de producto; bloquea un gate verde de etapa 1 hasta corregirse.

**MEDIA-1 — T4174: el legado puede faltar en producción sin aviso (`email-lists-config.ts:~83-95`, `invite-hmac-config.ts:~46-55`, `invite-email-enc-config.ts:~79`).** Con maestra y sin la variable legada, `_PREV` queda `null` (los tests lo fijan como comportamiento esperado). Si en el despliegue alguien omite los secretos legados antes de la purga más larga (36 meses, acta Trinity INFO-2), se pierden: direcciones suprimidas (EDGE-024-018), hashes de invitaciones/teléfono y correos cifrados pendientes. El código lo permite en silencio. Recomendación: `console.warn` de arranque nombrando solo la variable cuando falte un legado con maestra en producción, o exigirlos mientras T4175 no los retire. No cambia contratos. Se acepta a nivel de `/oracle` como condición, decisión final de Neo/`/trinity`.

**BAJA-1 — Tabla y comentario inconsistentes (M).** `admin-sections.ts:29` y `usage-stats-view.ts` (cabecera) dicen que SUPPORT por URL ve el aviso 403, pero `ActiveSection` devuelve `null` si `!canSeeParameters` y la permitida de `?tab=` excluye la pestaña (redirige). El aviso solo sale si el servidor responde 403 (rol cambiado en sesión). Comportamiento seguro; corregir comentario o el prototipo (punto h).
**BAJA-2 — Cobertura de la vista (M).** `t4136-estadisticas-web-024.spec.ts` prueba la lógica pura y el markup de totales y detalle; no cubre el mapeo de estados HTTP de `fetchUsageStats` (401/404, 403, 422, 429, forma inesperada) ni los estados `loading/forbidden/invalid/error` del panel (`UsageStatsPanel.tsx:172`). Lo cubrirá T4138; sin él hay una brecha en SC-024-012.
**BAJA-3 — T4154 (N).** Las pruebas de la tarjeta usan `renderToStaticMarkup` y funciones puras: demuestran el cálculo y que «Cancelar» nace deshabilitado, pero no la reacción al teclear (no hay jsdom). Aceptable por regla del repo; la prueba manual `[HUM]` de «editar sin guardar» sigue pendiente. Además el campo de correos nace en 0 por diseño explícito (no hay clave de tope), y se declara en la vista.
**BAJA-4 — T4174.** `email-lists-config.ts` (`loadDerived`) no comprueba que la versión del secreto legado de baja/supresión (1..9999) no coincida con la etiquetada (1001..9999), a diferencia de `invite-hmac-config.ts` e `invite-email-enc-config.ts`. Colisión solo si alguien fijó versión legada ≥ 1001; improbable, pero la regla debería ser uniforme. Test `t4173` «errores nombran solo la variable» usa `'corto '` (con espacio) como valor negado: oráculo débil en ese caso concreto.
**BAJA-5 — Vocabulario.** `usage-stats-view.ts:34` `HOUSEHOLDS_CREATED: 'Hogares creados'` (prototipo aprobado anterior a la orden R-ORD24). El término del grupo en la UI es «Manada»; el barrido t3241 solo vigila «Tipi», no «hogar». Pedir a `/sati` o Neo si la fila pasa a `${HP.p} creadas`. Otros «hogar» de la UI son uso genérico (foto del hogar), no el grupo.
**INFO-1** `master-key.ts`: `k` acepta 1..999 (Trinity pedía 1..9999); es más estricto, necesario para la etiqueta `maestra*1000+k` ≤ 9999. Documentado en la cabecera.
**INFO-2** Con `NODE_ENV=production` o correo conectado el arranque ya exige `ARGOS_MASTER_KEY` (`server.ts`): el despliegue depende de T4172/T4175 (Neo); `tasks.md` T4207 ya lo declara.
**INFO-3** t3241: lista blanca amplia (`/de Tipi/`, `/(en|En) Tipi/`, `/Tipi (…)/`); revisado cada «Tipi» literal que queda en `src/presentation`: todos son marca/operador, ninguno es el grupo.

## (1) Cumplimiento de tasks.md
- **T4136 web:** entrada «Estadísticas» solo para SUPER_ADMIN/OPERATOR (`canSeeParameters`), cliente con forma validada y sin campos fuera del contrato, rango ≤366 días, defecto 30 días (Bogotá), detalle ≤31 filas, sin SUPPORT, sin datos personales. Cumple REQ-EST24-004/INV-024-003; ver ALTA-1 y BAJA-1/2.
- **T4152:** clave `email.cost_micro_usd_per_email` (INTEGER, defecto 0, rango 0..1 000 000, `writable`), 53 claves, fila en USD, sin la palabra «micro» en pantalla; oráculos de conteo actualizados con compensación de offsets (verificado). El catálogo es contrato de rama; la excepción «sin contrato nuevo» está en `specs/024/contracts/README.md:7`.
- **T4153:** constante `TOKENS_ENTRADA_MEDIOS = 3125` documentada (no clave), rango de N 1..100 000 defecto 100, `×30` del cupo veterinario, tope de correos como entrada explícita. Pruebas con valor fijo (no tautológicas).
- **T4154:** tarjeta con vista previa sin guardar, «Cancelar cambios», USD, rótulo «Sin tarifa» y total incompleto; la séptima tarjeta contraída consta en t3618 (6 → 7). Ver BAJA-3.
- **T4173:** cumple. **T4174:** parcial correcto.

## (2) T4174 parcial: sin pérdida de datos
`derivedKeyring`/`deriveSecret` solo se usan en `invite-email-enc-config.ts`, `email-lists-config.ts` (unsubscribe, suppression), `emergency-config.ts` (phone), `invite-hmac-config.ts` (invite) y el ticket (`server.ts:242`). **audit (`auditHmacSecret`), share-ip (`shareSecret`) y scene-quota siguen con su secreto legado**, intactos en `server.ts`. Verificado el legado como `_PREV`: tokens de baja (`verifyUnsubscribeToken` con previa), supresión (`RepositoryEmailSuppression` consulta `previousSuppressionKey`, cableado en `server.ts:290`), invitaciones (`matchesEmailHash` y `findActiveDuplicate` equivalen a `IN (h_nueva,h_prev)`; `retireOtherKeyVersions(…, keepVersion)` conserva la `_PREV` en memoria, SQLite y Postgres), cifrado (doble lectura por versión, `stale: true`), teléfono (`phoneHmacKeyPrevious`, reescritura gradual sin contar cambio de teléfono), ticket (14 días, firma derivada + legada). Las pruebas `t4174` lo demuestran en memoria y SQLite; la rama Postgres del retiro tiene el mismo SQL pero no se ejecuta aquí (sin `TEST_DATABASE_URL`: no cuenta como verde local).

## (3) Acta Trinity C1..C8 y MEDIA-2 en `master-key.ts`
C1 enum cerrado de 9 con `registration-ticket` (tipo y chequeo en ejecución): cumple. C2 base64url canónico de 32 bytes, rechaza texto, base64 estándar, relleno, bits sobrantes y la clave de desarrollo en estricto: cumple. C3 `info = argos|v1|<propósito>|k<N>`, versión de maestra fuera de `info`: cumple (ver INFO-1). C4 etiqueta `maestra*1000+k` aplicada a la versión de cada dato nuevo: cumple. C5 salt único `HKDF_SALT` documentado; el ticket nuevo usa el salt unificado y el legado conserva el suyo solo para verificar: cumple. C6 `_PREV`/`IN (h_nueva,h_prev)`: cumple para los seis consumidores migrados; pendiente (parcial) para audit, share-ip y scene-quota. C7 falla cerrada sin retorno a legados y maestra de desarrollo rechazada en producción: cumple, con prueba. C8 RFC 5869 vector 1 más referencia HMAC manual, unicidad por pares, transición `_PREV`, arranque abortado: cumple; «rechazo de clave de otro propósito» queda para T4176. **MEDIA-2 resuelta**: las validaciones pasan de «secretos de entorno distintos» a «propósitos derivados distintos»; el comportamiento sin maestra se conserva.

## (4)-(6) Manada, hint, legal
- 3ea0917: `terms.ts` (web, admin y servidor) vuelve a Manada/Manadas con concordancia femenina (`una`, `de la`, `toda la`); «Tipi» solo como marca. `privacy-content.ts` y `terms-content.ts` **no se editaron** en ninguno de los siete commits; la diferencia de `tests/fixtures/legal-013/*-baseline.html` es exclusivamente la sustitución de `HP.*` (privacy: 13 reemplazos «del Tipi/un Tipi/el Tipi/Tipi» → «de la/una/la Manada»; terms: 3, «Tipis/un Tipi/del Tipi» → «Manadas/una/de la Manada»), verificada con diff por palabras; los textos fuente no cambian. t3241 amplía solo usos de marca, sin ocultar el grupo.
- `NEWSLETTER_CHECKBOX_HINT` eliminado; no queda referencia en `src` ni `tests` salvo la prueba negativa; el `<input>` no emite `aria-describedby` ni `…-hint`; con error conserva `aria-describedby="x-error"`. REQ-UXC24-011 y EDGE-024-039 cubiertos por t3764.
- Sin cambios en contratos APPROVED, `src/generated`, `legal/**` ni `privacy-content.ts`/`terms-content.ts` (`git diff` vacío en el rango).

## Límites
No se ejecutó `test:gate`, no se tocó `[x]`, no hay push. `src/presentation/web/content/legal/*` y contratos intactos.
