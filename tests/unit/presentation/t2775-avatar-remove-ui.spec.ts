/** 020 T2775 (REQ-MED20-003): «Eliminar foto» en «Mi cuenta» con confirmación (AlertDialog) y DELETE /account/avatar. */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AvatarCropperView, type AvatarCropperViewProps } from '../../../src/presentation/web/components/AvatarCropper.tsx';
import { REMOVE_AVATAR_COPY } from '../../../src/presentation/web/avatar-remove.ts';
import { userAvatarProblemMessage } from '../../../src/presentation/web/user-avatar-api.ts';

const noop = (): void => undefined;
const base: AvatarCropperViewProps = { hasAvatar: true, hasImage: false, busy: false, error: null, previewSize: 256, onChoose: noop, onKeyDown: noop, onConfirm: noop, onCancel: noop, onRemove: noop, onPointerDown: noop, onPointerMove: noop, onPointerUp: noop, canvasRef: noop };
const view = (o: Partial<AvatarCropperViewProps> = {}): string => renderToStaticMarkup(h(AvatarCropperView, { ...base, ...o }));

describe('t2775 eliminar foto de la cuenta', () => {
  it('[REQ-MED20-003] con foto y modo de confirmación el control se llama «Eliminar foto»', () => {
    expect(view({ removeLabel: REMOVE_AVATAR_COPY.button })).toContain('>Eliminar foto</button>');
    expect(view()).toContain('>Quitar foto</button>'); // la mascota conserva su rótulo (t586)
    expect(view({ hasAvatar: false, removeLabel: REMOVE_AVATAR_COPY.button })).not.toContain('Eliminar foto');
  });
  it('la confirmación es un alertdialog con Cancelar y confirmar, y explica el efecto', () => {
    const html = view({ removeLabel: REMOVE_AVATAR_COPY.button, confirmingRemove: true, onConfirmRemove: noop, onCancelRemove: noop });
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain(REMOVE_AVATAR_COPY.question);
    expect(html).toContain(`>${REMOVE_AVATAR_COPY.confirm}</button>`);
    expect(html).toContain('>Cancelar</button>');
    expect(view({ removeLabel: REMOVE_AVATAR_COPY.button })).not.toContain('alertdialog');
  });
  it('«Mi cuenta» usa el modo de confirmación y la API DELETE /account/avatar; los errores usan userAvatarProblemMessage', () => {
    const cropper = readFileSync('src/presentation/web/components/AvatarFramer.tsx', 'utf8'); // 021 N: el contenedor vive en el encuadrador
    expect(cropper).toMatch(/<AvatarEditorCore[\s\S]*?confirmRemove/);
    expect(readFileSync('src/presentation/web/user-avatar-api.ts', 'utf8')).toContain("send('DELETE', '/account/avatar')");
    expect(cropper).toContain('userAvatarProblemMessage');
    expect(userAvatarProblemMessage('ERR-MEDIA-TOO-LARGE')).toContain('2 MB');
  });
});
