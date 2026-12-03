/**
 * Barra superior de las vistas públicas (draft 9 de Superdesign, 019 feedback G1): logo Tipi sobre franja blanca translúcida con filete inferior. Sin menú ni enlaces (las vistas públicas no navegan);
 * el logo es fondo CSS local con nombre accesible «Tipi» (sin `<img>`: la ficha de emergencia y el resumen compartido no admiten imágenes).
 *
 * @implements REQ-PUB19-001
 */
import { BRAND_NAME } from '../brand.ts';
import { BetaBadge } from './BetaBadge.tsx';

export function PublicHeader({ width = 'max-w-4xl' }: { readonly width?: 'max-w-xl' | 'max-w-2xl' | 'max-w-4xl' }): JSX.Element {
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/80 px-6 py-4 backdrop-blur-md print:hidden">
      <div className={`mx-auto flex w-full ${width} items-center gap-2`}>
        <div role="img" aria-label={BRAND_NAME} className="h-10 w-28 shrink-0 bg-[url('/brand/tipi-logo-horizontal.svg')] bg-contain bg-left bg-no-repeat" />
        <BetaBadge />
      </div>
    </header>
  );
}
