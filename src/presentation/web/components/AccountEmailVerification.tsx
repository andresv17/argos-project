/**
 * Verificacion del correo local en «Mi cuenta» (Feature 023, Bloque F, T3836; contrato `account-email-verification` 0.1.0 APPROVED por Neo, T3834; REQ-AUT23-015, EDGE-023-031, INV-023-004).
 * - Con correo local SIN verificar muestra «Sin verificar» y el boton «Verificar correo» SIEMPRE (con `email.verification_required` apagada o encendida: la interfaz no consulta la bandera).
 * - Al pulsar llama `POST /account/email/verification`; la respuesta es siempre el mismo 202, asi que el mensaje es uniforme y NO dice si se envio algo. Enfriamiento visible de 60 s (o el `Retry-After` del 429).
 * - 024 (T4012, REQ-PAR24-002, `DEUDA-023-VERIFICAR-COOLDOWN-UI`): la espera (<= 60 s) decrementa cada segundo contra un INSTANTE ABSOLUTO (no un contador acumulado), reactiva el boton al llegar a cero, limpia el temporizador al desmontar
 *   (planificador autorizado `browserRenewal`) y anuncia a lectores solo al empezar y al terminar (region `sr-only`; el numero visible NO es live).
 * - Verificado: «Verificado» y sin boton. Sin correo local no se muestra nada.
 *
 * @implements REQ-AUT23-015, EDGE-023-031, INV-023-004, SC-023-015, REQ-PAR24-002, SC-024-006
 */
import { useEffect, useMemo, useState } from 'react';
import { browserRenewal } from '../browser-scheduler.ts';
import { createAccountApi } from '../api.ts';
import { readSelfEmails, requestOwnEmailVerification, type VerificationRequestOutcome } from '../self-emails.ts';
import { useSession } from '../session.tsx';
import { Button } from './Field.tsx';
import { StatusBubble } from './StatusBubble.tsx';

export const VERIFICATION_SENT_MESSAGE = 'Si el correo puede verificarse, te enviamos un enlace. Revisa tu bandeja.';
export const VERIFICATION_FAILED_MESSAGE = 'No se pudo pedir el enlace. Intenta de nuevo en un momento.';
export const VERIFICATION_COOLDOWN_SECONDS = 60;

/** Texto de la espera larga (limite por IP, > 60 s: no promete segundos) o estatico de 1 minuto. */
export function cooldownText(seconds: number): string {
  return seconds > VERIFICATION_COOLDOWN_SECONDS ? 'Hiciste muchos intentos. Vuelve a intentarlo más tarde.' : 'Puedes pedir otro enlace en 1 minuto.';
}

/** Cuenta atras visible (<= 60 s): el numero cambia cada segundo; el anuncio a lectores NO (ver `cooldownAnnouncement`). */
export function cooldownCountdownText(remainingSeconds: number): string {
  return `Puedes pedir otro enlace en ${remainingSeconds} s.`;
}
export const VERIFICATION_READY_MESSAGE = 'Ya puedes pedir otro enlace.';
export const VERIFICATION_COUNTDOWN_START_MESSAGE = 'Puedes pedir otro enlace en un minuto.';

/** Segundos que faltan hasta un instante absoluto (redondeo hacia arriba; nunca negativo). */
export function cooldownRemaining(untilMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((untilMs - nowMs) / 1000));
}

export const VERIFICATION_WAIT_MESSAGE = 'Espera un momento antes de volver a pedirlo.';

/** Aviso del 429: espera larga = limite por IP; <= 60 s = enfriamiento de la cuenta (texto de espera neutro, sin promesa de envio). */
export function cooldownNotice(seconds: number): { readonly variant: 'success' | 'error'; readonly text: string } {
  return seconds > VERIFICATION_COOLDOWN_SECONDS ? { variant: 'error', text: cooldownText(seconds) } : { variant: 'success', text: VERIFICATION_WAIT_MESSAGE };
}

export interface AccountEmailVerificationViewProps {
  readonly address: string;
  readonly verified: boolean;
  readonly busy: boolean;
  /** Segundos que faltan para poder pedir otro enlace (0 = disponible). */
  readonly cooldownSeconds: number;
  readonly notice: { readonly variant: 'success' | 'error'; readonly text: string } | null;
  /** Anuncio para lectores de pantalla: solo al empezar y al terminar la espera. */
  readonly announcement?: string | null;
  readonly onRequest: () => void;
}

/** Presentacion pura (render estatico en las pruebas). */
export function AccountEmailVerificationView({ address, verified, busy, cooldownSeconds, notice, announcement = null, onRequest }: AccountEmailVerificationViewProps): JSX.Element {
  const counting = cooldownSeconds > 0 && cooldownSeconds <= VERIFICATION_COOLDOWN_SECONDS;
  const waiting = cooldownSeconds > 0;
  return (
    <div role="group" aria-labelledby="profile-email-verification-title" className="mt-4 grid gap-3 border-t border-slate-200 pt-4">
      <p id="profile-email-verification-title" className="text-sm font-semibold text-slate-800">
        Verificación del correo
      </p>
      <p className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-slate-800">
        <span className="min-w-0 [overflow-wrap:anywhere]">{address}</span>
        <span className={`inline-flex min-h-8 items-center rounded-full px-3 text-sm font-semibold ${verified ? 'bg-pastel-mint text-primary' : 'bg-slate-200 text-slate-800'}`}>{verified ? 'Verificado' : 'Sin verificar'}</span>
      </p>
      {verified ? null : (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="secondary" disabled={busy || counting} onClick={onRequest}>
            Verificar correo
          </Button>
          {waiting ? <p className="text-sm text-text-muted" data-testid="verification-cooldown">{counting ? cooldownCountdownText(cooldownSeconds) : cooldownText(cooldownSeconds)}</p> : null}
        </div>
      )}
      <StatusBubble variant={notice?.variant ?? 'success'}>{notice?.text}</StatusBubble>
      <p role="status" aria-live="polite" className="sr-only" data-testid="verification-cooldown-announce">
        {announcement}
      </p>
    </div>
  );
}

/** Contenedor: lee el correo local del perfil propio y administra la peticion y el enfriamiento. */
export function AccountEmailVerificationSection(): JSX.Element | null {
  const { user } = useSession();
  const api = useMemo(() => createAccountApi(), []);
  const [busy, setBusy] = useState(false);
  // Instante absoluto (ms) en que termina la espera (null = sin espera) y reloj de pintado que avanza una vez por segundo mientras haya espera.
  const [until, setUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => browserRenewal.now());
  const [longWait, setLongWait] = useState(false);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const remaining = until === null ? 0 : cooldownRemaining(until, now);
  useEffect(() => {
    if (until === null) return undefined;
    if (remaining <= 0) {
      setUntil(null);
      setAnnouncement(VERIFICATION_READY_MESSAGE);
      return undefined;
    }
    return browserRenewal.scheduler.after(() => setNow(browserRenewal.now()), 1000);
  }, [until, now, remaining]);
  const startWait = (seconds: number): void => {
    const at = browserRenewal.now();
    setNow(at);
    setLongWait(false);
    setUntil(at + seconds * 1000);
    setAnnouncement(VERIFICATION_COUNTDOWN_START_MESSAGE);
  };
  const [notice, setNotice] = useState<AccountEmailVerificationViewProps['notice']>(null);

  const emails = readSelfEmails(user);
  if (emails === null || emails.local === null) return null;
  const apply = (outcome: VerificationRequestOutcome): void => {
    if (outcome.kind === 'REQUESTED') {
      setNotice({ variant: 'success', text: VERIFICATION_SENT_MESSAGE });
      startWait(VERIFICATION_COOLDOWN_SECONDS);
    } else if (outcome.kind === 'COOLDOWN') {
      // <= 60 s: enfriamiento de la cuenta (ya se pidio hace poco; no se promete envio); mas: limite por IP.
      setNotice(cooldownNotice(outcome.retryAfterSeconds));
      if (outcome.retryAfterSeconds > VERIFICATION_COOLDOWN_SECONDS) setLongWait(true);
      else startWait(outcome.retryAfterSeconds);
    } else {
      setNotice({ variant: 'error', text: VERIFICATION_FAILED_MESSAGE });
    }
  };
  const request = (): void => {
    if (busy || remaining > 0) return; // el servidor impone el enfriamiento (429 con Retry-After); la UI lo muestra con cuenta atras
    setBusy(true);
    setNotice(null);
    void requestOwnEmailVerification(api)
      .then(apply)
      .finally(() => setBusy(false));
  };
  return <AccountEmailVerificationView address={emails.local.address} verified={emails.local.verified} busy={busy} cooldownSeconds={longWait ? VERIFICATION_COOLDOWN_SECONDS + 1 : remaining} notice={notice} announcement={announcement} onRequest={request} />;
}
