# Veredicto /oracle — lote manual 023 (68c84c0..0743734) — 2026-12-13

Veredicto global: PASS. Cero CRIT/ALTA/MEDIA. Hallazgos solo BAJA e INFO.

## Por commit
- 68c84c0 (ítem 1) PASS. `onApproved` solo se llama con `result.kind === 'OK' && action === 'approve'` (RegistrationsPanel.tsx:~146). `SolicitudesSection` (AdminPortal.tsx:~140) incrementa `acceptedKey`; `AcceptedHistory` lo recibe como `refreshKey` en deps de `useEffect([load, refreshKey])`; `load` es estable (`lostRef`), sin bucle.
- 11b4558 (ítem 4) PASS. Solo `mt-6` en las secciones raíz de RegistrationsPanel y UsersPanel.
- aa5d553 (ítem 5) PASS. `text-danger` (tailwind.config.ts:41 = #b91c1c, token existente; sin hex nuevo) en 6 componentes. Ratio #b91c1c sobre blanco ≈ 6,5:1 y sobre crema/canvas claros > 5:1 (>= 4,5). t1033 solo cambia la cadena esperada (class="text-danger").
- 0b9d90e (ítem 6) PASS. Sin «Recuperar acceso» restante en src; sin enlace a /novedades; specs/023 intactos. Aserciones t3740/t3803 solo cambian el literal.
- 5a33971 (ítem 8) PASS. (a) solo `GET /pets/{id}/care-photos?entryIds=<id>`; (b) `meta===null` => `null`, sin placeholder ni aviso; (c) servidor sin cambios: `ListCareActionPhotosUseCase` rechaza con 404 si `!ctx.titular` (care-action-photo-use-cases.ts:226) y lectura individual igual (:193); doc :7 dice OWNER y CO_OWNER solamente. No se amplió a cuidadores. (d) la miniatura reutiliza `CarePhotoThumb` (URL firmada fresca, vida corta); sin persistencia de URL fuera del componente.
- 2defbe5 (ítem 9) PASS. 404 => 'none' (flag `notFound` por status 404); red, 5xx, timeout, imagen ilegible siguen 'failed' (t3674 añade caso 503 => failed). `photoFailureVisible` = photoReady && failed && avatarVersion !== null. t3674: el cambio de expectativa es justificado y el oráculo se fortalece (se añade caso 503); no se debilita.
- 0743734 PASS. `toBeDefined` => `toContain(marker)`; verify-oracles: 0 débiles.

## Punto 8 (alcance)
Ningún commit toca specs/**, src/generated/**, contratos, .claude/settings.json ni el WIP de Neo (grep del name-only vacío).

## Hallazgos
| ID | Sev | Archivo:línea | Detalle |
|---|---|---|---|
| H-1 | INFO | claude/log-keymaker.md, claude/registro-proceso-argos.md (68c84c0) | El commit del ítem 1 arrastró 66 y 80 líneas de bitácora de sesiones previas (12-11/12-12). Solo bitácora, sin código. |
| H-2 | INFO | CareOccurrences.tsx (CardEntryPhoto) | Para cuidadores con `photoApi` se emite igualmente un GET que el servidor responde 404; se descarta en silencio y no pinta nada. Coste: una petición extra por tarjeta DONE. No hay fuga ni cambio de permisos. |
| H-3 | BAJA | tests/unit/presentation/lote-13dic-item8-foto-tarjeta-023.spec.ts (3er it) | Oráculo débil: solo comprueba un comentario en el código del servidor (`toContain` de texto), no el comportamiento. La cobertura real de 404 para cuidadores la dan t3694 (integración) y cov23-ramas-foto-cuidador. No bloquea. |
| H-4 | INFO | trailers de los commits | Co-Authored-By indica Haiku 5.5; solo trazabilidad. |

## Gates (reales)
- tsc --noEmit: exit 0.
- verify-oracles: 1264 archivos, 0 débiles, CUMPLE.
- verify-traceability --feature 023: 201/201 (179/179 spec->tasks), pureza 0, CUMPLE.
- Specs (unit, uno a uno): item1 4; t1250-solicitudes-admin-009 11; t3580 13; item4 8; item5 7; t1033 22; t284-t291-controles 14; t3740 6; t2361-descripciones 7; t2021 25; t2032-invitaciones-enviadas 11; t2032-combobox 9; t2057 31; t3579-pantalla 13; t3579-google 4; t2465 15; t1617 20; t2361-country 18; auth-password 2; t3803 5; item8 3; t3696 18; care-action-photo-memoria 5; cov23-ramas-foto-cuidador 13; t3674-carne-render 15; t3674-carne-ficha 11; t3692 7; item9 3. Todos verdes, 0 fallos.
- Integración t3694-foto-cuidador-023.api: 19 passed.
- Nota: t2361-descripciones-017 dio 7 tests (no 14).
- Omitidos por ambigüedad de ruta (no ejecutados): tests/e2e/admin/t1250 y tests/integration/presentation/t284-t291-cliente.

## Foto para cuidadores
Coincide con contrato y código: lectura limitada a OWNER/CO_OWNER, cuidadores reciben 404 uniforme; la UI no pinta nada para ellos.
