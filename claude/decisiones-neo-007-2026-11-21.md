---
record_id: DECISIONES-NEO-007-2026-11-21
character: neo
date: 2026-11-21
feature: specs/007-ux-ficha-mascota-fallecimiento
status: APROBADAS POR NEO (Nivel 2 — T1069)
---

# Decisiones Literales 16-bit de Neo — Feature 007 (Bloque G / T1069)

> Literales normativos para `buildImagePrompt` (`REQ-ESC7-003..008`, `SC-007-036..041`, `D7-ESC-01`, `R1-R3`).
> Reglas invariantes: cero `#hex`, cero «32-bit», redacción 100 % positiva, paleta en lenguaje natural, cero PII ni semilla.

## 1. Constantes Literales de Estilo 16-bit

- **`STYLE_BASE_TEXT`:**
  ```text
  Create a single cohesive 16-bit cozy retro RPG isometric pixel art cutaway illustration of a sunlit home living room. Crisp pixel clusters, clean pixel-art outlines, flat warm indie-game shading, and a harmonious palette of warm forest green, soft pastel mint, warm cream, honey wood, and gentle sky blue. Include cozy pet-care details like ceramic food and water bowls, potted houseplants, and soft natural morning light.
  ```

- **`DEFAULT_SCENE_STYLE.artStyle`:**
  ```text
  16-bit cozy retro RPG isometric pixel art with natural-language warm pastel palette
  ```

- **`PIXEL_REDRAW_RULE`:**
  ```text
  Render every wall, floor tile, piece of furniture, plant, and pet as crisp 16-bit retro RPG video-game pixel art with clearly visible individual pixels, sharp pixel-art outlines, and flat cozy indie-game shading.
  ```

- **`STYLE_CLOSING`:**
  ```text
  Match the exact 16-bit isometric RPG pixel art style, warm natural lighting, and cozy palette.
  ```

- **`HOUSEHOLD_WITH_PHOTO(photoRef)`:**
  ```text
  Draw a brand-new 16-bit retro RPG isometric cutaway room diorama inspired by the furniture, plants, color accents, and general room layout of ${photoRef}.
  ```

- **`HOUSEHOLD_GENERIC`:**
  ```text
  Design a warm, cozy modern living room interior with honey-colored wooden floors, a soft armchair, pet beds, and a large sunlit window.
  ```

- **Frase de conteo (`D7-ESC-01`, `REQ-ESC7-006`, `SC-007-040`):**
  - `N = 0`: se omite la frase de conteo y se mantiene `PET_COUNT_RULE` (`When renderedPetsCount is zero, draw no animals.`).
  - `N = 1`: `Exact animal count: 1 pet in total (${group}). Draw only this 1 pet and no additional animals.`
  - `N >= 2`: `Exact animal count: ${N} pets in total (${group}). Draw only these ${N} pets and no additional animals.`

---

## 2. Los 3 Ejemplos Literales de Referencia

### Ejemplo 1 — Foto del hogar (`IMG_1`) + todas las mascotas con foto (`IMG_2`, `IMG_3`)
*(Sin bloque JSON de mascotas; `IMG_1` = hogar, mascotas desde `IMG_2`.)*

```text
Create a single cohesive 16-bit cozy retro RPG isometric pixel art cutaway illustration of a sunlit home living room. Crisp pixel clusters, clean pixel-art outlines, flat warm indie-game shading, and a harmonious palette of warm forest green, soft pastel mint, warm cream, honey wood, and gentle sky blue. Include cozy pet-care details like ceramic food and water bowls, potted houseplants, and soft natural morning light.

Draw a brand-new 16-bit retro RPG isometric cutaway room diorama inspired by the furniture, plants, color accents, and general room layout of IMG_1.

Pet 1 (dog): Use IMG_2 as the exact visual reference for this medium dog.
Pet 2 (cat): Use IMG_3 as the exact visual reference for this small cat.

Place all 2 pets naturally and separately in different cozy spots of the room.

Exact animal count: 2 pets in total (1 dog, 1 cat). Draw only these 2 pets and no additional animals.

Render every wall, floor tile, piece of furniture, plant, and pet as crisp 16-bit retro RPG video-game pixel art with clearly visible individual pixels, sharp pixel-art outlines, and flat cozy indie-game shading.
```

### Ejemplo 2 — Sin foto del hogar y ninguna mascota con foto (solo JSON)
*(Sin líneas `IMG_n`, sin `PIXEL_REDRAW_RULE`; todas las mascotas en bloque JSON con ordinal global `1..N`.)*

```text
Create a single cohesive 16-bit cozy retro RPG isometric pixel art cutaway illustration of a sunlit home living room. Crisp pixel clusters, clean pixel-art outlines, flat warm indie-game shading, and a harmonious palette of warm forest green, soft pastel mint, warm cream, honey wood, and gentle sky blue. Include cozy pet-care details like ceramic food and water bowls, potted houseplants, and soft natural morning light.

Design a warm, cozy modern living room interior with honey-colored wooden floors, a soft armchair, pet beds, and a large sunlit window.

Place all 2 pets naturally and separately in different cozy spots of the room.

Scene specification (JSON):
{"renderedPetsCount":2,"pets":[{"index":1,"species":"dog","size":"medium"},{"index":2,"species":"cat","size":"small"}]}

Exact animal count: 2 pets in total (1 dog, 1 cat). Draw only these 2 pets and no additional animals.
```

### Ejemplo 3 — Mixto (foto del hogar `IMG_1`, Pet 1 con foto `IMG_2`, Pet 2 solo en JSON con ordinal global `2`)
*(Bloques estrictamente disjuntos: cada ordinal aparece una sola vez; `Place all N` y `Exact animal count` usan el total global `N = 2`.)*

```text
Create a single cohesive 16-bit cozy retro RPG isometric pixel art cutaway illustration of a sunlit home living room. Crisp pixel clusters, clean pixel-art outlines, flat warm indie-game shading, and a harmonious palette of warm forest green, soft pastel mint, warm cream, honey wood, and gentle sky blue. Include cozy pet-care details like ceramic food and water bowls, potted houseplants, and soft natural morning light.

Draw a brand-new 16-bit retro RPG isometric cutaway room diorama inspired by the furniture, plants, color accents, and general room layout of IMG_1.

Pet 1 (dog): Use IMG_2 as the exact visual reference for this medium dog.

Place all 2 pets naturally and separately in different cozy spots of the room.

Scene specification (JSON):
{"renderedPetsCount":1,"pets":[{"index":2,"species":"cat","size":"small"}]}

Exact animal count: 2 pets in total (1 dog, 1 cat). Draw only these 2 pets and no additional animals.

Render every wall, floor tile, piece of furniture, plant, and pet as crisp 16-bit retro RPG video-game pixel art with clearly visible individual pixels, sharp pixel-art outlines, and flat cozy indie-game shading.
```
