/**
 * Piezas visuales compartidas del portal secundario (Feature 019, bloque C; drafts de Superdesign 3..8): cabecera con degradado (`hero-gradient-radial`) con burbuja lime, título,
 * descripción y brillo decorativo, y las clases de tarjeta de vidrio. Solo presentación: los textos los pone cada pantalla.
 *
 * @implements REQ-SEC19-001
 */
import type { ReactNode } from 'react';

/** Tarjeta de vidrio de los drafts (`glass-card`: blanco 70 %, borde blanco 80 %, desenfoque 12 px). */
export const GLASS_CARD = 'border border-white/80 bg-white/70 shadow-xl supports-[backdrop-filter]:backdrop-blur-md';
/** Etiqueta de sección de los drafts (`text-[10px]`, sin mayúsculas por Q19-04); midnight/60 por contraste AA. */
export const SECTION_LABEL = 'text-[10px] font-semibold tracking-widest text-midnight/60';
/** Burbuja lime de cabecera (V4): fondo lime, texto forest. */
export const HERO_BUBBLE = 'rounded-full bg-lime px-3 py-1 text-[10px] font-semibold tracking-widest text-forest shadow-lg';

/** Clase del `h1` dentro de la cabecera con degradado. */
export const HERO_TITLE = 'font-display text-4xl tracking-tight text-white sm:text-5xl md:text-6xl';

/** Cabecera de pantalla con degradado: burbuja opcional, `h1`, descripción opcional y contenido extra (p. ej. acciones). */
export function PortalHero({ heading, bubble, children, description, align = 'center', tone = 'gradient' }: {
  /** `midnight` = fondo liso (draft 6, álbum); por defecto el degradado radial. */
  readonly tone?: 'gradient' | 'midnight';
  /** El `h1` de la pantalla (cada pantalla escribe su título con `HERO_TITLE`). */
  readonly heading: ReactNode;
  readonly bubble?: ReactNode;
  readonly description?: string;
  readonly children?: ReactNode;
  readonly align?: 'center' | 'start';
}): JSX.Element {
  return (
    <section className={`relative mb-8 flex min-h-[220px] flex-col ${align === 'center' ? 'justify-center' : 'justify-start'} overflow-hidden rounded-hero ${tone === 'midnight' ? 'bg-midnight' : 'bg-hero-gradient-radial'} p-6 shadow-2xl shadow-midnight/30 sm:p-10 md:p-14`}>
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-lime/5 blur-3xl" />
      <div className="relative z-10 grid min-w-0 gap-3">
        {bubble === undefined ? null : <div className="flex flex-wrap items-center gap-3">{bubble}</div>}
        {heading}
        {description === undefined ? null : <p className="max-w-2xl text-lg leading-relaxed text-white/70">{description}</p>}
        {children}
      </div>
    </section>
  );
}
