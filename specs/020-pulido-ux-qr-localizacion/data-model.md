# Data Model: Feature 020

**Sin DDL ni migraciones.** Todo cambio de forma vive en JSON ya existente o en respuestas.

| Elemento | Cambio | Dónde vive | Notas |
|---|---|---|---|
| `SceneView.blockedReason` | + valor `NO_PETS` | respuesta (006 `scene.schema.json`, delta) | Derivado del conteo de mascotas asignadas al hogar; no se persiste |
| `ERR-SCENE-NO-PETS` | código nuevo, `409` | catálogo propio 020 | Sin consumo de cuota ni intento registrado |
| `EmergencyCardPublicView.photoUrl` | + `string \| null` | respuesta (012, delta) | Relativa `/api/emergency/<token>/photo` (token de 43 caracteres); `null` sin foto; solo la foto principal, siempre saneada; aviso/consentimiento según `Q20-07` |
| `GET /emergency/{token}/photo` | ruta pública nueva | respuesta binaria | Misma guarda que la ficha |
| `DELETE /admin/about/photo` | ruta admin nueva | `about` (010) | Referencia anulada + cola de borrado físico; `version`++; auditoría `ABOUT_PHOTO_DELETE`; 200 con vista y `etag` |
| `GET /account/country-hint` | ruta autenticada nueva | respuesta `{country}` | Sin persistencia; sin IP |
| Registro `SYMPTOM.data.occurredTimeZone` | + IANA nullable (`Q20-01 = A`) | `data` JSON del registro (como `occurredTime`) | Ausente = `America/Bogota`; sin DDL |
| Sobre de respaldo | `3.4.0` → `3.5.0` aditivo (`Q20-01 = A`) | exportación/importación (004, 017) | Lectura tolerante: `3.4.0` se importa con zona ausente |
| `InviteMemberInput` / `InviteCoOwnerInput` | `username` **o** `email` (`oneOf`) | cuerpo de petición | Correo normalizado, nunca persistido nuevo ni devuelto |
| Auditoría | acción nueva `ABOUT_PHOTO_DELETE`; invitaciones por correo se registran igual que por `username` | `admin_audit_entries` (010) / auditoría de invitaciones | Sin correo ni valor |

## Datos personales (a `/rama`)
- Correo del invitado: dato personal; entra solo en el cuerpo y se resuelve a `user_id` en memoria; no se guarda texto del correo en invitaciones, logs, auditoría ni notificaciones. **No se sella** el correo en co-propiedad (012 REQ-OWN12-002 / trinity R-09 aplica solo al username): se guarda `targetUserId`; sin cuenta elegible, texto genérico sin identificador. Se resuelve solo con `findVerifiedByEmail`.
- Foto pública de la mascota: no es dato del dueño, pero se re-codifica sin EXIF/GPS y se sirve solo con el QR activo.
- Residuales: ver «Residuales aceptados» de la spec. Eliminación (lógica inmediata, física por cola): borrado de foto de perfil y de «Acerca de» elimina el objeto del almacenamiento y la referencia; respaldos ya emitidos no se reescriben.
