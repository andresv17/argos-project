/**
 * Cambio VOLUNTARIO de contraseña dentro del portal (021, Bloque O, T3124; REQ-ADM21-012, DD-21-23). El botón solo aparece si la cuenta tiene acceso con contraseña (`authMethods.password` del perfil
 * propio); la ruta del servidor solo atiende sesiones por contraseña y la interfaz lo explica si no es el caso. Abre la misma vista del cambio obligatorio, pidiendo la contraseña actual.
 *
 * @implements REQ-ADM21-012
 */
import { useEffect, useRef, useState } from 'react';
import { ChangePasswordForm } from './ChangePasswordForm.tsx';
import { OUTLINE_BUTTON } from './PasswordField.tsx';
import { getOwnProfile } from './profile-api.ts';

export function PasswordChangeLauncher({ onSessionLost }: { readonly onSessionLost: () => void }): JSX.Element | null {
  const [hasPassword, setHasPassword] = useState(false);
  const [open, setOpen] = useState(false);
  const lostRef = useRef(onSessionLost);
  lostRef.current = onSessionLost;
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let alive = true;
    void getOwnProfile().then((result) => {
      if (!alive) return;
      if (result.kind === 'OK') setHasPassword(result.value.profile.authMethods.password);
      else if (result.kind === 'SESSION_LOST') lostRef.current();
    });
    return () => {
      alive = false;
    };
  }, []);
  if (!hasPassword) return null;
  return (
    <section aria-labelledby="pw-launch-title" className="mt-4 max-w-xl rounded-2xl border border-hairline bg-white p-5">
      <h2 id="pw-launch-title" className="text-base font-semibold text-text-primary">
        Tu contraseña
      </h2>
      {open ? (
        <div className="mt-3 grid gap-3">
          <ChangePasswordForm mode="voluntary" onSessionLost={onSessionLost} />
          <div>
            <button
              type="button"
              className={OUTLINE_BUTTON}
              onClick={() => {
                setOpen(false);
                triggerRef.current?.focus();
              }}
            >
              Cerrar
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3">
          <button ref={triggerRef} type="button" className={OUTLINE_BUTTON} onClick={() => setOpen(true)}>
            Cambiar contraseña
          </button>
        </div>
      )}
    </section>
  );
}
