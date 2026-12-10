# Acta Oracle 022 — cierre de cuatro commits locales (2026-12-09)

Veredicto: **CUMPLE CON ESCALADA** (1 MEDIA de gobernanza, sin CRIT/ALTA).

## Verificación
1. Commits 34a0776, 64e58d2, f774cf1, 23f7d3b existen con mensaje y Co-Authored-By. Rango 0a9d17c..23f7d3b no toca claude/**, .claude/**, scripts/logos.py, FotosSugerencias/ ni .env. FotosSugerencias/ no está versionado (git ls-files vacío).
2. 34a0776: solo test t2536; añade a PUBLIC_BY_DESIGN exactamente `POST /api/shared/:token/assistant` y `GET /api/shared/:token/assistant/status`. Los casos de uso resuelven el token (`resolveShare`) y, si no es válido, apagado o sin servicio, devuelven `access.fail()` (404 uniforme); el POST valida forma antes de resolver el token, igual para cualquier token. No se oculta ninguna ruta con sesión. Contrato en ai-assistant-0.3.0.amendment.md.
3. 64e58d2 / f774cf1: solo texto (etiqueta de la casilla, leyenda de obligatorios) y visibilidad (SceneConsent devuelve null en GRANTED); sin cambio de lógica de consentimiento. Contratos (specs/**/contracts) sin tocar.
4. 23f7d3b: md5 de public/suggestions/{header,mara,mota,munchies,pancho}.jpeg = FotosSugerencias/{EquipoCompleto,EquipoMara,EquipoMota,EquipoMunchies,EquipoPancho}.jpeg (5/5 coinciden). Mapeo por nombre (mara, munchies, pancho, mota, minúsculas y trim) correcto; sin coincidencia no se pinta foto. Fallback = rutas estáticas fijas; no expone rutas ni datos de otras cuentas. Contenido de las imágenes no inspeccionado visualmente (corresponde a fotos del equipo aprobadas por Neo).
5. Casilla de IA: ahora «Acepto activar las funciones de IA de Tipi (Escenas, Asistente y Sugerencias) (opcional)» en ai-consent-view.ts y en t3441; "Quiero activar" ya no aparece en src/tests. El aviso ai-notice-unified.md conserva el encabezado «diseño APPROVED»; su estado no cambió.

## Gates etapa 1
tsc --noEmit: limpio. vitest dirigido (5 archivos): 92/92 verdes. verify-oracles: 0 débiles, CUMPLE. verify-traceability --feature 022: CUMPLE. No se ejecutó test:gate.

## Hallazgos
- MEDIA-1 (escalada Nivel 2): 64e58d2 modifica una línea normativa de specs/022-.../ai-notice-unified.md (texto de la casilla, §2), documento de diseño APPROVED por Neo. El registro muestra orden de Neo («NEO reanuda: texto casilla IA»), y el estado no cambió, pero el texto exacto aprobado difiere; Neo debe ratificar la nueva redacción.
- BAJA-1: el nuevo texto implica cambio de redacción frente al diseño APPROVED que además fija "opcional" entre paréntesis; verificar con /rama (J1–J5) que no afecte la validez del consentimiento.
- INFO-1: advertencia de React (act/stack en AiConsentProfileView) en stderr de vitest; pruebas verdes, no atribuible a los cuatro commits.
- INFO-2: tres commits llevan Co-Authored-By «Claude Haiku 5.5» (keymaker haiku) en vez de Sonnet 5.5; sin impacto.
- INFO-3: sin push realizado; falta test:gate de cierre único (etapa 2) por Neo/Morpheus.
