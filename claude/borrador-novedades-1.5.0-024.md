# Borrador de Novedades 1.5.0 — Feature 024 (T4203 lo publica con el bump de versión)

Redactado por `/architect` (2026-12-14). Solo borrador: no toca `content/novedades.json`, `package.json`, `src/`, pruebas ni specs. Lenguaje para dueños de mascotas, sin códigos internos, sin fechas comprometidas y sin micro-USD. Base de tono: «Próximamente» de 1.4.0 en `content/novedades.json` y sección B de `claude/borrador-proximamente-024-2026-12-14.md`.

REQ-NOV24-002 exige el contenido aprobado por Neo: nada de esto se publica sin su confirmación. La fecha de la entrada es la del cierre (la fija T4203).

## Entrada propuesta

- **Versión:** `1.5.0`
- **Fecha:** la del cierre de la feature (la fija T4203)
- **Titular:** Entrar y cuidar tu cuenta es más fácil, con textos más claros
- **Resumen:** Ahora puedes crear una contraseña si entraste con Google, ves con claridad qué te falta para eliminar tu cuenta y las pantallas se leen mejor. Pronto llegará una sección para conocer mascotas en adopción de fundaciones verificadas.

### Qué hay de nuevo

Ítems que ya existen en el código de la rama (verificados, con su origen en el spec 024):

1. Si entraste a Tipi con Google, ahora puedes crear tu propia contraseña desde «Mi cuenta». (Bloque D; `AccountCredentials.tsx`)
2. Si entraste con Google y olvidaste tu contraseña, ahora puedes pedir un enlace para crearla, siempre que tu correo esté verificado. (Bloque D; REQ-CRD24-001)
3. Puedes desvincular Google de tu cuenta cuando ya tienes contraseña y un correo verificado; la pantalla te explica qué falta si todavía no puedes. (Bloque D; REQ-CRD24-003)
4. Te avisamos por correo cuando se crea una contraseña nueva o se desvincula Google de tu cuenta. (Bloque D; REQ-CRD24-004)
5. Al eliminar tu cuenta, la pantalla te dice con claridad qué te falta para poder continuar y te avisa si el permiso de la copia de respaldo venció. (Bloque A; REQ-CTA24-002)
6. Si tu solicitud de registro ya fue aprobada, al volver a la pantalla «en revisión» te llevamos a iniciar sesión. (Bloque C; REQ-ACC24-001)
7. Al entrar con Google, la pantalla de espera ahora muestra la imagen de Tipi. (Bloque E; REQ-OAU24-001/003)
8. El botón «Verificar correo» muestra el tiempo de espera que va bajando y se activa solo cuando puedes volver a pedirlo. (Bloque F; REQ-PAR24-002)
9. El calendario para elegir fechas ahora se ve completo, también en pantallas pequeñas. (Bloque H; REQ-UXS24-004; commit `32ad83a`)
10. Textos más claros: la «Fecha de nacimiento» aclara que no se muestra a nadie, el texto de «Foto del Hogar» se lee completo y las ayudas de Modo cuidador, Compartir, Propietarios, Registro y QR tienen el mismo formato. (Bloque G; REQ-UXC24-001..010)
11. En Novedades, el botón de abajo ahora dice «Volver a Novedades». (Bloque K; REQ-NOV24-001)

Ítems que el spec 024 promete pero que aún no están entregados en el código de la rama; entran solo si T4203 comprueba que ya existen al cierre (si no, se retiran del texto):

- Al tocar una notificación, vas directo a la sección donde está lo que te avisan. (Bloque J, T4093..T4096; prometido en «Próximamente» de 1.4.0)
- El logo de Tipi te lleva al inicio desde cualquier página. (Bloque J, T4091; prometido en «Próximamente» de 1.4.0)
- El carné digital de tu mascota que descargas tiene un diseño renovado. (Bloque L, T4122; hoy solo hay prototipo; prometido en «Próximamente» de 1.4.0)
- Cuando no hay imagen en «Acerca de», ya no se ve un cuadro vacío. (Bloque I, T4080..T4082)

Excluido a propósito, por ser solo del panel de administración (no interesa a los dueños): listado de usuarios con «Cargar más», historial de cuotas, estadísticas, costo estimado, parámetros de correo, bajas administrativas y consolidación de secretos.

### Próximamente

Texto propuesto (sección B del borrador de T4111, de `claude/inbox-feature-025.md`, Fundaciones y Adopción; mismo tono que 1.4.0, sin fechas):

- Cuando esté disponible, habrá una sección «Adopciones» para ver las mascotas que fundaciones verificadas ofrecen en adopción.
- Cuando esté disponible, podrás filtrar esas mascotas por especie, ciudad o zona, tamaño, sexo y convivencia, y abrir la ficha de cada una con su álbum de fotos.
- Cuando esté disponible, podrás contactar directamente a la fundación (por ejemplo por WhatsApp, si la fundación lo tiene).
- Cuando esté disponible, al adoptar, la fundación podrá pasarte el carné de la mascota con su historial y su álbum.
- Cuando esté disponible, una fundación podrá pedir unirse a Tipi desde un formulario.

## Pendiente de Neo
1. Confirmar titular, resumen, «Qué hay de nuevo» y «Próximamente».
2. Decidir qué hacer con los 4 ítems no entregados si al cierre siguen pendientes (retirarlos o dejarlos en «Próximamente» de 1.5.0).
3. Aceptar que el ítem 7 (pantalla de Google) describe la imagen, no el flujo técnico.

FROM: Architect
TO: Morpheus
STATUS: Validation Required
DETAILS: Borrador en claude/borrador-novedades-1.5.0-024.md.
RECOMMENDED NEXT STEP: Neo confirma el texto; luego T4203 lo publica con el bump.
