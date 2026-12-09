# Plan: Invitaciones por correo, carné, novedades y pulido (Feature 023)

**Estado**: `DRAFT` (propuesta de `/architect`, 2026-12-09). **Spec**: `spec.md` · **Tareas**: `tasks.md` · **Contratos**: `contracts/README.md` (todos `DRAFT`).

## Enfoque
Diez requerimientos de GitHub más un bug reportado por Neo (bloque K, sin GH), en once bloques independientes. Pila vigente (TypeScript, Hono, SQLite/PostgreSQL, React/Vite). **Sin dependencias nuevas** salvo el proveedor real de correo (D23-03): se elige **tras el veredicto de `/merovingian` (T3623)**, queda tras `EmailSenderPort` y hasta entonces solo existen adaptadores nulo y memoria. Decisiones D23-01..D23-18 aprobadas por Neo el 2026-12-09 (texto final en `spec.md`).

## Constitution Check
- Capas: reglas de cupo mensual, edad 18+, vencimiento de traza y retención viven en `domain`/`application` (puras y testeables); el correo es un adaptador tras `EmailSenderPort` en `infrastructure`; las rutas solo orquestan. Cumple `.specify/memory/constitution.md` (arquitectura limpia).
- SDD: los siete contratos 023 nacen `DRAFT` y solo Neo los pasa a `APPROVED`; `specs/001..022/contracts/**` y `src/generated/**` intocables hasta las firmas. Objetos de esquema cerrados (`additionalProperties: false`).
- Nivel 2: **0 dependencias nuevas**; el proveedor real de correo (D23-03) requiere el veredicto de `/merovingian` y la autorización de Neo; PDF del carné queda diferido por la misma razón (D23-13).
- Privacidad: fecha de nacimiento solo en cuenta viva y nunca en logs ni API pública (D23-04); traza de eliminados 36 meses sin correo ni fecha (D23-05); contacto del lector 45 días (D23-14); fotos hasta fin o revocación del enlace, o 90 días (D23-12); revisión de `/trinity` y `/rama` antes de dar por cerrado cada bloque afectado.
- Cero Dead UI, puertos aislados, sin `pkill`; límites en memoria ×2 documentados (S-3); cuotas y contadores del asistente en base de datos.

## Orden y dependencias
1. Gobierno (T3501..T3509): rama, soporte `--feature 023` del script, strategic gates, firma de Neo.
2. A Auth (#169) → fecha de nacimiento y correo, base de C.
3. B Cupo mensual (#163) → base de los resets de D.
4. C Gestión de usuarios (#164) → usa A (edad) y B/D (resets).
5. D Parámetros y Sugerencias (#165).
6. E Pulido (#160) (independiente; puede ir en paralelo a C/D por otro agente).
7. F Invitaciones por correo (#76) (depende de A: correo obligatorio y registro con `?invite=`).
8. G Contacto del lector (#141), H Carné (#103), I Foto cuidador (#112), J Novedades (#113): independientes entre sí.
9. K Caché de «Deja tu sugerencia» (sin GH, bug de Neo): solo cliente; reutiliza `swr-cache.ts` y `about-cache.ts`; coordinar con T3559 (E) para no duplicar la corrección del parpadeo.
10. Cierre: `test:gate` una vez, versión 1.4.0, PR, rotación de bitácoras.

## Datos (ver `data-model.md`)
Migraciones aditivas por motor (siguiente número libre a confirmar por `/keymaker`; PG desde `0057`, SQLite desde `0061` según la 022): `users.birth_date`, `user_existence_trace` (36 meses, con reserva del username),  `email_invitations`, `emergency_finder_contacts`, `care_action_photos`, claves `ai.owner.monthly_quota` y `email.*` en el catálogo, contador mensual del asistente en `ai_usage`.

## Estrategia de contratos
Siete contratos nuevos `DRAFT` (el bloque K y el vaciado masivo de D23-18 B no añaden contrato) (aditivos MINOR; ninguno edita archivos firmados). Se compilan hacia `src/generated/` con `compile-contracts.sh --feature 023` solo tras firma de Neo, por `/keymaker` (T de compilación en tasks).

## Seguridad y privacidad (auditorías)
`/trinity`: login dual y por correo, restablecimiento administrativo, endpoint público de contacto, foto por enlace temporal, token de invitación. `/rama`: fecha de nacimiento, correo obligatorio, trazabilidad de eliminados (36 meses y reserva del username), datos del lector (45 días), retención de fotos (fin de enlace o 90 días). `/lock`: casos límite de invitaciones y carné. `/mifune`: simplicidad de alcance. `/merovingian`: dependencias.

## Compuertas (CLAUDE.md §7)
Por bloque: `npx tsc --noEmit`, `vitest` dirigido, `bash scripts/verify-oracles.sh`, `bash scripts/verify-traceability.sh --feature 023` (requiere T3502). `npm run test:gate` solo en T3792. Cada tarea cierra primero con su **prueba local**.

## Estrategia de pruebas
- Unit/vitest dirigido por bloque (dominio puro: edad 18+, cupo mensual, traza y reserva del username, token de invitación, función pura del carné, versión de novedades, caché de sesión).
- Integración con SQLite y adaptadores nulo/memoria de correo; Playwright dirigido en puertos aislados (`E2E_API_PORT`, `E2E_WEB_PORT`) para registro, `/admin`, invitaciones, carné y foto; recorrido visual a 320 y 1280 px en el bloque E.
- Gates de etapa 1 por bloque (`npx tsc --noEmit`, `vitest` dirigido, `verify-oracles`, `verify-traceability --feature 023`); cierre estricto (`SDD_STRICT_EVIDENCE=1`) en T3791.
- `npm run test:gate` una sola vez (T3792). Paridad PG omitida sin `TEST_DATABASE_URL` no cuenta como verde local y se declara en cada gate con persistencia.

## Riesgos
- #76 es el más grande; D23-01 A lo acota.
- `verify-traceability.sh` hoy no reconoce 023 (T3502).
- Cambio de Términos (D23-06 A) fuerza re-aceptación: impacto operativo y legal.
- Límites en memoria ×2 con `max_instance_count = 2` (S-3): los nuevos limitadores (invitación, contacto, foto) heredan la salvedad; documentar en el cierre.
