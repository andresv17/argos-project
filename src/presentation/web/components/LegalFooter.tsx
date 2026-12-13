/**
 * Pie global de las pantallas autenticadas (013, Bloque C, #86; D13-07): dos enlaces a las páginas legales públicas (más el enlace discreto «Novedades», 023 T3714), último hijo del marco único de `AppShell`.
 * Componente puro: sin sesión, sin API, sin estado. Estilo del acta de /sati (sati-013-bloqueC-2026-11-28): objetivo táctil `min-h-12` (48 px, 017 DEUDA-017-INFO-T2364), foco visible y `flex-wrap` sin desborde a 320 px.
 *
 * @implements REQ-NAV13-001, NFR-013-001, SC-013-004
 */
import { Link } from 'react-router-dom';
import { AppVersion } from './AppVersion.tsx';
import { NovedadesFooterLink } from './NovedadesFooterLink.tsx';

/** Enlace legal del pie (J4: la sección «Legal» de `/cuenta` se retiró; los dos enlaces viven solo aquí). */
export const LEGAL_LINK_CLASS =
  'inline-flex min-h-12 items-center text-sm text-text-muted underline underline-offset-4 hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

export const LEGAL_LINKS: ReadonlyArray<{ readonly to: string; readonly label: string }> = [
  { to: '/terminos', label: 'Términos de uso' },
  { to: '/privacidad', label: 'Política de privacidad' },
];

export function LegalFooter(): JSX.Element {
  return (
    <footer className="mt-6 border-t border-slate-200 pt-4">
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1">
        <nav aria-label="Legal">
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-1">
            {LEGAL_LINKS.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className={LEGAL_LINK_CLASS}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {/* 023 (T3714, REQ-NOV23-003): enlace discreto a las novedades, con el indicador de version nueva; vive en su propio componente para que este pie siga siendo puro. */}
        <NovedadesFooterLink />
      </div>
      <AppVersion />
    </footer>
  );
}
