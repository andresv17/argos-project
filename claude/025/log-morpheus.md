# Bitácora Morpheus — Feature 025 (Portal Fundaciones) — AISLADA
Estado: SOLO CONSULTA. Sin código, sin specs, sin contratos, sin commits, sin Logos. Se unifica con claude/ al integrar tras la 024.

## 2026-12-03 — Decisiones de consulta (pendientes de confirmación de Neo)
- Bitácora 025 aislada en claude/025/. Evaluación inicial anterior borrada (archivo y líneas propias en bus y log-morpheus).
- Rango de tareas T5000–T5999 permanente; IDs REQ-FND25-*. Sin renumeración.
- Mascota: la fundación es dueña (ownerUserId) mientras está EN_ADOPCION. Requiere usuario institucional sin login, con miembros que sí inician sesión con cuenta personal (accountability, sin cuentas compartidas).
- Adopción: transacción atómica (estado + transferencia). Sin cuenta del adoptante, no pasa nada en Tipi; la fundación no pasa la mascota a ADOPTADO (vigencia: oculta a 1 semana sin actualizar, elimina a 2 semanas). Eliminación con retención (verificar con /rama).
- Vigencia: recordatorio en página + notificación en el menú de notificaciones (reutiliza 016 con tablas propias del portal). Marca "Debe actualizarse" solo para la fundación.
- Sin IDs de fundación en URL; todo filtra por la fundación de la sesión.
- Saneo: fotos con stripImageMetadata al guardar y al leer (patrón 020 T2755 / draft architect-020-saneo); textos con escape.
- Contacto: WhatsApp wa.me / Instagram vía endpoint propio con límite y conteo de clics.
- Organizaciones: no unificar. Componentes genéricos se extraen cuando haya un segundo uso (regla de tres). Carpeta nueva en src/presentation/ probablemente requiere autorización Nivel 2 (constitución: prohibido crear carpetas fuera del árbol).
- feature.json: corregido en el árbol local a specs/020-pulido-ux-qr-localizacion (archivo ignorado por git, no versionado).

## Pendiente de Neo
1. Cuenta institucional de la fundación (confirmada en principio). 2. QR en 025-C. 3. Sí/no a extraer componentes genéricos. 4. Incidente: línea de evaluación commiteada por la 020 en d45e02d (solo informativo; no se reescribe historial sin orden).

## 2026-12-03 — Ronda 3: cuentas de personal y adopción sin retención (consulta)
- Verificado en código: login acepta usuario o correo (REQ-LOG-001); la cuenta puede existir sin correo (auth-use-cases). Microchip global único (REQ-PET4-001) y flujo 012 ante duplicado (409 → co-propiedad o disputa CHIP_DISPUTE).
- Propuesta de cuentas: personal de fundación = cuenta de trabajo (usuario, sin correo, sin mascotas propias, no invitable ni co-propietaria) separada de la cuenta personal de Tipi (correo, flujo normal). Sin vínculo entre ambas. Descartada la cuenta única con contextos.
- Adopción sin retención: la mascota queda ADOPTADA bajo la cuenta institucional, "pendiente de reclamo". Reclamo por código de un solo uso emitido al adoptar (sin correo del adoptante). Sin borrado automático.
- Pendiente: roles de fundación, pertenencia multi-fundación, recuperación de contraseña sin correo, step-up en cambios sensibles, baja de miembro y de fundación, conflicto de microchip durante reclamo, contador de vigencia (días y pausas), RETIRADA y borrado por la propia fundación, privacidad del personal, auditoría, términos al adoptante.

## 2026-12-03 — Ronda 4 (consulta)
- Neo fija modelo: perfil de fundación único con miembros y roles; tag Fundaciones en web; mascotas en tablas web + tabla de extras por FK.
- Dudas nuevas registradas en claude/025/decisiones-y-dudas.md (críticas: credenciales compartidas vs. identidad individual; sesión argos_session compartida con API web; perfil con login).

## 2026-12-03 — Ronda 5 (consulta)
- Modelo v2: tablas separadas de web, perfil sin login, usuarios de fundación sin correo, superusuario con subcuentas y roles, sin tag, sesión propia, sin escenas.
- Dudas: historial al adoptar, microchip registry central, bajas, superusuario, pendientes. Documento: claude/025/decisiones-y-dudas.md.

## 2026-12-03 — Ronda 6 (consulta)
- Neo fija: baja = ocultar + 15 días de retención (solo SUPER_ADMIN restaura) + borrado total; copia completa al adoptante con Tipi; resumen de solo lectura en fundación; sin Tipi no se envía nada (enlace temporal opcional); registro central de chips aceptado; superusuario no se da de baja a sí mismo; términos a revisar.
- Dudas nuevas: chip reservado durante reclamo (crítico), respaldos fuera de los 15 días, buckets, copia multi-paso, vigencia del código, evidencia legal, auditoría, cesión de cuenta, términos. Documento actualizado: claude/025/decisiones-y-dudas.md.

## 2026-12-03 — Ronda 7
- Neo acepta riesgo de disputa para chip; 4-9 pendientes; fotos solo se copian si hay cuenta Tipi. Inconsistencia detectada: fotos borradas en ADOPTADO vs copia al reclamar. Registrado en claude/025/decisiones-y-dudas.md.

## 2026-12-03 — Ronda 8
- Neo: todas las dudas abiertas quedan POR DEFINIR. README actualizado.
