# Veredicto Oracle — b2eb19c foto del cuidador ON por defecto (2026-12-11)
Veredicto: PASS CON CONDICIONES (etapa 1, MAX_RETRY=1)

1. Alcance: el commit toca solo .env.example, app-config.ts, server.ts, app-config.spec.ts. No incluye el WIP de Neo (settings.json, FinderContactsPanel, finder-contact-texts, notification-routes, t3656) ni logos.json.
2. Lectura: `env === undefined || env === 'true'`. undefined/'true' -> ON; 'false','TRUE',' true','true ','1','' -> OFF. Estricta, sin trim ni minusculas. Capas de aplicacion siguen fail-closed (`deps.carePhotoEnabled === true` en care-action-photo-use-cases.ts:33; `!== true` en care-links.routes.ts:200; campo opcional en use-case-support.ts:299).
3. Test REQ-FOT23-005 valido (afirma ambos lados con loadAppConfig real). Paridad .env.example: la linea ARGOS_CARE_PHOTO_ENABLED se excluye del mapa de paridad y el defecto se fija a mano (carePhotoEnabled: true); no tautologico, pero la paridad con .env.example de esta variable no se comprueba (valor true coincide por revision manual). INFO.
4. Migraciones: deploy-argos.yml job migrate (needs: build-push) corre `npx tsx scripts/migrate-postgres.ts`; deploy `needs: migrate`. 0074_care_action_photos_023.sql esta en postgres/migrations (lo lee el migrador por readdirSync). SQLite: 0078_care_action_photos_023.sql en sqlite/migrations, aplicado por runMigrations al abrir. NO hay evidencia de despliegue real ni de corrida contra Postgres/Neon: solo lectura de codigo.
5. Hallazgos:
 - BAJA (documentacion enganosa): .github/workflows/deploy-argos.yml:351 dice que el defecto de app-config sigue OFF y fail-closed.
 - BAJA: src/presentation/web/care-photo-view.ts:7 dice que el servidor responde 404 mientras la variable no sea exactamente `true`; ahora el defecto es ON.
 - BAJA: comentarios residuales "APAGADO por defecto" en src/application/use-cases/care-action-photo-use-cases.ts:9, src/infrastructure/http/routes/care-photo.routes.ts:5, src/infrastructure/http/routes/use-cases.ts:391.
 - INFO: efecto de seguridad: un typo (p. ej. 'False') apaga, pero la ausencia enciende; la politica de privacidad (H-RAMA-FOT-03) sigue pendiente.
6. Gates: tsc --noEmit exit 0; vitest app-config.spec.ts 91/91; verify-oracles 1250 archivos, 0 debiles, CUMPLE; verify-traceability 023 strict 201/201, 179/179 mapeados, pureza 0, CUMPLE.
Sin CRIT/ALTA/MEDIA. Condicion: corregir los comentarios BAJA en un commit de documentacion (sin revalidacion).
