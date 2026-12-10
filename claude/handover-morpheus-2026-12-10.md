# Handover de Morpheus — 2026-12-10 (cierre de sesión, versión final)

## 1. Estado Git (verificado en disco al cierre)
- Rama `023-invitaciones-carne-novedades`, HEAD `5fb0eeb` (T3618 parcial), 110 commits por delante de `origin/main`. **Sin push.** Sin `.git/index.lock`.
- Sin versionar (no tocar sin orden de Neo): `.claude/settings.json`, `scripts/logos.py`, `.claude/hooks/logos-stop-guard.mjs`, `.claude/skills/superdesign/`, `FotosSugerencias/`, `claude/prototipos-023-auth/` (capturas y HTML de mi-cuenta-fecha y registro-sin-fecha).
- Árbol de código limpio (el trabajo viejo de T3603 se descartó por orden de Neo; respaldo del parche en el scratchpad de la sesión, NO reutilizar).
- `npm run test:gate`: **no ejecutado** (prohibido hasta las pruebas [HUM] de Neo). Versión sin bump (pendiente 1.4.0 antes del gate final).
- Logos: **OFF** (manual). Solo reanudar con «Morpheus: enciende la Logos».

## 2. Feature 023 — mapa de avance
- Bloques A (#169), B (#163) y C (#164): cerrados técnicamente, `/oracle` CUMPLE. T3579 `[x]` por Neo. Contratos firmados: auth-registration 0.4.0 y 0.5.0, ai-assistant 0.5.1, admin-parameters 1.14.0 y 1.15.0, admin-users 0.1.0/0.1.1/0.1.2, admin-governance 0.4.0/0.4.1, error-catalog 0.2.1/0.2.2/0.2.3.
- Bloque D (#165, Parámetros y Sugerencias): T3600, T3601, T3608, T3614, T3828 y T3829 `[x]` por Neo. Implementadas y validadas por `/oracle` + `/trinity`: T3615, T3616, T3617, T3619 (commits 94c62fd, ea51d7b, 0df2ccc, 69b8832; compilación v45 en 78b7f40). **T3618 PARCIAL** (5fb0eeb): estructura de seis tarjetas hecha, falta el estilo ADN Superdesign en `src/` y los rótulos campo por campo.
- Pendientes de Bloque D: T3607 (quitar «Bogotá» visible: ya hecho en c17b249 y 1ca906c, falta verificar cierre), T3610 (suites), T3611 (`/trinity`: hecho, con MEDIA abiertas), T3612 (`/oracle`: pendiente tras correcciones).

## 3. Decisiones pendientes de Neo (Nivel 2)
1. Reinicio de cuota de Escena (`scene-quota/reset`): hoy OPERATIONS en el servidor, contradice «solo SUPER_ADMIN». Recomendación: SUPER_ONLY con enmienda `admin-parameters` 1.15.1 DRAFT (firma de Neo), o aceptar la excepción por escrito.
2. Limitador de frecuencia en las tres rutas de reinicio (MEDIA-2 de trinity). Recomendación: hacerlo ahora (sin cambio de contrato).
3. T3618: filas del prototipo sin clave en el contrato («Escenas globales por período», «Consultas globales al mes», «Sugerencias globales al mes», «Sugerencias personales por mes/al día», «Escenas personales por período»): ¿rótulos variables según el período o claves nuevas (contrato)?
4. Texto del 429 global («de hoy») con período semana o mes: ¿cambiar? Es texto de contrato.
5. Aplicar el ADN de Superdesign (`claude/prototipos-023-parametros/ADN-superdesign.md`, `style-parametros.css`) a `src/presentation/admin/`: Neo preguntó por qué el portal «sigue igual». Estructura sí aplicada, estilo no. Confirmar y despachar `/keymaker` + revisión de `/sati` contra el prototipo.
6. Pendientes menores sin decisión: t2538 (password-reset 403, local), clasificación de BAJA, INFO de PITR (`/link` verifica retención real en Neon antes de abrir al público).

## 4. Reglas aprendidas de Neo en esta sesión (cumplir sin excepción)
- **No parafrasear sus listas.** Cuando Neo da nombres u organización, pasarlos LITERALES a `/sati` y a cualquier agente. Sati cambió rótulos porque yo resumí.
- **USD, nunca micro-USD** en lo visible (memoria `feedback-usd-en-ui.md`).
- **Sin notas** ni etiquetas «AJUSTABLE» bajo las filas del prototipo: todos los campos son ajustables.
- **Estética = ADN de Superdesign** (feature 019), no estilo propio de Sati.
- **Sin jerga** en las preguntas a Neo: lenguaje llano, decisiones numeradas y breves.
- **Fotos por defecto de Sugerencias** ya listas: `public/suggestions/` (header.jpeg; mara, mota, munchies, pancho) y `FotosSugerencias/`. Deben quedar como valores por defecto de cabecera y operadores.
- Zona unificada «Cabecera y operadores» en Sugerencias, con agregar y eliminar operador.
- Reinicio de cuota: solo SUPER_ADMIN, a todos los SUPER_ADMIN a la vez; usuarios siguen en Gestión de usuarios.
- Veterinario: 5/día y 10 de vida por enlace, ajustables; las rechazadas por fuera de tema cuentan.

## 5. Pendientes legales (abogado, sin cambio de texto por orden de Neo)
Minimización de fecha; traza 36 meses y reserva de username; entrenamiento Vertex (`privacy-content.ts:292`, `scene-notice.ts:53`); `ARBITER_AUDIT_RETENTION_DAYS` = 1095 d no citado; PITR Neon (6 h vs 14 d).

## 6. Orden de despertar
1. Leer este handover, `claude/registro-proceso-argos.md`, `claude/entorno-y-lecciones.md` y `claude/log-morpheus.md`.
2. `git status --short --branch` y `git log -5 --oneline`.
3. Pedir a Neo las decisiones 1 a 6 de la sección 3 (agrupadas, en lenguaje llano).
4. Con respuesta: `/keymaker` cierra T3618 (ADN en `src/`, rótulos), limitador y t2538; `/architect` enmienda `admin-parameters` 1.15.1 si Neo elige SUPER_ONLY; luego `/oracle` corto, `/trinity` T3611 y `/oracle` T3612.
5. Cerrado Bloque D: arrancar Bloque E (#160).
6. Antes del cierre de 023: [HUM] de Neo (A, B, C y D; migraciones PG 0060 y 0061 con `TEST_DATABASE_URL`; recorrido visual 320 y 1280 px), Playwright `pulido-017`, bump 1.4.0, **una sola** `npm run test:gate`, `Linked PR`, issues del Project #5 → Done, commit de `claude/entorno-y-lecciones.md`.
7. Integrar `origin/main` antes del PR.
