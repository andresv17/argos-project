/**
 * Ficha de la mascota activa (REQ-PET-003, blueprint §4.3 a §4.7): hero, tarjeta oliva de alertas, edad y peso, y
 * barra principal de 5 secciones (`tablist` WAI-ARIA; «Registro» aloja los módulos clínicos en `RegistroPanel`, Feature 014). Renderiza solo los datos del `PetDashboardView`; los formularios, la edición y
 * la eliminación aparecen únicamente si la matriz `permissions` de la API los permite (REQ-UI2-006, REQ-RBAC-001).
 * Regla D2: el `open` del bloque de alta es estado local, fijado una sola vez al mostrar el módulo por primera vez
 * (abierto si no hay registros) y que solo cambia el usuario; guardar nunca lo cierra.
 *
 * @implements REQ-FAL7-003, REQ-FAL7-007, REQ-PAN7-001, REQ-PAN7-002, REQ-PAN7-003, REQ-PES7-001, REQ-PES7-002, REQ-PES7-003, REQ-UI-002, REQ-UI-003, REQ-UI-004, REQ-UI-007, REQ-UI2-003, REQ-UI2-006, REQ-BOR-001, REQ-BOR-002, REQ-BOR-003, STATE-ALERT-001, REQ-CLI5-001, SC-005-010, REQ-REG14-001, REQ-REG14-005, EDGE-014-001, REQ-MAS19-001, REQ-MAS19-002, EDGE-019-001, INV-020-002, REQ-QRF20-001, REQ-QRF20-004, REQ-RSP20-005, REQ-UXM20-008
 */
import { HelpCard } from './HelpCard.tsx';
import { HELP_RECORD } from '../help-copy.ts';
import { useEffect, useLayoutEffect, useReducer, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { BUTTON_SIZE, Button } from './Field.tsx';
import { HeroBackdrop } from './HeroBackdrop.tsx';
import { Icon } from './icons.tsx';
import { ShareSoonTip } from './ShareSoonTip.tsx';
import { OwnerBadge } from './OwnerBadge.tsx';
import { lightboxAlt, lightboxTriggerLabel } from '../image-lightbox.ts';
import { ImageLightbox } from './ImageLightbox.tsx';
import { AvatarExternalLink, PetAvatar } from './PetAvatar.tsx';
import { RecordActions } from './RecordActions.tsx';
import { RING, RegistroPanel, type ActionsFor } from './RegistroPanel.tsx';
import { planTabScroll } from '../tab-scroll.ts';
import type { ConsultPolicy } from '../consult-policy.ts';
import { MULTI_OWNER_LINK_TEXT, MULTI_OWNER_NOTICE_TEXT } from '../co-ownership-gating.ts';
import type { FormBody } from '../validation.ts';
import type { RecordModule } from '../records.ts';
import { resolveActive, SECTION_LABEL, visibleSections, type ActiveTab, type PetSection, type RecordSubTab, type SectionFlags } from '../pet-sections.ts';
import { avatarFocusOf, avatarImagePath, avatarVersionOf, canSeeAlerts, deceasedBadgeText, formatAge, livedText, formatIsoDateEs, formatKg, heroStatusBadge, isDeceased, isDeleteConfirmed, isReadOnly, nextFocusIndex, SEX_LABEL, SPECIES_LABEL, type PetDashboardView } from '../view-model.ts';

/** `useLayoutEffect` solo en el navegador (el render a HTML de las pruebas no lo admite sin aviso). */
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export type { ActiveTab } from '../pet-sections.ts';

export function DeletePetDialog({ petName, onConfirm, onCancel }: {
  readonly petName: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}): JSX.Element {
  const [typed, setTyped] = useState('');
  return (
    <div role="alertdialog" aria-modal="false" aria-labelledby="delete-pet-title" aria-describedby="delete-pet-desc" className="rounded-2xl border-2 border-danger bg-red-50 p-4">
      <h3 id="delete-pet-title" className="font-semibold text-red-900">
        Eliminar a {petName}
      </h3>
      <p id="delete-pet-desc" className="text-sm text-red-900">
        Se eliminarán la mascota y todos sus registros. No se puede deshacer; exporta un respaldo antes. Escribe el nombre para confirmar.
      </p>
      <label className="mt-2 flex flex-col gap-1 text-sm font-semibold text-slate-900">
        Nombre de la mascota
        <input value={typed} onChange={(e) => setTyped(e.target.value)} className="min-h-12 rounded-xl border border-border-strong bg-white px-3 py-3" />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="danger" disabled={!isDeleteConfirmed(typed, petName)} onClick={onConfirm}>
          Eliminar definitivamente
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

function AlertIcon({ kind }: { readonly kind: 'overdue' | 'soon' | 'ok' }): JSX.Element {
  const paths = {
    overdue: <path d="M12 4 3 20h18L12 4Zm0 6v5m0 3v.01" />,
    soon: <path d="M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />,
    ok: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  } as const;
  const tone = { overdue: 'text-danger', soon: 'stroke-terracota', ok: 'text-emerald-700' } as const; // paleta Superdesign: color solo en el icono
  return (
    <svg aria-hidden="true" className={tone[kind]} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {paths[kind]}
    </svg>
  );
}

/** Tarjeta oliva (decisión D3, `D7-03`): «Estado de vacunación» con el recuento completo de `alertsSummary`; sin acciones (REQ-PAN7-001). */
function AlertsCard({ dashboard }: { readonly dashboard: PetDashboardView }): JSX.Element {
  const summary = dashboard.alertsSummary;
  const deceased = isDeceased(dashboard.profile); // M2 (REQ-FAL7-004): la tarjeta sigue visible pero sin recuento.
  return (
    <section aria-labelledby="alerts-title" className="col-span-2 grid content-start gap-2 rounded-panel border border-hairline bg-white p-card text-text-primary shadow-glass lg:col-span-5 lg:row-span-2">
      <h3 id="alerts-title" className="font-display text-lg tracking-tight text-midnight">
        Estado de vacunación
      </h3>
      {deceased ? <p className="text-2xl font-bold text-midnight">Sin alertas (fallecida)</p> : <p className="text-2xl font-bold tabular-nums text-midnight">{`${summary.totalActiveAlerts} alertas activas`}</p>}
      {deceased ? null : (
      <ul className="grid gap-1 text-sm">
        <li className="flex items-center gap-2">
          <AlertIcon kind="overdue" />
          <span className="tabular-nums">{`${summary.overdueCount} vencidas`}</span>
        </li>
        <li className="flex items-center gap-2">
          <AlertIcon kind="soon" />
          <span className="tabular-nums">{`${summary.dueSoonCount} próximas`}</span>
        </li>
        <li className="flex items-center gap-2">
          <AlertIcon kind="ok" />
          <span className="tabular-nums">{`${summary.upToDateCount} al día`}</span>
        </li>
      </ul>
      )}
      {!deceased && summary.totalActiveAlerts === 0 ? <p className="text-sm">Todo al día</p> : null}
    </section>
  );
}

const STAT_CARD = 'rounded-panel border border-white bg-white p-card shadow-glass';

const HERO_BUTTON = `inline-flex ${BUTTON_SIZE.sm} items-center gap-2 rounded-2xl font-bold shadow-xl transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-midnight`;

export function PetDashboard({ dashboard, activeTab, onTabChange, onAddRecord, onEditRecord, onDeleteRecord, onEdit, onDelete, onTransfer, locationLabel, multiOwner = false, editSlot, deleteSlot, transferSlot, mediaSlot, assistantSlot, albumSlot, qrSlot, emergencyCardOn, shareSlot, ownersSlot, careSlot, consult, allergiesSlot, cardSlot }: {
  readonly dashboard: PetDashboardView;
  readonly activeTab: ActiveTab;
  readonly onTabChange: (tab: ActiveTab) => void;
  readonly onAddRecord: (module: RecordModule, body: FormBody) => Promise<void>;
  /** Edición de un registro vigente (REQ-BOR-003); sin ella la ficha no ofrece «Editar» en los registros. */
  readonly onEditRecord?: (module: RecordModule, recordId: string, body: FormBody, revision: number) => Promise<void>;
  /** Borrado físico de un registro vigente (REQ-BOR-001); sin ella la ficha no ofrece «Eliminar» en los registros. */
  readonly onDeleteRecord?: (module: RecordModule, recordId: string) => Promise<void>;
  readonly onEdit: () => void;
  readonly onDelete: () => void;
  /** REQ-OWN-001: abre el panel de transferencia; el botón solo existe si lo pasa la página y `transferPetOwnership` es cierto. */
  readonly onTransfer?: () => void;
  /** A1 (019, feedback de Neo): nombres de los Tipis (hogares) donde está la mascota, separados por coma; la ficha los muestra junto a «Perfil activo». Vacío o ausente: no se dibuja la ubicación. */
  readonly locationLabel?: string;
  /** H-K1 (opción A): con más de un propietario ACTIVE no se ofrecen «Eliminar» ni «Transferir»; en su lugar un enlace a la pestaña «Propietarios». El servidor conserva el 409. */
  readonly multiOwner?: boolean;
  /** Modo EDIT: formulario que sustituye al hero y al bento mientras dura. */
  readonly editSlot?: ReactNode;
  /** Modo DELETE: diálogo en línea bajo el hero. */
  readonly deleteSlot?: ReactNode;
  /** Modo TRANSFER: panel en línea bajo el hero. */
  readonly transferSlot?: ReactNode;
  /** Panel de archivos clínicos (T581); no se muestra mientras se edita el perfil. */
  readonly mediaSlot?: ReactNode;
  /** 022 (T3270, REQ-IAD22-001): pestaña «Asistente» tras «Historial / archivos»; ausente = sin pestaña. */
  readonly assistantSlot?: ReactNode;
  /** REQ-PET11-002: álbum de fotos de la mascota (`PhotoAlbum`); la página lo pasa a quien puede leer la mascota. Sin él no hay pestaña «Álbum». */
  readonly albumSlot?: ReactNode;
  /** REQ-PET11-001: panel de enlaces para el veterinario (`ShareLinksPanel`); la página lo pasa solo al propietario o administrador de la mascota. Sin él no hay pestaña «Compartir». */
  readonly shareSlot?: ReactNode;
  /** REQ-OWN12-002: panel «Propietarios» (`OwnersPanel`); la página lo pasa solo a quien es propietario de la mascota. Sin él no hay pestaña «Propietarios». */
  readonly ownersSlot?: ReactNode;
  /** 020 (T2753, REQ-QRF20-004): el QR de emergencia está encendido (solo lo conoce el titular; `undefined`/`false` = «Perfil activo»). */
  readonly emergencyCardOn?: boolean | undefined;
  /** 020 (T2751, REQ-QRF20-001): panel de la ficha QR de emergencia; pestaña «QR» tras «Álbum». Sin él no hay pestaña. */
  readonly qrSlot?: ReactNode;
  /** REQ-CAR12-005 / T1656: panel «Modo cuidador»; la página lo pasa al titular y al rol CAREGIVER de la mascota. Sin él no hay pestaña «Modo cuidador». */
  readonly careSlot?: ReactNode;
  /** 014, Bloque D (`[GH:#94]`): resultado de `consultPolicy` en el contexto Tipi. Sin él la ficha es la de «Mis mascotas», sin cambios. Con él: sin barra de secciones (solo «Registro»), sin acciones de perfil y sin las ranuras retiradas. */
  readonly consult?: ConsultPolicy | undefined;
  /** 014, Bloque D: bloque «Alergias críticas» entre la cabecera y el Registro; solo se dibuja en modo consulta. */
  readonly allergiesSlot?: ReactNode;
  /** 023 (T3673, `[GH:#103]`): pestaña «Carné» (`?tab=carne`, tras «QR»); la página lo pasa solo a quien puede ver la ficha fuera del modo consulta. */
  readonly cardSlot?: ReactNode;
}): JSX.Element {
  const { profile, permissions } = dashboard;
  const statusBadge = heroStatusBadge({ lifeStatus: profile.lifeStatus, emergencyCardOn });
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const frozenOpen = useRef<Partial<Record<RecordModule, boolean>>>({});
  const lastSub = useRef<RecordSubTab>('weights');
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  // `[GH:#12]`: «Historial / archivos» solo existe fuera de la edición y con `mediaSlot`; lo no visible cae a Registro / Peso.
  // La política de «Mis mascotas» (`showProfileActions: true`) deja la ficha idéntica a la de siempre; solo la del contexto Tipi activa el modo consulta.
  const consulting = consult !== undefined && !consult.showProfileActions;
  const flags: SectionFlags = {
    showHistory: mediaSlot !== undefined,
    showAssistant: assistantSlot !== undefined,
    showAlbum: !consulting && albumSlot !== undefined,
    showShare: !consulting && shareSlot !== undefined,
    showQr: !consulting && qrSlot !== undefined,
    showCard: !consulting && cardSlot !== undefined,
    showOwners: !consulting && ownersSlot !== undefined,
    showCare: !consulting && careSlot !== undefined,
    editing: editSlot !== undefined,
  };
  const showOwners = !flags.editing && flags.showOwners;
  const sections = visibleSections(flags);
  const { section: activeSection, sub: activeSub } = resolveActive(activeTab, flags);
  useEffect(() => {
    if (activeSection === 'registro') lastSub.current = activeSub;
  }, [activeSection, activeSub]);
  // WCAG 2.4.3 / 4.1.3: «Ir a propietarios» cambia de pestaña y mueve el foco al encabezado del panel (tabIndex=-1), que anuncia el cambio.
  const focusOwnersPending = useRef(false);
  const petTitleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!focusOwnersPending.current || activeSection !== 'owners') return;
    focusOwnersPending.current = false;
    document.getElementById('owners-title')?.focus();
  }, [activeSection]);
  // T2814 (REQ-CLI20-003, AD-20-18): mientras haya contenido debajo, cambiar de pestaña no mueve la página. Solo el panel (nunca la barra de pestañas ni la
  // tarjeta, que son filas de una rejilla y se estirarían) reserva como `padding-bottom` EXACTAMENTE la diferencia que falta para que la página siga cubriendo
  // `scrollY + alto de ventana`; si la página nueva ya alcanza, no se añade altura. El scroll previo se lee de un oyente (el navegador recorta el scroll al
  // reducirse la página) y, si aun así se movió, se repone dentro del mismo efecto de layout (antes de pintar: sin destello).
  const panelRef = useRef<HTMLDivElement>(null);
  const lastScrollY = useRef(0);
  /** Altura que la página debe cubrir tras el último cambio de pestaña (`scrollY + alto de ventana`); `null` = sin compensación vigente. */
  const wantedHeight = useRef<number | null>(null);
  /** Cantidad de padding-bottom que la compensación tiene puesta ahora (para medir la altura natural sin ella). */
  const appliedPad = useRef(0);
  const settlePad = (): void => {
    const panel = panelRef.current;
    if (panel === null) return;
    const natural = document.documentElement.scrollHeight - appliedPad.current;
    const wanted = wantedHeight.current;
    const pad = wanted === null ? 0 : Math.max(0, Math.ceil(wanted - natural));
    if (pad === appliedPad.current) return;
    appliedPad.current = pad;
    panel.style.paddingBottom = pad === 0 ? '' : `${pad}px`;
  };
  useEffect(() => {
    lastScrollY.current = window.scrollY;
    const onScroll = (): void => {
      lastScrollY.current = window.scrollY;
      // El usuario movió la página: la compensación deja de aplicar (nunca se arrastra a una visita posterior); el padding se retira si el contenido ya cubre la ventana.
      if (window.scrollY + window.innerHeight > document.documentElement.scrollHeight - appliedPad.current) return;
      wantedHeight.current = null;
      settlePad();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    // El panel puede crecer tras el cambio (p. ej. carga asíncrona de «Propietarios»): el padding se recalcula con la altura real, y baja a 0 si ya no hace falta.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => settlePad());
    if (observer !== null && panelRef.current !== null) for (const child of Array.from(panelRef.current.children)) observer.observe(child);
    return () => {
      window.removeEventListener('scroll', onScroll);
      observer?.disconnect();
    };
  }, [activeTab]);
  const lastTab = useRef(activeTab);
  useBrowserLayoutEffect(() => {
    const panel = panelRef.current;
    if (panel === null) return;
    panel.style.paddingBottom = '';
    appliedPad.current = 0;
    wantedHeight.current = null;
    const changed = lastTab.current !== activeTab;
    lastTab.current = activeTab;
    if (!changed) return;
    const doc = document.documentElement;
    const wanted = lastScrollY.current + window.innerHeight;
    const plan = planTabScroll({ previousScrollY: lastScrollY.current, currentScrollY: window.scrollY, previousHeight: wanted, naturalHeight: doc.scrollHeight });
    if (plan.minHeight !== null) {
      wantedHeight.current = wanted;
      appliedPad.current = Math.ceil(wanted - doc.scrollHeight);
      panel.style.paddingBottom = `${wanted - doc.scrollHeight}px`; // espaciador AL FINAL del panel (no min-height: en una rejilla estiraria las filas y abriria huecos entre título y contenido)
    }
    if (Math.abs(window.scrollY - lastScrollY.current) > 0.5) window.scrollTo(0, lastScrollY.current);
  }, [activeTab]);
  const tabIdOf = (section: PetSection): ActiveTab => (section === 'registro' ? lastSub.current : section);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const next = nextFocusIndex(event.key, index, sections.length);
    if (next === null) return;
    event.preventDefault();
    tabRefs.current[next]?.focus();
    const section = sections[next];
    if (section !== undefined) onTabChange(tabIdOf(section));
  };
  const readOnly = isReadOnly(permissions);
  const heroPhotoPath = avatarImagePath(profile.id, avatarVersionOf(profile));
  const recordActions: ActionsFor | undefined =
    consulting && consult.readOnlyRegistro || (onEditRecord === undefined && onDeleteRecord === undefined)
      ? undefined
      : (module, record, options) => (
          <RecordActions
            key={(record as { id: string }).id}
            module={module}
            record={record as Readonly<Record<string, unknown>>}
            species={profile.species}
            permissions={permissions}
            {...(onEditRecord === undefined ? {} : { onEdit: onEditRecord })}
            {...(onDeleteRecord === undefined || options?.editOnly === true ? {} : { onDelete: onDeleteRecord })}
          />
        );

  return (
    <article {...(editSlot === undefined ? { 'aria-labelledby': 'pet-title' } : {})} data-pet-id={profile.id} className="grid min-w-0 grid-cols-1 gap-4">
      {editSlot ?? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-12">
            <section aria-label="Perfil de la mascota" data-testid="pet-hero" className="relative isolate col-span-2 flex min-h-[20rem] min-w-0 flex-col justify-end overflow-hidden rounded-hero bg-hero-gradient p-card shadow-hero md:min-h-[28rem] md:p-12 lg:col-span-12">
              {heroPhotoPath === null ? null : <HeroBackdrop src={heroPhotoPath} />}
              <div aria-hidden="true" className="absolute inset-0 -z-10 bg-midnight/40" />
              <div className="flex min-w-0 flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
                <div className="flex min-w-0 flex-col gap-5 sm:flex-row sm:items-center sm:gap-8">
                  <div className="shrink-0">
                    <PetAvatar name={profile.name} petId={profile.id} avatarVersion={avatarVersionOf(profile)} avatarFocus={avatarFocusOf(profile)} colorToken={dashboard.owner.colorToken} size="hero" shape="square"
                      wrapImage={({ imagePath, image }) => (
                        <ImageLightbox
                          idPrefix="pet-avatar-lightbox"
                          title={lightboxAlt('PET_PROFILE', { name: profile.name })}
                          alt={lightboxAlt('PET_PROFILE', { name: profile.name })}
                          src={imagePath}
                          fallbackRef={petTitleRef}
                          renderTrigger={({ ref, open }) => (
                            <button type="button" ref={ref} aria-label={lightboxTriggerLabel('PET_PROFILE', { name: profile.name })} onClick={open} className="inline-flex h-full w-full rounded-[2rem] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-terracota">
                              {image}
                            </button>
                          )}
                        />
                      )}
                    />
                    <AvatarExternalLink avatarUrl={profile.avatarUrl} />
                  </div>
                  <div className="grid min-w-0 gap-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span data-testid="pet-hero-status" className={`rounded-full px-3 py-0.5 text-xs font-black tracking-wide ${statusBadge === 'En memoria' ? 'bg-white/20 text-white' : statusBadge === 'Emergencia activa' ? 'bg-danger text-white' : 'bg-lime text-forest'}`}>{statusBadge}</span>
                      {locationLabel === undefined || locationLabel === '' ? null : (
                        <span data-testid="pet-hero-location" className="flex items-center gap-1 text-sm font-medium text-white/80">
                          <Icon name="map-pin" className="h-4 w-4 text-lime" />
                          {locationLabel}
                        </span>
                      )}
                    </div>
                    <h2 id="pet-title" ref={petTitleRef} tabIndex={-1} className="break-words [overflow-wrap:anywhere] font-display tracking-tighter text-pet-title text-white focus:outline-none">
                      {profile.name}
                    </h2>
                    <p className="text-lg font-medium text-white/80 md:text-xl">
                      {SPECIES_LABEL[profile.species]} · {profile.breed} · {SEX_LABEL[profile.sex]} · nació {formatIsoDateEs(profile.birthDate)}
                    </p>
                    <div className="w-fit rounded-full bg-white px-3 py-1">
                      <OwnerBadge owner={dashboard.owner} readOnly={readOnly} />
                    </div>
                    {deceasedBadgeText(profile) === null ? null : (
                      <p className="w-fit rounded-xl border border-slate-500 bg-slate-100 px-3 py-1 text-sm font-bold text-slate-900">{deceasedBadgeText(profile)}</p>
                    )}
                  </div>
                </div>
                {consulting ? null : permissions.editPetBasics || permissions.deletePet || (permissions.transferPetOwnership && onTransfer !== undefined) ? (
                  <div className="flex flex-wrap items-center gap-2 md:max-w-sm md:justify-end">
                    {permissions.editPetBasics ? (
                      <button type="button" onClick={onEdit} className={`${HERO_BUTTON} border border-white/20 bg-midnight text-white hover:bg-forest`}>
                        <Icon name="edit" className="h-4 w-4" />
                        Editar
                      </button>
                    ) : null}
                    <ShareSoonTip />
                    {!multiOwner && permissions.transferPetOwnership && onTransfer !== undefined ? (
                      <button type="button" onClick={onTransfer} className={`${HERO_BUTTON} border border-white/20 bg-white/10 text-white backdrop-blur-md hover:bg-white/20`}>
                        Transferir propiedad
                      </button>
                    ) : null}
                    {!multiOwner && permissions.deletePet ? (
                      <button type="button" onClick={onDelete} className={`${HERO_BUTTON} bg-danger text-white hover:bg-red-800`}>
                        Eliminar
                      </button>
                    ) : null}
                    {multiOwner && (permissions.deletePet || permissions.transferPetOwnership) ? (
                      <>
                        {showOwners ? (
                          <button type="button" onClick={() => { focusOwnersPending.current = true; onTabChange('owners'); }} className={`${HERO_BUTTON} border border-white/20 bg-midnight text-white hover:bg-forest`}>
                            {MULTI_OWNER_LINK_TEXT}
                          </button>
                        ) : null}
                        <p className="w-full min-w-0 text-sm text-white/80" data-testid="multi-owner-notice">
                          {MULTI_OWNER_NOTICE_TEXT}
                          {showOwners ? null : ` ${MULTI_OWNER_LINK_TEXT}`}
                        </p>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>
              {profile.biography == null || profile.biography === '' ? null : (
                // REQ-BIO8-002 (#21): texto plano (React lo escapa; nunca HTML), visible para quien puede ver la mascota. A ancho completo de la tarjeta (H-T1183-S4) y con corte en cualquier punto
                // para palabras o URL sin espacios (H-T1183-S1, WCAG 1.4.10). Sobre el hero oscuro el texto es blanco.
                <p data-pet-biography className="mt-6 min-w-0 max-w-prose text-base text-white/90 [overflow-wrap:anywhere]">
                  {profile.biography}
                </p>
              )}
            </section>
            {canSeeAlerts(dashboard.myRole) ? <AlertsCard dashboard={dashboard} /> : null /* T2721 (INV-020-002): sin READ_ALERTS se oculta el bloque */}
            <section aria-label="Edad" className={`${STAT_CARD} col-span-1 lg:col-span-3`}>
              <p className="text-sm text-text-muted">Edad</p>
              <p className="text-2xl font-bold tabular-nums">{livedText(profile, dashboard.computedAge) ?? formatAge(dashboard.computedAge)}</p>
            </section>
            <section aria-label="Último peso" className={`${STAT_CARD} col-span-1 lg:col-span-4`}>
              <p className="text-sm text-text-muted">Último peso</p>
              <p className="text-2xl font-bold tabular-nums">{formatKg(latestWeight(dashboard))}</p>
            </section>
          </div>
          {deleteSlot}
          {transferSlot}
        </>
      )}
      <div className={consulting ? 'grid min-w-0 gap-4' : 'grid min-w-0 gap-4 rounded-panel border border-white bg-white p-4 shadow-sm'}>
      {consulting ? null : (
      <div role="tablist" aria-label="Secciones de la ficha" className="flex flex-wrap gap-1 rounded-[2rem] bg-midnight/5 p-1">
        {sections.map((section, index) => {
          const selected = section === activeSection;
          const id = section === 'registro' ? 'section' : 'module';
          return (
            <button
              key={section}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={`${id}-tab-${section}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${id}-panel-${section}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onTabChange(tabIdOf(section))}
              onKeyDown={(e) => onKeyDown(e, index)}
              className={`relative min-h-12 max-w-full whitespace-nowrap rounded-full px-4 text-sm sm:px-6 ${RING} ${
                selected ? 'bg-forest font-semibold text-lime' : 'font-medium text-midnight/70 transition hover:bg-white'
              }`}
            >
              {SECTION_LABEL[section]}
            </button>
          );
        })}
      </div>
      )}
      {consulting ? allergiesSlot : null}
      <div ref={panelRef} className="grid min-w-0" style={{ overflowAnchor: 'none' }}>
      {consulting ? (
        <section aria-labelledby="registro-title" className="grid min-w-0 gap-3">
          <h3 id="registro-title" className="text-lg font-semibold">
            Registro
          </h3>
          <RegistroPanel
            dashboard={dashboard}
            sub={activeSub}
            flags={flags}
            onSubChange={onTabChange}
            onAddRecord={onAddRecord}
            recordActions={recordActions}
            mediaSlot={mediaSlot}
            assistantSlot={assistantSlot}
            frozenOpen={frozenOpen}
            rerender={rerender}
            readOnly={consult?.readOnlyRegistro === true}
          />
        </section>
      ) : activeSection === 'registro' ? (
        <section id="section-panel-registro" role="tabpanel" aria-labelledby="section-tab-registro" tabIndex={0} className={`grid min-w-0 gap-3 rounded-2xl ${RING}`}>
          <HelpCard idPrefix="registro" {...HELP_RECORD} />
          <RegistroPanel
            dashboard={dashboard}
            sub={activeSub}
            flags={flags}
            onSubChange={onTabChange}
            onAddRecord={onAddRecord}
            recordActions={recordActions}
            mediaSlot={mediaSlot}
            assistantSlot={assistantSlot}
            frozenOpen={frozenOpen}
            rerender={rerender}
          />
        </section>
      ) : (
        <section id={`module-panel-${activeSection}`} role="tabpanel" aria-labelledby={`module-tab-${activeSection}`} tabIndex={0} className={`grid min-w-0 gap-3 rounded-2xl ${RING}`}>
          {activeSection === 'share' ? shareSlot : activeSection === 'owners' ? ownersSlot : activeSection === 'care' ? careSlot : activeSection === 'qr' ? qrSlot : activeSection === 'card' ? cardSlot : albumSlot}
        </section>
      )}
      </div>
      </div>
    </article>
  );
}

/** Peso más reciente de la ficha: la API ordena la evolución con el más reciente primero (INV-SORT-001). */
function latestWeight(dashboard: PetDashboardView): number | null {
  return dashboard.weights[0]?.record.weightKg ?? null;
}
