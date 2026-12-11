# Veredicto /oracle — T3784 (3ed47af) y T3776 (R1..R6 consolidados) — 2026-12-11

HEAD auditado: a4de5c6 + 3ed47af. Solo lectura; sin [x], sin push; los 5 archivos de Neo (FinderContactsPanel.tsx, finder-contact-texts.ts, notification-routes.ts, PetsPage.tsx, t3656) sin tocar.

## Alcance 1 — T3784: PASS CON CONDICIONES (0 CRIT, 0 ALTA, 0 MEDIA, 1 BAJA, 3 INFO)

Consistencia de v46 con contratos firmados (verificada en disco):
- Los 21 OpenAPI de FILES23 tienen `x-sdd-status: APPROVED`. Los APPROVED no listados (admin-governance 0.4.0, admin-parameters 1.15.1..1.15.3, admin-users 0.1.0/0.1.1, ai-assistant 0.5.0..0.5.2, email-invitations 0.1.0, email-transactional 0.1.0..0.1.3, emergency-finder 0.1.0..0.2.0) son versiones superadas por las compiladas. `care-action-photo-0.1.0` (DRAFT) queda fuera. Sin DRAFT compilado.
- Catalogo: `error-catalog.json` 0.2.1 APPROVED, mas 0.2.2/0.2.3/0.2.4/0.2.6 APPROVED; 0 codigos de estos ultimos ausentes de `v46/errors/error-codes.ts`. Los FOT23 salen del catalogo APPROVED, no del OpenAPI DRAFT.
- v45 intacto: `git diff --stat 3ed47af~1 3ed47af -- src/generated` solo toca v46 (10 archivos, +6912); `src/generated/api` sin cambio (INV-ARCH-003). `git status src/generated` limpio. Rutas nuevas presentes en v46 (novedades-notice, password-reset, unsubscribe, webhooks, finder).
- Compilador: allowlist incluye v45 como destino protegido, v46 en la lista de carpetas foraneas preservadas; `REPLACES23` anade auth-registration 0.6.0 (reemplaza /auth/register), conforme al README.

Desviaciones del compilador:
- (a) 413 sin ERR-* — relajacion ACEPTABLE. Los 413 son los contratos APPROVED de webhook (64 KB) y finder-contact (0.2.x); su descripcion es prosa por diseno y el limite lo imponen los middleware. Es global (cualquier 413 futuro queda sin exigencia), pero acotada a un solo codigo de estado. BAJA-1: estrechar a "413 sin ERR-* solo si la descripcion no esta vacia" o por ruta, para que un 413 vacio no pase.
- (b) resolucion de `$ref #/components/responses/*` en descripcion — CORRECCION legitima (antes el validador leia la descripcion de un `$ref`, vacia, y daba falso rechazo/aceptacion). Si el `$ref` no resuelve cae a `resp` (comportamiento anterior, sin error). INFO-1: un `$ref` roto lo atrapa la validacion posterior de refTargets/codegen; sin riesgo.
- (c) fusion de `components.responses` — CORRECTA y consistente con las demas secciones (identica repetida aceptada, distinta con mismo nombre detiene). Sin colision real.
- Defecto: ninguno.

Riesgo documentado (no defecto de T3784): 19 archivos de `src` y 4 de `tests` (t3633-contratos-compilados, presentation-architecture, t3607, t3818) siguen importando `generated/v45`. Mientras tanto el codigo no ve los tipos/validadores de R1..R6 (auth-registration 0.6.0, email-transactional 0.1.4, webhooks, subscriptions, novedades-notice, finder 0.2.1, admin-parameters 1.16.0): riesgo de deriva silenciosa entre contrato y declaraciones manuales hasta la tarea de migracion de imports. INFO-2: T3784 sigue en `[ ]` y su segunda mitad («retiro de declaraciones manuales equivalentes») no esta hecha; esa tarea queda abierta. INFO-3: tras la migracion v45 -> v46, t3633/t3818 deben repuntar a v46 y v45 puede congelarse.

## Alcance 2 — T3776 (R1..R6 consolidados): PASS CON CONDICIONES (0 CRIT, 0 ALTA, 0 MEDIA, 1 BAJA, 2 INFO)

Gates de etapa 1 (maxForks 2, archivos dirigidos, sin test:gate):
- `npx tsc --noEmit`: rc 0.
- vitest dirigido: t3579 + codegen-drift 2 archivos 18/18; t3633, t3818, t3774-iac, t3519, t3241, t3767 (unit+api), t3768 (2 api), t1525-config-raiz, t1846: 11 archivos 77/77. Total 13 archivos, 95 verdes, 0 fallos. (De la familia t1525 se corrio el archivo de config raiz, no los 10; a criterio de la tarea de Morpheus.)
- `verify-oracles.sh`: 1233 archivos, 0 debiles, CUMPLE. `verify-traceability.sh --feature 023`: CUMPLE (pureza 0).

Actas en `claude/` de T3778..T3783:
- T3778 (R1): no hay acta propia de primera pasada de /oracle; existe `veredicto-oracle-R1-R2-revalidacion-2026-12-11.md` (PASS) mas `informe-trinity-R1-…` e `informe-seraph-R1-…` (T3742) y `veredicto-oracle-S-R1-02-politica-…`.
- T3779 (R2): igual, cubierta por la revalidacion R1/R2 y `dictamen-rama-R2-cuenta-…` (T3748).
- T3780 (R3): `veredicto-oracle-R3-T3780-…`. T3781 (R4): `veredicto-oracle-R4-T3781-…`. T3782 (R5): `veredicto-oracle-R5-T3782-…` y `…-ruta-dedupe-ef33198-dab96aa-…`. T3783 (R6): `veredicto-oracle-R6-T3783-…` y `…-revalidacion-…`.
- Commits R1..R6 presentes en el historial (R4 5bb1bb3..4bbf8ca, R5 3cf297d..476ba54, R6 b047cb2..531382f, ef33198/dab96aa, 1c8965a/4b75b3a).
- BAJA-2: T3778 y T3779 dependen de actas de primera pasada que no existen con ese nombre; la revalidacion corta las cubre en sustancia. Neo decide si basta o si /oracle emite un acta formal T3778/T3779.

Marcas `[x]` (ninguna por agente): T3780..T3783 en `[x]` provienen de commits «firma de Neo… [x] de …» (95906ea, 3a51abf, 13ca258, 1a5fdd9). T3778, T3779, T3742, T3748, T3774, T3775, T3776, T3784 siguen en `[ ]`. No se detecta `[x]` sin orden de Neo en el alcance.

Dependencias abiertas de T3776: T3778, T3779 (sin [x] de Neo), T3774 (REVIEW; [HUM] terraform apply y cargar versiones pendiente de Neo) y T3775 (REVIEW; merovingian: Free Resend limite diario 100 y falta prueba de List-Unsubscribe-Post). La validacion tecnica de R1..R6 queda conforme; el cierre `[x]` de T3776 no procede hasta resolver esas cuatro dependencias.
- INFO-4: tras las acciones [HUM] de T3774, conviene revalidar solo el enlace secretos<->despliegue (sin repetir rondas, CLAUDE.md §7.3).

## Resumen
| Alcance | Veredicto | CRIT/ALTA/MEDIA/BAJA/INFO |
|---|---|---|
| T3784 (3ed47af) | PASS CON CONDICIONES | 0/0/0/1/3 |
| T3776 (R1..R6) | PASS CON CONDICIONES | 0/0/0/1/2 |

Sin [x], sin push, sin cambios en codigo, contratos ni tasks.md.
