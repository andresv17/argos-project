/**
 * Historial de los últimos 10 usuarios aceptados en `/admin → Solicitudes` (023, Bloque C, T3576, [GH:#164]; prototipo T3571): usuario, fecha de solicitud y fecha de aceptación. Solo aceptaciones reales (las cuentas
 * anteriores al flujo de aprobación no figuran). Para buscar a cualquier otra persona está «Gestión de usuarios». Sin correo, fecha de nacimiento ni edad.
 *
 * @implements REQ-USR23-006
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBubble } from './StatusBubble.tsx';
import { fetchAccepted, type AcceptedItem } from './users-api.ts';
import { formatInstant } from './users-view.ts';

type State = 'loading' | 'ready' | 'error';

/** `refreshKey`: al cambiar (p. ej. tras aprobar una solicitud en el panel hermano) se vuelve a cargar la lista sin recargar la página. */
export function AcceptedHistory({ onSessionLost: onSessionLostProp, refreshKey = 0 }: { readonly onSessionLost: () => void; readonly refreshKey?: number }): JSX.Element {
  const lostRef = useRef(onSessionLostProp);
  lostRef.current = onSessionLostProp;
  const [items, setItems] = useState<readonly AcceptedItem[]>([]);
  const [state, setState] = useState<State>('loading');

  const load = useCallback(async (): Promise<void> => {
    setState('loading');
    const result = await fetchAccepted();
    if (result.kind === 'OK') {
      setItems(result.value);
      setState('ready');
    } else if (result.kind === 'SESSION_LOST') lostRef.current();
    else setState('error');
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  return (
    <section aria-labelledby="accepted-heading" className="mt-6 max-w-3xl lg:max-w-none rounded-3xl border border-hairline bg-white p-6 shadow-sm md:p-8">
      <h3 id="accepted-heading" className="text-xl font-semibold text-midnight">
        Últimos 10 aceptados
      </h3>
      <div aria-busy={state === 'loading' ? 'true' : undefined}>
        {state === 'loading' ? <p className="mt-3 text-base text-text-primary">Cargando historial…</p> : null}
        {state === 'error' ? (
          <div className="mt-3 grid gap-3">
            <StatusBubble variant="error">No se pudo cargar el historial de aceptados.</StatusBubble>
            <button type="button" className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-midnight bg-white px-5 text-sm font-semibold text-midnight focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 sm:w-auto" onClick={() => void load()}>
              Reintentar
            </button>
          </div>
        ) : null}
        {state === 'ready' && items.length === 0 ? <p className="mt-3 text-base text-text-primary">Todavía no hay aceptaciones registradas.</p> : null}
        {state === 'ready' && items.length > 0 ? (
          <>
            <div className="mt-3 hidden grid-cols-3 gap-3 border-b border-hairline pb-2 text-sm font-semibold text-text-muted lg:grid" aria-hidden="true">
              <span>Usuario</span>
              <span>Solicitud</span>
              <span>Aceptación</span>
            </div>
            <ol className="list-none p-0" aria-labelledby="accepted-heading">
              {items.map((item, index) => (
                <li key={`${item.username}-${item.acceptedAt}-${index}`} className="grid min-w-0 gap-1 border-t border-hairline py-3 first:border-t-0 lg:grid-cols-3 lg:gap-3">
                  <p className="min-w-0 break-words text-base font-semibold text-text-primary">{item.username}</p>
                  <p className="text-sm text-text-muted">
                    <span className="lg:sr-only">Solicitud: </span>
                    <time dateTime={item.requestedAt} className="tabular-nums">
                      {formatInstant(item.requestedAt)}
                    </time>
                  </p>
                  <p className="text-sm text-text-muted">
                    <span className="lg:sr-only">Aceptación: </span>
                    <time dateTime={item.acceptedAt} className="tabular-nums">
                      {formatInstant(item.acceptedAt)}
                    </time>
                  </p>
                </li>
              ))}
            </ol>
            <p className="mt-3 border-t border-hairline pt-3 text-sm text-text-muted">Se muestran los 10 más recientes. Para buscar a cualquier otra persona usa «Gestión de usuarios».</p>
          </>
        ) : null}
      </div>
    </section>
  );
}
