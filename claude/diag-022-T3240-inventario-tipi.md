# T3240 — Inventario clasificado de «Tipi» (Bloque D, #151)

Método: `grep -rlw "Tipis\?"` sobre `src/` (sin `generated/`) y `tests/`, más un recorrido AST (literales de cadena, plantillas y texto JSX) para separar texto visible de comentarios e identificadores.

## Conteos (coherentes con F-22-06: 85 / 128)
| Ámbito | Archivos | Nota |
|---|---|---|
| `src/` (palabra «Tipi» exacta, sin `generated/`) | 81 (89 con «Tipis») | F-22-06 contaba 85; la diferencia es de criterio de palabra (plural, `.css`, `.sql`) |
| `tests/` («Tipi») | 118 (128 con «Tipis») | F-22-06: 128, igual con plural |

## Clasificación en `src/` (literales visibles; 160 literales con «Tipi»)
| Módulo | Funcional (hogar, se reemplaza) | Marca (lista blanca, se conserva) |
|---|---|---|
| web (`presentation/web`) | ~103 (pestañas, formularios, enlaces compartidos, escena, cuidado, solicitudes, avisos, notificaciones en pantalla) | privacidad, términos, `scene-notice` (proveedor/IA), `pet-tips`, `emergency-texts`, `AccountStatusPage`, `AboutPage`, `LegalLayout`, `PublicStatsBlock`, `brand.ts`, `AccountPage`, `ChooseUsernamePage` |
| admin (`presentation/admin`) | 1 (`RESET_HINT`: «a los Tipis compartidos») | `brand.ts`, `promo-view`, `PromoPanel` (nombre del producto, QR) |
| servidor (domain/application/infrastructure) | 1 texto visible: `NOTIFICATION_DELETED_ACTOR_LABEL` = «Un miembro de tu Tipi» | `emergency-texts.ts` (marca, «Tipi no verifica…») |
| Resto en servidor | solo comentarios y cabeceras SQL (no son texto de usuario; no se tocan las migraciones) | |

## No se tocan (lista blanca de marca)
- `BRAND_NAME = 'Tipi'` (web y admin), `font-family: 'Tipi Display'` (css), el logo, `aria-label` de la marca, «Acerca de Tipi», «Volver a Tipi», textos legales cuando «Tipi» es el producto/operador, «Tipi no verifica…», «Código QR de Tipi».
- Contratos LOCKED (`openapi`, `schemas`, `errors`) y `src/generated/`: conservan «Tipi» en descripciones.
- Modelo `households`, rutas, tablas y migraciones.

## Identificadores (no son texto visible)
`TipiPetsSelector`, `TipiInvitationRows`, `TipiInvitationsNotice`, `petTipis`, `setPetTipis`, `tipi-pets.ts`, `tipiSelectorOptions`, ids de pestaña `tipi`: no se renombran en este bloque (sin riesgo de contrato; el barrido de SC-022-005 mira solo literales de texto).

## Reglas aplicadas (D22-04, EDGE-022-012)
Entidad concreta y rótulos: «Manada» (mayúscula); plural genérico en prosa: «manadas». Concordancia en femenino mediante frases completas (`una Manada`, `esta Manada`, `de la Manada`, `a la Manada`, `ninguna Manada`, `Manada compartida`).

## Lotes de tests
`tests/` con literales funcionales: unit/presentation (68), e2e (~35, visual, notificaciones-016, pulido-017), integration (11), security (2), unit raíz (11).
