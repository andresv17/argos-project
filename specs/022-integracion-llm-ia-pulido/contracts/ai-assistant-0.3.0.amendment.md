# Enmienda `ai-assistant` 0.3.0 — Bloque G, veterinario por enlace (T3380) — `APPROVED` (firmada por Neo 2026-12-08, T3381)
Aditiva MINOR sobre `ai-assistant` 0.1.0 y 0.2.0 (ambos `APPROVED`, intactos) y sobre `share-links` 3.6.0 de 005 (intacto salvo la excepción de verbo que se declara). Archivo: `openapi/ai-assistant-0.3.0.openapi.yaml`. Autor: `/architect`, 2026-12-08. **No compilado** (`/keymaker`, tras la firma). Admin: `openapi/admin-ai-vet-parameters.openapi.yaml` 1.11.0 `APPROVED` (`admin-ai-vet-parameters.amendment.md`).

## Decisiones literales de Neo (2026-12-08, canal Logos) aplicadas
1. **Cuota propia** `ai.vet.daily_quota` = **10/día**, por **hash del token** y por **IP** (D22-09, REQ-VET22-004), dos contadores independientes; NAT no eximida (`PN-11`).
2. **Interruptor independiente** `ai.vet.enabled`: apagado = sección oculta en la vista y **404 uniforme** en la API (REQ-VET22-003, D22-06 a).
3. **Revalidación de la autoridad del creador del enlace en cada pregunta** (INV-022-002, T3382): se reutiliza la resolución de 005 (REQ-VET-007/011, INV-005-007).
4. Versión **0.3.0** (0.2.0 se usó para el retiro de consentimiento).

## Operaciones (públicas, sin cookie ni CSRF, `security: []`)
- `POST /api/shared/{token}/assistant` (`askSharedAssistant`): cuerpo `{question ≤ 500, turns? ≤ 6}`; **sin `petId`** (el servidor resuelve el alcance del token); respuesta `{answer, refused, remainingQuota}` (misma forma que 0.1.0). Solo lectura; no persiste texto.
- `GET /api/shared/{token}/assistant/status` (`getSharedAssistantStatus`): 200 `{enabled:true, noticeVersion, quota{dailyLimit, remaining, resetsAt}, limits}` solo con token válido y función encendida; si no, 404 uniforme (la vista **oculta** la sección). Evita tocar `SharedSummaryView` de 005.

## Autorización y orden (sin oráculo de existencia)
Verbo/ruta → límite de tasa por IP de 005 → forma del cuerpo (422, igual para cualquier token) → `ai.vet.enabled` apagado (404) → **cuota por hash del texto del token e IP, antes de resolver y para cualquier token** (429 indistinguible entre válido sin cuota e inexistente, REQ-VET22-005) → resolución de 005 con autoridad vigente del creador (404) → guardia de dominio y proveedor (200 / 503). Reintegro de la unidad en rechazo de dominio y 503.

## Errores
Todo fallo de acceso/interruptor: `ERR-SHARE-NOT-FOUND` de 005 (instance `"/shared"`). **Aditivos `ERR-VET-*`**: `ERR-VET-QUOTA-EXCEEDED` (429, con `resetsAt`, sin `scope`, `Retry-After`) y `ERR-VET-UNAVAILABLE` (503, proveedor caído, tope global o corte USD, solo con token válido). Heredados: `ERR-SHARE-RATE-LIMITED`, `ERR-SCHEMA-VALIDATION-FAILED`, `ERR-AI-QUESTION-INVALID`. Sin `ERR-AI-CONSENT-REQUIRED` (sin cuenta).

## Enmienda declarada a 005
La regla «verbo distinto de GET = 404 uniforme» de `REQ-VET-006/007` se mantiene en todas las rutas `/shared/*` **salvo** `POST /shared/{token}/assistant`. Cabeceras de 005 en toda respuesta; los registros usan la plantilla, nunca el token.

## Tope global y costo
Las consultas del veterinario cuentan en `ai.global_daily_cap` y `ai.monthly_usd_cap` compartidos (REQ-IAD22-011); la cuota por token/IP las acota. `ai.owner.enabled` no gobierna esta ruta (INV-022-005).

## Qué pide Neo en T3381 (Nivel 2)
1. Aprobar `DRAFT` → `APPROVED` de `ai-assistant` 0.3.0 y de admin 1.11.0 (`ai.vet.*`).
2. Confirmar **sin registro de consentimiento** en el flujo anónimo: el aviso de proveedor se muestra en la vista y el POST no lleva `noticeVersion` (derivada h).
3. Confirmar que el status 404 oculta la sección y que el POST exento de CSRF es aceptable (sin autoridad ambiental).
4. Confirmar los dos códigos `ERR-VET-*` aditivos (429 sin `scope`; 503 unificado para proveedor/tope global/USD).
5. Confirmar defecto de `ai.vet.enabled = false` (nace apagado) y `ai.vet.daily_quota` 10 (rango 1..1000).
