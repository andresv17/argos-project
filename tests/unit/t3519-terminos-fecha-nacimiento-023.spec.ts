import { createHash } from 'node:crypto';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ADULT_NOTICE_VERSION } from '../../src/domain/auth/adult-declaration.ts';
import { TERMS_VERSION } from '../../src/domain/auth/terms-acceptance.ts';
import { LEGAL_DOCUMENTS } from '../../src/domain/legal/legal-documents.ts';
import { PRIVACY_CONTENT } from '../../src/presentation/web/content/legal/privacy-content.ts';
import { TERMS_CONTENT } from '../../src/presentation/web/content/legal/terms-content.ts';
import { PrivacyPolicyPage } from '../../src/presentation/web/pages/PrivacyPolicyPage.tsx';
import { TermsPage } from '../../src/presentation/web/pages/TermsPage.tsx';

/**
 * T3519 (Feature 023, Bloque A, [GH:#169]; D23-06 A, REQ-AUT23-004): los Terminos y la Politica reflejan D23-23 (el registro NO pide fecha de nacimiento, solo la declaracion 18+; la fecha es opcional en «Mi cuenta», para estadisticas), el paquete legal sube de version
 * (una sola para terminos y privacidad, 021) y la Politica de Datos se alinea (T3518, orden de Neo 2026-12-10, H-A1): correo obligatorio; la fecha se guarda solo si la ingresas en «Mi cuenta»; plazos 14 d / 24 meses; su huella de contenido queda fijada aqui.
 * La version 0.2.0 se conserva para ambos (aun no desplegada): un solo paquete legal sin version intermedia.
 */
const sha256 = (value: unknown): string => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const render = (Page: typeof TermsPage): string => renderToStaticMarkup(h(MemoryRouter, null, h(Page)));

describe('T3519 Terminos: mencion de la fecha de nacimiento [REQ-AUT23-004]', () => {
  it('REQ-AUT23-004: la seccion de mayoria de edad dice que la fecha de nacimiento se pide solo para confirmar la edad', () => {
    const section = TERMS_CONTENT.sections.find((s) => s.heading.includes('Mayoría de edad'))!;
    const text = JSON.stringify(section.blocks);
    expect(text).toContain('fecha de nacimiento es opcional');
    expect(text).toContain('solo para confirmar que eres mayor de edad');
    expect(text).not.toContain('te pedimos tu fecha de nacimiento');
  });

  it('REQ-AUT23-013: /terminos lo muestra y /privacidad dice lo mismo sin contradecirlo (finalidad: validar 18+)', () => {
    const terms = render(TermsPage);
    expect(terms).toContain('La fecha de nacimiento es opcional: puedes ingresarla en «Mi cuenta», se usa para estadísticas y no se muestra a nadie.');
    expect(terms).not.toContain('te pedimos tu fecha de nacimiento');
    expect(terms).toContain('<strong>solo para confirmar que eres mayor de edad</strong>');
    const privacy = render(PrivacyPolicyPage);
    expect(privacy).not.toContain('te pedimos tu fecha de nacimiento');
    expect(privacy).not.toContain('validar que tienes 18 años o más');
    expect(privacy).toContain('La declaración 18+ es la que se pide al registrarte.');
    expect(privacy).toContain('Nunca es pública ni aparece en el panel de administración.');
    expect(privacy).toContain('El registro no pide fecha de nacimiento: la fecha es opcional y la ingresas tú en «Mi cuenta».');
    expect(privacy).not.toContain('panel de administración del servicio. Guardamos');
    expect(privacy).toContain('que se conservan 14 días, y los registros de auditoría, que se conservan 24 meses');
    expect(privacy).toContain('la guardamos completa mientras exista tu cuenta');
    expect(privacy).toContain('correo (obligatorio para crear la cuenta)');
    expect(privacy).not.toContain('No pedimos fecha de nacimiento');
    expect(privacy).not.toContain('No pedimos ni verificamos fecha de nacimiento');
    expect(privacy).not.toContain('correo si lo indicas');
    expect(privacy).toContain('El correo es único en todo el sistema');
    expect(privacy).toContain('hasta dos correos (el local y el de Google, si lo vinculas)');
    expect(privacy).toContain('eliges cuál es tu correo principal');
    expect(privacy).toContain('dos correos por cuenta como máximo');
  });
});

describe('T3519 version y re-aceptacion [D23-06 A, REQ-REG21-003]', () => {
  it('terminos y privacidad comparten la version del paquete (0.3.0 desde 024 T3940; 0.2.0 en 023) y el registro la toma de ahi', () => {
    expect([LEGAL_DOCUMENTS.terms.version, LEGAL_DOCUMENTS.privacy.version]).toEqual(['0.3.0', '0.3.0']);
    expect([TERMS_VERSION, ADULT_NOTICE_VERSION]).toEqual(['0.3.0', '0.3.0']);
  });
});

describe('T3518 la Politica de Datos alineada con birth_date y correo obligatorio [H-A1]', () => {
  it('la huella del contenido de la Politica es la nueva (cualquier edicion del texto rompe esta prueba)', () => {
    expect(sha256(PRIVACY_CONTENT)).toBe('86549ef2f3f7d9b75092ce9eb491e41acfaa6484de9427c3c5b9fcc9d80d0476'); // 024 B (T3940, D24-15): frase generica de finalidad (datos tecnicos y medicion agregada) en «Tecnicos» y «Para que», cookie tecnica del estado de la solicitud de registro en §8; antes: R7 (orden de Neo 2026-12-11): «Manada» -> «Tipi» en terms.ts (hogar), solo cambia el termino y su concordancia; R5 (directiva 273, C-1): §12 la queja o el rebote duro tambien bloquean los avisos de mascotas por correo, sin afectar clave ni verificacion; R4 (directiva 270): §9 lista opcional de Novedades en lugar de «no enviamos boletines» y §12 punto «Lista de Novedades» (aviso: seis puntos); BORRADOR C1 (directiva 258) + C1/C2 de rama R3 (directiva 264): §13 correo opt-in y §12 correo de notificaciones; aviso con retiro en T3808 antes de T3624 (BAJA-1). revalidacion rama R3 (hallazgos 1, 2 y 4): sin 'solo si lo activas', tema activo y registro al preparar. 023 F (C-6): +correo (Resend), retencion y supresion en el bloque 12; version 0.2.0 sin cambio
  });
});
