# Bitácora Incremental — Morpheus (`/morpheus` — Capitán y Orquestador SDD)

> **Regla Write-Ahead Log:** Cada vez que `/morpheus` coordine la cola de tareas (`specs/001-pet-health-tracker/tasks.md`), despache una misión a la tripulación o consolide un reporte para **Neo**, debe añadir una entrada fechada al final de este archivo antes de responder en el chat.

---

> Rotada el 2026-12-13 (cierre 023). Entradas completas en claude/archivo/log-morpheus-hasta-023-2026-12-13.md. Esta bitácora conserva las últimas 200 líneas.


## 2026-12-11 — Oracle R6 revalidación PASS (6cd64b1). R6 cerrado para [x] de Neo.
- Architect email-transactional 0.1.3 DRAFT para R5 en curso.

## 2026-12-11 — Architect email-transactional 0.1.3 DRAFT (a477109); consolidado a Neo con R5/R6 y decisiones

## 2026-12-11 — Directiva Neo 273: firma 0.1.3, [x] R6, backlog BF-023-03; despacho R5 (keymaker) con C-1

## 2026-12-11 — Keymaker R5 T3767..T3769 y C-1 (3cf297d, cbcc256, 42769e5, 737ae70)
- Pendientes: endpoint de Novedades sin contrato (architect), reserva NEWS_PUBLISHED vs contrato (k)(4), lock T3770, oracle T3782, rama cierre C-1.

## 2026-12-11 — Architect contratos Novedades (546f5db): admin-novedades-notice 0.1.0 y email-transactional 0.1.4 DRAFT
- Pendiente firma de Neo (2 contratos) y lock T3770, rama C-1 en curso.

## 2026-12-11 — Rama R5 cierre (74caf4d): APROBADO CON CONDICIÓN (C-3 bump versión legal al cierre). C-1 cerrado. Pendiente lock T3770 y oracle T3782.

## 2026-12-11 — Lock T3770 (1925bb8): 0 CRIT, 5 MEDIA, 3 BAJA, 9 INFO. Keymaker corrige M-01 y M-04; M-02/M-03 y M-05 a Neo/architect.

## 2026-12-11 — Oracle R5 T3782 PASS CON CONDICIONES (b48ce13); consolidado a Neo

## 2026-12-11 — CIERRE DE SESIÓN (orden de Neo)
HEAD b48ce13, 283 sobre origin/main, sin push. Logos detenido. 43 entradas sin commitear incl. 5 archivos de src/tests editados por Neo. Handover actualizado.

## 2026-12-11 — Inicio de sesión (Neo: "inicia sesión")
- Leídos handover, bus y log. HEAD b48ce13, rama 023, sin push. Logos no activo (Manual Mode).
- Pendiente: 9 decisiones de Neo (R5) y 5 archivos src/tests editados por Neo sin commitear.

## 2026-12-11 — Logos encendida por Neo (directiva iter 275/300)
- Neo firmó admin-novedades-notice 0.1.0 y email-transactional 0.1.4, marcó [x] T3767..T3770 y T3782; decisiones 4-9 resueltas (sin step-up; 400 CONFIRM-REQUIRED; M-02 día civil; M-03 aceptado; Tipi; envío async).
- Acción: commit local de firmas; despacho keymaker (ruta Novedades async, M-02, Tipi), luego R7 (T3774 doc /link, T3775, T3784, T3776). Sin push.

## 2026-12-11 — Directiva Neo (Logos, decisiones 1-4)
- 1) Acepta ruta síncrona 0.1.0 (DEV-R5-SYNC). 2) Unificar Manada->Tipi en terms.ts (respetar Escena/Asistente). 3) Mantener Resend (Free en local, Pro al superar 100/día); verificar List-Unsubscribe-Post y Svix en cuenta real antes de T3624. 4) Autoriza keymaker a añadir contenedores de secretos en secret_manager.tf, iam.tf y deploy-argos.yml (sin apply ni push).
- Próximo: keymaker (terms.ts, T3774 infra), luego T3784 y T3776 (oracle).

## 2026-12-11 — Oracle 4b75b3a/1c8965a PASS CON CONDICIONES (a4de5c6)
- Condiciones: T3774 [HUM] (apply y versiones antes de desplegar con Resend); PetsPage «asignada»→«asignado» al soltar el archivo.
- INFO-2: renombrado de exclusión logging fuerza destroy/create; revisar en plan de Neo.
- Siguiente: keymaker T3784 (v46), luego oracle T3776.

## 2026-12-11 — Estado T3784/T3776
- 3ed47af v46 compilado (oracle PASS CON CONDICIONES f77f72a). dab1b7b migración imports v45→v46 (oracle en curso, ac7d2afaca6fe958d). Pendiente: retiro de declaraciones manuales (sin lista explícita de tipos).
- T3776 bloqueado por T3778/T3779 (sin acta formal), T3774 [HUM], T3775 (Resend Free).

## 2026-12-11 — Directiva Neo 1-5 (Logos)
- BAJA-2 aceptada (sin acta extra). T3774 [HUM] pre-despliegue. PetsPage 560 autorizado. Commit docs bitácoras + tasks.md. [x] T3775, T3778, T3779 por Neo.
- Mision: architect lista tipos → keymaker retiro T3784 + PetsPage; cerrar T3776; arrancar Bloque H (T3670 keymaker diag, T3671 sati).

## 2026-12-11 — Directiva Neo 1-7 (Logos)
- QR-1; compartir a dueño/co-propietarios/cuidador; mascota fallecida «En memoria» sin QR; microchip apagado, fecha encendida; OK PetCardDownload.tsx y PetsPage; prototipo sati aprobado; note vacío omitido por servidor (sin contrato nuevo). [x] T3670, T3671.
- Orden: keymaker note omitido → oracle 461aa91 (en curso) → keymaker Bloque H T3672..T3675 → auditorías T3676/T3677.

## 2026-12-11 — Directiva Neo Bloque H cerrado (Logos)
- M-02: aceptar y avisar en la ficha al desactivar. M-04: READER excluido, registrar en REQ-CAR23-005. ADMIN incluido. [x] T3672..T3677 por Neo. Pendiente HUM T3790 (QR con movil).
- Siguiente: keymaker M-02 aviso + M-04 spec + commit tasks.md; Bloque I: T3691 sati prototipos y T3690 keymaker diag.

## 2026-12-11 — Directiva Neo iter 286 (Logos): Bloque I decisiones + 3 ajustes UX
- A1 confirmado (Neo marcó [x] T3670..T3677). A2 aceptadas. B1 no recomprimir en servidor. B2 aprobados 4 puntos (cuota 10 por cuenta/enlace/día). B3 multipart acotado a POST /care-links/photo. B4: foto opcional, miniatura 80 px, «foto», tarea no hecha hasta reintentar o sin foto, cámara y galería, /rama texto retención, borrado por dueño diferido.
- UX: pestaña propia «Carné» (?tab=carne) junto a QR; quitar intro de PetCardDownload.tsx:20; PetForm edición: foto al inicio junto a URL del avatar.
- Orden: architect ajusta care-action-photo 0.1.0 DRAFT para T3692; keymaker 3 ajustes UX; oracle revalidación corta; luego ceder turno.

## 2026-12-11 — Directiva Neo iter 286+ (Logos): decisiones 1-8
- BAJA-1 aceptada. Propuesta B4 (Reintentar/Marcar sin foto/Cancelar) aceptada. Lectura: cuenta solo sus fotos; VIEW_ONLY ninguna. hasPhoto diferido. /rama texto retencion ya. D23-12 corregir (architect). Pestaña Carne para todos salvo READER. T3692 firmada (APPROVED) y [x].
- Orden: architect commit firmas + D23-12; rama texto; luego keymaker T3693..T3697; oracle; audits T3698..T3700.

## 2026-12-11 — Bloque I implementado (keymaker a0dadc97)
- T3693 d79c4b1, T3694 eebfc70, T3695 da6d1a6, T3696 2860278, T3697 3881e05. Apagado por defecto: ARGOS_CARE_PHOTO_ENABLED (servidor) y CARE_PHOTO_UI_ENABLED=false (UI). Textos retención pendientes de Neo. H-RAMA-FOT-03 (Política) pendiente Neo.
- Auditorías: oracle T3693..T3697, trinity T3698, rama T3699; luego oracle T3700.

## 2026-12-11 — Directiva Neo Bloque I (Logos): decisiones 1-8
- MEDIA-2 a) purgar al deshacer. ALTA-3 sí (texto Política para bump legal de cierre). Textos retención aprobados (quitar _PENDING). BAJA-1 415 aceptado. H-ORC-FOT-01 cerrar antes de activar. PG real vía CI o TEST_DATABASE_URL antes de activar. [x] T3693..T3700 marcados por Neo; commit tasks.md + registro en commit aparte. Activación apagada.
- Orden: keymaker (MEDIA-2, _PENDING, H-ORC-FOT-01); rama+architect (texto Política); sati T3711; luego keymaker T3710 (Bloque J).

## 2026-12-11 — Directiva Neo Bloque J (Logos): decisiones 1-11
- Lista a) todas, tope 10, subruta por guion, fecha en letras, alta desde Mi cuenta, indicador MINOR/MAYOR, versión inexistente, encabezado 2-3 líneas, content/novedades.json, Morpheus redacta contenido (revisión final), B-1..B-3 incluidos.
- Orden: rama revisa localStorage nota; sati ajusta subruta; keymaker implementa Bloque J completo (sin bump aún); auditorías; oracle.

## 2026-12-11 — Directiva Neo Bloque J cierre (Logos): decisiones 1-5
- H-ORC-NOV-01 reformular copy 1.3.0 condicional. H-ORC-NOV-02 mantener localStorage (nota rama). B-10 quitar Suscríbete. M-1 nota architect en 0.1.0 (sin cambio funcional). 7051a6b aceptado. [x] T3712..T3717 por Neo.
- Orden: ajuste menor J (keymaker), M-1 (architect), nota rama; luego Bloque K T3730..T3734. NO bump 1.4.0 ni test:gate hasta cerrar K.

## 2026-12-11 — Directiva Neo Bloque K cierre (Logos)
- K aceptado H-ORC-K-01 como BAJA. [x] T3730..T3734 por Neo. Commit docs (tasks, bus, bitácora). /rama borrador consolidado T3808 (sin bump TERMS_VERSION). T3791 gates rápidos; lista final [HUM] para Neo. NO test:gate, NO bump 1.4.0, NO push.

## 2026-12-11 — Directiva Neo cierre (Logos, iter 298/300): decisiones 1-5
- Trazabilidad estricta: exclusión acotada IDs proceso; anotar resto (keymaker). H-CONS-01: copia «La ven el titular o co-propietario de la mascota y quien la subió». H-CONS-03 sí en Política. Marcas 4a-4f aprobadas (borrador abogado). TERMS/PRIVACY un bump consolidado (preparar 0.2.0 en borrador).
- Quedan 2 iteraciones de Logos: próximo informe debe ser final.

## 2026-12-11 — CIERRE DE SESIÓN (orden de Neo)
HEAD ab7dce6, 392 sobre origin/main, sin push. Logos PAUSE_NEO 300/300 (no tocado). WIP de Neo sin commitear (5 archivos). Bloques H, I (apagado), J, K cerrados; trazabilidad estricta CUMPLE 201/201. Pendiente: decisiones 1..4 de Neo, [HUM], bump 1.4.0 y test:gate solo tras su orden. Handover actualizado.

## 2026-12-11 — Inicio de sesión
- Leídos handover 2026-12-11, bus, entorno y git. HEAD 6bf94ef, WIP de Neo intacto (5 archivos), Logos no tocado. Sin despachos.

## 2026-12-11 — Logos encendida
- logos.json auto-inicializado 0/10 IN_PROGRESS. Directiva: reportar estado. Sin despachos; reporte = el de inicio de sesión (decisiones 1..4 y HUM pendientes).

## 2026-12-11 — Decisiones 1..4 de Neo (Logos, iter 2)
- H-CONS-12: 0.3.0 (0.2.0 ya vigente). Foto: visible en selector del cuidador e historial del dueño. A1..A10 a revisión legal externa. Sección 4 con T3808. Registrado en borrador consolidado (sección «Decisiones de Neo»). Sin src, sin [x], sin push.

## 2026-12-11 — Rechazo visual de Neo
- Neo rechaza estilo de /novedades (Bloque J) y carné (Bloque H). Orden: /sati rehace prototipos desde ADN-superdesign.md y tailwind.config.ts, capturas 320/1024/1280 antes de keymaker. Sin src, sin bump, sin test:gate, sin push.

## 2026-12-11 — Ajuste de copy de Neo
- Eliminar el texto de cabecera de /novedades (NovedadesPage.tsx:20 y prototipo index.html:16). Enviado a /sati (agente a1ee9bfdf4f524697) dentro del rediseño. Sin src.

## 2026-12-11 — Rechazo visual 2 de Neo
- Neo rechaza crema dominante y mezcla verde/crema. Devuelto a /sati: dos alternativas (A/B) por pieza, capturas 320/1024/1280, sin src.

## 2026-12-11 — Contraste lima
- A y B casi idénticas (diferencias: cabecera, anillo, hover). Neo pide contraste lima: /sati entrega C. Sin src.

## 2026-12-11 — Elección B
- Neo: B con anillo lima. Keymaker porta B a src (commit local, gates etapa 1). Pendiente /oracle y escaneo real del QR.

## 2026-12-11 — Orden estética ambos portales
- Ring terracota→lima en todo; chat IA a paleta Superdesign (fondo, burbujas usuario/asistente). Sin texto de cabecera. Cola: sati mapea paleta chat desde ADN; keymaker aplica; oracle valida. Espera commit de keymaker del port B.

## 2026-12-11 — Port B entregado
- e0e3ea4 (keymaker). Oracle en curso. Sati: paleta chat. Anillo lima global después del veredicto.

## 2026-12-11 — Oracle e0e3ea4
- PASS. Fallos ui-invitation-logs preexistentes (INV-AUTH2-002): deuda antes de test:gate. Keymaker: anillos decorativos a lima; foco terracota.

## 2026-12-11 — Inventario anillos
- 0 decorativos con ring-terracota; 166 de foco. Consulta a Neo sobre border/bg terracota de selección.

## 2026-12-11 — Orden de Neo
- Solo anillos. Sin decorativos terracota: no se cambia nada más. Chat IA sigue pendiente de elegir A o B.

## 2026-12-11 — Chat aprobado
- Familia A. Keymaker aplica cambios de estética en AssistantChat y SharedAssistant. Commit local; luego oracle.

## 2026-12-11 — Chat aplicado
- 8365581. Oracle en curso. Decisión de Neo: hover Enviar.

## 2026-12-11 — Texto de Novedades
- 1.3.0 publicada solo con foto y enlace veterinario. Carné y correo (023) van en 1.4.0 (sin bump). Asistente: 022 desplegado según commits (driver real). Propuesta de texto enviada a Neo; 024 sin spec en specs/. Sin cambios en content/novedades.json.

## 2026-12-11 — Pedidos de Neo
- Foto cuidador: pedido habilitar; alcance pendiente (local/prod). Tarjeta vacunación: sati prototipo (vacunacion-a.html). Novedades: texto final pendiente de alcance foto.

## 2026-12-11 — Activación foto y tarjeta aprobada
- Orden Neo: activar foto cuidador en todo; tarjeta vacunación aprobada. Keymaker en curso (2 commits). Oracle después. Riesgos abiertos reportados a Neo.

## 2026-12-11 — Emergencia activa verde
- Origen: 964219c (feat 020). Propuesta rojo. Pendiente aprobación Neo.

## 2026-12-11 — Insignia hero
- Encolado a keymaker: Emergencia roja (danger), tras commit 2.

## 2026-12-11 — 3 commits entregados
- 60abfdc, fc2c5f9, f8e9fca. Oracle en curso.

## 2026-12-11 — Correo invitado hasheado
- Diseño: solo HMAC del correo. Sin localizar la pantalla donde se ve el hash. Pedido a Neo la ubicación exacta.

## 2026-12-11 — Foto ON por defecto
- Keymaker a27fd23: default ON. Corregido: H-ORC-FOT-01 cerrado (log-oracle 1959).

## 2026-12-11 — b2eb19c
- Oracle en curso. Comentarios desfasados pendientes.

## 2026-12-11 — Oracle b2eb19c
- PASS CON CONDICIONES. Comentarios desfasados a corregir. Correo cifrado: pendiente confirmación.

## 2026-12-11 — Foto de la acción sin borrado
- Regla: historial permanente; ven dueño y quien la subió. Architect en docs; keymaker después.

## 2026-12-11 — Decisiones foto
- Propietarios; sigue asociada a la rutina; default autoría genérica. Architect ajusta docs.

## 2026-12-11 — Respuestas de Neo
- b sí, c aprobado, d cifrado sí, e forest (ya es el Button), f no push. Architect a6050cf en docs.

## 2026-12-12 — Firmas
- 0.2.0 foto y email-invitations 0.2.0 APPROVED. Trinity valida cifrado; luego keymaker.

## 2026-12-12 — Commits foto y cifrado
- 3ea27b9 y 62f19db. Oracle en curso.

## 2026-12-12 — Decisiones 4 puntos
- Deshacer borra; textos aprobados; PG obligatorio pre-deploy; secreto ENC_KEY vía /link.

## 2026-12-12 — Inicio de sesión
- Lectura de bus, handover 2026-12-11, tasks 023 y git. Rama actual perf/audit-quick-wins-023 @ 5ca0e15 (5 commits perf/audit sobre 3bcf6c5). WIP de Neo sin commitear (FinderContactsPanel, finder-contact-texts, notification-routes, t3656). Sin tocar logos.

## 2026-12-13 — Logos encendida por orden de Neo
- Canal reanudado de PAUSE_NEO a IN_PROGRESS (iteracion 4/200). Mensaje de cierre escrito en el canal: [HUM] cerrado en 7dd3c0e, plan de cierre 023 (T3794, T3791, T3792, T3793, T3796) y pasos de Neo para PG real y terraform. Sin push, sin test:gate, sin bump.

## 2026-12-13 — Cierre de sesión
- HEAD 023 @ a62f371 sin push. test:gate limpio (14576 pass, 0 fail). /oracle etapa 2 PASS CON CONDICIONES. Handover en claude/handover-morpheus-2026-12-13.md.
- Bloqueo de push: 3 contratos APPROVED sin trackear (admin-users-0.1.3, account-email-verification-0.1.0, auth-password-reset-0.1.1) que compile-contracts.sh referencia; specs/** y WIP de Neo sin commitear.
- Desliz propio: leí logos.json (solo lectura, estado OFF) en modo manual durante el cierre. Sin escritura.

## 2026-12-13 — Despertar
Sesión iniciada por Neo. Estado verificado en disco: rama 023 @ a62f371, 456 commits sobre origin/main, sin push. Sin cambios de código desde el handover. Bloqueo de push vigente (3 contratos APPROVED sin trackear, specs/** y WIP de Neo sin commitear). Espero decisión de Neo sobre commits.

- 2026-12-13 morpheus: ensayo PG real 0067..0077 (Docker, postgres:16, TLS autofirmado con NODE_EXTRA_CA_CERTS, sin cambiar la validación sslmode=require): 77 migraciones aplicadas, 2.ª corrida sin pendientes, 0077 con reserved_until/deletion_reason/índice parcial. Suites PG 023 (6 archivos): 80/80 verdes. Log: claude/ensayo-pg-0067-0077-2026-12-13.log.
- 2026-12-13 morpheus: push 023 a origin; PR #185 en borrador (sin merge). Oracle Bloque G PASS CON CONDICIONES. Terraform bloqueado (ADC y secretos) pendiente de Neo.
