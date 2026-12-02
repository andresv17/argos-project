# Solicitud de Nueva Funcionalidad (Fase Cloud): Escena Visual del Hogar en Pixel Art (IA)

Quiero diseñar e implementar una nueva funcionalidad para **Proyecto Argos** (en entorno Cloud): generar y mantener una ilustración en **pixel art isométrico de alta definición (32-bit, estilo acogedor, coherente con la paleta visual de Argos)** que represente visualmente cada hogar junto con sus mascotas basado en las fotos cargadas. Esta imagen se debe presentar en alguna sección del portal por definir (por ejemplo, en Hogar).

## Reglas y restricciones clave
1. **Estrategia de generación:**
   - Se debe permitir la carga de una foto del hogar si es que aún no existe la funcionalidad.
   - **Generación desde cero:** Cuando no existe imagen del hogar, ya sea porque no se ha cargado o se eliminó, se debe crear una imagen de un hogar genérico en formato pixel art 32-bit. En el hogar se deben agregar las mascotas existentes también en formato pixel art 32-bit bajo los siguientes criterios:
     - Si se cargaron fotos de las mascotas, se deben usar de referencia para crear la versión pixel art.
     - Si no se cargaron fotos de las mascotas, se debe usar la raza y el sexo para crear la versión pixel art.
     - Si la raza es Criolla u otro, se debe usar la especie y el sexo para crear una versión mestiza/criolla en pixel art.
   - **Actualización incremental:** Cuando ya existe una imagen y solo se agregan, editan o eliminan mascotas. Parte de la imagen existente del hogar para **no redistribuir ni alterar** a las mascotas que ya están en la escena.
   - **Regeneración limpia opcional:** Opción secundaria **"Regenerar escena desde cero"** por si el usuario quiere refrescar la imagen usando las fotos originales almacenadas.
   - **Máximo de cambios (cuota):** Se debe permitir una cantidad limitada de generaciones/actualizaciones por hogar o usuario para controlar el consumo de cuota de IA, mostrando claramente la cantidad de cambios restantes.

2. **Disparador manual (control de costos):** La imagen NO se genera automáticamente al guardar formularios. Existe un botón **"Actualizar imagen del hogar"** que se habilita cuando hay cambios pendientes respecto a la última imagen generada y muestra/contempla la cantidad de cambios pendientes y la cuota restante.

3. **Almacenamiento de referencias:** Se deben almacenar en Cloud Storage las fotos originales subidas (de cada mascota y del hogar) para poder regenerar la escena completa cuando sea necesario.

4. **Límite de mascotas en escena:** Máximo **N mascotas por imagen** (parametrizable según el límite de referencias de la API de IA elegida; p. ej. 8 mascotas + 1 foto de hogar + 1 imagen previa para edición incremental).

5. **Proceso asíncrono:** La generación corre en segundo plano con estados (`idle` | `outdated` | `generating` | `ready` | `failed`) sin bloquear el uso normal de la app.

6. **Contrato extensible (Fase 4 → Fase 5):** El ensamblado del prompt debe partir de una **estructura JSON general y versionada** apoyada en los tipos/enums vigentes del dominio (`Species`, `breed`, `Sex`), preparada para incorporar campos futuros opcionales (como un catálogo de razas con opción mestiza/criolla por defecto o `biography` de la mascota) sin romper el contrato.

---

## Catálogo de Escenarios a soportar

### A. Onboarding y Hogar Implícito (el usuario aún no conoce la función "Hogar")
1. **1 mascota sin foto, sin hogar explícito:** El usuario crea su mascota sin foto y pulsa "Actualizar imagen del hogar". Se genera un hogar genérico con una mascota acorde a su `species`, `breed` y `sex` del dominio.
2. **1 mascota con foto, sin hogar explícito:** El usuario crea su mascota con foto y pulsa "Actualizar imagen del hogar". Se genera un hogar genérico con esa mascota fiel a su foto en formato pixel art 32-bit.
3. **Crea/descubre el hogar después, sin foto del hogar:** El usuario ya tenía una imagen generada, luego crea o configura su hogar sin subir foto del hogar. La imagen se mantiene igual (no marca cambios pendientes ni consume API).
4. **Crea/descubre el hogar después, con foto del hogar:** El usuario ya tenía una imagen generada con hogar genérico y luego sube una foto de su hogar. El estado pasa a `outdated`; al pulsar actualizar, se **regenera desde cero** usando la foto del hogar + las referencias/datos de las mascotas ya almacenadas.

### B. Carga Múltiple y Límite Máximo en Escena
5. **Varias mascotas agregadas a la vez (≤ límite):** El usuario agrega múltiples mascotas (mezclando algunas con foto y otras sin foto) antes de pulsar el botón. Al actualizar, se genera una única escena con todas ellas (fieles a su foto si tienen, o basadas en `species`/`breed`/`sex` si no).
6. **Hogar que supera el límite en escena (> límite):** El hogar tiene más mascotas que el máximo permitido en la escena. La escena muestra hasta el límite configurado de forma determinista y la UI informa claramente cuántas se muestran del total.
7. **Eliminación cuando había exceso sobre el límite:** Si se elimina una de las mascotas mostradas y hay otra mascota en espera dentro del hogar, entra la siguiente mascota disponible al actualizar.

### C. Actualizaciones Incrementales (Agregar, Editar, Eliminar)
8. **Agregar mascota a escena existente:** Se agrega una mascota (con o sin foto) a un hogar que ya tiene imagen. Al actualizar, se parte de la imagen existente para añadir únicamente a la nueva mascota en un espacio libre, sin mover a las anteriores.
9. **Eliminar mascota de escena existente:** Se elimina una mascota del hogar. Al actualizar, se parte de la imagen existente para remover únicamente a esa mascota, manteniendo intactas a las demás y al fondo.
10. **Eliminar la última mascota del hogar:** El hogar queda con 0 mascotas. Al actualizar, se muestra la escena del hogar vacío (usando su foto de referencia o genérico) sin error.
11. **Cambiar o agregar foto a una mascota existente:** Una mascota que no tenía foto ahora recibe foto, o cambia su foto actual. Al actualizar, se reemplaza visualmente esa mascota manteniendo el resto de la escena.
12. **Quitar foto a una mascota existente:** Se borra la foto de una mascota (sigue existiendo en el hogar). Al actualizar, pasa a representarse según su `species`, `breed` y `sex`.
13. **Cambiar o eliminar la foto del hogar:** Si se cambia la foto del hogar (o se borra para volver a genérico), al actualizar se **regenera desde cero** toda la escena usando todas las referencias almacenadas.

### D. Control de Costos, Cuota, Concurrencia y Errores
14. **Sin cambios pendientes:** Si no hubo cambios en mascotas ni en foto del hogar desde la última generación, el botón de actualizar está deshabilitado (no permite llamadas redundantes a la API).
15. **Cuota de generaciones agotada:** Cuando el usuario/hogar alcanza el máximo de cambios permitidos, el botón se deshabilita (o informa el límite alcanzado) y se conserva la última imagen generada sin permitir nuevas llamadas a la IA.
16. **Doble clic o concurrencia en hogar compartido:** Dos usuarios del mismo hogar (o doble clic) pulsan "Actualizar" casi al mismo tiempo. El sistema bloquea/desduplica la petición mientras `status === 'generating'` para no disparar dos generaciones paralelas ni descontar cuota doble.
17. **Fallo de la API de IA o timeout:** Si la API externa falla o supera el tiempo límite, se conserva la **última imagen válida** (no se borra), no se descuenta cuota por el fallo, se pasa a estado `failed` con un mensaje claro y se habilita el reintento manual.
18. **Validación de archivos de imagen:** Si el usuario intenta subir un archivo no soportado, corrupto o que exceda el tamaño máximo permitido, se rechaza en validación antes de almacenarlo o enviarlo a la IA.
19. **Cambios mientras se está generando:** Si el usuario agrega/edita otra mascota mientras una generación anterior sigue en curso, al terminar la actual la escena queda marcada nuevamente como `outdated` para reflejar el nuevo cambio pendiente.

---

## Estructura JSON general del Payload de Prompt (Extensible)
El backend debe construir este contrato JSON (sin valores literales acoplados, tomando los tipos/enums directamente del dominio) y pasarlo a una función pura determinista `buildImagePrompt(payload)` que compile el texto final para la API de imágenes:

```json
{
  "schemaVersion": "<string: versión del contrato>",
  "mode": "<enum: modo_de_generación>",
  "style": {
    "artStyle": "<string: estilo visual base>",
    "lighting": "<string: iluminación>",
    "palette": ["<string: token_o_hex_de_paleta>"],
    "constraints": ["<string: restricción_visual>"]
  },
  "household": {
    "id": "<uuid | null>",
    "hasReferencePhoto": "<boolean>",
    "photoRef": "<asset_id | null>",
    "fallbackContext": "<string | null>"
  },
  "scene": {
    "currentSceneRef": "<asset_id | null>",
    "maxPets": "<number: límite máximo por escena>",
    "totalPetsInHousehold": "<number>"
  },
  "pets": [
    {
      "id": "<uuid>",
      "action": "<enum: acción_en_escena>",
      "species": "<enum: Species del dominio>",
      "breed": "<string | enum: raza del dominio o catálogo>",
      "sex": "<enum: Sex del dominio>",
      "hasReferencePhoto": "<boolean>",
      "photoRef": "<asset_id | null>",
      "biography": "<string | null (extensión futura)>"
    }
  ]
}
```

### Plantilla de referencia para `buildImagePrompt(payload)` al invocar la IA
La función `buildImagePrompt(payload)` debe compilar el prompt final usando como base la siguiente referencia visual en inglés:

1. **Base de estilo (siempre presente):**
   > `Create a single cohesive high-detail 32-bit isometric pixel art cutaway illustration of a cozy, sunlit home living room. Crisp pixel edges, clean indie game aesthetic, harmonious palette of forest green (#1d4f3a), soft pastel mint (#e6f2ea), warm cream (#f4f8ef), and sky blue (#eaf6ff). Include warm pet-care details like ceramic food and water bowls, potted houseplants, and soft natural morning light. No text, no blur, no anti-aliasing.`

2. **Bloque de hogar (cuando es generación desde cero):**
   - Si `household.hasReferencePhoto === true`: `Use [household.photoRef] as the exact visual reference for the room's layout, furniture, wall colors, and atmosphere, translating it into this 32-bit isometric pixel art style.`
   - Si `household.hasReferencePhoto === false`: `Design a warm, generic modern living room interior with wooden floors, a cozy armchair, pet beds, and a large sunny window.`

3. **Bloque de mascotas (hasta `scene.maxPets`):**
   - Si `pet.hasReferencePhoto === true`: `Use [pet.photoRef] as the exact visual reference for this pet, faithfully preserving its species, fur colors, coat patterns, ear shapes, proportions, and unique markings.`
   - Si `pet.hasReferencePhoto === false`: `Include a [pet.species] ([pet.breed], [pet.sex]) resting naturally in the room` (si `breed` es Criolla u otro, instruir representar un mestizo amigable acorde a `species` y `sex`).
   - Si `pet.biography` está presente (no nulo): añadir al bloque de esa mascota el contexto o elemento visual descrito en `pet.biography`.
   - Cierre (si hay ≥ 1 mascota): `Place all [N] pets naturally and separately in different cozy spots of the room without merging or omitting any of them.`

4. **Bloque incremental (cuando existe `scene.currentSceneRef` y no es regeneración desde cero):**
   - **Agregar:** `Use [scene.currentSceneRef] as the exact base scene. Keep the room, furniture, and all existing pets in their exact positions and appearance without altering them. Add only the new pet(s) described below into free cozy spots in the room, matching the exact 32-bit isometric pixel art style, lighting, and palette: [NEW_PETS_BLOCK].`
   - **Eliminar:** `Use [scene.currentSceneRef] as the exact base scene. Keep the room, furniture, and all remaining pets in their exact positions and appearance. Remove only [TARGET_PET_DESCRIPTION] naturally, filling the background seamlessly in the same 32-bit isometric pixel art style.`
   - **Reemplazar (cambio de foto o paso a genérico):** `Use [scene.currentSceneRef] as the exact base scene. Keep the room, furniture, and all other pets in their exact positions and appearance. Replace only [TARGET_PET_DESCRIPTION] in its spot with [UPDATED_PET_BLOCK], matching the exact 32-bit isometric pixel art style, lighting, and palette.`
