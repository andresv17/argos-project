# Informe /trinity T3658 — contacto del lector del QR (Bloque G, [GH:#141])

Fecha: 2026-12-11. Alcance: commits 6d7611e (T3653), 3165683 (T3654), a9aaa55 (T3655). Solo lectura: sin cambios en `src/`, `tests/` ni contratos; sin suites. Marcos: OWASP Top 10 2021, OWASP API Top 10 2023, CWE.

## Resumen por severidad
CRIT 0 · ALTA 0 · MEDIA 2 · BAJA 3 · INFO 5. No hay CRIT ni ALTA: no bloquea a /oracle (T3660).

## Hallazgos

### M-01 MEDIA — Sin tope por ficha: el limitador es solo por IP+token y el aviso a titulares no se coalesce (CWE-770, OWASP API4:2023 consumo irrestricto)
- `src/application/use-cases/finder-contact-use-cases.ts:58-61`: el cupo (3/h) es por `limit_key` = IP(/64 en IPv6)+token. Quien tiene el token (la placa es pública por diseño) y rota IPs, o tiene un bloque IPv6 mayor que /64, escribe filas ilimitadas (hasta ~440 puntos de código cada una, 45 días) en `pet_finder_contacts`.
- `src/application/use-cases/qr-notifications.ts:100`: `dedupeKey: contactId` sin coalescer, a todos los titulares. Cada fila aceptada es una notificación `QR_CONTACT_LEFT`: inunda el centro de notificaciones del dueño y de los co-propietarios.
- Recomendación: tope global por ficha (p. ej. N filas vigentes o N por hora/pet) en la misma transacción, que ya bloquea la ficha (`:51`), y/o coalescer el aviso por ficha y hora como `QR_SCANNED`. Decisión de producto de Neo si cambia D23-14 (el contrato fija 3 por IP y token).

### M-02 MEDIA (pendiente de verificación) — La vista del titular aún no existe: no se puede verificar que la nota se muestre como texto plano (CWE-79, OWASP A03:2021)
- Búsqueda en `src/presentation/web`: solo `notification-center-logic.ts:212-214` menciona `QR_CONTACT_LEFT` (texto fijo con `petName`, sin datos del lector; correcto). No hay consumidor de `GET /api/pets/:petId/finder-contacts` (T3656 pendiente) ni acciones leído/borrar.
- El saneo de entrada es correcto (ver positivos) pero es defensa en profundidad; la salida debe renderizarse con el escape por defecto de React (nunca `dangerouslySetInnerHTML`), `white-space: pre-wrap` para la nota, sin autolink ni `href`/`tel:`/`mailto:` generados desde `contact`/`note`. Exigir como criterio de T3656 y revisar en la revalidación.
- Las acciones de titular (leído, borrar; contrato 0.2.0 DRAFT) no están implementadas: la comprobación IDOR de ellas (404 a no titulares sobre `id` de contacto, ámbito por `pet_id`) queda pendiente para /trinity tras T3656.

### B-01 BAJA — La huella `limit_key` (IP+token) vive más de 2 h: depende del barrido diario (CWE-359, minimización RGPD)
- `src/application/use-cases/maintenance-use-cases.ts:716` (`purgeFinderContacts` dentro de `runMaintenance`) y `src/domain/emergency/finder-contact.ts` (`QR_CONTACT_LIMIT_KEY_RETENTION_HOURS = 2`). La anulación corre con el barrido, no a las 2 h exactas: la HMAC de IP+token puede persistir hasta ~26 h (cadencia diaria + 2 h). Documentación y migración dicen «pasadas 2 h». Impacto bajo (HMAC con secreto, ligada al token), pero la afirmación no es exacta; ajustarla o anular la clave al leer la ventana.

### B-02 BAJA — El secreto HMAC del limitador se reutiliza (separación solo por prefijo) y la IP desconocida comparte cupo (CWE-323/CWE-1240 principio de separación de claves; CWE-400)
- `src/infrastructure/http/routes/emergency.routes.ts:349` (`deps.sharing?.ipHmacSecret ?? deps.auditHmacSecret`) y `src/infrastructure/http/finder-contact-limit-key.ts:14`: misma clave que el limitador de escaneo y el de compartidos; el dominio `qrc23:` evita la correlación entre tablas pero no hay clave propia. Aceptado por el arquitecto; recomendable derivar subclave (`HMAC(secret,'qrc23')`) en una mejora futura. La caída a `auditHmacSecret` es un riesgo de reutilización en despliegues sin `sharing`.
- `finder-contact-limit-key.ts:12` + `client-ip.ts` (`normalizeClientIp`): IP ilegible/vacía = `unknown`; con `trustProxy` mal configurado (`server.ts:290`) todos los lectores colapsan en una sola clave y un atacante agota las 3 plazas/h del token (también ocurre con un NAT de operador). Es el trade-off «falla cerrada» declarado; aceptar o mitigar en operación.

### B-03 BAJA — El saneo no bloquea dominios sin esquema (CWE-1021/enlace de phishing en texto, OWASP A04:2021)
- `src/domain/emergency/finder-contact.ts:41` (`LINKS`): rechaza `esquema://`, `www.`, `javascript:`/`data:`/`mailto:`/`tel:`/`sms:`/`file:`, `&#`, `&lt`, `&gt`; acepta `evil.example/login`, `bit.ly/x`, `wa.me/…`. Los autolinkers de sistemas operativos o clientes pueden volverlos pulsables. Mitigación en T3656: no autolinkear y mostrar aviso «no abras enlaces desconocidos» (ya cubierto por M-02).

### I-01 INFO — Falsos positivos del filtro de enlaces
- `finder-contact.ts:41`: `\b(?:…|tel|sms|file|data):` rechaza «Tel: 300…» o «Data: …» en `contact`/`note` con 422 sin pista (el 422 no refleja valor, correcto). Posible fricción para lectores legítimos; valorar con /sati un mensaje de campo.

### I-02 INFO — 403 en vez de 404 para visibles no titulares
- `finder-contact-use-cases.ts:104` responde 403 `ERR-ACC-FORBIDDEN` a miembros/cuidadores que ya ven la mascota (así lo fija el contrato 0.1.1, línea `'403'` del GET) y 404 uniforme a quien no ve la mascota (`:103`, `requireReadablePet`). No expone el contacto ni nada nuevo; difiere del criterio «404 a no titulares» del encargo. Coherente con contrato aprobado; no es IDOR.

### I-03 INFO — Orden de respuesta del POST verificado
- `finder-contact-use-cases.ts:51-61`: 404 (token inválido/apagado/guarda) → 422 → 429, en una transacción con `FOR UPDATE` de la ficha (serializa envíos; sin carrera 4 de 4). Valor-1/valor/valor+1: 3 aceptados, 4.º 429 con `Retry-After` desde la fila más antigua de las 3 (`:60`, mínimo 1 s); rechazados 404/422 no suman. Contador previo 30/min por IP (`emergency.routes.ts:113`, `onRequest`) corre antes de todo y devuelve 429 uniforme sin datos.

### I-04 INFO — Oráculo de tiempo 404
- Token inexistente vs ficha ON con guarda fallida (`:52-53`, consulta extra `loadCardState`): diferencia de tiempo mínima (CWE-208); mismo comportamiento que la lectura pública ya existente. Sin acción.

### I-05 INFO — 413 y JSON roto
- 413 por tope de 8192 bytes se emite antes de resolver el token (`emergency.routes.ts:~132`): no filtra nada. JSON roto, con parser de buffer crudo (`app.ts:116`) y `jsonBody` → 422 tras resolver el token, sin eco ni fragmento en logs.

## Verificación de los siete puntos del encargo (resultado)
1. Spam: cupo 3/h por IP+token dentro de la transacción; orden 404→422→429 correcto; 429 con `Retry-After` (`sendPublicProblem`, `emergency.routes.ts:68-73`). Brecha: M-01.
2. XSS/saneo: esquema cerrado (`finder-contact.ts:80-90`, rechaza claves ajenas incluida `__proto__`), NFC, rechazo de `<>` (incluidos anchos completos), enlaces tras NFKC, Cc/Cf/bidi/invisibles (`isRejectedChar`), marcas apiladas, 422 solo con nombre del campo. Nota sin vista aún: M-02.
3. IDOR: el listado exige `requireReadablePet` (404) y `titularsOf` (403 al visible no titular, I-02); lista ordenada por `pet_id` del path, sin `limit_key`/`id`/`expiresAt` en la vista (`:86-90`, `:107`). POST público responde `{received:true}` fijo.
4. Enlaces: ninguno en la notificación (`params` solo `petName`/`occurredAt`, `qr-notifications.ts:101`; texto fijo en `notification-center-logic.ts:212`). Enlaces en la nota: B-03, M-02.
5. Exposición del dueño: 202, 404 y 429 sin datos del dueño ni de la mascota (cuerpo fijo; `PUBLIC_PROBLEM_INSTANCE` constante).
6. Logs: `contact`, `displayname`, `note` presentes en `SENSITIVE_FIELDS` (`cloud-logging.ts:99`, comparación en minúsculas `:146`); el token queda oculto por `EMERGENCY_PATH_PATTERN` (cubre `/api/emergency/<token>/finder-contact`); existe prueba de volcado de logs (`t3653…api.spec.ts:112`). Sin hallazgo.
7. HMAC: prefijo `qrc23:` + IP normalizada (IPv6 a /64 por `normalizeClientIp`) + `token_hash`; la IP no se guarda en claro (solo `limit_key`, migración 0067 con CHECK de 64). Clave compartida: B-02; vida de la huella: B-01.

## Comprobación de alcance
La auditoría no modificó `src/` ni `tests/` (`git status --short` sin cambios en esas rutas por este trabajo).
