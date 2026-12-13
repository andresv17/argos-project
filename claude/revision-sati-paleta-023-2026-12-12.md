# Acta Sati — revisión visual paleta commit 0f15c23 (worktree argos-wt-023) — 2026-12-12

Veredicto: **APROBADO** (1 observación BAJA opcional).

## 1. Sistema de diseño
- tailwind.config.ts:18-20: `primary` = FOREST `#1F3D36`; `cream` = `#EFE8D8`; `terracota` = `#C4552D`.
- Regla del propio config (líneas 16-17): terracota solo en acentos decorativos, títulos grandes, íconos grandes y anillo de foco; NUNCA en texto normal ni controles. `marker:text-terracota` → `marker:text-primary` (NovedadesPage.tsx:100) cumple. `text-white` → `text-cream` sobre `bg-primary` cumple «primario Bosque con texto Crema» (PasswordResetPage.tsx:162; NotificationEmailPreferences.tsx:127, :159).
- Los 4 cambios usan tokens existentes; sin hex sueltos.

## 2. Contraste (WCAG 2.1, calculado desde los hex del repo)
- Crema `#EFE8D8` sobre Bosque `#1F3D36`: **9,67:1** (AA texto normal 4,5; AAA 7). Antes blanco: 11,8:1; baja pero holgado. Aplica al botón de PasswordResetPage.tsx:162 (texto 16 px semibold) y a los glifos ✓ de los conmutadores.
- Marcador de lista Bosque sobre fondo claro: ≥ 11:1 (era terracota/blanco 4,48, por debajo de AA para texto; mejora).
- Observación BAJA (NotificationEmailPreferences.tsx:127/:159): estado bloqueado `bg-slate-500` con glifo crema = **3,9:1** (con blanco era 4,76). Es glifo aria-hidden decorativo; el significado lo da el texto «Sí/No» y aria-checked, y como gráfico pasa 3:1 (1.4.11). No bloquea. Opcional: `bg-slate-600` (crema 6,21:1) o dejar `text-white` solo en las variantes slate.

## 3. Restos del patrón `text-white` sobre `bg-primary`
Ninguno: `grep bg-primary` en src (tsx/ts) solo da puntos de no leído (NotificationCenter.tsx:124, admin/NotificationBell.tsx:68, sin texto), CalendarDialog.tsx:187 (ya `text-cream`) y los 3 sitios corregidos. Sin `marker:text-terracota` restante.
Fuera del patrón (informativo, no tocados): los botones primarios del producto usan `bg-midnight`/`bg-forest` + `text-white`, p. ej. NovedadesPage.tsx:34 y :54, PetForm.tsx:126, Field.tsx:306, AuthPages.tsx:218/:472, FinderContactForm.tsx:142, BackupPage.tsx:201/:329, SessionUnverifiedPage.tsx:49, CareLinkPublic.tsx:49, RegistroPanel.tsx:303, AdminProfileBadge.tsx:37 (bg-forest text-white), ProfilePanel.tsx:296, HouseholdsPage.tsx:821, SharedSummary.tsx:415. Si Neo extiende «texto Crema» a Midnight/Forest, es decisión de Neo (alcance mayor que 023); la regla literal se refiere a `bg-primary`.

## 4. Veredicto
APROBADO. Respeta tokens y regla Terracota, contraste AA con holgura (9,67:1). Pendiente opcional BAJA (estado bloqueado 3,9:1 en glifo decorativo); no justifica nueva ronda (CLAUDE.md §7.3).
