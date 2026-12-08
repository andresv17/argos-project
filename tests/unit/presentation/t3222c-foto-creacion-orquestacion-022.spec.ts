/**
 * T3222 [TEST] (022, Bloque B, [GH:#154]; REQ-FOT22-001..004, EDGE-022-001, AD-22-02): orquestacion de «crear mascota con foto» como funcion pura nueva
 * `createPetWithPhoto` en `src/presentation/web/pet-photo-create.ts` (la usa `PetsPage.createPet`): orden POST /pets y luego PUT /pets/{id}/avatar; sin foto es identico a hoy
 * (ninguna llamada de avatar); si la subida falla la mascota permanece y se avisa (no se relanza); si la creacion falla o es el 409 de microchip (`null`) no se sube nada.
 * Incluye los textos aprobados y la validacion de archivo compartida con el recortador. Las pruebas cargan el modulo de forma dinamica para fallar por aserciones mientras no exista.
 *
 * @implements REQ-FOT22-001, REQ-FOT22-002, REQ-FOT22-003, REQ-FOT22-004
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface Mod {
  createPetWithPhoto?: <P extends { id: string; name: string }>(a: { create: () => Promise<P | null>; putAvatar: (petId: string, blob: Blob) => Promise<unknown>; photo: Blob | null | undefined }) => Promise<{ pet: P; photoFailed: boolean } | null>;
  photoUploadFailedNotice?: (name: string) => string;
  validatePhotoFile?: (f: { type: string; size: number }) => string | null;
  validatePhotoDimensions?: (s: { width: number; height: number }) => string | null;
}
const load = async (): Promise<Mod> => {
  const path = '../../../src/presentation/web/pet-photo-create.ts';
  return (await import(/* @vite-ignore */ path).catch(() => ({}))) as Mod;
};
const pet = { id: '44444444-4444-4444-8444-444444444401', name: 'Luna' };
const blob = new Blob([new Uint8Array(10)], { type: 'image/webp' });
const MiB = 1024 * 1024;

describe('T3222 createPetWithPhoto: orden y fallos (AD-22-02, EDGE-022-001)', () => {
  it('[REQ-FOT22-001] con foto: primero POST (create) y despues PUT del avatar con el id nuevo y el blob', async () => {
    const { createPetWithPhoto } = await load();
    const calls: string[] = [];
    const out = await createPetWithPhoto?.({ create: async () => { calls.push('create'); return pet; }, putAvatar: async (id, b) => { calls.push(`put:${id}:${b === blob}`); }, photo: blob });
    expect(calls).toEqual(['create', `put:${pet.id}:true`]);
    expect(out).toEqual({ pet, photoFailed: false });
  });

  it('[REQ-FOT22-003] sin foto: identico a hoy, jamas se llama al avatar', async () => {
    const { createPetWithPhoto } = await load();
    let puts = 0;
    for (const photo of [null, undefined]) {
      const out = await createPetWithPhoto?.({ create: async () => pet, putAvatar: async () => { puts += 1; }, photo });
      expect(out).toEqual({ pet, photoFailed: false });
    }
    expect(puts).toBe(0);
  });

  it('[REQ-FOT22-004] la subida falla (red, 413, 415): la mascota se devuelve, photoFailed=true y no se relanza', async () => {
    const { createPetWithPhoto } = await load();
    for (const failure of [new TypeError('network'), Object.assign(new Error('x'), { code: 'ERR-MEDIA-TOO-LARGE' }), Object.assign(new Error('x'), { code: 'ERR-MEDIA-UNSUPPORTED' })]) {
      const out = await createPetWithPhoto?.({ create: async () => pet, putAvatar: async () => { throw failure; }, photo: blob });
      expect(out).toEqual({ pet, photoFailed: true });
    }
  });

  it('[REQ-FOT22-003] si la creacion falla se propaga el error y no se sube la foto', async () => {
    const { createPetWithPhoto } = await load();
    let puts = 0;
    const boom = new Error('422');
    await expect(createPetWithPhoto!({ create: async () => { throw boom; }, putAvatar: async () => { puts += 1; }, photo: blob })).rejects.toBe(boom);
    expect(puts).toBe(0);
  });

  it('[REQ-FOT22-003] si create devuelve null (409 de microchip, dialogo propio) se devuelve null y no se sube nada', async () => {
    const { createPetWithPhoto } = await load();
    let puts = 0;
    const out = await createPetWithPhoto?.({ create: async () => null, putAvatar: async () => { puts += 1; }, photo: blob });
    expect(out).toBeNull();
    expect(puts).toBe(0);
  });
});

describe('T3222 textos y validacion compartida (REQ-FOT22-002)', () => {
  it('[SC-022-003] [EDGE-022-001] el aviso tras crear con fallo de subida es el aprobado y lleva el nombre', async () => {
    const { photoUploadFailedNotice } = await load();
    expect(photoUploadFailedNotice?.('Luna')).toBe('Luna se creó, pero no pudimos guardar su foto. Puedes añadirla de nuevo desde su ficha.');
  });

  it('[REQ-FOT22-002] validatePhotoFile: JPEG/PNG/WebP hasta 2 MiB pasan; otro tipo y exceso devuelven los textos aprobados', async () => {
    const { validatePhotoFile } = await load();
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) expect(validatePhotoFile?.({ type, size: 2 * MiB })).toBeNull();
    expect(validatePhotoFile?.({ type: 'image/gif', size: 10 })).toBe('Ese formato no se admite. Usa JPEG, PNG o WebP.');
    expect(validatePhotoFile?.({ type: 'application/pdf', size: 10 })).toBe('Ese formato no se admite. Usa JPEG, PNG o WebP.');
    expect(validatePhotoFile?.({ type: 'image/jpeg', size: 2 * MiB + 1 })).toBe('La foto supera el máximo de 2 MB. Prueba con otra más ligera.');
  });

  it('[REQ-FOT22-002] validatePhotoDimensions: 64 x 64 pasa; 63 en cualquier lado es «demasiado pequeña»', async () => {
    const { validatePhotoDimensions } = await load();
    expect(validatePhotoDimensions?.({ width: 64, height: 64 })).toBeNull();
    const small = 'La foto es demasiado pequeña: usa una de al menos 64 × 64 px.';
    expect(validatePhotoDimensions?.({ width: 63, height: 500 })).toBe(small);
    expect(validatePhotoDimensions?.({ width: 500, height: 63 })).toBe(small);
  });
});

describe('T3222 cableado en PetsPage y PetForm (sin ruta ni contrato nuevos)', () => {
  const page = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
  const form = readFileSync('src/presentation/web/components/PetForm.tsx', 'utf8');

  it('[REQ-FOT22-004] createPet usa createPetWithPhoto con la API de media existente y avisa con photoUploadFailedNotice', () => {
    expect(page).toContain('createPetWithPhoto');
    expect(page).toContain('photoUploadFailedNotice');
    expect(page).toMatch(/putAvatar\(/);
  });

  it('[REQ-FOT22-001] PetForm entrega la foto por un 2.º argumento de onSubmit (PetFormBody no cambia) y monta el selector solo en el alta', () => {
    expect(form).toMatch(/onSubmit: \(body: PetFormBody, photo\?: Blob\)/);
    expect(form).toContain('PetPhotoPicker');
    expect(form).toContain("export type PetFormBody = Record<string, string | number | boolean | null>;");
  });

  it('[REQ-FOT22-002] no se duplica recorte ni saneo: ningun archivo nuevo del alta reimplementa exportAvatar/cropSquare', () => {
    const picker = readFileSync('src/presentation/web/components/PetPhotoPicker.tsx', 'utf8');
    expect(picker).toContain('AvatarEditorCore');
    expect(picker).not.toMatch(/function (exportAvatar|cropSquare|sanitize)/);
  });
});
