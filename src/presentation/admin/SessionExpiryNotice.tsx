/**
 * Aviso de caducidad de la sesión de administración a los 25 min (LCK-25, T1269): se programa 5 min antes de `expiresAt` (tope de 30 min) y se anuncia en una región `status`
 * siempre presente. No renueva la sesión ni llama a la API.
 *
 * @implements REQ-ADM9-003, NFR-009-001; LCK-25
 */
import { useEffect, useState } from 'react';
import { StatusBubble } from './StatusBubble.tsx';
import { SESSION_WARNING_TEXT, sessionWarningDelayMs } from './parameters-view.ts';

export function SessionExpiryNotice({ expiresAt }: { readonly expiresAt: string | null }): JSX.Element {
  const [due, setDue] = useState(false);
  useEffect(() => {
    setDue(false);
    if (expiresAt === null) return undefined;
    // nosemgrep: tests.security.sast-rules.argos-no-entropy-outside-adapters — reloj del navegador solo para armar el aviso de expiración (sin entropía ni dato persistido)
    const delay = sessionWarningDelayMs(expiresAt, Date.now());
    if (delay === null) return undefined;
    const timer = window.setTimeout(() => setDue(true), delay);
    return () => window.clearTimeout(timer);
  }, [expiresAt]);
  return (
    <div aria-live="polite" className="mt-4 max-w-3xl">
      {/* 021 (#137): el aviso usa el catálogo (StatusBubble advertencia, role=status); el contenedor persistente solo es la región viva `aria-live`. */}
      {due ? (
        <StatusBubble variant="warning">
          <p data-testid="session-expiry-warning">{SESSION_WARNING_TEXT}</p>
        </StatusBubble>
      ) : null}
    </div>
  );
}
