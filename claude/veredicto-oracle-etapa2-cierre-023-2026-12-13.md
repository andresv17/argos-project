# Veredicto Oracle, etapa 2 del cierre de 023 (T3793) — 2026-12-13

Rango `7dd3c0e..a62f371` (rama 023-invitaciones-carne-novedades). VEREDICTO: PASS CON CONDICIONES (sin CRIT/ALTA/MEDIA; 2 hallazgos BAJA/INFO).

## Gates (HEAD a62f371)
- `npx tsc --noEmit`: 0 errores. `verify-oracles.sh`: 1268 archivos, 0 oraculos debiles, CUMPLE.
- `SDD_STRICT_EVIDENCE=1 verify-traceability.sh --feature 023`: 182/182 IDs propios, 204/204 trazados, pureza 0 violaciones, CUMPLE.
- `npm run test:gate` (una sola vez): inicio 16:16:41, fin 16:31:11 (14 min 30 s), EXIT=0. Test Files 1123 passed, 5 skipped (1128). Tests 14576 passed, 0 failed, 738 skipped (15314). Cobertura: stmts 98.71 %, branches 95.09 %, funcs 99.46 %, lines 98.71 %. No hubo procesos vitest vivos antes de lanzarlo.
- Clasificacion de fallos: ninguno (0 de 023, 0 preexistentes).

## Por commit
- 5eb7e06 (pines de conteo): solo offsets (-32 a -46), conteos de terraform 14 a 15 (secreto invite_email_enc_key) y t806/t951. PASS. INFO: t806 ahora hace `replace('ARGOS_INVITE_EMAIL_ENC_KEY_VERSION=1','')` antes de `not.toMatch(/SECRET|TOKEN|PASSWORD|KEY/)`; es una excepcion acotada a un literal de version, no un secreto; la asercion sigue vigente para todo lo demas.
- bcaab30 (INV-AUTH2-002): AccountEmailVerification.tsx sin useEffect/setTimeout/setInterval; texto estatico "Puedes pedir otro enlace en 1 minuto."; el boton solo se deshabilita con `busy`; el cooldown lo impone el servidor (429). t3836 actualizado y afirma ausencia de disabled. PASS. BAJA: el estado `cooldown` (AccountEmailVerification.tsx:72) ya nunca decrece; solo muestra la linea de espera mientras siga > 0, por lo que el texto estatico persiste hasta nueva navegacion. Aceptable, deuda de UX.
- e42a595 (REQ-UI-002): `browserFetch` exportado en media-api.ts y reutilizado en pet-card-render.ts; el `fetch` sigue nombrado solo en el archivo de lista blanca. PASS.
- 3c11c54 (migraciones SQLite): t3112 pasa de posicion-desde-el-final a busqueda por prefijo (0052..0054) y t1242 excluye 0081 junto a 0063; aserciones equivalentes. PASS.
- 04c3f7b: t3263 v45 a v46 (compile-contracts); t2406 cupo 80 a 66 (migracion 0066); t2538 isGeneric incluye `/password-reset` y GENERIC_403 12 a 13. Verificado: `admin-governance.routes.ts:40` registra `/api/admin/users/:userRef/password-reset` en GOVERNANCE_ROUTES (desde 05f0e76/T3579, anterior al rango y sin cambios en el rango), igual que `/deactivate` (linea 39). El test conserva sus aserciones fuertes: 403 about:blank/Forbidden sin `code`, sin filtrar id ni ruta, no-store, cuerpo identico entre recursos y un unico cuerpo entre operaciones. No debilita seguridad: sube el conjunto verificado (13 operaciones en la clase generica). PASS.
- a883946 / 6aaaaf1 / 6db3072 / 29bcf28 / a62f371: bitacoras, hechos fijos, trazabilidad, bump 1.4.0 y t3533 (se retira `toBeDefined` debil, quedando `toMatchObject` sobre el parametro). PASS.

## Confirmaciones
1. t2538: ver arriba; el comportamiento real del servidor ya era el 403 generico (cambio de test alinea con codigo existente).
2. Ya no existe `use-countdown` (0 referencias en src/tests/scripts) ni `setTimeout` en AccountEmailVerification.tsx. Las listas permitidas de presentation-architecture, session-client e invitation-logs: sin cambios en `7dd3c0e..a62f371` ni en `3bcf6c5..HEAD` (ninguno de esos specs aparece en el diff).
3. Sin push (no hay remoto de seguimiento de la rama; yo no ejecute push), sin terraform apply, sin PG real (ningun test:gate lo requiere), `legal/**` y `specs/**` sin cambios en el rango. Los `specs/**` modificados estan solo en el WIP sin commitear de Neo.
4. package.json = 1.4.0; version-unica-015 pin 1.4.0 (v1.4.0 en AuthLayout) y t778 con hash del bump 1.3.0 a 1.4.0 coinciden (el gate lo valida en verde).

## Hallazgos
| ID | Sev | Archivo:linea | Descripcion |
|---|---|---|---|
| H-1 | BAJA | src/presentation/web/components/AccountEmailVerification.tsx:72 | estado `cooldown` sin decremento; texto de espera persiste |
| H-2 | INFO | tests/unit/t806-deploy-argos-escena-006.spec.ts | excepcion literal de ARGOS_INVITE_EMAIL_ENC_KEY_VERSION=1 en el regex de secretos |

Nota de gobernanza: `compile-contracts.sh` corrio dentro del gate; `git status` no muestra archivos tracked nuevos modificados por el, solo el WIP previo de Neo. Condicion para PASS pleno: los 8 modificados de `specs/**` y el WIP de Neo (FinderContactsPanel, finder-contact-texts, notification-routes, t3656) quedan fuera del rango validado; no cubiertos por este veredicto. Si se commitean antes del PR, el gate debe revalidarse solo si cambian codigo o contrato.
