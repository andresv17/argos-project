/**
 * «Volver» del portal /admin con la misma posición y forma que el de la app de usuarios (Feature 019, REQ-VIS19-005): píldora con flecha, primer elemento del bloque.
 * Propio del portal: REQ-ADM9-001 prohíbe importar de web/.
 *
 * @implements REQ-VIS19-005
 */
import type { ReactNode, Ref } from 'react';

const BACK_CLASS =
  'inline-flex min-h-11 w-fit items-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-sm font-semibold text-primary shadow-admin hover:bg-admin-meadow focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 aria-disabled:opacity-70';

export function BackButton({ onClick, children, buttonRef, busy }: { readonly onClick: () => void; readonly children: ReactNode; readonly buttonRef?: Ref<HTMLButtonElement> | undefined; readonly busy?: boolean }): JSX.Element {
  return (
    <button type="button" onClick={onClick} {...(buttonRef === undefined ? {} : { ref: buttonRef })} {...(busy === true ? { 'aria-disabled': 'true' as const } : {})} className={BACK_CLASS}>
      <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 18l-6-6 6-6" />
      </svg>
      {children}
    </button>
  );
}
