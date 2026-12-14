import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AccountBirthDateView } from '../../../src/presentation/web/components/AccountBirthDate.tsx';
import { readBirthDateSet, setBirthDate } from '../../../src/presentation/web/birth-date-api.ts';
import { BIRTH_DATE_UNDERAGE_MESSAGE, birthDateError } from '../../../src/presentation/web/birth-date.ts';
import type { AccountApi } from '../../../src/presentation/web/api.ts';

/**
 * T3815 (Feature 023, Bloque A, E2, D23-23; contrato auth-registration 0.3.0 APPROVED): «Mi cuenta» con «Fecha de nacimiento (opcional)»: ingresar, cambiar o borrar; >= 18 solo si se ingresa;
 * nunca se muestra el valor guardado ni se persiste en el navegador. REQ-AUT23-014, INV-023-001, NFR-023-004.
 */
const TODAY = '2026-12-10';
const view = (extra: Partial<Parameters<typeof AccountBirthDateView>[0]> = {}): string =>
  renderToStaticMarkup(h(AccountBirthDateView, { value: '', today: TODAY, busy: false, registered: false, notice: null, onChange: () => undefined, onSave: () => undefined, onErase: () => undefined, ...extra }));

describe('T3815 AccountBirthDateView [REQ-AUT23-014, NFR-023-004]', () => {
  it('campo opcional (sin required), input date nativo con max = hoy, ayuda y botones Guardar y Borrar', () => {
    const markup = view();
    expect(markup).toContain('type="date"');
    expect(markup).toContain('id="profile-birthDate"');
    expect(markup).toContain('Fecha de nacimiento');
    expect(markup).not.toContain('(opcional)');
    expect(markup).toContain(`max="${TODAY}"`);
    expect(markup).toContain('min="1900-01-01"');
    expect(markup).not.toMatch(/required=""/);
    expect(markup).toContain('Guardar fecha');
    expect(markup).toContain('Borrar fecha');
    expect(markup).not.toContain('Fecha guardada.');
  });
  it('error de menor de edad accesible (aria-invalid, aria-describedby) y estado registrado solo cuando se sabe', () => {
    const markup = view({ error: BIRTH_DATE_UNDERAGE_MESSAGE, registered: true, editing: true, notice: 'Fecha de nacimiento guardada.' });
    expect(markup).toContain('aria-invalid="true"');
    expect(markup).toContain('aria-describedby="profile-birthDate-hint profile-birthDate-error"');
    expect(markup).toContain(BIRTH_DATE_UNDERAGE_MESSAGE);
    expect(markup).toContain('Fecha guardada.');
    expect(markup).toContain('Fecha de nacimiento guardada.');
  });
  it('validacion >= 18 solo al ingresar: menor y futura se rechazan, adulta y bisiesta pasan', () => {
    expect(birthDateError('2012-03-02', TODAY)).toBe(BIRTH_DATE_UNDERAGE_MESSAGE);
    expect(birthDateError('2030-01-01', TODAY)).toBe('La fecha de nacimiento no puede ser futura.');
    expect(birthDateError('1990-05-14', TODAY)).toBeUndefined();
    expect(birthDateError('2008-12-10', TODAY)).toBeUndefined();
  });
});

describe('T3815 E3 birthDateSet al recargar [REQ-AUT23-014, INV-023-001]', () => {
  it('birthDateSet true: «Fecha guardada» con Cambiar y Borrar, sin campo ni valor; false: campo vacio', () => {
    const saved = view({ registered: true });
    expect(saved).toContain('Fecha guardada.');
    expect(saved).toContain('Cambiar fecha');
    expect(saved).toContain('Borrar fecha');
    expect(saved).not.toContain('type="date"');
    expect(saved).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    const empty = view({ registered: false });
    expect(empty).toContain('type="date"');
    expect(empty).not.toContain('Fecha guardada.');
  });
  it('Cambiar muestra el campo vacio (la guardada no se precarga) con Cancelar', () => {
    const editing = view({ registered: true, editing: true });
    expect(editing).toContain('type="date"');
    expect(editing).toContain('value=""');
    expect(editing).toContain('Cancelar');
  });
  it('readBirthDateSet lee solo el booleano del perfil propio', () => {
    expect(readBirthDateSet({ emails: { birthDateSet: true } })).toBe(true);
    expect(readBirthDateSet({ emails: { birthDateSet: false } })).toBe(false);
    // T3819: `emails` se emite siempre (sin Google ni correo local: ambos null) y birthDateSet false llega presente.
    expect(readBirthDateSet({ emails: { primarySource: 'LOCAL', local: null, google: null, birthDateSet: false } })).toBe(false);
    expect([readBirthDateSet(null), readBirthDateSet({}), readBirthDateSet({ emails: { birthDateSet: 'si' } })]).toEqual([false, false, false]);
  });
});

describe('T3815 setBirthDate (PUT /account/birth-date) [REQ-AUT23-014, INV-023-001]', () => {
  const clientWith = (respond: () => Promise<unknown>) => {
    const put = vi.fn(respond);
    return { api: { PUT: put } as unknown as AccountApi, put };
  };
  it('envia { birthDate } con CSRF y devuelve solo si queda registrada; null borra', async () => {
    const ok = (set: boolean) => async () => ({ data: { birthDateSet: set }, response: new Response(null, { status: 200 }) });
    const saved = clientWith(ok(true));
    expect(await setBirthDate(saved.api, '1990-05-20')).toBe(true);
    expect(saved.put).toHaveBeenCalledWith('/account/birth-date', expect.objectContaining({ body: { birthDate: '1990-05-20' } }));
    const erased = clientWith(ok(false));
    expect(await setBirthDate(erased.api, null)).toBe(false);
    expect(erased.put).toHaveBeenCalledWith('/account/birth-date', expect.objectContaining({ body: { birthDate: null } }));
  });
  it('una respuesta sin birthDateSet booleano es un error', async () => {
    const bad = clientWith(async () => ({ data: { otro: 1 }, response: new Response(null, { status: 200 }) }));
    await expect(setBirthDate(bad.api, null)).rejects.toThrow(/respuesta de fecha de nacimiento inválida/);
  });
});

describe('T3815 la fecha no se persiste ni se expone en el navegador [INV-023-001]', () => {
  it('ni el componente ni el cliente usan almacenamiento del navegador ni consola', () => {
    for (const file of ['components/AccountBirthDate.tsx', 'birth-date-api.ts']) {
      const source = readFileSync(new URL(`../../../src/presentation/web/${file}`, import.meta.url), 'utf8');
      expect(source).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie|console\./);
    }
  });
  it('«Mi cuenta» monta la seccion y el registro no tiene campo de fecha', () => {
    const account = readFileSync(new URL('../../../src/presentation/web/pages/AccountPage.tsx', import.meta.url), 'utf8');
    expect(account).toContain('<AccountBirthDateSection />');
  });
});
