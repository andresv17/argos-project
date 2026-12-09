# Enmienda `suggestions` 0.2.0 — `APPROVED` (Neo, Nivel 2, 2026-12-08)
Aditiva MINOR sobre `suggestions` 0.1.0 (`openapi/suggestions-0.1.0.openapi.yaml`, intacto). Archivo: `openapi/suggestions-0.2.0.openapi.yaml`.

1. **Fotos (D2):** `photoUrl` y `headerPhotoUrl` son **URLs firmadas de lectura** del almacén de medios (prefijo `suggestions/`, TTL = `signedUrlTtlSeconds`), `null` si no hay foto/almacén/objeto o falla el almacenamiento. No hay ruta GET de fotos; el cliente no las persiste.
2. **Acceso (D1):** las 12 operaciones `/api/admin/suggestions*` son solo `PLATFORM_ADMIN`; otro rol de administración recibe **403 `ERR-SUG-ADMIN-FORBIDDEN`** (error aditivo); sin sesión admin sigue el 404 uniforme. Derivada para confirmar: `PLATFORM_ADMIN` = `SUPER_ADMIN` de 011 (T3313 lo implementó como los tres roles).
3. **Auditoría (D5):** cada mutación admin escribe una fila en `admin_audit_entries` (8 acciones `SUGGESTION_*`), sin PII (sin texto, título, mensaje, nombre, autor ni correo). Sin migración.

Sin operaciones nuevas; sin cambios a errores existentes. `/keymaker` integra y compila (no compilado aquí).
