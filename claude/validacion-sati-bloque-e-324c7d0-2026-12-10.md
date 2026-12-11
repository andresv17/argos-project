# Revalidación visual Sati — PetForm tras 324c7d0 (feature 023)

Método: componente real `PetForm` (PetForm.tsx) con React + Vite en puerto aislado 5291 (arnés en el scratchpad, fuera del repo, cwd = repo para Tailwind) y `styles.css` del proyecto. Playwright MCP a 320, 1024 y 1280 px. Capturas en `claude/validacion-sati-bloque-e-324c7d0/` (new-320/1024/1280.png). No se tocó src/, tests/ ni contratos.

| Comprobación | 320 | 1024 | 1280 |
|---|---|---|---|
| grid-template-columns del `<form>` | 254px (1 col) | 942px (1 col) | 942px (1 col) |
| scrollWidth == clientWidth (documento) | 320 = 320 | 1024 = 1024 | 1280 = 1280 |
| Selector de archivo | 254 px, sin desborde (scrollWidth == clientWidth) | 465 px, sin recorte | 465 px, sin recorte |
| Secciones apiladas, una por fila | sí | sí | sí |

Detalle:
- Defecto MEDIA de 1609e53 (columna implícita por `sm:col-span-2`): CORREGIDO. Ya no hay segunda columna en el form; título, Foto de perfil, Datos básicos, Salud y registro, Hogar y acciones se apilan a ancho completo (x=169, ancho 942 a 1280).
- Esterilizado queda en la sección «Salud y registro», columna izquierda (x=41/169), alineado en fila con «Estado» (misma y: 702 a 1024; 452 a 1280 en coordenadas de viewport). Dentro de «Datos básicos», Nombre/Especie y Raza/Fecha están alineados por fila. Esterilizado ya no comparte fila con Especie porque pertenece a otra sección (diseño apilado esperado, no defecto).
- «Foto de perfil»: «Seleccionar archivo» y «Sin archivos seleccionados» completos, sin recorte; URL del avatar a la derecha en su mitad (465 px). Nota INFO: a escritorio el selector ocupa la mitad izquierda de la sección (465 px), no los 942 px de la sección; no recorta texto ni desborda.

## Veredicto
PASS visual a 320, 1024 y 1280. Sin defectos.
