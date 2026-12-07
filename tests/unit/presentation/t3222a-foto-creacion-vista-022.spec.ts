/**
 * T3222 [TEST] (022, Bloque B, [GH:#154]; REQ-FOT22-001, REQ-FOT22-003): vista del selector opcional de foto al crear mascota (render estatico).
 * Contrato que fija el diseno aprobado (claude/sati-022-T3221-selector.md): `fieldset` «Foto de perfil (opcional)» solo en el alta y encima de «URL del avatar (opcional)» (intacta);
 * ids con prefijo para no chocar con el editor de la ficha (`avatar-file`, `avatar-crop-help`); fila «Seleccionada» con «Cambiar foto» y «Quitar foto» (sin confirmacion);
 * error con `role="alert"` y `aria-invalid`. Nuevo: `components/PetPhotoPicker.tsx` (`PetPhotoPickerView`) y la prop `idPrefix` de `AvatarCropperView`.
 *
 * @implements REQ-FOT22-001, REQ-FOT22-003
 */
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AvatarCropperView, type AvatarCropperViewProps } from '../../../src/presentation/web/components/AvatarCropper.tsx';
import { PetForm } from '../../../src/presentation/web/components/PetForm.tsx';
import { profile } from './presentation-fixtures.ts';

const html = (el: ReactElement): string => renderToStaticMarkup(el);
const noop = (): void => undefined;
const asyncNoop = async (): Promise<void> => undefined;

function cropper(extra: Record<string, unknown> = {}): string {
  const props = { hasAvatar: false, hasImage: false, busy: false, error: null, previewSize: 256, onChoose: noop, onKeyDown: noop, onConfirm: noop, onCancel: noop, onRemove: noop, onPointerDown: noop, onPointerMove: noop, onPointerUp: noop, canvasRef: noop, ...extra } as AvatarCropperViewProps;
  return html(h(AvatarCropperView, props));
}

interface PickerViewProps { idPrefix: string; photo: { name: string; size: number } | null; error?: string | null; onChange: () => void; onRemove: () => void; children?: unknown }
async function loadPicker(): Promise<{ PetPhotoPickerView?: (p: PickerViewProps) => ReactElement }> {
  const path = '../../../src/presentation/web/components/PetPhotoPicker.tsx';
  return (await import(/* @vite-ignore */ path).catch(() => ({}))) as { PetPhotoPickerView?: (p: PickerViewProps) => ReactElement };
}
const picker = async (props: Partial<PickerViewProps> = {}): Promise<string> => {
  const { PetPhotoPickerView } = await loadPicker();
  return PetPhotoPickerView === undefined ? '' : html(h(PetPhotoPickerView as never, { idPrefix: 'new-pet-photo', photo: null, onChange: noop, onRemove: noop, ...props }));
};

describe('T3222 AvatarCropperView con prefijo de ids (sin chocar con la edicion)', () => {
  it('[REQ-FOT22-001] con idPrefix el input y la ayuda usan el prefijo y no quedan ids fijos', () => {
    const markup = cropper({ idPrefix: 'new-pet-photo', hasImage: true });
    expect(markup).toContain('id="new-pet-photo-file"');
    expect(markup).toContain('for="new-pet-photo-file"');
    expect(markup).toContain('id="new-pet-photo-crop-help"');
    expect(markup).toContain('aria-describedby="new-pet-photo-crop-help"');
    expect(markup).not.toContain('id="avatar-file"');
    expect(markup).not.toContain('id="avatar-crop-help"');
  });

  it('[REQ-FOT22-003] sin idPrefix (ficha) los ids siguen siendo avatar-file y avatar-crop-help', () => {
    const markup = cropper({ hasImage: true });
    expect(markup).toContain('id="avatar-file"');
    expect(markup).toContain('id="avatar-crop-help"');
  });

  it('[REQ-FOT22-001] con error el input queda aria-invalid y enlazado al mensaje', () => {
    const markup = cropper({ idPrefix: 'new-pet-photo', error: 'Ese formato no se admite. Usa JPEG, PNG o WebP.' });
    expect(markup).toContain('role="alert"');
    expect(markup).toMatch(/<input[^>]*id="new-pet-photo-file"[^>]*aria-invalid="true"|<input[^>]*aria-invalid="true"[^>]*id="new-pet-photo-file"/);
    expect(markup).toMatch(/<input[^>]*aria-describedby="[^"]*new-pet-photo-error/);
  });
});

describe('T3222 PetPhotoPickerView (fila de foto del alta)', () => {
  it('[REQ-FOT22-001] sin foto: fieldset con leyenda y ayuda de limites, sin «Quitar foto»', async () => {
    const markup = await picker();
    expect(markup).toContain('<fieldset');
    expect(markup).toContain('Foto de perfil (opcional)');
    expect(markup).toContain('JPEG, PNG o WebP, hasta 2 MB y de al menos 64 × 64 px.');
    expect(markup).not.toContain('Quitar foto');
  });

  it('[REQ-FOT22-001] con foto lista: nombre, tamano, «Se guardara al crear la mascota.», «Cambiar foto» y «Quitar foto» (sin dialogo de confirmacion)', async () => {
    const markup = await picker({ photo: { name: 'luna.jpg', size: 186_778 } });
    expect(markup).toContain('luna.jpg');
    expect(markup).toContain('Se guardará al crear la mascota.');
    expect(markup).toContain('>Cambiar foto</button>');
    expect(markup).toContain('>Quitar foto</button>');
    expect(markup).not.toContain('alertdialog');
    expect(markup).toContain('aria-label="Vista previa de la foto elegida para la mascota: luna.jpg"');
  });

  it('[REQ-FOT22-001] la region de estado esta siempre montada y los ids llevan el prefijo', async () => {
    const markup = await picker({ photo: { name: 'luna.jpg', size: 1000 } });
    expect(markup).toMatch(/<p[^>]*role="status"[^>]*class="sr-only"|<p[^>]*class="sr-only"[^>]*role="status"/);
    expect(markup).not.toContain('id="avatar-');
  });
});

describe('T3222 PetForm: el selector solo existe en el alta', () => {
  it('[REQ-FOT22-001] el alta ofrece el fieldset de foto ENCIMA de «URL del avatar (opcional)», que sigue intacta', () => {
    const markup = html(h(PetForm, { profile: null, onSubmit: asyncNoop, onCancel: noop }));
    const photo = markup.indexOf('Foto de perfil (opcional)');
    const url = markup.indexOf('URL del avatar (opcional)');
    expect(photo).toBeGreaterThan(-1);
    expect(url).toBeGreaterThan(photo);
    expect(markup).toContain('id="new-pet-photo-file"');
    expect(markup).toContain('id="new-pet-avatarUrl"');
    expect(markup).not.toContain('id="avatar-file"');
  });

  it('[REQ-FOT22-003] la edicion no cambia: sin selector de foto, con la URL del avatar como hoy', () => {
    const markup = html(h(PetForm, { profile: profile('p1', 'Kiwi'), onSubmit: asyncNoop, onCancel: noop }));
    expect(markup).not.toContain('Foto de perfil (opcional)');
    expect(markup).not.toContain('type="file"');
    expect(markup).toContain('URL del avatar (opcional)');
  });
});
