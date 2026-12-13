# Feature 025 — Portal Fundaciones: carpeta de trabajo aislada

**Estado:** solo consulta. No hay código, specs, contratos ni commits. Se integra a `claude/` tras cerrar la 024.

## Cómo retomar (próxima sesión)
Escribir: `Retomemos la 025 leyendo claude/025/README.md`. Luego leer, en este orden:
1. `claude/025/decisiones-y-dudas.md` — modelo vigente (v3) y dudas abiertas.
2. `claude/025/log-morpheus.md` — bitácora cronológica.
3. `claude/025/handover-*.md` — el último handover, si existe.

## Reglas de escritura
- Todo lo de la 025 se escribe **solo** dentro de `claude/025/`.
- No tocar `claude/registro-proceso-argos.md`, `claude/log-*.md` del resto, `logos.json` ni `specs/`, salvo orden explícita de Neo.
- Sin commits ni push sin orden de Neo.
- Sin Logos: la 025 se trabaja en manual.

## Qué está decidido (resumen)
- Tablas de fundación separadas de web; web no las lee.
- Perfil de fundación sin login; usuarios de fundación sin correo; superusuario siempre activo.
- Sesión propia para `/fundaciones`, cookie separada.
- Registro central de microchips con reserva para reclamo.
- Baja de fundación: ocultar, 15 días de retención (solo SUPER_ADMIN), luego borrado total.
- Copia al adoptante solo si tiene cuenta Tipi; fotos: pendiente de decidir (a o b).

## Pendientes de Neo
Todas las dudas abiertas están **POR DEFINIR** (ver la última sección de `decisiones-y-dudas.md`). No hay decisiones bloqueadas pendientes de respuesta inmediata.

## Nota sobre la numeración
Rango de tareas reservado: **T5000–T5999**, permanente. IDs de requisitos: `REQ-FND25-*`.
