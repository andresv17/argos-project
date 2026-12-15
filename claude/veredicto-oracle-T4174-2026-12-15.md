# Veredicto /oracle — T4174 (HKDF 9/9, feature 024) — 2026-12-15
Base: HEAD ce416cc, rama 024-pulido-ux-gestion-admin, cambios sin commit. Auditoria forense en disco; sin commit, push, [x] ni cambios en contracts/** o src/generated/**.

## Veredicto: PASS CON CONDICIONES
Conteo: CRIT 0 · ALTA 0 · MEDIA 0 · BAJA 2 · INFO 2

## Verificado
- Derivacion: SECRET_PURPOSES (enum cerrado, 9) = audit, share-ip, phone, scene-quota, invite, invite-email-enc, unsubscribe, suppression, registration-ticket. HKDF-SHA256 (node:crypto hkdfSync), salt fijo, info `argos|v1|<proposito>|k<N>`, L=32. server.ts deriva audit, share-ip y scene-quota con derivedKeyring(master, ...) (k1) y registration-ticket pasa `registrationTicketKey`; ya no lee config.auditHmacSecret, quotaHmacSecret ni loadShareConfig (pin de prueba con regex).
- Falla cerrada: loadMasterKeyConfig lanza en produccion o con EMAIL_DRIVER=resend sin maestra o con maestra invalida (no 32 bytes base64url, o la de desarrollo); sin retorno a legados. Prueba de seguridad de proceso real: produccion sin ARGOS_MASTER_KEY sale con codigo 1 y nombra solo la variable.
- MIGRATION_WINDOW_OPEN = false (master-key.ts); missingLegacySecrets devuelve [] con ventana cerrada; pin en deploy-argos-workflow.spec y en el spec nuevo.
- app-config.ts: audit y scene-quota legados pasan a opcionales; si vienen se sigue validando formato y distincion entre ellos.
- Pruebas: el spec nuevo t4174-hkdf-audit-share-quota-024.spec.ts comprueba 9 claves distintas, determinismo, maestra distinta -> claves distintas, etiqueta 1001/2001, rotacion _PREV, adaptadores reales. Las pruebas reescritas (audit-secret.security, app-config-audit-secret, audit-pseudonym, t2420, t4174-migracion) cambian expectativas por la nueva regla de Neo, con aserciones concretas (no se debilitaron a toBeDefined/vacias).
- Gates etapa 1 reejecutados: `npx tsc --noEmit` EXIT 0; `verify-oracles.sh` CUMPLE (1318 archivos, 0 debiles); `verify-traceability.sh --feature 024` CUMPLE (156/156, pureza 0).
- Evidencia del gate r2 real: acta ...-r2.txt termina con `Test Files 1173 passed | 5 skipped`, `Tests 14961 passed | 742 skipped`, 0 fallos, ramas 95.04% (13449/14150, umbral 95), `EXIT=0`; coincide con log-keymaker. No se relanzo test:gate (ya hecho al cierre).

## Hallazgos
- BAJA-1: sin doble verificacion para audit/share-ip/scene-quota. Datos ya emitidos con la clave legada (seudonimos de auditoria, hash de IP de enlaces, cuotas por correo, tickets de registro legados de 14 dias) no se reconocen tras el despliegue. Es consecuencia explicita de la orden de Neo (sin usuarios reales) y se aparta del texto original de T4174 (`*_PREV`/`IN (h_nueva, h_prev)`). Condicion: Neo lo confirma en el cierre (nota en acta de T4177/T4206).
- BAJA-2: .github/workflows/deploy-argos.yml sigue montando y exigiendo por --set-secrets los tres secretos legados (audit, share-ip, scene-quota) que la app ya no lee; comentarios del workflow y de registration-ticket.ts (clave "derivada de ARGOS_AUDIT_HMAC_SECRET") quedaron desfasados. Sin riesgo funcional; limpiar en 025 o con /link.
- INFO-1: argos-master-key (T4175) y T4172 [HUM] siguen pendientes de orden de Neo; el arranque en Cloud Run falla cerrado sin ese secreto, asi que debe existir antes del despliegue (T4207).
- INFO-2: T4174/T4177 permanecen en REVIEW; `[x]` es potestad de Neo.

## Condiciones
1. Neo acepta BAJA-1 (perdida de continuidad de hashes legados de audit/share-ip/scene-quota/ticket) al cerrar T4174/T4177.
2. Crear argos-master-key (T4175, solo con orden de Neo) antes del despliegue.
