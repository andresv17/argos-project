# Comparación E2E: origin/main (eaebae7, pre-018) vs HEAD (rama 018-seguridad-2-0, a28a1a2)

Fecha: 2026-12-02. Autor: Seraph (autorizado por Neo vía Logos). Sin secretos en esta salida.

## Método
- Solo los 22 archivos con fallos en `claude/evidencia-018-cierre/e2e-2026-12-02.log`; mismos puertos/config (3100/5173), `--workers=1`, chromium, `playwright.config.ts` de cada árbol.
- origin/main en worktree aislado desde eaebae7 (node_modules enlazado), eliminado al final. HEAD en el árbol principal.
- Comparación por test (archivo:línea + título + proyecto) sobre los JSON de Playwright.

## Resultado agregado
| Árbol | passed | failed | did not run |
|---|---|---|---|
| origin/main eaebae7 | 85 | 59 | 58 |
| HEAD 018 | 90 | 56 | 56 |

- Fallan en AMBOS (preexistentes): 55
- Fallan solo en HEAD: 1 (pulido-017-bloque-b.spec.ts:109); reejecutado AISLADO en origin/main también FALLA (mismo `getByRole('tab', {name:'Registro'}) not visible`, spec línea 112). En la corrida completa figuraba "did not run" en main por la cascada tras el fallo de :51. Conclusión: PREEXISTENTE. Regresiones de 018 reales: 0.
- Fallan solo en origin/main: 4 (HEAD pasa): t1235-portal-admin-ui:149 (A15), pulido-017-bloque-b:51, sesion-determinista-015:67 (320 y 1024 px). Son timeouts de 60 s / 404 por entorno de carga, no regresiones.

## Preexistentes por archivo (fallan en ambos)
| Archivo | Tests fallidos en ambos |
|---|---|
| tests/e2e/accessibility/acerca-de-reflow-010.spec.ts | 3 |
| tests/e2e/accessibility/medios-csp-wcag.spec.ts | 1 |
| tests/e2e/admin-gobernanza-015/admin-gobernanza-015.spec.ts | 6 |
| tests/e2e/admin/t1235-portal-admin-ui.spec.ts | 4 |
| tests/e2e/admin/t1250-solicitudes-admin.spec.ts | 9 |
| tests/e2e/enlace/enlace-veterinario.spec.ts | 1 |
| tests/e2e/ficha-qr-015/ficha-qr-015.spec.ts | 7 |
| tests/e2e/media/recortador-avatar.spec.ts | 1 |
| tests/e2e/modo-cuidador-015/modo-cuidador-015.spec.ts | 3 |
| tests/e2e/notificaciones-016/notificaciones-016-bloque-d.spec.ts | 1 |
| tests/e2e/pulido-017/pulido-017-bloque-a.spec.ts | 1 |
| tests/e2e/pulido-017/t2365-bloque-f-paises-descripciones.spec.ts | 6 |
| tests/e2e/sesion/sesion-determinista-015.spec.ts | 1 |
| tests/e2e/solicitudes-016/solicitudes-016.spec.ts | 3 |
| tests/e2e/visual/biografia-008.spec.ts | 1 |
| tests/e2e/visual/estado-vida-007.spec.ts | 1 |
| tests/e2e/visual/ficha-tipi-consulta-014.spec.ts | 1 |
| tests/e2e/visual/household.spec.ts | 1 |
| tests/e2e/visual/pestanas-007.spec.ts | 1 |
| tests/e2e/visual/pet-dashboard.spec.ts | 1 |
| tests/e2e/visual/rebanada6-recorridos.spec.ts | 1 |
| tests/e2e/visual/roles-ayuda-008.spec.ts | 1 |

Clases de error (HEAD, 55 comunes): toBeVisible 17, toHaveCount 15, SyntaxError "Not Found" no es JSON 9 (API/ruta no servida por el dev de Vite), timeout 60 s 5, toEqual 4, toBe 2, toBeFocused 1, toContainText 1, cuota inicial 1.

## Notas
- "did not run" (58/56) son tests en bloques serial que se saltan tras un fallo previo; no se evalúan como pasan/fallan. Sus archivos coinciden entre ambos árboles.
- Los 4 solo-main y la inestabilidad de timeouts indican carga de entorno (corrida en máquina compartida); no afecta la conclusión de 018.
- HEAD durante la corrida: a28a1a2 (el commit local de keymaker llegó durante la sesión; solo anclas/exclusiones).

## Lista exacta de preexistentes (archivo:línea | proyecto)
- accessibility/acerca-de-reflow-010.spec.ts:27 [WCAG 1.4.10] vista previa del panel /admin a 320 px: un token largo no produce scroll hor (chromium)
- accessibility/acerca-de-reflow-010.spec.ts:27 [WCAG 1.4.10] vista previa del panel /admin a 1024 px: un token largo no produce scroll ho (chromium)
- accessibility/acerca-de-reflow-010.spec.ts:66 [WCAG 2.4.7] vista previa del panel /admin: el enlace enfocado muestra el anillo y no el o (chromium)
- accessibility/medios-csp-wcag.spec.ts:124 [REQ-FRM-002] PetForm de alta y de edición: axe sin violaciones a 320, 1024 y 1280 px, eti (chromium)
- admin/t1235-portal-admin-ui.spec.ts:119 A10 estructura: 1 h1, 1 main, lang es, título (chromium)
- admin/t1235-portal-admin-ui.spec.ts:208 A8 cierre de sesión: DELETE con X-Argos-Request, vuelve al acceso, foco en h1 y anuncio (chromium)
- admin/t1235-portal-admin-ui.spec.ts:230 A10 estructura: 1 h1, 1 main, 1 header, lang es, título (chromium)
- admin/t1235-portal-admin-ui.spec.ts:266 A16 A17 el DOM no contiene adminId, correo ni la palabra «lista»; consola limpia (chromium)
- admin/t1250-solicitudes-admin.spec.ts:77 [REQ-APR9-005][SC-009-008] al entrar muestra el contador de pendientes y cada solicitud co (chromium)
- admin/t1250-solicitudes-admin.spec.ts:103 [REQ-APR9-005][SC-009-006] vacío: «No hay solicitudes pendientes.» y sin lista (chromium)
- admin/t1250-solicitudes-admin.spec.ts:111 [REQ-APR9-005][SC-009-006] pagina por cursor: «Cargar más solicitudes» añade la página sig (chromium)
- admin/t1250-solicitudes-admin.spec.ts:127 [REQ-APR9-005][SC-009-006] aprobar pide confirmación: cancelar no decide y devuelve el foc (chromium)
- admin/t1250-solicitudes-admin.spec.ts:146 [REQ-APR9-005][SC-009-006] rechazar pide confirmación que advierte los 30 días; Escape can (chromium)
- admin/t1250-solicitudes-admin.spec.ts:171 [EDGE-009-039] decisión sobre una solicitud ya no disponible (404 problem+json): aviso, fi (chromium)
- admin/t1250-solicitudes-admin.spec.ts:181 [NFR-009-001] un fallo del servidor al decidir deja la confirmación abierta con alerta y p (chromium)
- admin/t1250-solicitudes-admin.spec.ts:193 [NFR-009-001] error al cargar: alerta con «Reintentar» que vuelve a pedir las solicitudes (chromium)
- admin/t1250-solicitudes-admin.spec.ts:247 [NFR-009-001] consola limpia y sin peticiones a otros dominios (chromium)
- admin-gobernanza-015/admin-gobernanza-015.spec.ts:353 [REQ-ADM15-001, INV-ADM15-001] #parametros: ausencias con rango 14-180 y motivo obligatori (chromium)
- admin-gobernanza-015/admin-gobernanza-015.spec.ts:404 [INV-ADM15-002] SUPER_ADMIN no raíz y OPERATOR no ven ni usan la vía solitaria; el 403 es  (chromium)
- admin-gobernanza-015/admin-gobernanza-015.spec.ts:353 [REQ-ADM15-001, INV-ADM15-001] #parametros: ausencias con rango 14-180 y motivo obligatori (chromium)
- admin-gobernanza-015/admin-gobernanza-015.spec.ts:404 [INV-ADM15-002] SUPER_ADMIN no raíz y OPERATOR no ven ni usan la vía solitaria; el 403 es  (chromium)
- admin-gobernanza-015/admin-gobernanza-015.spec.ts:353 [REQ-ADM15-001, INV-ADM15-001] #parametros: ausencias con rango 14-180 y motivo obligatori (chromium)
- admin-gobernanza-015/admin-gobernanza-015.spec.ts:404 [INV-ADM15-002] SUPER_ADMIN no raíz y OPERATOR no ven ni usan la vía solitaria; el 403 es  (chromium)
- enlace/enlace-veterinario.spec.ts:76 [SC-005-031][SC-005-035][REQ-VET-006] la persona veterinaria abre la URL sin cuenta: resum (chromium)
- ficha-qr-015/ficha-qr-015.spec.ts:107 [REQ-QR15-004] nombre de 50 caracteres (máximo de la API) sin espacios sigue en 1 página A (chromium)
- ficha-qr-015/ficha-qr-015.spec.ts:48 [SC-015-004][SC-015-005] 320 px: selector, guardar y borrar teléfono, ficha QR sin F5 (chromium)
- ficha-qr-015/ficha-qr-015.spec.ts:72 [REQ-QR15-003][REQ-QR15-004][SC-015-006][SC-015-007] 320 px: vista previa, foco tras confi (chromium)
- ficha-qr-015/ficha-qr-015.spec.ts:48 [SC-015-004][SC-015-005] 1024 px: selector, guardar y borrar teléfono, ficha QR sin F5 (chromium)
- ficha-qr-015/ficha-qr-015.spec.ts:72 [REQ-QR15-003][REQ-QR15-004][SC-015-006][SC-015-007] 1024 px: vista previa, foco tras conf (chromium)
- ficha-qr-015/ficha-qr-015.spec.ts:48 [SC-015-004][SC-015-005] 1280 px: selector, guardar y borrar teléfono, ficha QR sin F5 (chromium)
- ficha-qr-015/ficha-qr-015.spec.ts:72 [REQ-QR15-003][REQ-QR15-004][SC-015-006][SC-015-007] 1280 px: vista previa, foco tras conf (chromium)
- media/recortador-avatar.spec.ts:151 [SC-ALM-019][SC-ALM-020] avatarUrl no se renderiza como imagen bajo img-src de producción: (chromium)
- modo-cuidador-015/modo-cuidador-015.spec.ts:115 [SC-015-014..016][REQ-CUI15-002][REQ-CUI15-003] 320 px: copy sin jerga, «Próxima» en ficha (chromium)
- modo-cuidador-015/modo-cuidador-015.spec.ts:115 [SC-015-014..016][REQ-CUI15-002][REQ-CUI15-003] 1024 px: copy sin jerga, «Próxima» en fich (chromium)
- modo-cuidador-015/modo-cuidador-015.spec.ts:115 [SC-015-014..016][REQ-CUI15-002][REQ-CUI15-003] 1280 px: copy sin jerga, «Próxima» en fich (chromium)
- notificaciones-016/notificaciones-016-bloque-d.spec.ts:86 [SC-016-012] ficha QR: cinco escaneos válidos = un solo QR_SCANNED (bucket fijo); un token (chromium)
- pulido-017/pulido-017-bloque-a.spec.ts:50 [SC-017-001][REQ-BUG17-001] §A.1 cuota «10 de 10»: «Crear imagen» genera y la cuota queda  (chromium)
- pulido-017/t2365-bloque-f-paises-descripciones.spec.ts:84 320 px: telefono invalido rechazado con ERR-QR12-PHONE-INVALID y valido guardado sin F5 (chromium)
- pulido-017/t2365-bloque-f-paises-descripciones.spec.ts:106 320 px: telefono visible en la Ficha QR y descripciones de Compartir (chromium)
- pulido-017/t2365-bloque-f-paises-descripciones.spec.ts:84 1024 px: telefono invalido rechazado con ERR-QR12-PHONE-INVALID y valido guardado sin F5 (chromium)
- pulido-017/t2365-bloque-f-paises-descripciones.spec.ts:106 1024 px: telefono visible en la Ficha QR y descripciones de Compartir (chromium)
- pulido-017/t2365-bloque-f-paises-descripciones.spec.ts:84 1280 px: telefono invalido rechazado con ERR-QR12-PHONE-INVALID y valido guardado sin F5 (chromium)
- pulido-017/t2365-bloque-f-paises-descripciones.spec.ts:106 1280 px: telefono visible en la Ficha QR y descripciones de Compartir (chromium)
- sesion/sesion-determinista-015.spec.ts:36 [SC-015-001][REQ-SES15-005] reinicio con sesión vigente: la acción mutante funciona sin er (chromium)
- solicitudes-016/solicitudes-016.spec.ts:89 [REQ-SOL16-001][SC-016-001] 320 px beto: /solicitudes muestra los cuatro grupos con una so (chromium)
- solicitudes-016/solicitudes-016.spec.ts:89 [REQ-SOL16-001][SC-016-001] 1024 px beto: /solicitudes muestra los cuatro grupos con una s (chromium)
- solicitudes-016/solicitudes-016.spec.ts:89 [REQ-SOL16-001][SC-016-001] 1280 px beto: /solicitudes muestra los cuatro grupos con una s (chromium)
- visual/biografia-008.spec.ts:88 [REQ-BIO8-001][REQ-BIO8-002][SC-008-043][EDGE-008-042] la propietaria escribe la biografía (chromium)
- visual/estado-vida-007.spec.ts:56 [SC-007-010][REQ-FAL7-009] el respaldo exportado lleva lifeStatus y deceasedAt y al import (chromium)
- visual/ficha-tipi-consulta-014.spec.ts:65 [REQ-CON14-001] 320 px: titular ve la ficha en consulta, enlace «Gestionar en Mis mascotas (chromium)
- visual/household.spec.ts:321 [REQ-HOUSE2-001][REQ-RBAC-001][INV-ACC2-002] el ADMIN invita (202) y en su navegador ve Ed (chromium)
- visual/pestanas-007.spec.ts:70 [SC-007-006][REQ-PES7-002] «Historial / Archivos» muestra solo el panel de archivos: sin « (chromium)
- visual/pet-dashboard.spec.ts:123 [REQ-UI-001] la tarjeta cuenta las alertas OVERDUE y DUE_SOON; el filtro por nombre y espe (chromium)
- visual/rebanada6-recorridos.spec.ts:103 [REQ-UI2-001][REQ-UI-005] la sesión avisa antes de expirar por inactividad, sin sondeo a l (chromium)
- visual/roles-ayuda-008.spec.ts:100 [REQ-ROL8-002][SC-008-057] la propietaria ve el aviso de hogar en «Compartir con mi veteri (chromium)
