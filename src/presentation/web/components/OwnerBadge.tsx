/**
 * Distinción del dueño: siempre el `displayName` en texto, en estilo neutro (020, T2718: sin insignia de color, también en contexto de hogar).
 * «Solo lectura» cuando la matriz de permisos no permite ninguna escritura (REQ-UI2-003).
 *
 * @implements REQ-UI-007, REQ-UI2-003, INV-HOUSE-005, REQ-UXM20-007
 */
import { ownerBadge, READ_ONLY_LABEL, type OwnerTag } from '../view-model.ts';

export function OwnerBadge({ owner, readOnly }: { readonly owner: OwnerTag; readonly readOnly: boolean }): JSX.Element {
  const badge = ownerBadge(owner);
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-xs">
      {/* 020 (T2718, REQ-UXM20-007): estilo neutro (el de «Mis mascotas») también en el Tipi; el color de dueño solo vive en el aro del avatar y en la lista de miembros. */}
      <span data-owner-badge="none" className="font-semibold text-slate-800">{badge.text}</span>
      {readOnly ? (
        <span data-read-only="true" className="rounded-full border border-border-strong bg-white px-2 py-0.5 font-semibold text-slate-800">
          {READ_ONLY_LABEL}
        </span>
      ) : null}
    </span>
  );
}
