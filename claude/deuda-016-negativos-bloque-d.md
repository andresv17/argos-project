# DEUDA-016-NEGATIVOS-BLOQUE-D — Pruebas negativas adicionales de Actividad y Salud/QR

Registrada: 2026-11-30 por /morpheus, según decisión de Neo (Logos, firma del Bloque D de la Feature 016).
Estado: ABIERTA. No reabre el Bloque D.

Origen: BAJA-1 de `/oracle` (`.specify/memory/audits/oracle-016-bloqueD-2026-11-30.md`). El código ya cumple, pero faltan pruebas de los casos negativos:
- Escena personal: no emite `SCENE_CHANGED`.
- Expulsión de miembro: no emite `MEMBER_LEFT` (solo la salida voluntaria).
- `OWNER_REQUEST_DECIDED`: no se entrega a quien ya perdió el acceso.

Se hará en un ticket posterior de pruebas.
