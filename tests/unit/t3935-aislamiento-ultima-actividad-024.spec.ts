import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * T3935 (Feature 024, Bloque B, [GH:#179]; REQ-USR24-008, INV-024-002, SC-024-003): prueba ESTATICA de aislamiento. `lastActiveAt` / `last_active_at` solo existen en `/admin` (SUPER_ADMIN y OPERATOR): ni en el portal del usuario
 * (`src/presentation/web/**`), ni en las rutas y respuestas de `/account/*`, `/auth/*` y demas rutas fuera de `admin-users`, ni en el respaldo descargable, ni en los textos legales ni en los correos.
 * Tambien impide que el texto legal o los correos nombren la «ultima actividad» (D24-15: la politica declara solo la finalidad generica).
 */
const ROOT = join(import.meta.dirname, '..', '..');
const SYMBOL = /lastActive|last_active/;
const PHRASE = /[uú]ltima (vez )?activ/i;

function files(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const rel = join(dir, name);
    return statSync(join(ROOT, rel)).isDirectory() ? files(rel) : [rel];
  });
}
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');
const only = (paths: string[], ext: RegExp = /\.(ts|tsx)$/): string[] => paths.filter((p) => ext.test(p));

const PORTAL = only(files('src/presentation/web'));
const ROUTES = only(files('src/infrastructure/http/routes')).filter((p) => !p.endsWith('admin-users.routes.ts'));
const ACCOUNT_AND_BACKUP = ['src/application/use-cases/backup-use-cases.ts', ...only(files('src/application/use-cases')).filter((p) => /use-cases\/(account-|backup-|transactional-email|email-)/.test(p))];
const LEGAL_AND_EMAIL = [...only(files('src/domain/legal')), ...only(files('src/domain/email')), ...only(files('src/presentation/web/content/legal'))];

describe('T3935 aislamiento de la ultima actividad [REQ-USR24-008, INV-024-002, SC-024-003]', () => {
  it('el portal de usuarios (src/presentation/web/**) no contiene el simbolo [SC-024-003]', () => {
    expect(PORTAL.length).toBeGreaterThan(50);
    expect(PORTAL.filter((p) => SYMBOL.test(read(p)))).toEqual([]);
  });

  it('las rutas HTTP fuera de admin-users (incluidas /account/* y /auth/*) no contienen el simbolo', () => {
    expect(ROUTES.length).toBeGreaterThan(10);
    expect(ROUTES.filter((p) => SYMBOL.test(read(p)))).toEqual([]);
  });

  it('el respaldo descargable, las cuentas y los correos de la aplicacion no contienen el simbolo', () => {
    expect(ACCOUNT_AND_BACKUP.length).toBeGreaterThan(3);
    expect(ACCOUNT_AND_BACKUP.filter((p) => SYMBOL.test(read(p)))).toEqual([]);
  });

  it('los textos legales y las plantillas de correo no contienen el simbolo ni nombran la «ultima actividad»', () => {
    expect(LEGAL_AND_EMAIL.length).toBeGreaterThan(3);
    expect(LEGAL_AND_EMAIL.filter((p) => SYMBOL.test(read(p)) || PHRASE.test(read(p)))).toEqual([]);
  });

  it('los DTO del usuario (perfil propio y sesion) no declaran el campo: solo AdminUserView lo lleva', () => {
    const useCaseSupport = read('src/application/use-cases/use-case-support.ts');
    const sessionView = read('src/application/use-cases/auth-use-cases.ts');
    expect(SYMBOL.test(useCaseSupport)).toBe(false);
    expect(SYMBOL.test(sessionView)).toBe(false);
    expect(read('src/application/use-cases/admin-users-use-cases.ts')).toMatch(/readonly lastActiveAt\?: string \| null/);
  });

  it('solo el lector de /admin (SUPER_ADMIN y OPERATOR) usa el puerto de lectura de la actividad', () => {
    const readers = only(files('src')).filter((p) => /lastActiveOf/.test(read(p)));
    expect(readers.sort()).toEqual(
      [
        'src/application/ports/user-activity.port.ts',
        'src/application/use-cases/admin-users-use-cases.ts',
        'src/infrastructure/persistence/memory/in-memory-admin-users-024.ts',
        'src/infrastructure/persistence/postgres/postgres-admin-users-024.ts',
        'src/infrastructure/persistence/sqlite/sqlite-admin-users-024.ts',
      ].sort(),
    );
  });
});
