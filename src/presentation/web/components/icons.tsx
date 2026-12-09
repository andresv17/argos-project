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
  | 'notes'
  | 'inbox'
  | 'trash'
  | 'check'
  | 'download'
  | 'file-json'
  | 'upload-cloud'
  | 'info'
  | 'chevron-left'
  | 'plus'
  | 'image-plus'
  | 'camera-off'
  | 'key'
  | 'users'
  | 'tent'
  | 'camera'
  | 'map-pin'
  | 'share'
  | 'lightbulb';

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
  inbox: (
    <>
      <path d="M22 12h-6l-2 3h-4l-2-3H2" />
      <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
    </>
  ),
  trash: (
    <>
      <path d="M3 6h18" />
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  check: <path d="M20 6 9 17l-5-5" />,
  download: (
    <>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m7 10 5 5 5-5" />
      <path d="M12 15V3" />
    </>
  ),
  'file-json': (
    <>
      <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
      <path d="M14 2v6h6" />
      <path d="M10 12a1 1 0 0 0-1 1v1a1 1 0 0 1-1 1 1 1 0 0 1 1 1v1a1 1 0 0 0 1 1" />
      <path d="M14 18a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1 1 1 0 0 1-1-1v-1a1 1 0 0 0-1-1" />
    </>
  ),
  'upload-cloud': (
    <>
      <path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2" />
      <path d="M12 12v9" />
      <path d="m16 16-4-4-4 4" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4M12 8h.01" />
    </>
  ),
  'chevron-left': <path d="m15 18-6-6 6-6" />,
  plus: <path d="M5 12h14M12 5v14" />,
  'image-plus': (
    <>
      <path d="M16 5h6M19 2v6" />
      <path d="M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
      <circle cx="9" cy="9" r="2" />
    </>
  ),
  'camera-off': (
    <>
      <path d="M2 2l20 20" />
      <path d="M7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 1.73-1" />
      <path d="M9.5 4h5L17 7h3a2 2 0 0 1 2 2v7.5" />
      <path d="M14.121 15.121A3 3 0 1 1 9.88 10.88" />
    </>
  ),
  camera: (
    <>
      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  key: (
    <>
      <path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4" />
      <path d="m21 2-9.6 9.6" />
      <circle cx="7.5" cy="15.5" r="5.5" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  'map-pin': (
    <>
      <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z" />
      <circle cx="12" cy="10" r="3" />
    </>
  ),
  share: (
    <>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
    </>
  ),
  lightbulb: (
    <>
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1v1h5v-1c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
    </>
  ),
  tent: (
    <>
      <path d="M3.5 21 14 3M20.5 21 10 3" />
      <path d="M15.5 21 12 15l-3.5 6M2 21h20" />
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
