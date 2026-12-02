# Decisiones de Neo (Nivel 2) — Feature 017, T2414 y bloque A2 — 2026-11-30

Fuente: directiva de Neo (pegada en sesión). Estado: registradas; NO despachadas todavía.

## Decisiones sobre T2414 (commit e490225)
- **(a) Bloqueos (409):** se mantiene el bloqueo, pero NUNCA se muestra un 409 al usuario. Cada caso de no-op (sin cambios, cuota agotada, techo alcanzado) tiene texto claro con la causa y la fecha de renovación o ventana.
- **(b) Fila ausente de límites o costo:** se usa un valor por defecto en código. Fila presente e inválida: fallo cerrado (se mantiene).
- **(c) Cuota de generaciones:** ligada al CORREO del usuario, no al hogar. Al borrar y recrear un hogar la cuota se mantiene. Requiere tabla de consumo por correo (independiente de escena y de hogar).
- **(d) Eliminar** `ARGOS_SCENE_QUOTA_MAX` y `ARGOS_SCENE_MAX_PETS` de todo lugar: código, configuración, Terraform, workflows y secretos/variables de GitHub Actions, documentación y pruebas. Inventario previo por /link; borrado en GitHub ejecutado por Morpheus con gh y resultado reportado.
- **(e) Cupo global:** editable en /admin, con fila sembrada en la migración con valor 80 y mismo defecto en código (80). Lo que muestra /admin es lo que aplica el servidor.

## Plan acordado (no despachado)
1. /architect (Caso B): actualizar REQ-BUG17-005, REQ-BUG17-012 y EDGE-017-014 por b y c; definir la tabla de consumo por correo y su migración (SQLite y PostgreSQL); definir qué pasa con esa cuota si se borra la cuenta.
2. /rama: dictamen de privacidad de la cuota por correo (dato personal como clave; retención al borrar la cuenta).
3. /keymaker: corregir MEDIA-1 (cupo 80 en código y fila sembrada), MEDIA-2 (texto de error sin número interpolado, t2314), MEDIA-3 (5 pruebas de esquema con 0048 y 0044), BAJA-4 (texto «día 1» con período diario); implementar a, c, d y e.
4. /keymaker: reescribir las 38 pruebas legacy por modelo por escena (T2417) con el modelo nuevo, sin relajar aserciones.
5. Pruebas en PostgreSQL con TEST_DATABASE_URL antes de cerrar T2413 y T2414.
6. /oracle: revalidar T2413 y T2414 tras las correcciones; luego T2415 y T2416.

Despacho inicial previsto: /architect (Caso B para b, c y a) y /link (inventario de variables en GitHub y Terraform, antes de d) en paralelo. El keymaker espera el dictamen de architect para c.
