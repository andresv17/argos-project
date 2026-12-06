/**
 * Supresion a peticion de UN administrador con contrasena (feature 021, T-RET-2, DD-21-36, DD-21-37, INV-021-015). Sin ruta HTTP ni boton (EXT-21-01): script de mantenimiento.
 * La cuenta debe estar ya `DISABLED`. Reusa la baja definitiva de T-RET-1 (anonimiza `admin_credentials` con alias `retirado-<admin_id completo>`, borra perfil, intentos y sesiones, y encola la foto).
 * - SIMULACRO por defecto: no escribe nada. `--apply` exige `--acta <fichero>`: orden escrita y firmada por Neo (existente, regular y no vacio).
 * - Se niega con `NODE_ENV=production`. Con PostgreSQL (`DATABASE_URL` / `ARGOS_DB_DRIVER=postgres`) exige ademas `--confirm-postgres`; sin ello falla cerrado. SQLite: ruta local `.sqlite`.
 * - El usuario raiz (`ARGOS_ADMIN_EMAILS`) no se admite nunca; si esa variable esta vacia o sin correos validos, falla cerrado (tambien en simulacro); salida sin secretos (resultado y `admin_id`, sin usuario ni huella).
 * Uso: `npx tsx scripts/anonymize-admin.ts --admin-id <uuid> [--db data/argos.sqlite] [--apply --acta claude/acta-supresion-<fecha>.md] [--confirm-postgres]`
 *
 * @implements REQ-ADM21-010, INV-021-015
 */

import { existsSync, statSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { anonymizeAdminOnRequest, type AdminErasureOutcome } from '../src/application/use-cases/maintenance-use-cases.ts';
import type { ClockPort } from '../src/application/ports/clock.port.ts';
import type { UnitOfWorkPort } from '../src/application/ports/unit-of-work.port.ts';

export const DEFAULT_LOCAL_DB = 'data/argos.sqlite';

export interface Args {
  readonly adminId: string;
  readonly db: string;
  readonly apply: boolean;
  readonly acta: string | null;
  readonly confirmPostgres: boolean;
}

export function parseArgs(argv: readonly string[]): Args {
  const value = (flag: string): string | null => {
    const i = argv.indexOf(flag);
    if (i < 0) return null;
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) throw new Error(`anonymize-admin: ${flag} requiere un valor`);
    return v;
  };
  const adminId = value('--admin-id');
  if (adminId === null || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(adminId)) throw new Error('anonymize-admin: --admin-id <uuid> obligatorio');
  return { adminId: adminId.toLowerCase(), db: value('--db') ?? DEFAULT_LOCAL_DB, apply: argv.includes('--apply'), acta: value('--acta'), confirmPostgres: argv.includes('--confirm-postgres') };
}

/** `--apply` solo con la orden escrita de Neo: fichero regular, existente, con contenido (no solo espacios) y que nombre el `admin_id` (UUID) exacto a dar de baja. */
export function assertActa(args: Pick<Args, 'apply' | 'acta' | 'adminId'>): void {
  if (!args.apply) return;
  if (args.acta === null) throw new Error('anonymize-admin: --apply exige --acta <orden escrita y firmada por Neo>');
  if (!existsSync(args.acta) || !statSync(args.acta).isFile()) throw new Error('anonymize-admin: el acta no existe o no es un fichero');
  const text = readFileSync(args.acta, 'utf8');
  if (text.trim() === '') throw new Error('anonymize-admin: el acta esta vacia');
  if (!text.toLowerCase().includes(args.adminId.toLowerCase())) throw new Error('anonymize-admin: el acta no contiene el admin_id (UUID) del administrador a dar de baja');
}

/** Rechaza produccion y PostgreSQL sin confirmacion explicita; en SQLite exige un archivo `.sqlite` local. */
export function assertAllowedTarget(args: Pick<Args, 'db' | 'confirmPostgres'>, env: Readonly<Record<string, string | undefined>>): 'sqlite' | 'postgres' {
  if (env['NODE_ENV'] === 'production') throw new Error('anonymize-admin: NODE_ENV=production; este paso no se ejecuta en produccion desde aqui');
  if ((env['DATABASE_URL'] ?? '') !== '' || env['ARGOS_DB_DRIVER'] === 'postgres') {
    if (!args.confirmPostgres) throw new Error('anonymize-admin: hay una base PostgreSQL configurada; repite con --confirm-postgres para confirmarlo');
    return 'postgres';
  }
  if (!/\.sqlite3?$/.test(args.db) || /^[a-z]+:\/\//i.test(args.db)) throw new Error('anonymize-admin: la ruta debe ser un archivo .sqlite local');
  return 'sqlite';
}

const VALID_EMAIL = /^[^\s@,]+@[^\s@,]+$/;

/** Solo correos con forma valida (`a@b`); el resto se descarta para que la proteccion raiz nunca dependa de basura. */
export const rootEmailsFrom = (env: Readonly<Record<string, string | undefined>>): readonly string[] =>
  (env['ARGOS_ADMIN_EMAILS'] ?? '').split(',').map((e) => e.trim().toLowerCase()).filter((e) => VALID_EMAIL.test(e));

/** Falla cerrado: sin ningun correo raiz valido no se desactiva la proteccion en silencio. No imprime valores. */
export function assertRootEmails(rootEmails: readonly string[]): void {
  if (rootEmails.length === 0) throw new Error('anonymize-admin: ARGOS_ADMIN_EMAILS esta vacio o no contiene ningun correo valido; sin identidad raiz no se puede garantizar su proteccion');
}

/** Orquestacion pura (testeable): valida acta, ejecuta la baja o el simulacro sobre la unidad de trabajo dada. */
export async function runAnonymizeAdmin(
  args: Args,
  deps: { readonly uow: UnitOfWorkPort; readonly clock: ClockPort; readonly rootEmails: readonly string[] },
): Promise<AdminErasureOutcome> {
  assertRootEmails(deps.rootEmails);
  assertActa(args);
  return anonymizeAdminOnRequest(deps, { adminId: args.adminId, rootEmails: deps.rootEmails, apply: args.apply });
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  assertRootEmails(rootEmailsFrom(process.env));
  assertActa(args);
  const driver = assertAllowedTarget(args, process.env);
  const { SystemClockAdapter } = await import('../src/infrastructure/adapters/system-clock.adapter.ts');
  let close: () => Promise<void>;
  let uow: UnitOfWorkPort;
  if (driver === 'postgres') {
    const { createPostgresPool, closePool } = await import('../src/infrastructure/persistence/postgres/postgres-database.ts');
    const { PostgresUnitOfWork } = await import('../src/infrastructure/persistence/postgres/postgres-unit-of-work.ts');
    const { createPostgresRepositories } = await import('../src/infrastructure/persistence/postgres/postgres-repositories.ts');
    const pool = createPostgresPool({ connectionString: process.env['DATABASE_URL'] ?? '', pgPoolMax: 1 });
    uow = new PostgresUnitOfWork(pool, createPostgresRepositories);
    close = () => closePool(pool);
  } else {
    const { openSqliteDatabase } = await import('../src/infrastructure/persistence/sqlite/sqlite-database.ts');
    const { SqliteUnitOfWork } = await import('../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts');
    const db = openSqliteDatabase(args.db);
    uow = new SqliteUnitOfWork(db);
    close = async () => void db.close();
  }
  try {
    const outcome = await runAnonymizeAdmin(args, { uow, clock: new SystemClockAdapter(), rootEmails: rootEmailsFrom(process.env) });
    process.stdout.write(`anonymize-admin (${args.apply ? 'APLICADO' : 'SIMULACRO'}): ${args.adminId} -> ${outcome}\n`);
    if (outcome !== 'WOULD_RETIRE' && outcome !== 'RETIRED') process.exitCode = 1;
  } finally {
    await close();
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : 'error inesperado'}\n`);
    process.exit(1);
  });
}
