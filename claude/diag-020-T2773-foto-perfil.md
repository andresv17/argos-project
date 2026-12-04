# T2773 — ¿La foto de perfil de «Mi cuenta» abre pequeña? (020, REQ-MED20-002, AD-20-10)

Autor: Keymaker, 2026-12-03. Solo lectura de código + medición en el navegador (arnés aislado, sin PNG).

**Reproducible: NO.**

Evidencia (`claude/evidencia-020-C/base/resultado.txt`, imagen de 600 px subida a la cuenta y a la mascota):

| Ancho de pantalla | Lightbox de mascota | Lightbox de «Mi cuenta» |
| --- | --- | --- |
| 320 | 288 × 288 | 288 × 288 |
| 640 | 600 × 600 | 600 × 600 |
| 1024 | 600 × 600 | 600 × 600 |

Causa descartada: ambas superficies montan el mismo `ImageLightbox`, con `src` a su ruta propia (`/api/pets/{id}/avatar`, `/api/account/avatar`), sin clases de tamaño distintas. Ambas fotos pasan por el mismo recortador (`AvatarCropper` / `exportAvatar`, 512 × 512), así que la resolución de origen es igual. El visor no limita el ancho salvo `max-w-full` y `max-h` del viewport.

Posible origen del reporte: la miniatura de «Mi cuenta» es pequeña (128 px) y el visor la muestra al tamaño natural de 512 px (nunca mayor, no se amplía por encima de la resolución subida). Con el zoom de T2771 (hasta 4×) la foto se puede acercar.

Decisión (AD-20-10): T2774 se cierra con prueba de regresión (`t2774-avatar-lightbox-size.spec.ts`), sin cambio de código del visor.
