/**
 * Barra superior de las vistas públicas (draft 9 de Superdesign, 019 feedback G1): logo Tipi sobre franja blanca translúcida con filete inferior. Sin menú ni enlaces (las vistas públicas no navegan);
 * el logo es fondo CSS local con nombre accesible «Tipi» (sin `<img>`: la ficha de emergencia y el resumen compartido no admiten imágenes).
 *
 * @implements REQ-PUB19-001, REQ-NAV24-001
 */
import { BRAND_NAME } from '../brand.ts';
import { BetaBadge } from './BetaBadge.tsx';

export function PublicHeader({ width = 'max-w-4xl' }: { readonly width?: 'max-w-xl' | 'max-w-2xl' | 'max-w-4xl' }): JSX.Element {
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/80 px-6 py-4 backdrop-blur-md print:hidden">
      <div className={`mx-auto flex w-full ${width} items-center gap-2`}>
        {/* 024 (T4091, REQ-NAV24-001): el logo es un enlace a `/` sin parámetros y sin `Referer` (páginas con token: enlace de veterinario, ficha del QR, cuidador). Ancla simple: estas vistas se sirven sin Router. */}
        <a href="/" referrerPolicy="no-referrer" aria-label={BRAND_NAME} className="inline-block shrink-0 rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">
          <div role="img" aria-label={BRAND_NAME} className="h-10 w-28 bg-[url('/brand/tipi-logo-horizontal.svg')] bg-contain bg-left bg-no-repeat" />
        </a>
        <BetaBadge />
      </div>
    </header>
  );
}
