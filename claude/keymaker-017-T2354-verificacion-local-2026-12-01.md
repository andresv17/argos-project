# T2354 [LOCAL] Verificación local Bloque E (017) — keymaker, 2026-12-01 (HEAD 644443c)

## Gates
- `npx tsc --noEmit`: 0 errores. `verify-oracles.sh`: 868 archivos, 0 débiles, CUMPLE. `verify-traceability.sh --feature 017`: CUMPLE.

## Vitest dirigido (sin suite completa ni test:gate): 19 archivos, 231/231 verdes, 0 fallos
t2351 x5 (lightbox-logica, lightbox-vista-adopcion, sin-blob-urls, subida-multiple-cola, subida-multiple-lista), t2352-lightbox-superficies, t725-t726-album-ui (13), t1538 (13), t588-album (4), t1543, t1544, t1566, t611-panel-archivos (18), t611-contrato-medios, t604, t732-t733, album-limit, t582-redaccion-logs-medios, ui-invitation-logs.security (9). No existe archivo «t2353»: el cargador lo cubren t2351-subida-multiple-* y t725.

## Recorrido quickstart §E en Chromium (app real, API 3600 y SPA 5600, SQLite temporal, driver de escena fake; no se tocaron 3100/5173)
Spec temporal (borrada; copia en claude/evidencia-t2354/zz-t2354-tmp.spec.ts.txt), datos crudos medidas-bloque-e.json, capturas PNG. Alto de viewport 800 px. Se aplicó al documento la directiva `img-src 'self' data:` de CONTENT_SECURITY_POLICY (producción) por `context.route`; 0 violaciones `securitypolicyviolation` en todo el recorrido.

### Lightbox (ficha = avatar de mascota, álbum, foto del hogar, escena) — idéntico en las 4 superficies y los 3 anchos
| Criterio | 320 | 1024 | 1280 |
|---|---|---|---|
| dialog[open] = 1, aria-labelledby con texto | sí | sí | sí |
| Foco en «Cerrar» al abrir | sí | sí | sí |
| «Cerrar» (ancho x alto, px) | 101,3 x 48 | 101,3 x 48 | 101,3 x 48 |
| «Cerrar» dentro del viewport / sin tapar la imagen | sí / sí | sí / sí | sí / sí |
| Imagen dentro del viewport; naturalWidth > 0 | sí; 480x360 (escena 1x1, driver fake) | igual | igual |
| scrollWidth/clientWidth con lightbox abierto | 320/320 | 1024/1024 | 1280/1280 |
| scrollWidth/clientWidth con lightbox cerrado | 320/320 | 1024/1024 | 1280/1280 |
| Contraste de «Cerrar» (texto rgb(15,23,42) sobre blanco, 14 px) | 17,85:1 | 17,85:1 | 17,85:1 |
| Tab: no sale al contenido de la página (secuencia BODY/Cerrar) | sí | sí | sí |
| Clic en la imagen no cierra; Escape cierra; foco vuelve al disparador; clic en fondo cierra | sí/sí/sí/sí | sí/sí/sí/sí | sí/sí/sí/sí |
| scrollY antes = después (L10); overflow del documento restaurado | sí (662, 0, 2031, 585) | sí | sí |
| alt/leyenda: ficha «Foto de perfil de Argos»; álbum «Foto 1 de 3 de Argos, subida el 1 dic 2026»; hogar «Foto de referencia de tu hogar»; escena «Escena del Tipi en pixel art con 1 mascota» | sí | sí | sí |
Contraste: calculado en el navegador con el color computado y la pila de fondos (el fondo efectivo resultó blanco); es medida propia, no axe.

### H-17-E2 (miniatura del hogar bajo CSP img-src 'self' data:)
Subida por la UI, «Ver foto»: `<img>` con src `data:image/jpeg;base64…`, naturalWidth 96 x 72, `complete`, 96 px de ancho renderizado, 0 violaciones CSP, en los 3 anchos (captura hogar-miniatura-320.png). «Ampliar» abre la foto completa por la ruta propia sin violaciones. CONFIRMADO. Limitación: solo la directiva img-src de la CSP de producción (Vite dev usa scripts en línea; no se probó el bundle de producción servido por la API).

### Cargador múltiple (álbum)
- 5 elegidas (4 PNG válidas + `mala.gif`): botón «Subir 4 fotos»; la gif sale al elegir con «No se subió: formato no admitido. Usa JPEG, PNG o WebP.» y solo «Quitar». Concurrencia máxima observada con ráfaga retardada 700 ms en `page.route`: 2 (orden f1,f2,f3,f4; f3 y f4 «En espera» mientras f1 y f2 «Preparando…»). Se forzó un 500 a f3: «No se subió: no pudimos completar la subida. Inténtalo de nuevo.» con «Reintentar f3.png» y «Quitar f3.png»; reintento reenvía solo f3 (5.º PUT, f3.png) y queda «Subida»; resumen «Terminó: 3 subidas y 2 sin subir…» -> «Terminó: 4 subidas y 1 sin subir…»; contador 3 -> 4 de 10 fotos; tras recargar persisten 4 (API photoCount 4). Idéntico en 320/1024/1280.
- Anuncios: 2 role="status" en la página (el resumen y el del encabezado/otro componente; la lista aporta uno) y 0 role="alert" (con 20 filas: 3 status, 0 alert). `<progress>` [4,4] al terminar.
- Foco: tras «Subir» en el h2 «Subida de fotos»; tras «Reintentar» en el `li` de la fila; tras «Terminar» en `#album-file`.
- Tope 20: 25 elegidas -> 20 filas, texto «Elegiste 25 fotos; se agregaron las primeras 20. Sube las demás después.»; con el cupo del álbum (10) el botón dice «Subir 10 fotos»; resultado 10 «Subida» y 10 «No cabe: el álbum solo admite 10 fotos más.»; contador «10 de 10 fotos»; PUT enviados 10; concurrencia máxima 2. Nombre de 64+ caracteres en la primera fila: sin scroll horizontal (320/320, 1024/1024, 1280/1280 antes y después).
- Botones de fila 48 px de alto (Reintentar 93 a 320 / 111,7 a 1024-1280; Quitar 93 / 83,7).

## No medido (declarado)
- axe (G2), `prefers-reduced-motion` (G5), L7 (403/404/reintento automático del lightbox con page.route), L11 (peticiones), U9 (álbum se llena durante la tanda), U11 alineación de acciones respecto de la info (el selector de medición no encontró el contenedor; solo se midió alto de botón y ausencia de scroll horizontal), backoff 429 2/4/8 s, EDGE de cuota/límite (409) en la UI real, lightbox de Mi cuenta y de «Archivos» (ni PDF), copy «Vuelve a elegir esta foto.» (M1 oracle, a sati). Pendiente para T2355: album.spec.ts:67,97 (nombre `Subir` exact) y medios-csp-wcag:192-201 (ya señalados por oracle).

## Hallazgos (producción NO tocada)
- INFO-1: las filas SKIPPED por «No cabe: el álbum solo admite N fotos más.» muestran «Reintentar» (retryable) aunque el álbum quede lleno; reintentar fallaría de nuevo. Decisión de diseño de sati (§3.6) a confirmar; no bloquea.
- INFO-2: escena con el driver fake devuelve imagen 1x1; la medición de la escena a 320 (280 px) es de layout, no de una imagen real.
- Sin defectos MEDIA/ALTA. Sin [x], sin push, sin test:gate, sin stash.
