# DEUDA-016-CONSOLIDADA — Hallazgos de Feature 016 sin archivo propio

Registrada: 2026-11-30 por /morpheus, a partir de las actas de /oracle de cada bloque y de la revisión de /mifune (T2287).
Estado: ABIERTA. No bloquea el cierre de 016 salvo lo marcado como BLOQUEANTE.
Ya tienen archivo propio: DEUDA-016-E2E-ENV-CI, DEUDA-016-F, DEUDA-016-NEGATIVOS-BLOQUE-D, DEUDA-016-PET-DEEP-LINK-TAB, DEUDA-014-CHIP-PERFIL-AXE, DEUDA-014-E2E-VISUAL.

## Bloque B (API y bandeja)
- H-B-01 (BAJA): un notificationId de más de 100 caracteres o con `%` inválido responde 404 antes de CSRF, sesión y cuota (el router lo rechaza antes de los ganchos). Sin fuga de datos. Ese 404 no lleva CSP ni Referrer-Policy.
- H-B-04 (BLOQUEANTE de cierre técnico, verificación pendiente de CI): paridad y EXPLAIN de PostgreSQL sin verificar en local (sin TEST_DATABASE_URL).

## Bloque C (emisión)
- MEDIA-1: resuelta por Caso A (sustitución de actorLabel movida a T2280/T2282). Pendiente solo confirmar que el texto de T2231 quedó corregido.
- BAJA-1: el barrido hace N+1 por ocurrencia dentro de la UoW de un lote. Medir en PostgreSQL antes del despliegue.
- BAJA-2: el cierre de disputa por vencimiento, moot o stale resuelve pendientes sin emitir DISPUTE_RESOLVED. Decisión de /architect (Q16-17, recomendación mantener).
- INFO-2: LIMIT 500 en los pasos 1 y 2 del barrido sin paginar.

## Bloque D (Actividad y Salud/QR)
- BAJA-3: el mapa de coalescencia de QR_SCANNED solo poda buckets pasados al llegar a 1000 fichas; con más fichas en un mismo bucket crece.
- BAJA-4: el dedupeKey de MEMBER_LEFT por titular lleva `now`, así que no es idempotente ante un reintento con otro reloj.

## Bloque E (preferencias)
- H-016-E-1: la cola serial de `NotificationPreferences` (último cambio gana, descarte en fallo) no tiene prueba unitaria del contenedor. (La deuda DEUDA-016-PREFS-UNIT-A11Y de la firma de Neo recoge también la pasada con lector de pantalla.)

## Bloque G (retención)
- BAJA-1: resuelta por Neo con el gancho de desasignación (commit 715cad2).
- BAJA-2: MEMBER_LEFT conserva el nombre de quien sale hasta la anonimización por borrado de cuenta. Aceptado por Neo (Q16-16 = B); aclaración opcional en la spec.

## Cierre (BLOQUEANTE para T2288 si no se verifica)
- Quickstart manual §D, §E, §F y §G sin ejecutar en navegador (cubiertos por e2e de T2245, T2256, T2277 y por integración en §G).
- PostgreSQL real sin verificar: se valida en CI con TEST_DATABASE_URL.
