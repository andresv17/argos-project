# Veredicto /oracle — T4122 reverso del carné y QR en el frente (commit 3357c3f sobre 53f2f30)
Fecha: 2026-12-14 · Rama 024-pulido-ux-gestion-admin · Resultado: **PASS CON CONDICIONES** (0 CRIT, 0 ALTA, 0 MEDIA, 1 BAJA, 1 INFO)

## Gates etapa 1
- npx tsc --noEmit: OK (sin errores)
- vitest (t3674-render, t3674-vista, t3674-ficha, lote-13dic-item9, t1407, t2618, res10): 7 archivos, 81 pruebas, todas verdes
- verify-oracles.sh: CUMPLE (1303 archivos, 0 oráculos débiles)
- verify-traceability.sh --feature 024: CUMPLE (pureza 0 violaciones)

## Verificación por punto
1. Secciones y filas siempre visibles: PASS. pet-card-view.ts buildBack (ownerRows Nombre/Teléfono/Correo/Dirección; alertRows Alergias/Dieta/Condición, valor '' sin dato o sin interruptor); pet-card-render.ts drawBack dibuja ambos bloques sin condición (bloques `{}` incondicionales). Sin «—» ni «Ninguna»; se eliminó backEmpty/emptyText (sin referencias residuales en src ni tests).
2. QR en el frente, no en el reverso: PASS. QR dibujado en drawFront (caja blanca + fillRect por módulo, '#000000'); drawBack no referencia model.qr.
3. Sin insignias en el reverso: PASS (pruebas y código).
4. Interruptores encendidos por defecto y solo con datos: PASS. PetCardDownload.tsx:57-58 y reinicio por mascota; includeOwner && hasOwnerData / includeAlerts && medicalAlerts !== null en el modelo; los interruptores solo se renderizan con datos (prueba ficha lo cubre, 3 casillas marcadas con datos, ninguna sin ellos).
5. Permisos: PASS. PetsPage.tsx:448 intacto en este commit: owner solo si dashboard.owner.userId === user.id; sin ampliación de permisos. Un no titular recibe owner=null, filas vacías.
6. Pruebas t3674: PASS en lo esencial. El conteo de fillRect '#000000' se iguala a model.qr.modules.length (>100) y sin QR da 0; secciones/etiquetas/viñetas (3) y ausencia de insignias y de texto neutro se aserta. Ver BAJA-1.
7. Contratos/generated/legal/privacy-content: PASS. El diff 53f2f30..3357c3f toca solo 3 fuentes de presentación, 3 specs y bitácoras claude/.
8. Límite 320 px: PASS por medidas. Cara 2022x1276 px (U=20,22). Columna de identidad: textX=34,6U, textW=96U-34,6U-24,4U=37U (~748 px) con QR; caja QR 22U (~445 px) anclada a 96U y y0, muy por encima del pie; módulos enteros con escala floor(inner/(dim+8)) >=1. A 320 px CSS la cara escala proporcionalmente (todo en U), sin desbordes horizontales nuevos. La píldora baja letra hasta 1,4U; el nombre mantiene mínimo NAME_MIN_PX=36 y nunca se trunca.

## Hallazgos
- BAJA-1 tests/unit/presentation/t3674-carne-render-023.spec.ts:39-50 — la prueba confirma la cantidad de módulos del QR pero no que se dibujen en el frente (coordenadas dentro de la primera cara, antes del segundo translate). Hoy el código es correcto (drawBack no usa qr); un regreso del QR al reverso solo se detectaría si se duplicaran los módulos. Sugerencia: acotar la aserción de fillRect al tramo previo al segundo translate.
- INFO-1 pet-card-render.ts:356 y :386 — bloques `{ ... }` sueltos sustituyen a los antiguos `if`; legible pero conviene un comentario o extraer funciones. Etiquetas con formato desigual en el reverso ('Nombre: ' con espacio final vs 'Alergias:' sin él), solo cosmético.
- Nota de gobernanza (no hallazgo de código): el commit fue firmado como Haiku 5.5; sin impacto.

## Recomendación
Cerrar T4122 en REVIEW (sin [x]). BAJA-1 no exige revalidación (regla §7.3). Sin git push, sin test:gate completo.
