/** @implements EDGE-015-007, EDGE-015-008, SC-015-006, SC-015-007, REQ-QR15-004 */
/**
 * Panel «Ficha QR de emergencia» de la ficha de la mascota (Feature 012, Bloque D, #32; T1676; REQ-QR12-003, REQ-QR12-005, REQ-QR12-006, REQ-QR12-010): activar con aviso y consentimiento por
 * mascota (texto del contrato), descarga INMEDIATA del SVG, el PNG (generado en el cliente) y la hoja A6 porque el token se muestra UNA sola vez, regenerar, desactivar y aviso de apagado automático.
 * La vista previa en pantalla usa un `<img>` con `data:` URI (nunca `blob:` ni rasterizado por imagen); las descargas usan `Blob` + `download` (#116); el SVG nunca se inserta como HTML. La guarda, la normalización y el consentimiento son del servidor; aquí solo se presentan y se envían.
 *
 * @implements REQ-QR15-003, INV-QR15-001, INV-QR15-002, REQ-QR12-003, REQ-QR12-005, REQ-QR12-006, REQ-QR12-009, REQ-QR12-010, INV-QR12-003
 */
import { useCallback, useEffect, useMemo, useRef, useState, type Ref } from 'react';
import { createRoot } from 'react-dom/client';
import { Button } from './Field.tsx';
import {
  EmergencyApiError,
  createEmergencyApi,
  emergencyProblemMessage,
  type EmergencyActivationResult,
  type EmergencyApi,
  type EmergencyCardOwnerView,
} from '../emergency-api.ts';
import { EMERGENCY_NOTICE_VERSION, EMERGENCY_TEXTS, EMERGENCY_UI, phoneOptInLabel } from '../emergency-texts.ts';
import { autoOffNotice, downloadBlobAs, isSafeQrSvg, otherOwnerNotice, pngDownloadBlob, qrFileName, svgDataUri, svgDownloadBlob } from '../emergency-view.ts';
import { StatusBubble } from './StatusBubble.tsx';

const CARD = 'grid gap-3 rounded-block border border-white bg-white p-5 shadow-glass';

/** Hoja imprimible A6 (REQ-QR12-005): nombre, leyenda del contrato y QR de 60 mm de lado (el mínimo del contrato es 30 mm). Solo existe en papel (`.qr-a6`, `@media print`). */
export function EmergencyPrintSheet({ petName, qrSrc }: { readonly petName: string; readonly qrSrc: string }): JSX.Element {
  return (
    <div className="qr-a6" data-testid="qr-a6" lang="es">
      <h2 className="qr-a6__name">{petName}</h2>
      <img className="qr-a6__code" src={qrSrc} alt="Código QR de la ficha de emergencia" />
      <p className="qr-a6__caption">{EMERGENCY_TEXTS.printSheetCaption}</p>
    </div>
  );
}

/** Hoja A6 montada en una raíz propia hija directa de `document.body` (hermana de la app, sin ancestros que la recorten: `page: qr-a6` solo parte la hoja si no está anidada). No pinta nada en el árbol del panel. */
export function EmergencyPrintPortal({ petName, qrSrc }: { readonly petName: string; readonly qrSrc: string }): null {
  useEffect(() => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    root.render(<EmergencyPrintSheet petName={petName} qrSrc={qrSrc} />);
    return () => {
      root.unmount();
      host.remove();
    };
  }, [petName, qrSrc]);
  return null;
}

export interface EmergencyCardViewProps {
  readonly petName: string;
  readonly status: EmergencyCardOwnerView | null;
  readonly hasPhone: boolean;
  readonly busy: boolean;
  readonly error: string | null;
  readonly issued: { readonly result: EmergencyActivationResult; readonly pngFailed: boolean } | null;
  /** `data:` URI del QR recién emitido para la vista previa (solo en memoria; `null` al confirmar, regenerar o desmontar). */
  readonly qrSrc?: string | null;
  /** Ref del botón «Generar un código nuevo» / «Activar ficha QR»: el contenedor le pasa el foco al confirmar «Ya guardé el código» (WCAG 2.4.3). */
  readonly openFormRef?: Ref<HTMLButtonElement>;
  readonly consent: boolean;
  readonly showMyPhone: boolean;
  readonly formOpen: boolean;
  readonly confirmDeactivate: boolean;
  readonly onConsent: (value: boolean) => void;
  readonly onShowMyPhone: (value: boolean) => void;
  readonly onOpenForm: () => void;
  readonly onSubmitForm: () => void;
  readonly onCancelForm: () => void;
  readonly onDownloadSvg: () => void;
  readonly onDownloadPng: () => void;
  readonly onPrint: () => void;
  readonly onDismissIssued: () => void;
  readonly onAskDeactivate: () => void;
  readonly onConfirmDeactivate: () => void;
  readonly onCancelDeactivate: () => void;
  readonly onReconfirmPhone: () => void;
  readonly onRemovePhone: () => void;
}

export function EmergencyCardView(p: EmergencyCardViewProps): JSX.Element {
  const status = p.status;
  const on = status?.status === 'ON';
  const autoOff = status === null || on ? null : autoOffNotice(status.statusReason);
  const other = status === null ? null : otherOwnerNotice(status);
  return (
    <section aria-labelledby="qr-title" className={CARD}>
      <h2 id="qr-title" className="text-lg font-semibold">
        {EMERGENCY_UI.qrTitle}
      </h2>
      {p.error === null ? null : (
        <StatusBubble variant="error">
          {p.error}
        </StatusBubble>
      )}
      {p.issued !== null ? (
        <div role="status" className="grid gap-3 rounded-2xl border border-emerald-700 bg-emerald-50 p-3 text-sm lg:p-4 text-emerald-900">
          <p className="font-semibold">{EMERGENCY_UI.qrShownOnce}</p>
          {p.qrSrc === undefined || p.qrSrc === null ? null : (
            <div className="w-fit max-w-full border border-slate-400 bg-white p-1 lg:p-4">
              <img
                src={p.qrSrc}
                alt={`Código QR de la ficha de emergencia de ${p.petName}`}
                width={192}
                height={192}
                className="aspect-square h-48 w-48 max-w-full lg:h-60 lg:w-60"
              />
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <Button onClick={p.onDownloadSvg}>{EMERGENCY_UI.qrDownloadSvg}</Button>
            <Button onClick={p.onDownloadPng}>{EMERGENCY_UI.qrDownloadPng}</Button>
            <Button onClick={p.onPrint}>{EMERGENCY_UI.qrPrint}</Button>
            <Button variant="secondary" onClick={p.onDismissIssued}>
              Ya guardé el código
            </Button>
          </div>
          {p.issued.pngFailed ? <p>No se pudo generar el PNG en este navegador. Descarga el SVG o imprime la hoja.</p> : null}
        </div>
      ) : null}
      {autoOff === null ? null : (
        <div role="status" className="rounded-2xl border border-amber-700 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold">{EMERGENCY_UI.qrAutoOffTitle}</p>
          <p>{autoOff}</p>
        </div>
      )}
      {other === null ? null : (
        <p role="status" className="text-sm text-slate-800">
          {other}
        </p>
      )}
      {status === null ? (
        <p role="status" className="text-sm text-slate-800">
          Cargando…
        </p>
      ) : (
        <p className="text-sm text-slate-800">{on ? EMERGENCY_UI.qrOn : EMERGENCY_UI.qrOff}</p>
      )}
      {status !== null && on ? (
        <ul className="grid gap-1 text-sm text-text-muted">
          <li>{`Alergias críticas visibles: ${status.criticalAllergiesCount}`}</li>
          <li>{`Teléfonos visibles: ${status.visiblePhonesCount}`}</li>
          <li>{status.myPhoneVisible ? 'Tu teléfono se muestra en esta ficha.' : 'Tu teléfono no se muestra en esta ficha.'}</li>
        </ul>
      ) : null}
      {status !== null && status.myPhoneReconfirmRequired ? (
        <div role="status" className="grid gap-2 rounded-2xl border border-amber-700 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p>{EMERGENCY_UI.qrReconfirm}</p>
          <div>
            <Button variant="secondary" disabled={p.busy} onClick={p.onReconfirmPhone}>
              {EMERGENCY_UI.qrReconfirmAction}
            </Button>
          </div>
        </div>
      ) : null}
      {status !== null && on && status.myPhoneVisible ? (
        <div>
          <Button variant="secondary" disabled={p.busy} onClick={p.onRemovePhone}>
            {EMERGENCY_UI.qrRemovePhone}
          </Button>
        </div>
      ) : null}
      {p.formOpen ? (
        <form
          noValidate
          aria-label="Activar ficha QR"
          onSubmit={(event) => {
            event.preventDefault();
            p.onSubmitForm();
          }}
          className="grid gap-3"
        >
          <p className="max-w-prose text-sm text-slate-900">{EMERGENCY_TEXTS.activationNotice}</p>
          {p.hasPhone ? (
            <label htmlFor="qr-show-phone" className="flex min-h-12 items-center gap-3 text-sm font-medium text-slate-800">
              <input id="qr-show-phone" type="checkbox" checked={p.showMyPhone} onChange={(e) => p.onShowMyPhone(e.target.checked)} />
              {phoneOptInLabel(p.petName)}
            </label>
          ) : (
            <p className="text-sm text-text-muted">{EMERGENCY_UI.qrNoPhoneYet}</p>
          )}
          <label htmlFor="qr-consent" className="flex min-h-12 items-center gap-3 text-sm font-medium text-slate-800">
            <input id="qr-consent" type="checkbox" checked={p.consent} onChange={(e) => p.onConsent(e.target.checked)} />
            {EMERGENCY_UI.qrConsent}
          </label>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={p.busy || !p.consent}>
              {on ? EMERGENCY_UI.qrRegenerate : EMERGENCY_UI.qrActivate}
            </Button>
            <Button variant="secondary" onClick={p.onCancelForm}>
              {EMERGENCY_UI.qrCancel}
            </Button>
          </div>
        </form>
      ) : status === null || p.issued !== null ? null : (
        <div className="flex flex-wrap gap-3">
          <Button ref={p.openFormRef} disabled={p.busy} onClick={p.onOpenForm}>
            {on ? EMERGENCY_UI.qrRegenerate : EMERGENCY_UI.qrActivate}
          </Button>
          {on ? (
            <Button variant="danger" disabled={p.busy} onClick={p.onAskDeactivate}>
              {EMERGENCY_UI.qrDeactivate}
            </Button>
          ) : null}
        </div>
      )}
      {p.confirmDeactivate ? (
        <div role="alertdialog" aria-label="Confirmar desactivación" className="grid gap-2 rounded-2xl border border-danger bg-red-50 p-4 text-sm text-red-900">
          <p>El código actual dejará de funcionar de inmediato.</p>
          <div className="flex flex-wrap gap-3">
            <Button variant="danger" disabled={p.busy} onClick={p.onConfirmDeactivate}>
              {EMERGENCY_UI.qrConfirmDeactivate}
            </Button>
            <Button variant="secondary" onClick={p.onCancelDeactivate}>
              {EMERGENCY_UI.qrCancel}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** Contenedor con estado: pide el estado, envía las acciones y conserva el token solo en memoria mientras se muestra. */
export function EmergencyCardPanel({ petId, petName, hasPhone, onChanged, api, onIssued }: { readonly petId: string; readonly petName: string; readonly hasPhone: boolean; readonly onChanged?: () => void; readonly api?: EmergencyApi; /** 023 (T3673, QR-1): avisa al montador con el SVG del QR solo mientras se muestra el código recién emitido (activar o regenerar) y con `null` al descartarlo o desmontar; el carné digital único lo incluye mientras tanto. */ readonly onIssued?: (qrSvg: string | null) => void }): JSX.Element {
  const client = useMemo(() => api ?? createEmergencyApi(), [api]);
  const [status, setStatus] = useState<EmergencyCardOwnerView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<{ result: EmergencyActivationResult; pngFailed: boolean } | null>(null);
  const [qrSrc, setQrSrc] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [showMyPhone, setShowMyPhone] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const openFormRef = useRef<HTMLButtonElement>(null);
  const [focusOpenForm, setFocusOpenForm] = useState(false);

  const fail = useCallback((e: unknown) => setError(emergencyProblemMessage(e instanceof EmergencyApiError ? e : new EmergencyApiError('ERR-INTERNAL-UNEXPECTED', 0))), []);
  const refresh = useCallback(async () => {
    try {
      setStatus(await client.getStatus(petId));
    } catch (e) {
      fail(e);
    }
  }, [client, petId, fail]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const onIssuedRef = useRef(onIssued);
  onIssuedRef.current = onIssued;
  const issuedSvg = issued === null ? null : issued.result.qrSvg;
  useEffect(() => {
    onIssuedRef.current?.(issuedSvg);
  }, [issuedSvg]);
  useEffect(() => () => onIssuedRef.current?.(null), []);

  const clearIssued = useCallback(() => {
    setQrSrc(null);
    setIssued(null);
  }, []);
  useEffect(() => clearIssued, [clearIssued]);

  // Foco tras «Ya guardé el código» (acta §3, WCAG 2.4.3): el panel se desmonta y el botón siguiente aparece en el mismo render; el foco va por ref sin temporizadores ni listeners.
  useEffect(() => {
    if (!focusOpenForm) return;
    openFormRef.current?.focus();
    setFocusOpenForm(false);
  }, [focusOpenForm, issued, status]);

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const submitForm = (): Promise<void> =>
    run(async () => {
      const body = { consentAccepted: consent, noticeVersion: EMERGENCY_NOTICE_VERSION, ...(hasPhone ? { showMyPhone } : {}) };
      const result = status?.status === 'ON' ? await client.regenerate(petId, body) : await client.activate(petId, body);
      if (!isSafeQrSvg(result.qrSvg)) throw new EmergencyApiError('ERR-INTERNAL-UNEXPECTED', 0);
      clearIssued();
      setQrSrc(svgDataUri(result.qrSvg));
      setIssued({ result, pngFailed: false });
      setFormOpen(false);
      setConsent(false);
      setShowMyPhone(false);
      await refresh();
      onChanged?.();
    });

  const downloadPng = (): void => {
    if (issued === null) return;
    const blob = pngDownloadBlob(issued.result.qrSvg);
    if (blob === null) setIssued({ ...issued, pngFailed: true });
    else downloadBlobAs(blob, qrFileName('png'));
  };
  const downloadSvg = (): void => {
    if (issued === null) return;
    const blob = svgDownloadBlob(issued.result.qrSvg);
    if (blob !== null) downloadBlobAs(blob, qrFileName('svg'));
  };
  const print = (): void => {
    document.body.classList.add('printing-qr');
    const done = (): void => {
      document.body.classList.remove('printing-qr');
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    window.print();
  };

  return (
    <>
      <EmergencyCardView
        petName={petName}
        status={status}
        hasPhone={hasPhone}
        busy={busy}
        error={error}
        issued={issued}
        qrSrc={qrSrc}
        openFormRef={openFormRef}
        consent={consent}
        showMyPhone={showMyPhone}
        formOpen={formOpen}
        confirmDeactivate={confirmDeactivate}
        onConsent={setConsent}
        onShowMyPhone={setShowMyPhone}
        onOpenForm={() => setFormOpen(true)}
        onSubmitForm={() => void submitForm()}
        onCancelForm={() => {
          setFormOpen(false);
          setConsent(false);
        }}
        onDownloadSvg={downloadSvg}
        onDownloadPng={downloadPng}
        onPrint={print}
        onDismissIssued={() => {
          clearIssued();
          setFocusOpenForm(true);
        }}
        onAskDeactivate={() => setConfirmDeactivate(true)}
        onConfirmDeactivate={() =>
          void run(async () => {
            await client.deactivate(petId);
            setConfirmDeactivate(false);
            clearIssued();
            await refresh();
            onChanged?.();
          })
        }
        onCancelDeactivate={() => setConfirmDeactivate(false)}
        onReconfirmPhone={() =>
          void run(async () => {
            setStatus(await client.setPhoneConsent(petId, { visible: true, noticeVersion: EMERGENCY_NOTICE_VERSION }));
          })
        }
        onRemovePhone={() =>
          void run(async () => {
            setStatus(await client.setPhoneConsent(petId, { visible: false }));
          })
        }
      />
      {qrSrc !== null ? <EmergencyPrintPortal petName={petName} qrSrc={qrSrc} /> : null}
    </>
  );
}
