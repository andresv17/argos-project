# Contratos de la Feature 023
Todos nacen `DRAFT` (Architect, 2026-12-09). Solo Neo los pasa a `APPROVED` (tareas `[CONTRACT]`/`[HUM]` de `tasks.md`). Ninguno edita un contrato firmado; todos son aditivos (MINOR). Compilación hacia `src/generated/` solo tras firma, por `/keymaker`.

| Contrato | Estado | GH | Contenido | Firma |
|---|---|---|---|---|
| `openapi/auth-registration-0.1.0.openapi.yaml` | DRAFT | #169 | correo obligatorio, `birthDate` 18+, login `identifier` (usuario o correo), login dual | T3512 |
| `openapi/ai-assistant-0.5.0.openapi.yaml` | DRAFT | #163 | `monthlyQuota`/`monthlyRemaining` en `getAssistantStatus` | T3532 |
| `openapi/admin-parameters-1.14.0.openapi.yaml` | DRAFT | #163, #165 | clave `ai.owner.monthly_quota` (defecto 200), resets generales de Asistente IA y Sugerencias; `cleanup` se conserva (D23-18 B: solo `SUPER_ADMIN` y confirmación escrita) | T3532 |
| `openapi/admin-users-0.1.0.openapi.yaml` | DRAFT | #164 | listado, detalle, historial de aceptados, resets por usuario, baja, clave temporal, revocar sesiones | T3572 |
| `openapi/email-invitations-0.1.0.openapi.yaml` | DRAFT | #76 | enviar, listar, reenviar, revocar, validar token | T3622 |
| `openapi/emergency-finder-contact-0.1.0.openapi.yaml` | DRAFT | #141 | contacto del lector, listado para dueños, tipo `QR_CONTACT_LEFT` | T3652 |
| `openapi/care-action-photo-0.1.0.openapi.yaml` | DRAFT | #112 | foto de acción de cuidado (cuenta y enlace temporal) | T3692 |
| `errors/error-catalog.json` | DRAFT | varios | 11 códigos `ERR-*` nuevos | T3512 |

Sin contrato: #160 (UI), #103 carné (cliente, D23-13), #113 novedades (contenido estático) y el bloque K (caché de cliente, sin GH).
