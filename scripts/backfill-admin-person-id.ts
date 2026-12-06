/**
 * Backfill LOCAL/seed del `person_id` de administradores existentes (GH:#139; decisión de Neo 2026-12-04; REQ-ADM15-002).
 * Desde 4e86357 el alta de la cuenta genera el `person_id`; las identidades anteriores quedaron sin él. Este paso lo genera SOLO si falta, con el mismo
 * generador de dominio (`generatePersonId`) y la entropía CSPRNG de infraestructura. Idempotente: no toca las que ya lo tienen.
 * SOLO SQLite local: se niega con `NODE_ENV=production`, con `DATABASE_URL`/`ARGOS_DB_DRIVER=postgres` o si la ruta no es un archivo `.sqlite`. NO es una migración y no toca producción.
 * Uso: `npx tsx scripts/backfill-admin-person-id.ts [ruta]` (por defecto `data/argos.sqlite`; salida sin secretos: solo conteos).
 *
 * @implements REQ-ADM15-002
 */

import { pathToFileURL } from 'node:url';
import type { AdminIdentityRepositoryPort } from '../src/application/ports/admin.port.ts';
import { canonicalPersonId, generatePersonId } from '../src/domain/admin/person-id.ts';
import type { OneTimeTokenEntropyPort } from '../src/domain/auth/one-time-token.ts';
import { CryptoOneTimeTokenEntropyAdapter } from '../src/infrastructure/adapters/crypto-one-time-token-entropy.adapter.ts';
import { adminIdentityRepository } from '../src/infrastructure/persistence/sqlite/sqlite-admin-repositories.ts';
import { openSqliteDatabase } from '../src/infrastructure/persistence/sqlite/sqlite-database.ts';

export const DEFAULT_LOCAL_DB = 'data/argos.sqlite';
const LIST_LIMIT = 100_000;

export interface BackfillResult {
  readonly updated: number;
  readonly skipped: number;
}

/** Rechaza todo lo que no sea una base SQLite local de desarrollo. */
export function assertLocalSqliteTarget(path: string, env: Readonly<Record<string, string | undefined>>): void {
  if (env['NODE_ENV'] === 'production') throw new Error('backfill local: NODE_ENV=production; este paso es solo local/seed');
  if ((env['DATABASE_URL'] ?? '') !== '' || env['ARGOS_DB_DRIVER'] === 'postgres') throw new Error('backfill local: hay una base remota configurada; este paso es solo local/seed');
  if (!/\.sqlite3?$/.test(path) || /^[a-z]+:\/\//i.test(path)) throw new Error('backfill local: la ruta debe ser un archivo .sqlite local');
}

/** Genera el `person_id` de cada identidad que no lo tiene; las que ya lo tienen no se tocan. */
export async function backfillAdminPersonIds(repo: AdminIdentityRepositoryPort, entropy: OneTimeTokenEntropyPort): Promise<BackfillResult> {
  const all = await repo.listAll(LIST_LIMIT);
  const taken = new Set(all.flatMap((i) => (i.personId === null || i.personId === undefined ? [] : [canonicalPersonId(i.personId)])));
  let updated = 0;
  for (const identity of all) {
    if (identity.personId !== null && identity.personId !== undefined) continue;
    let candidate = generatePersonId(entropy);
    while (taken.has(canonicalPersonId(candidate))) candidate = generatePersonId(entropy);
    if (await repo.setPersonId(identity.adminId, candidate)) {
      taken.add(canonicalPersonId(candidate));
      updated += 1;
    }
  }
  return { updated, skipped: all.length - updated };
}

async function main(): Promise<void> {
  const path = process.argv[2] ?? DEFAULT_LOCAL_DB;
  assertLocalSqliteTarget(path, process.env);
  const db = openSqliteDatabase(path);
  try {
    const result = await backfillAdminPersonIds(adminIdentityRepository(db), new CryptoOneTimeTokenEntropyAdapter());
    process.stdout.write(`backfill person_id (local): ${String(result.updated)} actualizadas, ${String(result.skipped)} sin cambio\n`);
  } finally {
    db.close();
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : 'error inesperado'}\n`);
    process.exit(1);
  });
}
