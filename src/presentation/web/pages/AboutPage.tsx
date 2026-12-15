/**
 * Página pública «Acerca de» (`/acerca-de`, feature 010, T1431; REQ-ACE10-001, D10-07, EDGE-010-004). Esta página no consulta la sesión ni envía credenciales y no redirige
 * a login con una cookie caducada; la elección de marco con sesión la hace `AboutRoute` (019). La lectura de `GET /api/about` es un efecto del cliente. Foto responsiva con `alt` accesible, estado vacío y Markdown renderizado sin inyectar HTML.
 *
 * @implements REQ-ACE10-001, REQ-ACE10-002, EDGE-010-004, D10-07, SC-010-027, EDGE-024-015, REQ-ABO24-002, SC-024-009
 */
import { useEffect, useState } from 'react';
import { readAboutSwr } from '../about-cache.ts';
import { AboutMarkdownView } from '../about-markdown-view.tsx';
import { BackLink } from '../components/BackNav.tsx';
import { PublicHeader } from '../components/PublicHeader.tsx';
import { StatusBubble } from '../components/StatusBubble.tsx';
import { sessionCache } from '../swr-cache.ts';

interface PublicAbout {
  readonly bodyMarkdown: string;
  readonly photoUrl: string | null;
  readonly photoAlt: string;
}
type State = { readonly kind: 'loading' } | { readonly kind: 'error' } | { readonly kind: 'ready'; readonly about: PublicAbout };

const PHOTO_URL = /^\/api\/about\/photo(\?v=[0-9]+)?$/;

export function parsePublicAbout(body: unknown): PublicAbout | null {
  if (typeof body !== 'object' || body === null) return null;
  const { bodyMarkdown, photoUrl, photoAlt } = body as Record<string, unknown>;
  if (typeof bodyMarkdown !== 'string' || typeof photoAlt !== 'string') return null;
  if (photoUrl !== null && (typeof photoUrl !== 'string' || !PHOTO_URL.test(photoUrl))) return null;
  return { bodyMarkdown, photoUrl, photoAlt };
}

/**
 * 024 (T4081, REQ-ABO24-002, EDGE-024-015): ante `onError` (imagen eliminada o URL rota) el contenedor completo (foto y pie) se oculta; no se reutiliza el fallback de Escenas ni el icono de imagen rota.
 * El `key` por URL reinicia el fallo cuando llega una foto nueva.
 */
export function AboutPhoto({ url, alt }: { readonly url: string; readonly alt: string }): JSX.Element | null {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    // 020 (T2777, REQ-MED20-005, Q20-02): el texto de la foto también se muestra como pie visible; sin pie (vacío) no hay <figcaption>.
    <figure className="m-0 grid min-w-0 gap-2">
      <img src={url} alt={alt} decoding="async" onError={() => setFailed(true)} className="h-auto max-h-[28rem] w-full rounded-2xl object-cover" />
      {alt.trim() === '' ? null : <figcaption className="text-sm text-text-muted [overflow-wrap:anywhere]">{alt}</figcaption>}
    </figure>
  );
}

/** Contenido publicado (foto con `alt` tal cual, vacío = decorativa, H-ARCH-ACE-ALT, + texto). Exportado para probar el marcado sin efectos. */
export function AboutContent({ about }: { readonly about: PublicAbout }): JSX.Element {
  return (
      <div className="grid gap-4 [&>*]:min-w-0">
        {about.photoUrl !== null ? <AboutPhoto key={about.photoUrl} url={about.photoUrl} alt={about.photoAlt} /> : null}
        <div className="about-text grid min-w-0 gap-3 text-base leading-relaxed [overflow-wrap:anywhere] [&>*]:min-w-0 [&_a]:rounded-sm [&_a:focus]:outline-none [&_a:focus-visible]:ring-2 [&_a:focus-visible]:ring-terracota [&_a:focus-visible]:ring-offset-2 [&_a]:font-semibold [&_a]:text-primary [&_a]:underline [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:text-xl [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6">
          <AboutMarkdownView source={about.bodyMarkdown} headingOffset={1} />
        </div>
      </div>
  );
}

/**
 * `variant="public"` (por defecto): página sin sesión, con `PublicHeader` y enlace de regreso. `variant="portal"` (019, feedback de Neo): la monta `AboutRoute` dentro de `AppShell` (que ya trae
 * encabezado, navegación y `<main id="main-content">`), así que solo dibuja título y cuadro. En ambas el título va FUERA del cuadro blanco (draft 10) y el cuadro contiene el texto.
 */
export function AboutPage({ variant = 'public' }: { readonly variant?: 'public' | 'portal' } = {}): JSX.Element {
  const [state, setState] = useState<State>({ kind: 'loading' });
  useEffect(() => {
    let active = true;
    // 022 (T3235, REQ-PUL22-004): segunda apertura pinta el texto en memoria al instante y revalida (ETag/304 en el servidor); un error sin dato previo muestra el aviso.
    void readAboutSwr({
      cache: sessionCache,
      fetcher: async () => {
        const response = await fetch('/api/about', { method: 'GET', credentials: 'omit', headers: { Accept: 'application/json' } });
        const about = response.status === 200 ? parsePublicAbout(await response.json()) : null;
        if (about === null) throw new Error('about');
        return about;
      },
      onData: (about) => {
        if (active) setState({ kind: 'ready', about });
      },
    }).then((result) => {
      if (!result.ok && active) setState((current) => (current.kind === 'ready' ? current : { kind: 'error' }));
    });
    return () => {
      active = false;
    };
  }, []);

  const about = state.kind === 'ready' ? state.about : null;
  const empty = about !== null && about.bodyMarkdown.trim() === '' && about.photoUrl === null;
  const portal = variant === 'portal';
  const Body = portal ? 'div' : 'main';
  const back = portal ? <BackLink to="/">Volver a Mascotas</BackLink> : <BackLink to="/login">Volver a Tipi</BackLink>;
  // 021 (T3032, REQ-PER21-006): con sesión el retorno es «Volver a Mascotas» y va como PRIMER hijo directo del contenedor a todo el ancho, igual que en Solicitudes/Hogares/Perfil/Respaldo
  // (misma posición, sin estilos propios); la columna de lectura max-w-3xl solo envuelve el contenido y no desplaza el enlace hacia el centro. Sin sesión se conserva «Volver a Tipi» hacia /login.
  return (
    <div lang="es" className={portal ? 'grid min-w-0 gap-4' : 'min-h-screen'}>
      {portal ? back : <PublicHeader width="max-w-4xl" />}
      <div className={portal ? 'mx-auto w-full max-w-3xl' : 'mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10'}>
        {portal ? null : <div className="mb-4">{back}</div>}
        <Body {...(portal ? {} : { id: 'main-content' })} className="grid gap-6 break-words text-text-primary">
          <div className="flex items-center gap-4">
            <img src="/brand/tipi-simbolo.svg" alt="" aria-hidden="true" className="h-12 w-12" />
            <h1 className="font-display text-4xl tracking-tight text-primary">Acerca de Tipi</h1>
          </div>
          <div className="rounded-[2.5rem] border border-white bg-white p-6 shadow-glass sm:p-8 md:p-12">
            {state.kind === 'loading' ? (
              <p role="status" className="text-base text-text-muted">
                Leyendo la información…
              </p>
            ) : null}
            {state.kind === 'error' ? (
              <StatusBubble variant="error">No se pudo cargar esta página. Inténtalo de nuevo más tarde.</StatusBubble>
            ) : null}
            {empty ? <p className="text-base text-text-muted">Aún no hay información publicada. Vuelve pronto.</p> : null}
            {about !== null && !empty ? <AboutContent about={about} /> : null}
          </div>
        </Body>
      </div>
    </div>
  );
}
