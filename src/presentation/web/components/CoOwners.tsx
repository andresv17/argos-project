/**
 * Panel «Propietarios» de la ficha y aviso «Ver solicitudes» (Feature 012, Bloque A, #22; T1617; REQ-OWN12-002, REQ-OWN12-004, REQ-OWN12-006; 016 T2213: las tarjetas de invitaciones y solicitudes se mudaron a `SolicitudCards.tsx` y `/solicitudes`).
 * La ficha muestra al propietario principal y a los co-propietarios `ACTIVE` (desde 015, C10, `ownership.coOwners` ya no trae invitados pendientes: solo el contador `pendingInvitations`; las invitaciones enviadas salen de
 * `SentInvitations`), permite invitar por `username` con sugerencias (respuesta uniforme: nunca revela si la cuenta existe), salir, pedir
 * acciones críticas (eliminar la mascota o cambiar de principal) y reconocer el aviso «Ahora eres propietario principal». El aviso `OwnershipInbox` solo enlaza a `/solicitudes` por mascota con pendientes.
 * La decisión la toma la API (404 uniforme a terceros); la UI solo ofrece lo que la API permite y traduce sus códigos a texto.
 */
import { HelpCard } from './HelpCard.tsx';
import { HELP_OWNERS } from '../help-copy.ts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CoOwnershipApiError,
  createCoOwnershipApi,
  ownershipProblemMessage,
  type CoOwnershipApi,
  type OwnershipView,
} from '../co-ownership-api.ts';
import { createWebApi } from '../api.ts';
import { canOfferLeave } from '../co-ownership-gating.ts';
import { INVITEE_NEUTRAL_INVITE_NOTICE } from '../invitee-search.ts';
import { petInviteeClientOf, searchPetCoOwnerInvitees } from '../invitee-search-adapters.ts';
import { guardPetsRevocation } from '../pets-link-notice.ts';
import { createShareApi, type ShareApi } from '../share-api.ts';
import { Button } from './Field.tsx';
import { InviteeCombobox } from './InviteeCombobox.tsx';
import { SentInvitations, sentPetInvitationsSource } from './SentInvitations.tsx';
import { PetsRevocationConfirm } from './PetsRevocationConfirm.tsx';
import { INVITE_EMAIL_INVALID_MESSAGE, isEmailTarget, isValidInviteEmail } from '../invite-target.ts';
import { pendingByPet, petInitials, type PendingRequestAnchor } from '../view-model.ts';

const messageOf = (error: unknown): string => ownershipProblemMessage(error instanceof CoOwnershipApiError ? error.code : 'ERR-INTERNAL-UNEXPECTED');

/** Región live persistente (montada vacía y luego llenada): WCAG 4.1.3. */
function LiveRegions({ error, notice }: { readonly error: string | null; readonly notice: string | null }): JSX.Element {
  return (
    <>
      <div role="alert" className="empty:sr-only">
        {error === null ? null : <p className="rounded-2xl border border-danger bg-red-50 px-4 py-3 text-sm text-red-900">{error}</p>}
      </div>
      <div role="status" aria-live="polite" className="empty:sr-only">
        {notice === null ? null : <p className="rounded-2xl border border-forest/20 bg-lime/30 px-4 py-3 text-sm font-semibold text-forest">{notice}</p>}
      </div>
    </>
  );
}
const CARD = 'grid min-w-0 gap-4 rounded-block border border-white bg-white p-5 shadow-glass md:p-6';
const CARD_TITLE = 'text-lg font-semibold text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota';
const ROW = 'grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 rounded-2xl border border-white bg-white/60 p-4 shadow-sm transition hover:bg-admin-meadow sm:grid-cols-[minmax(12rem,1fr)_auto] sm:items-center sm:p-5';
const ROW_ACTION = 'min-w-0 [&>button]:max-w-full [&>button]:[overflow-wrap:anywhere]';
const initialsOf = (username: string): string => petInitials(username.split(/[_.-]+/).join(' '));

/** Fila-mosaico de un propietario: avatar con iniciales, @usuario, rol como etiqueta (texto, no solo color) y «Tú» si aplica. */
function OwnerRow({ username, principal, mine, action }: { readonly username: string; readonly principal: boolean; readonly mine: boolean; readonly action?: JSX.Element | null }): JSX.Element {
  return (
    <li className={ROW}>
      <span className="flex min-w-0 items-start gap-3">
        <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-forest text-sm font-semibold text-lime shadow-sm">
          {initialsOf(username)}
        </span>
        <span className="grid min-w-0 gap-1.5">
          <span className="min-w-0 [overflow-wrap:anywhere] font-semibold">@{username}</span>
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <span className={principal ? 'rounded-md bg-midnight px-2 py-0.5 text-[10px] font-semibold tracking-widest text-white' : 'rounded-md border border-forest/20 bg-accent px-2 py-0.5 text-[10px] font-semibold tracking-widest text-forest'}>
              {principal ? 'Propietario principal' : 'Co-propietario'}
            </span>
            {mine ? <span className="text-xs font-semibold text-slate-800">Tú</span> : null}
          </span>
        </span>
      </span>
      {action === null || action === undefined ? null : <div className={ROW_ACTION}>{action}</div>}
    </li>
  );
}

/** @implements REQ-OWN12-002, REQ-OWN12-004, REQ-OWN12-006, INV-OWN12-004 */
export function OwnersPanel({ petId, petName, currentUserId, onChanged, onOwnershipLoaded, api: apiProp, shareApi }: {
  readonly petId: string;
  readonly petName: string;
  readonly currentUserId: string;
  /** La salida o la eliminación aprobada cambian lo que el usuario ve: la página recarga su lista. */
  readonly onChanged?: () => void;
  /** H-K1: avisa a la ficha del número de propietarios ACTIVE tras cada lectura, para ocultar Eliminar/Transferir. */
  readonly onOwnershipLoaded?: (view: OwnershipView) => void;
  readonly api?: CoOwnershipApi;
  /** Cliente de enlaces para el aviso previo de revocación (annex §5.1); por defecto el de la sesión. */
  readonly shareApi?: ShareApi;
}): JSX.Element {
  const api = useMemo(() => apiProp ?? createCoOwnershipApi(), [apiProp]);
  // Props memoizadas (INV-ARCH, lección PR #101): la búsqueda del combobox y la fuente de la lista saliente no se recrean en cada render.
  const search = useMemo(() => searchPetCoOwnerInvitees(petInviteeClientOf(createWebApi()), petId), [petId]);
  const sentSource = useMemo(() => sentPetInvitationsSource(api, petId), [api, petId]);
  const [ownership, setOwnership] = useState<OwnershipView | null>(null);
  const [username, setUsername] = useState('');
  /** Se incrementa tras enviar una invitación para que «Invitaciones enviadas» relea su lista (sin sondeo). */
  const [sentVersion, setSentVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  /** Ceder el principal o salir de la co-propiedad revoca enteros los enlaces `PETS` afectados (annex §5.1, D-1): con enlaces activos se pide confirmación antes. */
  const [petsNotice, setPetsNotice] = useState<{ readonly label: string; readonly proceed: () => void } | null>(null);
  const withPetsNotice = (label: string, proceed: () => void): void => {
    void guardPetsRevocation(async () => (await (shareApi ?? createShareApi()).listPetPets(petId)).items, proceed, (confirm) => setPetsNotice({ label, proceed: confirm }));
  };
  const headingRef = useRef<HTMLHeadingElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  // La función de aviso cambia en cada render de la ficha: se lee por referencia para no relanzar la consulta.
  const loadedRef = useRef(onOwnershipLoaded);
  loadedRef.current = onOwnershipLoaded;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const confirmDeleteRef = useRef<HTMLDivElement>(null);
  const deleteInitRef = useRef(false);
  // Recuerda si la confirmación estuvo abierta: el foco al disparador solo ocurre en la transición true → false (WCAG 3.2.1: nada se enfoca al montar).
  const deleteMounted = useRef(false);
  const deleteTriggerRef = useRef<HTMLSpanElement>(null);
  const leaveMounted = useRef(false);
  // WCAG 2.4.3: al abrir o cerrar la confirmación de salida el botón pulsado se desmonta; el foco pasa a un elemento estable.
  useEffect(() => {
    if (!leaveMounted.current) {
      leaveMounted.current = true;
      return;
    }
    (confirmLeave ? confirmRef.current : headingRef.current)?.focus({ preventScroll: true });
  }, [confirmLeave]);
  // S-08: igual para la confirmación de «Pedir eliminar la mascota»: foco al grupo al abrir y al encabezado al cerrar.
  useEffect(() => {
    if (!deleteInitRef.current) {
      deleteInitRef.current = true;
      return;
    }
    if (confirmDelete) deleteMounted.current = true;
    (confirmDelete ? confirmDeleteRef.current : headingRef.current)?.focus({ preventScroll: true });
  }, [confirmDelete]);
  // WCAG 2.4.3: el disparador «Pedir eliminar la mascota» se remonta al cerrar la confirmación; el foco vuelve a él (no al encabezado). Corre tras el efecto anterior, con el botón ya montado.
  useEffect(() => {
    if (!deleteMounted.current || confirmDelete) return;
    deleteTriggerRef.current?.querySelector('button')?.focus();
    deleteMounted.current = false;
  }, [confirmDelete]);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const view = await api.getOwnership(petId);
      setOwnership(view);
      loadedRef.current?.(view);
    } catch (e) {
      setError(messageOf(e));
    }
  }, [api, petId]);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const run = async (work: () => Promise<string | null>, after?: () => void): Promise<void> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setNotice(await work());
      await refresh();
      after?.();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const isPrincipal = ownership?.principal.userId === currentUserId;
  const coOwnersActive = ownership?.coOwners.filter((r) => r.status === 'ACTIVE') ?? [];
  // Plazas ocupadas: el principal, los co-propietarios ACTIVE y las invitaciones vigentes (solo el contador del servidor, sin identidad).
  const slotsUsed = 1 + (ownership?.coOwners.length ?? 0) + (ownership?.pendingInvitations ?? 0);

  return (
    <div className="grid min-w-0 gap-3">
      <HelpCard idPrefix="owners" {...HELP_OWNERS} />
      <section aria-labelledby="owners-title" className={CARD}>
        <h3 id="owners-title" ref={headingRef} tabIndex={-1} className={CARD_TITLE}>
          Propietarios de {petName}
        </h3>
        <LiveRegions error={error} notice={notice} />
        {ownership === null ? (
          <p className="text-sm text-slate-700">Cargando propietarios…</p>
        ) : (
          <>
            {ownership.promotionNotice.pending ? (
              <div className="grid gap-2 rounded-xl border border-forest/20 bg-lime/30 p-3 text-forest">
                <p className="text-sm font-semibold text-slate-900">Ahora eres propietario principal de {petName}.</p>
                <div>
                  <Button variant="secondary" disabled={busy} onClick={() => void run(async () => { await api.ackPromotion(petId); return null; })}>
                    Entendido
                  </Button>
                </div>
              </div>
            ) : null}
            <ul className="grid min-w-0 gap-3" aria-label="Propietarios">
              <OwnerRow username={ownership.principal.username} principal mine={ownership.principal.userId === currentUserId} />
              {ownership.coOwners.map((row) => (
                <OwnerRow
                  key={row.id}
                  username={row.username}
                  principal={false}
                  mine={row.userId === currentUserId}
                  action={isPrincipal && row.status === 'ACTIVE' ? (
                    <Button key={row.id} variant="secondary" size="sm" disabled={busy} ariaLabel={`Pedir que @${row.username} sea el propietario principal`} onClick={() => withPetsNotice('Pedir el cambio de principal', () => void run(async () => { await api.createRequest(petId, { action: 'CHANGE_PRINCIPAL', targetUserId: row.userId }); return `Pediste que @${row.username} sea el propietario principal.`; }))}>
                      {`Pasar el principal a @${row.username}`}
                    </Button>
                  ) : null}
                />
              ))}
            </ul>
          </>
        )}
      </section>
      {ownership === null ? null : (
        <>
          <section aria-labelledby="owners-invite-title" className={CARD}>
            <h3 id="owners-invite-title" tabIndex={-1} className={CARD_TITLE}>
              Invitar a otro propietario
            </h3>
            <form
              className="grid min-w-0 gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const typed = username.trim();
                if (typed === '') return;
                if (isEmailTarget(typed) && !isValidInviteEmail(typed)) { setNotice(null); setError(INVITE_EMAIL_INVALID_MESSAGE); return; }
                void run(async () => {
                  await api.invite(petId, typed);
                  setUsername('');
                  setSentVersion((n) => n + 1);
                  // Respuesta uniforme: no se confirma que la cuenta exista (INV-OWN12-004, EDGE-015-057).
                  return `${INVITEE_NEUTRAL_INVITE_NOTICE}. La invitación vence a los 7 días.`;
                });
              }}
            >
              <InviteeCombobox id="owners-invite" search={search} label="Invitar a otro propietario por su usuario o correo" name="username" value={username} onChange={(_name, next) => setUsername(next)} errors={{}} describedBy="owners-invite-help" />
              <p id="owners-invite-help" className="text-sm text-slate-700">{`Una mascota admite hasta 3 propietarios, contando las invitaciones pendientes (hoy: ${slotsUsed}). Con más de un propietario, las acciones críticas necesitan la aprobación de todos.`}</p>
              <div>
                <Button type="submit" describedBy="owners-invite-help" disabled={busy || username.trim() === '' || slotsUsed >= 3}>
                  Enviar invitación
                </Button>
              </div>
            </form>
          </section>
          <SentInvitations id="owners-sent" variant="card" source={sentSource} refreshKey={sentVersion} onChanged={() => void refresh()} />
          {coOwnersActive.length > 0 ? (
            <section aria-labelledby="owners-crit-title" className={CARD}>
              <h3 id="owners-crit-title" className="text-lg font-semibold text-slate-900">Acciones que necesitan la aprobación de los demás propietarios</h3>
              <div className="flex flex-wrap gap-2">
                {confirmDelete ? null : (
                  <span ref={deleteTriggerRef} className="contents">
                    <Button variant="secondary" disabled={busy} onClick={() => setConfirmDelete(true)}>
                      Pedir eliminar la mascota
                    </Button>
                  </span>
                )}
              </div>
              {confirmDelete ? (
                <div ref={confirmDeleteRef} tabIndex={-1} role="group" aria-labelledby="owners-delete-title" aria-describedby="owners-delete-desc" onKeyDown={(event) => { if (event.key === 'Escape') setConfirmDelete(false); }} className="grid gap-2 rounded-xl border border-danger bg-red-50 p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
                  <p id="owners-delete-title" className="text-sm font-semibold text-red-900">{`¿Pedir eliminar a ${petName}?`}</p>
                  <p id="owners-delete-desc" className="text-sm text-red-900">Se enviará una solicitud a los demás propietarios. La mascota solo se elimina si todos la aprueban antes de 7 días; mientras tanto no cambia nada.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="danger" disabled={busy} describedBy="owners-delete-desc" onClick={() => void run(async () => { await api.createRequest(petId, { action: 'DELETE_PET' }); return 'Pediste eliminar la mascota. Los demás propietarios deben aprobarlo (vence en 7 días).'; }, () => setConfirmDelete(false))}>
                      Confirmar
                    </Button>
                    <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}
          {canOfferLeave(ownership) ? (
          <div className="grid gap-2">
            {confirmLeave ? (
              <div ref={confirmRef} tabIndex={-1} role="group" aria-label="Confirmar la salida" className="grid gap-2 rounded-xl border border-danger bg-red-50 p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
                <p className="text-sm font-semibold text-red-900">
                  {isPrincipal ? 'Vas a salir como propietario principal: el principal pasa al co-propietario más antiguo.' : 'Vas a dejar de ser propietario de esta mascota.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="danger" disabled={busy} onClick={() => withPetsNotice('Salir de todos modos', () => void run(async () => { await api.leave(petId); return null; }, () => onChanged?.()))}>
                    Sí, salir
                  </Button>
                  <Button variant="secondary" onClick={() => setConfirmLeave(false)}>
                    No salir
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <Button variant="secondary" onClick={() => setConfirmLeave(true)}>
                  Salir de esta mascota
                </Button>
              </div>
            )}
          </div>
          ) : null}
          {petsNotice === null ? null : (
            <PetsRevocationConfirm
              id={`owners-pets-${petId}`}
              confirmLabel={petsNotice.label}
              onConfirm={() => {
                const { proceed } = petsNotice;
                setPetsNotice(null);
                proceed();
              }}
              onCancel={() => setPetsNotice(null)}
            />
          )}
        </>
      )}
    </div>
  );
}

/** Una fila por mascota con pendientes: texto + enlace «Ver solicitudes» a la ancla del grupo (`/solicitudes#…`); sin pendientes no pinta nada y no añade región live. @implements REQ-SOL16-003 */
export function PendingRequestsNotice({ items }: { readonly items: readonly { readonly petName: string; readonly anchor: PendingRequestAnchor }[] }): JSX.Element | null {
  if (items.length === 0) return null;
  return (
    <ul className="grid min-w-0 gap-2" aria-label="Solicitudes pendientes por mascota">
      {items.map((item) => (
        <li key={item.petName} className="flex min-w-0 flex-wrap items-center gap-x-3 rounded-2xl border border-border-strong bg-white px-4 py-1 text-sm text-slate-900">
          <p className="min-w-0 break-words">{`Tienes solicitudes pendientes de ${item.petName}.`}</p>
          <Link
            to={`/solicitudes#${item.anchor}`}
            aria-label={`Ver solicitudes de ${item.petName}`}
            className="inline-flex min-h-12 items-center font-semibold text-primary underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
          >
            Ver solicitudes
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Aviso de la lista de mascotas: carga las invitaciones de co-propiedad y las solicitudes de propiedad y enlaza a `/solicitudes` por mascota con pendientes. Ya no pinta tarjetas ni acciones (016, T2213).
 * Un fallo de carga no muestra nada: la sección `/solicitudes` y su insignia son el lugar donde se ve el error. @implements REQ-SOL16-003, REQ-OWN12-002
 */
export function OwnershipInbox({ api: apiProp }: { readonly api?: CoOwnershipApi }): JSX.Element | null {
  const api = useMemo(() => apiProp ?? createCoOwnershipApi(), [apiProp]);
  const [items, setItems] = useState<readonly { readonly petName: string; readonly anchor: PendingRequestAnchor }[]>([]);
  useEffect(() => {
    let alive = true;
    Promise.all([api.listInvitations(), api.listRequests()]).then(
      ([invitations, requests]) => {
        if (alive) setItems(pendingByPet(invitations, requests));
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [api]);
  return <PendingRequestsNotice items={items} />;
}
