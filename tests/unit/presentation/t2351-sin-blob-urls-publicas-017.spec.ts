import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildContentSecurityPolicy, CONTENT_SECURITY_POLICY } from '../../../src/infrastructure/http/plugins/security-headers.ts';

/**
 * T2351 (Feature 017, Bloque E, GH #122; PRUEBAS ROJAS hasta T2352/T2353; `/keymaker`): sin `blob:` en la CSP ni URLs publicas nuevas (REQ-MED17-001; criterios G3 y G4 del acta
 * `claude/sati-017-T2350-2026-12-01.md`). La leccion del QR (015 H-B1) prohibe `blob:`: el lightbox y el cargador trabajan con las rutas propias y las URLs firmadas ya existentes.
 * Entradas legitimas en verde HOY (guardas de regresion): la CSP vigente no admite `blob:` ni comodines (con y sin host de medios) y `PhotoAlbum.tsx` no usa `blob:`. El resto es rojo por AUSENCIA de los
 * archivos nuevos. H-17-E2 (miniatura `blob:` de `HouseholdPhoto`) NO se fija aqui: el acta la deja condicionada a la comprobacion e2e de T2352/T2355.
 *
 * @implements REQ-MED17-001, NFR-017-003
 */
const NEW_FILES = [
  'src/presentation/web/image-lightbox.ts',
  'src/presentation/web/components/ImageLightbox.tsx',
  'src/presentation/web/upload-queue.ts',
  'src/presentation/web/components/UploadList.tsx',
] as const;
const stripped = (path: string): string => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const directive = (csp: string, name: string): string[] => (csp.split(';').map((d) => d.trim().split(/\s+/)).find((d) => d[0] === name) ?? []).slice(1);

describe('T2351 CSP sin blob: (REQ-MED17-001)', () => {
  it('[REQ-MED17-001][G4] la CSP vigente (con y sin host de medios) no admite blob: ni comodines en img-src', () => {
    const withHost = buildContentSecurityPolicy('argos-media.storage.googleapis.com');
    for (const csp of [CONTENT_SECURITY_POLICY, withHost]) {
      expect(csp).not.toContain('blob:');
      expect(directive(csp, 'img-src')).not.toContain('*');
      expect(directive(csp, 'img-src')).not.toContain('https:');
    }
    expect(directive(CONTENT_SECURITY_POLICY, 'img-src')).toEqual(["'self'", 'data:']);
  });
});

describe('T2351 modulos nuevos sin blob:, sin URLs publicas y sin dependencias (G3, G4, NFR-017-003)', () => {
  it.each(NEW_FILES)('[REQ-MED17-001][G4] %s existe', (file) => {
    expect(existsSync(file)).toBe(true);
  });

  it.each(NEW_FILES)('[REQ-MED17-001][G3][G4] %s no usa blob:/createObjectURL, ni fetch, ni URLs absolutas, ni temporizadores, y solo importa react y modulos propios', (file) => {
    expect(existsSync(file), file).toBe(true);
    const source = stripped(file);
    expect(source).not.toMatch(/\bblob:|createObjectURL|\bfetch\s*\(|https?:\/\/|\bsetTimeout\b|\bsetInterval\b/);
    for (const spec of [...source.matchAll(/from\s+'([^']+)'/g)].map((x) => x[1]!)) expect(spec.startsWith('.') || spec === 'react', `${file}: ${spec}`).toBe(true);
  });

  it('[REQ-MED17-001][G4] el album actual no usa blob:/createObjectURL (guarda de regresion del cargador multiple)', () => {
    expect(stripped('src/presentation/web/components/PhotoAlbum.tsx')).not.toMatch(/\bblob:|createObjectURL/);
  });
});
