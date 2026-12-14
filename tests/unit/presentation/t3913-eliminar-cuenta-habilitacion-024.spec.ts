/**
 * 024, Bloque A (T3912, T3913, GH #192): habilitación de «Eliminar mi cuenta». Lógica pura y render estático de la vista; el servidor conserva todas las guardas (INV-024-001).
 * REQ-CTA24-001, REQ-CTA24-002, REQ-CTA24-003, SC-024-001, EDGE-024-019.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BACKUP_PERMISSION_TTL_MS, DELETION_PHRASE, DELETION_READY_HINT, backupExpiresAt, deletionReadiness } from '../../../src/presentation/web/account-deletion-readiness.ts';
import { DeleteAccountView, type DeleteAccountViewProps } from '../../../src/presentation/web/pages/AccountPage.tsx';

const T0 = 1_800_000_000_000;
const ok = { phrase: DELETION_PHRASE, password: 'una-clave', backupIssuedAtMs: T0, now: T0 + 1000 };

describe('condición de habilitación del botón (REQ-CTA24-001, REQ-CTA24-002)', () => {
  it('[REQ-CTA24-001][SC-024-001] con respaldo vigente, contraseña y frase exacta el botón queda habilitado', () => {
    expect(deletionReadiness(ok)).toEqual({ ready: true, missing: [], hint: DELETION_READY_HINT });
  });

  it('[REQ-CTA24-002] si falta un requisito se deshabilita y el texto dice cuál falta', () => {
    expect(deletionReadiness({ ...ok, backupIssuedAtMs: null })).toMatchObject({ ready: false, missing: ['backup'], hint: 'Falta descargar el respaldo del paso 1.' });
    expect(deletionReadiness({ ...ok, password: '' })).toMatchObject({ ready: false, missing: ['password'], hint: 'Falta escribir tu contraseña actual.' });
    expect(deletionReadiness({ ...ok, phrase: '' })).toMatchObject({ ready: false, missing: ['phrase'] });
    const all = deletionReadiness({ phrase: '', password: '', backupIssuedAtMs: null, now: T0 });
    expect(all.missing).toEqual(['backup', 'password', 'phrase']);
  });

  it('[REQ-CTA24-001] la frase con minúsculas, espacios de más o recorte distinto NO habilita (como el guarda del servidor)', () => {
    for (const phrase of ['eliminar mi cuenta', ' ELIMINAR MI CUENTA', 'ELIMINAR MI CUENTA ', 'ELIMINAR  MI CUENTA', 'ELIMINAR MI']) {
      expect(deletionReadiness({ ...ok, phrase }), phrase).toMatchObject({ ready: false, missing: ['phrase'] });
    }
  });

  it('[REQ-CTA24-002] el permiso vence a los 10 minutos exactos y el aviso lo dice', () => {
    expect(BACKUP_PERMISSION_TTL_MS).toBe(600_000);
    expect(backupExpiresAt(T0)).toBe(T0 + 600_000);
    expect(backupExpiresAt(null)).toBeNull();
    expect(deletionReadiness({ ...ok, now: T0 + 600_000 - 1 }).ready).toBe(true);
    const expired = deletionReadiness({ ...ok, now: T0 + 600_000 });
    expect(expired).toMatchObject({ ready: false, missing: ['backup-expired'] });
    expect(expired.hint).toContain('venció');
  });
});

const base: DeleteAccountViewProps = {
  values: { confirmationPhrase: '', password: '' },
  errors: {},
  message: null,
  busy: false,
  downloading: false,
  backupReady: false,
  exportError: null,
  readiness: deletionReadiness({ phrase: '', password: '', backupIssuedAtMs: null, now: T0 }),
  onChange: () => undefined,
  onDownload: () => undefined,
  onSubmit: () => undefined,
};
const render = (props: Partial<DeleteAccountViewProps> = {}): string => renderToStaticMarkup(h(DeleteAccountView, { ...base, ...props }));
const isDisabled = (tag: string): boolean => /\sdisabled(?:="")?[\s>]/.test(tag);
const submitButton = (markup: string): string => /<button[^>]*type="submit"[^>]*>/.exec(markup)?.[0] ?? '';

describe('vista de la zona de peligro con contraseña (REQ-CTA24-002, REQ-CTA24-003, EDGE-024-019)', () => {
  it('[REQ-CTA24-002] sin requisitos: botón disabled, enlazado por aria-describedby a un texto que dice qué falta (sin depender del color)', () => {
    const markup = render();
    const button = submitButton(markup);
    expect(isDisabled(button)).toBe(true);
    expect(button).toContain('aria-describedby="deletion-submit-help"');
    expect(markup).toContain('id="deletion-submit-help"');
    expect(markup).toContain('Falta descargar el respaldo del paso 1.');
    expect(markup).toContain('Falta escribir tu contraseña actual.');
  });

  it('[REQ-CTA24-001][SC-024-001] con los tres requisitos el botón no está disabled', () => {
    const readiness = deletionReadiness(ok);
    const markup = render({ readiness, backupReady: true, values: { confirmationPhrase: DELETION_PHRASE, password: 'una-clave' } });
    expect(isDisabled(submitButton(markup))).toBe(false);
    expect(markup).toContain(DELETION_READY_HINT);
  });

  it('[REQ-CTA24-003] mientras el envío está en curso (busy) el botón queda deshabilitado aun con todo listo', () => {
    expect(isDisabled(submitButton(render({ readiness: deletionReadiness(ok), backupReady: true, busy: true })))).toBe(true);
  });

  it('[EDGE-024-019] un fallo de la descarga se anuncia con role="alert" y el botón de descarga NO queda bloqueado (reintento manual)', () => {
    const markup = render({ exportError: 'No se pudo generar el respaldo.', downloading: false });
    expect(markup).toContain('role="alert"');
    expect(markup).toContain('No se pudo generar el respaldo.');
    const download = /<button[^>]*>\s*Descargar respaldo/.exec(markup)?.[0] ?? '';
    expect(isDisabled(download)).toBe(false);
  });

  it('[EDGE-024-019] durante la descarga el botón se bloquea y lo dice', () => {
    const markup = render({ downloading: true });
    expect(markup).toContain('Descargando');
    expect(isDisabled(/<button[^>]*>\s*Descargando/.exec(markup)?.[0] ?? '')).toBe(true);
  });
});
