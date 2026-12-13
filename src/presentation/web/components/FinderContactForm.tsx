/**
 * Formulario del lector en la ficha publica `/e/:token` (Feature 023, Bloque G, T3656, [GH:#141]; REQ-QRC23-001, REQ-QRC23-005; prototipo T3651 `lector.html`; `emergency-finder-contact` 0.2.0 APPROVED).
 * Va debajo de la ficha, sin cuenta ni casilla legal; el aviso de uso de datos es texto de finalidad siempre visible. 202: reemplaza el formulario por el exito (foco en el titulo). 404 uniforme: avisa a la pagina
 * (`onUnavailable`) y lo escrito se descarta. 429: mensaje y se conserva lo escrito. Nunca refleja el valor que escribio el lector.
 *
 * @implements REQ-QRC23-001, REQ-QRC23-005, INV-023-005
 */
import { useEffect, useRef, useState } from 'react';
import { StatusBubble } from './StatusBubble.tsx';
import { TextField } from './Field.tsx';
import { sendFinderContact, type FinderContactSender } from '../finder-contact-api.ts';
import { FINDER_FORM_TEXTS as T, FINDER_NOTICE } from '../finder-contact-texts.ts';

type Phase = 'IDLE' | 'SENDING' | 'DONE' | 'RATE_LIMITED' | 'ERROR';
type Errors = Partial<Record<'displayName' | 'contact' | 'note' | 'form', string>>;

const INPUT = 'mt-1 min-h-12 w-full rounded-2xl border border-slate-500 bg-white px-4 py-3 text-base text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 aria-[invalid=true]:border-danger';

const points = (value: string): number => [...value.trim()].length;

/** Validacion local (la autoridad es el servidor): mismos limites del contrato. */
export function validateFinderForm(displayName: string, contact: string, note: string): Errors {
  const errors: Errors = {};
  if (points(displayName) < 1 || points(displayName) > 60) errors.displayName = T.nameError;
  if (points(contact) < 3 || points(contact) > 80) errors.contact = T.contactError;
  if (points(note) > 300) errors.note = T.noteError;
  return errors;
}

function FieldError({ id, message }: { readonly id: string; readonly message: string | undefined }): JSX.Element | null {
  if (message === undefined) return null;
  return (
    <p id={id} className="mt-1 text-sm text-red-800">
      <span aria-hidden="true">⚠ </span>
      {message}
    </p>
  );
}

export function FinderContactForm({ token, petName, onUnavailable, sender }: { readonly token: string; readonly petName: string; readonly onUnavailable: () => void; readonly sender?: FinderContactSender }): JSX.Element {
  const send = sender ?? sendFinderContact;
  const [displayName, setDisplayName] = useState('');
  const [contact, setContact] = useState('');
  const [note, setNote] = useState('');
  const [phase, setPhase] = useState<Phase>('IDLE');
  const [errors, setErrors] = useState<Errors>({});
  const fieldErrors: Record<string, string> = Object.fromEntries(Object.entries(errors).filter(([k, v]) => k !== 'form' && v !== undefined)) as Record<string, string>;
  const successTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (phase === 'DONE') successTitle.current?.focus();
  }, [phase]);

  if (phase === 'DONE')
    return (
      <section aria-labelledby="finder-done-title" data-testid="finder-contact-done" className="mt-4 grid gap-3 rounded-[2rem] border border-slate-200 bg-white p-5 text-slate-900 shadow-glass">
        <h2 id="finder-done-title" ref={successTitle} tabIndex={-1} className="font-display text-xl text-forest focus-visible:outline-none">
          {T.successTitle}
        </h2>
        <StatusBubble variant="success">
          <p>{T.successBody(petName)}</p>
          <p>{T.successThanks}</p>
        </StatusBubble>
      </section>
    );

  const submit = async (event: { preventDefault(): void }): Promise<void> => {
    event.preventDefault();
    if (phase === 'SENDING') return;
    const found = validateFinderForm(displayName, contact, note);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setPhase('SENDING');
    const result = await send(token, { displayName: displayName.trim(), contact: contact.trim(), ...(note.trim() === '' ? {} : { note: note.trim() }) });
    if (result.kind === 'OK') {
      setDisplayName('');
      setContact('');
      setNote('');
      setPhase('DONE');
    } else if (result.kind === 'NOT_FOUND') {
      setDisplayName('');
      setContact('');
      setNote('');
      onUnavailable();
    } else if (result.kind === 'INVALID') {
      setErrors(result.field === null ? { form: T.invalidGeneric } : { [result.field]: result.field === 'displayName' ? T.nameError : result.field === 'contact' ? T.contactError : T.noteError });
      setPhase('IDLE');
    } else {
      setPhase(result.kind === 'RATE_LIMITED' ? 'RATE_LIMITED' : 'ERROR');
    }
  };

  return (
    <section aria-labelledby="finder-form-title" data-testid="finder-contact-form" className="mt-4 rounded-[2rem] border border-slate-200 bg-white p-5 text-slate-900 shadow-glass">
      <h2 id="finder-form-title" className="font-display text-2xl text-forest">
        {T.title(petName)}
      </h2>
      <p className="mt-1 text-sm text-slate-800">{T.sub}</p>
      {phase === 'RATE_LIMITED' || phase === 'ERROR' ? (
        <div className="mt-4">
          <StatusBubble variant="error">
            <strong className="block">{phase === 'RATE_LIMITED' ? T.rateTitle : T.errorTitle}</strong>
            <p>{phase === 'RATE_LIMITED' ? T.rateBody : T.errorBody}</p>
          </StatusBubble>
        </div>
      ) : null}
      <form noValidate onSubmit={(event) => void submit(event)} aria-describedby="finder-notice" className="mt-4 grid gap-4">
        <p className="text-xs text-slate-700">
          <span aria-hidden="true" className="text-danger">
            *{' '}
          </span>
          {T.required}
        </p>
        {errors.form === undefined ? null : <StatusBubble variant="error">{errors.form}</StatusBubble>}
        <TextField id="finder-name" name="displayName" label={T.nameLabel} value={displayName} onChange={(_, v) => setDisplayName(v)} errors={fieldErrors} required autoComplete="name" placeholder={T.namePlaceholder} errorIcon />
        <TextField id="finder-contact" name="contact" label={T.contactLabel} value={contact} onChange={(_, v) => setContact(v)} errors={fieldErrors} required autoComplete="tel" placeholder={T.contactPlaceholder} hint={T.contactHelp} errorIcon />
        <div>
          <label htmlFor="finder-note" className="text-sm font-semibold text-slate-800">
            {T.noteLabel} <span className="font-normal text-slate-700">{T.noteOptional}</span>
          </label>
          <p id="finder-note-help" className="text-xs text-slate-700">
            {T.noteHelp}
          </p>
          <textarea id="finder-note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={errors.note === undefined ? undefined : true} aria-describedby={errors.note === undefined ? 'finder-note-help finder-note-count' : 'finder-note-help finder-note-count finder-note-error'} className={`${INPUT} min-h-[6.5rem] resize-y`} />
          <p id="finder-note-count" aria-live="off" className="text-right text-xs text-slate-700">
            {T.noteCount(points(note))}
          </p>
          <FieldError id="finder-note-error" message={errors.note} />
        </div>
        <aside id="finder-notice" aria-labelledby="finder-notice-title" className="grid gap-2 rounded-2xl border border-slate-200 bg-accent-soft p-4">
          <h3 id="finder-notice-title" className="font-display text-base text-forest">
            {FINDER_NOTICE.title}
          </h3>
          <dl className="grid gap-2 text-sm sm:grid-cols-[9rem_1fr] sm:gap-x-4">
            {FINDER_NOTICE.rows(petName).map(([term, detail]) => (
              <div key={term} className="contents">
                <dt className="font-semibold text-slate-900">{term}</dt>
                <dd className="text-slate-800">{detail}</dd>
              </div>
            ))}
          </dl>
        </aside>
        <button type="submit" aria-disabled={phase === 'SENDING' ? true : undefined} className="min-h-12 w-full rounded-full bg-midnight px-4 py-3 font-semibold text-white hover:bg-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 aria-disabled:opacity-60">
          {phase === 'SENDING' ? T.sending : phase === 'ERROR' ? T.retry : T.submit}
        </button>
      </form>
    </section>
  );
}
