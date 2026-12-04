# Data Model — Feature 021
- **Sin tablas nuevas.** D2 usa `household_invitations` (`status = INVITED`); la fecha `created_at` ya existe, por lo que **no** hay migración por fecha.
- **Una migración aditiva por motor (AD-21-08)**: columna `invite_channel TEXT NOT NULL DEFAULT 'USERNAME' CHECK (invite_channel IN ('EMAIL','USERNAME'))` en `household_invitations` (PG y SQLite; siguiente número libre de cada serie), con relleno único a `EMAIL` de las filas cuya etiqueta `invitee_username` es `por correo …`. Consulta previa obligatoria en producción (T2930) e informe a Neo antes de implementar. En el dominio: `InvitationRecord.inviteChannel`.
- **Constante**: ninguna nueva; se reutiliza `CO_OWNER_UNRESOLVED_RETENTION_DAYS = 30` de `feature-015-limits.ts`.
- **D3**: sin cambios de esquema; el acta es Markdown (`claude/acta-021-D3-*.md`) con los contadores del script.
- **D1, notas de cierre, deudas**: sin datos persistentes.
