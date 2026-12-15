/**
 * Orden de Neo (024): todo control accionable muestra el cursor de mano. Regla global en la hoja de la web y del portal admin
 * (boton, role=button, enlace con href, summary, input file y su ::file-selector-button, label de checkbox/radio), sin tocar deshabilitados
 * ni los cursores explicitos (especificidad 0 con :where). Inspeccion de fuente.
 *
 * @implements REQ-CLI20-003
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('cursor pointer global en controles (024)', () => {
  for (const file of ['src/presentation/web/styles.css', 'src/presentation/admin/styles.css']) {
    const css = readFileSync(file, 'utf8');
    it(`${file}: la regla base cubre los controles y excluye deshabilitados`, () => {
      const m = /:where\(([^)]*(?:\([^)]*\)[^)]*)*)\):not\(([^)]*)\)\s*\{\s*cursor:\s*pointer/.exec(css);
      expect(m?.[1]).toBeTypeOf('string');
      for (const sel of ['button', "[role='button']", 'a[href]', 'summary', "input[type='file']", "input[type='checkbox']", "input[type='radio']"]) expect(m?.[1]).toContain(sel);
      expect(m?.[2]).toContain(':disabled');
      expect(m?.[2]).toContain("[aria-disabled='true']");
    });
    it(`${file}: el boton interno del input file tiene cursor pointer (Seleccionar archivo)`, () => {
      expect(css).toMatch(/input\[type='file'\]::file-selector-button\s*\{\s*cursor:\s*pointer/);
      expect(css).toMatch(/input\[type='file'\]:disabled::file-selector-button\s*\{\s*cursor:\s*not-allowed/);
    });
  }
  it('Respaldo: el input file de Importar usa la hoja global (sin cursor explicito distinto)', () => {
    const src = readFileSync('src/presentation/web/pages/BackupPage.tsx', 'utf8');
    expect(src).not.toMatch(/cursor-(default|not-allowed|auto)[^"]*file/);
    expect(src).toMatch(/type="file"/);
  });
});
