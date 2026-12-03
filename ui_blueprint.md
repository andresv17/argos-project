# ARGOS — Blueprint de interfaz v3.0 (Feature 019 · Rediseño visual 2.0 de Tipi)

- **Fecha:** 2026-12-02 (v3.1 tras resoluciones de Neo D-A..D-D, Logos iter 164). **Autora:** Sati. **Versión:** 3.1. **Estado:** REVIEW (pendiente de `/oracle` y de Neo). v2.5 archivada en `claude/archivo/ui_blueprint-v2.5.md`.
- **Fuente de verdad del diseño (orden de Neo):** los **14 drafts de Superdesign** del Issue `[GH:#29]` (proyecto `c4169b5a-ca54-4c44-b7f2-e63a850edd47`), obtenidos con `superdesign get-design --draft-id <ID>`. Este documento **los documenta tal cual**. Sati no rediseña ni decide qué se omite: no cambia estética, layout, color, tipografía, iconos ni copy de Superdesign.
- **Regla de fidelidad (Neo, v3.1):** todo elemento visual de un draft se **IMPLEMENTA**. Un elemento solo deja de implementarse por una de tres causas: (1) exigiría inventar datos, endpoints o funcionalidad inexistente; (2) exige un recurso externo (CSP 018); (3) contradice un contrato `LOCKED` o una decisión previa de Neo. En ese caso **no se omite por criterio de Sati**: queda en la lista **DECISIÓN DE NEO** (V14) hasta que Neo resuelva. Los únicos ajustes mínimos permitidos sin consulta son los técnicos: textos reales/datos reales enlazados a la misma posición visual, CSP, `Q19-01..06`, accesibilidad y cero *Dead UI* (un control del draft con función real equivalente se conecta a ella).
- **Estructura del archivo:** la **Parte I (v3.0, abajo)** es normativa para la Feature 019. Las secciones `0` a `9` y los apéndices A..C que siguen son la v2.5 **sin editar** y se conservan como referencia de comportamiento, accesibilidad y preservación técnica (§8). **Donde una sección v2.5 contradice la Parte I, manda la Parte I** (tabla V1).
- **Alcance:** solo especificación. No toca `src/`, `specs/` ni contratos. Implementa `/keymaker` tras la auditoría de `/oracle` y la orden de Neo.

---

# PARTE I — v3.0 (Feature 019)

## V1. Qué reemplaza la v3.0 de la v2.5

| # | v2.5 | v3.0 (según los drafts) | Evidencia |
|---|---|---|---|
| R1 | Marco glass único de 1 pieza con cabecera dentro (§3.1, C1) | Barra superior **flotante oscura** `#121623` (píldora) fuera del marco; el contenido va en el lienzo crema `clay` | Draft 1 `header.dark-glass`, `fixed top-6` |
| R2 | Sin menú de avatar (§1 decisión 7, C15) | Chip de perfil con chevron que abre **menú de perfil** | Draft 1 `nav-profile-tipi` (chevron) y drafts 3,4,5 |
| R3 | Riel de mascotas vertical en `lg` (`lg:flex-col`, `PetCards.tsx:107`) | Selector **horizontal** de píldoras en todos los anchos | Draft 1 `pill-*` |
| R4 | Paleta Bosque/Crema/Oliva (§2.1) | Paleta midnight/forest/lime/clay/terracota (V2) | Drafts 1,3,4,5 |
| R5 | Fuente: Tipi Display en logotipo y títulos, Inter en cuerpo (§2.3) | `Tipi Display` 800 titulares; `Inter` 400/600 cuerpo; global en web y admin | Inbox; REQ-VIS19-001 |
| R6 | Escena en `/` (§4.1) | Escena **oculta** en Mascotas, sin eliminar `HomeScene`/`HomeSceneImage` (Q19-02=1) | Spec REQ-MAS19-003 |
| R7 | «Volver» donde cada pantalla lo pone | «Volver» siempre arriba a la izquierda del contenido | REQ-VIS19-005; drafts 3..8,10 |
| R8 | Títulos con las capitalizaciones actuales | Capitalización tipo frase (Q19-04=1) | Spec |
| R9 | Marca «Tipi» con símbolo+texto en minúsculas (`AppShell.tsx` `BRAND_NAME.toLowerCase()`) | **Imagen SVG** del logo de `public/brand/` en todos los lugares donde el draft muestra logo, web y `/admin`; nunca el texto «tipi» (V11, D-A) | Draft 1 `nav-brand-tipi`; Q19-01=b, Q19-06=1; D-A |

## V2. Tokens (REQ-VIS19-002: se centralizan en `tailwind.config.ts` y `styles.css`; sin hex sueltos por pantalla)

Valores tomados de los drafts. Equivalencia actual: `tailwind.config.ts` usa `primary #1F3D36`, `cream #EFE8D8`, `terracota #C4552D`, `accent #E0D6BD` (la v2.5 documenta otros hex; el código manda).

| Token (nombre del draft) | Valor | Uso en el draft | Nota |
|---|---|---|---|
| `midnight` | `#121623` | Barra superior, tarjeta «Emergencia», botones primarios, texto principal | Valor fijado por Neo para la barra (spec REQ-VIS19-003). Drafts 3,4,5,7,9 usan `#0F172A` o `#0B1A14` (D19-T1) |
| `forest` | `#1F3D36` (draft 1, logo) / `#1D4F3A` (drafts 2,3,4,5) | Degradado del hero, botones hover, foco | Discrepancia entre drafts (D19-T1) |
| `lime` | `#C5F35A` | Acentos sobre oscuro, insignias, «punto focal». Solo como fondo con texto `forest`, o como texto/icono sobre `midnight`/`forest` | Nuevo token; coincide con `accent` de v2.5 §2.1 |
| `clay` | `#F4EFE8` | Fondo de página y relleno de campos (`bg-clay/50`) | |
| `terracota` | `#D97757` (draft 1); `#E27D60`, `#E06C4D`, `#D16B4D`, `#CF6D4A` en otros | Acento (iconos, enlace secundario, avatar admin) | 5 valores distintos (D19-T2). Hoy `#C4552D` con regla de uso restringido (`tailwind.config.ts`) |
| `borderStrong` | `#E2E8F0` | Anillo de campos (`ring-1`) | |
| Superficies | `white`; `white/50`, `white/60`, `white/70` (glass-card, borde `white/80`) | Tarjetas y contenedores | |
| Admin | `primary #121623`, `cream #FAF9F6`, `meadow #E9F1EF`, `danger #991B1B`, `text-primary #1E293B`, `text-muted #64748B` | Draft 12 | Admin conserva sus nombres de token |

**Degradados** (tal cual los drafts):
- `hero-gradient` (draft 1, álbum): `linear-gradient(135deg, #121623 0%, #1F3D36 100%)`.
- `hero-gradient` radial (drafts 2,3,4,5): `radial-gradient(circle at top right, #1D4F3A, #0F172A 70%)` (draft 5: `#1d4f3a`→`#0b1a14 80%`; draft 2: `#246348`→`#0F172A 70%`).
- Fondo crema degradado (drafts 8, 7): `linear-gradient(180deg, #F9F7F2 0%, #F2EEE3 100%)` y `#FDF9F3 → #F5EFE6`.
- Brillo decorativo: círculo `bg-white/5 blur-3xl` (tarjeta Emergencia) y `bg-lime/10 blur-[100px]` (acceso).

**Radios**: hero `3rem`; tarjetas y paneles `2.5rem`; bloques internos `2rem`; campos, botones y tarjetas pequeñas `rounded-2xl` (1rem); controles compactos `rounded-xl`; navegación, píldoras, avatares y etiquetas `rounded-full`. Admin: `rounded-3xl` (paneles), `rounded-2xl` (barra y tarjetas), `rounded-xl`.

**Sombras**: barra y hero `shadow-2xl` (hero con tinte `shadow-midnight/20`); botones primarios `shadow-xl`; tarjetas `shadow-sm`; vidrio `0 8px 32px rgba(15,23,42,.1)` (`shadow-glass`, ya existe con `.06`); admin `0 4px 20px -2px rgba(18,22,35,.05)`.

**Vidrio de la barra**: `background: rgba(18,22,35,.95); backdrop-filter: blur(16px); border: 1px solid rgba(255,255,255,.1)`.

**Ajustes mínimos**: (a) un solo valor por token: hasta que Neo resuelva D19-T1/T2 se usan `midnight #121623` y los valores del draft 1 (pantalla ancla) para `forest`/`terracota`; (b) cada token cumple los contrastes de v2.5 §2.6 al implementarlo (`/sati` verifica en la acta de fidelidad; si un par del draft no llega a 4.5:1 en texto normal, se oscurece solo ese par); (c) el texto con `text-midnight/40` o `/50` de los drafts (placeholder visual) no se usa como texto real si no llega a 4.5:1.

## V3. Tipografía (REQ-VIS19-001, global en `web/` y `/admin`)

- `Tipi Display` 800: titulares (`h1..h6` y clase `font-display`), nombres propios en hero, cifras destacadas. `letter-spacing` negativo como en los drafts (`tracking-tighter`/`-0.02em`).
- `Inter` 400: cuerpo. `Inter` 600: énfasis y botones (`font-semibold`). Los `font-bold`/`font-black`/`font-extrabold` de los drafts se mapean a 600 (Inter) o 800 (Tipi Display); no se cargan otros pesos.
- Fuentes **locales** de `public/fonts/` (`tipi-display-latin-800-normal.woff2`, `inter-latin-400-normal.woff2`, `inter-latin-600-normal.woff2`). Los `@import url(...)` y `@font-face` del HTML de Superdesign apuntan a Supabase: **se descartan** (CSP 018, R19-05).
- Iconos: los drafts usan Iconify (Solar, Lucide) por CDN. **No se carga CDN** (CSP 018) y **no se omite ningún icono** (D-C): cada icono del draft se incrusta como SVG inline/local, copiando la geometría del mismo icono de Solar/Lucide al repositorio (sin paquete ni dependencia nueva; si Keymaker necesitara un paquete, es Nivel 2 y escala a Neo). Un icono sin glifo local disponible no se omite: se escala a Neo.

## V4. Barra superior flotante oscura (REQ-VIS19-003)

Según el draft 1: contenedor `fixed top-6` centrado, `max-w-6xl`, `rounded-full`, `px-6 py-3`, vidrio `#121623`, `shadow-2xl`. Izquierda: logo SVG (`h-7`, V11) + enlaces (`text-sm`; activo `bg-white/10` texto blanco semibold con icono `lime`; inactivo `text-white/70`). Derecha: campana, separador `h-8 w-px bg-white/10`, chip de perfil. El contenido principal arranca con `pt-32`.

**Iconos de navegación (D-C, se implementan; hoy omitidos en `AppShell.tsx:76-100`)**. Cada enlace lleva su icono antes del texto, `text-lg`, `gap-2`; el activo lo pinta `text-lime`, los inactivos heredan `text-white/70`:

| Enlace real | Icono (draft 1, ancla) | Otros drafts | Dónde está |
|---|---|---|---|
| Mascotas | `solar:heart-pulse-bold` (activo, `text-lime`) | `lucide:paw-print` (draft 3), `lucide:dog` (draft 4); `solar:paw-linear` (huella) en la barra móvil del draft 1 | Drafts 1, 3, 4 |
| Tipis (draft 1 «Hogares») | `solar:home-smile-linear` | `lucide:home` (drafts 3, 4) | Drafts 1, 3, 4 |
| Solicitudes | `solar:mailbox-linear` | `lucide:mail` (draft 3) | Drafts 1, 3 |
| Respaldo | `solar:shield-check-linear` | `lucide:database` (draft 4, activo `text-lime`) | Drafts 1, 4 |
| Acerca de | **sin icono en ningún draft** | | DECISIÓN DE NEO (D1-19, V14) |

El draft 5 y el 12 no dibujan iconos en la navegación (solo texto); los drafts 6, 7, 8, 10, 11, 13, 14 no contienen burbujas ni iconos de enlace de barra equivalentes. Valor por defecto: iconos del draft 1 (pantalla ancla); la discrepancia entre drafts (heart-pulse/paw-print/dog; shield-check/database) es la decisión **D-C1** de V14.

**Burbujas verdes de cabecera (D-C, se implementan)**: insignia `px-3 py-1 bg-lime text-forest text-[10px] font-black uppercase tracking-widest rounded-full` (draft 3 usa `tracking-[0.2em]` y `shadow-lg`; sin `uppercase` real por Q19-04, V9) sobre el degradado del hero de cada pantalla:

| Pantalla real | Burbuja | Draft |
|---|---|---|
| Tipis (`HouseholdsPage`) | «Comunidad» | 3 (`hero-gradient`, junto a «Mis tipis») |
| Respaldo (`BackupPage`) | «Seguridad» (con `lucide:shield-check` `text-lime` en el cuerpo del bloque, línea 114 del draft) | 4 |
| Perfil (`AccountPage`) | «Ajustes» | 5 |

Los drafts 1, 2, 6..14 **no** contienen estas burbujas (en el draft 1, «Perfil Activo» es otra insignia: ver D1-9).

**Contenido real (ajuste mínimo, `AppShell.tsx`)**: se conservan los destinos y textos reales, no los del draft:
- Enlaces: «Mascotas», «Solicitudes» (con insignia de pendientes), «Tipis» (con contador) , «Respaldo», «Acerca de» (cinco, como hoy). El draft 1 escribe «Hogares» y no muestra «Acerca de»; el 3 y el 4 escriben «Tipis». Se mantiene `<nav aria-label="Principal">`, `NavLink`, `data-pending-requests`, `data-household-count` y el enlace «Saltar al contenido».
- Campana: `NotificationCenter` (016) en el lugar de `nav-notifications-tipi`; se conservan su panel, contador y `aria-*`.
- Admin (draft 12, 14): misma barra oscura `#121623` (`rounded-2xl`, `h-20`, `sticky top-4`) con las **siete** secciones reales de `admin-sections.ts`; ver DIF-19-12.
- **Anchos menores a 768 px**: el draft oculta los enlaces (`hidden md:flex`) y los sustituye por una barra inferior (ver DIF-19-03). Ajuste mínimo: los enlaces reales permanecen en la misma barra, en el flujo de lectura (orden de foco = orden visual, v2.5 C2), en una segunda fila con `rounded-3xl` en lugar de `rounded-full` cuando no caben en una línea. Sin menú colapsable nuevo (016 lo descartó).
- Foco: anillo visible (§2.7) sobre fondo oscuro con `ring-lime`; objetivos táctiles ≥ 44 px.

## V5. Menú de perfil

El draft 1 (y 3,4,5) muestran el chip de perfil: avatar con iniciales (`lime`/`forest`), nombre visible, chevron abajo (`solar:alt-arrow-down-linear`). **El draft no dibuja el panel desplegado.** Documentación mínima, solo con destinos que ya existen:
- Disparador: el chip actual (avatar + nombre, nombre accesible «Perfil de {nombre}») con chevron.
- Contenido del panel: «Perfil» (ruta `/cuenta`, hoy el chip entero) y «Cerrar sesión» (hoy botón siempre visible, `AppShell.tsx`). «Acerca de» permanece en la barra (V4). Cero entradas nuevas.
- Comportamiento: patrón de menú WAI-ARIA con botón disparador (`aria-expanded`, `aria-haspopup`), `Esc` cierra y devuelve el foco, cierre al activar o al perder el foco, sin trampa de teclado.
- **D19-01 (para Neo)**: si prefiere conservar el chip como enlace directo a `/cuenta` y el botón «Cerrar sesión» visible (estado actual), el chevron se omite. Mientras no decida, el menú de arriba es el valor por defecto.
- Admin: el draft 12 muestra solo avatar («AD») sin nombre; «Cerrar sesión» real (`AdminPortal.tsx`) se conserva visible (DIF-19-13).

## V6. Selector horizontal de mascotas (Mascotas)

Draft 1: contenedor `inline-flex` `bg-white/50 p-1.5 rounded-full border-white shadow-sm overflow-x-auto`; cada mascota es una píldora (`px-5 py-2.5`, avatar `w-7`, nombre `text-sm`); la activa `bg-midnight text-white shadow-lg` con anillo `ring-lime/50`; las inactivas `text-midnight/60`, avatar en escala de grises; al final un botón circular punteado «+» (`pill-add-pet`).
- Real: `PetCardList` (`role="listbox"`, `role="option"`) pasa de columna en `lg` a fila horizontal con scroll en **todos** los anchos (H-BP2-4 Opción A se mantiene: sin grilla). Se conservan roles, foco itinerante, `aria-selected`, datos reales por opción (v2.5 §4.2 C10: nombre, especie, indicadores) con el estilo de píldora.
- El «+» del draft es el **único** botón «Nueva mascota» (C8): conserva su texto accesible real «Nueva mascota» (el draft no tiene texto visible, solo icono; se añade `aria-label`/texto accesible, no texto visible nuevo).
- Selector de contexto (draft: control segmentado «Mis mascotas | Apartamento»): se aplica sobre `ContextSelector` (`role="tablist"`, etiquetas reales: «Mis mascotas» y el nombre de cada Tipi). Estilo: contenedor `bg-white/60 rounded-xl border-white/50`, activo `bg-white shadow-sm`.
- El botón de engranaje `btn-context-settings` del draft (`bg-forest text-lime rounded-xl w-10 h-10`, icono `solar:settings-bold-duotone`) **no tiene función real equivalente**: queda como **DECISIÓN DE NEO D1-7** (V14); Sati no lo omite por su cuenta.

## V7. Mascotas: hero, escena y paneles (draft 1)

- **Hero**: `rounded-[3rem]`, `min-h-[450px]`, degradado lineal de V2, foto de perfil de la mascota en cuadro `rounded-[2.5rem]` con borde blanco 4 px **y la misma foto difuminada como fondo** (`opacity-30 blur-2xl scale-110` bajo `bg-midnight/40`) (REQ-MAS19-002). Nombre en `font-display` `text-5xl md:text-8xl` blanco. Línea de datos con los campos reales del perfil (especie, raza, sexo, edad: formatos reales `view-model.ts`).
- **Sin foto** (EDGE-019-001): fondo de degradado sin imagen difuminada y avatar actual en el cuadro principal.
- **Escena oculta** (Q19-02=1, decisión previa de Neo, AD-19-04): `PetsPage` deja de montar `HomeSceneImage`; la tarjeta «Escena del Hogar» del draft 1 no se dibuja mientras Neo no revoque Q19-02 (**D1-15**, V14). `HomeScene`, `HomeSceneImage`, `scene-api.ts` y `scene-view.ts` no se modifican ni se eliminan; en Hogares (`HouseholdsPage` L597 y L765) permanecen intactos.
- **Columna izquierda** (tarjetas «Pendientes de hoy» y «Emergencia» del draft 1: `bg-white/60` y `bg-midnight` con brillo `bg-white/5 blur-3xl`, iconos `solar:alarm-bold-duotone` y `solar:danger-bold-duotone`): exigen datos/funciones que el producto no tiene tal cual (próxima medicina con hora relativa; texto «Ficha QR activada...»). Quedan como **DECISIÓN DE NEO D1-13 y D1-14** (V14). Sati no las sustituye por componentes que no son lo que dibuja el draft.
- **Panel con pestañas** (`tab-registro`, `tab-salud`...): estilo de píldora en contenedor `bg-midnight/5 rounded-[2rem]`, con icono `solar:notes-bold-duotone` en la pestaña activa, tal cual el draft. Las etiquetas y destinos son los reales (`pet-sections.ts`, `RECORD_MODULES`, Álbum, Co-propiedad, etc.), porque el draft no define otras funciones.
- Botón `cta-edit-pet` («Editar ficha», icono `solar:pen-new-square-bold-duotone`): **se implementa** conectado a la acción «Editar» real. Botón `cta-share-pet` (`solar:share-bold-duotone`): no hay función «Compartir» en la ficha: **DECISIÓN DE NEO D1-12**. Insignias del hero (`solar:verified-check-bold`, `solar:map-point-bold-duotone`, «Perfil Activo»): **D1-9 y D1-10**.

## V8. Botón «Volver» fijo arriba a la izquierda (REQ-VIS19-005, AD-19-07)

Todas las vistas con «Volver» lo muestran como **primer elemento del contenido, alineado a la izquierda, bajo la barra** (drafts 3 `breadcrumb-back`, 4 `back-to-dashboard`, 5 `btn-back`, 6 `back-link`, 7 `nav-back-btn`, 8 `back-btn`, 10 `nav-back-link`): píldora/enlace con flecha izquierda y texto. «Fijo» significa **posición constante**, no `position: fixed` (taparía la barra). Un componente/clase común en `AppShell`/`LegalLayout`. Textos reales conservados («Volver», «Volver a Tipi», «Volver al acceso», «Volver a la ficha»); los textos del draft («Volver al Dashboard», «Volver al panel principal», «Volver al perfil») no se copian. Destinos y rutas sin cambio.

## V9. Capitalización (REQ-VIS19-004, Q19-04=1)

Capitalización tipo frase en títulos: «Mis tipis», «Salud al día», «Registro de salud». Se respetan nombres propios y acrónimos: «Tipi», «QR», «Google», nombres de mascotas. Sin `uppercase`/`text-transform` y sin títulos en mayúsculas literales. Los drafts usan Title Case («Editar Ficha», «Guardar en Ficha», «Ver Ficha QR», «Crear Nuevo Tipi») y etiquetas `uppercase tracking-widest` (29 usos en el draft 3): **ajuste mínimo** — se aplica la regla de Neo sobre el texto real; se conserva el tamaño, peso y espaciado de la etiqueta pero sin transformación a mayúsculas. Hoy `grep uppercase` en `src/presentation` = 0.

## V10. Acceso y `PublicStatsBlock` (draft 2 completo, D-B, Q19-03=1)

Draft `e8b16ff2-5422-4ccd-8c19-c9e558e103e0`, **todo se implementa tal cual** (clases del draft; sin hex sueltos, V2). Foto local `public/brand/tipi-login.jpg` (la foto de Neo; sustituye a la de Unsplash del draft).

- **Tarjeta**: `max-w-[1280px] min-h-[800px] rounded-[3rem] bg-white/50 border-white/80 shadow-2xl`, dos mitades (`lg:flex-row`), sobre fondo `cream`/`clay`.
- **Mitad izquierda** (`hidden lg:flex lg:w-1/2`, solo `lg`): `hero-gradient` radial (`#246348 -> #0F172A 70%`, V2) con la foto `tipi-login.jpg` a `object-cover mix-blend-overlay opacity-60` (alt de la foto en español, p. ej. «Perritos»); brillo `bg-lime/10 blur-[100px]` abajo a la izquierda; contenido `p-16 justify-between`:
  1. Logo Tipi horizontal crema en SVG, `h-12` (V11, D-A).
  2. Insignia `bg-white/10 backdrop-blur-md rounded-full border-white/20` con icono `solar:stars-minimalistic-bold-duotone` (`text-lime`) y texto `text-xs font-semibold tracking-widest`. **Copy autorizado (cambio 1/2 de Neo): «Seguimiento y bienestar animal»** (en vez de «Liderazgo en Salud Animal»); sin `uppercase` (Q19-04).
  3. Titular `text-6xl font-display text-white`: «Donde el cuidado» salto «**se encuentra**» (`text-lime italic`) «con la tecnología.» (tal cual el draft).
  4. Párrafo `text-white/60 text-lg max-w-md`. **Copy autorizado (cambio 2/2 de Neo), exacto: «Únete a la plataforma de seguimiento y bienestar de tus mascotas»**.
  5. **Prueba social**: bloque `flex items-center gap-4` con el texto `text-white/50 text-sm` alimentado por **`PublicStatsBlock`** con datos reales. Se conserva su lógica: visible solo si `usePublicStats()` != `null` (umbral +50, `public.stats_threshold`, Q19-03/Q19-03-1), `aria-label="Tipi en cifras"`, `data-testid="public-stats"`, dos frases reales («N dueños confían en nosotros» y «Llevamos N mascotas registradas»), sin `aria-live` ni foco (EDGE-019-002). La pila de tres avatares circulares `-space-x-3` con borde `border-forest` del draft usa fotos `pravatar.cc` (recurso externo e identidades inventadas): **DECISIÓN DE NEO D2-7** (V14).
- **Mitad derecha** (`lg:w-1/2 bg-white p-8 lg:p-20`): control segmentado `bg-midnight/5 rounded-2xl` con «Iniciar sesión» (activo `bg-white shadow-sm`) y «Crear cuenta» (`text-midnight/40`), que enlazan a `/login` y `/register` (DIF-19-10); título `text-3xl font-display` y subtítulo `text-midnight/50`; formulario `grid gap-4`.
  - **Campos con icono** (login): `solar:user-bold-duotone` y `solar:lock-password-bold-duotone` a la izquierda (`left-5`, `text-midnight/20`, `group-focus-within:text-forest`), campo `pl-12 py-4 bg-cream/30 rounded-2xl border-midnight/5 focus:ring-4 focus:ring-forest/5`; etiquetas `text-[11px] font-semibold tracking-wider text-midnight/40` (sin `uppercase`).
  - **Botón «Entrar»**: `bg-midnight text-white rounded-[2rem] py-5 text-lg font-bold shadow-xl shadow-midnight/20 hover:bg-forest`, con **flecha** `solar:arrow-right-linear` verde (`text-forest`) dentro de círculo `bg-lime w-7 h-7` que se desplaza `group-hover:translate-x-1`. «Registrarme»: `bg-forest text-lime`, `hover:bg-midnight hover:text-white`, icono `solar:user-plus-bold-duotone`.
  - Texto bajo el formulario «Si no puedes entrar con tu correo, usa tu usuario.» `text-xs text-midnight/40`.
  - **Separador «Acceso rápido»**: `h-px bg-midnight/5` + `text-[10px] font-bold text-midnight/20 tracking-widest`.
  - **Solo Google**: botón/enlace `h-14 rounded-2xl bg-white border-midnight/10 px-8` «Continuar con Google» (`startGoogleLogin`) con el icono de Google **local** (SVG multicolor del propio draft, `logos:google-icon`, incrustado; sin CDN). El draft no incluye Apple.
  - **Logo gris centrado debajo de Google** (REQ-ACC19-001): logo Tipi en SVG con `opacity-40 grayscale`, centrado bajo el botón de Google, tal cual el draft.
- Se conservan formularios reales (campos, etiquetas, `aria-label` de los formularios, `ExpiredNotice`, pie legal «Información legal»).
- **Textos del draft que NO están autorizados a cambiar y que contienen «salud»**: «Accede a tu panel de salud animal.» y «Comienza a trackear la salud de tus mascotas.» Neo solo autorizó dos cambios de copy; Sati no los altera: **DECISIÓN DE NEO D2-11** (V14).

## V11. Marca Tipi (REQ-BRA19-001/002, Q19-01=b, Q19-06=1, D-A)

- **D-A (Neo, deroga K4):** el logo Tipi se muestra como **imagen SVG** de `public/brand/` (`tipi-logo-horizontal*.svg`, o `tipi-simbolo.svg` donde el draft muestra solo el símbolo) en **todos** los lugares donde el draft dibuja logo, en `web/` y `/admin`. **No se escribe «tipi» como texto**: queda derogado el wordmark minúsculo de texto (K4, `BRAND_NAME.toLowerCase()` en `AppShell.tsx` y equivalentes en `/admin`, login, pies y vistas públicas). Nombre accesible del logo: `alt="Tipi"` (la imagen lleva el nombre; sin texto visible duplicado).
- Texto visible, `<title>`, `alt` y `aria-label` dicen «Tipi». Hoy `src` ya no tiene «Argos» visible (solo `urn:argos:error:` técnico y claves que **no** se renombran). Verificación en cierre (SC-019-003).
- Logos solo de `public/brand/` (sin zip). `tipi-logo-horizontal-crema.svg` y todo `*-crema.svg` con `<rect fill="#1F3D36">` se limpian de ese rectángulo para que se vean sobre `#121623` (T2606). Barra y panel de degradado: horizontal crema (`h-7` en barra, `h-12` en login). Fondos claros: variante oscura/color; en login bajo Google: la misma variante con `opacity-40 grayscale`. `tipi-simbolo.svg` en iconografía, `tipi-notif-*.svg` en la campana.
- Barra: el texto «tipi» minúscula junto al símbolo se sustituye por la imagen del logo horizontal (que ya contiene el nombre).

## V12. Cobertura de los 14 drafts

| # | Draft ID | Pantalla(s) real(es) | Bloque | Lo que aporta el draft (se aplica) | Ver diferencias |
|---|---|---|---|---|---|
| 1 | `1dcbfc54-b78a-4fe4-9381-0cacf01c2975` | `PetsPage`, `CarePanel`, `EmergencyCard`, `PetCards`, `ContextSelector`, `AppShell` | B | Barra, selector horizontal, hero con foto difuminada, tarjetas, pestañas en píldora | DIF-01..08 |
| 2 | `e8b16ff2-5422-4ccd-8c19-c9e558e103e0` | `AuthPages` (`/login`, `/register`) | B | **Draft completo (V10)**: foto local `tipi-login.jpg`, degradado, titular con «se encuentra» verde cursiva, iconos en campos, botón Entrar con flecha verde, «Acceso rápido», Google, logo gris centrado, prueba social | DIF-09,10 |
| 9 | `10978514-53e2-4a12-b0ae-c12cf740d62e` | `EmergencyPublicPage`, `CareLinkPage`, `SharedPage` | B | Tarjetas `rounded-[32px]`: emergencia oscura, cuidador blanca, resumen forest | DIF-11 |
| 3 | `48349e68-6a63-4082-b77d-347a18d82b24` | `HouseholdsPage` | C | Tarjetas glass, «Volver» superior, listas de miembros y formularios | DIF-14 |
| 4 | `a5112b0d-d7f2-41c5-931e-95aa700395fa` | `BackupPage` | C | Exportación e importación en tarjetas, barra de fases, zona de arrastre | DIF-15 |
| 5 | `85fc293c-6ee0-47ab-b54c-1208b5a868ad` | `AccountPage` | C | Secciones en tarjetas (datos, teléfono, seguridad, zona de peligro) | DIF-16 |
| 6 | `287ad7e7-6fd2-406a-b450-a1b3eb2a1521` | `AlbumPage`, `PhotoAlbum` | C | Cabecera con degradado, rejilla de fotos, estado vacío | DIF-17 |
| 7 | `b5f09117-47e2-4fd8-93d7-5154b5bf7b63` | `SummaryPreviewPage`, `SharedSummary` | C | Resumen en tarjetas, vista previa del propietario | DIF-18 |
| 8 | `87416cd0-c40c-47ef-8ce1-92d1c41ce099` | `SolicitudesPage`, `SolicitudCards` | C | Cuatro bloques (aprobaciones, co-propiedad, invitaciones de Tipi, disputas) | DIF-19 |
| 10 | `344d158d-b286-45a9-a89c-19dabed6e7cb` | `ChooseUsernamePage`, `AccountStatusPage`, `SessionUnverifiedPage`, `TermsPage`, `PrivacyPolicyPage`, `AboutPage`, `LegalLayout` | C | Tarjetas `rounded-[2.5rem]`, «Volver» superior, pie legal | DIF-20 |
| 11 | `555027e4-7304-4495-86ac-4d7960f256ff` | `AdminPortal` (acceso) | D | Tarjeta `rounded-[32px]`, botón Google, versión | DIF-21 |
| 12 | `19fb0ead-6e1a-4c9c-91ac-8f1dc9da5944` | `RegistrationsPanel`, `DisputesPanel`, `AdministratorsPanel` | D | Barra oscura de admin, paneles `rounded-3xl`, tablas | DIF-12,13,22 |
| 13 | `cc7f91c7-e7fd-417c-a29d-c67c245c8435` | `ParametersPanel`, `SceneLimitsPanel` | D | «Saltar a», tarjetas por bloque, estados | DIF-23 |
| 14 | `34faf259-5197-4040-8da4-1811b19694b0` | `PromoPanel`, `SuggestionsPlaceholder`, `LegalReferencePanel`, `AboutPanel` | D | Tablas por fuente, generador QR, tarjetas de documentos | DIF-24 |

**Cobertura: 14 de 14 drafts** (SC-019-001). Cada draft se descargó con `superdesign get-design --draft-id <ID>` el 2026-12-02 y se contrastó con la pantalla real.

## V13. Lista de diferencias draft ↔ código real (ajustes mínimos)

Criterio (v3.1): el draft manda en estética **y en sus elementos visuales** (todos se implementan). El valor dinámico que el draft pinta como ejemplo (nombre de mascota, cifras, fechas, personas) se sustituye por el dato real **en el mismo elemento y posición**. El código manda solo en funcionalidad y semántica. Lo que exigiría inventar datos/función, recurso externo o contradice un contrato `LOCKED` no se resuelve aquí: va a la lista DECISIÓN DE NEO (V14).

| ID | Draft | Real | Ajuste mínimo |
|---|---|---|---|
| DIF-19-01 | Barra con 4 enlaces: Mascotas, **Hogares**, Solicitudes, Respaldo; sin «Acerca de» | 5 enlaces: Mascotas, Solicitudes, **Tipis**, Respaldo, Acerca de | Estilo del draft, enlaces y textos reales (V4) |
| DIF-19-02 | Chip de perfil con chevron; sin «Cerrar sesión» | Chip enlace a `/cuenta` + botón «Cerrar sesión» | Menú de perfil con destinos existentes (V5); D19-01 |
| DIF-19-03 | Barra de navegación **inferior** móvil (4 iconos: inicio, mascotas, notificaciones, perfil) con destinos duplicados y sin etiquetas | Sin barra inferior (v2.5 C2, WCAG 2.4.3; 016 sin menú colapsable) | No se implementa; enlaces en el flujo superior (V4). D19-02 |
| DIF-19-04 | Selector de mascotas con foto Unsplash y estado en escala de grises | Avatares propios (`PetAvatar`), `listbox` con datos completos | Estilo de píldora sobre el `listbox` real (V6) |
| DIF-19-05 | Botón engranaje de contexto (`btn-context-settings`) | Sin contraparte | **DECISIÓN DE NEO D1-7** (V14) |
| DIF-19-06 | Hero con insignia «Perfil Activo», «En Apartamento», verificado, «Editar ficha», «Compartir» | Datos de `PetDashboard`; «Editar» real; sin «Compartir» ni insignia de estado/verificación | «Editar ficha» se implementa; resto **DECISIÓN DE NEO D1-9, D1-10, D1-12** (V14) |
| DIF-19-07 | Tarjeta «Escena del Hogar» + «Cambiar foto» + «Luz de día» | `HomeSceneImage` | Oculta por Q19-02=1 (decisión previa de Neo); no eliminada (V7). **D1-15** |
| DIF-19-08 | Pestañas Registro/Salud/Cuidador/Álbum/Co-propiedad y formulario «Tipo de evento / Fecha» de ejemplo | Pestañas y formularios reales por módulo (`RecordForm`) | Estilo del draft sobre los componentes reales; campos y textos reales |
| DIF-19-09 | Panel izquierdo con titular «Donde el cuidado se encuentra con la tecnología», insignia «Liderazgo en Salud Animal», párrafo «Únete a la plataforma más avanzada para el seguimiento clínico y bienestar de tus mascotas», `+2,500 dueños` y avatares `pravatar` | `PublicStatsBlock` (2 frases, umbral +50) | **Se implementa completo (V10)** con foto `tipi-login.jpg`. Copy: titular tal cual; insignia «Seguimiento y bienestar animal»; párrafo «Únete a la plataforma de seguimiento y bienestar de tus mascotas»; cifras reales de `PublicStatsBlock`. Avatares: D2-7 |
| DIF-19-10 | Pestañas «Iniciar Sesión/Crear Cuenta», «Nueva Cuenta», «Comienza a trackear...» (Title Case) | `LoginPage`/`RegisterPage` con rutas separadas `/login` y `/register` | Rutas reales; el control segmentado enlaza a `/login` y `/register`; capitalización tipo frase (Q19-04); «Comienza a trackear la salud de tus mascotas» y «panel de salud animal»: **D2-11** |
| DIF-19-11 | Vistas públicas agrupadas en una sola página de muestra con navegación «Emergencia/Cuidador/Clínico», pie «Términos de Servicio/Privacidad/Contacto» y teléfonos `+34...` | Tres rutas públicas (`/e/:token`, `/c/`, `/shared/:token`), sin enlaces de contacto; emergencia en texto plano sin enlaces telefónicos | Las tres tarjetas se implementan (V14, D9-1..D9-3 con sus partes sujetas a decisión); el envoltorio «System Showcase», navegación y pie «Contacto» no son pantallas del producto (D9-4, D19-03); datos y reglas de privacidad reales |
| DIF-19-12 | Barra admin con pestañas: Solicitudes, **Disputas**, Parámetros, Visitas y QR, Perfiles y roles, Sugerencias (draft 12); «Panel/Visitas y QR/Legal/Acerca de» (14); «Escenas/Parámetros/Cuentas/Estadísticas» (13) | 7 secciones reales: Solicitudes (con Disputas dentro), Parámetros, Visitas y QR, Perfiles y roles, Sugerencias, Términos y privacidad, Acerca de | Estilo de barra del draft; secciones, orden, permisos y `?tab=` reales; sin «Disputas», «Escenas», «Cuentas» ni «Estadísticas» como pestañas |
| DIF-19-13 | Admin sin «Cerrar sesión» | `AdminPortal` | Se conserva visible, con el estilo de botón de la barra |
| DIF-19-14 | Hogares: etiquetas `uppercase`, «Crear Nuevo Tipi», «Crear Hogar», «Volver al Dashboard», roles «PROPIETARIO/ACTIVO» | Textos reales de `HouseholdsPage` | Estilo del draft; textos reales y capitalización tipo frase |
| DIF-19-15 | Respaldo con barra de fases y copy de muestra («Resumen de importación: Se han detectado 3 mascotas...») | `BackupPage` con REQ-UI2-007 | Estilo del draft; fases, vista previa y textos reales |
| DIF-19-16 | Perfil con idioma (Español/Inglés/Portugués), zona horaria, «Centro de Ayuda», «Soporte» | `AccountPage` en 3 grupos (`?tab=`), sin esos controles si no existen | Solo campos reales; «Centro de ayuda» y «Soporte» no se implementan (D19-04) |
| DIF-19-17 | Álbum con filtro, eliminar por foto, «12 fotos guardadas», «PNG o JPG hasta 10MB» | `PhotoAlbum` (cola de subida, tope por mascota) | Estilo; acciones y textos reales |
| DIF-19-18 | Resumen con campos de ejemplo (Golden Retriever, 28.5 kg, microchip) | `SharedSummary`/`SummaryPreviewPage` | Estilo; datos y secciones reales |
| DIF-19-19 | Solicitudes con «DE: CARLOS MÉNDEZ», «Ignorar/Unirse/Declinar» | `SolicitudesPage` | Estilo; textos y acciones reales |
| DIF-19-20 | Onboarding/Acerca de con cita, «Nuestra misión», «Cookies» y pie «Ayuda/Contacto» | Textos reales de `AboutPage` (markdown editable), `LegalLayout` | Estilo; sin cita, misión, Cookies, Ayuda ni Contacto |
| DIF-19-21 | Admin acceso con «Panel de Control para el equipo interno de Tipi» y versión `v2.4.12-PROD` | `AdminPortal` y `AppVersion` | Estilo; textos y versión reales |
| DIF-19-22 | Admin 12: «Umbral superado», «Cargar más solicitudes», cupos «4 de 20», «Ver lista completa» | Paneles reales | Estilo; solo estados y controles existentes |
| DIF-19-23 | Parámetros con claves y «Prompt Blocks» en JSON de ejemplo, «Reiniciar cuota administrativa» | `ParametersPanel`, `SceneLimitsPanel` (3 tarjetas, acordeones, 017) | Estilo; contenido, claves y acciones reales |
| DIF-19-24 | Visitas con cifras de ejemplo, `Imprimir A6`, términos «v2.4.0» | `PromoPanel`, `LegalReferencePanel`, `AboutPanel` | Estilo; datos y botones reales |
| DIF-19-25 | Todos los drafts cargan Tailwind, Iconify, fuentes e imágenes por CDN/Supabase/Unsplash | CSP 018 sin recursos externos | Todo local (V3, V4); sin imágenes de muestra |
| DIF-19-26 | Pie de muestra «© 2024 Tipi S.L.», «Todos los derechos reservados» | `LegalFooter` real | Se conserva el pie real |

## V14. Tabla IMPLEMENTAR vs DECISIÓN DE NEO (reemplaza al antiguo «textos de muestra que NO se copian»)

Regla: **nada se excluye por ser «copy de muestra»**. Los 14 drafts se respetan tal cual. Cada diferencia entre un draft y el código está en una de dos listas. Numeración regenerada en v3.1 a partir de los drafts descargados (`superdesign get-design`); las actas previas D1/D2/D9 de la sesión no estaban en disco. «Dato real en la misma posición» (nombres de mascota, cifras, fechas, personas) no es una omisión: es el contenido del elemento.

### V14.A — IMPLEMENTAR (visual puro; sin dato, función ni contrato nuevos)

| ID | Draft | Elemento | Cómo |
|---|---|---|---|
| D1-1 | 1 | Iconos de nav: heart-pulse (Mascotas), home-smile (Tipis), mailbox (Solicitudes), shield-check (Respaldo) | V4, D-C |
| D1-2 | 1 | Logo SVG horizontal crema `h-7` en la barra | V11, D-A |
| D1-3 | 1 | Campana `tipi-notif-*.svg`, separador, chip con avatar `lime`/`forest` | V4; `NotificationCenter` real |
| D1-4 | 1 | Chevron `solar:alt-arrow-down-linear` en el chip de perfil y menú | V5 (D19-01) |
| D1-5 | 1 | Selector de píldoras: activa `bg-midnight` con anillo `ring-lime/50`, inactivas con avatar en escala de grises, botón «+» punteado | V6 |
| D1-6 | 1 | Control segmentado «Mis mascotas \| {Tipi}» | V6 |
| D1-8 | 1 | Hero: foto en cuadro `rounded-[2.5rem]` + misma foto difuminada, nombre `text-5xl md:text-8xl`, línea especie·raza·sexo·edad | V7 |
| D1-11 | 1 | Botón «Editar ficha» con icono `pen-new-square` | V7, acción real |
| D1-16 | 1 | Pestañas en píldora con icono notes en la activa | V7 |
| D1-17 | 1 | Panel «Registro de salud»: icono `clipboard-list`, formulario (tipo de evento, fecha, botón «Guardar en ficha» con icono `check-circle`), estado vacío «Sin eventos recientes / El historial médico de {nombre}...» | Estilo del draft sobre `RecordForm` real. Si el copy vacío literal está en un contrato `LOCKED`, Keymaker lo escala (no decide) |
| D3-1 | 3 | Iconos de nav `paw-print`/`home`/`mail` y burbuja lime «Comunidad» en Mis tipis | V4, D-C |
| D4-1 | 4 | Iconos `dog`/`home`/`database`, burbuja «Seguridad» y `shield-check` | V4, D-C |
| D5-1 | 5 | Burbuja «Ajustes» en Perfil | V4, D-C |
| D2-1 | 2 | Foto de fondo `tipi-login.jpg` con `mix-blend-overlay opacity-60` | V10, D-B/D-D |
| D2-2 | 2 | Degradado radial del panel izquierdo | V10 |
| D2-3 | 2 | Logo crema SVG `h-12` arriba a la izquierda | V10, D-A |
| D2-4 | 2 | Insignia con icono stars; copy «Seguimiento y bienestar animal» | V10 (cambio 1 de Neo) |
| D2-5 | 2 | Titular con «se encuentra» en `lime italic` | V10 |
| D2-6 | 2 | Párrafo «Únete a la plataforma de seguimiento y bienestar de tus mascotas» | V10 (cambio 2 de Neo) |
| D2-8 | 2 | Brillo `bg-lime/10 blur-[100px]` | V10 |
| D2-9 | 2 | Tarjeta `rounded-[3rem]` de dos mitades | V10 |
| D2-10 | 2 | Control segmentado Iniciar sesión / Crear cuenta (enlaza a rutas) | V10 |
| D2-12 | 2 | Iconos en campos (user, lock-password) y foco `ring-4 ring-forest/5` | V10 |
| D2-13 | 2 | Botón «Entrar» midnight→forest con flecha verde en círculo lime; «Registrarme» con icono user-plus | V10 |
| D2-14 | 2 | Texto «Si no puedes entrar con tu correo, usa tu usuario.» | V10 |
| D2-15 | 2 | Separador «Acceso rápido» | V10 |
| D2-16 | 2 | Google con icono local + logo gris centrado debajo (`opacity-40 grayscale`) | V10, D-A/D-B |
| D2-17 | 2 | Prueba social: texto con cifras reales de `PublicStatsBlock` (umbral +50) | V10, Q19-03 |
| D9-1 | 9 | Tarjeta de emergencia oscura `rounded-[32px]`: alergias críticas, contactos (texto plano sin `tel:`, regla de privacidad vigente) y aviso «Esta información es solo para casos de emergencia. No compartas este enlace.» | Estilo + datos reales de `EmergencyPublicPage` |
| D9-2 | 9 | Tarjeta de cuidador blanca: tareas con estado y botón «Marcar hecho» | Estilo + tareas reales de `CareLinkPage` |
| D9-3 | 9 | Tarjeta de resumen `forest`: nombre, peso, edad | Estilo + datos reales de `SharedPage` |

### V14.B — DECISIÓN DE NEO (exige dato/función inexistente, recurso externo, o contradice contrato o decisión previa; **Sati no resuelve**)

| ID | Draft | Elemento del draft | Causa | Valor mientras Neo no decida |
|---|---|---|---|---|
| D1-7 | 1 | Engranaje `btn-context-settings` | Sin función real | No se dibuja |
| D1-9 | 1 | Insignia «Perfil Activo» (`bg-lime`) | No existe estado «activo» de perfil | No se dibuja |
| D1-10 | 1 | Insignias verificado (`verified-check`) y ubicación «En {Tipi}» (`map-point`) | Sin dato de verificación; la ubicación solo coincide con el Tipi activo si Neo lo confirma | No se dibujan |
| D1-12 | 1 | Botón «Compartir» (`share-bold-duotone`) del hero | No hay función de compartir en la ficha | No se dibuja |
| D1-13 | 1 | Tarjeta «Pendientes de hoy» (próxima medicina «en 2h», enlace «Ir a Modo Cuidador») | Exige calcular próxima dosis/hora relativa: dato inexistente | No se dibuja |
| D1-14 | 1 | Tarjeta «Emergencia» (alergia, texto «Ficha QR activada y visible...», «Ver Ficha QR») | Afirma un estado de QR que el producto no expone en esa vista; las alergias críticas y el QR existen en otros componentes | No se dibuja |
| D1-15 | 1 | Tarjeta «Escena del Hogar» (cambiar foto, «Luz de día») | Contradice Q19-02=1 (escena oculta, decisión de Neo) | No se dibuja |
| D1-18 | 1 | Barra inferior móvil de 4 iconos | Rompe orden de foco y duplica destinos (D19-02, v2.5 C2) | No se dibuja |
| D1-19 | 1 | Icono para «Acerca de» | Ningún draft lo dibuja | Sin icono |
| D1-20 | 1 | Etiqueta «Hogares» (drafts 3, 4, 5 dicen «Tipis») | Vocabulario del producto/spec | «Tipis» |
| D-C1 | 1, 3, 4 | Icono de Mascotas (heart-pulse / paw-print / dog) y Respaldo (shield-check / database) distintos según el draft | Los drafts se contradicen | Los del draft 1 |
| D2-7 | 2 | Pila de 3 avatares `pravatar.cc` junto a la prueba social | Recurso externo (CSP 018) y personas inventadas | No se dibuja la pila; sí el texto (D2-17) |
| D2-11 | 2 | «Accede a tu panel de salud animal.», «Comienza a trackear la salud de tus mascotas.» (y «Nueva Cuenta») | Contienen «salud»/«trackear»; Neo autorizó solo dos cambios de copy en este draft | Se conservan tal cual el draft hasta que Neo indique otro copy; **pendiente de confirmación** |
| D9-4 | 9 | Envoltorio «System Showcase», nav «Emergencia/Cuidador/Clínico», numeración 01/02/03, pie «Términos de Servicio/Privacidad/Contacto» | No es pantalla del producto; «Contacto» sin canal (D19-03) | No se dibujan; pie legal real |
| D9-5 | 9 | Barra «50% completado» y «Hecho por Juan a las 09:15» (cuidador) | Requiere confirmar que `CareLinkPage` expone total y autor/hora; si no, es dato inexistente | Solo lo que la API ya devuelve |
| D9-6 | 9 | Resumen: «Último diagnóstico», «Documentos recientes» (descarga) y botones imprimir/descargar | No hay campos ni función equivalentes en `SharedSummary` | No se dibujan |
| D19-03 | 8, 9, 10 | Pie «Contacto»/«Soporte» | Sin canal real | No se muestra |
| D19-04 | 5 | «Centro de ayuda», «Soporte», idioma/zona horaria | Sin función real | No se muestran |

Los elementos de los drafts 3..8, 10..14 distintos de los citados arriba se rigen por V13: estilo y elementos del draft, datos y acciones reales en la misma posición; si Keymaker o Sati encuentran un elemento visual que exigiría dato o función inexistente, lo añaden aquí como nueva fila **DECISIÓN DE NEO** (no lo omiten).

## V15. Decisiones abiertas para Neo (Nivel 2)

Además de la tabla V14.B:

| ID | Pregunta | Valor por defecto aplicado |
|---|---|---|
| D19-01 | Chip de perfil como menú desplegable (draft) o enlace directo con «Cerrar sesión» visible (hoy) | Menú con «Perfil» y «Cerrar sesión» (V5) |
| D19-02 | Barra de navegación inferior móvil del draft 1 (= D1-18) | No implementada: duplica destinos, iconos sin etiqueta y rompe el orden de foco |
| D19-03 | Pie «Contacto»/«Soporte» de los drafts 8, 9, 10 | No existe canal real; no se muestra |
| D19-04 | «Centro de ayuda» y «Soporte» del draft 5 | No se muestran |
| D19-T1 | `midnight`/`forest` con 3 pares de hex distintos entre drafts (`#121623/#0F172A/#0B1A14`; `#1F3D36/#1D4F3A`) | `midnight #121623`, `forest #1F3D36` (draft 1 y logo) |
| D19-T2 | `terracota` con 5 hex distintos y valor actual `#C4552D` con regla de uso restringido | Se mantiene `#C4552D` para texto/controles y el valor del draft 1 solo en acentos decorativos |

Ninguna impide arrancar el bloque A: los valores por defecto están fijados. Resueltas por Neo en v3.1 (ya no son decisiones): D-A (logo imagen SVG), D-B (draft 2 completo), D-C (burbujas e iconos), D-D (foto `tipi-login.jpg`); K4 derogado.

## V16. Invariantes que no cambian (v2.5 §8 sigue vigente)

Roles `tablist`/`tab`/`tabpanel`/`listbox`/`option`, `aria-*`, `data-testid`, ids (`pet-panel`, `main-content`), foco visible, `prefers-reduced-motion`, objetivos táctiles de 48 px, un único «Nueva mascota» en el DOM, textos reales, rutas y contratos. Verificación a 320, 768, 1024 y 1280 px y axe-core WCAG 2.1 AA en el cierre (T2690).

---

# PARTE II — v2.5 (referencia; ver nota de precedencia arriba)

# ARGOS — Blueprint de interfaz v2.5 (diseño visual, estructura y componentes) — conservado como Parte II

- **Fecha:** 2026-11-14. **Autora:** Sati (Directora de Arte y Diseñadora de Producto). **Versión:** 2.5 (decisión de Neo, opción C de la pieza T295 y petición de v2.5: §5.3 `/backup` recoge REQ-UI2-007 con arrastre, previsualización y barra de fases, y se registran las desviaciones aceptadas D4 a D9 en §9; v2.4 archivada en `claude/archivo/ui_blueprint-v2.4.md`, v2.3 archivada en `claude/archivo/ui_blueprint-v2.3.md`, v2.2 en `claude/archivo/ui_blueprint-v2.2.md`, v2.1 en `claude/archivo/ui_blueprint-v2.1.md`, v2.0 en `claude/archivo/ui_blueprint-v2.0.md`). **Estado:** REVIEW (pendiente de que `/oracle` confirme que §5.3 coincide con REQ-UI2-007 y que las desviaciones aceptadas están bien justificadas).
- **Sustituye a:** v1.1 (archivada en `claude/archivo/ui_blueprint-v1.1.md`). La v1.1 definía tokens y apéndices; sus tokens se conservan aquí sin cambio de valor. Los pares de contraste de v1.1 se consultan en ese archivo, no se citan por cifra.
- **Decisión de estructura:** Propuesta A, "Riel y ficha" (`ui_propuestas_estructura.md`), aprobada por Neo el 2026-11-14 como arquitectura visual definitiva.
- **Contrato funcional de entrada (inmutable):** `architecture_spec.md` (raíz del repositorio), secciones 2, 3 y 4.
- **Alcance:** especificación visual y de componentes. No modifica código fuente, contratos ni especificaciones. La implementación la hace `/keymaker` en `src/presentation/web/` **solo tras la auditoría de `/oracle` y la orden de Neo**.
- **Referencia visual "pawly":** se toma composición (riel de miniaturas, hero con titular grande, bento), ligereza del marco glass y paleta. No se toma ningún widget, métrica ni texto (Mood, Water Intake, Activity %, Smart Care, Vet Care Tips, Upgrade, campana, variación %).
- **Convención:** `[UI]` = existe hoy. `[FIX B-1]` = adición de control (`roleOnJoin`). Las únicas adiciones son [FIX B-1] y las excepciones D3 listadas en §4.4. Lo marcado `[CONTRATO]` o `[BRECHA]` queda fuera (ver Apéndice A).

---

## 0. Cambios respecto a v1.1

| # | Cambio | Motivo |
|---|---|---|
| C1 | La cabecera sólida pasa a una fila dentro del marco glass | Propuesta A; el marco manda y el contenido gana protagonismo |
| C2 | Navegación en el flujo superior en todos los viewports (no hay barra inferior fija) | Mantiene el orden de foco = orden visual (WCAG 2.4.3). La barra inferior de la propuesta se descarta en v2.0 |
| C3 | `/`: lista de mascotas pasa de columna de tarjetas a riel de avatares (`listbox`) | Propuesta A aprobada |
| C4 | Ficha: columna única pasa a bento (hero, edad, peso, alertas) | Propuesta A aprobada; datos reales del contrato |
| C5 | Tarjeta oliva de alertas con recuento completo de `alertsSummary` | Decisión D3 de Neo |
| C6 | Avatar con foto: `data:` directo; `http(s)` con `referrerPolicy="no-referrer"` y fallback a iniciales | Decisión D1 de Neo |
| C7 | Formulario de registro: abierto si el módulo está vacío; si hay registros, panel inline con `<details>` que no se cierra al guardar | Decisión D2 de Neo |
| C8 | Exactamente un botón "Nueva mascota" en el DOM | Decisión 5 de Neo (modo estricto de Playwright) |
| C9 | Tokens, paleta, semáforo, colores de dueño, tipografía y matriz de contraste | Sin cambios de valor (ratificados por Neo) |
| C10 (v2.1) | Opción del riel con datos completos de la tarjeta (§4.2) | H-BP2-1 |
| C11 (v2.1) | `<main id="main-content">` y `<div id="pet-panel" role="tabpanel">` son elementos distintos (§3.1, §8.B) | H-BP2-2 |
| C12 (v2.1) | Regla D2 sin ambigüedad: `open` es estado local inicializado al montar (§4.5) | H-BP2-3 |
| C13 (v2.1) | Indicador no cromático de 2 px en el estado activo (§2.4, §2.6) | H-BP2-6 |
| C14 (v2.1) | Formato de peso "valor kg" y signo U+2212 (§4.5) | H-BP2-7 |
| C15 (v2.1) | Ancho de verificación 768 px; decisión H-BP2-4 = Opción A; navegación directa de cuatro enlaces sin menú de avatar ni barra inferior, conforme a REQ-UI2-001 enmendado; pantalla `/cuenta` (§4, §5.4, §9) | Decisión de Neo 2026-11-14 |

---

## 1. Decisiones aprobadas por Neo (2026-11-14)

| # | Decisión | Aplicación en esta versión |
|---|---|---|
| 1 | Arquitectura: Propuesta A. Marco glass único (L1 blur desde 640 px; 0 en móvil 320 px). Bento de 4 piezas con datos reales | Secciones 3 y 4 |
| 2 | D1 avatarUrl: prioridad a `data:image/*`. URL `http(s)` con `referrerPolicy="no-referrer"` y fallback automático en `onError` a círculo con iniciales y glifo de especie | Sección 4.2 |
| 3 | D2 formularios: el formulario del módulo activo está en el DOM. Abierto si la lista está vacía; si hay registros, en panel inline accesible. No se cierra al guardar | Sección 4.5 |
| 4 | D3 indicadores: tarjeta oliva con el recuento completo de `alertsSummary`. Solo "Solo lectura" existente; sin `myRole` | Sección 4.3 y 4.6 |
| 5 | Un único "Nueva mascota" en el DOM | Sección 4.1 |
| 6 | H-BP2-4: **Opción A.** Riel `flex` con scroll y roles `listbox`/`option` ratificado; sin grilla de 1/2/3 columnas en el selector de `/`. La enmienda de `rebanada6-recorridos.spec.ts:84-86` la hará Keymaker más adelante | Sección 4.8 |
| 7 | Decisión cerrada: navegación directa de cuatro enlaces dentro del marco, sin menú de avatar ni barra inferior fija (orden de foco, WCAG 2.4.3), conforme a REQ-UI2-001 enmendado. Ancho de verificación 768 px (REQ-UI2-008) | Secciones 0 (C2), 4, 9 |
| 8 | `/cuenta` se define solo con campos y acciones del contrato `[UI]` | Sección 5.4 |

---

## 2. Sistema de design tokens (CSS / Tailwind v3)

Los valores se declaran como `theme.extend.colors` en `tailwind.config.ts` (lo implementa Keymaker). Los valores HEX son los de v1.1, verificados en contraste.

### 2.1 Paleta de marca y superficies

| Token | Nombre | HEX | Uso |
|---|---|---|---|
| `primary` | Oliva Argos | `#1d4f3a` | Botón principal, tarjeta de alertas, texto de enlace activo, anillo de foco |
| `primary-hover` | Oliva profundo | `#173f2f` | Hover de botón principal |
| `secondary` | Musgo | `#35573f` | Fondo de iniciales de avatar sin color de dueño |
| `accent` | Lima Argos | `#c5f35a` | Pestaña activa, punto focal. **Solo como fondo**, con texto `primary` (7.32:1). Nunca texto ni anillo sobre blanco (1.29:1) |
| `accent-soft` | Lima suave | `#e9fbc4` | Fondo de tarjeta de mascota activa en el riel |
| `sky` / `meadow` / `cream` | Cielo / Pradera / Crema | `#eaf6ff` / `#e6f2ea` / `#f4f8ef` | Degradado de fondo (`bg-app`) |
| `surface-solid` | Blanco | `#ffffff` | Tarjetas interiores, formularios, filas |
| `surface-glass` | Blanco translúcido | `#ffffff` al 70 % (`sm:bg-white/70`) | Marco L1 (desde 640 px) |
| `text-primary` | Tinta | `#0f172a` | Texto principal (17.85:1 sobre blanco) |
| `text-muted` | Gris texto | `#475569` | Texto secundario (7.58:1 sobre blanco) |
| `border-subtle` | Borde de cristal | `#ffffff` al 40 % (`border-white/40`) | Canto del marco |
| `border-strong` | Borde de control | `#64748b` | Campos y botones secundarios |
| `pastel-mint` / `pastel-cream` / `pastel-sky` | Micro-etiquetas | `#d9f5e6` / `#fbf5dc` / `#dbeafe` | Etiquetas de categoría (texto `#14532d` / `#713f12` / `#1e3a8a`) |
| `danger` | Rojo de error | `#b91c1c` (texto `#991b1b` sobre `#fef2f2`) | Errores y eliminación |

### 2.2 Colores de dominio (sin cambio de significado)

| Token | Fondo | Texto | Contraste |
|---|---|---|---|
| `owner-1` (`OWNER_COLOR_1`) | `#1d4ed8` | `#ffffff` | 6.70:1 |
| `owner-2` | `#047857` | `#ffffff` | 5.48:1 |
| `owner-3` | `#b91c1c` | `#ffffff` | 6.47:1 |
| `owner-4` | `#7e22ce` | `#ffffff` | 6.98:1 |
| `owner-5` | `#b45309` | `#ffffff` | 5.02:1 |
| `owner-6` | `#0f766e` | `#ffffff` | 5.47:1 |
| `owner-7` | `#be185d` | `#ffffff` | 6.04:1 |
| `owner-8` (`OWNER_COLOR_8`) | `#4338ca` | `#ffffff` | 7.90:1 |

Fuente: `OWNER_COLORS` y `OWNER_TEXT_COLOR` de `view-model.ts`. Ninguno se aclara.

**Semáforo sanitario (`UI_BADGE_STYLE`, `uiBadge`):**

| `uiBadge` | Fondo | Texto | Borde | Contraste |
|---|---|---|---|---|
| `DANGER_RED` | `bg-red-100` | `text-red-900` (`#7f1d1d`) | `border-red-700` | 8.20:1 |
| `WARNING_AMBER` | `bg-amber-100` | `text-amber-900` (`#78350f`) | `border-amber-700` | 8.15:1 |
| `SUCCESS_GREEN` | `bg-emerald-100` | `text-emerald-900` (`#064e3b`) | `border-emerald-700` | 8.57:1 |
| `NEUTRAL_GRAY` | `bg-slate-100` | `text-slate-800` (`#1e293b`) | `border-slate-500` | 13.35:1 |

El texto siempre acompaña al color: el `label` del `alert` y el prefijo "Semáforo {color}: " para lector de pantalla.

### 2.3 Tipografía

- **Familia:** pila del sistema, sin fuentes web (requiere autorización de Neo, no concedida para web fonts). `font-sans`: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`.
- **Datos numéricos:** `tabular-nums` en edades, pesos, medidas, fechas, contadores y tablas.

| Uso | Clase | Tamaño / line-height | Peso |
|---|---|---|---|
| Wordmark "Argos" | `text-lg` | 18/28 | 700, `tracking-tight` |
| Titular de la mascota (hero, `h2`) | `text-4xl lg:text-5xl` | 36/40 y 48/52 | 700 |
| Título de página (`h1`) | `text-2xl` | 24/32 | 700 |
| Título de tarjeta (`h3`) | `text-lg` | 18/28 | 600 |
| Cifra del bento | `text-2xl` | 24/32 | 700, `tabular-nums` |
| Cuerpo | `text-base` | 16/24 | 400 |
| Apoyo y metadatos | `text-sm` | 14/20 | 400, `text-muted` |
| Etiqueta de campo | `text-sm` | 14/20 | 600 |
| Micro-etiqueta | `text-xs` | 12/16 | 600 |

Regla: líneas de párrafo ≤ 80 caracteres (`max-w-prose`).

### 2.4 Radios, espaciado, sombras y superficies

| Elemento | Clases |
|---|---|
| Marco principal (L1) | `bg-white/90 sm:bg-white/70 sm:supports-[backdrop-filter]:backdrop-blur-md border border-white/40 rounded-3xl shadow-[0_8px_32px_rgba(15,23,42,0.06)] p-4 sm:p-6` |
| Marco de autenticación | Misma regla; `p-6` |
| Tarjeta interior (edad, peso, hogar, formularios, módulo) | `bg-white border border-slate-200 rounded-2xl shadow-sm p-4` (sin blur) |
| Tarjeta de alertas (bloque oscuro) | `bg-primary text-white rounded-2xl p-5 shadow-sm` (sin blur) |
| Avatar del riel y del hero | `rounded-full` (ver 4.2) |
| Riel item activo | `bg-accent-soft border-2 border-primary` |
| Diálogo `alertdialog` (en línea, `aria-modal="false"`) | `bg-red-50 border-2 border-danger rounded-2xl p-4` sin velo y sin blur |
| Botón principal | `rounded-full bg-primary text-white min-h-12 px-5 font-semibold hover:bg-primary-hover disabled:opacity-60` |
| Botón secundario | `rounded-full border border-primary text-primary bg-white min-h-12 px-5 font-semibold hover:bg-meadow` |
| Botón sobre oliva (secundario invertido) | `rounded-full bg-white text-primary min-h-12 px-5 font-semibold hover:bg-meadow` (9.41:1) |
| Botón de peligro | `rounded-full bg-danger text-white min-h-12 px-5 font-semibold hover:bg-red-800` |
| Pestaña activa | `relative rounded-full bg-accent text-primary font-semibold min-h-12 px-4` + indicador no cromático: línea de 2 px `bg-primary` (`after:absolute after:inset-x-4 after:bottom-1.5 after:h-0.5 after:bg-primary`). Contraste del indicador: 7.32:1 sobre lima y 8.71:1 sobre marco 70 % (≥ 3:1, WCAG 1.4.11). El estado no depende solo del color |
| Pestaña inactiva | `rounded-full text-primary font-medium min-h-12 px-4 hover:bg-white` (sin indicador) |
| Campo de texto / select | `rounded-xl border border-border-strong bg-white px-3 py-3 min-h-12 text-text-primary placeholder:text-slate-500` |

- **Espaciado:** múltiplos de 4 px (`gap-2`=8, `gap-3`=12, `gap-4`=16, `gap-6`=24). Gutter lateral 16 px; 24 px desde `sm`.
- **Radios:** `rounded-full` (píldoras, avatares), `rounded-2xl` (tarjetas), `rounded-3xl` (marcos).
- **Sombras:** solo la del marco y `shadow-sm` en tarjetas.

### 2.5 Fondo y presupuesto de `backdrop-filter`

| Capa | Elemento | Blur | Máximo |
|---|---|---|---|
| L0 | `body`: degradado `bg-app` (`sky` → `meadow` → `cream`) + `bg-deco` (líneas concéntricas, `primary` al 8 %, `aria-hidden`, `pointer-events-none`) | No | — |
| L1 | Marco principal (rutas autenticadas) y marco de autenticación | `backdrop-blur-md` solo ≥ 640 px y con soporte | **1** en tablet y escritorio; **0** en móvil < 640 px |
| — | Cabecera (dentro del marco, sin blur propio), tarjetas, bento, riel, pestañas, diálogos en línea | **Prohibido** | 0 |

Garantía: como máximo un `backdrop-filter` activo en cualquier viewport. `bg-deco` se oculta en < 640 px.

**Contraste del marco (peor caso):** texto sobre marco al 70 % (compuesto `#f3f7f5`) y sobre marco al 90 % (`#fbfcfc`). Ver 2.6.

### 2.6 Matriz de contraste

Cálculo WCAG 2.1 (luminancia relativa). Los pares de v1.1 están en `claude/archivo/ui_blueprint-v1.1.md` (0 fallos). Pares nuevos de v2.0 y v2.1 (recalculados con script de luminancia relativa WCAG 2.1 en la sesión de enmienda):

| Combinación | Texto / fondo | Ratio | Estado |
|---|---|---|---|
| Texto principal sobre marco 70 % | `#0f172a` / `#f3f7f5` | 16.52:1 | ✔ AA |
| Texto muted sobre marco 70 % | `#475569` / `#f3f7f5` | 7.01:1 | ✔ AA |
| Enlace de navegación inactivo (oliva sobre marco 70 %) | `#1d4f3a` / `#f3f7f5` | 8.71:1 | ✔ AA |
| Pestaña de navegación activa (oliva sobre lima) | `#1d4f3a` / `#c5f35a` | 7.32:1 | ✔ AA |
| Texto blanco sobre tarjeta de alertas | `#ffffff` / `#1d4f3a` | 9.41:1 | ✔ AA |
| Botón secundario invertido (oliva sobre blanco) | `#1d4f3a` / `#ffffff` | 9.41:1 | ✔ AA |
| Iniciales de avatar sin dueño (blanco sobre musgo) | `#ffffff` / `#35573f` | 8.12:1 | ✔ AA |
| Iniciales de avatar con dueño | `#ffffff` / `owner-N` | 5.02 a 7.90:1 | ✔ AA |
| Insignia "Solo lectura" | `#1e293b` / `#ffffff` con borde `border-strong` | 14.63:1 | ✔ AA |
| Foco lima sobre la tarjeta de alertas (oliva) | `#c5f35a` / `#1d4f3a` | 7.32:1 | ✔ AA no-texto |
| Indicador de 2 px de pestaña y enlace activos (no-texto) sobre lima | `#1d4f3a` / `#c5f35a` | 7.32:1 | ✔ AA no-texto (≥ 3:1) |
| Indicador de 2 px sobre marco 70 % / marco 90 % | `#1d4f3a` / `#f3f7f5` y `#fbfcfc` | 8.71:1 / 9.16:1 | ✔ AA no-texto |
| Texto muted en la opción activa del riel | `#475569` / `#e9fbc4` | 6.88:1 | ✔ AA |
| Texto de tinta en la opción activa del riel | `#0f172a` / `#e9fbc4` | 16.20:1 | ✔ AA |
| Línea "Alertas" roja (vencidas > 0) | `#7f1d1d` / `#fee2e2` | 8.20:1 | ✔ AA |
| Línea "Alertas" ámbar (solo próximas > 0) | `#78350f` / `#fef3c7` | 8.15:1 | ✔ AA |
| Línea "Alertas" neutra (0 y 0) | `#1e293b` / `#f1f5f9` | 13.35:1 | ✔ AA |
| Texto "Dueño: nombre" sin color (Mis mascotas) | `#1e293b` / `#ffffff` y `#e9fbc4` | 14.63:1 / 13.28:1 | ✔ AA |
| Insignia de dueño con color (hogar), blanco sobre `owner-N` | `#ffffff` / `owner-1`, `owner-2` | 6.70:1 / 5.48:1 | ✔ AA (resto en 2.2) |
| Texto de la zona de peligro de `/cuenta` | `#7f1d1d` / `#fef2f2` | 9.16:1 | ✔ AA |
| **Lima como texto o anillo sobre blanco (prohibido)** | `#c5f35a` / `#ffffff` | **1.29:1** | ✘ no se usa |

**Reglas:** el estado activo (pestaña, enlace de navegación) combina relleno lima y línea de 2 px `primary`; el lima nunca es texto ni borde sobre blanco; el texto sobre lima es `primary`; el texto de insignias de dueño es blanco; el color nunca transmite solo: siempre hay texto y, en el semáforo, el `uiBadge` visible o su texto.

### 2.7 Foco, toque y movimiento

- **Foco visible:** `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-white`. Sobre la tarjeta de alertas (oliva): `focus-visible:ring-accent focus-visible:ring-offset-primary`.
- **Área táctil:** ≥ 48 × 48 px en botones, pestañas, casillas, campos, opciones del riel y botones del avatar.
- **Movimiento:** sin animaciones de entrada; transición de color de 150 ms; con `prefers-reduced-motion` se elimina.

---

## 3. Marco compartido y navegación (`AppShell`)

### 3.1 Estructura

```
<body>  (bg-app + bg-deco)
  <a href="#main-content">Saltar al contenido</a>      (oculto; visible al foco)
  <div class="marco L1">                               (única capa de blur)
    <header>
      <p>Argos (wordmark)</p>
      <nav aria-label="Principal">Mascotas · Hogares · Respaldo · Perfil</nav>
      <div>displayName · [Cerrar sesión]</div>
    </header>
    <main id="main-content" tabIndex="-1">          (landmark; NO lleva role ni id de panel)
      <div id="pet-panel" role="tabpanel" aria-labelledby="context-tab-<id>">…</div>   (solo en `/`)
    </main>
  </div>
</body>
```

`main#main-content` y `div#pet-panel` son elementos distintos: un solo `id` por elemento, y `role="tabpanel"` nunca va sobre `<main>`. Ambas pestañas de contexto (`aria-controls="pet-panel"`) controlan el mismo panel; al cambiar de pestaña cambia su `aria-labelledby`.

Rutas públicas (`/login`, `/register`): el mismo marco L1 centrado, sin `<header>` de navegación; el `<main id="main-content">` vive dentro.

### 3.2 Cabecera dentro del marco

| Elemento | Especificación |
|---|---|
| Wordmark "Argos" | `text-lg font-bold tracking-tight text-primary`. Texto, sin logo gráfico |
| Navegación (`aria-label="Principal"`) | Cuatro `NavLink` (Mascotas, Hogares, Respaldo, Perfil). Escritorio: fila a la derecha del wordmark. Móvil: fila que envuelve (`flex-wrap`); cada enlace `min-h-12` |
| Enlace "Mascotas" (`to="/"`, `end`) | Activo: `bg-accent text-primary` con indicador de 2 px `primary` (2.4). Inactivo: `text-primary underline-offset-4 hover:underline` |
| Enlace "Hogares" (`to="/households"`) | Igual; contiene las dos insignias de contadores |
| Insignia `[data-household-count]` | `rounded-full bg-primary text-white px-2 text-xs font-bold tabular-nums` con el atributo `data-household-count="N"`, el número y la palabra visible "hogares" dentro de la píldora ("2 hogares", `aria-hidden`). `sr-only`: "1 hogar" / "N hogares" |
| Insignia `[data-pending-invitations]` | `rounded-full bg-amber-300 text-slate-900 px-2 text-xs font-bold tabular-nums` con `data-pending-invitations="N"`, el número y la palabra visible "invitaciones" ("1 invitaciones", `aria-hidden`; el plural fijo es el texto literal del contrato). `sr-only`: "1 invitación pendiente" / "N invitaciones pendientes" |
| Enlace "Respaldo" (`to="/backup"`) | Igual que "Mascotas" |
| Enlace "Perfil" (`to="/cuenta"`) | Igual que "Mascotas". Decisión cerrada: REQ-UI2-001 (enmendado) define la navegación directa con cuatro enlaces; "Perfil" es un enlace directo del marco, sin menú del avatar ni barra inferior |
| Nombre del usuario | `text-sm text-text-primary`. En < 480 px: `sr-only min-[480px]:not-sr-only` |
| "Cerrar sesión" | Botón secundario (`border-primary text-primary`) |

Orden de tabulación = orden visual: salto, wordmark (no focalizable), navegación, nombre, "Cerrar sesión", contenido.

Estados: sin contadores (0) se muestra "0", no se oculta.

---

## 4. `/` — Mascotas (Propuesta A: "Riel y ficha")

Breakpoints: base 320 px, `sm` 640 px, `md` 768 px, `lg` 1024 px, `xl` 1280 px. **Anchos de verificación: 320, 768, 1024 y 1280 px** (REQ-UI2-008 de `specs/002-plataforma-v21/spec.md:270`, que reemplaza a REQ-UI-004; REQ-UI-004 de `architecture_spec.md:385` cubre solo "desde 320 px"). A 768 px el riel sigue en fila horizontal con scroll interno (el riel vertical empieza en `lg`); sin scroll horizontal de página.

**Navegación móvil (decisión cerrada, conforme a REQ-UI2-001 enmendado):** no hay barra inferior fija en ningún ancho. La navegación (incluido "Perfil") vive en la cabecera del marco, en el flujo, para que el orden de foco coincida con el visual (WCAG 2.4.3). Sin discrepancia abierta con REQ-UI2-001.

### 4.1 Composición

**Escritorio (≥ 1024 px):**

```text
+--[ MARCO GLASS · L1 blur ]------------------------------------------------------+
| Argos                       [Mascotas] [Hogares 2 hogares·1 invitaciones] [Respaldo] [Perfil]  Ana [Cerrar sesión] |
|----------------------------------------------------------------------------------|
| Contexto: (Mis mascotas) (Casa Pérez)                  [Buscar mascota] [Especie v]|
|----------------------------------------------------------------------------------|
| RIEL (listbox)| HERO                                           | ALERTAS (oliva)  |
|  (A) *        |  Argos                       [avatar 96 px]    | 3 alertas activas|
|  (B)          |  Perro · Labrador · Macho · nació 2019-03-02   | ! 2 vencidas     |
|  (C)          |  [Dueño: Ana]  [Solo lectura]                  | ◷ 1 próximas     |
|  (D)          |  [Editar] [Eliminar]                           | ✓ 2 al día       |
|               |------------------------------------------------| Dueño: Ana       |
| [+ Nueva      |  EDAD              |  PESO                     | [Registrar peso] |
|   mascota]    |  7 años, 8 meses   |  28.40 kg                 |                  |
|               |------------------------------------------------|------------------|
|               |  [Peso][Medidas][Vacunas][Desparasitación][Consultas][Parámetros]|
|               |  <details> Registrar peso (abierto si vacío)                     |
|               |  gráfico SVG 600×220 (izq.)  |  tabla de peso (der.)            |
+----------------------------------------------------------------------------------+
```

- Riel: columna de 156 px (v2.0: 104 px; ensanchada para mostrar los datos de la tarjeta, H-BP2-1). Hero y bento: 7/12 y 5/12 de la fila. Edad y peso: 50/50 bajo el hero.
- Módulo: gráfico y tabla en dos columnas desde `lg`.

**Móvil (320 px):**

```text
+------------------------------+
| Argos        [Cerrar sesión] |   marco sin blur (90 %)
| [Mascotas][Hogares 2][Resp.] |
| (Mis mascotas)(Casa Pérez)>> |   pestañas con scroll interno
| [Buscar mascota          ]   |
| [Especie v]                  |
| (A)* (B) (C) (D) [+ Nueva]>> |   riel horizontal, scroll interno
|------------------------------|
| Argos                        |   h2
| Perro · Labrador · Macho     |
| [Dueño: Ana] [Solo lectura]  |
| +--------------------------+ |
| | 3 alertas activas        | |   ALERTAS primero
| | ! 2 vencidas ◷ 1 próximas| |
| | ✓ 2 al día               | |
| | Dueño: Ana               | |
| | [Registrar peso]         | |
| +--------------------------+ |
| +-----------++-------------+ |
| | EDAD      || PESO        | |
| | 7a 8m     || 28.40 kg    | |
| +-----------++-------------+ |
| [Peso][Medidas][Vacunas]>>   |
| <details> o tabla (región)   |
+------------------------------+
```

En móvil las alertas van antes que edad y peso: responde "¿qué requiere atención?" en menos de 2 segundos.

### 4.2 Riel de mascotas y avatar (D1)

**Contenedor:** `<ul role="listbox" aria-label="Mascotas">`. Desde `lg` (1024 px): columna vertical de 156 px, scroll interno con `max-h-[36rem]`. Debajo de `lg` (320 y 768 px): fila horizontal `overflow-x-auto` (`flex`, `snap-x`). Es un riel `flex` con scroll, no una grilla (decisión 6, §4.8). El botón "Nueva mascota" va **fuera** del `<ul>` (un único botón en el DOM) y solo en el contexto "Mis mascotas".

**Opción:** `<li role="option" aria-selected data-pet-id tabIndex>`, tarjeta vertical centrada de 148 px de ancho en fila (100 % de la columna en escritorio), `p-2 rounded-2xl`, área ≥ 48 px. Cada opción lleva **todos** los datos `[UI]` de la tarjeta (`PetCardView`, `architecture_spec.md:160-172`) en el DOM, sin inventar ninguno:

| # | Línea (de arriba abajo) | Campo del contrato | Texto exacto | Estilo | Regla de dato |
|---|---|---|---|---|---|
| 1 | Avatar 64 px (+ glifo de especie; aro de dueño solo en hogar) | `profile.name`, `owner.colorToken` | iniciales | ver abajo | `aria-hidden` |
| 2 | Nombre | `profile.name` | "Argos" | `text-sm font-semibold`, una línea con elipsis | — |
| 3 | Especie y edad | `profile.species`, `computedAge` | "Perro · 7 años, 8 meses" | `text-xs text-muted tabular-nums` | edad = "N años, M meses" del servidor; la UI no la calcula |
| 4 | Peso | `latestWeightKg` | "28.40 kg" o "Sin peso" | `text-xs text-muted tabular-nums` | 2 decimales + " kg"; nulo = "Sin peso" |
| 5 | Alertas | `alertsSummary.overdueCount`, `dueSoonCount` | **"Alertas: N vencidas · M próximas"** (literal; siempre ambos números, también con 0; plural fijo "próximas") | `text-xs font-bold rounded-[10px] px-2`; fondo rojo `bg-red-100 text-red-900` si N > 0; ámbar `bg-amber-100 text-amber-900` si N = 0 y M > 0; neutro `bg-slate-100 text-slate-800` si ambos son 0 | El texto lleva el significado; el color solo refuerza. Un único nodo de texto, para que el literal exista en el DOM |
| 6 | Dueño | `owner.displayName`, `owner.colorToken` | "Dueño: Ana" | **En contexto "Mis mascotas":** texto plano `text-xs font-semibold text-slate-800`, sin color, `data-owner-badge="none"` (`colorToken` es nulo fuera de hogares). **En contexto de hogar:** píldora con fondo `owner-N` y texto blanco, `data-owner-badge="OWNER_COLOR_N"` | El color nunca va solo: el texto "Dueño: nombre" siempre está |

El texto mínimo en toda la opción es 12 px (`text-xs`); no hay tamaños menores. En 156 px la línea 5 se parte en dos renglones (el texto no se trunca ni se oculta). Si el nombre accesible largo molesta, la opción lo hereda del contenido; no se usa `aria-label` que oculte los datos.

**Nombre accesible de la opción:** el contenido de la opción (nombre, especie y edad, peso, "Alertas: N vencidas · M próximas", "Dueño: nombre"). Compatible con `getByRole('option', {name})` por subcadena (`pet-dashboard.spec.ts:43,112,124`).

**Teclado:** flechas arriba/abajo **y** izquierda/derecha (aceptadas en ambos layouts); Inicio, Fin, Enter y Espacio seleccionan. Foco roving: `tabIndex=0` en la opción activa, `-1` en las demás.

**Avatar (`PetAvatar`), reglas de render según `avatarUrl`:**

| Valor de `avatarUrl` | Render | Notas |
|---|---|---|
| Nulo | Círculo con iniciales | Caso habitual |
| `data:image/png\|jpeg\|webp;base64,…` | `<img src alt="" >` | Sin petición de red |
| `http://` o `https://` | `<img src alt="" referrerPolicy="no-referrer" loading="lazy">` con `onError` | Al fallar (red, 404, bloqueo) cambia a iniciales. La recarga de página no reintenta el fallo |
| Cualquier otro | Iniciales | No se renderiza el valor |

**Iniciales:** primera letra de las dos primeras palabras del nombre, en mayúscula; `text-lg font-bold text-white`; fondo `owner-N` si hay `colorToken` (solo hogar), o musgo `#35573f` si no (Mis mascotas).

**Glifo de especie:** insignia de 20 px en la esquina inferior derecha del avatar, SVG en línea (`currentColor`, `aria-hidden`). Para `CANINE` y `FELINE` (las dos especies que hoy ofrece la UI) y para el resto, una huella genérica. Los glifos específicos por las 8 especies quedan para una iteración posterior; no se añaden dependencias.

**Aro de dueño:** solo en contexto de hogar (hay `colorToken`): anillo de 3 px del color del dueño alrededor del avatar (decorativo; el texto "Dueño: …" está en la opción y en el hero). En "Mis mascotas" no hay aro ni color de dueño.

**Privacidad (nota de Rama):** `referrerPolicy="no-referrer"` evita enviar la URL de la app, pero el navegador sigue haciendo la petición al servidor de la imagen (dirección IP y momento de la visita). Esa exposición la acepta Neo al decidir D1. Keymaker debe documentarla en el informe de implementación.

### 4.3 Hero y bento de la ficha

Contenedor de la ficha: `<article aria-labelledby="pet-title" data-pet-id="<id>">`. Grid: `grid grid-cols-2 gap-3 lg:grid-cols-12`.

| Pieza | Escritorio | Móvil | Contenido (campo real) | Superficie |
|---|---|---|---|---|
| **Hero** | 7 columnas | 2 columnas | `h2#pet-title` con `profile.name`; línea "Especie · raza · sexo · nació AAAA-MM-DD" (`profile.species`, `breed`, `sex`, `birthDate`); insignia de dueño (`owner`: texto "Dueño: nombre" sin color y `data-owner-badge="none"` en "Mis mascotas"; con color en hogar); "Solo lectura" cuando el usuario no tiene ninguna escritura permitida en la mascota (ninguno de `writeHealthEvents`, `writeWeightsAndMeasurements`, `writeAppointmentsAndParameters` ni `editPetBasics`; `architecture_spec.md` §4.1, RBAC); avatar 96 px (ver 4.2); botones "Editar" y "Eliminar" según permisos | Blanca, `rounded-2xl` |
| **Alertas** | 5 columnas, 2 filas | fila completa | Ver 4.4 | **Oliva `bg-primary`, texto blanco** |
| **Edad** | 3 columnas bajo el hero | 1 columna | `computedAge`: "N años, M meses" | Blanca |
| **Peso** | 4 columnas bajo el hero | 1 columna | `latestWeightKg`: "X.XX kg" o "Sin peso" | Blanca |

**Edad:** etiqueta "Edad" (`text-sm text-text-muted`) y valor `text-2xl font-bold tabular-nums`.
**Peso:** etiqueta "Último peso" y valor en `text-2xl font-bold tabular-nums`. Sin variación en % (no existe en el contrato).

### 4.4 Tarjeta de alertas (oliva, D3)

**Excepciones D3 declaradas.** Por la decisión D3 (ratificada por Neo el 2026-11-14: "tarjeta oliva con el recuento completo de `alertsSummary`") la tarjeta muestra tres elementos que `architecture_spec.md` no marca como `[UI]`. Son las únicas adiciones, junto con [FIX B-1]:

| Excepción | Origen | Estado en el contrato |
|---|---|---|
| `alertsSummary.totalActiveAlerts` | `architecture_spec.md:170,414` (B-8) | `[CONTRATO]` |
| `alertsSummary.upToDateCount` | idem | `[CONTRATO]` |
| Botón "Registrar peso" de la tarjeta (acceso rápido al formulario existente de Peso; no tiene endpoint propio) | decisión D3 | control nuevo de presentación; reutiliza `POST` de pesos |

Cifra total coherente: **"N alertas activas" = vencidas + próximas** (`totalActiveAlerts`). Las "al día" no son activas y van en línea aparte ("N al día"). Muestra: 2 vencidas + 1 próximas = "3 alertas activas", "2 al día".

| Línea | Campo | Texto visible | Icono (SVG, `aria-hidden`) |
|---|---|---|---|
| Título `h3` | — | "Alertas sanitarias" | — |
| Total | `alertsSummary.totalActiveAlerts` (= vencidas + próximas) `[D3]` | "N alertas activas" (`text-2xl font-bold tabular-nums`) | — |
| Vencidas | `alertsSummary.overdueCount` | "N vencidas" | Triángulo de aviso |
| Próximas | `alertsSummary.dueSoonCount` | "N próximas" | Reloj |
| Al día | `alertsSummary.upToDateCount` `[D3]` | "N al día" (línea aparte, no suma al total) | Marca de verificación |
| Dueño | `owner.displayName` | "Dueño: nombre" | — |
| Acción | — `[D3]` | "Registrar peso" (solo si `permissions.writeWeightsAndMeasurements`; `architecture_spec.md` §4.1, RBAC) | — |

- Cada línea tiene icono, número y texto: cumple el "doble código" sin depender del color.
- La línea de vencidas usa `data-alert-status` solo en las insignias del semáforo de los registros; aquí no se duplica el atributo.
- Acción "Registrar peso": abre el módulo Peso y su formulario (4.5). Es la única acción rápida (excepción D3); no hay controles sin endpoint.
- Sin alertas: "0 alertas activas" y "Todo al día" (copy de apoyo, excepción D3, no métrica nueva).
- Textos y color en blanco sobre oliva: 9.41:1.

### 4.5 Módulos de registros y formularios (D2)

**Pestañas de módulo:** `role="tablist"` `aria-label="Módulos de la ficha"`; seis pestañas (Peso, Medidas, Vacunas, Desparasitación, Consultas, Parámetros), `id="module-tab-<id>"`, `aria-controls="module-panel-<id>"`. Activa: `bg-accent text-primary`.

**Panel del módulo:** `role="tabpanel"` `id="module-panel-<id>"` `aria-labelledby="module-tab-<id>"` `tabIndex=0`. Orden dentro del panel:

1. **Bloque de registro** (condicionado al permiso de escritura granular del módulo, decisión de Neo H-V22-1 opción A; `architecture_spec.md` §4.1 y `RECORD_WRITE_PERMISSION` en `records.ts`): un `<details>` con el formulario dentro, montado solo si `permissions[<permiso del módulo>]` es verdadero. Mapeo: Peso y Medidas -> `writeWeightsAndMeasurements`; Vacunas y Desparasitación -> `writeHealthEvents`; Consultas y Parámetros -> `writeAppointmentsAndParameters`. `editPetBasics` queda reservado a editar los datos básicos de la mascota y no gobierna ningún registro. Sin el permiso, el módulo muestra solo su contenido (paso 2).
   - **Regla D2 (sin ambigüedad):** el atributo `open` del `<details>` es **estado local del componente**. Se inicializa **una sola vez, al montar el panel del módulo**: abierto si el módulo no tiene registros en ese momento (`registros === 0`), cerrado si los tiene. Después **no se recalcula**: ni tras guardar, ni cuando cambia el número de registros, ni al cambiar de pestaña dentro de la misma ficha. Solo el usuario lo cambia (pulsando el `summary`).
   - **El formulario se mantiene visible tras cada guardado.** Un `<details>` abierto sigue abierto; uno que el usuario abrió sigue abierto. Se limpia el formulario y se muestra el resultado con `role="status"`.
   - `<summary>` en forma de píldora primaria: "Registrar peso", "Registrar medidas", "Registrar vacuna", "Registrar desparasitación", "Registrar consulta", "Registrar parámetro".
   - **Escenario obligatorio de verificación:** módulo vacío -> el formulario está abierto -> guardar 3 veces seguidas sin pulsar `summary` -> el 2.º y el 3.er `fill` encuentran el campo visible (`pet-dashboard.spec.ts:63-68` y `:82-87`). Un módulo montado con registros arranca cerrado y exige un clic en `summary` antes del primer `fill`.
2. **Contenido del módulo:** lista, tabla, gráfico o texto de vacío (4.7).

Así el formulario está siempre en el DOM y, cuando se muestra, es visible. Las pruebas de `pet-dashboard.spec.ts:58-85` quedan cubiertas por el estado inicial "abierto si vacío" más la regla de no recalcular. Si una prueba rellena un módulo que ya tenía registros al montar sin pulsar el `summary`, fallará; la corrección es añadir el clic en la prueba, no abrir el formulario por defecto.

**Contenido por módulo (solo datos `[UI]`):**

| Módulo | Contenido | Estructura |
|---|---|---|
| Peso | Gráfico SVG y tabla "Evolución de peso" | SVG `viewBox="0 0 600 220"`, `role="img"`, `aria-label` "Evolución de peso: N mediciones, mínimo X, máximo Y". Puntos equiespaciados en orden cronológico, un `<circle>` por medición, línea `primary` de 2 px. Tabla de 4 columnas (`th scope="col"`): Fecha, Peso, Variación (kg), Variación (%) ("—"). **Formato de celdas:** peso y variación con unidad, "valor + espacio + `kg`" y 2 decimales ("28.40 kg"); variación positiva con "+" ("+0.30 kg"); variación negativa con el signo menos **U+2212** ("−0.40 kg", no el guion `-`); sin variación: "—" (como `view-model.ts:131,135`; las pruebas buscan "32.85 kg" y "−0.45 kg"). `whitespace-nowrap` en esas celdas; a 320 px la región desplazable (`tabIndex=0`) absorbe el ancho. El `aria-label` del gráfico usa el mínimo y el máximo de la propia tabla, y la línea sigue los datos (puntos en orden cronológico, altura proporcional al valor) `<caption>` solo para lector. Región `role="region"` desplazable con `tabIndex=0` |
| Medidas | Tabla "Medidas corporales" | 5 columnas: Fecha, Cuello, Pecho, Lomo, Cintura; `tabular-nums`; región desplazable |
| Vacunas | Lista | Nombre en negrita; "aplicada AAAA-MM-DD · refuerzo AAAA-MM-DD" o "Sin próxima fecha"; semáforo a la derecha |
| Desparasitación | Lista | Producto en negrita; "(Interna \| Externa) · aplicada … · próxima …"; semáforo |
| Consultas | Lista | "fecha · motivo · clínica"; "Diagnóstico: … Tratamiento: …" en `text-muted` |
| Parámetros | Lista | Categoría (micro-etiqueta pastel), título en negrita y descripción |

**Campos de los formularios (`RecordForm`):** el id de cada control es `<módulo>-<campo>`; `*` = obligatorio en la UI.

| Módulo | Título `h3` | Campos (etiqueta → tipo) |
|---|---|---|
| `weights` | Registrar peso | Fecha* (fecha), Peso (kg)* (número, `step="0.01"`), Notas (texto) |
| `measurements` | Registrar medidas | Fecha* (fecha), Cuello (cm)* , Pecho (cm)*, Largo de lomo (cm)*, Cintura (cm)* (número, `step="0.01"`), Notas |
| `vaccinations` | Registrar vacuna | Vacuna* (texto), Fecha de aplicación* (fecha), Próximo refuerzo* (fecha), Lote o clínica (texto), Notas |
| `dewormings` | Registrar desparasitación | Producto* (texto), Tipo* (select: Interna, Externa; inicial Interna), Fecha de aplicación* (fecha), Próxima dosis* (fecha), Notas |
| `visits` | Registrar consulta | Fecha de la consulta* (fecha), Motivo*, Diagnóstico*, Tratamiento*, Clínica o veterinario* (texto), Observaciones |
| `customParameters` | Registrar parámetro | Fecha* (fecha), Categoría* (select: Cambio de dieta, Alergia, Cirugía, Comportamiento, Otro; inicial Cambio de dieta), Título*, Descripción* (texto), Notas |

Los botones de envío de todos los registros: "Guardar" (principal).

### 4.6 Formularios de mascota y modos de la ficha

**Modos:** `VIEW` (hero, bento y módulos), `CREATE`, `EDIT`, `DELETE`. Solo un modo a la vez; no cambia la URL.

| Modo | Dónde se muestra | Formulario / diálogo | Foco al abrir |
|---|---|---|---|
| `CREATE` | Solo en "Mis mascotas": el botón "Nueva mascota" no existe en contexto de hogar (`architecture_spec.md:200`). Sustituye la ficha. Panel a ancho completo en móvil y en escritorio | `PetForm` (`aria-labelledby="new-pet-title"`); botones "Guardar" y "Cancelar" | `h2` del formulario |
| `EDIT` | Sección superior de la ficha; el formulario sustituye al hero y al bento mientras dura, y el botón "Editar" desaparece durante el modo (decisión H-K-3 de Neo: aceptada tal cual; no se exige aserción extra de que el hero desaparezca) | `PetForm` (`aria-labelledby="edit-pet-<id>-title"`) con botones "Guardar" y **"Cancelar"** (`auth-pet-forms.spec.ts:65`) y, si `permissions.assignPetToHouseholds`, `PetAssignments` | `h2` del formulario |
| `DELETE` | Bloque en línea bajo el hero | `alertdialog` (ver abajo) | Título del diálogo |

Campos de `PetForm` (sin cambios respecto a v1.1): Nombre*, Especie* (select: Perro, Gato; inicial Perro), Raza*, Fecha de nacimiento*, Sexo* (select: Macho, Hembra; inicial Macho), "URL del avatar (opcional)" (tipo `url`), y en `CREATE` "Hogar base (opcional)" (select cuya opción vacía lee "Sin hogar base"). Cada control con etiqueta visible. **Nota:** "Sin hogar base" es el texto de la opción vacía que ya existe en `PetForm.tsx:79`; no tiene respaldo literal en `architecture_spec.md`. Se conserva solo por ser UI vigente (no es un control nuevo) y se marca como texto sin respaldo contractual; si Neo prefiere, se sustituye por la opción vacía sin texto propio.

**Panel "Hogares de la mascota" (`PetAssignments`):** `fieldset` con leyenda "Hogares de la mascota"; una casilla por hogar del usuario con su nombre. Solo si `permissions.assignPetToHouseholds`.

**Diálogo de eliminación (`DeletePetDialog`, `role="alertdialog"`, `aria-labelledby="delete-pet-title"`, `aria-describedby="delete-pet-desc"`, `aria-modal="false"`):**
- Bloque en línea `bg-red-50 border-2 border-danger rounded-2xl p-4`. Sin velo, sin blur.
- Título "Eliminar a {nombre}". Texto: "Se eliminarán la mascota y todos sus registros. No se puede deshacer; exporta un respaldo antes. Escribe el nombre para confirmar."
- Campo de confirmación con la etiqueta visible literal **"Nombre de la mascota"** (`pet-dashboard.spec.ts:48`, `PetDashboard.tsx:149`); "Eliminar definitivamente" deshabilitado hasta que el texto coincida exactamente con el nombre; "Cancelar".

**Mascota sin ninguna escritura permitida** (regla de §4.3): "Solo lectura" visible; sin "Editar", sin "Eliminar", sin formulario de edición, sin bloque de registro en los módulos.

### 4.7 Estados de la lista y la ficha

| Estado | Render |
|---|---|
| Riel sin mascotas (contexto "Mis mascotas") | Texto "No hay mascotas en este contexto." y, debajo, "Usa «Nueva mascota» para añadir la primera." El botón es el único "Nueva mascota" del DOM |
| Riel sin mascotas (contexto hogar) | "No hay mascotas en este contexto." y "Quien sea dueño puede asignar mascotas al hogar desde Editar." |
| Riel con resultados vacíos por búsqueda | "No hay mascotas en este contexto." sin texto adicional |
| Sin selección | "Selecciona una mascota para ver su ficha." |
| Módulo sin registros (con permiso) | "Sin registros." y "Registra el primero con el formulario de arriba." Peso: "Sin mediciones de peso." y "Registra el primer peso para ver la evolución." |
| Módulo sin registros (sin permiso) | "Sin registros." |
| Vacuna o desparasitación sin próxima fecha | Insignia "Sin próxima fecha" (`text-xs text-text-muted`) |

**Nota de microcopy (pendiente de Neo, sin cambio en v2.1):** las frases de la segunda línea son propuestas nuevas. Si Neo prefiere solo los textos literales de `architecture_spec.md`, se eliminan sin afectar la estructura.

### 4.8 Decisión H-BP2-4 (cerrada por Neo, 2026-11-14): Opción A

**Opción A elegida:** el riel de `/` es `flex` con scroll (horizontal debajo de `lg`, vertical desde `lg`), con roles `listbox`/`option`. No se fuerza grilla de 1, 2 y 3 columnas en el selector de mascotas. `tests/e2e/visual/rebanada6-recorridos.spec.ts:84-86` (que asevera `display:grid` con 1, 2 y 3 columnas a 320, 768 y 1280 px) queda en conflicto con este blueprint; **la enmienda de ese test la hará Keymaker más adelante**, no Sati. El ancho de 768 px se verifica de todas formas (sin scroll horizontal de página, riel en fila, un único "Nueva mascota").

La Opción B (riel en grilla de 1/2/3 columnas, con ancho de opción de 148 px a 320 px y consecuencias de altura en 768 y 1280 px) queda descartada y no se diseña.

---

## 5. Resto de rutas en el mismo marco

### 5.1 `/login` y `/register`

- **Escritorio (≥ 1024 px):** marco de `max-w-4xl`, dos columnas. Izquierda: wordmark "Argos" como `h1`, subtítulo "Pet Health Tracker" (texto ya presente en `index.html`). Derecha: formulario.
- **Móvil:** marco a ancho completo con margen 16 px; apilado: `h1` "Argos", `h2` con el título ("Iniciar sesión" o "Crear cuenta"), formulario, enlace.
- Sin navegación.

**`/login`:** formulario `aria-label="Iniciar sesión"`; "Usuario" (`autoComplete="username"`), "Contraseña" con "Mostrar contraseña" (`aria-pressed`, `aria-controls`); error general en `role="alert"` (texto exacto "Usuario o contraseña incorrectos." cuando corresponda); botón "Entrar"; enlace "Regístrate".

**`/register`:** formulario `aria-label="Crear cuenta"`; campos en orden: "Usuario (minúsculas, números, . _ -)", "Nombre visible", "Correo (opcional)" (tipo `email`), "Contraseña (10 a 128, con mayúscula, número y símbolo)" con "Mostrar contraseña", "Confirmar contraseña" con "Mostrar contraseña". Errores por campo con `aria-invalid` y `aria-describedby`. Botón "Registrarme"; enlace "Inicia sesión".

### 5.2 `/households`

- **Escritorio (≥ 1024 px):** dos columnas. Izquierda (1/3): bloque "Invitaciones" y "Crear hogar". Derecha (2/3): tarjetas de hogar. **Móvil:** una columna en el mismo orden (Invitaciones, Crear hogar, Hogares).
- **Invitaciones** (`aria-labelledby="invitations-title"`): título `h2` con contador "(N invitaciones pendientes)" o "(1 invitación pendiente)"; por fila: "**Nombre del hogar** · invita Nombre (@usuario)" y "Aceptar" (principal) y "Rechazar" (secundario). Vacío: "No tienes invitaciones pendientes."
- **Crear hogar** (`aria-label="Crear hogar"`): campo "Nombre del nuevo hogar" y "Crear hogar" (principal).
- **Tarjeta de hogar** (`section`, `data-household-id`, `aria-labelledby`): nombre (`h3`), "tu rol: {rol real}" (`text-sm text-text-muted`), con el rol real del contrato (`ADMIN`, `CAREGIVER` o `READER`) y, si `isHouseholdOwner` es verdadero, se añade " (Propietario)" (decisión H-K-4 de Neo). "Propietario" no es un rol del contrato: es el booleano `isHouseholdOwner`. "Eliminar hogar" (peligro) solo si `isHouseholdOwner`.
- **Miembros** (`ul` con `aria-label="Miembros de {nombre}"`): por fila, nombre visible con color de `colorToken` (píldora, texto blanco), "@usuario", estado (`data-membership-status`: "Activo", "Abandonó", "Retirado"), "Propietario" si aplica; acciones "Retirar" (peligro) o "Abandonar hogar" (secundario) según `memberActions`.
- **[FIX B-1] "Invitar miembro"** (`aria-label="Invitar miembro"`, solo si `isHouseholdOwner`): fila con campo "Invitar por usuario" (obligatorio), **select "Rol al unirse"** (`name="roleOnJoin"`, `id="invite-<householdId>-roleOnJoin"`, obligatorio, sin opción vacía; opciones "Administrador" `ADMIN`, "Cuidador" `CAREGIVER`, "Lector" `READER`; inicial `READER`) y botón "Invitar" (principal). Errores por campo; error general en `role="alert"`. Único control nuevo de la página; su valor se envía junto a `username`.
- **Diálogo "Eliminar hogar"** (`role="alertdialog"`, `aria-labelledby="delete-<householdId>"`): bloque en línea bajo la tarjeta: "¿Eliminar el hogar {nombre}? Las mascotas no se borran; dejan de compartirse." "Confirmar eliminación" (peligro) y "Cancelar".
- Vacío de hogares: "Aún no perteneces a ningún hogar."

### 5.3 `/backup`

- **Escritorio y móvil:** una columna con `max-w-3xl`: dos tarjetas blancas.
- **Exportar** (`aria-labelledby="export-title"`): texto "Descarga un archivo JSON con tus mascotas y sus registros. No incluye datos de otros usuarios ni de tus hogares." y "Descargar respaldo" (principal).
- **Importar** (`aria-labelledby="import-title"`), de arriba abajo (REQ-UI2-007):
  1. Advertencia "Reemplaza todos tus datos por los del archivo (máximo 10 MB). Si el archivo no es válido, no se cambia nada."
  2. **Barra de fases** `[UI]`: lista ordenada `<ol aria-label="Fases de la importación">` con cuatro píldoras de texto: "Validando", "Previsualizando", "Aplicando" y "Terminada". La cuarta pasa a "Revertida" si el servidor revierte. El paso activo lleva `aria-current="step"`. **Sin porcentaje ni `progressbar`**, porque no existe estado parcial. Rejilla de 2 columnas en móvil y 4 desde `sm`. Estados no cromáticos: el activo con borde de 2 px (lima con texto `primary`, o `danger` con texto rojo oscuro si es "Revertida"), los alcanzados con borde `primary` y los pendientes en gris, y siempre con el texto de la fase. Los pares de color usan los de §2.6, sin valores nuevos.
  3. **Zona de arrastre** `[UI]`: recuadro con borde discontinuo de 2 px y el texto "Arrastra aquí el archivo de respaldo o elígelo con el botón." Al arrastrar encima, borde `primary` y fondo `accent-soft`. Dentro, la etiqueta "Archivo de respaldo (.json)" con `input type="file"` `accept="application/json,.json"` estilizado como botón secundario (`file:` utilities): es la vía accesible por teclado y equivale al arrastre. Tras elegir o soltar, "Archivo seleccionado: [nombre]". Elegir o soltar un archivo inicia "Validando" y la previsualización; **nunca importa solo**.
  4. **Previsualización** `[UI]` (resultado de `POST /backup/import/preview`, `ImportPreviewResult`), en un recuadro `role="status"` gris claro. Solo muestra: `sourceSchemaVersion` ("Previsualización (versión X): el archivo trae N mascotas."), el desglose de `counts` ("Pesos · Medidas · Vacunas · Desparasitaciones · Consultas · Parámetros"), `collisions` ("Se reemplazarán N mascotas propias actuales; M coinciden por identificador.") y `affectedSharedPets` (solo si hay mascotas compartidas afectadas: "N mascotas compartidas perderán su asignación en M hogares."). `fileDigest` no se muestra.
  5. "Importar respaldo" (principal), deshabilitado sin archivo o en envío (`busy`). Al pulsarlo, la fase pasa a "Aplicando".
- **Fases y máquina de estados:** las cuatro etiquetas son el resumen visible de `STATE-BACKUP-001`; la UI no expone sus estados internos (`CHECKING_PAYLOAD_SIZE`, `PARSING_JSON`, `COMMITTING_SNAPSHOT`, etc.). "Terminada" corresponde a `COMPLETED` y "Revertida" a `ROLLED_BACK`. Si falla la validación o la previsualización, el error aparece en el `role="alert"` y la barra queda en "Validando".
- Resultado `role="status"`: `rounded-2xl border border-emerald-700 bg-emerald-50 px-4 py-3 text-emerald-900` ("Importación completada (versión X): N mascotas y M registros."). Error `role="alert"` (con "No se modificó ningún dato." o "Estado final desconocido: revisa tus datos." según `finalState`).

### 5.4 `/cuenta` (REQ-UI2-004, T290)

Solo con datos y acciones del contrato 002 (`specs/002-plataforma-v21/contracts/`: `identity.schema.json`, `/account/profile`, `/account/password`, `/account/deletion`, `/backup/export`). Sin cuentas vinculadas (SSO fuera de alcance), sin recuperación por correo y sin ningún control sin endpoint. Maqueta: `ui_maqueta_cuenta.html`.

- **Estructura:** mismo marco L1 y cabecera; enlace "Perfil" activo (indicador 2 px). `main#main-content` con `h1` "Perfil" y tres bloques en una columna de `max-w-3xl`, en este orden: Datos de perfil, Cambiar contraseña, Zona de peligro. En 768 px y más, los campos de cada formulario van en dos columnas (`sm:grid-cols-2`); en 320 px, una.
- **Datos de perfil** (`section`, `h2`; formulario `aria-label="Perfil"`; `PATCH /account/profile`): línea de solo lectura "Usuario: {username} (no editable)" (`UserSelfProfile.username`, solo lectura). Campos: "Nombre visible"* (`displayName`), "Correo (opcional)" (`email`, tipo `email`), "Idioma" (select `preferredLanguage`: Español `es`, Inglés `en`, Portugués `pt`; por defecto `es`), "Zona horaria" (`timezone`, IANA). Ids `profile-<campo>`. Botón "Guardar"; resultado en `role="status"`, error general en `role="alert"`, errores por campo con `aria-invalid` y `aria-describedby`.
- **Cambiar contraseña** (formulario `aria-label="Cambiar contraseña"`; `POST /account/password`): "Contraseña actual"* (`currentPassword`) y "Contraseña nueva (10 a 128, con mayúscula, número y símbolo)"* (`newPassword`). Ids `password-<campo>`. Botón "Cambiar contraseña". Texto de apoyo: "Las demás sesiones se cierran; esta se conserva." (REQ-AUTH2-003). No se añade campo de confirmación (no existe en `ChangePasswordInput`).
- **Zona de peligro** (`section`, `h2` "Zona de peligro: eliminar la cuenta"; `bg-red-50 border-2 border-danger rounded-2xl p-4`, texto `text-red-900`, sin velo ni blur): flujo de REQ-ACC-002 en dos pasos visibles. Paso 1: botón secundario "Descargar respaldo" (`POST /backup/export`), que entrega el token efímero (10 minutos, un solo uso; se guarda solo en memoria, nunca en `localStorage`). Paso 2: formulario `aria-label="Eliminar cuenta"` con "Escribe ELIMINAR MI CUENTA"* (`confirmationPhrase`, coincidencia literal) y "Contraseña actual"* (`password`); botón de peligro "Eliminar mi cuenta", **deshabilitado hasta tener el token** (la verificación real es del servidor). Errores del catálogo con `role="alert"`: `ERR-ACCOUNT-OWNS-SHARED-HOUSEHOLD`, `ERR-ACCOUNT-OWNS-SHARED-PETS`, `ERR-ACCOUNT-CONFIRMATION-MISMATCH`.
- **No se pintan** (no existen en el contrato): cuentas vinculadas, foto de perfil, recuperación de contraseña por correo, tema oscuro, cambio de usuario, verificación de correo.

---

## 6. Estados transversales

| Estado | Render |
|---|---|
| Sesión inicial (`LOADING`) | `<p role="status">Cargando…</p>` dentro del marco; sin cabecera |
| Envío en curso (`busy`) | Botón `disabled` con `opacity-60`, mismo texto; sin spinner |
| Listas y ficha cargando | Sin skeleton ni spinner; el contenedor conserva `min-h-24`. El contrato no define estado de carga |
| Error de campo | `<p id="<campo>-error" class="text-sm text-red-900">` bajo el control; `aria-invalid="true"` y `aria-describedby` |
| Error general de formulario o página | `<p role="alert" class="rounded-2xl border border-red-700 bg-red-50 px-4 py-3 text-red-900">` |
| Error de ficha (carga o eliminación) | Mismo bloque `role="alert"`, dentro de la ficha |
| Error de red o no catalogado | Texto del catálogo `ERR-INTERNAL-UNEXPECTED` |
| Error de importación | `role="alert"` con el texto del catálogo y, si aplica, "No se modificó ningún dato." o "Estado final desconocido: revisa tus datos." |
| Sesión expirada (`401`) | El texto del catálogo en el área de error (la redirección a `/login` queda fuera: B-7) |
| Aviso de expiración de sesión | Mensaje accesible con `role="status"`, sin botón "Mantener sesión", sin sondeo de red y sin controles inertes (decisión H-K-5 de Neo). La inactividad se renueva con cualquier acción que haga una petición autenticada. **Disparador (H-V22-6, decisión de Neo):** un único temporizador, permitido solo en `idle-notice.ts`, programado a 5 minutos antes de `idleExpiresAt`; el aviso se muestra al vencer. No hay sondeo ni peticiones; cualquier actividad real de la persona reinicia el temporizador y oculta el aviso |

**Regla:** el color nunca es el único canal del error. El texto siempre está; el borde `red-700` refuerza.

**Sin dependencias:** los iconos son SVG en línea escritos a mano; no hay librerías nuevas ni fuentes web.

---

## 7. Brand kit

### 7.1 Color multi-canal

RGB exacto. CMYK es la conversión aritmética de RGB, sin perfil ICC; para impresión, convertir con el perfil de la imprenta. Pantone es **orientativo**: la familia cromática; el código exacto se elige en catálogo físico comparando contra el HEX.

| Color | Rol | HEX | RGB | CMYK (aprox.) | Pantone (familia, verificar en catálogo) |
|---|---|---|---|---|---|
| Oliva Argos | Primario | `#1d4f3a` | 29, 79, 58 | 63, 0, 27, 69 | Verde oliva oscuro |
| Musgo | Secundario | `#35573f` | 53, 87, 63 | 39, 0, 28, 66 | Verde musgo |
| Lima Argos | Acento | `#c5f35a` | 197, 243, 90 | 19, 0, 63, 5 | Verde lima brillante |
| Lima suave | Acento de fondo | `#e9fbc4` | 233, 251, 196 | 7, 0, 22, 2 | Verde lima claro |
| Cielo base | Fondo | `#eaf6ff` | 234, 246, 255 | 8, 4, 0, 0 | Azul cielo muy claro |
| Pradera | Fondo | `#e6f2ea` | 230, 242, 234 | 5, 0, 3, 5 | Verde menta muy claro |
| Crema luz | Fondo | `#f4f8ef` | 244, 248, 239 | 2, 0, 4, 3 | Crema muy claro |
| Menta pastel | Pastel | `#d9f5e6` | 217, 245, 230 | 11, 0, 6, 4 | Menta pastel |
| Crema pastel | Pastel | `#fbf5dc` | 251, 245, 220 | 0, 2, 12, 2 | Crema pastel |
| Cielo pastel | Pastel | `#dbeafe` | 219, 234, 254 | 14, 8, 0, 0 | Azul cielo pastel |
| Tinta | Texto | `#0f172a` | 15, 23, 42 | 64, 45, 0, 84 | Azul grisáceo muy oscuro |
| Gris texto | Texto secundario | `#475569` | 71, 85, 105 | 32, 19, 0, 59 | Gris pizarra |
| Blanco | Superficie | `#ffffff` | 255, 255, 255 | 0, 0, 0, 0 | Blanco |

Los colores de dominio (`OWNER_COLOR_1..8`, semáforo) pertenecen a los datos, no a la identidad: no se usan como color de marca en piezas externas.

### 7.2 Proporción 60-30-10

| Proporción | Qué ocupa | En web |
|---|---|---|
| 60 % | Base luminosa: cielo, pradera, crema | Fondo de la app y de autenticación |
| 30 % | Blanco y cristal | Tarjetas, formularios, tablas, marco |
| 10 % | Oliva (identidad, botón principal, tarjeta de alertas) y lima (estado activo) | Cabecera de marco, botón principal, pestaña activa, tarjeta de alertas, foco |

Reglas: el lima no supera el 5 % de la superficie visible; el oliva es la única superficie oscura y solo aparece en la tarjeta de alertas y el botón principal; los pastel solo son micro-etiquetas.

### 7.3 Wordmark

- "Argos", inicial mayúscula, peso 700, `tracking-tight`, pila del sistema. Sin logotipo gráfico todavía.
- Sobre marco claro: oliva `#1d4f3a` (9.41:1 sobre blanco).
- Sobre oliva (tarjeta de alertas o pieza externa oscura): blanco `#ffffff`.
- **Prohibido:** lima sobre blanco; sobre fotos sin velo oscuro; en color de dominio.

### 7.4 Iconografía

- Trazo de 1.5 px a 24 px de lienzo, `stroke-linecap` y `stroke-linejoin` redondeados, sin relleno.
- SVG en línea, `currentColor`, sin librerías.
- Tamaños: 16 px en texto, 20 px en botones, 24 px en cabeceras.
- Decorativos: `aria-hidden="true"`. Un icono que comunica estado siempre va acompañado de texto.

---

## 8. Preservación técnica (checklist obligatorio para Keymaker)

El rediseño cambia clases y disposición, no la semántica. Fuente: `architecture_spec.md` §4.2. Ninguna fila se quita ni se renombra.

**A. Atributos `data-*`**

| Atributo | Elemento | Valor |
|---|---|---|
| `data-pet-id` | Opción del riel y `<article>` de la ficha | `PetProfile.id` |
| `data-owner-badge` | Insignia de dueño | `colorToken` o `none` |
| `data-read-only="true"` | "Solo lectura" | — |
| `data-alert-status` | Insignia del semáforo en registros | `UP_TO_DATE`, `DUE_SOON`, `OVERDUE`, `SUPERSEDED` |
| `data-ui-badge` | Insignia del semáforo en registros | `NEUTRAL_GRAY`, `DANGER_RED`, `WARNING_AMBER`, `SUCCESS_GREEN` |
| `data-household-count` | Insignia de hogares de la cabecera | número |
| `data-pending-invitations` | Insignia de invitaciones de la cabecera | número |
| `data-household-id` | Tarjeta de hogar | `Household.id` |
| `data-membership-status` | Estado de miembro | `ACTIVE`, `LEFT`, `REMOVED` |

**B. Roles y estados ARIA**

| Patrón | Atributos que se conservan |
|---|---|
| Pestañas de contexto | `role="tablist"` `aria-label="Contexto de mascotas"`; `role="tab"`, `id="context-tab-<id>"`, `aria-selected`, `aria-controls="pet-panel"`; panel `<div id="pet-panel" role="tabpanel" aria-labelledby="context-tab-<id>">` **dentro de** `<main id="main-content">`, nunca en el mismo elemento (sin `id` duplicado) |
| Riel de mascotas | `role="listbox"` `aria-label="Mascotas"`; opciones `role="option"` con `aria-selected` y `tabIndex` roving |
| Pestañas de módulo | `role="tablist"` `aria-label="Módulos de la ficha"`; `role="tab"`, `id="module-tab-<módulo>"`, `aria-selected`, `aria-controls="module-panel-<módulo>"`; panel `id="module-panel-<módulo>"` `role="tabpanel"` `aria-labelledby` `tabIndex=0` |
| Formularios con nombre | `aria-label` "Iniciar sesión", "Crear cuenta", "Crear hogar", "Invitar miembro"; `role="search"` `aria-label="Filtrar mascotas"`; `aria-labelledby` en alta (`new-pet-title`), edición (`edit-pet-<id>-title`) y registros (`form-<módulo>-title`) |
| Campos | `htmlFor`; con error, `aria-invalid="true"` y `aria-describedby`; asterisco con `aria-hidden` |
| "Mostrar contraseña" | `aria-pressed`, `aria-controls` |
| Mensajes | Errores: `role="alert"`. Resultado de importación y "Cargando…": `role="status"` |
| Diálogos | `role="alertdialog"`: eliminar mascota (`aria-modal="false"`, `delete-pet-title`, `delete-pet-desc`) y eliminar hogar (`aria-labelledby="delete-<householdId>"`) |
| Tablas | `<caption>` solo para lector ("Evolución de peso", "Medidas corporales"), `th scope="col"`, región `role="region"` con `aria-label` y `tabIndex=0` |
| Gráfico | `<svg role="img">` con `aria-label` "Evolución de peso: N mediciones, mínimo X, máximo Y"; un `<circle>` por medición |
| Navegación | `aria-label="Principal"` (4 enlaces: Mascotas, Hogares, Respaldo, Perfil); `<main id="main-content" tabIndex="-1">`; enlace `href="#main-content"` |
| Semáforo | Texto oculto "Semáforo {color}: " antes del texto visible |

**C. Identificadores de las pruebas E2E**

`#new-pet-name`, `#new-pet-species`, `#weights-recordedAt`, `#weights-weightKg`, `#vaccinations-vaccineName`, `#vaccinations-appliedAt`, `#vaccinations-nextBoosterAt`; patrones `new-pet-<campo>`, `edit-pet-<id>-<campo>`, `<módulo>-<campo>`, `invite-<householdId>`, `household-name`, `login-username`, `login-password`, `register-<campo>`. El `name` de cada control es el nombre del campo del contrato. **[FIX B-1]:** `name="roleOnJoin"`, `id="invite-<householdId>-roleOnJoin"`.

**Nuevo en v2.0 (sin riesgo para E2E existentes):** el riel, el avatar y la tarjeta de alertas no añaden ids nuevos a los controles de prueba. Un único "Nueva mascota" en el DOM. Cada opción del riel añade texto (no ids). `/cuenta` añade ids `profile-<campo>`, `password-<campo>` y `deletion-<campo>`.

**D. Selectores y roles de prueba**

`input[type="file"]`, `form[aria-labelledby] input[name="name"]`, `form[aria-labelledby^="edit-pet-"]`, `svg[role="img"] circle`, `table tbody tr`, `getByRole('searchbox')`, `getByRole('status')`, `getByRole('tab', {name})`, `getByRole('option', {name})` (nombre por subcadena), `getByRole('heading', {level: 2})` para la mascota, `getByRole('button', {name: 'Nueva mascota'})` (única instancia).

**E. Textos y nombres accesibles**

- Botones: "Entrar", "Registrarme", "Cerrar sesión", "Nueva mascota", "Guardar", "Cancelar", "Editar" (exacto), "Eliminar" (exacto), "Eliminar definitivamente", "Aceptar", "Rechazar", "Crear hogar", "Invitar", "Eliminar hogar", "Confirmar eliminación", "Retirar", "Abandonar hogar", "Descargar respaldo", "Importar respaldo", "Mostrar contraseña", "Registrar peso" (y equivalentes por módulo).
- Enlaces: "Mascotas", "Hogares", "Respaldo", "Perfil", "Regístrate", "Inicia sesión", "Saltar al contenido".
- Etiquetas: las de `architecture_spec.md` §4.2 C, incluidas "Contraseña (10 a 128, con mayúscula, número y símbolo)" y "Usuario (minúsculas, números, . _ -)".
- Opción del riel: "Alertas: N vencidas · M próximas" (literal, plural fijo, siempre ambos números), "Dueño: nombre"; ver 4.2. Campo de confirmación de borrado: "Nombre de la mascota". Botón "Cancelar" también en `EDIT`. "Nueva mascota" solo en "Mis mascotas". Peso en tablas: "28.40 kg" y "−0.40 kg" (U+2212).
- Estados: "Cargando…", "No hay mascotas en este contexto.", "Selecciona una mascota para ver su ficha.", "Sin registros.", "Sin mediciones de peso.", "Aún no perteneces a ningún hogar.", "No tienes invitaciones pendientes.", "Solo lectura", "Sin próxima fecha", "Usuario o contraseña incorrectos.", "Dueño: nombre".

**F. Teclado**

- Pestañas de contexto y de módulo: flechas (con ciclo), Inicio, Fin.
- Riel: flechas (las cuatro), Inicio, Fin, Enter, Espacio. Pestañas de contexto: flechas, Inicio y Fin cambian de pestaña.
- Foco visible en todo control (2.7).

**G. Responsive**

Sin scroll horizontal de página desde 320 px, verificado en 320, 768, 1024 y 1280 px; `body { min-width: 320px }`; pestañas, riel, tabla y tira con scroll interno; gutter de 16 px.

---

## 9. Verificación, límites y pendientes

| Verificación | Resultado |
|---|---|
| Contrastes (2.6) | Pares de v1.1 en `claude/archivo/ui_blueprint-v1.1.md` (0 fallos) más los pares nuevos de v2.0 y v2.1 de 2.6, recalculados por script: todos ≥ 4.5:1 en texto y ≥ 3:1 en no-texto. El único valor bajo (lima sobre blanco, 1.29:1) está prohibido |
| Presupuesto de blur (2.5) | 1 capa en ≥ 640 px; 0 en móvil. Diálogos en línea sin velo |
| Preservación técnica (8) | Todos los atributos, roles, ids y textos de `architecture_spec.md` §4.2 conservados |
| Mapeo de rutas `[UI]` | Cinco rutas, todos los campos, botones, diálogos (2), tabla y SVG de peso mapeados |
| `[FIX B-1]` y excepciones D3 | Únicas adiciones: control `roleOnJoin` (5.2) y `totalActiveAlerts`, `upToDateCount`, botón "Registrar peso" (4.4) |
| Dependencias nuevas | Ninguna |
| Maqueta HTML | `ui_maqueta_v2.html` y `ui_maqueta_cuenta.html` en la raíz; Chromium con Playwright a **320, 768, 1024 y 1280 px**: sin desbordamiento horizontal, un único "Nueva mascota", 1 `backdrop-filter` activo desde 640 px y 0 por debajo, sin `id` duplicados, `getElementById('pet-panel')` existe |
| Anchos de verificación | 320, 768, 1024 y 1280 px (REQ-UI2-008, `specs/002-plataforma-v21/spec.md:270`) |
| Render real en navegador con `axe-core` | **No verificado.** Requiere implementación y la compuerta E2E |

**Pendientes y límites**

0. **H-BP2-4 cerrado por Neo: Opción A** (4.8). Pendiente solo para Keymaker: enmendar `rebanada6-recorridos.spec.ts:84-86`.
1. Reauditoría de `/oracle` (solo puntos corregidos) sobre este documento antes de cualquier cambio en `src/` (orden de Neo).
2. Glifos de especie específicos para las 8 especies: fuera de v2.0 (solo huella genérica).
3. Riesgo E2E de 4.5 (módulos con registros y formularios sin clic previo): Keymaker lo valida antes de editar pruebas.
4. Exposición de IP por imágenes remotas (4.2): documentar en el informe de implementación.
5. Microcopy de segunda línea en vacíos (4.7): Neo confirma.
6. "Sin hogar base" (4.6): texto vigente sin respaldo literal en el contrato; Neo confirma si se conserva.
7. `/cuenta`: la maqueta cubre estructura y campos; no se midieron estados de error ni el flujo con token.

**Desviaciones aceptadas de la pieza T295** (decisión de Neo, opción C; el código se deja como está y el blueprint lo recoge)

- **D4, `bg-deco` solo desde 1024 px en la implementación (§1.2 lo prevé desde 640 px):** en `src/presentation/web/styles.css` (línea 20) el bloque `@media (min-width: 1024px)` pinta los círculos en el `body`, es decir, en la capa L0 detrás del marco; de 640 a 1023 px queda solo el degradado `bg-app`. El trazo es `primary` al 8 % (`stroke-opacity='0.08'`) y la capa no contiene texto ni controles ni información, así que no afecta a WCAG 1.4.3 ni 1.4.11 ni al contrato.
- **D5, "Cargando…" sin marco:** es un texto suelto breve y legible; no altera foco, contraste ni ruta del contrato.
- **D6, glifo de especie siempre genérico:** ya admitido en el pendiente 2; el nombre y la especie van en texto, así que no se pierde información por color ni por icono.
- **D7, orden de contexto y filtro en `/`:** el orden de foco sigue el visual (WCAG 2.4.3) y los mismos controles y roles del contrato.
- **D8, `snap-x` de proximidad en la tira de mascotas:** en Tailwind 3.4.19 `snap-x` usa `proximity` por defecto (`corePlugins.js:1501-1509`; `PetCards.tsx:104`) y ajusta el desplazamiento de la tira al soltar; no afecta a teclado (las flechas, Inicio y Fin funcionan igual), ni a WCAG, ni al contrato.
- **D9, `/backup` con arrastre, previsualización y barra de fases:** exigido por REQ-UI2-007 y descrito ahora en §5.3; el selector de archivo sigue siendo accesible por teclado, las fases son texto con `aria-current` y no hay `progressbar`, y solo se usa el contrato `POST /backup/import/preview`.

---

## Apéndice A — Elementos del contrato excluidos de este blueprint

| Elemento | Motivo |
|---|---|
| Eliminación de cuenta, perfil y cambio de contraseña: ya definidos en §5.4 (`/cuenta`); aquí solo se excluye cualquier campo fuera de `identity.schema.json` | Definido en §5.4 |
| Transferencia de propiedad de mascota y de hogar | `[CONTRATO]`, sin pantalla hoy |
| Cambio de rol de miembros y cancelación de invitaciones | `[CONTRATO]`, sin pantalla hoy |
| Edición y eliminación de registros | `[CONTRATO]`, sin pantalla hoy |
| Campo `fileDigest` de la previsualización de importación | No se muestra (la vista previa en sí está en §5.3, REQ-UI2-007) |
| `supersededVaccinations`, `supersededDewormings` | `[CONTRATO]`, no se renderizan (B-8) |
| Especies 3 a 8, `speciesOther`, `estimatedAge`, `birthDateIsEstimate`, `neutered`, `microchipId` | B-5 (T284 pendiente) |
| Redirección de sesión expirada | B-7 |
| Variación de peso en % | B-8 (el contrato 002 ya no lo trae) |
| `myRole` | Decisión D3: no se muestra |
| `globalAlertStatus`, `totalDays`, `observations` | `[CONTRATO]`, no se muestran |
| Tema oscuro | No está en el contrato |
| Barra de navegación inferior fija | Descartada en v2.0 (C2) y ratificada por Neo (Apéndice B, fila 7) |

## Apéndice B — Decisiones de Neo (2026-11-14)

- **Propuesta A aprobada** como arquitectura visual definitiva.
- **Marco glass único:** L1 blur ≥ 640 px; 0 en móvil 320 px. Bento de 4 piezas con datos reales.
- **D1 avatarUrl:** `data:` prioritario; `http(s)` con `referrerPolicy="no-referrer"` y fallback automático a iniciales y glifo de especie.
- **D2 formularios:** el formulario del módulo activo está en el DOM (abierto si vacío; panel inline accesible si hay registros); no se cierra al guardar.
- **D3 indicadores:** recuento completo de `alertsSummary` en la tarjeta oliva; "Solo lectura" existente; sin `myRole`.
- **Botón "Nueva mascota":** una sola instancia en el DOM.
- **Orden vigente:** no alterar `src/` hasta la auditoría de `/oracle` sobre este documento.

## Apéndice C — Registro de cambios

| Versión | Fecha | Cambio |
|---|---|---|
| 1.0 | 2026-11-14 | Primera versión |
| 1.1 | 2026-11-14 | Auditoría de cobertura, corrección de blur y de comportamiento inventado; decisiones de Neo (5 de 5) |
| 2.0 | 2026-11-14 | Estructura Propuesta A aprobada. Avatar D1, formularios D2, indicadores D3, botón único. Nav dentro del marco (C1), sin barra inferior (C2). Tokens y paleta sin cambio. Archivo v1.1 en `claude/archivo/ui_blueprint-v1.1.md` |
| 2.1 | 2026-11-14 | Enmienda del rebote de Oracle (H-BP2-1 a 3, 5 a 11) y decisión de Neo sobre H-BP2-4 (Opción A), 768 px, barra inferior descartada y `/cuenta`. v2.0 archivada en `claude/archivo/ui_blueprint-v2.0.md` |
| 2.2 | 2026-11-14 | Enmiendas por orden de Neo (H-K-3, H-K-4, H-K-5): §4.3, §4.6, §5.2, §5.7. v2.1 archivada en `claude/archivo/ui_blueprint-v2.1.md` |
| 2.3 | 2026-11-14 | Correcciones documentales de la auditoría de Oracle a v2.2: H-V22-2 (cuatro `NavLink`), H-V22-3 (decisión de navegación cerrada, sin discrepancia con REQ-UI2-001), H-V22-5 (Apéndice C ordenado y "Perfil" en Apéndice E). H-V22-1 pendiente de Neo. v2.2 archivada en `claude/archivo/ui_blueprint-v2.2.md` |
| 2.4 | 2026-11-14 | Decisiones de Neo: H-V22-1 opción A (bloque de registro por permiso granular, §4.5; B-3 cerrada y retirada del Apéndice A) y H-V22-6 (disparador del aviso de sesión a 5 min de `idleExpiresAt`, §5). v2.3 archivada en `claude/archivo/ui_blueprint-v2.3.md` |
| 2.5 | 2026-11-14 | Decisión de Neo (opción C de la pieza T295 y petición de v2.5): §5.3 `/backup` recoge REQ-UI2-007 (zona de arrastre, previsualización con `ImportPreviewResult`, barra de fases Validando, Previsualizando, Aplicando, Terminada o Revertida, sin porcentaje); Apéndice A ajustado; desviaciones aceptadas D4 a D9 en §9. v2.4 archivada en `claude/archivo/ui_blueprint-v2.4.md` |
