/**
 * `StatusBubble` (021, T3013; GH:#137; REQ-UXM21-001, REQ-UXM21-002, REQ-UXM21-004): catálogo único y cerrado de mensajes. Cuatro variantes (Error, Guía, Éxito, Advertencia),
 * cada una con su burbuja, ícono de forma propia, rótulo de texto y contraste WCAG AA (texto/fondo >= 8,3:1; ícono y borde/fondo >= 4,7:1). La vista solo elige la variante y el
 * texto: no existen props de color, tamaño ni clase. `role="alert"` solo en Error; el resto es `role="status"`. El ícono es decorativo: el rótulo y el texto llevan el significado.
 * Sin mensaje no renderiza nada. La entrada animada se apaga con `prefers-reduced-motion`. La vista de sesión separada tiene una copia idéntica (guarda T1235; la paridad la prueba t3012).
 *
 * @implements REQ-UXM21-001, REQ-UXM21-002, REQ-UXM21-004
 */
import type { ReactNode } from 'react';

export const STATUS_VARIANTS = ['error', 'guide', 'success', 'warning'] as const;
export type StatusVariant = (typeof STATUS_VARIANTS)[number];

interface VariantSpec {
  readonly label: string;
  readonly role: 'alert' | 'status';
  readonly box: string;
  readonly icon: JSX.Element;
}

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const SPECS: Readonly<Record<StatusVariant, VariantSpec>> = {
  error: {
    label: 'Error',
    role: 'alert',
    box: 'border-red-700 bg-red-50 text-red-900',
    icon: (
      <>
        <circle cx="12" cy="12" r="10" {...stroke} />
        <path d="M12 7v6M12 16.5v.5" {...stroke} strokeWidth={2.4} />
      </>
    ),
  },
  guide: {
    label: 'Guía',
    role: 'status',
    box: 'border-blue-700 bg-blue-50 text-[#1E3A5F]',
    icon: (
      <>
        <circle cx="12" cy="12" r="10" {...stroke} />
        <path d="M12 11v6M12 7.5v.5" {...stroke} strokeWidth={2.4} />
      </>
    ),
  },
  success: {
    label: 'Éxito',
    role: 'status',
    box: 'border-green-700 bg-green-50 text-green-900',
    icon: (
      <>
        <circle cx="12" cy="12" r="10" {...stroke} />
        <path d="M7.5 12.5l3 3 6-6.5" {...stroke} strokeWidth={2.4} />
      </>
    ),
  },
  warning: {
    label: 'Advertencia',
    role: 'status',
    box: 'border-amber-700 bg-amber-50 text-[#713F12]',
    icon: (
      <>
        <path d="M12 3l10 18H2z" {...stroke} />
        <path d="M12 10v5M12 17.5v.5" {...stroke} strokeWidth={2.4} />
      </>
    ),
  },
};

export function StatusBubble({ variant, id, children }: { readonly variant: StatusVariant; readonly id?: string; readonly children?: ReactNode }): JSX.Element | null {
  if (children === null || children === undefined || children === false || children === '') return null;
  const spec = SPECS[variant];
  return (
    <div
      {...(id === undefined ? {} : { id })}
      role={spec.role}
      className={`flex min-w-0 max-w-prose items-start gap-3 rounded-2xl border-2 px-4 py-3 text-sm motion-safe:animate-fade-in ${spec.box}`}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" className="mt-px h-6 w-6 shrink-0">
        {spec.icon}
      </svg>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <span className="block font-semibold">{spec.label}</span>
        {children}
      </div>
    </div>
  );
}
