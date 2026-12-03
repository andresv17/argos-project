/**
 * Iconos lineales de /admin (Feature 019, drafts 13 y 14): trazos propios y locales (sin iconify ni recurso externo), decorativos (`aria-hidden`).
 *
 * @implements REQ-VIS19-002
 */
const PATHS = {
  settings: 'M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
  gauge: 'M12 14l4-4M3.34 19a10 10 0 1 1 17.32 0',
  terminal: 'M4 17l6-6-6-6M12 19h8',
  qr: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v0M14 20h0M20 20h1',
  refresh: 'M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5',
  printer: 'M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z',
  external: 'M15 3h6v6M10 14L21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
} as const;

export type AdminIconName = keyof typeof PATHS;

export function AdminIcon({ name, className = 'h-5 w-5' }: { readonly name: AdminIconName; readonly className?: string }): JSX.Element {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d={PATHS[name]} />
    </svg>
  );
}
