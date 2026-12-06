# Nota de cierre N-21-01 — Saneo de imágenes en servidor (Q-B1 / Q-B2) — Feature 021

**Estado:** `REVIEW` (redactada por `/keymaker`, 2026-12-04; sin código ni pruebas). Neo revisa y firma `[x]` del bloque D (T2971). **Requisitos:** REQ-SAN21-002 (cross-ref), NFR-021-001. **Respuestas Q21:** Q21-01, Q21-09.

## 1. Inventario de rutas de escritura de imágenes y su saneador (verificado en `src/` al commit de esta nota)

| Superficie | Ruta de escritura (caso de uso) | Saneador al guardar | Orientación EXIF |
|---|---|---|---|
| Foto de mascota (avatar) | `PutAvatarUseCase` (`avatar-use-cases.ts`) | `sanitizeKeepingOrientation` (020, T2902); ilegible/animada/firma incoherente: 415 `ERR-MEDIA-TYPE-NOT-ALLOWED` y el original nunca llega al almacenamiento | Se conserva (JPEG, PNG) |
| Foto de perfil (cuenta) | `user-avatar-use-cases.ts` vía `sanitizeUserAvatar` (`domain/images/user-avatar-image.ts`) | `sanitizeKeepingOrientation` (020, T2901) | Se conserva (JPEG, PNG) |
| Foto del hogar (Tipi) | `putHouseholdPhoto` (`scene-photo-use-cases.ts`) | `sanitizeKeepingOrientation` | Se conserva (JPEG, PNG) |
| Álbum de la mascota | `media-use-cases.ts`, solo `kind = PHOTO` (020, T2904) | `sanitizeKeepingOrientation`; PDF y archivos clínicos (`kind = FILE`) no se tocan | Se conserva (JPEG, PNG) |
| «Acerca de» | `about-use-cases.ts` | `stripImageMetadata` (INV-ACE10-001) | No se conserva (residual Q21-01) |
| Escena (insumos hacia el proveedor) | `scene-run-use-case.ts` / `scene-composition.ts` (`images.strip`) | `stripImageMetadata` sobre cada referencia enviada; la salida generada se valida con `validateGeneratedImage` | No aplica (no se sirve de vuelta al usuario como foto original) |
| Ficha pública de emergencia (lectura) | `emergency-use-cases.ts` (T2903) | `sanitizeKeepingOrientation` en toda lectura | Se conserva (JPEG, PNG) |
| Vista compartida (lectura) | `shared-view-use-cases.ts` (T2903) | `sanitizeKeepingOrientation` en toda lectura | Se conserva (JPEG, PNG) |
| Evidencias de disputas de chip | `domain/media/dispute-evidence-sanitizer.ts` | `stripImageMetadata` por lista blanca (imágenes) y neutralización de metadatos de PDF; límite declarado: píxeles intactos | No se conserva |

## 2. Cierre de Q-B1 (Q21-09)
Q-B1 queda **cerrada como ya implementada en 020**: `PutAvatarUseCase` guarda solo bytes saneados (F-21-01). No hay código nuevo en 021 para las rutas nuevas. Lo que quedó **antes** de 020 en el almacenamiento (fotos de mascota, perfil, hogar y álbum guardadas sin sanear) se migra en el **bloque C** (`scripts/sanitize-stored-images.ts`, compuerta de diagnóstico y acta) — cross-ref REQ-SAN21-002; no se duplica aquí. Las ilegibles/animadas se listan y se dejan intactas (Q21-04).

## 3. Residual de orientación (Q-B2, Q21-01) — aceptado por Neo
`sanitizeKeepingOrientation` conserva la orientación EXIF (1..8) en JPEG y PNG sin recodificar (F-21-02). Residual aceptado: **WebP** (sale sin orientación, Q-S3 de 020) y **«Acerca de»** (usa `stripImageMetadata`, sin orientación). No se giran píxeles ni se añade códec (no hay dependencia npm nueva; Nivel 2 de Neo si algún día se quisiera).

## 4. Qué NO hace esta nota
Ninguna escritura en el almacenamiento real, ningún cambio de código, contrato ni prueba. Ejecución de la migración real: T2950 y siguientes (Neo).
