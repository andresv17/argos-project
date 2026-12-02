import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppConfigError, loadAppConfig, type EnvironmentSource } from '../../src/infrastructure/config/app-config.ts';
import { AUDIT_LIKE_SECRET, OTHER_QUOTA_SECRET, QUOTA_KEY_ADAPTER_MODULE, QUOTA_KEY_DOMAIN_MODULE, QUOTA_SECRET, keyInputOf, newKeyPort, referenceKey } from '../fixtures/scene-email-quota-017.ts';
import { constant, loadModule } from '../fixtures/scene-limits-a2-017.ts';

/**
 * T2420 (Feature 017, Bloque A2, GH #119; PRUEBAS ROJAS hasta T2421; `/keymaker`): clave de la cuota por correo, secreto dedicado y retiro de variables (AD-17-30, AD-17-31; dictamen `/rama`
 * 2026-12-01). Cubre del acta: (a) el formato hex de 64 minusculas (patron de dominio; el CHECK de la base va en la suite de paridad), (b) arranque cerrado sin `ARGOS_SCENE_QUOTA_HMAC_SECRET`
 * fuera de `NODE_ENV=test` y sin fallback, (e) ni el correo ni la clave ni el secreto en errores/configuracion; entrada HMAC con prefijos `mail:` / `user:`; (4) cambio de correo = otra clave;
 * retiro de `ARGOS_SCENE_QUOTA_MAX` / `ARGOS_SCENE_MAX_PETS` (AD-17-31, sin tocar `ARGOS_SCENE_GLOBAL_QUOTA_MAX`); secreto declarado sin valor en `.env.example`, `Dockerfile`, Terraform y workflow.
 * Solo correos y secretos ficticios.
 *
 * @implements REQ-BUG17-014, REQ-BUG17-012, INV-BUG17-007, EDGE-017-020, EDGE-017-021
 * Cubre SC-017-022
 */
const EMAIL = 'ana.perez@example.test';
const DEV = { NODE_ENV: 'development', ARGOS_AUDIT_HMAC_SECRET: AUDIT_LIKE_SECRET } as const;
const SECRET_NAME = 'ARGOS_SCENE_QUOTA_HMAC_SECRET';

function failing(env: EnvironmentSource): { variables: readonly string[]; message: string } {
  try {
    loadAppConfig(env);
  } catch (error) {
    if (error instanceof AppConfigError) return { variables: error.variables, message: error.message };
    throw error;
  }
  return { variables: ['sin error'], message: '' };
}

describe('T2420 clave de dominio: entrada canonica con prefijo (dictamen 1.1.3)', () => {
  it('[REQ-BUG17-014] el correo se normaliza (recorte y minusculas, sin quitar puntos) y lleva el prefijo mail:', async () => {
    expect(await keyInputOf({ userId: 'u-1', email: '  Ana.Perez@Example.TEST ' })).toBe(`mail:${EMAIL}`);
    expect(await keyInputOf({ userId: 'u-1', email: 'a.b@gmail.com' })).toBe('mail:a.b@gmail.com');
    expect(await keyInputOf({ userId: 'u-1', email: 'ab@gmail.com' })).toBe('mail:ab@gmail.com');
  });

  it('[REQ-BUG17-014] sin correo (nulo, vacio o solo espacios) la entrada es user:<userId>', async () => {
    for (const email of [null, '', '   ']) expect(await keyInputOf({ userId: 'c0000000-0000-4000-8000-000000000001', email })).toBe('user:c0000000-0000-4000-8000-000000000001');
  });

  it('[EDGE-017-021] un correo cambiado produce otra entrada y otra clave: el consumo previo no se transfiere', async () => {
    const port = await newKeyPort();
    const before = port.derive(await keyInputOf({ userId: 'u-1', email: 'ana@example.test' }));
    const after = port.derive(await keyInputOf({ userId: 'u-1', email: 'ana.nueva@example.test' }));
    expect(before).not.toBe(after);
  });

  it('[acta (a)] el patron de la clave exige exactamente 64 hex en minusculas: rechaza un correo en claro de 64 caracteres, mayusculas y longitudes distintas', async () => {
    const pattern = await constant<RegExp>(QUOTA_KEY_DOMAIN_MODULE, 'SCENE_QUOTA_KEY_PATTERN');
    expect(pattern.test(referenceKey(`mail:${EMAIL}`))).toBe(true);
    const plain64 = `${EMAIL}${'x'.repeat(64 - EMAIL.length)}`;
    expect(plain64).toHaveLength(64);
    for (const bad of [plain64, 'A'.repeat(64), 'a'.repeat(63), 'a'.repeat(65), `${'a'.repeat(63)}g`, '']) expect(pattern.test(bad), bad).toBe(false);
  });
});

describe('T2420 adaptador HMAC dedicado (dictamen 1.1.1, 1.1.3, 1.1.4; criterio (e))', () => {
  it('[REQ-BUG17-014] derive = HMAC-SHA256 con el secreto en hex, hex minusculas de 64 caracteres, determinista, sin el correo ni el secreto', async () => {
    const port = await newKeyPort();
    const key = port.derive(`mail:${EMAIL}`);
    expect(key).toBe(referenceKey(`mail:${EMAIL}`));
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(port.derive(`mail:${EMAIL}`)).toBe(key);
    expect(key.includes('ana') || key.includes('example') || key.includes(QUOTA_SECRET)).toBe(false);
  });

  it('[REQ-BUG17-014] otro secreto da otra clave (rotar reinicia la cuota, dictamen 1.2) y los prefijos separan espacios de nombres: mail:x != user:x', async () => {
    expect((await newKeyPort(OTHER_QUOTA_SECRET)).derive(`mail:${EMAIL}`)).not.toBe((await newKeyPort()).derive(`mail:${EMAIL}`));
    const port = await newKeyPort();
    expect(port.derive('mail:x')).not.toBe(port.derive('user:x'));
  });

  it('[acta 1.1.3] una entrada sin prefijo de dominio (correo en claro) se rechaza: no hay hash sin dominio', async () => {
    const port = await newKeyPort();
    expect(() => port.derive(EMAIL)).toThrow(/prefijo/i);
    expect(() => port.derive('')).toThrow(/prefijo/i);
    expect(() => port.derive('otro:x')).toThrow(/prefijo/i);
  });

  it('[acta 1.1.2][criterio (e)] un secreto invalido (corto, no hex, impar, >= 32 bytes) lanza SIN eco del secreto ni del correo', async () => {
    const mod = await loadModule<{ HmacSceneQuotaKeyAdapter: new (secret: string) => { derive(input: string): string } }>(QUOTA_KEY_ADAPTER_MODULE);
    for (const bad of ['', 'abc', 'zz'.repeat(32), 'a'.repeat(63), 'ab'.repeat(31)]) {
      let message = 'sin error';
      try {
        new mod.HmacSceneQuotaKeyAdapter(bad).derive(`mail:${EMAIL}`);
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message, bad).not.toBe('sin error');
      expect(bad !== '' && message.includes(bad), bad).toBe(false);
      expect(message.includes(EMAIL), bad).toBe(false);
    }
  });
});

describe('T2420 arranque cerrado del secreto dedicado (criterio (b), dictamen 1.1.2)', () => {
  it('[criterio (b)] fuera de NODE_ENV=test, sin ARGOS_SCENE_QUOTA_HMAC_SECRET la aplicacion NO arranca y el error nombra solo la variable; sin fallback', () => {
    for (const env of [DEV, { ...DEV, [SECRET_NAME]: '' }]) {
      const result = failing(env);
      expect(result.variables).toEqual([SECRET_NAME]);
      expect(result.message).not.toContain(AUDIT_LIKE_SECRET);
    }
  });

  it('[criterio (b)] un secreto invalido (corto, no hex, impar, o el MISMO de auditoria) tampoco arranca y el error no incluye su valor', () => {
    for (const bad of ['abc', 'zz'.repeat(32), 'a'.repeat(63), 'ab'.repeat(31), AUDIT_LIKE_SECRET]) {
      const result = failing({ ...DEV, [SECRET_NAME]: bad });
      expect(result.variables, bad).toEqual([SECRET_NAME]);
      expect(result.message.includes(bad), bad).toBe(false);
    }
  });

  it('[criterio (b)] con un secreto valido y distinto del de auditoria arranca; el valor es no enumerable y no aparece en la serializacion de la configuracion', () => {
    const config = loadAppConfig({ ...DEV, [SECRET_NAME]: QUOTA_SECRET });
    const scene = config.scene as unknown as { quotaHmacSecret?: string };
    expect(scene.quotaHmacSecret).toBe(QUOTA_SECRET);
    expect(Object.keys(config.scene)).not.toContain('quotaHmacSecret');
    expect(JSON.stringify(config)).not.toContain(QUOTA_SECRET);
  });

  it('[criterio (b)] con NODE_ENV=test el secreto puede faltar (nulo, sin fallback silencioso a un hash sin clave), pero uno presente e invalido sigue rechazandose', () => {
    expect((loadAppConfig({ NODE_ENV: 'test' }).scene as unknown as { quotaHmacSecret?: string | null }).quotaHmacSecret).toBeNull();
    expect(failing({ NODE_ENV: 'test', [SECRET_NAME]: 'abc' }).variables).toEqual([SECRET_NAME]);
  });
});

describe('T2420 retiro de ARGOS_SCENE_QUOTA_MAX y ARGOS_SCENE_MAX_PETS (AD-17-31, decision (d) de Neo)', () => {
  const RETIRED = [`ARGOS_SCENE_${'QUOTA_MAX'}`, `ARGOS_SCENE_${'MAX_PETS'}`];
  const SELF = 'tests/unit/t2420-cuota-correo-clave-017.spec.ts';

  it('[AD-17-31] la configuracion ya no lee ni valida esas variables: un valor fuera de rango NO impide arrancar y `scene` no expone `quotaMax` ni `maxPets`', () => {
    const config = loadAppConfig({ NODE_ENV: 'test', [RETIRED[0]!]: '999', [RETIRED[1]!]: '999' });
    expect(Object.keys(config.scene)).not.toContain('quotaMax');
    expect(Object.keys(config.scene)).not.toContain('maxPets');
  });

  it('[AD-17-31] ninguna fuente del proyecto (codigo, pruebas, workflows, Dockerfile, Terraform, .env.example, scripts) las menciona; ARGOS_SCENE_GLOBAL_QUOTA_MAX se conserva', () => {
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (['node_modules', 'generated', '.terraform'].includes(name)) continue;
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.(ts|tsx|mjs|cjs|js|json|ya?ml|tf|md|sql)$/.test(name) || name === 'Dockerfile' || name === '.env.example') files.push(path);
      }
    };
    for (const root of ['src', 'tests', '.github', 'terraform', 'scripts']) if (existsSync(root)) walk(root);
    for (const single of ['Dockerfile', '.env.example', 'package.json', 'playwright.config.ts', 'vite.config.ts']) if (existsSync(single)) files.push(single);
    const offenders = files.filter((f) => f !== SELF && RETIRED.some((name) => new RegExp(`${name}(?![A-Z0-9_])`).test(readFileSync(f, 'utf8'))));
    expect(offenders).toEqual([]);
    expect(readFileSync('.env.example', 'utf8')).toMatch(/^# ARGOS_SCENE_GLOBAL_QUOTA_MAX=$/m);
  });
});

describe('T2420 secreto declarado SIN valor en la infraestructura (dictamen §6.2; AD-17-30)', () => {
  it('[REQ-BUG17-014] .env.example lo documenta solo comentado y sin valor; el Dockerfile lo nombra entre los secretos inyectados en ejecucion', () => {
    expect(readFileSync('.env.example', 'utf8')).toMatch(new RegExp(`^# ${SECRET_NAME}=$`, 'm'));
    expect(readFileSync('Dockerfile', 'utf8')).toContain(SECRET_NAME);
  });

  it('[REQ-BUG17-014][018 T2516/Q18-06=B] Terraform: contenedor del secreto en Secret Manager y su versión desde var.scene_quota_hmac_secret (TF_VAR, sin valor literal, ABANDON), con acceso de lectura para Cloud Run', () => {
    const secrets = readFileSync('terraform/secret_manager.tf', 'utf8');
    expect(secrets).toMatch(/resource "google_secret_manager_secret" "scene_quota_hmac_secret"/);
    expect(secrets).toContain('${var.project_prefix}-scene-quota-hmac-secret');
    const ver = /resource "google_secret_manager_secret_version" "scene_quota_hmac_secret" \{[\s\S]*?\n\}/.exec(secrets)?.[0] ?? '';
    expect(ver).not.toBe('');
    expect(ver).toMatch(/secret_data\s*=\s*var\.scene_quota_hmac_secret\b/);
    expect(ver).not.toMatch(/secret_data\s*=\s*"/);
    expect(ver).toMatch(/deletion_policy\s*=\s*"ABANDON"/);
    const iam = readFileSync('terraform/iam.tf', 'utf8');
    expect(iam).toMatch(/google_secret_manager_secret\.scene_quota_hmac_secret\.secret_id/);
  });

  it('[REQ-BUG17-014] el workflow de despliegue inyecta el secreto como secreto de Cloud Run (nombre y version), nunca como variable de entorno con valor', () => {
    const workflow = readFileSync('.github/workflows/deploy-argos.yml', 'utf8');
    expect(workflow).toMatch(new RegExp(`--set-secrets "[^"]*${SECRET_NAME}=argos-scene-quota-hmac-secret:\\$\\{[A-Z_]+\\}`));
    expect(workflow).not.toMatch(new RegExp(`--set-env-vars "[^"]*${SECRET_NAME}`));
  });

  it('[dictamen 4.2] el runbook REQ-PG-016 (paso 3) cita scene_email_quota_usage: sin FK, no la limpia la cascada, se purga por ventana vencida; rotacion solo por fuga', () => {
    const readme = readFileSync('terraform/README.md', 'utf8');
    expect(readme).toContain('scene_email_quota_usage');
    expect(readme).toMatch(/scene_email_quota_usage[\s\S]{0,600}(sin FK|sin clave for[aá]nea)/i);
    expect(readme).toMatch(/rotaci[oó]n[\s\S]{0,300}fuga/i);
  });
});

describe('T2420 migraciones 0049 / 0045 aditivas (dictamen 4.1) y sin editar 0013 / 0048 / 0044', () => {
  const SQLITE = 'src/infrastructure/persistence/sqlite/migrations';
  const PG = 'src/infrastructure/persistence/postgres/migrations';
  const hash = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex');

  it('[AD-17-30] existen 0049_scene_email_quota_usage.sql (SQLite) y 0045_scene_email_quota_usage.sql (PostgreSQL) con la tabla, la PK (email_key, window_key), CHECK hex y SIN FK', () => {
    const sqlite = join(SQLITE, '0049_scene_email_quota_usage.sql');
    const pg = join(PG, '0045_scene_email_quota_usage.sql');
    expect(existsSync(sqlite) && existsSync(pg)).toBe(true);
    const a = readFileSync(sqlite, 'utf8');
    const b = readFileSync(pg, 'utf8');
    for (const sql of [a, b]) {
      expect(sql).toMatch(/CREATE TABLE (IF NOT EXISTS )?scene_email_quota_usage/);
      expect(sql).toMatch(/PRIMARY KEY \(email_key, window_key\)/);
      expect(sql).not.toMatch(/REFERENCES/i);
      expect(sql).not.toMatch(/ALTER TABLE|DROP |DELETE FROM|UPDATE /i);
      expect(sql).not.toMatch(/ARGOS_|HMAC\(|secret/i);
    }
    expect(a).toMatch(/length\(email_key\) = 64 AND email_key NOT GLOB '\*\[\^0-9a-f\]\*'/);
    expect(b).toMatch(/email_key ~ '\^\[0-9a-f\]\{64\}\$'/);
  });

  it('[AD-17-29] ambas migraciones siembran scene.global_quota_max = 80 con INSERT ... ON CONFLICT DO NOTHING (sin sobrescribir) y sin datos personales', () => {
    for (const path of [join(SQLITE, '0049_scene_email_quota_usage.sql'), join(PG, '0045_scene_email_quota_usage.sql')]) {
      const sql = readFileSync(path, 'utf8');
      expect(sql).toMatch(/INSERT INTO platform_parameters[\s\S]*'scene\.global_quota_max'[\s\S]*'80'[\s\S]*ON CONFLICT[\s\S]*DO NOTHING/);
    }
  });

  it('[dictamen 4.1] las migraciones previas 0013, 0048 y 0044 no se editan (huella SHA-256 fija)', () => {
    expect(hash(join(SQLITE, '0013_home_scenes.sql'))).toBe(EXPECTED_HASHES.sqlite0013);
    expect(hash(join(SQLITE, '0048_scene_attempt_cost.sql'))).toBe(EXPECTED_HASHES.sqlite0048);
    expect(hash(join(PG, '0044_scene_attempt_cost.sql'))).toBe(EXPECTED_HASHES.pg0044);
  });
});

const EXPECTED_HASHES = {
  sqlite0013: 'f13f0530ad6f7a9752bce2e3b43a3f43e54caf352e6c6203ef1f9bb5b3189fea',
  sqlite0048: '101292818f61b8810c2d41e0bb00f583b68f249f2b793b023a910de40ea14274',
  pg0044: 'caa15d62c93d29a0eccd679604d4da1503ac0386e5f0d19c72d80e5ec085d82c',
};
