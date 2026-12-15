# Propuesta de textos de ayuda — PARAMETER_HELP (024, T4014, REQ-PAR24-003)

Autor: /architect, 2026-12-14. Estado: PROPUESTA para que /keymaker la implemente en `src/presentation/admin/parameters-view.ts` (`PARAMETER_HELP`). No se editó `src/`.

Criterios: español claro, sin siglas, tablas ni códigos; dos ideas por texto (qué hace + qué pasa si se cambia); una a tres frases; sin comillas ni saltos de línea; todas terminan en punto. Orden y claves idénticos a `PARAMETER_HELP` actual (18 claves). Los valores internos (`ALL`, `CRITICAL_ONLY`, `PAUSED`) nunca se muestran.

| Clave | Texto propuesto |
|---|---|
| `album.max_photos_per_pet` | Cuántas fotos puede tener como máximo el álbum de cada mascota. Si lo subes, se podrán guardar más fotos; si lo bajas, las que ya existen se conservan, pero no se podrán subir nuevas hasta quedar por debajo del límite. |
| `care.absence_min_inactive_days` | Días seguidos sin actividad que debe acumular una persona del hogar para que otra pueda reclamar por su ausencia en el cuidado de la mascota. Un número mayor da más margen antes de poder reclamar; uno menor lo permite antes. |
| `public.stats_threshold` | Cantidad mínima de cuentas que debe haber para mostrar las cifras públicas de Tipi. Mientras haya menos, las cifras permanecen ocultas para no exponer datos de muy pocas personas. Si lo bajas, las cifras aparecen antes. |
| `public.promo_sources` | Lista de lugares de origen (por ejemplo, carteles o tarjetas) desde los que se cuentan las visitas por código QR. Las visitas que lleguen desde un origen que no esté en la lista no se cuentan. |
| `email.sending_mode` | Decide qué correos envía Tipi: todos, solo los importantes de seguridad o ninguno. El cambio se aplica de inmediato a los envíos nuevos. |
| `auth.password_reset.ttl_minutes` | Minutos que sirve el enlace para crear una contraseña nueva. Pasado ese tiempo, la persona debe pedir otro. Un plazo corto es más seguro; uno largo da más comodidad. |
| `auth.password_reset.ip_limit_per_hour` | Cuántas veces por hora se puede pedir restablecer una contraseña desde un mismo dispositivo o red. Al superarlo, las peticiones se rechazan hasta la hora siguiente. Frena los intentos de abuso. |
| `auth.password_reset.email_limit_per_hour` | Cuántas veces por hora se puede pedir restablecer la contraseña de un mismo correo. Al superarlo, se rechazan las peticiones nuevas. Evita llenar de mensajes la bandeja de una persona. |
| `email.unsubscribe.ip_limit_per_hour` | Cuántas bajas de correo por hora acepta Tipi desde un mismo dispositivo o red. Al superarlo, se rechazan las peticiones hasta la hora siguiente. Frena los intentos de abuso. |
| `email.admin_notice.enabled` | Si está activado, Tipi avisa por correo a las personas administradoras cuando hay solicitudes de cuenta pendientes de revisar. Si lo apagas, ese aviso no se envía y las solicitudes solo se ven dentro de la administración. |
| `email.admin_notice.min_interval_minutes` | Minutos mínimos que deben pasar entre un aviso a administradores y el siguiente. Las solicitudes que lleguen en ese lapso se juntan en un solo resumen. Un número mayor da menos correos. |
| `email.novedades.max_recipients_per_send` | Cuántas personas como máximo reciben el aviso de una versión nueva en un mismo envío. Si hay más destinatarios que este número, el envío se rechaza, así que súbelo antes si necesitas llegar a más gente. |
| `invitations.email.ttl_days` | Días que sirve el enlace de una invitación por correo. Pasado ese plazo la invitación vence y hay que enviar una nueva. |
| `invitations.email.max_active_per_user` | Cuántas invitaciones por correo puede tener pendientes a la vez cada persona. Al llegar al tope, no puede enviar otra hasta que alguna se acepte o venza. |
| `invitations.email.ip_limit_per_hour` | Cuántas invitaciones por correo se pueden enviar por hora desde un mismo dispositivo o red. Al superarlo, se rechazan hasta la hora siguiente. Frena los envíos masivos. |
| `email.sending_paused` | Si está activado, Tipi no envía ninguna invitación por correo. Úsalo para detener los envíos en una emergencia; al apagarlo, las invitaciones vuelven a salir. |
| `email.verification_required` | Si está activado, quien se registra debe confirmar su correo con un enlace antes de que una persona administradora apruebe su cuenta. Si lo apagas, confirmar el correo es opcional. |
| `email.verification.ttl_hours` | Horas que sirve el enlace para confirmar el correo. Pasado ese plazo, la persona debe pedir otro desde «Mi cuenta». |

## Cambios respecto del texto actual (para el diff de /keymaker)
- Se añade a cada clave el efecto de cambiarla donde el texto vigente no lo decía (`album.max_photos_per_pet`, `public.stats_threshold`, `email.sending_mode`, límites por hora, `email.admin_notice.enabled`).
- Se sustituye «administradores» por «personas administradoras» solo donde el texto lo permite sin alargarlo; el resto puede quedar como está.
- Condición de verificación antes de implementar: confirmar con el código que (a) bajar `album.max_photos_per_pet` no borra fotos existentes, (b) `care.absence_min_inactive_days` cuenta días seguidos y (c) `email.sending_mode` aplica a envíos nuevos. Si alguna es falsa, /keymaker elimina esa frase y deja el resto; no es decisión de Neo.
- Las pruebas que fijen el literal de `PARAMETER_HELP` (si existen) se actualizan en la misma tarea; el contrato de longitud/forma (sin siglas ni nombres de tabla) no cambia.
