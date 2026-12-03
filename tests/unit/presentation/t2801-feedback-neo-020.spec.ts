/** 020 feedback de Neo tras probar C y D (F4..F6): regresiones dirigidas sobre el cableado de la vista. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = (p: string): string => readFileSync(`src/presentation/web/${p}`, 'utf8');

describe('F4: botón Compartir del hero con tooltip «Próximamente»', () => {
  const s = src('components/PetDashboard.tsx');
  const block = s.slice(s.indexOf('data-testid="pet-hero-share"') - 400, s.indexOf('data-testid="pet-hero-share"') + 1400);
  it('el botón es enfocable (aria-disabled, no disabled), sin acción y descrito por el tooltip', () => {
    expect(block).toContain('aria-disabled="true"');
    expect(block).not.toMatch(/\sdisabled\s/);
    expect(block).toContain('aria-describedby="pet-hero-share-tip"');
    expect(block).not.toMatch(/data-testid="pet-hero-share"[^>]*onClick/);
  });
  it('el tooltip dice «Próximamente», role=tooltip, visible al pasar el cursor y al recibir foco', () => {
    expect(block).toContain('id="pet-hero-share-tip"');
    expect(block).toContain('role="tooltip"');
    expect(block).toContain('Próximamente');
    expect(block).toContain('group-hover:visible');
    expect(block).toContain('group-focus-within:visible');
  });
});

describe('F5: textos de ayuda de Solicitudes (versiones de sati)', () => {
  it('las cuatro versiones propuestas por sati', async () => {
    const { GROUP_TIP } = await import('../../../src/presentation/web/pages/SolicitudesPage.tsx');
    expect(GROUP_TIP.aprobaciones).toBe('Pedidos para cambiar el propietario de una mascota. Nada cambia hasta que quien debe responder lo aprueba; si se rechaza o se cancela, la mascota queda como estaba.');
    expect(GROUP_TIP['co-propiedad']).toBe('Alguien te invita a ser también propietario de una mascota. Si aceptas, comparten su cuidado y las decisiones sobre ella; si rechazas, no cambia nada.');
    expect(GROUP_TIP.tipi).toBe('Un Tipi es un hogar compartido donde varias personas cuidan las mismas mascotas. Aquí ves las invitaciones para unirte a uno; al aceptar, verás las mascotas que te asignen según tu rol.');
    expect(GROUP_TIP.disputas).toBe('Casos que se abren cuando dos personas reclaman el mismo microchip o la propiedad de una mascota. Aquí ves el estado de cada caso y, si te lo piden, respondes.');
  });
});
