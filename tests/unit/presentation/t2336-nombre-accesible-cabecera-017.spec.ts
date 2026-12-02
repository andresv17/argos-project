/**
 * T2336 (Feature 017, `/keymaker`; NFR-017-004, WCAG 2.5.3): el enlace de cabecera «Perfil de {nombre}» no debe tener TEXTO visible que su nombre accesible no contenga. Las iniciales del avatar
 * como nodo de texto hacian que axe (`label-content-name-mismatch`, serious, medido a >= 640 px) leyera «A Ana»; en el chip se pintan con `::before` desde `data-initials`. El comportamiento por defecto
 * de `UserAvatar` (iniciales como texto) no cambia. La medida real con axe va en el e2e `tests/e2e/pulido-017/t2336-bloque-c-mascotas-tipis.spec.ts`.
 *
 * @implements NFR-017-004
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { UserAvatar } from '../../../src/presentation/web/components/UserAvatar.tsx';
import { ShellHeader } from '../../../src/presentation/web/pages/AppShell.tsx';

const noop = (): void => undefined;

describe('T2336 nombre accesible del chip de cabecera (NFR-017-004)', () => {
  it('con initialsAsPseudo las iniciales no son texto: van en data-initials y se pintan con ::before', () => {
    const html = renderToStaticMarkup(h(UserAvatar, { displayName: 'Ana Rivas', avatarVersion: null, size: 40, initialsAsPseudo: true }));
    expect(html).toContain('data-initials="AR"');
    expect(html).toContain('before:content-[attr(data-initials)]');
    expect(html.replace(/<[^>]*>/g, '')).toBe('');
  });

  it('por defecto las iniciales siguen siendo texto (sin cambio para el resto de usos)', () => {
    const html = renderToStaticMarkup(h(UserAvatar, { displayName: 'Ana Rivas', avatarVersion: null, size: 40 }));
    expect(html.replace(/<[^>]*>/g, '')).toBe('AR');
    expect(html).not.toContain('data-initials');
  });

  it('el chip de la cabecera conserva aria-label «Perfil de {nombre}», el nombre visible y NO tiene las iniciales como texto', () => {
    const html = renderToStaticMarkup(h(MemoryRouter, { initialEntries: ['/'] }, h(ShellHeader, { displayName: 'Ana Rivas', pendingRequests: 0, onLogout: noop } as never)));
    // 019 (T2613, D19-01 = a): el chip es ahora un botón disparador del menú de perfil; mismo nombre accesible y mismo criterio de iniciales.
    const chip = /<button [^>]*aria-label="Perfil de Ana Rivas"[^>]*>[\s\S]*?<\/button>/.exec(html)?.[0] ?? '';
    expect(chip).not.toBe('');
    expect(chip).toContain('data-initials="AR"');
    expect(chip.replace(/<[^>]*>/g, '')).toBe('Ana Rivas');
  });
});
