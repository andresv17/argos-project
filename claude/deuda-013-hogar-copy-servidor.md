# DEUDA-013-HOGAR-COPY-SERVIDOR

- **Origen:** Feature 013, Bloque B (#85), decisión Neo Q13-05 (aceptada).
- **Qué:** 7 códigos del catálogo de errores compilado (`src/generated/**/error-codes.ts`, vía `api.ts:99-103`) mantienen «hogar» en su texto visible: ERR-ACCOUNT-OWNS-SHARED-HOUSEHOLD, ERR-ACCOUNT-OWNS-SHARED-PETS, ERR-HOUSE-INVITATION-NOT-FOUND, ERR-HOUSE-MEMBERSHIP-NOT-FOUND, ERR-HOUSE-NOT-FOUND, ERR-HOUSE-OWNER-CANNOT-LEAVE, ERR-OWN-TRANSFER-INVALID-TARGET.
- **Por qué no se toca en 013:** el texto nace en el contrato de errores (`specs/*/contracts/errors/`). Cambiarlo exige enmienda de contrato de Nivel 2.
- **Incoherencia residual:** copias locales ya dicen «Tipi» (`account-deletion-google.ts:23`, `scene-view.ts:321-322`, `schema-messages.ts:28`). La prueba t1220 documenta la divergencia con la sustitución `hogares→Tipis`.
- **Verificar al resolver:** si ERR-ACC-FORBIDDEN (catálogo 001) también menciona «hogar» en su detalle de origen.
- **Resolver en:** feature posterior con enmienda de contrato (Nivel 2).
