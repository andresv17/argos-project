/**
 * T2021 [GH:#97] Pruebas rojas del Bloque B (015): selector de país + número local (E.164), refresh visible al guardar el teléfono y vista previa del QR.
 * Render estático de componentes puros y funciones puras; sin DOM. La vista previa usa `data:` URI (INV-QR15-001: «sin blob:» aplica a la vista previa, no a las descargas de #116).
 *
 * @implements REQ-QR15-001, REQ-QR15-002, REQ-QR15-003, INV-QR15-001, INV-QR15-002, EDGE-015-005, EDGE-015-006, EDGE-015-007, EDGE-015-008, SC-015-004, SC-015-005, SC-015-006
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { composeE164, splitE164, PHONE_COUNTRIES } from '../../../src/presentation/web/phone-e164.ts';
import { AccountPhoneSectionView, savePhone } from '../../../src/presentation/web/components/AccountPhone.tsx';
import { EmergencyCardView, type EmergencyCardViewProps } from '../../../src/presentation/web/components/EmergencyCard.tsx';
import type { AccountPhoneView, EmergencyActivationResult, EmergencyCardOwnerView } from '../../../src/presentation/web/emergency-api.ts';

const noop = (): void => undefined;

describe('T2021 (1) phone-e164.ts puro (REQ-QR15-002, EDGE-015-005, EDGE-015-006)', () => {
  it('[SC-015-005] compone +57, +52, +1, +34 y «Otro» a partir del número local', () => {
    expect(composeE164('CO', '3001234567')).toEqual({ ok: true, e164: '+573001234567' });
    expect(composeE164('MX', '55 1234 5678')).toEqual({ ok: true, e164: '+525512345678' });
    expect(composeE164('US', '(415) 555-0132')).toEqual({ ok: true, e164: '+14155550132' });
    expect(composeE164('ES', '612.345.678')).toEqual({ ok: true, e164: '+34612345678' });
    expect(composeE164('OTHER', '+49 30 1234567')).toEqual({ ok: true, e164: '+49301234567' });
  });

  it('[EDGE-015-005] normaliza espacios, guiones, puntos y paréntesis; vacío significa sin teléfono', () => {
    expect(composeE164('CO', ' 300-123 45.67 ')).toEqual({ ok: true, e164: '+573001234567' });
    expect(composeE164('CO', '   ')).toEqual({ ok: true, e164: null });
    expect(composeE164('OTHER', '')).toEqual({ ok: true, e164: null });
  });

  it('[EDGE-015-006] rechaza el prefijo repetido en el número local y no lo duplica', () => {
    expect(composeE164('CO', '+573001234567')).toEqual({ ok: false, reason: 'repeated-prefix' });
    expect(composeE164('CO', '00573001234567')).toEqual({ ok: false, reason: 'repeated-prefix' });
    expect(composeE164('MX', '+52 55 1234 5678')).toEqual({ ok: false, reason: 'repeated-prefix' });
  });

  it('rechaza letras y, en «Otro país», exige el +', () => {
    expect(composeE164('CO', '300abc4567')).toEqual({ ok: false, reason: 'not-digits' });
    expect(composeE164('OTHER', '49301234567')).toEqual({ ok: false, reason: 'missing-plus' });
  });

  it('[REQ-QR15-002] descompone el E.164 guardado por el prefijo más largo; sin coincidencia cae en «Otro»', () => {
    expect(splitE164('+573001234567')).toEqual({ countryId: 'CO', national: '3001234567' });
    expect(splitE164('+593991234567')).toEqual({ countryId: 'EC', national: '991234567' });
    expect(splitE164('+14155550132')).toEqual({ countryId: 'US', national: '4155550132' });
    // T2362 (017): Alemania (+49) ya esta en el dataset ISO; «Otro país» queda para un indicativo sin asignar.
    expect(splitE164('+49301234567')).toEqual({ countryId: 'DE', national: '301234567' });
    expect(splitE164('+99912345678')).toEqual({ countryId: 'OTHER', national: '+99912345678' });
    expect(splitE164(null)).toEqual({ countryId: 'CO', national: '' });
    expect(splitE164('')).toEqual({ countryId: 'CO', national: '' });
  });

  // T2362 (017): la lista de 9 se reemplaza por el dataset ISO (>= 240); se conserva el orden de los 8 frecuentes en country-search y «Otro país» al final.
  it('la lista incluye los 8 paises del acta con su etiqueta y termina en «Otro país» (dataset ISO desde 017)', () => {
    const labels = new Map(PHONE_COUNTRIES.map((c) => [c.id, c.label]));
    expect(['CO', 'MX', 'ES', 'AR', 'CL', 'PE', 'EC'].map((id) => labels.get(id))).toEqual(['Colombia (+57)', 'México (+52)', 'España (+34)', 'Argentina (+54)', 'Chile (+56)', 'Perú (+51)', 'Ecuador (+593)']);
    expect(labels.get('US')).toBe('Estados Unidos (+1)');
    expect(PHONE_COUNTRIES[PHONE_COUNTRIES.length - 1]).toEqual({ id: 'OTHER', label: 'Otro país', dial: null });
  });
});

const viewProps = (over: Partial<Parameters<typeof AccountPhoneSectionView>[0]> = {}): Parameters<typeof AccountPhoneSectionView>[0] => ({
  value: '', country: 'CO', busy: false, error: null, saved: null, onValue: noop, onCountry: noop, onSave: noop, ...over,
});

describe('T2021 (2) selector en «Mi cuenta» (REQ-QR15-002; acta §1)', () => {
  it('fieldset con leyenda, combobox «País o región» (CountrySelect, 017) y número con tel-national', () => {
    const markup = renderToStaticMarkup(h(AccountPhoneSectionView, viewProps()));
    expect(markup).toMatch(/<fieldset[^>]*>\s*<legend[^>]*>Teléfono \(opcional\)<\/legend>/);
    expect(markup).toContain('País o región');
    expect(markup).toContain('Número, sin el código de país');
    expect(markup).toContain('autoComplete="tel-national"');
    expect(markup).toContain('inputMode="tel"');
    expect(markup).toContain('type="tel"');
    // T2362 (017): el <select> se sustituye por el combobox; el pais vigente es el valor del campo.
    expect(markup).toContain('role="combobox"');
    expect(markup).toMatch(/value="Colombia \(\+57\)"/);
  });

  it('«Otro país» sustituye el número por un único campo «Número completo con +»', () => {
    const markup = renderToStaticMarkup(h(AccountPhoneSectionView, viewProps({ country: 'OTHER', value: '+49301234567' })));
    expect(markup).toContain('Número completo con +');
    expect(markup).not.toContain('Número, sin el código de país');
    expect(markup).toContain('autoComplete="tel"');
  });

  it('la ayuda anterior con «+573001234567» (H-B2) se reemplaza por el texto del acta', () => {
    const markup = renderToStaticMarkup(h(AccountPhoneSectionView, viewProps()));
    expect(markup).not.toContain('Escríbelo con código de país');
    expect(markup).toContain('Elige tu país y escribe solo tu número, sin el código.');
    expect(markup).toContain('Ejemplo para Colombia: 300 1234567.');
  });

  it('[EDGE-015-006] el error del campo es role=alert, asociado al número con aria-invalid', () => {
    const markup = renderToStaticMarkup(h(AccountPhoneSectionView, viewProps({ fieldError: 'Quita el código del país del número: ya lo elegiste arriba.' })));
    expect(markup).toContain('role="alert"');
    expect(markup).toContain('aria-invalid="true"');
    expect(markup).toContain('Quita el código del país del número: ya lo elegiste arriba.');
  });
});

describe('T2021 (2b) guardar teléfono llama a refresh() y muestra el mensaje (REQ-QR15-001, SC-015-004)', () => {
  const okApi = (calls: string[]) => ({
    updatePhone: async (phone: string | null): Promise<AccountPhoneView> => {
      calls.push(`PUT ${String(phone)}`);
      return { phone };
    },
  });

  it('[REQ-QR15-001] guarda y luego espera refresh() antes de devolver «Teléfono guardado.»', async () => {
    const calls: string[] = [];
    const refresh = async (): Promise<{ readonly ok: boolean }> => {
      calls.push('refresh');
      return { ok: true };
    };
    const out = await savePhone(okApi(calls), true, '+573001234567', refresh);
    expect(calls).toEqual(['PUT +573001234567', 'refresh']);
    expect(out).toEqual({ phone: '+573001234567', message: 'Teléfono guardado.' });
  });

  it('borrar (vacío) también refresca y dice «Teléfono borrado.»', async () => {
    const calls: string[] = [];
    const out = await savePhone(okApi(calls), true, '', async () => {
      calls.push('refresh');
      return { ok: true };
    });
    expect(calls).toEqual(['PUT null', 'refresh']);
    expect(out).toEqual({ phone: null, message: 'Teléfono borrado.' });
  });

  it('si refresh() falla o devuelve ok:false, el guardado cuenta y el aviso explica qué hacer', async () => {
    const notice = 'Teléfono guardado. No pudimos actualizar tu cuenta; recarga la página si no lo ves en la ficha QR.';
    expect((await savePhone(okApi([]), true, '+573001234567', async () => ({ ok: false })))?.message).toBe(notice);
    expect((await savePhone(okApi([]), true, '+573001234567', async () => { throw new Error('red'); }))?.message).toBe(notice);
  });

  it('sin dato cargado no hay PUT ni refresh', async () => {
    const calls: string[] = [];
    expect(await savePhone(okApi(calls), false, '+573001234567', async () => { calls.push('refresh'); return { ok: true }; })).toBeNull();
    expect(calls).toEqual([]);
  });

  it('el mensaje vive en un role=status siempre montado', () => {
    const markup = renderToStaticMarkup(h(AccountPhoneSectionView, viewProps()));
    expect(markup).toMatch(/<div[^>]*role="status"[^>]*><\/div>/);
    expect(renderToStaticMarkup(h(AccountPhoneSectionView, viewProps({ saved: 'Teléfono guardado.' })))).toMatch(/role="status"[^>]*>[^<]*Teléfono guardado\./);
  });
});

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21" shape-rendering="crispEdges"><rect width="21" height="21" fill="#ffffff"/><path d="M4 4h1v1h-1z" fill="#000000"/></svg>';
const DATA_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SVG)}`;
const result: EmergencyActivationResult = { petId: 'p', status: 'ON', token: 'x'.repeat(43), url: `https://x/e/${'x'.repeat(43)}`, qrSvg: SVG, noticeVersion: '0.1.0', activatedAt: '2026-11-27T10:00:00.000Z', shownOnce: true };
const ownerOn: EmergencyCardOwnerView = {
  petId: 'p', status: 'ON', statusReason: null, guardSatisfied: true, myPhoneVisible: false, myPhoneReconfirmRequired: false, visiblePhonesCount: 0,
  criticalAllergiesCount: 1, lastScannedAt: null, lastChange: null, criticalAllergiesChange: null, noticeVersion: null,
};
function card(over: Partial<EmergencyCardViewProps> = {}): string {
  const props: EmergencyCardViewProps = {
    petName: 'Luna', status: ownerOn, hasPhone: true, busy: false, error: null, issued: { result, pngFailed: false }, qrSrc: DATA_URI, consent: false, showMyPhone: false, formOpen: false, confirmDeactivate: false,
    onConsent: noop, onShowMyPhone: noop, onOpenForm: noop, onSubmitForm: noop, onCancelForm: noop, onDownloadSvg: noop, onDownloadPng: noop, onPrint: noop, onDismissIssued: noop,
    onAskDeactivate: noop, onConfirmDeactivate: noop, onCancelDeactivate: noop, onReconfirmPhone: noop, onRemovePhone: noop, ...over,
  };
  return renderToStaticMarkup(h(EmergencyCardView, props));
}

describe('T2021 (3) vista previa del QR en el panel emitido (REQ-QR15-003, EDGE-015-007)', () => {
  it('[EDGE-015-007] muestra <img> con alt del nombre, src data: y orden aviso -> imagen -> botones', () => {
    const markup = card();
    expect(markup).toContain('alt="Código QR de la ficha de emergencia de Luna"');
    expect(markup).toContain(`src="${DATA_URI.replace(/&/g, '&amp;')}"`);
    const aviso = markup.indexOf('Descarga el código ahora');
    const img = markup.indexOf('alt="Código QR de la ficha de emergencia de Luna"');
    const svgBtn = markup.indexOf('Descargar SVG');
    const confirmar = markup.indexOf('Ya guardé el código');
    expect(aviso).toBeGreaterThan(-1);
    expect(aviso).toBeLessThan(img);
    expect(img).toBeLessThan(svgBtn);
    expect(svgBtn).toBeLessThan(confirmar);
    expect(markup).toContain('Descargar PNG');
    expect(markup).toContain('Imprimir hoja A6');
  });

  it('[NFR-015-001] 192 px a 320, 240 px a ≥1024 ; el SVG ya trae su zona de silencio, el marco es p-1 a 320 (p-4 en ≥1024) para que la imagen mida ≥180 px (mínimo duro)', () => {
    const markup = card();
    expect(markup).toMatch(/<img[^>]*width="192"[^>]*height="192"/);
    expect(markup).toMatch(/lg:h-60/);
    expect(markup).toMatch(/lg:w-60/);
    expect(markup).toMatch(/bg-white p-1 lg:p-4/);
  });

  it('al confirmar (issued=null, qrSrc=null) la imagen desaparece del DOM', () => {
    const markup = card({ issued: null, qrSrc: null });
    expect(markup).not.toContain('alt="Código QR de la ficha de emergencia de Luna"');
    expect(markup).not.toContain('data:image/svg+xml');
  });

  it('[INV-QR15-002] la vista previa no muestra teléfono ni el texto del token', () => {
    const markup = card({ hasPhone: true });
    expect(markup).not.toContain(result.token);
    expect(markup).not.toContain(result.url);
  });
});

describe('T2021 (4) la vista previa no usa blob: ni new Image() ni persistencia (INV-QR15-001, EDGE-015-008)', () => {
  it('[INV-QR15-001] [EDGE-015-008] el <img src> de la vista previa es un data: URI', () => {
    const src = /<img[^>]*src="([^"]+)"[^>]*alt="Código QR de la ficha de emergencia de Luna"/.exec(card()) ?? /<img[^>]*alt="Código QR de la ficha de emergencia de Luna"[^>]*src="([^"]+)"/.exec(card());
    expect(src?.[1]?.startsWith('data:image/svg+xml')).toBe(true);
    expect(card()).not.toContain('blob:');
  });

  it('el código del panel no crea blob:, ni new Image(), ni guarda el token en almacenamiento persistente', () => {
    const source = readFileSync('src/presentation/web/components/EmergencyCard.tsx', 'utf8');
    expect(source).not.toMatch(/new Image\(/);
    expect(source).not.toMatch(/createObjectURL/);
    expect(source).not.toMatch(/localStorage|sessionStorage|indexedDB/);
    expect(source).toMatch(/svgDataUri\(/);
  });

  it('el comentario de cabecera ya no dice «<img src=blob:>» (H-B1)', () => {
    expect(readFileSync('src/presentation/web/components/EmergencyCard.tsx', 'utf8')).not.toContain('<img src=blob:>');
  });
});

describe('T2021 (5) regresión de #100/#102/#116: lo reutilizado sigue presente (no se migra)', () => {
  const view = readFileSync('src/presentation/web/emergency-view.ts', 'utf8');
  const panel = readFileSync('src/presentation/web/components/EmergencyCard.tsx', 'utf8');
  const css = readFileSync('src/presentation/web/styles.css', 'utf8');
  it('conserva drawQrSvgToCanvas, downloadBlobAs, svgDownloadBlob, pngDownloadBlob y .qr-a6', () => {
    expect(view).toContain('function drawQrSvgToCanvas');
    expect(view).toContain('export function downloadBlobAs');
    expect(view).toContain('export function svgDownloadBlob');
    expect(view).toContain('export function pngDownloadBlob');
    expect(view).toMatch(/URL\.createObjectURL\(blob\)/);
    expect(panel).toContain('downloadBlobAs(');
    expect(panel).toContain('className="qr-a6"');
    expect(css).toContain('.qr-a6');
  });
});

describe('T2024/T2026 foco tras «Ya guardé el código» (acta §3, WCAG 2.4.3; INV-AUTH2-002)', () => {
  const card_ = readFileSync('src/presentation/web/components/EmergencyCard.tsx', 'utf8');
  const field = readFileSync('src/presentation/web/components/Field.tsx', 'utf8');
  it('Button reenvía el ref y el contenedor enfoca «Generar un código nuevo» por ref en un efecto de estado', () => {
    expect(field).toMatch(/forwardRef<HTMLButtonElement/);
    expect(card_).toMatch(/useRef<HTMLButtonElement>/);
    expect(card_).toMatch(/openFormRef\.current\?\.focus\(\)/);
    expect(card_).toMatch(/<Button ref=\{p\.openFormRef\}/);
  });
  it('sin temporizadores ni listeners nuevos para mover el foco', () => {
    expect(card_).not.toMatch(/setTimeout|requestAnimationFrame|queueMicrotask/);
  });
});
