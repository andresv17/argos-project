/**
 * Saneo de las imágenes YA guardadas (020, T2906; ENM-004-AVA-SANEO §3, NFR-020-003): recorre foto de mascota, de perfil, de hogar y de álbum (PHOTO) y reescribe cada una con `sanitizeKeepingOrientation` mediante
 * `SanitizeStoredMediaUseCase` (idempotente por punto fijo, reanudable, sin DDL). Estilo `restore-share-links.ts`.
 *
 * Uso: `DATABASE_URL=<url> ARGOS_MEDIA_BUCKET=<bucket> tsx scripts/sanitize-stored-images.ts [--scope pet-avatar|user-avatar|household-photo|album|all] [--after <id>] [--batch 50] [--pause-ms 500]`
 *      por defecto es `--dry-run` (lee y cuenta, no escribe). Para ESCRIBIR hacen falta `--apply --confirm-irreversible` (no hay copia previa de los originales: es irreversible por diseño, decisión de Neo Q-S5).
 *      La ejecución real contra producción es T2908 y solo la lanza /link con autorización de Neo; este script no se ejecuta contra datos reales en la implementación.
 *
 * Lotes de 50 ordenados por id con cursor (`id > :after`); entre lotes pausa configurable; concurrencia 1; cada imagen es una unidad independiente (sin transacción larga). `--after <id>` reanuda desde el último
 * id impreso (solo con un `--scope` concreto); como es idempotente también basta relanzar desde el inicio.
 * Salida SIN VALORES: solo contadores y UUID (`procesadas, ya_saneadas, saneadas|a_sanear, ilegibles, omitidas_por_cambio, ausentes, errores_de_almacenamiento`); JAMÁS EXIF, coordenadas, nombres de archivo ni bytes. Las
 * imágenes ilegibles/animadas NO se tocan ni se borran: se listan (alcance + id) para decisión de Neo.
 *
 * @implements NFR-020-003, INV-020-003
 */

import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { SanitizeStoredMediaUseCase, type SanitizeStoredMediaDeps, type StoredMediaScope, type StoredMediaTarget } from '../src/application/use-cases/sanitize-stored-media-use-cases.ts';

export const DEFAULT_BATCH = 50;
export const DEFAULT_PAUSE_MS = 500;
export const MAX_BATCH = 200;

export type ScopeFlag = 'pet-avatar' | 'user-avatar' | 'household-photo' | 'album' | 'all';
const SCOPE_BY_FLAG: Readonly<Record<Exclude<ScopeFlag, 'all'>, StoredMediaScope>> = {
  'pet-avatar': 'PET_AVATAR',
  'user-avatar': 'USER_AVATAR',
  'household-photo': 'HOUSEHOLD_PHOTO',
  album: 'ALBUM_PHOTO',
};
const ALL_SCOPES: readonly StoredMediaScope[] = ['PET_AVATAR', 'USER_AVATAR', 'HOUSEHOLD_PHOTO', 'ALBUM_PHOTO'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SanitizeOptions {
  readonly scopes: readonly StoredMediaScope[];
  readonly dryRun: boolean;
  readonly after: string | null;
  readonly batch: number;
  readonly pauseMs: number;
}

export type ParsedArgs = { readonly ok: true; readonly options: SanitizeOptions } | { readonly ok: false; readonly error: string };

/** Interpreta la línea de comandos. Por defecto: dry-run, todos los alcances, lotes de 50. `--apply` exige `--confirm-irreversible`. */
export function parseArgs(argv: readonly string[]): ParsedArgs {
  let scope: ScopeFlag = 'all';
  let apply = false;
  let confirmed = false;
  let after: string | null = null;
  let batch = DEFAULT_BATCH;
  let pauseMs = DEFAULT_PAUSE_MS;
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i]!;
    const value = (): string | undefined => argv[++i];
    if (flag === '--dry-run') apply = false;
    else if (flag === '--apply') apply = true;
    else if (flag === '--confirm-irreversible') confirmed = true;
    else if (flag === '--scope') {
      const v = value();
      if (v !== 'pet-avatar' && v !== 'user-avatar' && v !== 'household-photo' && v !== 'album' && v !== 'all') return { ok: false, error: '--scope: pet-avatar, user-avatar, household-photo, album o all' };
      scope = v;
    } else if (flag === '--after') {
      const v = value();
      if (v === undefined || !UUID.test(v)) return { ok: false, error: '--after: se espera un UUID' };
      after = v.toLowerCase();
    } else if (flag === '--batch') {
      const v = Number(value());
      if (!Number.isInteger(v) || v < 1 || v > MAX_BATCH) return { ok: false, error: `--batch: entero entre 1 y ${String(MAX_BATCH)}` };
      batch = v;
    } else if (flag === '--pause-ms') {
      const v = Number(value());
      if (!Number.isInteger(v) || v < 0 || v > 60_000) return { ok: false, error: '--pause-ms: entero entre 0 y 60000' };
      pauseMs = v;
    } else return { ok: false, error: `argumento desconocido: ${flag.slice(0, 40)}` };
  }
  if (apply && !confirmed) return { ok: false, error: '--apply exige --confirm-irreversible (no hay copia previa de los originales)' };
  if (after !== null && scope === 'all') return { ok: false, error: '--after solo se admite con un --scope concreto' };
  return { ok: true, options: { scopes: scope === 'all' ? ALL_SCOPES : [SCOPE_BY_FLAG[scope]], dryRun: !apply, after, batch, pauseMs } };
}

/** Lista de candidatos por alcance, ordenados por id con cursor (solo lectura). */
export interface StoredMediaCatalog {
  next(scope: StoredMediaScope, after: string | null, limit: number): Promise<readonly (StoredMediaTarget & { readonly cursor: string })[]>;
}

export interface SanitizeCounters {
  procesadas: number;
  ya_saneadas: number;
  saneadas: number;
  a_sanear: number;
  ilegibles: number;
  omitidas_por_cambio: number;
  ausentes: number;
  errores_de_almacenamiento: number;
  otros_errores: number;
}
export interface UnreadableEntry {
  readonly scope: StoredMediaScope;
  readonly id: string;
}
export interface SanitizeReport {
  readonly counters: SanitizeCounters;
  readonly unreadable: readonly UnreadableEntry[];
  /** Último id procesado por alcance (para `--after`). */
  readonly lastIds: Readonly<Partial<Record<StoredMediaScope, string>>>;
}

export interface SanitizeRunner {
  execute(target: StoredMediaTarget, options: { readonly dryRun: boolean }): Promise<{ readonly outcome: string; readonly savedBytes: number }>;
}

const zero = (): SanitizeCounters => ({ procesadas: 0, ya_saneadas: 0, saneadas: 0, a_sanear: 0, ilegibles: 0, omitidas_por_cambio: 0, ausentes: 0, errores_de_almacenamiento: 0, otros_errores: 0 });

/** Recorre los alcances por lotes. Nunca lanza por una imagen: la cuenta por código y sigue. `log` recibe solo líneas de contadores/UUID. */
export async function runSanitization(
  catalog: StoredMediaCatalog,
  runner: SanitizeRunner,
  options: SanitizeOptions,
  io: { readonly sleep: (ms: number) => Promise<void>; readonly log: (line: string) => void } = { sleep: (ms) => new Promise((r) => setTimeout(r, ms)), log: (line) => console.log(line) },
): Promise<SanitizeReport> {
  const counters = zero();
  const unreadable: UnreadableEntry[] = [];
  const lastIds: Partial<Record<StoredMediaScope, string>> = {};
  for (const scope of options.scopes) {
    let cursor = options.after;
    for (;;) {
      const batch = await catalog.next(scope, cursor, options.batch);
      if (batch.length === 0) break;
      for (const target of batch) {
        counters.procesadas += 1;
        try {
          const { outcome } = await runner.execute(target, { dryRun: options.dryRun });
          if (outcome === 'CLEAN') counters.ya_saneadas += 1;
          else if (outcome === 'SANITIZED') counters.saneadas += 1;
          else if (outcome === 'WOULD_SANITIZE') counters.a_sanear += 1;
          else if (outcome === 'UNREADABLE') {
            counters.ilegibles += 1;
            unreadable.push({ scope, id: target.mediaId ?? target.ownerId });
          } else if (outcome === 'CHANGED') counters.omitidas_por_cambio += 1;
          else counters.ausentes += 1;
        } catch (error) {
          const code = (error as { code?: unknown } | null)?.code;
          if (code === 'ERR-MEDIA-STORAGE-UNAVAILABLE') counters.errores_de_almacenamiento += 1;
          else counters.otros_errores += 1;
        }
        cursor = target.cursor;
        lastIds[scope] = target.cursor;
      }
      io.log(`sanitize-stored-images: ${scope} hasta ${cursor ?? '-'} · ${JSON.stringify(counters)}`);
      if (batch.length < options.batch) break;
      if (options.pauseMs > 0) await io.sleep(options.pauseMs);
    }
  }
  return { counters, unreadable, lastIds };
}

/** Catálogo PostgreSQL (solo lectura; consultas fijas con parámetros, sin valores de usuario en el texto SQL). */
export const CATALOG_SQL: Readonly<Record<StoredMediaScope, string>> = {
  PET_AVATAR: 'SELECT id AS cursor, id AS owner FROM pets WHERE avatar_object_id IS NOT NULL AND id > $1 ORDER BY id LIMIT $2',
  USER_AVATAR: 'SELECT id AS cursor, id AS owner FROM users WHERE avatar_object_id IS NOT NULL AND id > $1 ORDER BY id LIMIT $2',
  HOUSEHOLD_PHOTO: 'SELECT household_id AS cursor, household_id AS owner FROM household_photos WHERE household_id > $1 ORDER BY household_id LIMIT $2',
  ALBUM_PHOTO: "SELECT id AS cursor, pet_id AS owner, id AS media FROM pet_media WHERE kind = 'PHOTO' AND id > $1 ORDER BY id LIMIT $2",
};
export interface QueryableLike {
  query(text: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
}
export function postgresCatalog(client: QueryableLike): StoredMediaCatalog {
  return {
    async next(scope, after, limit) {
      const result = await client.query(CATALOG_SQL[scope], [after ?? '', limit]);
      return result.rows.map((row) => ({
        scope,
        ownerId: String(row['owner']),
        ...(scope === 'ALBUM_PHOTO' ? { mediaId: String(row['media']) } : {}),
        cursor: String(row['cursor']),
      }));
    },
  };
}

export function formatReport(report: SanitizeReport, dryRun: boolean): string[] {
  const lines = [`sanitize-stored-images: ${dryRun ? 'DRY-RUN (no se escribió nada)' : 'APLICADO'} · ${JSON.stringify(report.counters)}`];
  for (const entry of report.unreadable) lines.push(`sanitize-stored-images: ilegible ${entry.scope} ${entry.id}`);
  for (const [scope, id] of Object.entries(report.lastIds)) lines.push(`sanitize-stored-images: último ${scope} ${id} (reanudar con --scope y --after)`);
  return lines;
}

export async function main(argv: readonly string[] = process.argv.slice(2), env: NodeJS.ProcessEnv = process.env): Promise<number> {
  const parsed = parseArgs(argv);
  if (!parsed.ok) {
    console.error(`sanitize-stored-images: ${parsed.error}`);
    return 2;
  }
  const url = env['DATABASE_URL'];
  const bucket = env['ARGOS_MEDIA_BUCKET'];
  if (url === undefined || url === '' || bucket === undefined || bucket === '') {
    console.error('sanitize-stored-images: faltan DATABASE_URL y ARGOS_MEDIA_BUCKET');
    return 1;
  }
  const { createPostgresPool, closePool } = await import('../src/infrastructure/persistence/postgres/postgres-database.ts');
  const { PostgresUnitOfWork } = await import('../src/infrastructure/persistence/postgres/postgres-unit-of-work.ts');
  const { createPostgresRepositories } = await import('../src/infrastructure/persistence/postgres/postgres-repositories.ts');
  const { GcsMediaStorageAdapter, createGcsStorage } = await import('../src/infrastructure/adapters/gcs-media-storage.adapter.ts');
  const { SystemClockAdapter } = await import('../src/infrastructure/adapters/system-clock.adapter.ts');
  const pool = createPostgresPool({ connectionString: url, pgPoolMax: 2 });
  try {
    const deps: SanitizeStoredMediaDeps = {
      uow: new PostgresUnitOfWork(pool, createPostgresRepositories),
      clock: new SystemClockAdapter(),
      ids: { nextId: () => randomUUID() },
      media: {
        storage: new GcsMediaStorageAdapter({ storage: createGcsStorage(), bucket, now: () => new Date() }),
        limits: { maxBytes: 10_485_760, maxBytesPerOwner: 1_073_741_824, maxConcurrentUploads: 1, signedUrlTtlSeconds: 300 },
      },
    };
    const report = await runSanitization(postgresCatalog(pool), new SanitizeStoredMediaUseCase(deps), parsed.options);
    for (const line of formatReport(report, parsed.options.dryRun)) console.log(line);
    return report.counters.errores_de_almacenamiento + report.counters.otros_errores > 0 ? 1 : 0;
  } catch {
    console.error('sanitize-stored-images: FALLO (no se pudo ejecutar el saneo)');
    return 1;
  } finally {
    await closePool(pool).catch(() => undefined);
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main();
}
