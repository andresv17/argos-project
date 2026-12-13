import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AcceptedHistory } from '../../../src/presentation/admin/AcceptedHistory.tsx';
import { SolicitudesSection } from '../../../src/presentation/admin/AdminPortal.tsx';

/**
 * Lote 2026-12-13, ítem 1 (023, REQ-USR23-006): al aprobar una solicitud en `/admin → Solicitudes`, «Últimos aceptados» se vuelve a cargar sin recargar la página. Sin DOM en el repo: se verifica el
 * cableado (aprobar notifica al padre, el padre cambia `refreshKey`, el historial depende de `refreshKey` para recargar) y que ambos paneles se montan.
 * @implements REQ-USR23-006
 */
const read = (file: string): string => readFileSync(`src/presentation/admin/${file}`, 'utf8');

describe('refresco de «Últimos aceptados» tras aprobar', () => {
  it('RegistrationsPanel avisa solo ante una aprobación real (no rechazo ni 404)', () => {
    const src = read('RegistrationsPanel.tsx');
    expect(src).toContain("if (result.kind === 'OK' && action === 'approve') onApproved?.();");
  });
  it('AcceptedHistory vuelve a cargar cuando cambia refreshKey', () => {
    const src = read('AcceptedHistory.tsx');
    expect(src).toMatch(/useEffect\(\(\) => \{\s*void load\(\);\s*\}, \[load, refreshKey\]\);/);
  });
  it('SolicitudesSection incrementa la clave en onApproved y la pasa al historial', () => {
    const src = read('AdminPortal.tsx');
    expect(src).toContain('onApproved={() => setAcceptedKey((key) => key + 1)}');
    expect(src).toContain('<AcceptedHistory onSessionLost={onSessionLost} refreshKey={acceptedKey} />');
  });
  it('ambos paneles se montan juntos en Solicitudes', () => {
    const markup = renderToStaticMarkup(h(SolicitudesSection, { onSessionLost: () => undefined, showDisputes: false, isRoot: false }));
    expect(markup).toContain('Solicitudes de registro');
    expect(markup).toContain('Últimos 10 aceptados');
    expect(renderToStaticMarkup(h(AcceptedHistory, { onSessionLost: () => undefined, refreshKey: 3 }))).toContain('Últimos 10 aceptados');
  });
});
