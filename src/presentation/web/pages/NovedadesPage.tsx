/**
 * Pagina publica `/novedades` y `/novedades/v1-4-0` (feature 023, Bloque J, T3713, [GH:#113]; prototipo `claude/prototipos-023-novedades/`; REQ-NOV23-001, REQ-NOV23-004, D23-15, EDGE-023-012).
 * Sin sesion: no llama a la API ni envia credenciales; el contenido sale de `content/novedades.json` empaquetado (las 10 mas recientes). Con sesion viva se pinta dentro de `AppShell` via `PortalLayout`, igual que `/acerca-de`.
 * Vistas: lista (la ultima resaltada), version abierta (anterior, siguiente y todas), estado vacio y «No encontramos esa version». Sin formulario de correo: el alta y la baja de la lista NOVEDADES viven en Mi cuenta y en el correo (D23-26).
 * Texto plano: nada se inyecta como HTML. Abrir la lista (o una version) marca la version como vista (`novedades-seen.ts`).
 *
 * @implements REQ-NOV23-001, REQ-NOV23-004, EDGE-023-012
 */
import { useEffect, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatCivilDate, slugToVersion, versionToSlug, visibleNovedades, type NovedadEntry } from '../../../domain/novedades/novedades.ts';
import { NOVEDADES } from '../../../domain/novedades/novedades-content.ts';
import { BackLink } from '../components/BackNav.tsx';
import { PublicHeader } from '../components/PublicHeader.tsx';
import { markVersionSeen } from '../novedades-seen.ts';
import { useSession } from '../session.tsx';

export const NOVEDADES_TEXT = {
  title: 'Novedades de Tipi',
  lead: 'Lo nuevo que hicimos para cuidar mejor a tu mascota. Sin tecnicismos.',
  listLabel: 'Versiones publicadas',
  latestTag: 'Última versión',
  more: 'Leer más',
  emptyTitle: 'Todavía no hay novedades',
  empty: 'Cuando publiquemos algo nuevo, lo vas a ver aquí. Vuelve pronto.',
  notFoundTitle: 'No encontramos esa versión',
  notFound: 'Esa versión no existe o ya no está en la lista.',
  all: 'Ver todas las novedades',
  older: 'Versión anterior',
  newer: 'Versión siguiente',
  subscribeTitle: '¿Quieres enterarte cuando haya algo nuevo?',
  subscribe: 'Puedes recibir un correo cuando publiquemos una versión. Es opcional y está apagado hasta que lo actives.',
  subscribeAccount: 'Gestionar mi suscripción en Mi cuenta',
  subscribeLogin: 'Inicia sesión para gestionarlo',
  unsubscribe: 'Para dejar de recibirlas, usa «Darte de baja» al pie de cualquier correo de novedades. Un clic y listo.',
} as const;

const LINK = 'inline-flex min-h-11 items-center rounded-sm font-semibold text-primary underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON = 'inline-flex min-h-12 items-center justify-center rounded-full border-2 border-primary px-5 py-2 text-center text-base font-bold text-primary hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON_PRIMARY = 'inline-flex min-h-12 items-center justify-center rounded-full border-2 border-midnight bg-midnight px-5 py-2 text-center text-base font-bold text-white hover:bg-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

export type NovedadesRoute = { readonly kind: 'list' } | { readonly kind: 'version'; readonly entry: NovedadEntry; readonly older: NovedadEntry | null; readonly newer: NovedadEntry | null } | { readonly kind: 'not-found' };

/** Resuelve la ruta: sin parametro = lista; con parametro, la version si esta entre las mostradas; cualquier otra cosa = «no encontramos esa version». */
export function resolveNovedadesRoute(entries: readonly NovedadEntry[], slug: string | undefined): NovedadesRoute {
  if (slug === undefined) return { kind: 'list' };
  const shown = visibleNovedades(entries);
  const version = slugToVersion(slug);
  const index = version === null ? -1 : shown.findIndex((entry) => entry.version === version);
  if (index < 0) return { kind: 'not-found' };
  return { kind: 'version', entry: shown[index]!, newer: index > 0 ? shown[index - 1]! : null, older: shown[index + 1] ?? null };
}

function VersionMeta({ entry, latest }: { readonly entry: NovedadEntry; readonly latest: boolean }): JSX.Element {
  const date = formatCivilDate(entry.date);
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-text-muted">
      <span className="inline-flex min-h-7 items-center rounded-full bg-primary px-3 text-sm font-bold text-white">Versión {entry.version}</span>
      {latest ? <span className="inline-flex min-h-7 items-center rounded-full border border-primary bg-white px-3 text-sm font-bold text-primary">{NOVEDADES_TEXT.latestTag}</span> : null}
      {date === null ? null : <time dateTime={entry.date}>{date}</time>}
    </p>
  );
}

function SubscribeBlock({ authenticated }: { readonly authenticated: boolean }): JSX.Element {
  return (
    <section aria-labelledby="novedades-subscribe" className="grid gap-2 rounded-2xl border border-hairline bg-clay p-4">
      <h2 id="novedades-subscribe" className="text-base font-bold text-primary">
        {NOVEDADES_TEXT.subscribeTitle}
      </h2>
      <p className="text-base text-text-primary">{NOVEDADES_TEXT.subscribe}</p>
      {authenticated ? (
        <Link to="/cuenta?tab=preferencias" className={LINK}>
          {NOVEDADES_TEXT.subscribeAccount}
        </Link>
      ) : (
        <Link to="/login" className={LINK}>
          {NOVEDADES_TEXT.subscribeLogin}
        </Link>
      )}
      <p className="text-sm text-text-muted">{NOVEDADES_TEXT.unsubscribe}</p>
    </section>
  );
}

/** Contenido de la pagina (puro: se puede pintar sin efectos). El `h1` recibe el foco al cambiar de vista desde `NovedadesPage`. */
export function NovedadesView({ entries, route, authenticated, headingRef }: { readonly entries: readonly NovedadEntry[]; readonly route: NovedadesRoute; readonly authenticated: boolean; readonly headingRef?: React.Ref<HTMLHeadingElement> }): JSX.Element {
  const shown = visibleNovedades(entries);
  const h1 = 'font-display text-3xl tracking-tight text-primary outline-none sm:text-4xl';
  if (route.kind === 'not-found') {
    return (
      <div className="grid gap-4">
        <div role="status" className="grid gap-2 rounded-2xl border border-dashed border-slate-500 bg-white p-6 text-center">
          <h1 ref={headingRef} tabIndex={-1} className={h1}>
            {NOVEDADES_TEXT.notFoundTitle}
          </h1>
          <p className="text-base text-text-primary">{NOVEDADES_TEXT.notFound}</p>
        </div>
        <Link to="/novedades" className={BUTTON_PRIMARY}>
          {NOVEDADES_TEXT.all}
        </Link>
      </div>
    );
  }
  if (route.kind === 'version') {
    const { entry, older, newer } = route;
    return (
      <article className="grid gap-4" aria-labelledby="novedades-version-title">
        <VersionMeta entry={entry} latest={shown[0]?.version === entry.version} />
        <h1 id="novedades-version-title" ref={headingRef} tabIndex={-1} className={h1}>
          {entry.headline}
        </h1>
        <p className="text-base leading-relaxed text-text-primary">{entry.summary}</p>
        {entry.sections.map((section) => (
          <section key={section.heading} className="grid gap-2">
            <h2 className="text-lg font-bold text-primary">{section.heading}</h2>
            {section.items.length === 1 ? (
              <p className="text-base leading-relaxed text-text-primary">{section.items[0]}</p>
            ) : (
              <ul className="list-disc space-y-1.5 pl-6 text-base leading-relaxed text-text-primary">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
        <nav aria-label="Otras versiones" className="grid gap-2 sm:grid-cols-2">
          {older === null ? null : (
            <Link to={`/novedades/${versionToSlug(older.version)}`} rel="prev" className={BUTTON}>
              ← {NOVEDADES_TEXT.older} {older.version}
            </Link>
          )}
          {newer === null ? null : (
            <Link to={`/novedades/${versionToSlug(newer.version)}`} rel="next" className={BUTTON}>
              {NOVEDADES_TEXT.newer} {newer.version} →
            </Link>
          )}
          <Link to="/novedades" className={`${BUTTON_PRIMARY} sm:col-span-2`}>
            {NOVEDADES_TEXT.all}
          </Link>
        </nav>
        <SubscribeBlock authenticated={authenticated} />
      </article>
    );
  }
  return (
    <div className="grid gap-4">
      <h1 ref={headingRef} tabIndex={-1} className={h1}>
        {NOVEDADES_TEXT.title}
      </h1>
      {shown.length === 0 ? (
        <div role="status" className="grid gap-2 rounded-2xl border border-dashed border-slate-500 bg-white p-6 text-center">
          <h2 className="text-lg font-bold text-text-primary">{NOVEDADES_TEXT.emptyTitle}</h2>
          <p className="text-base text-text-primary">{NOVEDADES_TEXT.empty}</p>
        </div>
      ) : (
        <>
          <p className="text-base text-text-primary">{NOVEDADES_TEXT.lead}</p>
          <ul aria-label={NOVEDADES_TEXT.listLabel} className="grid gap-4">
            {shown.map((entry, index) => (
              <li key={entry.version} className={`grid min-w-0 gap-2 rounded-2xl p-4 ${index === 0 ? 'border-2 border-primary bg-accent-soft' : 'border border-hairline bg-white'}`}>
                <VersionMeta entry={entry} latest={index === 0} />
                <h2 className="text-lg font-bold leading-snug text-midnight [overflow-wrap:anywhere]">{entry.headline}</h2>
                <p className="text-base leading-relaxed text-text-primary">{entry.summary}</p>
                <Link to={`/novedades/${versionToSlug(entry.version)}`} className={LINK}>
                  {NOVEDADES_TEXT.more}
                  <span className="sr-only"> sobre la versión {entry.version}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <SubscribeBlock authenticated={authenticated} />
    </div>
  );
}

/** `variant="public"`: pagina sin sesion con `PublicHeader`; `"portal"`: dentro de `AppShell` (ya trae encabezado y `<main id="main-content">`). */
export function NovedadesPage({ variant = 'public', entries = NOVEDADES }: { readonly variant?: 'public' | 'portal'; readonly entries?: readonly NovedadEntry[] } = {}): JSX.Element {
  const { slug } = useParams<{ slug?: string }>();
  const { status } = useSession();
  const route = resolveNovedadesRoute(entries, slug);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const portal = variant === 'portal';
  const routeKey = route.kind === 'version' ? route.entry.version : route.kind;
  useEffect(() => {
    const previous = document.title;
    document.title = route.kind === 'version' ? `Tipi ${route.entry.version} · ${route.entry.headline}` : route.kind === 'not-found' ? 'Versión no encontrada · Tipi' : 'Novedades de Tipi';
    // Abrir la lista marca como vista la ultima version; abrir una version marca esa (nunca baja lo ya visto).
    if (route.kind === 'list') {
      const latest = visibleNovedades(entries)[0];
      if (latest !== undefined) markVersionSeen(latest.version);
    } else if (route.kind === 'version') {
      markVersionSeen(route.entry.version);
    }
    headingRef.current?.focus({ preventScroll: true });
    return () => {
      document.title = previous;
    };
    // `routeKey` identifica la vista; `route` y `entries` se derivan de el y de props estables.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);
  const view = <NovedadesView entries={entries} route={route} authenticated={status === 'AUTHENTICATED'} headingRef={headingRef} />;
  const back = portal ? <BackLink to="/">Volver a Mascotas</BackLink> : <BackLink to="/login">Volver a Tipi</BackLink>;
  return (
    <div lang="es" className={portal ? 'grid min-w-0 gap-4' : 'min-h-screen'}>
      {portal ? back : <PublicHeader width="max-w-4xl" />}
      <div className={portal ? 'mx-auto w-full max-w-3xl' : 'mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10'}>
        {portal ? null : <div className="mb-4">{back}</div>}
        {portal ? (
          <div className="break-words rounded-[2.5rem] border border-white bg-white p-6 text-text-primary shadow-glass sm:p-8">{view}</div>
        ) : (
          <main id="main-content" className="break-words rounded-[2.5rem] border border-white bg-white p-6 text-text-primary shadow-glass sm:p-8">
            {view}
          </main>
        )}
      </div>
    </div>
  );
}
