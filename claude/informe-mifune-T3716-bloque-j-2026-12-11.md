# Informe Mifune — T3716 · Feature 023, Bloque J (Novedades), filtro KISS

- **Fecha:** 2026-12-11
- **Rama:** `023-invitaciones-carne-novedades`
- **Alcance:** `efec0ee..2646ea2` (T3712 `efec0ee`, T3713 `6761b6d`, T3714 `508369c`, B-1..B-3 `930fdb0`, suites `2646ea2`) y `301282a` (bitácora keymaker).
- **Modo:** solo lectura de código, contratos y specs. Sin cambios en src, tests, contratos ni `tasks.md`. Sin `[x]`, sin push.
- **Cómo se revisó:** lectura de los diffs de los cuatro commits de código, de `content/novedades.json`, de los contratos `admin-novedades-notice-0.1.0` (APPROVED, firma 2026-12-11) y de `spec.md` (REQ-NOV23-001..005). Búsqueda de usos de cada export fuera de su archivo (`rg`/`grep`).

## Veredicto

**APTO CON AJUSTES MENORES.** 0 CRIT, 0 ALTA. Una MEDIA (documentación del contrato frente al comportamiento del servidor). El alcance es razonablemente mínimo: los cuatro módulos de dominio/vistas responden a requisitos concretos. Lo que sobra son unas pocas capas de envoltura, un par de exports sin uso y una constante duplicada.

Lo que se verificó y está bien:
- **Sin formulario público.** `NovedadesPage.tsx` y `NovedadesFooterLink.tsx` no contienen `<form>`, `<input>` ni `<textarea>`. El bloque «Suscríbete» es solo texto y un enlace a Mi cuenta (`/cuenta?tab=preferencias`) o a `/login`.
- **Sin dependencias nuevas.** Ningún commit toca `package.json`. El único cambio de infraestructura es `Dockerfile` +1 línea (`COPY content content`), necesario para empaquetar el JSON.
- **Contratos sin cambios.** Ningún commit del alcance toca `specs/**/contracts/**` ni `src/generated/**`. El contrato `admin-novedades-notice` 0.1.0 está en `APPROVED` (firmado por Neo 2026-12-11) y su tipo generado existe en `src/generated/v46`.
- **Sin lista de correo diferida.** Coherente con T3716 y con D23-26 / R5 (T3768). No hay rastro de una lista «diferida» en el código.
- **Indicador entre pestañas justificado.** `novedades-seen.ts` usa un evento propio además del `storage`. Es necesario: el pie de `AppShell` está montado en la misma pestaña mientras se abre `/novedades` dentro del portal, así que sin el evento el punto no se apaga al instante. Se mantiene.
- **Validación del aviso por catálogo no duplica la lógica del 0.1.0.** `parseBody` sigue validando forma, longitud y `confirm` según el contrato. La comprobación contra `novedadesCatalog` es un paso aparte y solo añade "la versión existe" y sustituye el titular. No hay segunda copia de la regla de versión.

## Hallazgos

### MEDIA

**M-1. El servidor descarta el `headline` del cuerpo sin que el contrato lo diga.**
`src/application/use-cases/novedades-notice.ts`: cuando hay catálogo, `headline = published?.headline ?? parsed.headline`. El cuerpo exige `headline` (1..120 caracteres, 422 si falla) y luego se ignora si la versión está en el catálogo. Un cliente que envíe otro titular recibe 200 y el titular del catálogo, sin aviso.
- Es coherente con B-2 (el titular es el de la página), pero el contrato 0.1.0 describe `headline` como «Titulo breve de la version» que se envía, no como un campo decorativo.
- **Recomendación (sin tocar código):** `/architect` añade una frase al README de contratos o al `change_note` del 0.1.0 que diga que con catálogo el titular es el publicado y el del cuerpo solo se valida. Alternativa de recorte si Neo lo prefiere: en una versión siguiente del contrato, quitar `headline` del cuerpo (`{version, confirm}`); eso elimina también el campo que la UI envía (ver B-6). Requiere firma de Neo porque el contrato ya está APPROVED.

### BAJA

**B-1. Constante muerta y duplicada: `NOVEDADES_HEADLINE_MAX`** (`src/domain/novedades/novedades.ts:24`).
Su valor es 120 y repite `NEWS_HEADLINE_MAX` de `src/domain/email/news-template.ts`. No se usa en ningún sitio (solo se declara). **Recorte:** borrarla. Si hiciera falta la validación de longitud en la página, importar `NEWS_HEADLINE_MAX`.

**B-2. Envoltura de ruta redundante: `src/presentation/web/pages/NovedadesRoute.tsx`.**
`NovedadesBySession` solo elige `NovedadesPage variant="portal"` o `variant="public"` según `useSession()`. `NovedadesPage` ya llama a `useSession()` (línea `const { status } = useSession()`), así que puede elegir la variante él mismo.
**Recorte:** en `App.tsx` usar `<NovedadesPage />` directamente en las dos rutas; dentro de `NovedadesPage`, `const portal = status === 'AUTHENTICATED'`. Se borra `NovedadesRoute.tsx` y la prop `variant`. Afecta a `tests/unit/novedades/t3713-ruta-novedades-023.spec.ts` (importa `NovedadesBySession`); hay que reescribir ese caso, no la regla. **No cambia el comportamiento**: `PortalLayout` ya decide el marco con la misma condición de sesión.

**B-3. Exports sin uso fuera de su archivo.**
- `NOVEDADES_PAGE_MAX` (`novedades.ts:22`): solo se usa dentro de `visibleNovedades`. Dejar de exportarla.
- `NOVEDADES_FOOTER_CLASS` y `NovedadesFooterLinkView` (`NovedadesFooterLink.tsx`): solo se usan en el propio archivo y en los tests de marcado. Dejar de exportar `NOVEDADES_FOOTER_CLASS`; `NovedadesFooterLinkView` puede quedarse exportada solo si los tests la necesitan (hoy sí).
- `NovedadesRoute` (tipo, `NovedadesPage.tsx`): exportado solo para tests; no bloquea nada.

**B-4. Doble `try/catch` y tres funciones de versión en `novedades-seen.ts`.**
`storage()` ya envuelve `window.localStorage` en `try`; `readSeenVersion` y `markVersionSeen` añaden otro `try` cada una. `compareVersions` (en `novedades.ts`) solo se usa en `markVersionSeen`, y `hasNewMinorOrMajor` repite el parseo de `major.minor`.
**Recorte:** un solo `try` por función pública; `markVersionSeen` puede usar `compareVersions(current, version) >= 0` tal cual (ya lo hace) y dejar `hasNewMinorOrMajor` como única comparación de MAYOR/MENOR. Ahorro: unas 8 líneas. Sin cambio de comportamiento.

**B-5. Dos formateadores de fecha civil con el mismo nombre.**
`formatCivilDate` en `src/domain/novedades/novedades.ts` (salida «18 de diciembre de 2026») y `formatCivilDate` en `src/presentation/web/care-history.ts` (salida `dd/mm/aaaa`). No se pueden fusionar sin cambiar salidas, pero el mismo nombre con formatos distintos induce errores.
**Recorte:** renombrar el de Novedades a `formatCivilDateLong` (o similar). Coste nulo.

**B-6. `NovedadesNoticeBlock` y su cliente: tipo de respuesta reescrito a mano.**
`src/presentation/admin/novedades-notice-api.ts` define `NoticeResult { sent, cap, capReached, failed }` a mano, cuando `src/generated/v46` ya exporta `NovedadesNoticeResult` (lo usa `novedades-notice.ts`). Riesgo de deriva si el contrato cambia.
**Recorte:** `export type NoticeResult = components['schemas']['NovedadesNoticeResult']` (importando del generado como hace el caso de uso). Mantener `parseNoticeResult` como validación de runtime.

**B-7. `novedadesCatalog` opcional en `ApplicationDeps`: apertura por defecto.**
`src/application/use-cases/use-case-support.ts`: si la composición no inyecta `novedadesCatalog`, la validación de versión se omite en silencio. Hoy solo `server.ts` lo inyecta (con `NOVEDADES`), así que en producción está bien, pero es un fallo abierto.
**Recorte:** hacerlo obligatorio en la composición de producción (o un test de `createProductionApp` que compruebe que lo recibe). Tocar las pruebas ajenas que construyen `deps` sin catálogo es el coste; no es necesario para T3716.

**B-8. Prop `showNoticeBlock` atravesando `EmailParametersCard`.**
`ParametersPanel.tsx` pasa `showNoticeBlock={showAdminReset}`, y `EmailParametersCard` lo reenvía solo para renderizar `NovedadesNoticeBlock` dentro de su `Disclosure`. Además `EmailField` cambia su tipo `Omit<CardProps, 'params' | 'showNoticeBlock'>`. Es churn sin beneficio.
**Recorte:** pasar el bloque como `children` del `Disclosure` desde `ParametersPanel`, o aceptar la prop tal cual. Y usar `canSeeAdministrators(self)` en lugar de `showAdminReset` para el gate: el nombre `showAdminReset` no describe lo que controla (es el mismo `SUPER_ADMIN`, pero el nombre engaña).

**B-9. `NovedadesFooterLink` envuelve un único enlace en `<nav aria-label="Novedades">`.**
Un landmark de navegación para un solo enlace añade ruido a la lista de regiones del pie. `LegalFooter` ya tiene su propio `<nav aria-label="Legal">`.
**Recorte:** usar un `<Link>` simple dentro del pie (o un `<div>`); conservar el texto «Novedades» y el `sr-only` del aviso de versión nueva, que sí es necesario.

**B-10. Lo añadido en la página pública (copy y bloque «Suscríbete»).**
`SubscribeBlock` y `NOVEDADES_TEXT.subscribe*`/`unsubscribe` añaden un bloque con texto, un enlace y una segunda nota. REQ-NOV23-001..005 no pide un bloque de suscripción en la página; D23-26 lo sitúa en Mi cuenta. Puede venir del prototipo (`claude/prototipos-023-novedades/`), que no he revisado en esta pasada.
**Recorte:** si el prototipo no lo tiene, dejar solo un enlace «Gestionar mi suscripción en Mi cuenta» (o eliminarlo) y quitar el párrafo de baja (la baja ya está en el correo, RFC 8058). Decisión de producto de Neo o de `/sati`; no es un fallo.

**B-11. Foco y título del documento en `NovedadesPage` (`useEffect` con `eslint-disable`).**
Se mueve el foco al `h1` en cada cambio de vista y se cambia `document.title`. Ni REQ-NOV23-001..005 ni `spec.md` piden el título de pestaña; el foco sí es una buena práctica de SPA, pero el `eslint-disable` de `react-hooks/exhaustive-deps` es deuda.
**Recorte:** si la ficha de accesibilidad de `/sati` no exige el título por ruta, quitar el `document.title` (unas 4 líneas) y dejar el foco. Dejar un comentario de por qué `routeKey` es la dependencia en lugar de `route`.

**B-12. Documentación del contrato 0.1.0 desfasada.**
El `change_note` del YAML dice «0.1.0 DRAFT (Architect 2026-12-11) … Compila a src/generated solo tras firma de Neo», pero su `status` y `approval` ya dicen APPROVED (firma de Neo 2026-12-11). El `NovedadesNoticeBlock` dice «APPROVED». Recomendación: que `/architect` actualice el `change_note` (texto documental, sin cambiar la versión).

### INFO

- **I-1.** Los dos estados de `NovedadesFooterLink` (`isNew` true/false) y los tres de `NovedadesView` (lista, versión, no encontrada) cubren los requisitos. No hay estados sobrantes.
- **I-2.** `LATEST_NOVEDAD_VERSION` (`novedades-content.ts`) y el parámetro `latest` por defecto del pie: se usa en producción y el parámetro sirve a los tests. Correcto.
- **I-3.** `visibleNovedades` con tope de 10 (`NOVEDADES_PAGE_MAX`) es decisión de Neo (las 10 más recientes). Hoy hay 1 entrada; el tope es código de una línea. Se mantiene.
- **I-4.** El patrón «vista pura + contenedor» (`NovedadesView` / `NovedadesPage`, `NovedadesNoticeView` / `NovedadesNoticeBlock`) sigue la convención de `param-ui`. No es sobreingeniería por sí mismo; no añadir más vistas puras.
- **I-5.** `hasNewMinorOrMajor` ignora parches (requisito REQ-NOV23-003). Correcto y testeado.

## Recortes propuestos, por orden de impacto

1. **B-2** eliminar `NovedadesRoute.tsx` y la prop `variant` (la página decide por sesión). Reduce una capa de tres a dos.
2. **B-1** y **B-3** borrar `NOVEDADES_HEADLINE_MAX` y dejar de exportar lo interno. Cero riesgo.
3. **B-6** reutilizar el tipo generado `NovedadesNoticeResult` en el cliente admin.
4. **B-4** y **B-5** consolidar `try/catch` y renombrar el formateador de fecha de Novedades.
5. **B-8** y **B-9** simplificar el paso de prop del bloque admin y el landmark del pie.
6. **B-10** y **B-11** solo si la ficha de `/sati` o el prototipo no los piden.
7. **M-1**, **B-7**, **B-12** son de contrato o de composición: los decide `/architect` con Neo, no se tocan en T3716.

## Lo que no conviene recortar

- El evento `tipi:novedades-visto` y el listener `storage` de `novedades-seen.ts` (el pie sigue montado en la misma pestaña cuando se abre `/novedades`).
- La validación de versión y de `confirm` del 0.1.0 (es el contrato firmado).
- La comprobación contra `novedadesCatalog` (B-1/B-2 de T3715): impide enviar una versión que el dueño no ve.
- El test de alineación `content/novedades.json` ↔ `package.json` (REQ-NOV23-005).

## Trazas

- Commits revisados: `efec0ee`, `6761b6d`, `508369c`, `930fdb0`, `2646ea2`, `301282a` (solo bitácora).
- Excluidos por instrucción: `FinderContactsPanel.tsx`, `finder-contact-texts.ts`, `notification-routes.ts`, `t3656-contacto-lector-ui-023.spec.ts`, `.claude/settings.json`, `tasks.md`.
- Sin ejecución de tests ni gates: el encargo era de lectura del diff. Las comprobaciones de uso fueron por búsqueda textual.
