import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/** reglas de capa de src/presentation sobre el código real. */
const WEB = 'src/presentation/web';
const IMPORT = /(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g;

function filesOf(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? filesOf(full) : [full];
  });
}

const sources = filesOf(WEB).filter((f) => /\.(?:ts|tsx)$/.test(f));
const importsOf = (file: string): string[] =>
  [...readFileSync(file, 'utf8').matchAll(IMPORT)].map((m) => {
    const spec = (m[1] ?? m[2] ?? m[3])!;
    return spec.startsWith('.') ? relative('src', normalize(join(dirname(file), spec))) : `paquete:${spec}`;
  });

describe('arquitectura de la presentación', () => {
  it('[INV-ARCH-004][REQ-UI-002] src/presentation/web solo importa de sí misma, de `domain/legal/legal-documents.ts` (013, Q13-01), de módulos concretos de src/generated y de react, react-dom y react-router-dom', () => {
    // Enmienda acotada (023, autorizada por Neo el 2026-12-13, opción b): pares exactos archivo -> dominio de novedades, sin comodines.
    const EXCEPCIONES_023 = [
      'src/presentation/web/components/NovedadesFooterLink.tsx -> domain/novedades/novedades-content.ts',
      'src/presentation/web/novedades-seen.ts -> domain/novedades/novedades.ts',
      'src/presentation/web/pages/NovedadesPage.tsx -> domain/novedades/novedades.ts',
      'src/presentation/web/pages/NovedadesPage.tsx -> domain/novedades/novedades-content.ts',
    ];
    const allowed = (target: string): boolean =>
      target.startsWith('presentation/web/') ||
      // Feature 013 (Q13-01 = B, decidido por Neo): la presentación puede importar SOLO los metadatos legales puros del dominio (única fuente de la versión legal).
      target === 'domain/legal/legal-documents.ts' ||
      ['generated/api/client.ts', 'generated/api/openapi-types.ts', 'generated/errors/error-codes.ts', 'generated/errors/field-errors.ts', 'generated/v40/errors/error-codes.ts', 'generated/v42/errors/error-codes.ts', 'generated/v45/errors/error-codes.ts', 'generated/v45/api/client.ts', 'generated/v45/api/openapi-types.ts', 'generated/v46/errors/error-codes.ts', 'generated/v46/api/client.ts', 'generated/v47/api/client.ts', 'generated/v46/api/openapi-types.ts', 'generated/schemas/validators.cjs', 'generated/schemas/validators.mjs', 'generated/v31/schemas/validators.mjs', 'generated/v41/schemas/validators.mjs', 'generated/catalogs/index.ts', 'generated/machines/sanitary-alert.machine.ts'].includes(target) ||
      ['paquete:react', 'paquete:react-dom', 'paquete:react-dom/client', 'paquete:react-router-dom'].includes(target);
    // J2 (T2467, AD-17-44): `react-dom` (solo `createPortal` del calendario propio de `DateField`) es la misma dependencia ya instalada que `react-dom/client`; no se añade ningún paquete.
    const offending = sources.flatMap((f) => importsOf(f).filter((t) => !allowed(t) && !EXCEPCIONES_023.includes(`${f} -> ${t}`)).map((t) => `${f} -> ${t}`));
    expect([sources.length > 10, offending]).toEqual([true, []]);
  });

  it('[REQ-UI-002] sin dependencias de tiempo medido ni entropía en la UI: ni Date, ni performance.now, ni temporizadores, ni Math.random', () => {
    const forbidden = /\bnew Date\b|\bDate\.now\b|\bperformance\.now\b|\bsetTimeout\b|\bsetInterval\b|\bMath\.random\b/;
    // Enmienda T288/T293/T581 (autorizada por Neo): solo estos tres módulos pueden usar temporizadores (debounce de 300 ms, aviso previo de expiración y planificador de la renovación al 80 %).
    const allowedTimers = ['use-debounced-value.ts', 'idle-notice.ts', 'browser-scheduler.ts'];
    expect(sources.filter((f) => !allowedTimers.some((m) => f.endsWith(m)) && forbidden.test(readFileSync(f, 'utf8')))).toEqual([]);
  });

  it('[REQ-UI-002][REQ-UI-007] sin lógica de negocio en componentes: ni capas interiores, ni cálculo de alertas, edades o colores de dueño', () => {
    const components = sources.filter((f) => f.includes('/components/') || f.includes('/pages/'));
    const business = /daysRemaining\s*[<>]=?|diffInCalendarDays|OWNER_COLOR_\$\{|% ?8|totalDays\s*[-+*/]|(?<![\w.])canEdit\s+=\s+(?!=)/;
    const code = (f: string): string => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect([components.length >= 10, components.filter((f) => business.test(code(f)))]).toEqual([true, []]);
  });

  it('[REQ-UI-004] el punto de entrada es index.html → src/presentation/web/main.tsx y la presentación v1 ya no existe', () => {
    const index = readFileSync('index.html', 'utf8');
    // Enmienda T1235 (ADR-009-17): el portal propio `admin` es el único hermano permitido de `web`; cualquier otra carpeta falla.
    const allowedEntries = ['web', 'admin', '.gitkeep'];
    const legacy = readdirSync('src/presentation').filter((e) => !allowedEntries.includes(e));
    expect([index.includes('src="/src/presentation/web/main.tsx"'), index.includes('lang="es"'), legacy]).toEqual([true, true, []]);
  });
});
