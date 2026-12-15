import { afterEach, describe, expect, it } from 'vitest';
import { canonicalState } from '../../fixtures/application-harness.ts';
import { GOOGLE_CODE, SequentialEntropy, fakeGoogleOidc } from '../../fixtures/google-fixtures.ts';
import { createApi, type Api, type ApiResponse } from './api-harness.ts';

/**
 * 024 Bloque E (#190, T3993): fallo navegable del callback de Google (contrato google-callback-failure 0.1.0).
 * @implements REQ-OAU24-003, INV-024-008, EDGE-024-011
 */

const EXACT_CSP = "default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const STATE = 'Z'.repeat(43);
const QUERY = `code=${GOOGLE_CODE}&state=${STATE}&error=access_denied`;

let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

async function fail(accept?: string, query = QUERY): Promise<ApiResponse> {
  api = await createApi(canonicalState(), { google: { oidc: fakeGoogleOidc(), entropy: new SequentialEntropy() } });
  return api.call('GET', `/api/auth/google/callback?${query}`, { csrf: false, cookie: `argos_oauth=${'O'.repeat(43)}`, contract: false, ...(accept === undefined ? {} : { headers: { accept } }) });
}

describe('T4040 fallo del callback [REQ-OAU24-003, INV-024-008]', () => {
  it('navegacion (Accept text/html): 400 con tarjeta Tipi, CSP exacta y cabeceras', async () => {
    const r = await fail('text/html,application/xhtml+xml;q=0.9,*/*;q=0.8');
    expect(r.status).toBe(400);
    expect(r.headers['content-type']).toMatch(/^text\/html/);
    expect(r.headers['content-security-policy']).toBe(EXACT_CSP);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['referrer-policy']).toBe('no-referrer');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['vary']).toMatch(/Accept/i);
    expect(r.text).toContain('Volver a iniciar sesión');
    expect(r.text).toContain('href="/"');
    expect(r.text).not.toMatch(/argos/i);
    expect(r.text).not.toMatch(/<script|\son[a-z]+\s*=|javascript:|<style|style=/i);
    expect(r.text).not.toMatch(/(?:src|href)="(?:https?:)?\/\//i);
    expect(r.text).not.toContain(GOOGLE_CODE);
    expect(r.text).not.toContain(STATE);
    expect(r.text).not.toContain('access_denied');
    expect(String(r.headers['set-cookie'])).toContain('argos_oauth=;');
  });

  it('el HTML es byte a byte identico para causas distintas (sin oraculo)', async () => {
    const a = await fail('text/html');
    await api?.close();
    const b = await fail('text/html', 'foo=bar');
    expect(a.text).toBe(b.text);
  });

  it('sin Accept HTML (ausente, JSON o */*): 400 problem+json con ERR-AUTH-GOOGLE-FAILED, Vary y no-store', async () => {
    for (const accept of [undefined, 'application/json', '*/*']) {
      const r = await fail(accept);
      expect(r.status).toBe(400);
      expect(r.headers['content-type']).toMatch(/^application\/problem\+json/);
      expect((JSON.parse(r.text) as { code: string }).code).toBe('ERR-AUTH-GOOGLE-FAILED');
      expect(r.headers['vary']).toMatch(/Accept/i);
      expect(r.headers['cache-control']).toBe('no-store');
      expect(r.text).not.toContain(GOOGLE_CODE);
      expect(r.text).not.toContain(STATE);
      await api?.close();
      api = null;
    }
  });
});
