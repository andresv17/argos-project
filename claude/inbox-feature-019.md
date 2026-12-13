# Inbox de Requerimientos — Feature 019 (Rediseño 2.0)

> **Origen:** GitHub Project #5 (`andresv17`) | **Total ítems:** 1 | **Generado:** 2026-12-02T19:56:35.304Z
> **Instrucción para Architect / Morpheus:** Lee cada requerimiento de este archivo como entrada funcional equivalente al prompt de Neo. Al redactar `tasks.md`, conserva la etiqueta `[GH:#N]` en el encabezado de cada bloque o User Story (o en las tareas `Txxx`) para habilitar la sincronización automática con GitHub Projects.

## Resumen

| ID | Prioridad | Área | Estado | Título |
| --- | --- | --- | --- | --- |
| [GH:#29] | P2 | - | Todo | [019] Rediseño visual del portal (UI/UX 2.0 - Superdesign) |

---

## Detalle de Requerimientos

### [GH:#29] [019] Rediseño visual del portal (UI/UX 2.0 - Superdesign)
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/29

### Objetivo

Renovación visual integral **2.0** del portal **Tipi** (Portal Web + Portal `/admin`) para hacerlo más vivo, moderno, cálido y pulido, aplicando la estética aprobada en Superdesign **sobre las funcionalidades, textos reales y flujos ya existentes** (sin alterar lógica de negocio ni inventar características).

---

### Reglas clave de diseño y alcance

1. **Solo estética y organización visual:** se conservan al 100% las funcionalidades, endpoints, validaciones y **textos reales** actuales del portal (los textos de *Acerca de*, legales, etc. que aparecen en Superdesign son solo de muestra). Cero *Dead UI* o botones inventados.
2. **Marca Tipi:** el nombre visible en toda la plataforma es **Tipi** (reemplazando cualquier referencia residual a Argos).
3. **Coherencia de navegación:** mantener ubicaciones consistentes para controles comunes en todas las vistas (por ejemplo, botones **"Volver"** siempre en la misma posición superior izquierda).
4. **Acceso (`/login` y `/register`):** incluir inicio con **Google únicamente** (no usar Apple), mostrar el logo de Tipi abajo y mantener el indicador de confianza `+N dueños confían en nosotros` cuando haya +50 usuarios.
5. **Mascotas:** mantener la foto de perfil en el cuadro principal + la foto difuminada como fondo del banner Hero, y **ocultar la escena (`HomeScene`) en la vista de Mascotas sin eliminar el componente, su lógica ni su API** (conservándola intacta en Hogares y lista para reubicarse a futuro sin tener que desarrollarla de nuevo).

---

### Dónde están los diseños aprobados (Superdesign)

- **Proyecto Superdesign:** `c4169b5a-ca54-4c44-b7f2-e63a850edd47`
- **Canvas en vivo:** https://superdesign.dev/teams/ea7f3857-30a1-4db4-8092-7ef30ec55700/projects/c4169b5a-ca54-4c44-b7f2-e63a850edd47
- *Nota:* para bajar el HTML/Tailwind exacto de cualquier pantalla al implementar, ejecutar `superdesign get-design --draft-id <ID>`.

#### Portal Web (`src/presentation/web/`)
1. **Dashboard de Mascotas (`PetsPage`, `HomeScene`, `CarePanel`, `EmergencyCard`):** `1dcbfc54-b78a-4fe4-9381-0cacf01c2975` — https://p.superdesign.dev/draft/1dcbfc54-b78a-4fe4-9381-0cacf01c2975
2. **Acceso (Login y Registro):** `e8b16ff2-5422-4ccd-8c19-c9e558e103e0` — https://p.superdesign.dev/draft/e8b16ff2-5422-4ccd-8c19-c9e558e103e0
3. **Gestión de Hogares:** `48349e68-6a63-4082-b77d-347a18d82b24` — https://p.superdesign.dev/draft/48349e68-6a63-4082-b77d-347a18d82b24
4. **Respaldo de Datos:** `a5112b0d-d7f2-41c5-931e-95aa700395fa` — https://p.superdesign.dev/draft/a5112b0d-d7f2-41c5-931e-95aa700395fa
5. **Perfil y Cuenta:** `85fc293c-6ee0-47ab-b54c-1208b5a868ad` — https://p.superdesign.dev/draft/85fc293c-6ee0-47ab-b54c-1208b5a868ad
6. **Álbum de Mascota:** `287ad7e7-6fd2-406a-b450-a1b3eb2a1521` — https://p.superdesign.dev/draft/287ad7e7-6fd2-406a-b450-a1b3eb2a1521
7. **Resumen Clínico:** `b5f09117-47e2-4fd8-93d7-5154b5bf7b63` — https://p.superdesign.dev/draft/b5f09117-47e2-4fd8-93d7-5154b5bf7b63
8. **Solicitudes:** `87416cd0-c40c-47ef-8ce1-92d1c41ce099` — https://p.superdesign.dev/draft/87416cd0-c40c-47ef-8ce1-92d1c41ce099
9. **Vistas Públicas (Emergencia QR, Enlace Cuidador, Ficha Compartida):** `10978514-53e2-4a12-b0ae-c12cf740d62e` — https://p.superdesign.dev/draft/10978514-53e2-4a12-b0ae-c12cf740d62e
10. **Onboarding, Estado de Cuenta y Páginas Legales:** `344d158d-b286-45a9-a89c-19dabed6e7cb` — https://p.superdesign.dev/draft/344d158d-b286-45a9-a89c-19dabed6e7cb

#### Portal Admin (`src/presentation/admin/`)
11. **Acceso Google Admin:** `555027e4-7304-4495-86ac-4d7960f256ff` — https://p.superdesign.dev/draft/555027e4-7304-4495-86ac-4d7960f256ff
12. **Solicitudes, Disputas y Perfiles/Roles:** `19fb0ead-6e1a-4c9c-91ac-8f1dc9da5944` — https://p.superdesign.dev/draft/19fb0ead-6e1a-4c9c-91ac-8f1dc9da5944
13. **Parámetros y Límites:** `cc7f91c7-e7fd-417c-a29d-c67c245c8435` — https://p.superdesign.dev/draft/cc7f91c7-e7fd-417c-a29d-c67c245c8435
14. **Visitas QR, Sugerencias, Legal y Acerca de:** `34faf259-5197-4040-8da4-1811b19694b0` — https://p.superdesign.dev/draft/34faf259-5197-4040-8da4-1811b19694b0

---

### Recursos de marca y ajustes obligatorios al implementar

- **Logos y símbolos (`public/brand/`):** `tipi-logo-horizontal.svg`, `tipi-logo-horizontal-crema.svg`, `tipi-logo-vertical*.svg`, `tipi-simbolo*.svg`, `tipi-icono-app.svg`, `tipi-notif-con-novedades.svg`, `tipi-notif-sin-novedades.svg`.
  - ⚠️ **Pendiente de logo crema:** `tipi-logo-horizontal-crema.svg` tiene actualmente un fondo sólido (`#1F3D36`) que se ve montado sobre la barra oscura (`#121623`). 
- **Tipografía propia (`public/fonts/`) — aplicar de forma GLOBAL en toda la app (`web` y `/admin`):**
  - `tipi-display-latin-800-normal.woff2` → `'Tipi Display'` (peso 800, titulares)
  - `inter-latin-400-normal.woff2` → `'Inter'` (peso 400, cuerpo)
  - `inter-latin-600-normal.woff2` → `'Inter'` (peso 600, énfasis)
  - *(Nota: en los mockups de Superdesign solo quedó aplicada en Respaldo; en código debe quedar global para todas las pantallas).*
- **Mayúsculas / capitalización en títulos:** evitar títulos completamente en mayúsculas (como `MIS TIPIS` en el borrador). Usar **solo mayúscula inicial** (*Mis Tipis*, *Salud al día*, etc.) de manera uniforme en todas las páginas.

---

### Pasos de trabajo (Flujo SDD)

- [ ] **1. Auditoría y actualización de especificación visual:** contrastar los 14 diseños de Superdesign con las pantallas reales de `src/presentation/web/` y `src/presentation/admin/`, y actualizar `ui_blueprint.md` (menú de perfil, selector horizontal, tokens, ocultar `HomeScene` en Mascotas sin eliminarla).
- [ ] **2. Gestión del logo sin fondo:** Los nuevos logos se encuentran en el archivo tipi-marca-sin-fondo.zip alojado en la raíz del proyecto. Una vez utilizado puede eliminarse. Tambien hay un archivo LEEME.md que explica qué es cada imagen.
- [ ] **3. Base global y cascarón compartido:** aplicar tipografía global (`Tipi Display` + `Inter`), paleta, degradados cálidos, barra superior flotante oscura y componentes base (`Field`, tarjetas, botones píldora) en `web/` y `/admin`.
- [ ] **4. Aplicación visual por bloques:**
  - Portal Web principal (`PetsPage`, `AuthPages`, vistas públicas)
  - Portal Web secundario (`HouseholdsPage`, `AlbumPage`, `SummaryPreviewPage`, `SolicitudesPage`, `BackupPage`, `AccountPage`, onboarding y legales)
  - Portal `/admin` (pantalla de acceso Google y las 7 secciones administrativas)
- [ ] **5. Verificación y compuerta:** validar responsividad (`320px`, `768px`, `1024px`, `1280px`), accesibilidad WCAG 2.1 AA (`axe-core`) y compuerta completa (`npm run test:gate`).

---
