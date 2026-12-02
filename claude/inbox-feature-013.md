# Inbox de Requerimientos — Feature 013 (Portal /admin, Tipis y Legal)

> **Origen:** GitHub Project #5 (`andresv17`) | **Total ítems:** 4 | **Generado:** 2026-11-28T21:25:31.710Z
> **Instrucción para Architect / Morpheus:** Lee cada requerimiento de este archivo como entrada funcional equivalente al prompt de Neo. Al redactar `tasks.md`, conserva la etiqueta `[GH:#N]` en el encabezado de cada bloque o User Story (o en las tareas `Txxx`) para habilitar la sincronización automática con GitHub Projects.

## Resumen

| ID | Prioridad | Área | Estado | Título |
| --- | --- | --- | --- | --- |
| [GH:#83] | P1 | - | Todo | [013] Desacoplar textos legales (/terminos y /privacidad) del código UI en Git |
| [GH:#84] | P1 | - | Todo | [013] Reorganizar portal /admin en secciones dedicadas (navegación modular) |
| [GH:#85] | P1 | - | Todo | [013] Migrar toda referencia de "Hogar" a "Tipi" / "Tipis" en toda la interfaz |
| [GH:#86] | P1 | - | Todo | [013] Mostrar enlaces a Política de privacidad y Términos de uso en el portal principal |

---

## Detalle de Requerimientos

### [GH:#83] [013] Desacoplar textos legales (/terminos y /privacidad) del código UI en Git
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:auth-admin
- **URL:** https://github.com/andresv17/argos-project/issues/83

## Contexto y problema
Actualmente los textos de Términos de uso y Política de privacidad están embebidos directamente en componentes React (`src/presentation/web/pages/TermsPage.tsx` y `src/presentation/web/pages/PrivacyPolicyPage.tsx`). Cuando se requiera actualizar cláusulas, fechas, versión legal (p. ej. paso de `0.1.0` a `1.0.0`) o datos del responsable/jurisdicción, es necesario editar código TSX, lo que dificulta el mantenimiento y la revisión de cambios legales.

## Objetivo
Separar el contenido legal de la presentación UI manteniendo los textos como fuente única de verdad en Git, de modo que cualquier actualización futura sea rápida, segura y con trazabilidad inmutable por commit/versión, sin construir un CMS ni tablas en base de datos.

## Alcance
1. **Fuente única de contenido legal en Git:** extraer los textos y metadatos de `/terminos` y `/privacidad` a archivos de contenido estructurado dedicados (por ejemplo `src/presentation/web/content/legal/` en formato TS/JSON estructurado o Markdown parseado sin nuevas dependencias npm).
2. **Metadatos explícitos por documento:** declarar `version` (semver), `updatedAt`, `owner`, `jurisdiction` y `contact` en una sola ubicación compartida.
3. **Renderizado seguro sin HTML crudo:** `TermsPage.tsx` y `PrivacyPolicyPage.tsx` consumen el contenido y renderizan usando los componentes existentes (`LegalLayout`, `LegalSection`, `LegalList`), **sin** `dangerouslySetInnerHTML`.
4. **Sin backend ni estado dinámico:** `/terminos` y `/privacidad` siguen funcionando 100% sin sesión, sin llamadas a API y sin tablas nuevas en SQLite/PostgreSQL.
5. **Trazabilidad con versiones de consentimiento:** las constantes de versión legal usadas en consentimientos referencian la misma versión declarada en el archivo de contenido.

## Fuera de alcance
- Editor/CMS en `/admin` para modificar textos legales en caliente.
- Tablas de base de datos o nuevas dependencias npm.
- Redacción o validación jurídica de textos (`DEUDA-012-LEGAL-DISPUTAS-QR`).

## Criterios de aceptación
- [ ] Actualizar una cláusula, fecha, versión o datos de contacto/jurisdicción requiere editar únicamente los archivos de contenido legal, sin tocar componentes `.tsx`.
- [ ] `TermsPage.tsx` y `PrivacyPolicyPage.tsx` no contienen texto legal hardcodeado.
- [ ] Cero regresiones visuales ni de accesibilidad (WCAG 2.2 AA).
- [ ] Sin `dangerouslySetInnerHTML` ni dependencias nuevas en `package.json`.
- [ ] Prueba automatizada que valida integridad de metadatos/secciones y renderizado desde la fuente de contenido.

---

### [GH:#84] [013] Reorganizar portal /admin en secciones dedicadas (navegación modular)
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:auth-admin
- **URL:** https://github.com/andresv17/argos-project/issues/84

## Contexto y problema
A medida que crecen las capacidades administrativas de Tipi (aprobación de cuentas, parámetros de escena, disputas de microchip, sugerencias, perfiles administrativos, información legal y del sistema), concentrar todo en una sola página en `/admin` satura la interfaz y dificulta la operación diaria.

## Objetivo
Reestructurar `/admin` en secciones/pestañas navegables claras, siguiendo un patrón consistente con el portal principal, para mantener cada área administrativa enfocada, ordenada y escalable.

## Secciones propuestas
1. **Solicitudes pendientes:** cola de aprobación de cuentas nuevas, disputas/solicitudes administrativas y demás bandejas de revisión.
2. **Parámetros de escena:** configuración de escena (proveedores, límites/cuotas y parámetros operativos).
3. **Perfiles y roles administrativos:** creación y gestión de perfiles administrativos (`SUPER_ADMIN`, `SUPPORT`, `OPERATOR`) respetando las reglas de autoridad y auditoría existentes.
4. **Sugerencias:** bandeja y seguimiento de sugerencias enviadas por usuarios.
5. **Términos y privacidad:** vista administrativa de referencia rápida con versión legal vigente, fecha de actualización, estado de validación y acceso directo a `/terminos` y `/privacidad` (solo lectura / trazabilidad, manteniendo los textos fuente en Git).
6. **Acerca de:** configuración de la sección Acerca de... del portar principal.
7. **Secciones adicionales pertinentes** (a evaluar en diseño/spec): p. ej. **Auditoría / Registro administrativo** (consulta de eventos críticos) o **Configuración general / Límites**, siempre que evite sobrecargar las vistas principales.

## Criterios de aceptación
- [ ] `/admin` cuenta con navegación clara por secciones (mismo criterio visual y de accesibilidad que el portal principal, responsive en móvil y escritorio).
- [ ] Cada sección carga y muestra solo su responsabilidad, evitando una única página extensa con todos los paneles apilados.
- [ ] La visibilidad y acceso a cada sección respeta estrictamente el rol administrativo autenticado (`SUPER_ADMIN`, `SUPPORT`, `OPERATOR`) tanto en UI como en servidor.
- [ ] Secciones que dependan de funcionalidades aún no construidas se integran de forma limpia o se preparan sin romper flujos existentes.
- [ ] Cumplimiento WCAG 2.2 AA (navegación por teclado, estado activo anunciado, foco y reflow a 320/1024/1280 px).

---

### [GH:#85] [013] Migrar toda referencia de "Hogar" a "Tipi" / "Tipis" en toda la interfaz
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/85

## Contexto y problema
La identidad de marca evolucionó a **Tipi**, pero la interfaz aún conserva el término «Hogar» / «Hogares» en la navegación, la escena y múltiples pantallas, generando inconsistencia conceptual con la marca.

## Objetivo
Unificar toda la terminología visible para los usuarios reemplazando el concepto de «Hogar / Hogares» por «Tipi / Tipis» de forma consistente en toda la aplicación.

## Alcance
1. **Navegación superior:** cambiar la pestaña «Hogares» a «Tipis».
2. **Escena en la página Mascotas:**
   - Cambiar el texto «Mi hogar» a «Mi Tipi».
   - Cambiar el texto «Escena del hogar» a «Mi Tipi».
3. **Migración integral de copia UI:** auditar y actualizar toda referencia visible en pantallas, encabezados, botones, formularios, etiquetas, estados vacíos, modales, confirmaciones, mensajes de error/éxito, ayudas y vistas compartidas («Hogar» → «Tipi», «Hogares» → «Tipis», «crear hogar» → «crear Tipi», «miembros del hogar» → «miembros del Tipi», etc.).
4. **Textos legales y documentación visible:** revisar si `/terminos` y `/privacidad` contienen referencias a «hogar/hogares» y alinearlas si corresponde.

## Restricciones técnicas
- Mantener compatibilidad del modelo de datos, tablas y contratos API internos (`households`) sin migraciones destructivas innecesarias.
- Si se cambian rutas de frontend (p. ej. `/hogares` → `/tipis`), mantener redirección limpia desde la ruta anterior para no romper enlaces guardados. Solo se requiere a nivel de visualización, por lo que si en código de backend se maneja hogares, no es necesario cambiarlo.

## Criterios de aceptación
- [ ] La pestaña superior muestra «Tipis».
- [ ] En la página Mascotas, la escena muestra «Mi Tipi» en lugar de «Mi hogar» y «Escena del hogar».
- [ ] Búsqueda en toda la capa de presentación (`src/presentation/web/`) confirma que no quedan referencias visibles residuales a «Hogar» / «Hogares» salvo donde sea estrictamente intencional y documentado.
- [ ] Cero regresiones funcionales en pruebas existentes y cumplimiento WCAG 2.2 AA.

---

### [GH:#86] [013] Mostrar enlaces a Política de privacidad y Términos de uso en el portal principal
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/86

## Contexto y problema
Actualmente los enlaces a `/privacidad` y `/terminos` solo son visibles en la pantalla de inicio de sesión (`/login`). Una vez el usuario inicia sesión y navega en el portal principal, no tiene acceso visible y directo a los Términos de uso ni a la Política de privacidad.

## Objetivo
Hacer accesibles los enlaces a **Política de privacidad** (`/privacidad`) y **Términos de uso** (`/terminos`) también desde el portal principal autenticado, de forma discreta, clara y consistente. 

## Alcance
1. Incorporar enlaces visibles a `/terminos` y `/privacidad` en el layout del portal principal (p. ej. pie de página global y/o sección «Mi cuenta» / menú de navegación).
2. Verificar que al abrir `/terminos` o `/privacidad` estando autenticado, el usuario pueda regresar cómodamente al portal principal sin perder su sesión.
3. Mantener el diseño limpio y sin recargar la barra principal, tanto en escritorio como en móvil (320 px).

## Criterios de aceptación
- [ ] Un usuario autenticado en el portal principal puede acceder directamente a `/privacidad` y `/terminos` sin cerrar sesión.
- [ ] Los enlaces están disponibles de forma consistente en móvil (320 px) y escritorio (1024/1280 px).
- [ ] Al visitar `/privacidad` o `/terminos` con sesión activa, existe una navegación clara de retorno al portal principal.
- [ ] Contraste, tamaño táctil y navegación por teclado cumplen WCAG 2.2 AA.

---
