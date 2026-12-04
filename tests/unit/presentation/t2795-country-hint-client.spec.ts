/** 020 T2795 (REQ-LOC20-004, EDGE-020-005): cliente del país detectado y respaldo por navigator.language. */
import { describe, expect, it } from 'vitest';
import { countryFromLanguage, countryFromLanguages, detectedCountry, fetchCountryHint } from '../../../src/presentation/web/country-hint-api.ts';

const ok = (body: unknown, status = 200): typeof fetch => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('t2795 cliente country-hint', () => {
  it('[REQ-LOC20-004] 200 con país válido', async () => {
    expect(await fetchCountryHint(ok({ country: 'CO' }))).toBe('CO');
  });
  it('null, forma inesperada, estados no 200 y red caída -> null', async () => {
    expect(await fetchCountryHint(ok({ country: null }))).toBeNull();
    for (const body of [{ country: 'co' }, { country: 'COL' }, { country: 5 }, {}, null, 'CO']) expect(await fetchCountryHint(ok(body))).toBeNull();
    for (const status of [401, 403, 429, 500]) expect(await fetchCountryHint(ok({ country: 'CO' }, status))).toBeNull();
    expect(await fetchCountryHint((async () => { throw new TypeError('red'); }) as unknown as typeof fetch)).toBeNull();
  });
  it('pide GET relativo con X-Argos-Request y sin enviar nada más', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    await fetchCountryHint((async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response('{"country":null}'); }) as unknown as typeof fetch);
    expect(calls[0]?.url).toBe('/api/account/country-hint');
    expect(calls[0]?.init.method).toBe('GET');
    expect(calls[0]?.init.headers).toMatchObject({ 'X-Argos-Request': '1' });
    expect(calls[0]?.init.body).toBeUndefined();
  });
  it('respaldo por idioma: es-CO -> CO; es -> null; la primera región gana', () => {
    expect([countryFromLanguage('es-CO'), countryFromLanguage('pt-br'), countryFromLanguage('es'), countryFromLanguage(undefined), countryFromLanguage('zh-Hant-TW')]).toEqual(['CO', 'BR', null, null, null]);
    expect(countryFromLanguages(['es', 'en-US', 'fr-FR'])).toBe('US');
    expect(countryFromLanguages(['es', 'en'])).toBeNull();
  });
  it('el país del servidor manda sobre el del navegador', () => {
    expect(detectedCountry('MX', ['es-CO'])).toBe('MX');
    expect(detectedCountry(null, ['es-CO'])).toBe('CO');
    expect(detectedCountry(null, ['es'])).toBeNull();
  });
});
