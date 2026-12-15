/**
 * Gestión de hogares: crear, invitar por `username`, ver miembros con su estado, aceptar o rechazar
 * invitaciones (con contador de pendientes), retirar miembros o cancelar invitaciones, abandonar y eliminar.
 * Las acciones visibles dependen de `myRole` de la API; la API aplica INV-HOUSE-002.
 *
 * @implements REQ-MPT17-005, REQ-UI-006, REQ-UI-007, REQ-UI-004, REQ-UI2-005, REQ-HOUSE2-001, REQ-HOUSE2-002, ERR-HOUSE-OWNER-CANNOT-LEAVE, REQ-HOG11-001, REQ-HOG11-002, REQ-HOG11-005, REQ-HOG11-004, INV-HOG11-001, SC-011-053, SC-011-054, SC-011-055, SC-011-056, EDGE-011-008, EDGE-011-016, REQ-TIP13-003, REQ-TIP13-005
 *
 * Feature 011 (#64, D11-05 = A): página única con la lista de hogares y el detalle del hogar elegido con pestañas internas Resumen, Miembros, Mascotas, Compartir, Álbum
 * y Escena. Reutiliza los componentes y endpoints existentes (sin ruta nueva, D11-06 = A). 012 (T1702, D12-19): «Compartir» ofrece «Todas» o «Solo algunas» (subconjunto).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, FormError, SelectField, TextField } from '../components/Field.tsx';
import { InviteeCombobox } from '../components/InviteeCombobox.tsx';
import { SentInvitations, sentHouseholdInvitationsSource } from '../components/SentInvitations.tsx';
import { INVITEE_NEUTRAL_INVITE_NOTICE } from '../invitee-search.ts';
import { INVITE_EMAIL_INVALID_MESSAGE, householdInviteBody, isEmailTarget, isValidInviteEmail } from '../invite-target.ts';
import { searchHouseholdInvitees } from '../invitee-search-adapters.ts';
import { AssistantHerdPanel } from '../components/AssistantHerdPanel.tsx';
import { HomeScene } from '../components/HomeScene.tsx';
import { BackLink } from '../components/BackNav.tsx';
import { Icon } from '../components/icons.tsx';
import { GLASS_CARD, HERO_BUBBLE, HERO_TITLE, PortalHero, SECTION_LABEL } from '../components/PortalHero.tsx';
import { HouseholdCarePanel } from '../components/HouseholdCarePanel.tsx';
import { PetsRevocationConfirm } from '../components/PetsRevocationConfirm.tsx';
import { ShareLinksPanel } from '../components/ShareLinks.tsx';
import { createCoOwnershipApi } from '../co-ownership-api.ts';
import { guardPetsRevocation, roleChangeCanRevokePetsLinks } from '../pets-link-notice.ts';
import { createShareApi } from '../share-api.ts';
import { eligibleSharePets, loadCoOwnedPetIds } from '../share-eligible-pets.ts';
import { ApiProblem, CSRF_PARAMS, catalogProblem, problemMessage, unwrap } from '../api.ts';
import { HouseholdAlbum } from '../components/HouseholdAlbum.tsx';
import { TipiPetsSelector } from '../components/TipiPetsSelector.tsx';
import { PETS_NOT_ASSIGNED_NOTE, PETS_NOT_CREATED_NOTE, PETS_REQUEST_CAP, assignedSuffix, createHouseholdBody, petsStateOnReload, toggleSelected, type HouseholdPetsState } from '../tipi-pets.ts';
import { useSession } from '../session.tsx';
import { roleHelpText } from '../role-help.ts';
import { ownerSceneVisible } from '../scene-view.ts';
import { useContractForm } from '../use-contract-form.ts';
import type { FieldErrors } from '../validation.ts';
import { usePendingRequests } from './AppShell.tsx';
import { useUrlTabState } from '../use-url-tab-state.ts';
import { HOUSEHOLD_LIMIT_NOTICE, householdLimitReached } from '../household-limit.ts';
import {
  TIPIS_TAB_LABEL,
  alertsLine,
  alertTone,
  canSeeAlerts,
  canChangeRole,
  canDeleteHousehold,
  canTransferHousehold,
  deceasedBadgeText,
  formatIsoDateEs,
  householdAlertsText,
  HOUSEHOLD_ROLE_LABEL,
  invitationsLabel,
  membersByRoleText,
  MEMBER_ACTION_LABEL,
  MEMBERSHIP_LABEL,
  memberActions,
  nextFocusIndex,
  ownerBadge,
  petAgeWeightLine,
  petInitials,
  petIdentityLine,
  petsBySpeciesText,
  orderHouseholds,
  ownedPetCards,
  type PetCardView,
  type HouseholdView,
  type HouseholdRole,
  type MemberAction,
  type Schemas,
} from '../view-model.ts';
import { StatusBubble } from '../components/StatusBubble.tsx';
import { ListSkeleton, SlowLoadNotice } from '../components/LoadingStates.tsx';
import { sessionCache, swrRead } from '../swr-cache.ts';
import { showListSkeleton } from '../pets-load.ts';
import { HOUSEHOLD_PHRASE as HP } from '../terms.ts';

type InvitationView = Schemas['InvitationView'];

const ASSIGNABLE_ROLES: readonly HouseholdRole[] = ['ADMIN', 'CAREGIVER', 'READER'];

const messageOf = (error: unknown): string => problemMessage(error instanceof ApiProblem ? error.problem : catalogProblem('ERR-INTERNAL-UNEXPECTED'));

/** Aviso previo a transferir el hogar: el anterior propietario conserva ADMIN (INV-HOUSE2-001). */
export function transferHouseholdText(view: HouseholdView, targetUserId: string): string {
  const target = view.members.find((m) => m.membership.userId === targetUserId)?.membership.displayName ?? 'el miembro elegido';
  return `¿Transferir la propiedad ${HP.del} ${view.household.name} a ${target}? Conservarás el rol de Administrador.`;
}

/** Aviso de invitaciones de Tipi pendientes (016, T2213): las tarjetas viven en `/solicitudes#tipi`; sin invitaciones no pinta nada (sin UI muerta) y no añade región live. @implements REQ-SOL16-003 */
export function TipiInvitationsNotice({ count }: { readonly count: number }): JSX.Element | null {
  if (count === 0) return null;
  return (
    <div className={`${GLASS_CARD} relative min-w-0 overflow-hidden rounded-panel p-card sm:p-8`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 className={SECTION_LABEL}>Invitaciones de {HP.s}</h2>
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-orange-800">
          <Icon name="inbox" className="h-6 w-6" />
        </span>
      </div>
      <div className="grid min-w-0 gap-1 rounded-2xl border border-white/80 bg-white/60 px-4 py-3 text-sm text-midnight transition hover:border-forest/20">
        <p className="min-w-0 break-words">{`Tienes ${invitationsLabel(count)} de ${HP.s}.`}</p>
        <Link to="/solicitudes#tipi" className="inline-flex min-h-12 items-center font-semibold text-forest underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">
          Ver invitaciones
        </Link>
      </div>
    </div>
  );
}

export function HouseholdCard({ view, myUserId, onMemberAction, onDelete, inviteForm, sentInvitations = null, onChangeRole, onTransferOwnership, sceneSlot }: {
  readonly view: HouseholdView;
  readonly myUserId: string;
  readonly onMemberAction: (userId: string, action: MemberAction) => void;
  readonly onDelete: () => void;
  readonly inviteForm: JSX.Element | null;
  /** 017 (T2334, REQ-MPT17-005): «Invitaciones enviadas» (propietario y ADMIN); su `h4` lo pone la propia lista. */
  readonly sentInvitations?: JSX.Element | null;
  /** REQ-HOUSE2-002 CHANGE_ROLE: si falta, no se ofrece el selector. */
  readonly onChangeRole?: (userId: string, role: HouseholdRole) => void;
  /** REQ-HOUSE2-002 TRANSFER_OWNERSHIP: si falta, no se ofrece el botón. */
  readonly onTransferOwnership?: (userId: string) => void;
  /** Escena del hogar (feature 006, D6-04 = A): va en el encabezado de la tarjeta, antes de los miembros. */
  readonly sceneSlot?: JSX.Element;
}): JSX.Element {
  const titleId = `household-${view.household.id}-title`;
  const activeCount = view.members.filter((m) => m.membership.status === 'ACTIVE').length;
  return (
    <section aria-labelledby={titleId} data-household-id={view.household.id} className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id={titleId} className="flex flex-wrap items-center gap-3">
          <span className="sr-only">{view.household.name} </span>
          <span className="rounded-lg bg-forest/10 px-3 py-1 text-[10px] font-semibold tracking-widest text-forest">
            tu rol: {HOUSEHOLD_ROLE_LABEL[view.myRole]}
            {view.isHouseholdOwner ? ' (Propietario)' : ''}
          </span>
          <span className="text-xs tracking-tight text-midnight/70">{activeCount === 1 ? '1 miembro activo' : `${activeCount} miembros activos`}</span>
        </h3>
        {canDeleteHousehold(view) ? (
          <span className="relative inline-flex">
            <button
              type="button"
              onClick={onDelete}
              title={`Eliminar ${HP.s}`}
              className="peer h-12 w-12 rounded-2xl bg-red-50 text-[0px] text-red-700 shadow-sm transition-all hover:bg-red-700 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
            >Eliminar {HP.s}</button>
            <Icon name="trash" className="pointer-events-none absolute inset-0 m-auto h-5 w-5 text-red-700 peer-hover:text-white" />
          </span>
        ) : null}
      </div>
      {sceneSlot ?? null}
      <section aria-labelledby={`${titleId}-miembros`} className="grid gap-3">
        <h4 id={`${titleId}-miembros`} className={`px-2 ${SECTION_LABEL}`}>
          {`Miembros actuales (${activeCount})`}
        </h4>
        <ul aria-label={`Miembros de ${view.household.name}`} className="grid gap-3">
          {view.members.map((member) => {
            const badge = ownerBadge({ userId: member.membership.userId, displayName: member.membership.displayName, colorToken: member.colorToken ?? null });
            return (
              <li key={member.membership.membershipId} className="grid min-w-0 gap-2 rounded-2xl border border-white bg-white/60 p-5 shadow-sm transition hover:bg-admin-meadow sm:grid-cols-[minmax(12rem,1fr)_auto] sm:items-start">
                <span className="flex min-w-0 items-start gap-3 sm:col-start-1 sm:row-start-1">
                  <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-forest text-sm font-semibold text-lime shadow-sm">
                    {petInitials(member.membership.displayName)}
                  </span>
                  <span className="grid min-w-0 gap-1.5">
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                      {badge.style === null ? (
                        <span className="min-w-0 [overflow-wrap:anywhere] font-semibold">{member.membership.displayName}</span>
                      ) : (
                        <span className="min-w-0 [overflow-wrap:anywhere] rounded-full px-2 py-0.5 text-xs font-semibold" style={badge.style}>
                          {member.membership.displayName}
                        </span>
                      )}
                      <span className="text-sm text-text-muted">@{member.membership.username}</span>
                    </span>
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <span data-member-role={member.membership.role} className="rounded-md bg-midnight px-2 py-0.5 text-[10px] font-semibold tracking-widest text-white">
                        {HOUSEHOLD_ROLE_LABEL[member.membership.role]}
                      </span>
                      <span data-membership-status={member.membership.status} className="rounded-md border border-forest/20 bg-accent px-2 py-0.5 text-[10px] font-semibold tracking-widest text-forest">
                        {MEMBERSHIP_LABEL[member.membership.status]}
                      </span>
                      {member.membership.isHouseholdOwner ? <span className="text-xs font-semibold text-slate-800">Propietario</span> : null}
                    </span>
                  </span>
                </span>
                {roleHelpText(member.membership.role) === null ? null : (
                  // REQ-ROL8-001 (#25): frase de lo que el rol puede y no puede hacer, asociada al rol y al selector por aria-describedby.
                  <p id={`member-${member.membership.membershipId}-role-help`} data-role-help={member.membership.role} className="text-sm text-text-muted sm:col-span-2 sm:row-start-2">
                    {roleHelpText(member.membership.role)}
                  </p>
                )}
                <span className="grid gap-2 sm:col-start-2 sm:row-start-1 sm:flex sm:flex-wrap sm:items-start sm:justify-end">
                  {onChangeRole !== undefined && canChangeRole(view, member, myUserId) ? (
                    <label className="flex flex-col gap-1 text-sm text-slate-800 sm:flex-row sm:items-center">
                      <span className="min-w-0 [overflow-wrap:anywhere]">Rol de {member.membership.displayName}</span>
                      <select
                        aria-label={`Rol de ${member.membership.displayName}`}
                        {...(roleHelpText(member.membership.role) === null ? {} : { 'aria-describedby': `member-${member.membership.membershipId}-role-help` })}
                        value={member.membership.role}
                        onChange={(e) => onChangeRole(member.membership.userId, e.target.value as HouseholdRole)}
                        className="min-h-12 w-full rounded-xl border-none bg-white px-4 text-xs font-semibold text-midnight ring-1 ring-midnight/10 sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota"
                      >
                        {ASSIGNABLE_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {HOUSEHOLD_ROLE_LABEL[role]}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  {onTransferOwnership !== undefined && canTransferHousehold(view, member, myUserId) ? (
                    <Button variant="secondary" onClick={() => onTransferOwnership(member.membership.userId)}>
                      Transferir propiedad
                    </Button>
                  ) : null}
                  {memberActions(view, member, myUserId).map((action) => (
                    <Button key={action} variant={action === 'LEAVE' ? 'secondary' : 'danger'} onClick={() => onMemberAction(member.membership.userId, action)}>
                      {MEMBER_ACTION_LABEL[action]}
                    </Button>
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      {sentInvitations === null ? null : <div className="border-t border-midnight/5 pt-8">{sentInvitations}</div>}
      {inviteForm === null ? null : (
        <section aria-labelledby={`${titleId}-invitar`} className="mt-4 grid gap-3 border-t border-midnight/5 pt-8">
          <h4 id={`${titleId}-invitar`} className={`px-2 ${SECTION_LABEL}`}>
            Invitar a una persona
          </h4>
          {inviteForm}
        </section>
      )}
    </section>
  );
}

/** Selector «Rol al unirse» con la frase de ayuda del rol elegido asociada por `aria-describedby` (REQ-ROL8-001, #25); el Administrador no tiene frase aprobada (D8-13). */
export function RoleOnJoinSelect({ householdId, value, onChange, errors }: {
  readonly householdId: string;
  readonly value: string;
  readonly onChange: (name: string, value: string) => void;
  readonly errors: FieldErrors;
}): JSX.Element {
  const help = roleHelpText(value as HouseholdRole);
  return (
    <SelectField
      id={`invite-${householdId}-roleOnJoin`}
      label="Rol al unirse"
      name="roleOnJoin"
      value={value}
      options={[
        { value: 'ADMIN', label: 'Administrador' },
        { value: 'CAREGIVER', label: 'Cuidador' },
        { value: 'READER', label: 'Lector' },
      ]}
      onChange={onChange}
      errors={errors}
      {...(help === null ? {} : { help: <span data-role-help={value}>{help}</span> })}
    />
  );
}

/** «Invitaciones enviadas» del Tipi: el propietario y los ADMIN la leen y cancelan (H-C2; el servidor decide con `canCancel`). La fuente va memoizada. */
export function HouseholdSentInvitations({ householdId, refreshKey = 0 }: { readonly householdId: string; readonly refreshKey?: number }): JSX.Element {
  const sentSource = useMemo(() => sentHouseholdInvitationsSource(createCoOwnershipApi(), householdId), [householdId]);
  return <SentInvitations id={`sent-${householdId}`} source={sentSource} refreshKey={refreshKey} />;
}

function InviteForm({ householdId, onInvited, onSent }: { readonly householdId: string; readonly onInvited: () => Promise<void>; readonly onSent: () => void }): JSX.Element {
  const { api } = useSession();
  // Props memoizadas: la búsqueda del combobox (hasta 5 sugerencias en el Tipi) no se recrea en cada render.
  const search = useMemo(() => searchHouseholdInvitees(api, householdId), [api, householdId]);
  const [notice, setNotice] = useState('');
  const form = useContractForm({
    schema: 'InviteMemberInput',
    // T2816 (REQ-CLI20-004): un destino con «@» es un correo; se valida su forma aquí y el cuerpo se arma como `{ email, role }`.
    validateOverride: (body) => (isEmailTarget(String(body['username'] ?? '')) ? (isValidInviteEmail(String(body['username']).trim()) ? {} : { username: INVITE_EMAIL_INVALID_MESSAGE }) : null),
    // [FIX B-1] roleOnJoin es obligatorio en InviteMemberInput; sin él la API responde 422 (ui_blueprint §3.4). Valor inicial READER.
    initial: { username: '', roleOnJoin: 'READER' },
    resetOnSuccess: true,
    send: async (body) => {
      await unwrap(api.POST('/households/{householdId}/invitations', { params: { ...CSRF_PARAMS, path: { householdId } }, body: householdInviteBody(String(body['username'] ?? '').trim(), String(body['roleOnJoin'] ?? 'READER')) as unknown as Schemas['InviteMemberInput'] }));
      setNotice(INVITEE_NEUTRAL_INVITE_NOTICE); // mensaje neutro tras el 202 (EDGE-015-057): no confirma que la cuenta exista
      onSent();
      await onInvited();
    },
  });
  return (
    <form noValidate aria-label="Invitar miembro" onSubmit={(e) => void form.onSubmit(e)} className="grid gap-4 md:grid-cols-12 md:items-start">
      <div className="md:col-span-6">
        <InviteeCombobox id={`invite-${householdId}`} search={search} label="Invitar por usuario o correo" name="username" value={form.values.username ?? ''} onChange={(name, value) => { setNotice(''); form.onChange(name, value); }} errors={form.errors} />
      </div>
      <div className="md:col-span-4">
        <RoleOnJoinSelect householdId={householdId} value={form.values.roleOnJoin ?? 'READER'} onChange={form.onChange} errors={form.errors} />
      </div>
      <div className="md:col-span-2 md:mt-7">
        <Button type="submit" disabled={form.busy}>
          Invitar
        </Button>
      </div>
      <div className="md:col-span-12">
        <FormError errors={form.errors} message={form.message} />
      </div>
      <p role="status" aria-live="polite" className="text-sm text-slate-800 md:col-span-12">
        {notice}
      </p>
    </form>
  );
}

/** REQ-HOG11-008: el servidor ya entrega la tarjeta completa en `GET /households/{id}/pets`; la fila declara los campos que usa. */
type PetRow = Pick<PetCardView, 'profile' | 'computedAge' | 'latestWeightKg' | 'alertsSummary' | 'myRole'>;

export const HOUSEHOLD_TABS = [
  { key: 'resumen', label: 'Resumen' },
  { key: 'miembros', label: 'Miembros' },
  { key: 'mascotas', label: 'Mascotas' },
  { key: 'compartir', label: 'Compartir con veterinario' },
  { key: 'cuidador', label: 'Modo cuidador' },
  { key: 'album', label: 'Álbum' },
  { key: 'escena', label: 'Escena' },
  { key: 'asistente', label: 'Asistente IA' },
] as const;
export type HouseholdTabKey = (typeof HOUSEHOLD_TABS)[number]['key'];
/** Pestaña inicial: «Miembros» conserva lo que la pantalla de hogares ya mostraba primero (REQ-HOG11-002); el orden de las pestañas sigue la spec. */
const DEFAULT_TAB: HouseholdTabKey = 'miembros';
/** Lista cerrada de `?tab=` de Tipis (acta sati T2320 §2.2): sin `sub` y sin filtro por rol en cliente (el servidor autoriza el contenido). */
const HOUSEHOLD_ALLOWANCE = { tabs: HOUSEHOLD_TABS.map((t) => t.key), subs: [] as readonly string[] };

const tabId = (householdId: string, key: string): string => `household-${householdId}-tab-${key}`;
const panelId = (householdId: string): string => `household-${householdId}-panel`;

/** Pestañas internas del detalle del hogar (TECHDEBT-011-ALB-TAB320: la barra se parte en filas en vez de hacer scroll interno, así ninguna pestaña —«Álbum»— queda recortada a 320 px): `tablist` WAI-ARIA con foco itinerante (flechas, Inicio, Fin) y activación automática, como `ContextSelector`. */
export function HouseholdTabs({ householdId, active, onSelect }: { readonly householdId: string; readonly active: HouseholdTabKey; readonly onSelect: (key: HouseholdTabKey) => void }): JSX.Element {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const next = nextFocusIndex(event.key, index, HOUSEHOLD_TABS.length);
    if (next === null) return;
    event.preventDefault();
    refs.current[next]?.focus();
    const tab = HOUSEHOLD_TABS[next];
    if (tab !== undefined) onSelect(tab.key);
  };
  return (
    <div role="tablist" aria-label={`Secciones ${HP.del}`} className="mb-5 flex flex-wrap gap-0.5 rounded-[2rem] bg-midnight/5 p-1">
      {HOUSEHOLD_TABS.map((tab, index) => {
        const selected = tab.key === active;
        return (
          <button
            key={tab.key}
            ref={(el) => {
              refs.current[index] = el;
            }}
            id={tabId(householdId, tab.key)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId(householdId)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(tab.key)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className={`min-h-12 max-w-full shrink-0 whitespace-nowrap rounded-full px-2.5 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 focus-visible:ring-offset-white lg:px-2 xl:px-3 ${
              selected ? 'bg-forest font-semibold text-lime' : 'font-medium text-midnight/70 hover:bg-white'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Mascotas asignadas al hogar (endpoint existente de 004/005); `null` mientras carga por primera vez. Una recarga (`reloadKey`) del MISMO Tipi conserva la lista previa (017, MEDIA-1 de T2333):
 * pasar por `null` desmontaba el panel «Asignar mis mascotas» y perdia el foco y el mensaje de exito. Al cambiar de Tipi si se vuelve a `null` (no se muestran mascotas ajenas).
 */
function useHouseholdPets(householdId: string, reloadKey = 0): { readonly pets: readonly PetRow[] | null; readonly failed: boolean } {
  const { api } = useSession();
  const [state, setState] = useState<HouseholdPetsState<PetRow>>({ householdId, pets: null, failed: false });
  useEffect(() => {
    let alive = true;
    setState((cur) => petsStateOnReload(cur, householdId));
    unwrap(api.GET('/households/{householdId}/pets', { params: { path: { householdId }, query: {} } }))
      .then((result) => {
        if (alive) setState({ householdId, pets: result.pets, failed: false });
      })
      .catch(() => {
        if (alive) setState({ householdId, pets: [], failed: true });
      });
    return () => {
      alive = false;
    };
  }, [api, householdId, reloadKey]);
  return state.householdId === householdId ? { pets: state.pets, failed: state.failed } : { pets: null, failed: false };
}

const PET_TONE_CLASS = { DANGER: 'bg-red-100 text-red-900', WARNING: 'bg-amber-100 text-amber-900', NEUTRAL: 'bg-slate-100 text-slate-800' } as const;
const PANEL = 'grid min-w-0 gap-3 rounded-block border border-white bg-white/60 p-5 shadow-sm';

/** «Mis mascotas» propias para los selectores de 017: se leen una vez; `null` mientras cargan y `failed` si la lectura falla (no bloquea nada). */
function useOwnedPets(): { readonly pets: readonly PetCardView[] | null; readonly failed: boolean } {
  const { api, user } = useSession();
  const [pets, setPets] = useState<readonly PetCardView[] | null>(null);
  const [failed, setFailed] = useState(false);
  const userId = user?.id ?? null;
  useEffect(() => {
    let alive = true;
    // 021 (T3026, REQ-PER21-001/003): mismo recurso (`/pets?`) y misma forma que las tarjetas de «Mis mascotas»: al venir de Mascotas se pinta al instante y se revalida.
    void swrRead<PetCardView[]>({
      cache: sessionCache,
      userId,
      resource: '/pets?',
      fetcher: async () => ownedPetCards(await unwrap(api.GET('/pets', { params: { query: {} } }))),
      onData: (cards) => {
        if (alive) setPets(cards);
      },
    }).then((result) => {
      if (alive && !result.ok) setFailed(true);
    });
    return () => {
      alive = false;
    };
  }, [api, userId]);
  return { pets, failed };
}

/** `PUT /households/{id}/pet-assignments` (017, `assignPetsToHousehold`): el cliente tipado de 002 aun no conoce esta ruta, asi que la ruta y el cuerpo se declaran aqui. */
function putPetAssignments(api: ReturnType<typeof useSession>['api'], householdId: string, petIds: readonly string[]): Promise<unknown> {
  const put = api.PUT as unknown as (path: string, init: unknown) => Promise<Parameters<typeof unwrap>[0] extends Promise<infer R> ? R : never>;
  return unwrap(put('/households/{householdId}/pet-assignments', { params: { ...CSRF_PARAMS, path: { householdId } }, body: { petIds: [...petIds] } }) as never);
}

/**
 * Panel «Asignar mis mascotas» de la pestaña Mascotas (017, T2333; acta /sati §3.5): solo AÑADE mis mascotas aun no asignadas al Tipi, todo o nada. Tras el exito la lista se recarga y el foco queda
 * en el encabezado del panel; el fallo conserva lo marcado y dice que no se asigno ninguna.
 * @implements REQ-MPT17-003, INV-MPT17-001, EDGE-017-002
 */
export function AssignMyPetsPanel({ householdId, owned, ownedFailed, assignedIds, onAssigned }: {
  readonly householdId: string;
  readonly owned: readonly PetCardView[] | null;
  readonly ownedFailed: boolean;
  readonly assignedIds: ReadonlySet<string>;
  readonly onAssigned: () => void;
}): JSX.Element | null {
  const { api } = useSession();
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const candidates = owned === null ? null : owned.filter((p) => !assignedIds.has(p.profile.id));
  if (owned !== null && owned.length > 0 && candidates !== null && candidates.length === 0 && done === '') {
    return <p className="text-sm text-slate-800">Todas tus mascotas ya están en {HP.esta}.</p>;
  }
  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setDone('');
    try {
      await putPetAssignments(api, householdId, selected);
      setDone(selected.length === 1 ? `1 mascota asignada a ${HP.esta}.` : `${selected.length} mascotas asignadas a ${HP.esta}.`);
      setSelected([]);
      onAssigned();
      headingRef.current?.focus();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-labelledby={`assign-${householdId}-title`} className="grid gap-3 border-t border-midnight/5 pt-4">
      <h4 id={`assign-${householdId}-title`} ref={headingRef} tabIndex={-1} className="text-base font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
        Asignar mis mascotas
      </h4>
      <TipiPetsSelector
        pets={candidates}
        failed={ownedFailed}
        selected={selected}
        onToggle={(id) => setSelected((cur) => toggleSelected(cur, id, PETS_REQUEST_CAP))}
        legend={`Asignar mis mascotas a ${HP.esta}`}
        idPrefix={`assign-${householdId}`}
      />
      {candidates === null || candidates.length === 0 ? null : (
        <div>
          <Button disabled={busy || selected.length === 0} describedBy={`assign-${householdId}-count`} onClick={() => void submit()}>
            Asignar {HP.al}
          </Button>
        </div>
      )}
      {error === null ? null : (
        <>
          <FormError message={error} />
          <p className="text-sm text-slate-800">{PETS_NOT_ASSIGNED_NOTE}</p>
        </>
      )}
      <p role="status" className="text-sm text-emerald-900">
        {done}
      </p>
    </section>
  );
}

function HouseholdDetail(props: {
  readonly view: HouseholdView;
  readonly tab: HouseholdTabKey;
  readonly onTab: (key: HouseholdTabKey) => void;
  readonly myUserId: string;
  readonly children: JSX.Element | null;
}): JSX.Element {
  const [petsReload, setPetsReload] = useState(0);
  const { pets, failed } = useHouseholdPets(props.view.household.id, petsReload);
  const owned = useOwnedPets();
  const [coOwnedPetIds, setCoOwnedPetIds] = useState<ReadonlySet<string>>(new Set());
  // MEDIA-1 (annex §4, §5.3): las mascotas que co-poseo como ACTIVE también son elegibles en el subconjunto, igual que en el servidor.
  useEffect(() => {
    if (pets === null || props.myUserId === '') return;
    let alive = true;
    const mineIds = new Set(pets.filter((p) => p.profile.ownerUserId === props.myUserId).map((p) => p.profile.id));
    void loadCoOwnedPetIds(createCoOwnershipApi(), props.myUserId, pets.map((p) => p.profile.id), mineIds).then((ids) => {
      if (alive) setCoOwnedPetIds(ids);
    });
    return () => {
      alive = false;
    };
  }, [pets, props.myUserId]);
  const assignPanel =
    props.tab === 'mascotas' && pets !== null && !failed ? (
      <AssignMyPetsPanel householdId={props.view.household.id} owned={owned.pets} ownedFailed={owned.failed} assignedIds={new Set(pets.map((p) => p.profile.id))} onAssigned={() => setPetsReload((n) => n + 1)} />
    ) : null;
  return <HouseholdDetailView {...props} pets={pets} failed={failed} coOwnedPetIds={coOwnedPetIds} assignPanel={assignPanel} />;
}

/** Vista pura del detalle (exportada para pruebas de presentación; sin cambios en la lógica de permisos). */
export function HouseholdDetailView({ view, tab, onTab, myUserId, pets, failed, coOwnedPetIds, assignPanel = null, children }: {
  readonly view: HouseholdView;
  readonly tab: HouseholdTabKey;
  readonly onTab: (key: HouseholdTabKey) => void;
  readonly myUserId: string;
  readonly pets: readonly PetRow[] | null;
  readonly failed: boolean;
  /** Mascotas del hogar que el usuario co-posee como co-propietario ACTIVE (MEDIA-1): se suman a las suyas como principal en el selector del subconjunto. */
  readonly coOwnedPetIds?: ReadonlySet<string>;
  /** 017 (T2333): panel «Asignar mis mascotas» de la pestaña Mascotas; lo entrega el contenedor (la vista pura no lee mascotas propias). */
  readonly assignPanel?: JSX.Element | null;
  readonly children: JSX.Element | null;
}): JSX.Element {
  const id = view.household.id;
  const mineIds = new Set(eligibleSharePets(pets ?? [], myUserId, coOwnedPetIds ?? new Set()).map((p) => p.id));
  const mine = pets === null ? [] : pets.filter((p) => mineIds.has(p.profile.id));
  const activeMembers = view.members.filter((m) => m.membership.status === 'ACTIVE').length;
  const ownerName = view.members.find((m) => m.membership.isHouseholdOwner)?.membership.displayName ?? null;
  const createdAt = (view.household as { readonly createdAt?: string }).createdAt;
  const createdText = typeof createdAt === 'string' ? formatIsoDateEs(createdAt.slice(0, 10)) : null;
  const canShare = view.isHouseholdOwner || view.myRole === 'ADMIN';
  const label = HOUSEHOLD_TABS.find((t) => t.key === tab)?.label ?? '';
  return (
    <section aria-labelledby={`household-${id}-title`} data-household-id={id} className={`${GLASS_CARD} grid min-w-0 gap-3 rounded-hero p-5 sm:p-10`}>
      <div className="mb-3 flex min-w-0 items-center gap-4 sm:gap-6">
        <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl border border-midnight/5 bg-white text-forest shadow-inner sm:h-20 sm:w-20">
          <Icon name="home-smile" className="h-8 w-8 sm:h-10 sm:w-10" />
        </span>
        <div className="grid min-w-0 gap-1">
          <h2 id={`household-${id}-title`} className="min-w-0 break-words font-display text-3xl tracking-tight text-midnight sm:text-4xl">
            {view.household.name}
          </h2>
          <p className="text-xs tracking-tight text-midnight/70">
            {activeMembers === 1 ? '1 miembro activo' : `${activeMembers} miembros activos`}
            {createdText === null ? '' : ` · Creado el ${createdText}`}
          </p>
        </div>
      </div>
      <HouseholdTabs householdId={id} active={tab} onSelect={onTab} />
      <div role="tabpanel" id={panelId(id)} aria-labelledby={tabId(id, tab)} tabIndex={0} className="grid min-w-0 gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
        <h3 className="sr-only">{label}</h3>
        {tab === 'resumen' ? (
          <div className={PANEL}>
            <section aria-label={HP.s} className="grid gap-1 text-sm">
              <h4 className="font-semibold">{HP.s}</h4>
              {createdText === null ? null : <p>Creado el {createdText}</p>}
              {ownerName === null ? null : <p>Propietario: {ownerName}</p>}
              <p>
                Tu rol: {HOUSEHOLD_ROLE_LABEL[view.myRole]}
                {view.isHouseholdOwner ? ' (Propietario)' : ''}
              </p>
              <p>{activeMembers === 1 ? '1 miembro activo' : `${activeMembers} miembros activos`}</p>
              {membersByRoleText(view.members) === '' ? null : <p>{membersByRoleText(view.members)}</p>}
            </section>
            <section aria-labelledby="hogar-resumen-mascotas" className="grid gap-1 text-sm">
              <h4 id="hogar-resumen-mascotas" className="font-semibold">
                Mascotas
              </h4>
              {pets === null ? (
                <p>Cargando mascotas…</p>
              ) : (
                <>
                  <p>{pets.length === 1 ? '1 mascota asignada' : `${pets.length} mascotas asignadas`}{pets.length > 0 ? ` · ${mine.length} ${mine.length === 1 ? 'tuya' : 'tuyas'}` : ''}</p>
                  {pets.length > 0 ? <p>{petsBySpeciesText(pets)}</p> : null}
                  {pets.length > 0 && householdAlertsText(pets) !== null ? <p>{householdAlertsText(pets)}</p> : null}
                </>
              )}
            </section>
          </div>
        ) : null}
        {tab === 'miembros' ? children : null}
        {tab === 'mascotas' || tab === 'album' ? (
          <div className={PANEL}>
            {pets === null ? (
              <p role="status" className="text-sm text-slate-800">Cargando mascotas…</p>
            ) : failed ? (
              <StatusBubble variant="error">No pudimos cargar las mascotas. Recarga la página para intentarlo de nuevo.</StatusBubble>
            ) : pets.length === 0 ? (
              <p className="text-sm text-slate-800">{HP.Esta} aún no tiene mascotas asignadas. Quien sea dueño puede asignarlas desde «Editar» en la ficha de la mascota.</p>
            ) : tab === 'album' ? (
              <HouseholdAlbum householdName={view.household.name} pets={pets.map((pet) => ({ id: pet.profile.id, name: pet.profile.name }))} />
            ) : (
              <ul aria-label={`Mascotas de ${view.household.name}`} className="divide-y divide-slate-200">
                {pets.map((pet) => (
                  <li key={pet.profile.id} data-pet-id={pet.profile.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span className="grid min-w-0 gap-0.5">
                      <span className="break-words font-semibold">{pet.profile.name}</span>
                      <span className="break-words text-text-muted">{petIdentityLine(pet.profile)}</span>
                      <span className="break-words tabular-nums text-text-muted">{petAgeWeightLine(pet)}</span>
                    </span>
                    {deceasedBadgeText(pet.profile) === null ? (
                      canSeeAlerts(pet.myRole) ? <span className={`rounded-[10px] px-2 text-xs font-bold ${PET_TONE_CLASS[alertTone(pet.alertsSummary)]}`}>{alertsLine(pet.alertsSummary)}</span> : null // T2721: sin READ_ALERTS no hay línea de alertas
                    ) : (
                      <span className="whitespace-nowrap rounded-[10px] border border-slate-500 bg-slate-100 px-2 text-xs font-bold text-slate-900">{deceasedBadgeText(pet.profile)}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
        {tab === 'mascotas' && pets !== null && !failed && assignPanel !== null ? <div className={PANEL}>{assignPanel}</div> : null}
        {tab === 'compartir' ? (
          canShare && pets !== null && mine.length > 0 ? (
            <ShareLinksPanel hideScopeChoice petId="" petName={view.household.name} household={{ id, petCount: mine.length }} householdPets={mine.map((p) => ({ id: p.profile.id, name: p.profile.name }))} canCreateLinks />
          ) : (
            <p className={`${PANEL} text-sm text-slate-800`}>
              {pets === null
                ? 'Cargando…'
                : !canShare
                  ? `Solo el propietario o un Administrador ${HP.del} puede crear enlaces para el veterinario.`
                  : `Para compartir con tu veterinario, asigna ${HP.al} al menos una mascota tuya.`}
            </p>
          )
        ) : null}
        {tab === 'cuidador' ? <HouseholdCarePanel key={id} householdId={id} petCount={pets === null ? null : pets.length} /> : null}
        {tab === 'escena' ? <HomeScene scope={{ kind: 'HOUSEHOLD', householdId: id }} idPrefix={`escena-${view.household.id}`} headingLevel={4} /> : null}
        {tab === 'asistente' ? (
          // 022 (T3279, D22-05; orden de Neo 2026-12-08): el asistente tiene pestaña propia «Asistente IA» junto a «Escena». Se monta con las mascotas ya cargadas; el selector filtra por lectura clínica.
          pets !== null && !failed ? <AssistantHerdPanel key={id} idPrefix={`asistente-${view.household.id}`} pets={pets} headingLevel={4} /> : null
        ) : null}
      </div>
    </section>
  );
}

export function HouseholdsPage(): JSX.Element {
  const { api, user } = useSession();
  const invitationsState = usePendingRequests();
  const [households, setHouseholds] = useState<HouseholdView[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [invitations, setInvitations] = useState<InvitationView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [petsNotice, setPetsNotice] = useState<{ householdId: string; label: string; proceed: () => void } | null>(null);
  const [pendingTransfer, setPendingTransfer] = useState<{ householdId: string; userId: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | null>(() => searchParams.get('tipi'));
  const [sentVersion, setSentVersion] = useState(0); // 017 (T2334): refresca «Invitaciones enviadas» (ya fuera del formulario) tras invitar
  // 017 (T2322, REQ-TAB17-001/002): la pestaña activa vive en `?tab=` (lista cerrada, defecto `miembros` omitido); Atrás/Adelante lleva el foco a la pestaña nueva solo si cambió.
  const shownHouseholdId = useRef<string | null>(null);
  const urlTab = useUrlTabState('households', HOUSEHOLD_ALLOWANCE, (prev, next) => {
    if (prev.tab === next.tab || shownHouseholdId.current === null) return;
    document.getElementById(tabId(shownHouseholdId.current, next.tab))?.focus();
  });
  const tab = (HOUSEHOLD_TABS.some((t) => t.key === urlTab.tab) ? urlTab.tab : DEFAULT_TAB) as HouseholdTabKey;

  // S-2 (2.4.3): al alcanzar el tope por una acción propia el botón activado queda deshabilitado; el foco pasa al aviso (o al encabezado) en vez de caer en `body`.
  const createdByUser = useRef(false);
  const wasLimitReached = useRef(false);
  const createNoticeRef = useRef<HTMLParagraphElement>(null);
  // 017 (T2333): mascotas propias marcadas en «Crear Tipi»; se conservan si el servidor rechaza (todo o nada) y se vacian solo al crear.
  const owned = useOwnedPets();
  const [selectedPetIds, setSelectedPetIds] = useState<string[]>([]);
  const [createFailedWithPets, setCreateFailedWithPets] = useState(false);

  // 021 (T3024, REQ-PER21-001, DD-21-06): la lista de Tipis e invitaciones pasa por la caché SWR en memoria (clave usuario + recurso); toda recarga tras una acción (`fresh`) invalida y relee.
  const userId = user?.id ?? null;
  const load = useCallback(async (fresh = false): Promise<void> => {
    if (fresh && userId !== null) sessionCache.invalidate(userId);
    const result = await swrRead<{ readonly h: HouseholdView[]; readonly i: InvitationView[] }>({
      cache: sessionCache,
      userId,
      resource: '/households+invitations',
      fetcher: async () => {
        const [h, i] = await Promise.all([unwrap(api.GET('/households')), unwrap(api.GET('/invitations'))]);
        return { h, i };
      },
      onData: ({ h, i }) => {
        setHouseholds(orderHouseholds(h));
        setLoaded(true);
        setLoadFailed(false);
        setInvitations(i);
      },
    });
    if (result.ok) invitationsState.refresh();
    else {
      setError(messageOf(result.error));
      setLoadFailed(true);
    }
  }, [api, invitationsState, userId]);

  useEffect(() => {
    void load();
  }, [api]);

  const limitReached = householdLimitReached(households.length);
  useEffect(() => {
    // 016 (T2213): aceptar invitaciones de Tipi ocurre en `/solicitudes`; aquí solo queda el foco tras crear el último Tipi permitido.
    const reachedByCreate = !wasLimitReached.current && limitReached && createdByUser.current;
    wasLimitReached.current = limitReached;
    if (!reachedByCreate) return;
    createdByUser.current = false;
    createNoticeRef.current?.focus();
  }, [limitReached]);

  const run = async (action: () => Promise<unknown>): Promise<void> => {
    setError(null);
    try {
      await action();
      await load(true);
    } catch (e) {
      setError(messageOf(e));
    }
  };

  const createForm = useContractForm({
    schema: 'CreateHouseholdInput',
    initial: { name: '' },
    resetOnSuccess: true,
    send: async (body) => {
      const sent = selectedPetIds.length;
      setCreateFailedWithPets(false);
      let created;
      try {
        created = await unwrap(api.POST('/households', { params: CSRF_PARAMS, body: createHouseholdBody(String(body['name'] ?? ''), selectedPetIds) as Schemas['CreateHouseholdInput'] }));
      } catch (e) {
        if (sent > 0) setCreateFailedWithPets(true);
        throw e;
      }
      setSelectedPetIds([]);
      await load(true);
      setNotice(`${HP.s} «${created.household.name}» creada. Tu rol: ${HOUSEHOLD_ROLE_LABEL[created.myRole]}.${assignedSuffix(sent)}`);
    },
  });

  /** Annex §5.1 / `D-1 = (a)`: salir, ser expulsado o degradarse puede revocar enteros los enlaces `PETS` del hogar; con enlaces activos visibles se pide confirmación antes. */
  const withPetsNotice = (householdId: string, label: string, proceed: () => void): void => {
    void guardPetsRevocation(async () => (await createShareApi().listPets(householdId)).items, proceed, (confirm) => setPetsNotice({ householdId, label, proceed: confirm }));
  };

  const onMemberAction = (householdId: string) => (userId: string): void => {
    withPetsNotice(householdId, 'Continuar', () => void run(() => unwrap(api.DELETE('/households/{householdId}/members/{userId}', { params: { ...CSRF_PARAMS, path: { householdId, userId } } }))));
  };

  const onChangeRole = (householdId: string) => (userId: string, role: HouseholdRole): void => {
    setNotice(null);
    const change = (): void => void run(() => unwrap(api.PATCH('/households/{householdId}/members/{userId}', { params: { ...CSRF_PARAMS, path: { householdId, userId } }, body: { role } })));
    if (roleChangeCanRevokePetsLinks(role)) withPetsNotice(householdId, 'Cambiar el rol', change);
    else change();
  };

  const confirmTransfer = (): void => {
    if (pendingTransfer === null) return;
    const { householdId, userId } = pendingTransfer;
    setPendingTransfer(null);
    setNotice(null);
    void run(async () => {
      await unwrap(api.POST('/households/{householdId}/ownership-transfer', { params: { ...CSRF_PARAMS, path: { householdId } }, body: { targetUserId: userId } }));
      setNotice(`Propiedad ${HP.del} transferida. Conservas el rol de Administrador.`);
    });
  };

  // 020 (F6): «Abrir» en las tarjetas de «botón de Tipis» llega con `?tipi=<id>` (valor inicial de `selectedId`, sobrevive a cambios de `?tab=`); un id desconocido cae en el primero.
  const current = households.find((h) => h.household.id === selectedId) ?? households[0];
  shownHouseholdId.current = current?.household.id ?? null;
  return (
    <div className="grid min-w-0 gap-4">
      <BackLink to="/">Volver a Mascotas</BackLink>
      <PortalHero heading={<h1 className={HERO_TITLE}>{HP.p}</h1>} bubble={<span className={HERO_BUBBLE}>Comunidad</span>} description="Las manadas son los espacios compartidos donde viven las mascotas. Invita a cuidadores, administra permisos y coordina su bienestar." />
      <FormError message={error} />
      {notice === null ? null : (
        <StatusBubble variant="success">
          {notice}
        </StatusBubble>
      )}
      <div className="grid min-w-0 gap-8 lg:grid-cols-12">
        <div className="grid min-w-0 content-start gap-8 lg:col-span-4">
          <TipiInvitationsNotice count={invitations.length} />
          <form
            noValidate
            aria-label={`Crear ${HP.s}`}
            onSubmit={(e) => {
              setNotice(null);
              createdByUser.current = true;
              void createForm.onSubmit(e);
            }}
            className="relative grid min-w-0 gap-5 overflow-hidden rounded-panel bg-forest p-card text-white shadow-2xl shadow-forest/20 sm:p-8"
          >
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-12 -right-12 h-32 w-32 bg-lime opacity-10 blur-3xl" />
            <div className="relative z-10 flex items-center gap-3">
              <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-lime">
                <Icon name="plus-circle" className="h-7 w-7" />
              </span>
              <h2 className="font-display text-2xl tracking-tight">Crear {HP.una}</h2>
            </div>
            <TextField tone="dark" id="household-name" label={`Nombre ${HP.delNueva}`} name="name" required value={createForm.values.name ?? ''} onChange={createForm.onChange} errors={createForm.errors} />
            <TipiPetsSelector
              tone="dark"
              pets={owned.pets}
              failed={owned.failed}
              selected={selectedPetIds}
              onToggle={(id) => setSelectedPetIds((cur) => toggleSelected(cur, id, PETS_REQUEST_CAP))}
              disabled={householdLimitReached(households.length)}
            />
            {householdLimitReached(households.length) ? (
              <p id="household-limit-notice" ref={createNoticeRef} tabIndex={-1} role="status" className="text-sm font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-lime">
                {HOUSEHOLD_LIMIT_NOTICE}
              </p>
            ) : null}
            <div>
              <Button variant="accent" type="submit" disabled={createForm.busy || householdLimitReached(households.length)} {...(householdLimitReached(households.length) ? { describedBy: 'household-limit-notice' } : {})}>
                <span className="inline-flex items-center gap-2">
                  Crear {HP.s}
                  <Icon name="arrow-right" className="h-4 w-4" />
                </span>
              </Button>
            </div>
            <FormError errors={createForm.errors} message={createForm.message} />
            {createFailedWithPets ? <p className="text-sm text-white">{PETS_NOT_CREATED_NOTE}</p> : null}
          </form>
        </div>
        <div className="grid min-w-0 content-start gap-8 lg:col-span-8">
          {showListSkeleton(loaded, loadFailed) ? (
            <div className="grid min-w-0 gap-4">
              <SlowLoadNotice pending />
              <ListSkeleton />
            </div>
          ) : null}
          {loaded && households.length === 0 ? <p className="text-sm font-semibold text-slate-800">Aún no perteneces a {HP.ninguna}.</p> : null}
          {/* Sin hogares (N2-15 = B): la escena del propietario se gestiona aquí, con el retiro de consentimiento; se oculta sola si está vacía (SC-ESC6-109). */}
          {ownerSceneVisible(loaded, households.length) ? <HomeScene scope={{ kind: 'OWNER' }} idPrefix="escena-mine" headingLevel={2} /> : null}
          {households.length > 1 ? (
            <nav aria-label={TIPIS_TAB_LABEL}>
              <ul className="flex flex-wrap gap-2">
                {households.map((h) => (
                  <li key={h.household.id}>
                    <button
                      type="button"
                      aria-current={h.household.id === current?.household.id ? 'true' : undefined}
                      onClick={() => {
                        setSelectedId(h.household.id);
                        urlTab.reset();
                      }}
                      className={`min-h-12 rounded-full border px-5 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 ${h.household.id === current?.household.id ? 'border-forest bg-forest font-semibold text-lime shadow-md' : 'border-midnight/5 bg-white text-midnight/70 hover:bg-white/80'}`}
                    >
                      {h.household.name}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
          {current === undefined ? null : (
            <div key={current.household.id} className="grid gap-2">
              <HouseholdDetail view={current} tab={tab} onTab={urlTab.selectTab as (key: HouseholdTabKey) => void} myUserId={user?.id ?? ''}>
                <HouseholdCard
                  view={current}
                  myUserId={user?.id ?? ''}
                  onMemberAction={onMemberAction(current.household.id)}
                  onDelete={() => setPendingDelete(current.household.id)}
                  onChangeRole={onChangeRole(current.household.id)}
                  onTransferOwnership={(userId) => setPendingTransfer({ householdId: current.household.id, userId })}
                  sentInvitations={current.isHouseholdOwner ? <HouseholdSentInvitations householdId={current.household.id} refreshKey={sentVersion} /> : current.myRole === 'ADMIN' ? <HouseholdSentInvitations householdId={current.household.id} /> : null}
                  inviteForm={current.isHouseholdOwner ? <InviteForm householdId={current.household.id} onInvited={() => load(true)} onSent={() => setSentVersion((n) => n + 1)} /> : null}
                />
              </HouseholdDetail>
              {petsNotice?.householdId === current.household.id ? (
                <PetsRevocationConfirm
                  id={`pets-notice-${current.household.id}`}
                  confirmLabel={petsNotice.label}
                  onConfirm={() => {
                    const { proceed } = petsNotice;
                    setPetsNotice(null);
                    proceed();
                  }}
                  onCancel={() => setPetsNotice(null)}
                />
              ) : null}
              {pendingTransfer?.householdId === current.household.id ? (
                <div role="alertdialog" aria-labelledby={`transfer-${current.household.id}`} className="rounded-2xl border-2 border-slate-400 bg-white p-4">
                  <p id={`transfer-${current.household.id}`} className="text-sm text-slate-900">
                    {transferHouseholdText(current, pendingTransfer.userId)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button variant="danger" onClick={confirmTransfer}>
                      Confirmar transferencia
                    </Button>
                    <Button variant="secondary" onClick={() => setPendingTransfer(null)}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : null}
              {pendingDelete === current.household.id ? (
                <div role="alertdialog" aria-labelledby={`delete-${current.household.id}`} className="rounded-2xl border-2 border-danger bg-red-50 p-4">
                  <p id={`delete-${current.household.id}`} className="text-sm text-red-900">
                    ¿Eliminar {HP.la} {current.household.name}? Las mascotas no se borran; dejan de compartirse.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button
                      variant="danger"
                      onClick={() => {
                        setPendingDelete(null);
                        void run(() => unwrap(api.DELETE('/households/{householdId}', { params: { ...CSRF_PARAMS, path: { householdId: current.household.id } } })));
                      }}
                    >
                      Confirmar eliminación
                    </Button>
                    <Button variant="secondary" onClick={() => setPendingDelete(null)}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
