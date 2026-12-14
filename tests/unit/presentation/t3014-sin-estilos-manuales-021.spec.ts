/**
 * T3014 [TEST] (GH:#137; REQ-UXM21-005; precedente `no-unstable-default-api-prop`): impide mensajes con estilo manual fuera del catálogo `StatusBubble`.
 * Se cuentan, en el código (sin comentarios) de `src/presentation/**`/*.tsx, los `role="alert"`/`role="status"` y los fondos de mensaje `bg-(red|emerald|amber)-(50|100)`.
 * Un archivo fuera de la lista cerrada no puede tener ninguno; uno de la lista no puede superar su tope (la lista solo puede encogerse). Cada excepción tiene motivo.
 * Los topes parten del estado tras migrar las superficies inventariadas por /sati (T3015, T3016); lo demás queda listado con motivo (REQ-UXM21-003).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const WHY = {
  A: 'Región viva persistente (el contenedor monta siempre el role) o región sr-only: la burbuja no admite doble role ni contenedor vacío.',
  B: 'Validación inline de campo (aria-describedby), editor de parámetro o indicador de estado que no es una burbuja de mensaje.',
  C: 'Mensaje con acciones, foco programático (ref/tabIndex) o diálogo propio: requiere un contenedor que la burbuja cerrada no ofrece.',
  D: 'Superficie fuera del inventario de /sati (grep puntual, no exhaustivo): migración pendiente; nuevas superficies no se añaden a esta lista.',
  // 021-bis (#137, grupo D): tras migrar lo que encaja en las 4 variantes, esto queda con motivo y el catálogo NO se amplía.
  E: 'Estado de carga («Cargando…») o pastilla/estilo de contenido que no es un mensaje: el catálogo cerrado no tiene variante de carga ni de insignia y no se amplía.',
} as const;

const ALLOWED: Readonly<Record<string, { readonly max: number; readonly why: string }>> = {
  'admin/AboutPanel.tsx': { max: 7, why: WHY.C },
  'admin/AbsenceParameterEditor.tsx': { max: 4, why: WHY.B },
  'admin/AdminPortal.tsx': { max: 2, why: WHY.A },
  'admin/AdministratorsPanel.tsx': { max: 7, why: WHY.A },
  'admin/DisputesPanel.tsx': { max: 2, why: WHY.E },
  'admin/ParametersPanel.tsx': { max: 5, why: WHY.B },
  'admin/PromoPanel.tsx': { max: 4, why: WHY.B },
  'admin/PromoParameterEditors.tsx': { max: 3, why: WHY.B },
  'admin/RegistrationsPanel.tsx': { max: 3, why: WHY.A },
  'admin/SceneLimitsPanel.tsx': { max: 5, why: WHY.C },
  'admin/SceneParameterEditors.tsx': { max: 2, why: WHY.B },
  'admin/SessionExpiryNotice.tsx': { max: 2, why: WHY.A },
  'admin/SoloArbitrationPanel.tsx': { max: 4, why: WHY.C },
  'web/App.tsx': { max: 1, why: WHY.E },
  // 024 (T4010-T4014): region viva sr-only que anuncia solo el inicio y el fin de la cuenta atras de reenvio de verificacion; el numero visible no es live; no es una burbuja de mensaje.
  'web/components/AccountEmailVerification.tsx': { max: 1, why: WHY.A },
  'web/components/AccountPhone.tsx': { max: 2, why: WHY.B },
  'web/components/AvatarCropper.tsx': { max: 2, why: WHY.C },
  // 021 N (T3100): el encuadrador sustituye al recortador en el flujo; su unica region viva es la sr-only de estado (REQ-PRF21-007, NFR-021-007); la alerta de retirada reutiliza RemoveConfirm del recortador.
  'web/components/AvatarFramer.tsx': { max: 1, why: WHY.A },
  'web/components/CareLinkPublic.tsx': { max: 10, why: WHY.A },
  'web/components/CareLinksPanel.tsx': { max: 10, why: WHY.A },
  'web/components/CareOccurrences.tsx': { max: 5, why: WHY.A },
  'web/components/CarePanel.tsx': { max: 9, why: WHY.A },
  'web/components/ChipRegisteredDialog.tsx': { max: 3, why: WHY.C },
  'web/components/CoOwners.tsx': { max: 5, why: WHY.A },
  'web/components/CountrySelect.tsx': { max: 1, why: WHY.A },
  'web/components/EmergencyCard.tsx': { max: 9, why: WHY.C },
  'web/components/Field.tsx': { max: 1, why: WHY.B },
  'web/components/HouseholdAlbum.tsx': { max: 1, why: WHY.E },
  'web/components/HouseholdPhoto.tsx': { max: 2, why: WHY.A },
  'web/components/ImageLightbox.tsx': { max: 4, why: WHY.C },
  'web/components/InviteeCombobox.tsx': { max: 1, why: WHY.A },
  'web/components/MediaPanel.tsx': { max: 1, why: WHY.E },
  'web/components/NotificationCenter.tsx': { max: 3, why: WHY.A },
  'web/components/NotificationPreferences.tsx': { max: 3, why: WHY.A },
  'web/components/PasswordStrengthMeter.tsx': { max: 1, why: WHY.B },
  // 021 (T3056): el estado vacío destacado de «Mis mascotas» es un diseño propio aprobado por /sati (tarjeta forest/accent-soft con «+» lime), no una burbuja del catálogo.
  'web/components/PetCards.tsx': { max: 3, why: WHY.C },
  'web/components/PetDashboard.tsx': { max: 1, why: WHY.C },
  'web/components/PetForm.tsx': { max: 4, why: WHY.B },
  // 022 (T3223, #154): región viva sr-only de estado del selector de foto del alta (sati-022-T3221 §Accesibilidad); no es una burbuja de mensaje.
  'web/components/PetPhotoPicker.tsx': { max: 1, why: WHY.A },
  'web/components/PetSubsetSelector.tsx': { max: 1, why: WHY.A },
  'web/components/PetsRevocationConfirm.tsx': { max: 1, why: WHY.C },
  'web/components/PhotoAlbum.tsx': { max: 4, why: WHY.A },
  'web/components/RecordActions.tsx': { max: 1, why: WHY.C },
  'web/components/SceneBlock.tsx': { max: 1, why: WHY.A },
  'web/components/SceneConsent.tsx': { max: 1, why: WHY.C },
  'web/components/SentInvitations.tsx': { max: 3, why: WHY.A },
  'web/components/ShareLinks.tsx': { max: 4, why: WHY.C },
  'web/components/SharedSummary.tsx': { max: 1, why: WHY.E },
  'web/components/TipiPetsSelector.tsx': { max: 3, why: WHY.A },
  'web/components/UploadList.tsx': { max: 2, why: WHY.A },
  'web/pages/AboutPage.tsx': { max: 1, why: WHY.E },
  'web/pages/AccountPage.tsx': { max: 2, why: WHY.E },
  // 023 (T3518, prototipo T3511): region viva sr-only que anuncia «Se pidio la fecha de nacimiento» al marcar 18+ (el foco no se mueve solo); no es una burbuja de mensaje.
  'web/pages/AuthPages.tsx': { max: 1, why: WHY.A },
  'web/pages/AlbumPage.tsx': { max: 1, why: WHY.E },
  'web/pages/BackupPage.tsx': { max: 4, why: WHY.C },
  'web/pages/EmergencyPublicPage.tsx': { max: 2, why: WHY.C },
  'web/pages/HouseholdsPage.tsx': { max: 8, why: WHY.C },
  'web/pages/SessionUnverifiedPage.tsx': { max: 1, why: WHY.A },
  'web/pages/SharedPage.tsx': { max: 1, why: WHY.E },
  'web/pages/SolicitudesPage.tsx': { max: 3, why: WHY.A },
  'web/pages/SummaryPreviewPage.tsx': { max: 1, why: WHY.E },
};

const ROOT = 'src/presentation';
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : full.endsWith('.tsx') ? [full] : [];
  });
const MANUAL = /role="(?:alert|status)"|role: '(?:alert|status)'|bg-(?:red|emerald|amber)-(?:50|100)\b/g;
const countOf = (file: string): number => (readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').match(MANUAL) ?? []).length;
const measured = walk(ROOT)
  .filter((f) => !f.endsWith('/StatusBubble.tsx'))
  .map((f) => [f.slice(ROOT.length + 1), countOf(f)] as const)
  .filter(([, n]) => n > 0);

describe('t3014 sin estilos manuales de mensaje fuera del catálogo [REQ-UXM21-005]', () => {
  it('ningún archivo nuevo declara role alert/status ni fondos de mensaje manuales', () => {
    expect(measured.filter(([f]) => ALLOWED[f] === undefined).map(([f, n]) => `${f}: ${n}`)).toEqual([]);
  });
  it('ningún archivo de la lista de excepciones supera su tope (la lista solo puede encogerse)', () => {
    expect(measured.filter(([f, n]) => (ALLOWED[f]?.max ?? 0) < n).map(([f, n]) => `${f}: ${n} > ${ALLOWED[f]?.max ?? 0}`)).toEqual([]);
  });
  it('toda excepción apunta a un archivo que existe, tiene tope positivo y motivo', () => {
    const existing = new Set(walk(ROOT).map((f) => f.slice(ROOT.length + 1)));
    for (const [file, { max, why }] of Object.entries(ALLOWED)) {
      expect(existing.has(file), file).toBe(true);
      expect(max, file).toBeGreaterThan(0);
      expect(why.length, file).toBeGreaterThan(20);
    }
  });
  it('las superficies migradas usan el catálogo (la lista de migradas no puede perder uso)', () => {
    const using = walk(ROOT).filter((f) => /<StatusBubble\b/.test(readFileSync(f, 'utf8')));
    expect(using.length).toBeGreaterThanOrEqual(20);
    for (const f of ['web/components/Field.tsx', 'web/components/ShareLinks.tsx', 'web/pages/AccountPage.tsx', 'admin/RegistrationsPanel.tsx', 'admin/DisputesPanel.tsx', 'web/components/EmergencyAllergies.tsx', 'web/components/MediaPanel.tsx', 'web/components/SceneConsent.tsx', 'web/components/SceneBlock.tsx', 'web/pages/AboutPage.tsx', 'web/pages/AccountStatusPage.tsx', 'web/pages/AlbumPage.tsx', 'web/pages/AppShell.tsx', 'web/pages/AuthPages.tsx', 'web/pages/SharedPage.tsx', 'web/pages/SummaryPreviewPage.tsx']) expect(using.map((u) => u.slice(ROOT.length + 1)), f).toContain(f);
  });
});
