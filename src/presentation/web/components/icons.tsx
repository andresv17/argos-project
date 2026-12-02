/**
 * Iconos locales en línea (019, D-C de Neo): sustituyen a los iconos de librería remota de los drafts de Superdesign sin CDN (CSP 018, sin recursos externos). Son decorativos (`aria-hidden`):
 * el nombre accesible lo da siempre el texto del enlace o botón que los contiene. Trazo `currentColor`, así toman el color del contenedor (p. ej. `text-lime`).
 *
 * @implements REQ-VIS19-001
 */
import type { ReactNode } from 'react';

export type IconName =
  | 'heart-pulse'
  | 'home-smile'
  | 'mailbox'
  | 'shield-check'
  | 'user'
  | 'lock'
  | 'arrow-right'
  | 'user-plus'
  | 'stars'
  | 'alert-triangle'
  | 'check-circle'
  | 'calendar'
  | 'printer'
  | 'pill'
  | 'plus-circle'
  | 'verified'
  | 'edit'
  | 'chevron-down'
  | 'notes';

const PATHS: Readonly<Record<IconName, ReactNode>> = {
  'heart-pulse': (
    <>
      <path d="M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9z" />
      <path d="M3.5 12H8l1.5-3 3 6 1.5-3h4.5" />
    </>
  ),
  'home-smile': (
    <>
      <path d="M3 11l9-8 9 8" />
      <path d="M5 10v10h14V10" />
      <path d="M9 15c1.5 1.6 4.5 1.6 6 0" />
    </>
  ),
  mailbox: (
    <>
      <path d="M3 17V9a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v8z" />
      <path d="M2 17h20M17 9h3a2 2 0 0 1 2 2v6" />
      <path d="M9 17v4M7 9h6" />
    </>
  ),
  'shield-check': (
    <>
      <path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z" />
      <path d="M8.5 12l2.5 2.5 4.5-5" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" />
    </>
  ),
  lock: (
    <>
      <rect x="4" y="10" width="16" height="11" rx="3" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14.5v2.5" />
    </>
  ),
  'arrow-right': <path d="M5 12h14M13 6l6 6-6 6" />,
  'user-plus': (
    <>
      <circle cx="10" cy="8" r="4" />
      <path d="M2 21c0-4 3.6-6 8-6 1.5 0 2.800.2 4 .7M19 14v6M16 17h6" />
    </>
  ),
  stars: <path d="M12 3l2 5.5L19.5 10 14 12l-2 5.5L10 12 4.500 10 10 8.500zM19 16l.8 2.200L22 19l-2.200.8L19 22l-.8-2.200L16 19l2.200-.8z" />,
  'alert-triangle': (
    <>
      <path d="M12 3l10 18H2z" />
      <path d="M12 10v5M12 18v.01" />
    </>
  ),
  'check-circle': (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.500l3 3 5-6" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  printer: (
    <>
      <path d="M7 9V3h10v6" />
      <rect x="3" y="9" width="18" height="9" rx="2" />
      <path d="M7 14h10v7H7z" />
    </>
  ),
  pill: (
    <>
      <rect x="2.500" y="8.500" width="19" height="7" rx="3.500" transform="rotate(-45 12 12)" />
      <path d="M8.500 8.500l7 7" />
    </>
  ),
  'plus-circle': (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  verified: (
    <>
      <path d="M12 2.500l2.800 2 3.400-.2 1 3.300 2.800 2-1.200 3.200 1.200 3.200-2.800 2-1 3.300-3.400-.2-2.800 2-2.800-2-3.400.2-1-3.300-2.800-2L4.200 12 3 8.800l2.800-2 1-3.300 3.400.2z" />
      <path d="M8.500 12.200l2.500 2.500 4.500-5" />
    </>
  ),
  edit: (
    <>
      <path d="M4 20h4L19 9a2.800 2.800 0 0 0-4-4L4 16z" />
      <path d="M13.500 6.500l4 4" />
    </>
  ),
  'chevron-down': <path d="M6 9l6 6 6-6" />,
  notes: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="3" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </>
  ),
};

export function Icon({ name, className = 'h-5 w-5' }: { readonly name: IconName; readonly className?: string }): JSX.Element {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      {PATHS[name]}
    </svg>
  );
}
