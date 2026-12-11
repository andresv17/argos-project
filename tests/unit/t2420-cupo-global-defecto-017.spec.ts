import { describe, expect, it } from 'vitest';
import type { PlatformParameterRepositoryPort } from '../../src/application/ports/platform-parameter.port.ts';
import {
  SCENE_DEFAULT_GLOBAL_QUOTA_MAX,
  SCENE_PARAM_GLOBAL_QUOTA_MAX_KEY,
  SceneParameterError,
  resolveSceneProviderParameters,
} from '../../src/domain/scene/provider-parameters.ts';
import { SCENE_LIMITS_SEED } from '../../src/domain/scene/scene-limits.ts';
import { loadAppConfig } from '../../src/infrastructure/config/app-config.ts';
import { createSceneGlobalQuotaMaxReader, createSceneProviderParametersReader, loadSceneProviderParameters } from '../../src/infrastructure/config/scene-provider-parameters.ts';

/**
 * T2420 (Feature 017, Bloque A2, GH #119; ROJAS hasta T2421/T2417; `/keymaker`): cupo global con DEFECTO en codigo (80 en 017; 74 desde 023, admin-parameters 1.15.2) y rango `1..5 000 000` (AD-17-29, decision de Neo T2414 (e); corrige MEDIA-1
 * de `/oracle` T2414): lo que muestra `/admin` (la fila o la semilla 80) es lo que aplica el servidor; una fila valida mayor que 111 NO bloquea ni cae a 5. La ruta `/api/admin/parameters` de la 009
 * conserva su techo derivado (111) y no se toca aqui.
 *
 * @implements REQ-BUG17-006, REQ-BUG17-012, EDGE-017-014
 * Cubre SC-017-021
 */
const repo = (rows: Record<string, string>): PlatformParameterRepositoryPort =>
  ({
    async findValue(key: string) {
      return rows[key] ?? null;
    },
  }) as unknown as PlatformParameterRepositoryPort;
const NO_DB = { globalQuotaMax: null, model: null } as const;
const NO_ENV = { globalQuotaMax: null, model: null, location: null } as const;
const KEY = SCENE_PARAM_GLOBAL_QUOTA_MAX_KEY;

describe('T2420 (e) defecto 74 en codigo (AD-17-29; 1.15.2)', () => {
  it('[AD-17-29] SCENE_DEFAULT_GLOBAL_QUOTA_MAX = 74, igual que la semilla de A2, y la configuracion de entorno sin variable resuelve 80', () => {
    expect(SCENE_DEFAULT_GLOBAL_QUOTA_MAX).toBe(74);
    expect(SCENE_LIMITS_SEED[KEY]).toBe(74);
    expect(loadAppConfig({ NODE_ENV: 'test' }).scene.globalQuotaMax).toBe(74);
    expect(resolveSceneProviderParameters({ db: NO_DB, env: NO_ENV }).globalQuotaMax).toBe(74);
  });

  it('[AD-17-29] fila ausente en el lector del contador = defecto 74 (fallback del arranque), no 5', async () => {
    const load = await loadSceneProviderParameters(repo({}), loadAppConfig({ NODE_ENV: 'test' }).scene);
    expect(load.globalQuotaMax).toBe(74);
    expect(await createSceneGlobalQuotaMaxReader(repo({}), load.globalQuotaMax)()).toBe(74);
  });
});

describe('T2420 (e) rango 1..5 000 000 en lo que APLICA el servidor (MEDIA-1)', () => {
  it.each(['1', '80', '111', '112', '250', '1001', '99999', '5000000'])('[MEDIA-1] una fila valida %j se aplica tal cual en el lector del contador, en el arranque y en la relectura en caliente (no bloquea ni cae al defecto)', async (raw) => {
    const rows = { [KEY]: raw };
    expect(await createSceneGlobalQuotaMaxReader(repo(rows), 80)()).toBe(Number(raw));
    expect(resolveSceneProviderParameters({ db: { ...NO_DB, globalQuotaMax: raw }, env: NO_ENV }).globalQuotaMax).toBe(Number(raw));
    const reader = createSceneProviderParametersReader({ repository: repo(rows), env: { globalQuotaMax: 80, model: null, location: null }, now: () => 0 });
    expect((await reader()).globalQuotaMax).toBe(Number(raw));
  });

  it.each(['0', '-1', '5000001', '05', '1e2', ' 5', '5.5', '', 'cinco'])('[EDGE-017-014] una fila presente %j fuera de rango o ilegible = fallo cerrado (el lector lanza SceneParameterError con la clave, sin el valor)', async (raw) => {
    const error = await createSceneGlobalQuotaMaxReader(repo({ [KEY]: raw }), 80)().then(() => null, (reason: unknown) => reason as SceneParameterError);
    expect(error).toBeInstanceOf(SceneParameterError);
    expect(error!.keys).toEqual([KEY]);
    expect(raw !== '' && error!.message.includes(raw)).toBe(false);
    expect(() => resolveSceneProviderParameters({ db: { ...NO_DB, globalQuotaMax: raw }, env: NO_ENV })).toThrow(SceneParameterError);
  });
});
