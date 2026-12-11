# Backlog futuro de la Feature 023 (ideas fuera de alcance)

Archivo de ideas que Neo (Nivel 2) dejó FUERA de la 023. No son tareas ni compromisos: al abrirse como Issue futuro se numeran en su feature propia.

## BF-023-01 Resumen periódico de salud y vacunas por correo
- Origen: Issue #76 lo menciona como ejemplo de lista opcional («resumen periódico»); decisión de Neo del 2026-12-11 (D23-26, punto 4): **FUERA de 023**. En la 023 solo hay recordatorios puntuales (`VACCINE_DUE_SOON`, `DEWORMING_DUE_SOON`, `CARE_ROUTINE_OVERDUE`, `CARE_LINK_EXPIRING`; REQ-INV23-026).
- Idea: resumen semanal o mensual (por hogar o por mascota) como lista opt-in (`false` por defecto), con baja RFC 8058 reutilizando `email-subscriptions` (nuevo tema en el enum) y una tarea programada propia con tope.
- Dependencias previas: R4 de la 023 (listas, baja, supresión) y revisión de `/rama` por la agregación de datos de salud en un solo correo (INV-023-011 exigiría una excepción explícita de Neo).
- Estado: idea; pendiente de abrir como Issue de GitHub Projects por Neo (`/morpheus` no lo abre sin orden).

## BF-023-02 Correo por actividad de co-propietarios y del Tipi
- El tema `ACTIVITY` del canal de correo (mapa de D23-26 d) no tiene tipos con correo en 023 (sin interruptor visible); `RECORD_CREATED`, `ALBUM_PHOTO_ADDED`, `SCENE_CHANGED` e `INVITE_ACCEPTED` quedan solo in-app.
- Idea: habilitarlos con opt-in y agrupación (resumen) para no generar un correo por evento.

## BF-023-03 Invitación por correo a cuidador de usuario existente
- Hoy 016 no tiene tipo de ACTION_REQUIRED para invitar a un cuidador con cuenta (CARE_LINK es un enlace sin cuenta). En 023 no se envía correo por esa vía (decisión de Neo 270c).
- Idea: ampliar 016 con un tipo propio y su plantilla en `email-transactional`, con preferencia ACTION_REQUIRED.
