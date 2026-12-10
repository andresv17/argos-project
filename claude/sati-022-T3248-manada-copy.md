# T3248 [DESIGN] — Revisión del copy «Manada» (Bloque D, #151) — Sati, 2026-12-07

Método: app local real con Playwright en puertos aislados 3911/5911 (base SQLite temporal; sin producción ni Docker), dos cuentas (ana crea «Casa Ana» e invita a beto), Chromium a 320 y 1024 px. Más lectura de todos los usos de `HOUSEHOLD_PHRASE` en `src/`.
Evidencia: `claude/evidencia-sati-022-T3248/` (capturas `*-320.png` y `*-1024.png`, `textos.txt` con el texto visible de cada pantalla, `capturas.spec.ts` y config propios; no están en `tests/`).
Pantallas: Mascotas, Manadas (crear/ficha/miembros), Cuenta, Acerca de, Solicitudes (invitaciones), Notificaciones, Registro. 0 px de desborde horizontal en las 14 capturas guardadas. Lagunas: `beto-manadas-1024` y `registro-1024` no se capturaron (el test llegó al timeout al cerrarse el contexto); Registro y Acerca de no tienen copy de Manada (Acerca de solo muestra «Aún no hay información publicada»).

## A. Errores (deben corregirse) — concordancia
| # | Archivo | Texto actual | Propuesta |
|---|---|---|---|
| A1 | `src/presentation/web/schema-messages.ts:29` | `el ${HP.s} base` → «el Manada base» | `la ${HP.s} base` → «la Manada base» (la frase compone «Revisa la/el …»; ajustar a «la») |
| A2 | `src/presentation/web/household-limit.ts:13` | «Sal de **alguno** antes de crear **otro** o de aceptar una invitación.» (antecedente: manadas, femenino) | «Ya perteneces al máximo de manadas permitido. Sal de **alguna** antes de crear **otra** o de aceptar una invitación.» |
| A3 | `src/presentation/web/account-deletion-google.ts:24` | «…propietario de manadas con otros miembros… Transfiere la propiedad o **elimínalos**…» | «…o **elimínalas**…» |

Los tres tienen tests que afirman el literal; al corregir, actualizar esas aserciones (`t1550-aviso-tope-hogares-011`, `session-client`, spec de eliminar cuenta Google, mensajes de esquema).

## B. Decisiones de estilo (no son errores; recomendación mía)
| # | Dónde | Actual | Propuesta | Prioridad |
|---|---|---|---|---|
| B1 | `NotificationPreferences.tsx:38` | «Actividad de co-propietarios y Manada» (elíptico, lee como una persona) | «Actividad de co-propietarios y de la Manada» | Media (legibilidad a 320) |
| B2 | `SolicitudesPage.tsx:81` | «Una Manada es un hogar compartido… para unirte a **uno**» (concuerda con «hogar», pero se lee como si faltara «Manada») | «…para unirte a **una**» | Media |
| B3 | `TransferOwnership.tsx:43` | «Se retiró 1 asignación a manadas donde el nuevo dueño no es miembro» | «…de las manadas donde el nuevo dueño no es miembro» (la asignación se retira «de», no «a») | Baja |
| B4 | `HouseholdsPage.tsx:821` vs botón `:840` | título «Crear **una** Manada», botón «Crear Manada» | Dejar así (título con artículo fluye; el botón es el literal aprobado por Neo). Si se quiere unificar, título «Crear Manada» | Baja |
| B5 | Plurales posesivos: «tus Manadas» (ConsultBanner, BackupPage, selector «Tus Manadas») vs «propietario de manadas» (legal, borrado, admin) | Regla propuesta: mayúscula si es la entidad concreta del usuario o rótulo («tus Manadas», «Mis Manadas», «Manadas afectadas»); minúscula si es genérico («propietario de manadas», «el máximo de manadas»). El código ya la cumple; solo `TransferOwnership:43` («a manadas donde…») es del segundo tipo y está bien en minúscula. Sin cambios | Informativo |
| B6 | Barra de navegación | «Gestionar Manadas» + insignia «1 Manada» (a 320 cabe sin desborde, el rótulo no se corta) | Mantener | Informativo |
| B7 | `co-propietarios` en varios rótulos | La RAE prefiere «copropietarios»; fuera del alcance de este bloque | Backlog | INFO |

## C. CARE_ACCESS_TITLE — ratifico
«Cuidadores registrados en tu Manada» (`care-view.ts:98`, literal de Neo en T2819): **correcto**. M mayúscula porque es la entidad concreta con posesivo (igual que «tu Manada» en escena y avisos); género y número concuerdan. Matiz sin acción: el panel es por mascota y una persona puede tener varias Manadas, «tu» lo trata como singular; se acepta por ser texto de Neo. No hace falta cambiarlo; mantener el literal.

## D. Legibilidad 320/1024 (capturas)
- Títulos «Crear una Manada», «Invitaciones de Manada recibidas» envuelven en dos líneas sin romper palabras; a 1024 caben en una o dos. «Casa Ana» (nombre) es el único título que ocupa mucho, es dato del usuario.
- Frases cortas de estado («Sin Manada asignada», «1 Manada», «0 Manadas», «Te invitaron a una Manada.») leen bien y concuerdan en singular/plural y género.
- Sin hallazgos de contraste ni de objetivo táctil nuevos (no se cambió estilo; solo texto).

Sin cambios en `src/` ni `tests/`; sin commit.
