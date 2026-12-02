/**
 * T2513 (018, REQ-IAC18-004, REQ-IAC18-003, SC-018-003): las exclusiones de Cloud Logging descartan las URLs con token/PII y solo ellas;
 * `deploy-argos.yml` no contiene secretos en claro. Evalua los filtros reales de `terraform/logging.tf` contra URLs de muestra
 * (subconjunto del lenguaje de filtros: `:"sub"` = contiene, `=~ "re"` = regex RE2, AND/OR/parentesis no anidados).
 *
 * @implements REQ-IAC18-004, REQ-IAC18-003, SC-018-003
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const logging = readFileSync(join(process.cwd(), 'terraform', 'logging.tf'), 'utf8');
const deploy = readFileSync(join(process.cwd(), '.github', 'workflows', 'deploy-argos.yml'), 'utf8');

const filters: string[] = [...logging.matchAll(/^\s*filter\s*=\s*"((?:[^"\\]|\\.)*)"/gm)].map((m) => m[1]!.replace(/\\"/g, '"').replace(/\\\\/g, '\\'));

function clauseMatches(url: string, clause: string): boolean {
  const contains = clause.match(/httpRequest\.requestUrl\s*:\s*"([^"]*)"/);
  if (contains) return url.includes(contains[1]!);
  const regex = clause.match(/httpRequest\.requestUrl\s*=~\s*"([^"]*)"/);
  if (regex) return new RegExp(regex[1]!).test(url);
  return true; // resource.type="cloud_run_revision": todas las muestras son de Cloud Run
}

/** Evalua `A AND (B OR C)` sin anidamiento. */
function filterMatches(filter: string, url: string): boolean {
  const orGroup = filter.match(/\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*$/);
  const prefix = (orGroup ? filter.slice(0, orGroup.index) : filter).split(/\s+AND\s+/).filter((c) => c.trim() !== '' );
  const prefixOk = prefix.every((c) => clauseMatches(url, c));
  if (!orGroup) return prefixOk;
  return prefixOk && orGroup[1]!.split(/\s+OR\s+/).some((c) => clauseMatches(url, c));
}
const excluded = (url: string): boolean => filters.some((f) => filterMatches(f, url));

describe('T2513 exclusiones de Cloud Logging (REQ-IAC18-004, SC-018-003)', () => {
  it('[REQ-IAC18-004][SC-018-003] se extraen los filtros de logging.tf', () => {
    expect(filters.length).toBeGreaterThanOrEqual(8);
  });

  it.each([
    ['ficha QR publica /e/', 'https://tipi.pet/e/Zx9TOKENabc'],
    ['ficha QR con query', 'https://tipi.pet/e/Zx9TOKENabc?lang=es'],
    ['API de emergencia', 'https://tipi.pet/api/emergency/Zx9TOKENabc'],
    ['vista previa de mascotas con petIds', 'https://tipi.pet/api/households/h1/clinical-summary/pets?petIds=p1,p2'],
    ['vista previa en host run.app', 'https://argos-abc-uc.a.run.app/api/households/h1/clinical-summary/pets?petIds=p1'],
  ])('[REQ-IAC18-004][SC-018-003] EXCLUYE: %s', (_l, url) => {
    expect(excluded(url)).toBe(true);
  });

  it.each([
    ['ruta /e/ solo como segmento intermedio (filtro anclado)', 'https://tipi.pet/api/pets/e/abc'],
    ['/e/ en el query de otra ruta (filtro anclado)', 'https://tipi.pet/api/pets?next=/e/abc'],
    ['/api/emergency/ en el query de otra ruta (filtro anclado)', 'https://tipi.pet/api/pets?x=/api/emergency/abc'],
    ['prefijo parecido /events', 'https://tipi.pet/events'],
    ['/emergency sin token', 'https://tipi.pet/api/emergencyx/abc'],
    ['otra ruta de clinical-summary', 'https://tipi.pet/api/households/h1/clinical-summary'],
    ['salud', 'https://tipi.pet/healthz'],
    ['listado de mascotas', 'https://tipi.pet/api/pets'],
  ])('CONSERVA: %s', (_l, url) => {
    expect(excluded(url)).toBe(false);
  });

  it('el filtro de /e/ y /api/emergency/ esta anclado con regex (^https?://host/)', () => {
    const e = filters.find((f) => f.includes('/e/') && f.includes('=~'));
    const api = filters.find((f) => f.includes('/api/emergency/') && f.includes('=~'));
    expect(e).toMatch(/\^https\?:\/\/\[\^\/\]\+\/e\//);
    expect(api).toMatch(/\^https\?:\/\/\[\^\/\]\+\/api\/emergency\//);
  });

  describe('deploy-argos.yml sin secretos en claro (REQ-IAC18-003)', () => {
    const lines = deploy.split('\n').filter((l) => !/^\s*#/.test(l));
    it('[REQ-IAC18-003][SC-018-002] ningun valor literal con forma de secreto (hex >= 32, AIza, llave privada, postgres://user:pass@)', () => {
      // Se excluyen las referencias `uses: accion@<sha de commit>` (pin de acciones, no secretos).
      const text = lines.filter((l) => !/^\s*-?\s*uses:/.test(l)).join('\n');
      expect(text).not.toMatch(/\b[0-9a-fA-F]{40,}\b/);
      expect(text).not.toMatch(/AIza[0-9A-Za-z_-]{20,}/);
      expect(text).not.toMatch(/-----BEGIN [A-Z ]*PRIVATE KEY-----/);
      expect(text).not.toMatch(/postgres(ql)?:\/\/[^\s:@$]+:[^\s@$]+@/);
    });
    it('[REQ-IAC18-003] toda variable cuyo nombre contiene SECRET/KEY/PASSWORD/TOKEN se asigna desde secrets./vars. (o github.token) o por version, nunca literal', () => {
      const offenders = lines.filter((l) => /^\s*[A-Z][A-Z0-9_]*(SECRET|API_KEY|PASSWORD|TOKEN)[A-Z0-9_]*:\s*\S/.test(l) && !/\$\{\{\s*(secrets|vars|github)\./.test(l));
      expect(offenders).toEqual([]);
    });
  });
});
