/**
 * Insignia de estado de una cuenta de administrador en «Administradores» (021, ajuste de Neo 2026-12-05; REQ-ADM21-003, REQ-ADM21-010, NFR-021-007): «Activa» (puede entrar) o «Inactiva» (desactivada
 * o invitación aún sin aceptar). Se distingue por el texto y por un punto, nunca solo por el color; contraste AA en ambos casos. Pastilla de contenido, no un mensaje (por eso no usa `StatusBubble`).
 *
 * @implements REQ-ADM21-003, REQ-ADM21-010, NFR-021-007
 */
export function AccountStatusBadge({ active }: { readonly active: boolean }): JSX.Element {
  return (
    <span
      data-testid="account-badge"
      className={`inline-flex min-h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold ${active ? 'border-green-800 bg-green-100 text-green-900' : 'border-slate-600 bg-slate-100 text-slate-800'}`}
    >
      {active ? 'Activa' : 'Inactiva'}
    </span>
  );
}
