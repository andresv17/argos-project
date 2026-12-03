/** 020 T2774 (REQ-MED20-002, AD-20-10): la foto de perfil de «Mi cuenta» abre en el mismo visor, con el mismo tamaño/resolución que las de mascotas (regresión; T2773 = no reproducible). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { avatarImagePath, userAvatarImagePath } from '../../../src/presentation/web/view-model.ts';
import { AVATAR_OUTPUT_SIZE } from '../../../src/presentation/web/avatar-crop.ts';

const read = (p: string): string => readFileSync(`src/presentation/web/${p}`, 'utf8');
const lightboxBlock = (source: string): string => {
  const start = source.indexOf('<ImageLightbox');
  return source.slice(start, source.indexOf('/>', source.indexOf('renderTrigger', start) + 1) + 2);
};

describe('t2774 foto de perfil de la cuenta en el visor', () => {
  it('[REQ-MED20-002] ambas superficies usan el mismo ImageLightbox con su ruta propia y sin tamaño propio', () => {
    for (const block of [lightboxBlock(read('pages/AccountPage.tsx')), lightboxBlock(read('components/PetDashboard.tsx'))]) {
      expect(block).toContain('src={imagePath}');
      expect(block).not.toMatch(/pixelated|width|height|className="[^"]*(w-|h-)\d/);
    }
  });
  it('la resolución de origen es la misma: un solo recortador de 512 × 512 para cuenta y mascota', () => {
    expect(AVATAR_OUTPUT_SIZE).toBe(512);
    const cropper = read('components/AvatarCropper.tsx');
    expect(read('pages/AccountPage.tsx')).toContain('UserAvatarEditor');
    expect(cropper).toContain('exportAvatar(');
    expect(cropper.match(/^export function \w*AvatarEditor/gm)?.length).toBeGreaterThanOrEqual(2);
  });
  it('rutas propias, sin id de usuario ni URL externa', () => {
    expect(userAvatarImagePath(3)).toBe('/api/account/avatar?v=3');
    expect(avatarImagePath('p1', 3)).toBe('/api/pets/p1/avatar?v=3');
    expect(userAvatarImagePath(null)).toBeNull();
  });
});
