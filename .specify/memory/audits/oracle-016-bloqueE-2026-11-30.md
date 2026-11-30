# Acta de /oracle — Feature 016, Bloque E (GH #96): T2250..T2256, antes del cierre T2257

**Fecha**: 2026-11-30 · **Rama**: 016-centro-notificaciones-tipi · **HEAD**: 35c9f20 (cambios del Bloque E sin commit en disco) · **Modo**: solo lectura y compuertas (sin editar, sin commit, sin [x]).
**Veredicto: CUMPLE** (0 CRIT, 0 ALTA, 0 MEDIA, 2 BAJA, 3 INFO).

## Compuertas de etapa 1 (CLAUDE.md §7)
| Compuerta | Resultado |
|---|---|
| `npx tsc --noEmit` | rc 0 |
| vitest 4 suites T2251 | 56 verdes, 13 omitidas (PostgreSQL sin TEST_DATABASE_URL), 0 rojas |
| vitest t1831, t1821 + 4 suites de emisión 016 previas + preferencias | 10 archivos, 166 verdes, 58 omitidas (PG), 0 rojas |
| `verify-oracles.sh` | 805 archivos, 0 débiles: CUMPLE (el `toBeTruthy` de la línea ~94 ya es `toBe('andres')`) |
| `verify-traceability.sh --feature 016` | CUMPLE (115/115 IDs propios mapeados; pureza 0) |
No se ejecutó `test:gate`, suite completa, PostgreSQL ni el e2e (5/5 reportado, puertos 4001/6001, no repetido por instrucción).

## Verificación por punto
- (a) ACTION_REQUIRED: el puerto/tabla no tienen columna ni campo; `emitNotifications` no consulta ni omite esa categoría (`optedOut = false`); `PutNotificationPreferencesUseCase` lanza `ERR-PRE16-LOCKED-CATEGORY` antes de `putPreferences` (no persiste ni los otros cambios; tests API líneas 84-95); la UI es un `role="group"` con texto «Siempre activa», sin input, button ni `disabled`; el cliente omite `actionRequired` en el PUT. OK.
- (b) Fila ausente = todo activo: los tres repos devuelven `true/true/true` sin crear fila al leer; reactivar no rellena (test emisión líneas 85-93: 0 filas tras reactivar, 1 tras nueva emisión). Lectura dentro de la UoW (una por destinatario y emisión, sin caché entre emisiones) y reversión de UoW cubiertas (EDGE-016-009). OK.
- (c) Cambio rápido: el contenedor encola y envía en serie (una sola petición en vuelo). Cada PUT se construye sobre el último estado confirmado (`confirmed`), por lo que el estado final incluye todos los cambios y el último gana. En fallo: se vacía la cola, `confirmed` y `shown` vuelven al último confirmado, mensaje exacto de REQ-PRE16-004 (+ «Espera un momento…» solo en 429). Sin carrera: no hay `await` entre el fin del bucle y `running=false`. Desviación frente a D4 (un PUT por cambio en vez de uno fusionado): aceptada, resultado final y reversión correctos.
- (d) Textos exactos (etiquetas, descripciones, intro, «Siempre activa», mensajes, «Cargando tus ajustes…», «Reintentar») coinciden con el acta de /sati §3; descripciones sin `CARE_*`/`QR_*`/`RECORD_*`; `<p role="status" id="notificaciones-status">` siempre montado; casillas nativas con `label[for]`, `aria-describedby`, `min-h-12`, nunca `disabled`; `aria-busy` en fieldset; sin `<form>`/«Guardar»; sección entre Teléfono y Google, ancla `#notificaciones` (foco al h2 + `scrollIntoView` sin smooth, reenfoque único condicionado); sin listeners focus/visibilitychange/pageshow; `useMemo(() => apiProp ?? create…(), [apiProp])`. OK.
- (e) Rutas: GET en cubo READ, PUT en MUTATE, `consume` antes de `jsonBody` y de la validación (403 CSRF global -> 401 `onRequest` -> 429 -> 422). `onSend` fija `Cache-Control: private, no-store`; `nosniff` de la capa de seguridad; sin ETag; tests API 49-70 y 114-129 lo verifican (incluye 401, 429 y Retry-After). OK.
- (f) PostgreSQL: SQL revisado por lectura (`SMALLINT 0/1`, `ON CONFLICT (user_id) DO UPDATE`, `Number(...) === 1`), coherente con la migración 0043 (sin migración propia). NO verificado en ejecución: 13 pruebas omitidas, queda a CI.

## Hallazgos
- **H-016-E-1 (BAJA)**: el contenedor `NotificationPreferences` (cola serial, último gana, descarte de cola en fallo) no tiene prueba unitaria; las pruebas cubren `savePreferenceChange` y la vista pura, y el e2e cubre solo el caso lineal. La corrección se verificó por lectura. Sugerido como deuda (prueba de la cola con API simulada), sin ronda de auditoría (§7.3).
- **H-016-E-2 (BAJA)**: quickstart §E sigue sin ejecución manual en el log de T2255; el e2e T2256 cubre 320/1024/1280, 48 px, teclado y sin scroll horizontal. Neo decide si basta como evidencia al firmar.
- **INFO-1**: en `drain`, si el componente se desmonta (`alive=false`) `running` queda en true; inocuo porque el contenedor ya no existe.
- **INFO-2**: desviación D4 (PUT por cambio) aceptada por Morpheus; documentada arriba.
- **INFO-3**: 13 pruebas de PostgreSQL omitidas localmente; dependen de la corrida de CI (T2257/PR).

## Pendiente fuera de alcance del Oracle
T2257 y los `[x]` de T2250..T2257 son potestad de Neo (Nivel 2). `npm run test:gate` completo corresponde solo a la tarea `[GOV]` de cierre de la feature.
