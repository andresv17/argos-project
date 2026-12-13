# Seguimiento de frentes — 2026-12-11 (Morpheus)

Rama `023-invitaciones-carne-novedades`. HEAD `b2eb19c`, sin push. Logos en `PAUSE_NEO`.

## Cerrado y validado por /oracle
| Frente | Commit(s) | Veredicto |
|---|---|---|
| Port de alternativa B (/novedades y carné) | e0e3ea4 | PASS |
| Chat del asistente con paleta aprobada (familia A) | 8365581 | PASS |
| Tarjeta «Estado de vacunación» (Superdesign) | 60abfdc | PASS CON CONDICIONES |
| Foto del cuidador habilitada | fc2c5f9, b2eb19c | PASS CON CONDICIONES |
| Insignia del hero (En memoria blanca, Emergencia roja, Perfil verde) | f8e9fca | PASS CON CONDICIONES |

## En curso
| Frente | Quién | Estado |
|---|---|---|
| Corregir 5 comentarios que dicen que la foto está apagada | 4fd9396 | hecho (solo comentarios, sin revalidación) |

## Pendiente de decisión tuya (Nivel 2)
1. **Correo invitado visible sin guardarlo en claro:** propuesta de cifrado reversible (AES-GCM, clave en Secret Manager). Toca INV-023-003, una migración nueva, el contrato `email-invitations` y la Política. Espero «sí, cifrado».
2. **Texto de Novedades 1.4.0:** ver abajo. Falta tu aprobación.
3. **Hover del botón «Enviar pregunta» del chat:** ¿hover forest del componente compartido (afecta a toda la app) o midnight/90 solo en el chat?
4. **Política de Privacidad** (H-RAMA-FOT-03, foto del cuidador) y bloque A1..A10 del borrador para el abogado. Bloquea T3808.
5. **Push a `main`:** cuando quieras. El workflow aplicará la migración 0074 antes de desplegar.

## Pruebas manuales tuyas [HUM]
- A. T3790: recorrido manual de los 11 bloques.
- B. T3795: pruebas físicas (carné en móvil, QR con teléfono, foto del cuidador, correo real).
- C. T3624: proveedor de correo. Decidido: Resend plan Free, `tipi.pet` verificado.
- D. T3637 y T3774: DNS, secretos en Secret Manager y `terraform plan`/`apply` tú.
- E. PostgreSQL real: no corrido. Sin `TEST_DATABASE_URL`.

## Deuda técnica conocida (no bloquea la rama)
- 2 fallos de `tests/security/exploits/ui-invitation-logs.security.spec.ts` (INV-AUTH2-002), preexistentes. Antes del `test:gate` final.
- 3 fallos de `t1407-paleta-tipi-dominio-010`, preexistentes. Antes del `test:gate` final.

## Cierre de la feature (solo tras tus decisiones y [HUM])
- Bump legal único (TERMS/PRIVACY a 0.3.0) y bump de la app a 1.4.0.
- `npm run test:gate` una sola vez, y `/oracle` de etapa 2.
- PR con autorización tuya.

## Fuera de alcance por ahora
- Feature 024 (9 issues en GitHub, #175 a #183). No iniciada, como pediste.

## Texto de Novedades 1.4.0 (borrador para tu aprobación)
- **Título:** «Tu carné digital y entrar con tu correo»
- **Resumen:** «Ahora puedes descargar el carné de tu mascota y entrar a Tipi con tu correo o con Google.»
- **Qué hay de nuevo:**
  - Descarga el carné digital de tu mascota como imagen, con código QR cuando lo actives.
  - Tu cuenta tiene un correo obligatorio. Puedes entrar con tu usuario, tu correo o tu cuenta de Google.
- **Próximamente:**
  - Crea una contraseña si entraste con Google, y desvincula Google cuando ya tengas contraseña.
  - Guías de Tipi más claras para cuidadores, veterinario, propietarios, registro y QR.
  - Carné con nuevo diseño.
  - El logo de Tipi te lleva a la página principal desde los enlaces compartidos.
- **Pendiente de tu decisión:** si la foto del cuidador va en «Qué hay de nuevo». Recomiendo esperar a la Política. Si el asistente de IA ya está en producción, se añade en una línea.
