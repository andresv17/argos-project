# Contrato `ai-consent` 0.1.0 — consentimiento único de IA (D22-19) — `APPROVED` (Architect 2026-12-09; aprobado por Neo (Nivel 2) 2026-12-09)
Contrato nuevo y **aditivo MINOR**. Archivo: `openapi/ai-consent-0.1.0.openapi.yaml`. **No compilado** (`/keymaker`, tras la firma).

## Texto anterior → texto nuevo (obligatorio citar)
- **D22-16** (antes): «Consentimiento **versionado** también para sugerencias, con aviso de proveedor incluido; sin consentimiento vigente no hay llamada al proveedor.» (por propósito `ASSISTANT` | `SUGGESTIONS`, más el de Escena de 006) → **D22-19** (nuevo): **un único consentimiento explícito de IA** (propósito `AI`, versión `ai-1`) para Escenas, Asistente y Sugerencias; se da al registrarse (casilla propia) o, para usuarios existentes, con un único aviso/enlace; se gestiona y retira solo desde «Mi perfil».
- **REQ-IAD22-006** (antes): «aviso de proveedor y consentimiento versionado antes de la primera consulta» → el aviso lo muestra el flujo único (registro o aviso único a existentes); la pantalla del asistente solo explica que falta activarlo y enlaza a «Mi perfil»/al aviso único.
- **REQ-IAD22-012** (antes): «consentimiento guardado por usuario y versión, re-solicitado al cambiar» → se mantiene, ahora para la versión `ai-1` única.
- **Decisión 8 de Neo (T3281)** (antes): «el retiro vive en el propio panel (botón/opción en la vista del asistente y en la de sugerencias)» → **se quita**: el retiro vive solo en «Mi perfil»; se eliminan los botones de retiro de Escenas, Asistente y Sugerencias.

## Operaciones y compatibilidad
`GET`/`POST /api/ai-consent` y `POST /api/ai-consent/withdraw`. Los endpoints por pantalla se **deprecan sin retirarse** (alias del consentimiento único, derivada (b)); por eso es MINOR. **Quitarlos = MAJOR y firma expresa de Neo** (opción B, no recomendada ahora; si Neo la elige se redacta `ai-consent` 1.0.0 y se retira el alias en los tres contratos).

## Cuerpos de alta
`aiConsentAccepted?` y `aiNoticeVersion?` en `registerUser` y `chooseGoogleUsername` (021, intactos en su archivo). No marcar la casilla no bloquea el registro.

## Revisión de `/rama` (acta T3432) — condiciones incorporadas (`APPROVED`, 2026-12-09)
- **Dirección de Neo (D22-19)**: **una sola casilla general** de IA (no tres); el detalle de Escenas, Asistente y Sugerencias va en Términos y Condiciones y en la Política de Privacidad.
- **J1–J5 de `/rama`** (finalidad específica con una casilla para tres funciones, datos sensibles, base de conservación tras el retiro, aviso a existentes, derecho de acceso) = **condición previa de publicación en producción** (D22-21, como D22-15); **no bloquean desarrollo ni pruebas locales**. `/rama` recomendó técnicamente tres casillas (J1); Neo decidió una; la revisión jurídica confirma o corrige antes de producción.
- **C7.1**: el retiro fija `revokedAt` en los `SceneConsent` de 006 del usuario (`HOUSEHOLD_PHOTO` y `PET_PHOTOS`); Escenas queda bloqueada tras el retiro. **EDGE-022-020 corregido.** `INV-022-014` ampliado. Derivada (d) del contrato.
- **C7.2**: la purga de imágenes cita **REQ-ESC6-025** (no D6-17: esa regla es la de la salida de un miembro).
- **C7.3 / C5.1 / C5.2**: la confirmación de retiro nombra lo que se borra (turnos del Asistente e imágenes de Escenas), lo que se anula (vector y título automático de las sugerencias) y lo que se conserva (sugerencias hasta 12 meses; fecha de retiro en `ai_consents` sujeta a J3). Texto en `ai-notice-unified.md` §2.
- Los consentimientos antiguos no se reutilizan (firma 6 de T3431); el efecto de Escenas con 006 vigente se mantiene hasta el retiro.

## Firmas pendientes (Neo, Nivel 2)
Ver firmas 4, 5, 6 y 7 en `tasks.md` T3431 (resumen en el bloque «Resumen para la firma de T3431»).
