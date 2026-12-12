# Veredicto Oracle T3717 — Bloque J, página pública de Novedades (feature 023)

Fecha: 2026-12-11 · Rama 023-invitaciones-carne-novedades · Alcance: efec0ee, 6761b6d, 508369c, 930fdb0, 2646ea2, 301282a (base 13006f5) · Solo lectura de código; sin [x], sin push.

## Veredicto: PASS CON CONDICIONES
0 CRIT, 0 ALTA, 1 MEDIA, 3 BAJA, 3 INFO. Las condiciones son de contenido y de decisión de Neo; no hay defecto de código que bloquee.

## Gates de etapa 1 (CLAUDE.md §7.1, maxForks 2, solo archivos dirigidos)
- `npx tsc --noEmit`: exit 0.
- `vitest` dirigido: 21 archivos, 214 pruebas verdes (tests/unit/novedades x3, t3715 UI y API, t3768 x2, t3772 x2, t1831, version-unica-015, t3561, t3014, t1269, t2461, t3231a, t3270 x4, t778). Solo hay avisos de `useLayoutEffect` en SSR (InfoTip), preexistentes e inocuos.
- `bash scripts/verify-oracles.sh`: 1249 archivos, 0 débiles, CUMPLE.
- `bash scripts/verify-traceability.sh --feature 023`: CUMPLE (pureza 0 violaciones).
- Sin terraform, gcloud ni test:gate.

## 1. Decisiones de Neo — conformes
- Lista con la última resaltada (`index === 0`, borde y fondo propios, etiqueta «Última versión»); tope 10 (`NOVEDADES_PAGE_MAX`, `visibleNovedades`); subruta `/novedades/v1-4-0` (`versionToSlug`/`slugToVersion`; `/novedades/1.4.0` descartada por el 404 del punto); fecha en letras desde el JSON sin `Date` (`formatCivilDate`); versión inexistente o fuera del tope: «No encontramos esa versión» con «Ver todas» (la página la resuelve, no cae al comodín); encabezado con título y una frase (`lead`); `content/novedades.json` en la raíz con `COPY content content` en el Dockerfile (verificado en el diff); JSON inicial 1.3.0 sin bump de `package.json`.
- Alta solo desde Mi cuenta → preferencias (`/cuenta?tab=preferencias`) o registro; sin formulario público ni campo de correo (D23-26). Sin sesión el enlace va a `/login`. Baja RFC 8058 existente, solo se menciona.
- Indicador solo MINOR o MAYOR (`hasNewMinorOrMajor`, parche no enciende), punto + «· Nuevo» + texto `sr-only`, nunca solo color; se apaga al abrir `/novedades`.
- Rutas dentro de `PortalLayout` y `PORTAL_PATHS`, públicas sin `Guard`, mismo patrón que `/acerca-de`.

## 2. Contenido de 1.3.0 — CONDICIÓN para Neo (MEDIA-1)
Cada afirmación debe ser cierta en producción. Verificado en código:
- «Pregúntale al asistente…» — **dudosa en producción.** `ai.owner.enabled` nace en `false` y el driver por defecto es `fake` (`ai-config.ts`, `entorno-y-lecciones.md` L32: activar en producción es decisión de Neo). Si en producción sigue apagado, la página promete algo que el dueño no puede usar (responde 404 `ERR-AI-DISABLED`).
- «Deja tus sugerencias desde la aplicación: las leemos y las ordenamos…» — **dudosa.** `suggestions.enabled` nace apagado (404 uniforme). La segunda parte («las leemos y las ordenamos») es una afirmación operativa que ningún código garantiza; el titular y el cierre («tus ideas llegan directo a quienes hacen Tipi») la repiten.
- «Elige la foto de tu mascota en el mismo momento en que la creas.» — respaldada: PetForm/PetPhotoPicker con crear y luego `PUT /pets/{id}/avatar` (022 #154); si la subida falla, aviso y reintento desde la ficha (EDGE-022-001). Sin condición.
- «Comparte con el veterinario un enlace para que vea el resumen…» — respaldada por `SharedPage`/resumen compartido (feature 020/022); confirmar que el enlace de resumen esté activo en producción. Sin hallazgo de código.
- Titular («Un asistente para tus dudas y la foto de tu mascota…») depende del primer punto. Fecha 2026-12-09 coincide con el commit de cierre `f4b517e`.
- Condición: antes de publicar el JSON, Neo confirma que `ai.owner.enabled` y `suggestions.enabled` están encendidos en producción, o aprueba retirar/reformular esos dos puntos y el titular. Es contenido de Git: corregirlo es un cambio de texto, no de código.

## 3. Primera visita y escritura de localStorage
- Sin versión guardada: `hasNewMinorOrMajor` devuelve `false` y el primer render del pie es siempre sin indicador (`useState(false)`; prueba lo cubre). Consistente con T3710 decisión 4.
- El pie y la carga de la lista NO se escriben desde el pie (`NovedadesFooterLink` no importa `markVersionSeen`, prueba de cableado).
- **BAJA-1 (discrepancia con el encargo):** la página SÍ escribe al abrir la **lista** `/novedades` (`markVersionSeen(latest.version)` cuando `route.kind === 'list'`) y también al abrir una versión. El encargo esperaba escritura solo al abrir una versión. El código es coherente con la decisión «se quita al abrir /novedades» y con T3710 §4 («al abrir /novedades»); la nota de /rama dice «la última versión que abriste». Si Neo quiere el criterio estricto (solo versión abierta), es un cambio de una línea; si no, ajustar el texto de /rama a «la última versión de Novedades que viste». La escritura es solo al abrir, nunca al pintar el pie ni en el primer render, y nunca baja lo ya visto.

## 4. Clave `tipi.novedades.visto`
- Única referencia a `localStorage` nueva en `src/` es `novedades-seen.ts`; la clave es exactamente `tipi.novedades.visto` (igual que la nota de /rama y que la prueba).
- No se envía al servidor: ni `fetch`, ni cabecera, ni cuerpo la leen; `NovedadesFooterLink` y `LegalFooter` tienen prueba estática sin `localStorage`/`fetch`. El valor solo admite SemVer (se rechazan texto libre, saltos de línea, HTML). Todo acceso en `try/catch`.
- Afirmación «no se envía a nuestros servidores» de la nota de /rama: cumple.
- Condición de Neo/abogado (ya abierta, H-RAMA-NOV-01): la frase en Política §8 sigue pendiente; `privacy-content.ts` no se tocó y la versión legal no se subió, como se pedía. El indicador se escribe sin consentimiento previo; la decisión ePrivacy/LSSI la toma el abogado.

## 5. Contrato admin-novedades-notice 0.1.0 y B-1/B-2/B-3
- Contrato APPROVED sin diff (`contracts/**` y `src/generated/**` sin cambios en el rango).
- B-1: versión fuera del JSON → 422 `ERR-SCHEMA-VALIDATION-FAILED` (código existente del contrato), sin envío ni auditoría (prueba t3715 API L40-43). B-2: el titular enviado es el del JSON, no el tecleado (`published?.headline ?? parsed.headline`). El orden de guardas no cambia: 400 de `confirm` y 422 de forma se evalúan antes del catálogo.
- `novedadesCatalog` es opcional en `ApplicationDeps`; la composición de producción lo inyecta (`server.ts`), las pruebas ajenas siguen con el comportamiento 0.1.0.
- **BAJA-2:** la descripción del 422 en el contrato no enumera «versión no publicada en las Novedades» (enumera forma de versión y titular). Con el mismo código es compatible, pero el motivo nuevo no está documentado. Anotar en la próxima enmienda del contrato (no se edita aquí).
- B-3: bloque mínimo `NovedadesNoticeBlock` en `/admin` (EmailParametersPanel); sin contrato nuevo.

## 6. Pines e integridad de archivos
- `version-unica-015`, `t778` y `t1831` en verde; `LegalFooter` conserva el `nav` «Legal» con exactamente `/terminos` y `/privacidad` (el enlace Novedades va en su propio `nav`). `LegalFooter` sigue sin hooks (el hook vive en `NovedadesFooterLink`).
- Sin diff en `contracts/**`, `src/generated/**`, `package.json`, `privacy-content.ts`, `legal-documents.ts` ni en los pines.
- WIP de Neo (`FinderContactsPanel.tsx`, `finder-contact-texts.ts`, `notification-routes.ts`, `t3656`, `.claude/settings.json`) fuera de los commits del rango. El único archivo no `src/tests/content` del rango es `claude/log-keymaker.md`.

## 7. Versión
`package.json` 1.3.0 = `novedades[0].version` 1.3.0 (prueba de alineación en verde). Sin bump. La entrada 1.4.0 y el bump van en el commit de cierre; hasta entonces `/novedades/v1-4-0` responde «No encontramos esa versión» (correcto y esperado).

## Hallazgos
| ID | Sev | Hallazgo |
|---|---|---|
| H-ORC-NOV-01 | MEDIA | Contenido 1.3.0: asistente y sugerencias nacen apagados; «las leemos y las ordenamos» sin respaldo. Condición para Neo antes de desplegar el JSON. |
| H-ORC-NOV-02 | BAJA | La lista `/novedades` escribe la versión vista (criterio del encargo: solo al abrir una versión). Coherente con la decisión «al abrir /novedades»; alinear texto de /rama o código según Neo. |
| H-ORC-NOV-03 | BAJA | Contrato 0.1.0: la descripción del 422 no documenta «versión no publicada». Anotar en próxima enmienda. |
| H-ORC-NOV-04 | BAJA | Bloque de suscripción: «Un clic y listo» para la baja; la página de baja exige «Confirmar baja» tras abrir el enlace. Ajustar el copy («Dos pasos sencillos» o similar) o dejarlo si Neo lo acepta. |
| H-ORC-NOV-05 | INFO | T3716 (`/mifune`): no existe acta en `claude/` (solo hay las de bloque H y anteriores). T3717 depende de T3716; trazar que mifune lo emita antes de cerrar el bloque. Prototipo de /sati (T3711) presente con capturas a 320/1024/1280 y la subruta v1-4-0. |
| H-ORC-NOV-06 | INFO | Frase de Política §8 y versión legal: pendientes del abogado (H-RAMA-NOV-01); sin cambio en este bloque. |
| H-ORC-NOV-07 | INFO | Sin SEO ni prerender (decisión de alcance mínimo, T3710 §6); solo `document.title` por vista. |

## Abiertas de Neo
1. Confirmar encendido en producción del asistente y de sugerencias, o reformular el contenido de 1.3.0 (H-ORC-NOV-01).
2. Criterio de escritura de localStorage: lista o solo versión (H-ORC-NOV-02).
3. Frase de Política §8 y subida de versión legal (H-RAMA-NOV-01, abogado).
4. Texto de 1.4.0 y bump en el cierre.
