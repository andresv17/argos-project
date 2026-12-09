# Research — Feature 023
- Estado de #160 punto 3 y 9: validar contra Feature 022 antes de implementar (T3550 de diagnóstico).
- #76 alcance B (restablecer contraseña, verificación, notificaciones por correo, listas con baja): se propone como feature propia; ver D23-01.
- Carné PDF requeriría librería: diferido (D23-13).
- Nombres de claves de cupos: no se renombran (cambio MAJOR); la homogeneización es de presentación (D23-09).
- D23-17 (modelos `NO VERIFICADO`): ya resuelta en 022; T3602 queda resuelta por referencia y T3608 solo verifica que no reaparezca.
- D23-18 B: el vaciado masivo (`cleanup`, suggestions 0.3.0 APPROVED) ya exige `SUPER_ADMIN` y la frase `VACIAR SUGERENCIAS` en el servidor; el trabajo de 023 es la UI (solo `SUPER_ADMIN`, confirmación escrita) y que el reset de cuota no lo invoque. Sin contrato nuevo.
- Bloque K (sin GH): base `src/presentation/web/swr-cache.ts` (memoria del módulo, clave usuario + recurso, época que descarta lecturas en vuelo) y `about-cache.ts`. Borrador sin versionar de un módulo `suggestions-cache` en `claude/archivo/023-borrador-suggestions-cache.ts.txt`: solo referencia, no se copia sin revisión. Diagnóstico pendiente en T3730 (¿remonta la pestaña y repite las cuatro lecturas?, ¿interacción con T3559?).
