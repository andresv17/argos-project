/**
 * Vista PÚBLICA `/e/:token` de la ficha QR de emergencia (Feature 012, Bloque D, #32; T1676; REQ-QR12-004, REQ-QR12-009, INV-QR12-002): shell de la SPA, FUERA de la sesión (sin `/auth/me`, sin cookie).
 * Pide `GET /api/emergency/{token}` y muestra nombre, alergias críticas y teléfonos, como TEXTO plano (020, T2756: además la foto principal de la mascota si `photoUrl` no es `null`; sin `<img>` en cualquier otro caso) (sin HTML ni enlazado automático; los teléfonos se muestran sin enlace `tel:`). Cualquier fallo
 * es la misma pantalla «no disponible» (404 uniforme); el 429, «Demasiados intentos». Sin menú, analítica, recursos de terceros ni metaetiquetas `og:`/`twitter:`; el título nunca lleva el token.
 *
 * @implements REQ-PUB19-001, REQ-QR12-004, REQ-QR12-009, INV-QR12-002, SC-012-042, EDGE-020-001
 */
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Icon } from '../components/icons.tsx';
import { FinderContactForm } from '../components/FinderContactForm.tsx';
import { PublicHeader } from '../components/PublicHeader.tsx';
import { EmergencyApiError, fetchEmergencyPublic, type EmergencyPublicView } from '../emergency-api.ts';
import { EMERGENCY_TEXTS, EMERGENCY_UI, publicHeading } from '../emergency-texts.ts';
import type { FinderContactSender } from '../finder-contact-api.ts';

/** Forma cerrada de la ruta de la foto (contrato `emergency-photo.schema.json`): cualquier otra cosa (otro origen, `javascript:`, ruta ajena) se ignora y no se dibuja imagen. */
const PHOTO_URL_PATTERN = /^\/api\/emergency\/[A-Za-z0-9_-]{43}\/photo$/;
export const safeEmergencyPhotoUrl = (photoUrl: string | null | undefined): string | null => (typeof photoUrl === 'string' && photoUrl.length <= 200 && PHOTO_URL_PATTERN.test(photoUrl) ? photoUrl : null);

/**
 * Foto principal de la mascota (020, T2756, REQ-QRF20-002, EDGE-020-001). Sin `photoUrl` (o si la imagen no carga) no hay marco ni texto: queda el símbolo Tipi de siempre.
 * `alt` solo con el nombre público de la mascota; `referrerPolicy: 'no-referrer'`; sin enlace ni descarga.
 */
function PublicPetPhoto({ src, petName, fallback }: { readonly src: string; readonly petName: string; readonly fallback: JSX.Element }): JSX.Element {
  const [failed, setFailed] = useState(false);
  if (failed) return fallback;
  return (
    <div data-testid="emergency-public-photo" className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-white/10 sm:h-24 sm:w-24">
      <img src={src} alt={`Foto de ${petName}`} width={96} height={96} referrerPolicy="no-referrer" decoding="async" draggable={false} onError={() => setFailed(true)} className="h-full w-full object-cover" />
    </div>
  );
}

export type EmergencyPublicState = { readonly kind: 'LOADING' } | { readonly kind: 'READY'; readonly view: EmergencyPublicView } | { readonly kind: 'NOT_FOUND' } | { readonly kind: 'RATE_LIMITED' } | { readonly kind: 'ERROR' };

/** 023 (T3656): el formulario del lector solo se pinta si la pagina aporta el token y que hacer con el 404 uniforme del envio. */
export interface FinderFormProps {
  readonly token: string;
  readonly onUnavailable: () => void;
  readonly sender?: FinderContactSender;
}

export function EmergencyPublicDocument({ state, onRetry, finderForm }: { readonly state: EmergencyPublicState; readonly onRetry?: () => void; readonly finderForm?: FinderFormProps }): JSX.Element {
  if (state.kind === 'LOADING')
    return (
      <main className="mx-auto grid max-w-xl gap-2 p-4 text-slate-800">
        <h1 role="status" className="text-xl font-semibold">
          Cargando…
        </h1>
      </main>
    );
  if (state.kind === 'READY') {
    const { petName, criticalAllergies, contactPhones } = state.view;
    const photoSrc = safeEmergencyPhotoUrl(state.view.photoUrl);
    const symbol = (
      // Draft 9: símbolo Tipi crema (fondo CSS local decorativo; sin `<img>` cuando no hay foto, prueba T1676) en cuadro de 64 px.
      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/10">
        <div aria-hidden="true" className="h-8 w-8 bg-[url('/brand/tipi-simbolo-crema.svg')] bg-contain bg-center bg-no-repeat" />
      </div>
    );
    return (
      <main className="mx-auto max-w-xl p-4 text-white">
        <div className="relative grid gap-8 overflow-hidden rounded-[32px] bg-midnight p-8 shadow-2xl transition-transform hover:-translate-y-1">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-[10px] font-bold tracking-[0.2em] text-white/70">Identificación Crítica</span>
              <h1 className="min-w-0 break-words font-display text-2xl [overflow-wrap:anywhere] sm:text-3xl">{publicHeading(petName)}</h1>
            </div>
            {photoSrc === null ? symbol : <PublicPetPhoto src={photoSrc} petName={petName} fallback={symbol} />}
          </div>
          <section aria-labelledby="pub-allergies" className="grid gap-3">
            <h2 id="pub-allergies" className="flex items-center gap-2 text-sm font-semibold tracking-widest text-red-300">
              <Icon name="alert-triangle" className="h-4 w-4" />
              {EMERGENCY_UI.publicAllergiesTitle}
            </h2>
            {criticalAllergies.length === 0 ? (
              <p className="text-white/90">{EMERGENCY_TEXTS.publicNoAllergies}</p>
            ) : (
              <ul className="grid gap-2">
                {criticalAllergies.map((allergy, index) => (
                  <li key={index} className="flex items-center gap-3 break-words rounded-xl border border-white/10 bg-white/5 p-3 [overflow-wrap:anywhere]">
                    <Icon name="check-circle" className="h-5 w-5 text-red-300" />
                    <span className="min-w-0">{allergy}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="pub-phones" className="grid gap-3">
            <h2 id="pub-phones" className="text-sm font-semibold tracking-widest text-white/70">
              {EMERGENCY_UI.publicPhonesTitle}
            </h2>
            {contactPhones.length === 0 ? (
              <p className="text-white/90">{EMERGENCY_UI.publicNoPhones}</p>
            ) : (
              <ul className="grid gap-2">
                {contactPhones.map((contact, index) => (
                  <li key={index} className="font-display text-2xl tabular-nums tracking-tighter">
                    {contact.phone}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <p className="mt-4 border-t border-white/10 pt-6 text-center text-sm text-white/70">{EMERGENCY_TEXTS.publicFooter}</p>
        </div>
        {finderForm === undefined ? null : <FinderContactForm token={finderForm.token} petName={petName} onUnavailable={finderForm.onUnavailable} {...(finderForm.sender === undefined ? {} : { sender: finderForm.sender })} />}
      </main>
    );
  }
  if (state.kind === 'ERROR')
    return (
      <main className="mx-auto grid max-w-xl gap-3 p-4 text-slate-900">
        <h1 role="alert" className="text-xl font-semibold">
          {EMERGENCY_UI.publicError}
        </h1>
        {onRetry === undefined ? null : (
          <button type="button" onClick={onRetry} className="min-h-[44px] w-fit rounded-full bg-midnight px-5 font-semibold text-white hover:bg-forest focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
            {EMERGENCY_UI.publicRetry}
          </button>
        )}
      </main>
    );
  return (
    <main className="mx-auto grid max-w-xl gap-2 p-4 text-slate-900">
      <h1 id="emergency-unavailable-title" tabIndex={-1} className="text-xl font-semibold focus-visible:outline-none">
        {EMERGENCY_UI.publicUnavailableTitle}
      </h1>
      <p>{state.kind === 'RATE_LIMITED' ? EMERGENCY_UI.publicRateLimited : EMERGENCY_UI.publicUnavailable}</p>
    </main>
  );
}

export function EmergencyPublicPage({ fetcher, sender }: { readonly fetcher?: typeof fetchEmergencyPublic; readonly sender?: FinderContactSender }): JSX.Element {
  const { token = '' } = useParams();
  const [state, setState] = useState<EmergencyPublicState>({ kind: 'LOADING' });
  const [attempt, setAttempt] = useState(0);
  const load = useRef(fetcher ?? fetchEmergencyPublic);
  useEffect(() => {
    let active = true;
    load.current(token).then(
      (view) => active && setState({ kind: 'READY', view }),
      (e: unknown) => {
        if (!active) return;
        const status = e instanceof EmergencyApiError ? e.status : 0;
        setState({ kind: status === 404 ? 'NOT_FOUND' : status === 429 ? 'RATE_LIMITED' : 'ERROR' });
      },
    );
    return () => {
      active = false;
    };
  }, [token, attempt]);
  useEffect(() => {
    document.title = state.kind === 'READY' ? 'Ficha de emergencia' : state.kind === 'LOADING' ? 'Cargando…' : 'Ficha no disponible';
    if (state.kind === 'NOT_FOUND' || state.kind === 'RATE_LIMITED') document.getElementById('emergency-unavailable-title')?.focus();
  }, [state]);
  return (
    <div lang="es" className="min-h-screen bg-admin-cream">
      <PublicHeader width="max-w-xl" />
      <EmergencyPublicDocument
        state={state}
        finderForm={{ token, onUnavailable: () => setState({ kind: 'NOT_FOUND' }), ...(sender === undefined ? {} : { sender }) }}
        onRetry={() => {
          setState({ kind: 'LOADING' });
          setAttempt((n) => n + 1);
        }}
      />
    </div>
  );
}
