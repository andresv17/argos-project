/**
 * Bloque «Correo de Tipi» de /admin → Parámetros (023, Bloque F, R6, T3772; `admin-parameters` 1.16.0): modo de envío, restablecimiento, baja, aviso a administradores y destinatarios de Novedades.
 * Vive como subbloque colapsable dentro de «Parámetros generales» porque el prototipo aprobado de Parámetros tiene seis tarjetas (oráculos t3618); una tarjeta propia pide prototipo de `/sati`. Misma estructura que los editores de «Asistente IA»: una fila por clave con `If-Match`; el efecto es inmediato en el portal.
 *
 * @implements REQ-INV23-029, EDGE-023-030
 */
import { useEffect, useRef, useState } from 'react';
import { NovedadesNoticeBlock } from './NovedadesNoticeBlock.tsx';
import { PromoFieldView } from './PromoParameterEditors.tsx';
import { Disclosure, resetText } from './param-ui.tsx';
import { updateParameter, type ParameterView } from './parameters-api.ts';
import { SAVE_FAILED, SAVE_PRECONDITION, invalidMessage } from './parameters-view.ts';
import {
  EMAIL_BOOLEAN_LABEL,
  EMAIL_BLOCK_TITLE,
  EMAIL_FIELD,
  EMAIL_MODES,
  EMAIL_MODE_HINT,
  EMAIL_MODE_LABEL,
  EMAIL_OPS_KEYS,
  EMAIL_PAUSED_LEGACY_NOTICE,
  EMAIL_SAVED_SUFFIX,
  emailShownValue,
  validateEmailField,
  type EmailOpsKey,
} from './email-parameters-view.ts';

interface CardProps {
  readonly params: readonly ParameterView[];
  readonly onSaved: (view: ParameterView) => void;
  readonly onPrecondition: () => void;
  readonly onSessionLost: () => void;
  /** 023 (Bloque J, B-3): muestra el aviso de Novedades por correo; solo para el rol que el servidor autoriza (`SUPER_ADMIN`). Ausente = sin el bloque. */
  readonly showNoticeBlock?: boolean;
}
type Message = { readonly kind: 'ok' | 'error'; readonly text: string } | null;

function EmailField({ param, onSaved, onPrecondition, onSessionLost }: Omit<CardProps, 'params' | 'showNoticeBlock'> & { readonly param: ParameterView }): JSX.Element {
  const key = param.key as EmailOpsKey;
  const text = EMAIL_FIELD[key];
  const [draft, setDraft] = useState(param.value);
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => setDraft(param.value), [param.value, param.etag]);
  const submit = async (): Promise<void> => {
    if (busy) return;
    setMessage(null);
    const check = validateEmailField(key, draft, param.constraints);
    if (!check.ok) {
      setFieldError(check.message);
      inputRef.current?.focus();
      return;
    }
    setFieldError(null);
    setBusy(true);
    const result = await updateParameter(param.key, check.value, param.etag);
    setBusy(false);
    if (result.kind === 'SESSION_LOST') return onSessionLost();
    if (result.kind !== 'OK') {
      setMessage({ kind: 'error', text: result.kind === 'PRECONDITION' ? SAVE_PRECONDITION : result.kind === 'INVALID' ? invalidMessage(result) : SAVE_FAILED });
      if (result.kind === 'PRECONDITION') onPrecondition();
      return;
    }
    onSaved(result.value);
    setMessage({ kind: 'ok', text: `${text.heading} ${EMAIL_SAVED_SUFFIX}` });
  };
  const options = text.kind === 'mode' ? [...EMAIL_MODES] : text.kind === 'boolean' ? ['true', 'false'] : undefined;
  const labels = text.kind === 'mode' ? EMAIL_MODE_LABEL : text.kind === 'boolean' ? EMAIL_BOOLEAN_LABEL : undefined;
  return (
    <PromoFieldView
      testId={`param-${param.key}`}
      idPrefix={`email-${key.replace(/[^a-z]+/g, '-')}`}
      heading={text.heading}
      current={emailShownValue(key, param.value)}
      fallback={emailShownValue(key, param.default)}
      draft={draft}
      busy={busy}
      fieldError={fieldError}
      message={message}
      {...(text.unit === undefined ? {} : { unit: text.unit })}
      {...(text.kind === 'integer' ? { inputMode: 'numeric' as const } : {})}
      {...(options === undefined ? {} : { options })}
      {...(labels === undefined ? {} : { optionLabels: labels })}
      onReset={() => {
        setDraft(param.default);
        setFieldError(null);
        setMessage({ kind: 'ok', text: resetText(emailShownValue(key, param.default)) });
      }}
      onDraft={(value) => {
        setDraft(value);
        setFieldError(null);
      }}
      onSubmit={() => void submit()}
      inputRef={inputRef}
    />
  );
}

export function EmailParametersCard({ params, onSaved, onPrecondition, onSessionLost, showNoticeBlock = false }: CardProps): JSX.Element {
  const paused = params.find((p) => p.key === ('email.sending_paused' as const))?.value === 'true';
  return (
    <Disclosure idBase="email-ops" title={EMAIL_BLOCK_TITLE} testId="email-parameters">
      <p className="text-sm text-text-muted" data-testid="email-mode-hint">
        {EMAIL_MODE_HINT}
      </p>
      {paused ? (
        <p className="text-sm font-semibold text-text-primary" data-testid="email-paused-notice">
          {EMAIL_PAUSED_LEGACY_NOTICE}
        </p>
      ) : null}
      {EMAIL_OPS_KEYS.map((key) => {
        const param = params.find((p) => p.key === key);
        return param === undefined || !param.writable ? null : <EmailField key={key} param={param} onSaved={onSaved} onPrecondition={onPrecondition} onSessionLost={onSessionLost} />;
      })}
      {showNoticeBlock ? <NovedadesNoticeBlock onSessionLost={onSessionLost} /> : null}
    </Disclosure>
  );
}
