/**
 * Version de Novedades vista (feature 023, Bloque J, T3714; REQ-NOV23-003, D23-15): UNICA escritura de `localStorage` de la SPA. Guarda SOLO la version MAYOR.MENOR.PARCHE mas reciente que el visitante abrio
 * en `/novedades` (clave `tipi.novedades.visto`): ningun texto, identidad ni marca de tiempo. Todo acceso va en `try/catch` (modo privado, cuota, Safari): si falla, no hay indicador y nada se rompe.
 * Se escribe al ABRIR `/novedades`, nunca al pintar el pie. Un evento propio avisa al pie (misma pestana); `storage` avisa a las demas.
 *
 * @implements REQ-NOV23-003
 */
import { useEffect, useState } from 'react';
import { compareVersions, hasNewMinorOrMajor, isSemver } from '../../domain/novedades/novedades.ts';

export const NOVEDADES_SEEN_KEY = 'tipi.novedades.visto';
export const NOVEDADES_SEEN_EVENT = 'tipi:novedades-visto';

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Version vista guardada; `null` si no hay, no es una version o el almacenamiento no esta disponible. */
export function readSeenVersion(): string | null {
  try {
    const value = storage()?.getItem(NOVEDADES_SEEN_KEY) ?? null;
    return value !== null && isSemver(value) ? value : null;
  } catch {
    return null;
  }
}

/** Marca `version` como vista si es mayor que la guardada (abrir una version vieja no apaga lo nuevo). Silencioso si no se puede escribir. */
export function markVersionSeen(version: string): void {
  if (!isSemver(version)) return;
  try {
    const store = storage();
    if (store === null) return;
    const current = readSeenVersion();
    if (current !== null && compareVersions(current, version) >= 0) return;
    store.setItem(NOVEDADES_SEEN_KEY, version);
    window.dispatchEvent(new Event(NOVEDADES_SEEN_EVENT));
  } catch {
    // sin almacenamiento: sin indicador, sin error
  }
}

/** `true` si la ultima version publicada es MENOR o MAYOR respecto de la vista (un parche no lo enciende). El primer render es siempre `false`. */
export function useNovedadesIndicator(latest: string | null): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const refresh = (): void => setOn(hasNewMinorOrMajor(latest, readSeenVersion()));
    refresh();
    window.addEventListener(NOVEDADES_SEEN_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(NOVEDADES_SEEN_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [latest]);
  return on;
}
