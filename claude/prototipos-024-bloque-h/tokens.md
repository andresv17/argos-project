# Tokens T4061 — superficies sin crema (Bloque H, #191 / #195)

Los hex nuevos solo se declaran en `tailwind.config.ts` (un solo lugar); aquí se fijan los valores. Contrastes medidos (WCAG 2.1, fórmula de luminancia relativa).

## Superficies
| Token (propuesto) | Valor | Reemplaza | Uso |
|---|---|---|---|
| `surface` (ya existe `surface-solid`) | #FFFFFF | `bg-cream`, `bg-admin-cream` interiores | panel, caja de confirmación, campo |
| `surface-sunken` | #F1F5F9 | `bg-cream` en cuadros internos (contraseña temporal, detalle) | cuadro interior sobre panel blanco |
| `surface-inset` | #F8FAFC | opcional, bloques de lectura | sin texto de control |
| Fondo de página `clay` #F4EFE8 / `admin-cream` #FAF9F6 | sin cambio | — | fuera del barrido (solo `min-h-screen`) |

## Bordes
| Token | Valor | Contraste | Uso |
|---|---|---|---|
| `border-control` (existe `border-strong` #64748B) | #64748B | 4.76:1 sobre blanco, 4.16:1 sobre clay (>= 3:1, 1.4.11) | campos y cajas de confirmación (2 px) |
| `border-panel` | #CBD5E1 | 1.48:1 (decorativo, no porta información) | paneles y cuadros inertes |

## Radio, foco, deshabilitado
- Radios: panel 1rem, caja/cuadro 0.75rem, campo 0.75rem, botón y chip pill. Sin escala nueva: reutiliza `rounded-2xl`/`rounded-xl`.
- Foco: `outline 3px #C4552D`, offset 2px. 4.48:1 sobre blanco, 4.28:1 sobre #F8FAFC, 3.92:1 sobre clay (>= 3:1). Terracota sigue prohibida en texto.
- Deshabilitado: fondo #F1F5F9, borde #94A3B8, texto #475569 (7.2:1; la norma exime el texto deshabilitado, pero se mantiene legible), `cursor-not-allowed`.
- Error: borde 2 px #B91C1C + icono + texto #B91C1C (6.47:1 sobre blanco). El color no habla solo.

## Texto
`text-primary` #14231F sobre blanco 16.28:1, sobre #F1F5F9 14.86:1; `text-muted` #475569 sobre blanco 7.58:1, sobre #F8FAFC 7.24:1.

## Aviso semántico (excepción consolidada)
| Token | Valor | Contraste |
|---|---|---|
| `aviso-bg` | #FFFBEB (= amber-50) | — |
| `aviso-border` | #B45309 (amber-700), 2 px | 4.84:1 contra su fondo, 5.02:1 contra blanco |
| `aviso-text` | #451A03 (amber-950) | 14.44:1 |
Siempre con icono triángulo + título en negrita; `role="status"` o `role="alert"` según urgencia.

## Mapa de migración del inventario (36 coincidencias)
- Fondos de página (7, sin cambio): EmergencyPublicPage:159, SharedPage:45, CareLinkPublic:29, LegalLayout:15, AdminPortal:113/227/347.
- Cuadros interiores (a `surface`/`surface-sunken` + `border-panel`/`border-control`): UsersPanel 419/539/579, RegistrationsPanel 235, GroupDeleteButton 50, SuggestionsPanel 180, SceneLimitsPanel 79, PromptParameterEditor 49, SoloArbitrationPanel 175, AdministratorsPanel 131/142/238, AboutPanel 272, PasswordAdminCreate 118, PasswordAdminList 18 (verificar: línea de botón), ShareLinks 118 (chip EXPIRED a neutro `chip`).
- Avisos ámbar (clase única `aviso`): CareLinksPanel 23/498, StatusBubble web y admin 60, BackupPage 136, EmergencyCard 124/149, PetForm 118, CarePanel 93/94, ChipRegisteredDialog 45, SoloArbitrationPanel 151, DisputesPanel 216 (chip amber-100 de fase NONE: a `chip` neutro).
