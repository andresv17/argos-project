import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * T436 (REQ-IAC-001, REQ-IAC-002, REQ-IAC-003, REQ-IAC-009, REQ-SEC-001; H-MIF-004; D-25): raíz plana de Terraform.
 * Pruebas estáticas por lectura (Terraform no se ejecuta aquí).
 */
const DIR = join(process.cwd(), 'terraform');
const read = (f: string): string => readFileSync(join(DIR, f), 'utf8');
const tfFiles = (): string[] => readdirSync(DIR).filter((f) => f.endsWith('.tf'));
/** Quita comentarios de línea para no confundir texto explicativo con código. */
const code = (f: string): string => read(f).replace(/^\s*(#|\/\/).*$/gm, '');
const allCode = (): string => tfFiles().map(code).join('\n');
/** Rutas relativas a terraform/ de los archivos de terraform/tests/ (T2526, terraform test). */
const testFiles = (): string[] => {
  const t = join(DIR, 'tests');
  return existsSync(t) ? readdirSync(t).map((f) => join('tests', f)) : [];
};
/**
 * Subdirectorios no permitidos en `dir`: solo `.terraform*` (caché local) y `tests` (T2526).
 * Cualquier otro (p. ej. `modules`) se reporta.
 */
const subdirsNoPermitidos = (dir: string): string[] =>
  readdirSync(dir).filter(
    (e) => statSync(join(dir, e)).isDirectory() && e !== 'tests' && !e.startsWith('.terraform'),
  );
/**
 * Entradas no permitidas en `dir/tests/`: solo archivos `*.tftest.hcl`, sin subdirectorios, y sin
 * bloques `module` ni `locals` dentro de ellos. Devuelve rutas relativas a `dir`.
 */
const testsNoPermitidos = (dir: string): string[] => {
  const t = join(dir, 'tests');
  if (!existsSync(t)) return [];
  return readdirSync(t)
    .filter((e) => {
      if (statSync(join(t, e)).isDirectory() || !/\.tftest\.hcl$/.test(e)) return true;
      return /^\s*(module|locals)\b/m.test(readFileSync(join(t, e), 'utf8'));
    })
    .map((e) => join('tests', e));
};

describe('terraform/ raíz plana (T436)', () => {
  it('existen los cinco archivos raíz', () => {
    for (const f of ['provider.tf', 'backend.tf', 'variables.tf', 'outputs.tf', 'services.tf']) {
      expect(existsSync(join(DIR, f)), f).toBe(true);
    }
  });

  it('es plana: sin module, sin modules/ y sin locals.tf ni bloques locals', () => {
    expect(existsSync(join(DIR, 'modules'))).toBe(false);
    expect(existsSync(join(DIR, 'locals.tf'))).toBe(false);
    expect(allCode()).not.toMatch(/^\s*module\s+"/m);
    expect(allCode()).not.toMatch(/^\s*locals\s*\{/m);
    expect(subdirsNoPermitidos(DIR), 'subdirectorios no permitidos en terraform/').toEqual([]);
  });

  it('terraform/tests/ solo admite archivos *.tftest.hcl (sin .tf, sin subdirectorios, sin module/locals)', () => {
    expect(testsNoPermitidos(DIR), 'entradas no permitidas en terraform/tests/').toEqual([]);
  });

  it('backend "gcs" vacío (sin valores; CI inyecta -backend-config)', () => {
    expect(code('backend.tf')).toMatch(/backend\s+"gcs"\s*\{\s*\}/);
  });

  it('proveedor google exacto 7.46.2 y required_version exacto 1.17.2', () => {
    const p = code('provider.tf');
    expect(p).toMatch(/required_version\s*=\s*"1\.17\.2"/);
    expect(p).toMatch(/source\s*=\s*"hashicorp\/google"/);
    expect(p).toMatch(/version\s*=\s*"7\.46\.2"/);
    expect(p).not.toMatch(/[~>=<]\s*7\./);
  });

  it('variables: project_id, region us-central1, project_prefix argos y custom_domain con default "" y validation', () => {
    const v = code('variables.tf');
    expect(v).toMatch(/variable\s+"project_id"/);
    expect(v).toMatch(/variable\s+"region"[^]*?default\s*=\s*"us-central1"/);
    expect(v).toMatch(/variable\s+"project_prefix"[^]*?default\s*=\s*"argos"/);
    const cd = v.match(/variable\s+"custom_domain"\s*\{[^]*?\n\}/);
    expect(cd?.[0] ?? '').toMatch(/default\s*=\s*""/);
    expect(cd?.[0]).toMatch(/validation\s*\{/);
    expect(cd?.[0]).toMatch(/var\.custom_domain\s*==\s*""/);
  });

  it('audit_hmac_secret y database_url son sensitive = true y sin default', () => {
    const v = code('variables.tf');
    for (const name of ['audit_hmac_secret', 'database_url']) {
      const b = v.match(new RegExp(`variable\\s+"${name}"\\s*\\{[^]*?\\n\\}`));
      expect(b?.[0] ?? '', name).toMatch(/sensitive\s*=\s*true/);
      expect(b?.[0], name).not.toMatch(/default\s*=/);
    }
  });

  it('outputs que derivan de secretos son sensitive = true y no hay salidas con valores de variables secretas sin marcar', () => {
    const o = code('outputs.tf');
    const blocks = o.match(/output\s+"[^"]+"\s*\{[^]*?\n\}/g) ?? [];
    expect(blocks.length).toBeGreaterThan(0);
    for (const b of blocks) {
      if (/var\.(database_url|audit_hmac_secret)|secret_data/.test(b)) expect(b).toMatch(/sensitive\s*=\s*true/);
    }
  });

  it('services.tf habilita solo las 14 APIs mínimas (12 de 003 y aiplatform y cloudtasks de la enmienda 006, N2-05) con disable_on_destroy = false', () => {
    const s = code('services.tf');
    for (const api of ['run', 'artifactregistry', 'secretmanager', 'iam', 'iamcredentials', 'cloudscheduler', 'storage', 'logging', 'monitoring', 'cloudresourcemanager', 'serviceusage', 'billingbudgets', 'aiplatform', 'cloudtasks']) {
      expect(s, api).toContain(`"${api}.googleapis.com"`);
    }
    expect((s.match(/\.googleapis\.com"/g) ?? []).length).toBe(14);
    expect(s).toMatch(/disable_on_destroy\s*=\s*false/);
    expect(s).toMatch(/resource\s+"google_project_service"/);
  });

  it('sin google_cloud_run_domain_mapping en la raíz (T481) y sin referencias a Mirror (raíz y terraform/tests/)', () => {
    expect(allCode()).not.toMatch(/google_cloud_run_domain_mapping/);
    for (const f of [...tfFiles(), ...testFiles()]) expect(read(f), f).not.toMatch(/mirror/i);
    for (const f of testFiles()) expect(read(f), f).not.toMatch(/google_cloud_run_domain_mapping/);
  });
});

describe('regla de subdirectorios de terraform/ (pruebas negativas con fixtures temporales)', () => {
  /** Crea un terraform/ mínimo válido y aplica `setup`; devuelve la ruta a borrar. */
  const fixture = (setup: (dir: string) => void): string => {
    const d = mkdtempSync(join(tmpdir(), 'tf-root-'));
    mkdirSync(join(d, 'tests'), { recursive: true });
    writeFileSync(join(d, 'tests', 'ok.tftest.hcl'), 'run "smoke" {\n  command = plan\n}\n');
    setup(d);
    return d;
  };
  const conFixture = (setup: (dir: string) => void, check: (dir: string) => void): void => {
    const d = fixture(setup);
    try {
      check(d);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  };

  it('fixture limpio: ni subdirectorios ni entradas no permitidas', () => {
    conFixture(
      () => {},
      (d) => {
        expect(subdirsNoPermitidos(d)).toEqual([]);
        expect(testsNoPermitidos(d)).toEqual([]);
      },
    );
  });

  it('NEGATIVA: un directorio modules/ en terraform/ hace fallar la regla', () => {
    conFixture(
      (d) => mkdirSync(join(d, 'modules', 'vpc'), { recursive: true }),
      (d) => expect(subdirsNoPermitidos(d)).toEqual(['modules']),
    );
  });

  it('NEGATIVA: cualquier otro subdirectorio (p. ej. scripts/) hace fallar la regla', () => {
    conFixture(
      (d) => mkdirSync(join(d, 'scripts')),
      (d) => expect(subdirsNoPermitidos(d)).toEqual(['scripts']),
    );
  });

  it('NEGATIVA: un archivo .tf dentro de terraform/tests/ hace fallar la regla', () => {
    conFixture(
      (d) => writeFileSync(join(d, 'tests', 'main.tf'), 'resource "x" "y" {}\n'),
      (d) => expect(testsNoPermitidos(d)).toEqual(['tests/main.tf']),
    );
  });

  it('NEGATIVA: un subdirectorio dentro de terraform/tests/ hace fallar la regla', () => {
    conFixture(
      (d) => mkdirSync(join(d, 'tests', 'modules')),
      (d) => expect(testsNoPermitidos(d)).toEqual(['tests/modules']),
    );
  });

  it('NEGATIVA: un bloque module dentro de un *.tftest.hcl hace fallar la regla', () => {
    conFixture(
      (d) => writeFileSync(join(d, 'tests', 'x.tftest.hcl'), 'module "m" {\n  source = "./m"\n}\n'),
      (d) => expect(testsNoPermitidos(d)).toEqual(['tests/x.tftest.hcl']),
    );
  });
});
