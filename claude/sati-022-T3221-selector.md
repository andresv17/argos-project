# T3221 [DESIGN] — Selector opcional de foto al crear mascota (#154) — /sati, 2026-12-07

Prototipo: `claude/prototipos/022-154-selector-foto-creacion.html` (HTML + Tailwind con los tokens reales de `tailwind.config.ts`, CSS compilado dentro; capturas `captura-022-154-{320,1024,1280}.png`). Sin commit. Requiere aprobación de Neo antes de T3222.

## Decisiones
1. **Un `fieldset` «Foto de perfil (opcional)»** en `PetForm` solo en creación (`profile === null`), encima de «URL del avatar (opcional)», que NO cambia (crear sin foto idéntico a hoy, REQ-FOT22-003).
2. **Reutilización, sin componentes nuevos**: el campo de archivo y el recorte son `AvatarCropperView` (`AvatarEditorCore` con `upload` que retiene el blob). Solo es nueva una fila de resumen «Seleccionada» (vista previa 96 px + nombre y tamaño + «Cambiar foto» / «Quitar foto»), hecha con `Button` y `StatusBubble` existentes.
3. **Flujo**: Vacío -> elegir archivo -> Recorte (512x512, Acercar/Alejar/Usar esta foto/Cancelar) -> Seleccionada (blob en memoria, nada se sube) -> «Crear mascota» (POST, luego PUT avatar, AD-22-02).
4. **Límites**: 2 MiB (`AVATAR_MAX_UPLOAD_BYTES`) y lado mínimo 64 px (`AVATAR_MIN_SIDE`), declarados en el texto de ayuda visible. Formato por `accept` y comprobación de `file.type` antes de decodificar.
5. **«Quitar foto» sin confirmación** (aún no hay nada guardado); en la ficha sigue la confirmación existente.
6. **Textos**: reutilizados «La foto supera el máximo de 2 MB. Prueba con otra más ligera.», «No se pudo leer la imagen. Prueba con otra foto.»; NUEVOS: «Ese formato no se admite. Usa JPEG, PNG o WebP.», «La foto es demasiado pequeña: usa una de al menos 64 × 64 px.» y, tras crear con fallo de subida, aviso de Advertencia «Luna se creó, pero no pudimos guardar su foto. Puedes añadirla de nuevo desde su ficha.» (EDGE-022-001).

## Accesibilidad (WCAG 2.2 AA)
- `fieldset`/`legend` agrupa; `<label for>` visible en el input; ayuda enlazada con `aria-describedby`.
- Error: `StatusBubble variant=error` (`role="alert"`, rótulo «Error» + ícono con forma, no solo color); el input lleva `aria-invalid="true"` y `aria-describedby` al mensaje (mejora sobre la vista actual, que no lo enlaza). Aviso post-creación: `role="status"`.
- Región `role="status"` `sr-only` siempre montada: «Foto cargada…», «Foto lista: luna.jpg. Se guardará al crear la mascota.».
- Vista previa: `role="img"` con `aria-label` («Vista previa de la foto elegida para la mascota: luna.jpg»; en recorte, «Vista previa circular del recorte…», con `tabindex=0` y teclas flechas/+/-, ayuda enlazada). Vacío: `aria-label="Aún no hay foto elegida"`. Íconos decorativos `aria-hidden`.
- Foco: anillo terracota 2 px con separación 2 px en todos los controles (`focus-visible`). Orden: archivo -> vista previa -> Acercar -> Alejar -> Usar esta foto -> Cancelar; en Seleccionada: Cambiar foto -> Quitar foto. Tras «Usar esta foto» el foco pasa a «Cambiar foto»; tras «Quitar foto» vuelve al input; tras «Cancelar» al input (el cierre de recorte ya restaura foco en el componente actual).
- Objetivos táctiles >= 48 px (medido: 0 controles bajo 44 px). Sin desborde horizontal a 320, 1024 ni 1280. `motion-safe` en la entrada del aviso.
- Alternativa al arrastre: teclado y botones Acercar/Alejar (WCAG 2.5.7).

## Contrastes (calculados, 4.5:1 texto; 3:1 no texto)
Texto slate-800/blanco 14,63; text-muted/blanco 7,58 y sobre clay 6,62; blanco/midnight 18,03; blanco/forest (hover) 11,8; primary/blanco (secundario) 11,8; error red-900/red-50 9,16, ícono 5,91; aviso 713F12/amber-50 8,36, ícono 4,84; foco terracota/blanco 4,48 y sobre clay 3,92 (>= 3); borde de campo/blanco 4,76; borde punteado vacío/slate-100 4,34; ícono vacío 6,92.

## Prueba local de prototipo
axe-core 4 (local, `node_modules/axe-core`) con Chromium de Playwright, reglas wcag2a/2aa/21a/21aa/22aa + best-practice, a 320, 1024 y 1280 px: **0 violaciones** en los tres (39 reglas pasan); 0 desborde horizontal. Hallazgo corregido en el prototipo: fila del input a 320 px desbordaba 18 px (input de archivo sin `w-full`).

## Dudas para Neo
1. Mantener «URL del avatar (opcional)» junto a la foto? Propuesta: sí, sin cambios (si hay foto subida, esta manda al mostrar). Alternativa: ocultar la URL cuando hay foto.
2. «Quitar foto» sin confirmación mientras no se guarda: ¿de acuerdo?
3. Textos nuevos (formato, demasiado pequeña, aviso post-creación): ¿de acuerdo?
4. Nota para T3222: `id="avatar-file"` y `avatar-crop-help` son fijos en la vista actual; usar prefijo en creación para no colisionar.
