# Decisiones pendientes de Neo — Feature 016 (Centro de Notificaciones Tipi)

Fecha: 2026-11-30 · Canal: Logos (turno neo) · Resolver en T2200 de `specs/016-centro-notificaciones-tipi/tasks.md`.
Estado del paquete: DRAFT 0.1.1 (contratos), 66 tareas `[ ]`, 21 con `[BLOQ:Q16-NN]`. `/mouse` PASS estructural (acta `.specify/memory/audits/mouse-016-estructural-2026-11-30.md`). Trazabilidad `--feature 016` en FALLA esperada (sin código).

Las recomendaciones son del Architect y de los dictámenes; la decisión es de Neo.

| ID | Tema | Recomendación | Alternativas | Bloquea |
|---|---|---|---|---|
| Q16-01 | Retención | A: purga si `created_at < now-60d` o `read_at < now-30d`; los ACTION_REQUIRED abiertos no se purgan | Plazo único; otro plazo | T2281, T2282 |
| Q16-02 | Mapeo de categorías | A | — | — |
| Q16-03 | Icono Tipi (SVG) | A: `<img alt="" aria-hidden>`, trazo negro, nombre accesible en el botón | A′: variante inline con trazo verde (modifica el activo) | T2270, T2271, T2273 |
| Q16-04 | Paginación | A: 10 por página, máximo 30 | — | — |
| Q16-05 | Qué es "pendiente" y "marcar todo" | C: pendiente = fuente abierta (columna `resolved_at`) | A: se apaga al abrir; B: marca todo | T2223, T2224, T2225, T2272, T2274 |
| Q16-06 | Preferencia apagada | A: no se emite | — | — |
| Q16-07 | Sondeo del contador | A con jitter, parada en 401, respeto de Retry-After, consulta de `document.hidden` | B: sin timer (mifune P7) | T2271, T2272, T2274 |
| Q16-08 | Contenido clínico en avisos | B: genérico, sin nombre ni dosis (rama) | A: nombre y dosis (el ejemplo del inbox solo se cumple con A) | T2231, T2233 |
| Q16-09 | Umbrales de avisos programados | A | — | — |
| Q16-10 | Etiqueta del enlace temporal | B: "Cuidador temporal" (D1 de 015) | A′: `care_link_id` + migración; A descartada | T2223, T2231, T2233 |
| Q16-11 | Navegación "Solicitudes" | A | — | — |
| Q16-12 | Destinatarios de rutina vencida | A | — | — |
| Q16-13 | Cadencia del barrido | B: cron `*/15` del mismo job (cambio Nivel 2 con /link) | A: diario, aviso con hasta 24 h de retraso | T2234, T2243, T2287 |
| Q16-14 | Regla de dictámenes en tasks.md (mifune P1) | A: retirar T2220 y T2280; reducir T2230 y T2240 | B: mantener las 4 actas repetidas | T2220, T2230, T2240, T2280 |
| Q16-15 | Migraciones (mifune P3) | A: una por motor (0047 SQLite, 0043 PG) | B: dos por motor (plan actual) | T2223, T2252, T2287 |
| Q16-16 | Actor de un aviso tras borrar su cuenta (lock L16-04) | B: `actor_user_id` con SET NULL y sin `actorLabel` | A: etiqueta genérica; C: aceptar hasta 60 días | T2223, T2231, T2281, T2283 |

## Cifras de partida que Neo firma en T2200
- Lecturas 120/min y mutaciones 60/min por usuario; 30/min de 404; limitador por instancia (efectivo ×2).
- Tope 500 notificaciones por destinatario (`NOTIFICATION_MAX_PER_RECIPIENT`).
- Ventana de emisión de 14 días (EDGE-029).
- Plazo de emisión best-effort de 2 s.
- Dígitos en texto: rechazo de ≥7 dígitos seguidos (tomado del criterio más estricto de lock; trinity pedía 9).

## Contradicciones resueltas por el Architect (revisar)
1. Tope absoluto de 60 días (rama) frente a no purgar ACTION_REQUIRED abiertos (lock): queda como Q16-01.
2. Lock L16-03 (`pet_id` obligatorio) frente a trinity H-16-09 (no titular sin `pet_id`): aviso de invitación genérico; disputas con ancla `disputas`.
3. Coalescencia de CARE con `count` (trinity H-16-04): no aplicada; ítem opcional de Q16-09.
4. 200/204 para aviso purgado (lock L16-11) frente a 404 byte-idéntico (trinity): se mantiene 404.
5. Índices de borrado (mifune P6) frente a rama H-16-07: se mantienen; T2226 decide con EXPLAIN.

## Pendiente menor (no bloquea)
- `notification-preferences.schema.json` sigue en 0.1.0 mientras el resto está en 0.1.1 (INFO-1 de mouse).
