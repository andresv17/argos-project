# Inventario T4060 (fondos crema, #191) — 2026-12-14
Comando: grep -rnE "bg-cream|bg-pastel-cream|bg-admin-cream|bg-amber-50" src (36 coincidencias). Para volcar a specs/.../research.md §R-UXS24 (lo escribe /architect; keymaker no toca specs/**).

Fondos de pagina (fuera del barrido): EmergencyPublicPage:159, SharedPage:45, CareLinkPublic:29, LegalLayout:15 (min-h-screen), AdminPortal:113,227,347.
Cuadros interiores (a migrar): UsersPanel 419,539,579; RegistrationsPanel 235; GroupDeleteButton 50; SuggestionsPanel 180; SceneLimitsPanel 79; PromptParameterEditor 49; SoloArbitrationPanel 175; AdministratorsPanel 131,142,238; AboutPanel 272; PasswordAdminCreate 118; PasswordAdminList 18; DisputesPanel 216; ShareLinks 118 (chip EXPIRED).
Avisos ambar (bg-amber-50, sentido semantico de advertencia; decidir con /sati): CareLinksPanel 23,498; StatusBubble (web y admin) 60; BackupPage 136; EmergencyCard 124,149; PetForm 118; CarePanel 93,94; ChipRegisteredDialog 45; SoloArbitrationPanel 151.

Salida completa:
```
src/presentation/web/components/PetForm.tsx:118:    <div role="alert" className="grid gap-2 rounded-2xl border border-amber-700 bg-amber-50 p-4 text-amber-950">
src/presentation/web/components/LegalLayout.tsx:15:    <div lang="es" className="min-h-screen bg-cream px-4 py-8 sm:px-6 sm:py-10">
src/presentation/web/components/ChipRegisteredDialog.tsx:45:    <div role="alertdialog" aria-modal="false" aria-labelledby="chip-registered-title" aria-describedby="chip-registered-desc" className="ro
src/presentation/web/components/CareLinkPublic.tsx:29:    <div lang="es" className="min-h-screen bg-admin-cream text-slate-900">
src/presentation/web/components/CareLinksPanel.tsx:23:const WARNING_BOX = 'grid gap-2 rounded-xl border border-amber-700 bg-amber-50 p-3 text-sm text-amber-900';
src/presentation/web/components/CareLinksPanel.tsx:498:      <div id={`care-links-count-${petId}`} role="status" aria-live="polite"><p className={`text-sm ${full ? 'rounded-xl border border-amber-700 
src/presentation/web/components/StatusBubble.tsx:60:    box: 'border-amber-700 bg-amber-50 text-[#713F12]',
src/presentation/web/components/ShareLinks.tsx:118:  EXPIRED: 'bg-pastel-cream text-amber-800',
src/presentation/web/components/CarePanel.tsx:93:      <p className={`text-sm ${warn ? 'rounded-xl border border-amber-700 bg-amber-50 px-3 py-2 font-semibold text-amber-900' : 'text-slate-800'}`}>{qu
src/presentation/web/components/CarePanel.tsx:94:      {quota.historyWarning === null ? null : <p className="rounded-xl border border-amber-700 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-9
src/presentation/web/components/EmergencyCard.tsx:124:        <div role="status" className="rounded-2xl border border-amber-700 bg-amber-50 px-4 py-3 text-sm text-amber-900">
src/presentation/web/components/EmergencyCard.tsx:149:        <div role="status" className="grid gap-2 rounded-2xl border border-amber-700 bg-amber-50 px-4 py-3 text-sm text-amber-900">
src/presentation/web/pages/EmergencyPublicPage.tsx:159:    <div lang="es" className="min-h-screen bg-admin-cream">
src/presentation/web/pages/BackupPage.tsx:136:    <label className="flex min-h-12 items-start gap-3 rounded-2xl border border-amber-700 bg-amber-50 p-4 text-sm font-semibold text-amber-950">
src/presentation/web/pages/SharedPage.tsx:45:    <div lang="es" className="min-h-screen bg-admin-cream">
src/presentation/admin/UsersPanel.tsx:419:    <div role="group" aria-labelledby={`${id}-t`} className="mt-3 min-w-0 rounded-2xl border border-slate-300 bg-cream p-4">
src/presentation/admin/UsersPanel.tsx:539:                <p className="mt-2 break-all rounded-xl bg-cream p-3 font-mono text-lg font-semibold text-text-primary" data-testid="temporary-password">
src/presentation/admin/UsersPanel.tsx:579:                  <div className="mt-3 rounded-xl bg-cream p-3">
src/presentation/admin/PromptParameterEditor.tsx:49:        <p id={`${id}-warning`} className="rounded-lg border border-slate-300 bg-cream p-2 text-sm text-text-primary">
src/presentation/admin/RegistrationsPanel.tsx:235:                    <div ref={confirmRef} role="group" tabIndex={-1} aria-labelledby={`confirm-${index}`} className="mt-3 rounded-2xl border border-sl
src/presentation/admin/SuggestionsPanel.tsx:180:    <div data-testid="suggestion-detail" className="mt-3 grid min-w-0 gap-4 rounded-xl border border-slate-300 bg-cream p-4">
src/presentation/admin/PasswordAdminList.tsx:18:const DANGER_OUTLINE = `inline-flex min-h-12 min-w-12 w-full items-center justify-center rounded-full border border-danger bg-white px-5 text-sm font-se
src/presentation/admin/GroupDeleteButton.tsx:50:        <div ref={confirmRef} role="group" tabIndex={-1} aria-labelledby={`group-delete-${groupId}`} onKeyDown={(e) => e.key === 'Escape' && !busy && se
src/presentation/admin/SceneLimitsPanel.tsx:79:      className={`grid gap-2 rounded-lg border border-slate-400 bg-cream p-3 ${FOCUS_RING}`}
src/presentation/admin/AboutPanel.tsx:272:                className={`grid min-h-40 min-w-0 gap-3 rounded-xl border border-slate-300 bg-admin-cream p-4 text-base leading-relaxed [overflow-wrap:anywher
src/presentation/admin/AdminPortal.tsx:113:    <div className="flex min-h-screen flex-col items-center justify-center bg-admin-cream px-4">
src/presentation/admin/AdminPortal.tsx:227:    <div className="min-h-screen bg-admin-cream">
src/presentation/admin/AdminPortal.tsx:347:      {view === 'checking' ? <main aria-busy="true" className="min-h-screen bg-admin-cream" /> : null}
src/presentation/admin/SoloArbitrationPanel.tsx:151:          <p className="rounded-lg border border-amber-500 bg-amber-50 px-3 py-2 text-sm text-text-primary">
src/presentation/admin/SoloArbitrationPanel.tsx:175:    <section aria-labelledby="solo-title" data-testid="solo-panel" className="mt-4 scroll-mt-24 rounded-2xl border border-slate-300 bg-cream p-5">
src/presentation/admin/DisputesPanel.tsx:216:              <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${item.decisionPhase === 'NONE' ? 'border-amber-100 bg-ambe
src/presentation/admin/AdministratorsPanel.tsx:131:      <div className="mt-5 rounded-2xl bg-admin-cream p-4">
src/presentation/admin/AdministratorsPanel.tsx:142:        className="mt-6 grid gap-4 rounded-2xl border border-hairline bg-admin-cream p-5"
src/presentation/admin/AdministratorsPanel.tsx:238:                    <div ref={props.confirmRef} role="group" tabIndex={-1} aria-labelledby={`adm-confirm-${row.delegateId}`} className={`mt-3 rounded
src/presentation/admin/StatusBubble.tsx:60:    box: 'border-amber-700 bg-amber-50 text-[#713F12]',
src/presentation/admin/PasswordAdminCreate.tsx:118:    <section aria-labelledby="al-title" className="mt-6 grid gap-4 rounded-2xl border border-hairline bg-admin-cream p-5">
```
