/**
 * T3954 (024-02, #193; D24-09 = B): la pantalla «en revisión» consulta el estado de la PROPIA solicitud. El cliente degrada a `null` ante cualquier respuesta que no sea un 200 válido
 * (404 indistinto, 429, fallo de red); pendiente y rechazada no cambian. REQ-ACC24-001, REQ-ACC24-002, EDGE-024-010.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AccountStatusPage } from '../../../src/presentation/web/pages/AccountStatusPage.tsx';
import { APPROVED_NOTICE_REASON, readRegistrationStatus, type RegistrationStatusApi } from '../../../src/presentation/web/registration-status-api.ts';

const fake = (response: { ok: boolean; data?: unknown } | 'throw'): RegistrationStatusApi =>
  ({
    GET: async () => {
      if (response === 'throw') throw new Error('red');
      return { data: response.data, response: { ok: response.ok } };
    },
  }) as unknown as RegistrationStatusApi;

describe('T3954 readRegistrationStatus', () => {
  it.each(['PENDING', 'APPROVED', 'REJECTED'] as const)('200 { accountStatus: %s } se devuelve tal cual', async (status) => {
    expect(await readRegistrationStatus(fake({ ok: true, data: { accountStatus: status } }))).toBe(status);
  });

  it('404 indistinto, 429, fallo de red o cuerpo ajeno degradan a null (botón «Iniciar sesión»)', async () => {
    expect(await readRegistrationStatus(fake({ ok: false }))).toBeNull();
    expect(await readRegistrationStatus(fake('throw'))).toBeNull();
    expect(await readRegistrationStatus(fake({ ok: true, data: { accountStatus: 'ACTIVE' } }))).toBeNull();
    expect(await readRegistrationStatus(fake({ ok: true, data: undefined }))).toBeNull();
  });

  it('el aviso viaja como motivo de navegación sin identidad', () => {
    expect(APPROVED_NOTICE_REASON).toBe('approved');
  });
});

describe('T3954 pantalla', () => {
  const screen = (status: 'PENDING' | 'REJECTED'): string => renderToStaticMarkup(h(MemoryRouter, null, h(AccountStatusPage, { status, readStatus: async () => null })));

  it('el primer pintado conserva el texto aprobado y no muestra «Iniciar sesión» hasta degradar (sin parpadeo de aprobada)', () => {
    const m = screen('PENDING');
    expect(m).toContain('Tu solicitud está en revisión');
    expect(m).not.toContain('Iniciar sesión');
  });

  it('rechazada no consulta ni cambia', () => {
    expect(screen('REJECTED')).toContain('Tu solicitud no fue aprobada.');
  });
});
