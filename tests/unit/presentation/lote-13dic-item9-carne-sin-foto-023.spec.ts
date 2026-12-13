import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadPetCardPhoto } from '../../../src/presentation/web/pet-card-render.ts';
import { photoFailureVisible } from '../../../src/presentation/web/components/PetCardDownload.tsx';

/**
 * Lote 2026-12-13, ítem 9 (023, Bloque H, REQ-CAR23-001): el aviso «No pudimos cargar la foto…» y «Reintentar foto» solo ante un fallo real de una foto EXISTENTE; mascota sin foto (o 404 del servidor) no los muestra.
 * @implements REQ-CAR23-001, EDGE-023-010
 */
afterEach(() => vi.unstubAllGlobals());

describe('aviso de foto del carné', () => {
  it('mascota sin foto: sin version de avatar no hay peticion ni aviso', async () => {
    const spy = vi.fn();
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1 }));
    expect(await loadPetCardPhoto('p1', null, null, spy as unknown as typeof fetch)).toEqual({ kind: 'none' });
    expect(spy).not.toHaveBeenCalled();
    expect(photoFailureVisible(true, false, null)).toBe(false);
    expect(photoFailureVisible(true, true, null)).toBe(false); // ni siquiera si algo marcara fallo: sin foto no hay aviso
  });
  it('version obsoleta con 404 del servidor = sin foto, no fallo', async () => {
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1 }));
    const notFound = vi.fn(async () => new Response(null, { status: 404 }));
    expect(await loadPetCardPhoto('p1', 3, null, notFound as unknown as typeof fetch)).toEqual({ kind: 'none' });
  });
  it('foto existente que falla por red o por error del servidor: SI hay aviso y reintento', async () => {
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1 }));
    const boom = vi.fn(async () => { throw new Error('red'); });
    expect(await loadPetCardPhoto('p1', 3, null, boom as unknown as typeof fetch)).toEqual({ kind: 'failed' });
    const down = vi.fn(async () => new Response(null, { status: 503 }));
    expect(await loadPetCardPhoto('p1', 3, null, down as unknown as typeof fetch)).toEqual({ kind: 'failed' });
    expect(photoFailureVisible(true, true, 3)).toBe(true);
    expect(photoFailureVisible(false, true, 3)).toBe(false); // aun cargando
    expect(photoFailureVisible(true, false, 3)).toBe(false); // cargo bien
  });
});
