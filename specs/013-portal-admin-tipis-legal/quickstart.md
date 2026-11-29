# Quickstart — Feature 013 (DRAFT): prueba local manual

Precondición: `npm run dev` levantado por Neo (web `5173`, API `3100`), sesión de usuario aprobada y, para admin, una sesión de administrador (`/admin`).

## A — `[GH:#83]` Contenido legal
1. Abrir `/terminos` y `/privacidad` sin sesión: mismo texto, mismos encabezados y fecha que antes de migrar.
2. Editar en `src/domain/legal/legal-documents.ts` la versión de prueba y la fecha (y en `src/presentation/web/content/legal/` una cláusula); recargar: se reflejan en ambas páginas sin tocar `.tsx`. Revertir.
3. Abrir DevTools > Network: ninguna llamada a `/api` en ambas páginas.
4. Teclado: Tab recorre enlaces; un solo `h1`.

## B — `[GH:#85]` Tipis
1. Barra superior: «Tipis». Contadores accesibles: «1 Tipi» / «N Tipis».
2. Mascotas: la escena dice «Mi Tipi» (sin «Mi hogar» ni «Escena del hogar»).
3. Recorrer: crear Tipi, invitar, miembros, álbum, compartir, respaldo, perfil, estados vacíos, errores: «Hogar/Hogares» no aparece en menú, títulos de entidad ni encabezados de sección; en el copy natural «hogar» solo aparece como espacio físico de la foto («foto de tu hogar», «Foto del Hogar»). Contrastar con la tabla de copy de `/sati`.
4. La URL `/households` se conserva (sin redirección; `Q13-04`). Los textos legales dicen «Tipi/Tipis», no «hogar».

## C — `[GH:#86]` Enlaces legales
1. En `/`, `/households`, `/cuenta`: pie con «Términos de uso» y «Política de privacidad»; a 320 px no desborda.
2. Desde el pie abrir `/terminos`: «Volver a Tipi» regresa al portal con la sesión intacta.
3. Navegación solo con teclado y con foco visible.

## D — `[GH:#84]` /admin
1. Entrar a `/admin`: navegación por secciones; solo se ve una.
2. Cambiar de sección con clic y teclado: el estado activo se anuncia y el foco va al encabezado de la sección.
3. Con rol `SUPPORT`: no aparecen Parámetros, Disputas ni Acerca de; `#parametros` redirige a la primera sección.
4. «Términos y privacidad»: versión y fecha coinciden con el módulo legal; enlaces abren las páginas públicas.
5. Reflow a 320/1024/1280 px.
