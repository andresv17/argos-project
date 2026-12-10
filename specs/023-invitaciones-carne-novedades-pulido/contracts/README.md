# Contratos de la Feature 023
Todos nacen `DRAFT` (Architect, 2026-12-09). `auth-registration` 0.1.0 y `errors/error-catalog.json` 0.1.0 pasaron a `APPROVED` el 2026-12-10, firmado por Neo (T3512). **Enmienda E1 (2026-12-10):** ambos pasaron a 0.2.0 por las decisiones de Neo M-1 y M-2 y quedaron `APPROVED` por re-firma de Neo el 2026-12-10 (T3799); los demás siguen `DRAFT`. Solo Neo los pasa a `APPROVED` (tareas `[CONTRACT]`/`[HUM]` de `tasks.md`). Ninguno edita un contrato firmado; todos son aditivos (MINOR). Compilación hacia `src/generated/` solo tras firma, por `/keymaker`.

| Contrato | Estado | GH | Contenido | Firma |
|---|---|---|---|---|
| `openapi/auth-registration-0.1.0.openapi.yaml` (versión interna **0.4.0**; el nombre del archivo se conserva porque `src/` y `tests/` lo citan) | **DRAFT 0.4.0** (E3, D23-24: `birthDateSet` boolean en el perfil propio, nunca la fecha; pendiente firma de Neo, T3816). Vigente firmado: APPROVED 0.3.0 (E2, D23-23: sin `birthDate` en registro, `PUT /account/birth-date` opcional; T3813; conservar `displayName`) | #169 | correo obligatorio y único, mayoría de edad por declaración (sin fecha en el registro), login `identifier` (usuario, correo local o de Google), login dual conservando ambos correos, correo principal, verificación de correo por enlace | T3512 (0.1.0), **T3799 (0.2.0)**, **T3813 (0.3.0)**, **T3816 (0.4.0, pendiente)** |
| `openapi/ai-assistant-0.5.0.openapi.yaml` | DRAFT | #163 | `monthlyQuota`/`monthlyRemaining` en `getAssistantStatus` | T3532 |
| `openapi/admin-parameters-1.14.0.openapi.yaml` | DRAFT | #163, #165 | clave `ai.owner.monthly_quota` (defecto 200), resets generales de Asistente IA y Sugerencias; `cleanup` se conserva (D23-18 B: solo `SUPER_ADMIN` y confirmación escrita) | T3532 |
| `openapi/admin-users-0.1.0.openapi.yaml` | DRAFT | #164 | listado, detalle, historial de aceptados, resets por usuario, baja, clave temporal, revocar sesiones | T3572 |
| `openapi/email-invitations-0.1.0.openapi.yaml` | DRAFT | #76 | enviar, listar, reenviar, revocar, validar token | T3622 |
| `openapi/emergency-finder-contact-0.1.0.openapi.yaml` | DRAFT | #141 | contacto del lector, listado para dueños, tipo `QR_CONTACT_LEFT` | T3652 |
| `openapi/care-action-photo-0.1.0.openapi.yaml` | DRAFT | #112 | foto de acción de cuidado (cuenta y enlace temporal) | T3692 |
| `errors/error-catalog.json` | **APPROVED 0.2.0** (firmado por Neo 2026-12-10, T3799) | varios | 13 códigos `ERR-*` nuevos (E1 añade `ERR-AUTH23-EMAIL-IN-USE` y `ERR-AUTH23-EMAIL-NOT-VERIFIED`) | T3512 (0.1.0), **T3799 (0.2.0)** |

Re-firmados por Neo (enmienda E1, T3799): `auth-registration` 0.2.0 y `errors/error-catalog.json` 0.2.0 (`APPROVED`). Los demás contratos siguen `DRAFT`.

Sin contrato: #160 (UI), #103 carné (cliente, D23-13), #113 novedades (contenido estático) y el bloque K (caché de cliente, sin GH).

Enmienda E2 (2026-12-10, D23-23): `auth-registration` 0.3.0 firmado `APPROVED` por Neo (T3813); `error-catalog` 0.2.0 no cambia.

Enmienda E3 (2026-12-10, D23-24): `auth-registration` 0.4.0 `DRAFT` (añade `birthDateSet` al perfil propio; nunca la fecha); firma de Neo en T3816; `error-catalog` 0.2.0 no cambia.
