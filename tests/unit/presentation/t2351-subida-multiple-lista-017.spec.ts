import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

/**
 * T2351 (Feature 017, Bloque E, GH #122; PRUEBAS ROJAS hasta T2353; `/keymaker`): forma SSR de la LISTA DE SUBIDA del cargador multiple (REQ-MED17-002, EDGE-017-003; criterios U7, U10, U11 y G6 del acta
 * `claude/sati-017-T2350-2026-12-01.md` §3.1, §3.6, §3.7). H-17-E3: el foco tras «Subir»/«Reintentar»/«Quitar»/«Terminar» (U8) y el anuncio real (U10 en navegador) son de T2355.
 *
 * Contrato que fija esta prueba para T2353: `src/presentation/web/components/UploadList.tsx` exporta `UploadListView` (presentacional, SSR) con props `idPrefix`, `headingLevel`, `rows` (forma `Row` de `upload-queue.ts`),
 * `summary`, `progress` (`{ processed, total }`), `canRetryAll`, `finished`, `onRetry(id)`, `onRetryFailed`, `onRemove(id)`, `onFinish`. Una `section` con encabezado «Subida de fotos» enfocable (`tabIndex=-1`), `<progress>` determinado,
 * `ul` con una fila por foto (nombre, estado en TEXTO), EXACTAMENTE un `role="status"` (el resumen) y ningun `role="alert"` por fila (EDGE-017-003), botones por fila con nombre accesible «Reintentar {nombre}» / «Quitar {nombre}».
 *
 * @implements REQ-MED17-002, EDGE-017-003, SC-017-007
 */
interface Row { readonly id: string; readonly name: string; readonly status: string; readonly detail: string | null; readonly retryable: boolean; readonly waiting: boolean }
interface ListModule { UploadListView(props: Record<string, unknown>): JSX.Element }

const MODULE_PATH = '../../../src/presentation/web/components/UploadList.tsx';
const noop = (): void => undefined;
const row = (n: number, status: string, extra: Partial<Row> = {}): Row => ({ id: `f${n}`, name: `foto-${n}.jpg`, status, detail: null, retryable: false, waiting: false, ...extra });
async function render(props: Record<string, unknown>): Promise<string> {
  const mod = (await import(/* @vite-ignore */ MODULE_PATH)) as ListModule;
  return renderToStaticMarkup(
    h(mod.UploadListView as never, { idPrefix: 'album', headingLevel: 3, rows: [], summary: '', progress: { processed: 0, total: 0 }, canRetryAll: false, finished: false, onRetry: noop, onRetryFailed: noop, onRemove: noop, onFinish: noop, ...props } as never),
  );
}
const count = (markup: string, re: RegExp): number => (markup.match(re) ?? []).length;
const MIXED: readonly Row[] = [
  row(1, 'DONE'),
  row(2, 'FAILED', { detail: 'No se subió: se perdió la conexión. Revisa tu red e inténtalo de nuevo.', retryable: true }),
  row(3, 'FAILED', { detail: 'No se subió: pesa más de 10 MB. Prueba con una más pequeña.', retryable: false }),
  row(4, 'SKIPPED', { detail: 'No se intentó: se agotó el espacio de tus archivos.', retryable: true }),
  row(5, 'UPLOADING'),
  row(6, 'QUEUED'),
  row(7, 'QUEUED', { waiting: true, detail: 'En espera: servicio ocupado' }),
];

describe('T2351 UploadListView: estructura y anuncios (U10, EDGE-017-003)', () => {
  it('[EDGE-017-003][U10] EXACTAMENTE un role="status" (el resumen) y cero role="alert" por fila, aun con errores', async () => {
    const markup = await render({ rows: MIXED, summary: 'Terminó: 1 subidas y 3 sin subir. Revisa el detalle de cada foto.', progress: { processed: 4, total: 7 }, finished: true });
    expect(count(markup, /role="status"/g)).toBe(1);
    expect(count(markup, /role="alert"/g)).toBe(0);
    expect(/<[a-z]+[^>]*role="status"[^>]*>([\s\S]*?)<\/[a-z]+>/.exec(markup)?.[1]).toBe('Terminó: 1 subidas y 3 sin subir. Revisa el detalle de cada foto.');
  });

  it('[EDGE-017-003][U10] el resumen no repite nombres de archivo y el nombre solo aparece en su propia fila', async () => {
    const markup = await render({ rows: MIXED, summary: 'Subiendo fotos: 1 de 7 procesadas.', progress: { processed: 1, total: 7 } });
    const status = /<[a-z]+[^>]*role="status"[^>]*>([\s\S]*?)<\/[a-z]+>/.exec(markup)?.[1] ?? '';
    expect(status).not.toContain('foto-');
    expect(count(markup, /foto-2\.jpg/g)).toBeGreaterThanOrEqual(1);
  });

  it('[REQ-MED17-002][U10] <progress> determinado: max = filas validas, value = procesadas; encabezado «Subida de fotos» enfocable y lista con nombre accesible', async () => {
    const markup = await render({ rows: MIXED, summary: 'x', progress: { processed: 4, total: 7 } });
    expect(markup).toMatch(/<progress\b(?=[^>]*\bmax="7")(?=[^>]*\bvalue="4")[^>]*>/);
    expect(markup).toMatch(/<h3\b[^>]*tabindex="-1"[^>]*>Subida de fotos<\/h3>/i);
    expect(markup).toContain('aria-label="Fotos por subir"');
    expect(count(markup, /<li\b/g)).toBe(7);
  });

  it('[REQ-MED17-002][G6] cada estado se dice en TEXTO (no solo color): En espera, Subiendo…, Subida y el detalle de fallo/omision de §3.6', async () => {
    const text = (await render({ rows: MIXED, summary: 'x', progress: { processed: 4, total: 7 } })).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    for (const expected of [
      'Subida',
      'Subiendo…',
      'En espera',
      'En espera: servicio ocupado',
      'No se subió: se perdió la conexión. Revisa tu red e inténtalo de nuevo.',
      'No se subió: pesa más de 10 MB. Prueba con una más pequeña.',
      'No se intentó: se agotó el espacio de tus archivos.',
    ]) expect(text, expected).toContain(expected);
    expect(text).not.toMatch(/\bERR-|\b409\b|\b429\b|blob/i);
  });
});

describe('T2351 UploadListView: acciones por fila y globales (U7)', () => {
  it('[EDGE-017-003][U7] «Reintentar {nombre}» solo en filas reintentables; las no reintentables solo ofrecen «Quitar {nombre}»', async () => {
    const markup = await render({ rows: MIXED, summary: 'x', progress: { processed: 4, total: 7 }, finished: true });
    expect(markup).toContain('aria-label="Reintentar foto-2.jpg"');
    expect(markup).toContain('aria-label="Reintentar foto-4.jpg"');
    expect(markup).not.toContain('aria-label="Reintentar foto-3.jpg"');
    expect(markup).not.toContain('aria-label="Reintentar foto-1.jpg"');
    expect(markup).toContain('aria-label="Quitar foto-3.jpg"');
  });

  it('[EDGE-017-003][U7] «Reintentar las que fallaron (n)» solo con canRetryAll; «Terminar» solo al finalizar', async () => {
    const base = { rows: MIXED, summary: 'x', progress: { processed: 4, total: 7 } };
    const done = await render({ ...base, canRetryAll: true, finished: true });
    expect(done).toMatch(/<button\b[^>]*>Reintentar las que fallaron \(2\)<\/button>/);
    expect(done).toMatch(/<button\b[^>]*>Terminar<\/button>/);
    const running = await render({ ...base, canRetryAll: false, finished: false });
    expect(running).not.toContain('Reintentar las que fallaron');
    expect(running).not.toContain('Terminar');
  });

  it('[REQ-MED17-002][U11] a 320 las acciones de la fila son de al menos 48 px (min-h-12) y la fila deja que el nombre largo se parta (break-words)', async () => {
    const markup = await render({ rows: [row(1, 'FAILED', { retryable: true, detail: 'No se subió: se perdió la conexión. Revisa tu red e inténtalo de nuevo.' })], summary: 'x', progress: { processed: 1, total: 1 }, finished: true });
    for (const button of markup.match(/<button\b[^>]*>/g) ?? []) expect(button).toContain('min-h-12');
    expect(markup).toContain('break-words');
  });
});
