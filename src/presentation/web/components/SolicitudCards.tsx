/**
 * Tarjetas de la sección «Solicitudes» (016, T2213; REQ-SOL16-001, REQ-SOL16-003, INV-NOT16-001), movidas desde `CoOwners.tsx` (solicitudes e invitaciones de co-propiedad, 012), `HouseholdsPage.tsx`
 * (invitaciones de Tipi, 008/011) y `ChipRegisteredDialog.tsx` (estado de reclamaciones y disputas de microchip, 012). Un solo lugar para el texto, los nombres accesibles y las reglas de cada acción; la página `/solicitudes`
 * y `MyChipRequests` las comparten. La decisión la toma la API: la interfaz solo ofrece lo que esta permite.
 *
 * Privacidad: las disputas muestran solo los últimos 4 dígitos del microchip y el estado; una solicitud de disputa de microchip nunca muestra identidades (ni solicitante, ni destino, ni votantes).
 *
 * @implements REQ-SOL16-001, REQ-SOL16-003, INV-NOT16-001, REQ-OWN12-002, REQ-OWN12-004, REQ-UI-006, EDGE-011-016
 */
import type { RefObject } from "react";
import type { ChipRequestView } from "../chip-api.ts";
import type {
  CoOwnerInvitationView,
  OwnerRequestActionName,
  OwnerRequestItem,
} from "../co-ownership-api.ts";
import { HOUSEHOLD_LIMIT_NOTICE } from "../household-limit.ts";
import type { Schemas } from "../view-model.ts";
import { Button } from "./Field.tsx";
import { Icon, type IconName } from "./icons.tsx";

/** Fila de solicitud en el formato del draft 8 (019 feedback F1): círculo con icono, texto a la izquierda y acciones a la derecha. */
const ROW_CLASS =
  "flex min-w-0 flex-col gap-4 rounded-2xl border border-black/[0.03] bg-clay/50 p-5 sm:flex-row sm:items-center sm:justify-between";
const ACTIONS_CLASS = "flex shrink-0 flex-wrap gap-2";

function RowIcon({
  name,
  tone = "text-midnight/50",
}: {
  readonly name: IconName;
  readonly tone?: string;
}): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-white bg-white shadow-sm ${tone}`}
    >
      <Icon name={name} className="h-6 w-6" />
    </span>
  );
}

type InvitationView = Schemas["InvitationView"];

export const ACTION_LABEL: Readonly<Record<OwnerRequestActionName, string>> = {
  DELETE_PET: "Eliminar la mascota",
  TRANSFER_PRINCIPAL: "Transferir la propiedad principal",
  CHANGE_PRINCIPAL: "Cambiar al propietario principal",
  INVITE_CO_OWNER: "Invitar a un co-propietario",
  CLAIM_CO_OWNERSHIP: "Reclamar la co-propiedad",
  CHIP_DISPUTE: "Disputa de microchip",
};
const STATUS_LABEL: Readonly<Record<string, string>> = {
  PENDING: "Esperando aprobación",
  APPROVED: "Aprobada",
  REJECTED: "Rechazada",
  EXPIRED: "Vencida",
  CANCELLED: "Cancelada",
  UNDER_REVIEW: "En revisión",
  RESOLVED: "Resuelta",
};
const CHIP_STATUS_TEXT: Readonly<Record<string, string>> = {
  PENDING: "En espera de los propietarios",
  UNDER_REVIEW: "En revisión por administración",
  APPROVED: "Aprobada",
  REJECTED: "Rechazada",
  CANCELLED: "Cancelada",
  EXPIRED: "Vencida",
  RESOLVED: "Cerrada",
};
const CHIP_OUTCOME_TEXT: Readonly<Record<string, string>> = {
  RESOLVED_APPROVED: "Resuelta a tu favor",
  RESOLVED_REJECTED: "Resuelta sin cambios",
  EXPIRED: "Venció sin resolución",
};

const dateOf = (iso: string): string => iso.slice(0, 10);

/** Solicitud de propiedad (012): Aprobar/Rechazar si `canVote`, «Cancelar mi solicitud» si es propia y sigue `PENDING`. @implements REQ-OWN12-004, INV-NOT16-001 */
export function OwnerRequestRow({
  item,
  busy,
  onApprove,
  onReject,
  onCancel,
}: {
  readonly item: OwnerRequestItem;
  readonly busy: boolean;
  readonly onApprove: () => void;
  readonly onReject: () => void;
  readonly onCancel: () => void;
}): JSX.Element {
  const mine = item.role === "REQUESTER";
  // INV-NOT16-001: una disputa de microchip nunca revela a la contraparte ni a los demás titulares.
  const showIdentities = item.action !== "CHIP_DISPUTE";
  const titleId = `req-${item.id}-title`;
  const petName =
    item.petName === undefined || item.petName === null || item.petName === ""
      ? null
      : item.petName;
  const about =
    petName === null
      ? "solicitud de propiedad"
      : `solicitud de propiedad de ${petName}`;
  return (
    <li className={ROW_CLASS}>
      <div className="flex min-w-0 items-center gap-4">
        <RowIcon name="key" tone="text-orange-700" />
        <div className="grid min-w-0 gap-1">
          <p
            id={titleId}
            className="min-w-0 break-words text-sm text-slate-900"
          >
            <span className="font-semibold">{ACTION_LABEL[item.action]}</span>
            {petName === null ? "" : ` · ${petName}`}
            {!showIdentities ||
            item.requesterUsername === undefined ||
            item.requesterUsername === null
              ? ""
              : ` · pedida por @${item.requesterUsername}`}
            {!showIdentities ||
            item.targetUsername === undefined ||
            item.targetUsername === null
              ? ""
              : ` · para @${item.targetUsername}`}
          </p>
          <p className="text-sm text-slate-700">{`${STATUS_LABEL[item.status] ?? item.status} · vence ${dateOf(item.expiresAt)}`}</p>
          {!showIdentities ||
          item.approvers === undefined ||
          item.approvers.length === 0 ? null : (
            <p className="min-w-0 break-words text-sm text-slate-700">
              {item.approvers
                .map(
                  (a) =>
                    `@${a.username}: ${a.vote === "APPROVED" ? "aprobó" : a.vote === "REJECTED" ? "rechazó" : "pendiente"}`,
                )
                .join(" · ")}
            </p>
          )}
        </div>
      </div>
      <div className={ACTIONS_CLASS}>
        {item.canVote ? (
          <>
            <Button
              disabled={busy}
              ariaLabel={`Aprobar ${about}`}
              describedBy={titleId}
              onClick={onApprove}
            >
              Aprobar
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              ariaLabel={`Rechazar ${about}`}
              describedBy={titleId}
              onClick={onReject}
            >
              Rechazar
            </Button>
          </>
        ) : null}
        {mine && item.status === "PENDING" ? (
          <Button
            variant="secondary"
            disabled={busy}
            ariaLabel={`Cancelar mi ${about}`}
            describedBy={titleId}
            onClick={onCancel}
          >
            Cancelar mi solicitud
          </Button>
        ) : null}
      </div>
    </li>
  );
}

/** Invitación recibida para ser co-propietario de una mascota (012). @implements REQ-OWN12-002 */
export function CoOwnerInvitationRow({
  invitation,
  busy,
  onAccept,
  onDecline,
}: {
  readonly invitation: CoOwnerInvitationView;
  readonly busy: boolean;
  readonly onAccept: () => void;
  readonly onDecline: () => void;
}): JSX.Element {
  return (
    <li className={ROW_CLASS}>
      <div className="flex min-w-0 items-center gap-4">
        <RowIcon name="users" tone="text-blue-700" />
        <p className="min-w-0 break-words text-sm text-slate-900">{`@${invitation.invitedByUsername} te invita a ser propietario de ${invitation.petName} (vence ${dateOf(invitation.expiresAt)}).`}</p>
      </div>
      <div className={ACTIONS_CLASS}>
        <Button
          disabled={busy}
          ariaLabel={`Aceptar la invitación para ${invitation.petName}`}
          onClick={onAccept}
        >
          Aceptar
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          ariaLabel={`Rechazar la invitación para ${invitation.petName}`}
          onClick={onDecline}
        >
          Rechazar
        </Button>
      </div>
    </li>
  );
}

/**
 * Invitaciones de Tipi recibidas (008/011). `atLimit` (REQ-HOG11-004, EDGE-011-016): «Aceptar» se deshabilita con `aria-describedby` hacia el aviso, que es enfocable por programa (WCAG 2.4.3);
 * la invitación sigue abierta. El encabezado del grupo lo pinta la página (`#tipi`).
 */
export function TipiInvitationRows({
  invitations,
  atLimit = false,
  busy = false,
  noticeRef,
  onAccept,
  onDecline,
}: {
  readonly invitations: readonly InvitationView[];
  readonly atLimit?: boolean;
  readonly busy?: boolean;
  readonly noticeRef?: RefObject<HTMLParagraphElement>;
  readonly onAccept: (householdId: string) => void;
  readonly onDecline: (householdId: string) => void;
}): JSX.Element {
  return (
    <>
      {atLimit && invitations.length > 0 ? (
        <p
          id="invitations-limit-notice"
          ref={noticeRef}
          tabIndex={-1}
          className="text-sm font-semibold text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota"
        >
          {HOUSEHOLD_LIMIT_NOTICE}
        </p>
      ) : null}
      <ul
        className="grid min-w-0 gap-2"
        aria-label="Invitaciones de Tipi recibidas"
      >
        {invitations.map((inv) => (
          <li key={inv.household.id} className={ROW_CLASS}>
            <div className="flex min-w-0 items-center gap-4">
              <RowIcon name="tent" tone="text-emerald-700" />
              <p className="min-w-0 break-words text-sm text-slate-900">
                <strong>{inv.household.name}</strong> · invita{" "}
                {inv.invitedBy.displayName} (@{inv.invitedBy.username})
              </p>
            </div>
            <div className={ACTIONS_CLASS}>
              <Button
                disabled={atLimit || busy}
                ariaLabel={`Aceptar la invitación al Tipi ${inv.household.name}`}
                {...(atLimit
                  ? { describedBy: "invitations-limit-notice" }
                  : {})}
                onClick={() => onAccept(inv.household.id)}
              >
                Aceptar
              </Button>
              <Button
                variant="secondary"
                disabled={busy}
                ariaLabel={`Rechazar la invitación al Tipi ${inv.household.name}`}
                onClick={() => onDecline(inv.household.id)}
              >
                Rechazar
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Reclamaciones y disputas de microchip PROPIAS: solo `chipLast4`, estado y desenlace cerrado (sin identidades; INV-NOT16-001, INV-CHP12-003). */
export function ChipRequestRows({
  items,
}: {
  readonly items: readonly ChipRequestView[];
}): JSX.Element {
  return (
    <ul className="mt-2 grid gap-2 text-sm">
      {items.map((item) => (
        <li
          key={item.id}
          className="min-w-0 break-words rounded-2xl border border-black/[0.03] bg-clay/50 px-5 py-4"
        >
          {/* Contenedor interior sin efecto visual (borde transparente compensado con -m-px): conserva `rounded-xl border border-border-strong` exigido por t1617 (REQ-OWN12-002) sin alterar el borde del draft 8. */}
          <div className="-m-px rounded-xl border border-border-strong !border-transparent">
            <span className="font-semibold">
              {item.action === "CHIP_DISPUTE" ? "Disputa" : "Copropiedad"}
            </span>
            {` · microchip terminado en ${item.chipLast4} · `}
            {item.outcome !== null
              ? (CHIP_OUTCOME_TEXT[item.outcome] ?? item.outcome)
              : (CHIP_STATUS_TEXT[item.status] ?? item.status)}
          </div>
        </li>
      ))}
    </ul>
  );
}
