import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HelpCard } from '../../../src/presentation/web/components/HelpCard.tsx';
import { QrPublicPhotoNotice } from '../../../src/presentation/web/components/PetQrNotices.tsx';
import { HELP_CARE, HELP_OWNERS, HELP_QR, HELP_RECORD, HELP_SHARE } from '../../../src/presentation/web/help-copy.ts';

/**
 * T4035/T4036/T4037 (Feature 024, Bloque G, `[GH:#176]`; REQ-UXC24-005..010, SC-024-007): componente unico de ayuda y textos literales de los Anexos 1..5 de spec.md.
 * Los textos se comparan con el Anexo leido de disco, palabra por palabra.
 *
 * @implements REQ-UXC24-005, REQ-UXC24-006, REQ-UXC24-007, REQ-UXC24-008, REQ-UXC24-009, REQ-UXC24-010, REQ-UXC24-003, REQ-UXC24-004, REQ-UXC24-002
 */
const spec = readFileSync('specs/024-pulido-ux-gestion-admin/spec.md', 'utf8');
const anexo = (n: number): string => {
  const start = spec.indexOf(`**Anexo ${n} `);
  const next = spec.indexOf('**Anexo ', start + 5);
  const end = next === -1 ? spec.indexOf('## Trazabilidad', start) : next;
  return spec.slice(start, end);
};
/** Lineas de cita («> ...») del Anexo, sin marcador ni numeracion. */
const quoted = (n: number): string[] => anexo(n).split('\n').filter((l) => l.startsWith('>')).map((l) => l.replace(/^>\s?/, '').replace(/^\d\.\s/, '').trim()).filter((l) => l !== '');
const html = (copy: typeof HELP_CARE): string => renderToStaticMarkup(h(HelpCard, { idPrefix: 'x', ...copy }));

describe('T4035 componente unico de ayuda (REQ-UXC24-005)', () => {
  it('h3 con el titulo, icono ? decorativo, tarjeta fija sin <details> ni title, a todo el ancho (sin tope de 65ch) y letra text-sm (HUM 024)', () => {
    const out = html(HELP_CARE);
    expect(out).toMatch(/<h3 id="x-help-title"[^>]*>Para qué sirve el Modo cuidador<\/h3>/);
    expect(out).toContain('aria-hidden="true"');
    expect(out).toContain('bg-[#F1F6F2]');
    expect(out).toContain('max-w-none');
    expect(out).not.toContain('max-w-[65ch]');
    expect(out).not.toContain('text-base');
    expect(out).toContain('text-sm');
    expect(out).not.toMatch(/<details|title="/);
  });
  it('las cinco secciones usan el mismo componente', () => {
    for (const f of ['CarePurpose.tsx', 'ShareLinks.tsx', 'CoOwners.tsx', 'PetDashboard.tsx', 'PetQrNotices.tsx']) expect(readFileSync(`src/presentation/web/components/${f}`, 'utf8'), f).toContain('HelpCard');
    const care = readFileSync('src/presentation/web/components/CarePurpose.tsx', 'utf8');
    expect(care).toContain('HelpCard');
  });
});

describe('T4036 textos del Anexo, palabra por palabra (REQ-UXC24-006..010)', () => {
  it('Anexo 1 (Modo cuidador) [REQ-UXC24-006, REQ-UXC24-008, REQ-UXC24-009]', () => expect([...HELP_CARE.paragraphs]).toEqual(quoted(1)));
  it('Anexo 2 (Compartir, con la IA de veterinario)', () => {
    expect([...HELP_SHARE.paragraphs]).toEqual(quoted(2));
    expect(HELP_SHARE.paragraphs.at(-1)).toContain('IA de veterinario');
    // 024 (orden de Neo, R-ORD24): el Anexo 2 vuelve a decir «Gestionar Manadas»; revierte H-X-01.
    expect(HELP_SHARE.paragraphs.join(' ')).toContain('Gestionar Manadas');
  });
  it('Anexo 3 (Propietarios): dos parrafos y cinco acciones criticas en viñetas', () => {
    const q = quoted(3);
    expect(HELP_OWNERS.paragraphs[0]).toBe(q[0]);
    const second = q[1]!;
    expect(second.startsWith(HELP_OWNERS.paragraphs[1]!)).toBe(true);
    expect((HELP_OWNERS.bullets ?? []).join(' ')).toBe(second.slice(HELP_OWNERS.paragraphs[1]!.length).trim());
    const out = html(HELP_OWNERS);
    expect((out.match(/<li/g) ?? []).length).toBe(5);
    expect(out).toContain('<ul');
  });
  it('Anexo 4 (Registro)', () => expect([...HELP_RECORD.paragraphs]).toEqual(quoted(4)));
  it('Anexo 5 (QR): lista numerada 1..3 con <ol> y «tú recibirás»', () => {
    const q = quoted(5);
    expect(HELP_QR.paragraphs[0]).toBe(q[0]);
    expect(HELP_QR.listIntro).toBe(q[1]);
    expect([...(HELP_QR.steps ?? [])]).toEqual(q.slice(2));
    const out = renderToStaticMarkup(h(QrPublicPhotoNotice));
    expect(out).toContain('<ol');
    expect((out.match(/<li/g) ?? []).length).toBe(3);
    expect(['1', '2', '3'].every((n) => out.includes(`>${n}</span>`))).toBe(true);
    expect(out).toContain('tú recibirás');
    expect(out).not.toContain('La ficha pública que se abre');
  });
});

describe('T4037 ausencias de copy (REQ-UXC24-002, REQ-UXC24-004)', () => {
  it('no queda «Cualquier dominio sirve.» ni «micro-USD» visibles en la presentacion web', () => {
    const files = ['src/presentation/web/birth-date.ts', 'src/presentation/web/help-copy.ts'];
    for (const f of files) expect(readFileSync(f, 'utf8')).not.toContain('Cualquier dominio sirve');
    // «micro-USD»: los rotulos visibles de tarifa los fija t4032 (USD por millón de tokens).
  });
});
