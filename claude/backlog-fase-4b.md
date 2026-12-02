# Backlog Fase 4B — requerimientos de la validación en vivo de 004

> Origen: orden de Neo (Nivel 2) tras el despliegue de 004 en producción (T597 firmada, commit 44c83e0 sobre origin/main 906671e).
> Estado: BACKLOG. No es spec normativa todavía: la feature 4B necesitará `specs/<NNN>-…/spec.md` propia cuando arranque.
> Las tareas de 4B, 4C y 4D tendrán su propia feature (ver encabezado de tasks.md de 004).

## Requerimientos obligatorios

1. **Separación UX de Álbum vs. Archivos Clínicos.**
   - Sección «Álbum»: subir y visualizar la galería directamente. Límite bajado de 24 a 10 fotos por mascota, parametrizable.
   - Sección «Historial / Archivos», junto a peso, medidas, vacunas, desparasitaciones, consultas y parámetros: archivos clínicos de control (resultados de exámenes, radiografías, fotos médicas de control), separada del álbum social.

2. **Parámetros de plataforma en base de datos.** El parámetro de galería (10 por mascota) queda solo por código y BD, sin UI en 4B. Proponer la estructura de BD adecuada para consultarlo con facilidad, lista para asociarse luego a un perfil de administrador de plataforma exclusivo para parámetros del sistema.

3. **Botón «Cancelar» explícito** al editar registros clínicos: medidas, vacunas, pesos, desparasitaciones, consultas y parámetros.

4. **Enlace de solo lectura para veterinario.** Generar un enlace compartible eligiendo si se comparte una mascota concreta o todo un hogar. El diseño de la entrega de datos debe pensar en la integración de IA en Fase 5 (reportes con datos de la mascota).

5. **Read-Model `ClinicalSummary`.** Agregador JSON determinista (perfil, historial, síntomas, exámenes médicos; excluye álbum social y datos privados) que sirva la vista web de solo lectura, con versión imprimible/PDF, y quede listo como entrada de reportes con IA en Fase 5.

## Dependencias y pendientes abiertos

- Dependencia de 004: T598 [EXT] (validación veterinaria humana, PE-01..PE-03) y T513, que depende de T598. No bloquean 4B salvo que 4B toque catálogos de síntomas o razas.
- Decisión pendiente: el límite de 10 fotos afecta a la regla de galería de 004 (hoy 24). Requiere spec de 4B y, si cambia un contrato LOCKED de 004, enmienda firmada por Neo.

- TECHDEBT-005-01 (2026-11-18): T591R-2 flaky de temporización con scrypt real (specs preexistentes en tests/security/exploits/t591-revalidacion.security.spec.ts, ratio 2.33 frente a umbral < 2). Preexistente, no bloquea 005. Para /dojo.
- TECHDEBT-004-E2E (2026-11-18): 3 E2E visuales de 004 obsoletos por etiqueta de usuario (visual/pet-dashboard.spec.ts:31, visual/auth-pet-forms.spec.ts:40 y :103); esperan "Usuario (minúsculas" y el registro muestra "Usuario (letras, números, . _ -)" desde 942fac0 (T550). Preexistentes, no bloquean 005. Para /dojo.
