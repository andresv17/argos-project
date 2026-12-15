import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DomainError } from '../../../src/generated/index.ts';
import type { RepositorySet } from '../../../src/application/ports/repositories.port.ts';
import {
  DEFAULT_MIGRATIONS_DIR,
  IN_MEMORY_DATABASE,
  openSqliteDatabase,
  runMigrations,
  type SqliteDatabase,
} from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { sessionTokenHash } from '../../../src/infrastructure/persistence/sqlite/sqlite-repositories.ts';
import { SqliteUnitOfWork } from '../../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import { ARGOS as ARGOS_001, HOUSEHOLD, MEMBERSHIPS, envelope as envelope001, fixtures } from '../../fixtures/application-harness.ts';
import { upgradeEnvelope, upgradePet } from '../../fixtures/storage-upgrade.ts';
import { defineAuthIdentityRepositoryContractSuite } from '../../fixtures/auth-identity-repository-contract-suite.ts';
import { defineMediaRepositoryContractSuite } from '../../fixtures/media-repository-contract-suite.ts';
import { defineCareRepositoryContractSuite } from '../../fixtures/care-repository-contract-suite.ts';
import { defineRepositoryContractSuite } from '../../fixtures/repository-contract-suite.ts';
import { dumpSqlite, seedSqlite } from '../../fixtures/sqlite-harness.ts';

// Datos de la 001 elevados al esquema 3.0.0 para SQLite, que valida al escribir (T214; T226 y T255 los sustituyen).
const ARGOS = upgradePet(ARGOS_001);
const envelope = upgradeEnvelope(envelope001);
const opened: SqliteDatabase[] = [];
const tempDirs: string[] = [];
function memoryDb(): SqliteDatabase {
  const db = openSqliteDatabase(IN_MEMORY_DATABASE);
  opened.push(db);
  return db;
}
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'argos-sqlite-'));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const db of opened.splice(0)) if (db.open) db.close();
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('se esperaba un rechazo');
}
const domainFields = (error: unknown) =>
  error instanceof DomainError ? { code: error.code, status: error.status, finalState: error.finalState } : { notDomainError: String(error) };

defineRepositoryContractSuite('SQLite', () => new SqliteUnitOfWork(memoryDb()));
defineMediaRepositoryContractSuite('SQLite', () => new SqliteUnitOfWork(memoryDb()));
defineAuthIdentityRepositoryContractSuite('SQLite', () => new SqliteUnitOfWork(memoryDb()));
defineCareRepositoryContractSuite('SQLite', () => new SqliteUnitOfWork(memoryDb()));

describe('migraciones y apertura de SQLite (src/infrastructure/persistence/sqlite/sqlite-database.ts)', () => {
  // 022 (T3268): la 0056 anade ai_usage y la 0057 ai_consents (63 tablas). 021 (O e I-bis): la 0053 anade admin_credentials, admin_credential_sessions y admin_credential_attempts y la 0054 admin_profiles (60 tablas); 021 P: la 0055 anade admin_notification_reads (61 tablas).
  // 017 T2413: la 0048 es aditiva (columna provider_cost_micro_usd); las tablas siguen siendo 55 y solo se anade la version a la lista registrada; 017 T2421: la 0049 anade scene_email_quota_usage (56 tablas) y siembra scene.global_quota_max.
  it('[INV-PET-005][INV-AUTH-003] las migraciones 0001 a 0087 crean las 83 tablas (la 0087 rellena usage_daily_counters con el historico, sin tablas nuevas, 024 M; la 0086 añade usage_daily_counters, 024 M; la 0085 añade registration_summary_state, 024 F; la 0084 reconstruye oauth_flow_states con la intencion CREATE_PASSWORD, 024 D; la 0083 añade users.last_active_at y la 0082 admin_quota_reset_log, 024 B; la 0081 es aditiva: reserved_until y deletion_reason en user_existence_trace e indice unico parcial de filas vivas, 023 C; la 0080 añade las columnas email_ciphertext y email_key_version a email_invitations, 023 F D23-27; la 0079 reconstruye care_action_photos sin hard_purge_at y con FK de autoria SET NULL, 023 I 0.2.0; la 0078 añade care_action_photos y care_action_photo_daily, 023 I T3693; la 0076 añade email_subscriptions y la 0077 email_suppressions, 023 F R4; la 0074 añade notification_email_preferences y la 0075 notification_email_dispatch, 023 F R3; la 0073 añade password_reset_tokens, 023 F R1; la 0069 añade email_verification_tokens y la 0068 la columna oauth_flow_states.invitation_id, 023 F; la 0067 añade email_invitations, 023 F; la 0065 añade share_link_ai_usage, 023 D; la 0063 añade user_existence_trace, 023 C; la 0059 es aditiva: columna public_description; la 0060 añade ai_assistant_turns, E1; la 0061 es aditiva: columna users.birth_date, 023; la 0062 es aditiva: correo unico, auth_identities.email y users.primary_email_source, 023 E1), activan foreign_keys y quedan registradas una sola vez', () => {
    const dir = tempDir();
    const path = join(dir, 'datos', 'argos.sqlite');
    const db = openSqliteDatabase(path);
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").pluck().all();
    const state = [tables, db.pragma('foreign_keys', { simple: true }), db.pragma('journal_mode', { simple: true }), runMigrations(db)];
    db.close();
    const reopened = openSqliteDatabase(path);
    const versions = reopened.prepare('SELECT version FROM schema_migrations').pluck().all();
    reopened.close();
    expect([...state, versions]).toEqual([
      [
        'about_content',
        'admin_audit_entries',
        'admin_credential_attempts',
        'admin_credential_sessions',
        'admin_credentials',
        'admin_delegates',
        'admin_identities',
        'admin_notification_reads',
        'admin_oauth_flow_states',
        'admin_profiles',
        'admin_quota_reset_log',
        'admin_sessions',
        'ai_assistant_turns',
        'ai_consents',
        'ai_usage',
        'audit_log',
        'auth_identities',
        'backup_confirmation_tokens',
        'body_measurements',
        'care_action_photo_daily',
        'care_action_photos',
        'care_link_audit',
        'care_link_routine_optins',
        'care_links',
        'care_log_entries',
        'care_routines',
        'co_owner_invitation_unresolved',
        'custom_parameters',
        'dewormings',
        'dispute_evidence',
        'email_invitations',
        'email_subscriptions',
        'email_suppressions',
        'email_verification_tokens',
        'home_scenes',
        'household_invitations',
        'household_members',
        'household_photos',
        'households',
        'ip_rate_events',
        'login_attempts',
        'media_deletion_queue',
        'medical_visits',
        'notification_email_dispatch',
        'notification_email_preferences',
        'notification_preferences',
        'notifications',
        'oauth_flow_states',
        'owner_requests',
        'password_reset_tokens',
        'pet_assignments',
        'pet_caregiver_access',
        'pet_co_owners',
        'pet_emergency_cards',
        'pet_emergency_phone_consents',
        'pet_finder_contact_daily',
        'pet_finder_contacts',
        'pet_media',
        'pets',
        'platform_parameters',
        'promo_visits',
        'rate_limit_events',
        'registration_summary_state',
        'scene_actor_limit_marks',
        'scene_attempts',
        'scene_consents',
        'scene_email_quota_usage',
        'scene_image_sources',
        'scene_quota_carry',
        'schema_migrations',
        'sessions',
        'share_link_ai_usage',
        'share_link_audit',
        'share_link_pets',
        'share_links',
        'suggestion_groups',
        'suggestion_operators',
        'suggestions',
        'usage_daily_counters',
        'user_existence_trace',
        'users',
        'vaccinations',
        'weights',
      ],
      1,
      'wal',
      [],
      ['0001_init.sql', '0002_account_identity.sql', '0003_pets_species_and_weight_grams.sql', '0004_roles_and_pet_assignments.sql', '0005_audit_log_and_clinical_columns.sql', '0006_record_revision.sql', '0007_username_case_insensitive.sql', '0008_pets_microchip_global.sql', '0009_pet_media.sql', '0010_rate_limit_microchip_scope.sql', '0011_platform_parameters.sql', '0012_share_links.sql', '0013_home_scenes.sql', '0014_pet_life_status.sql', '0015_share_link_deceased_at.sql', '0016_pet_biography.sql', '0017_google_sso.sql', '0018_oauth_flow_delete_intent.sql', '0019_admin_portal.sql', '0020_account_status.sql', '0021_scene_enabled_seed.sql', '0022_scene_prompt_blocks_seed.sql', '0023_scene_attempts_provider_call.sql', '0024_home_scenes_image_mime_jpeg.sql', '0025_scene_model_preview_global.sql', '0026_scene_limits_reset.sql', '0027_scene_model_flash_image.sql', '0028_adult_declaration.sql', '0029_about_content.sql', '0030_scene_snapshot_v2.sql', '0031_admin_delegates.sql', '0032_user_avatar.sql', '0033_co_ownership.sql', '0034_co_ownership_audit.sql', '0035_co_ownership_rate_limit_scopes.sql', '0036_dispute_evidence_ip_rate_events.sql', '0037_admin_dispute_actors.sql', '0038_admin_audit_metadata.sql', '0039_care_mode.sql', '0040_care_dose_unit_sin_iu.sql', '0041_emergency_card.sql', '0042_share_link_pets.sql', '0043_invitaciones_enviadas_015.sql', '0044_care_links.sql', '0045_admin_governance_solo.sql', '0046_promo_visits.sql', '0047_notifications_016.sql', '0048_scene_attempt_cost.sql', '0049_scene_email_quota_usage.sql', '0050_household_invitations_invite_channel.sql', '0051_users_terms_acceptance.sql', '0052_avatar_focus.sql', '0053_admin_credentials.sql', '0054_admin_profiles.sql', '0055_admin_notification_reads.sql', '0056_ai_usage.sql', '0057_ai_consents.sql', '0058_suggestions.sql', '0059_suggestion_public_description.sql', '0060_ai_assistant_turns.sql', '0061_users_birth_date.sql', '0062_email_unico_023.sql', '0063_user_existence_trace_023.sql', '0064_users_must_change_password_023.sql', '0065_vet_link_total_023.sql', '0066_scene_global_quota_66_023.sql', '0067_email_invitations_023.sql', '0068_oauth_flow_invitation_023.sql', '0069_email_verification_tokens_023.sql', '0070_email_hash_version_023.sql', '0071_finder_contacts_023.sql', '0072_finder_contact_daily_023.sql', '0073_password_reset_tokens_023.sql', '0074_notification_email_preferences_023.sql', '0075_notification_email_dispatch_023.sql', '0076_email_subscriptions_023.sql', '0077_email_suppressions_023.sql', '0078_care_action_photos_023.sql', '0079_care_action_photos_no_purge_023.sql', '0080_email_invitations_ciphertext_023.sql', '0081_user_existence_trace_reserva_motivo_023.sql', '0082_admin_quota_reset_log_024.sql', '0083_users_last_active_at_024.sql', '0084_oauth_flow_create_password_intent_024.sql', '0085_registration_summary_state_024.sql', '0086_usage_daily_counters_024.sql', '0087_usage_daily_backfill_024.sql'],
    ]);
  });

  it('[REQ-ACC-001][INV-AUTH2-002][SC-010] la migración 0002 sobre una base de la 001 conserva cuentas y hashes, completa perfil y sesiones y es repetible', () => {
    const dir = tempDir();
    const only0001 = join(dir, 'solo-0001');
    mkdirSync(only0001);
    writeFileSync(join(only0001, '0001_init.sql'), readFileSync(join(DEFAULT_MIGRATIONS_DIR, '0001_init.sql'), 'utf8'));
    const path = join(dir, 'argos.sqlite');
    const legacy = openSqliteDatabase(path, { migrationsDir: only0001 });
    const profile = JSON.stringify({ id: 'a0000000-0000-4000-8000-000000000001', username: 'cuenta.vieja', displayName: 'Vieja', createdAt: '2025-01-01T00:00:00.000Z' });
    legacy.prepare('INSERT INTO users (id, username, password_hash, data) VALUES (?, ?, ?, ?)').run('a0000000-0000-4000-8000-000000000001', 'cuenta.vieja', 'scrypt$ocho-caracteres', profile);
    const oldSession = JSON.stringify({ userId: 'a0000000-0000-4000-8000-000000000001', createdAt: '2026-11-05T12:00:00.000Z', expiresAt: '2026-11-12T12:00:00.000Z', revokedAt: '2026-11-05T13:00:00.000Z' });
    legacy.prepare('INSERT INTO sessions (token_hash, user_id, data) VALUES (?, ?, ?)').run('hash-1', 'a0000000-0000-4000-8000-000000000001', oldSession);
    legacy.close();
    const migrated = openSqliteDatabase(path);
    const user = migrated.prepare('SELECT username, password_hash, email, preferred_language, timezone FROM users').get();
    const session = migrated.prepare('SELECT created_at, last_activity_at, revoked_at, data FROM sessions').get() as { data: string };
    const repeated = runMigrations(migrated);
    const versions = migrated.prepare('SELECT version FROM schema_migrations ORDER BY version').pluck().all();
    migrated.close();
    expect(user).toEqual({ username: 'cuenta.vieja', password_hash: 'scrypt$ocho-caracteres', email: null, preferred_language: 'es', timezone: 'America/Bogota' });
    expect({ ...session, data: JSON.parse(session.data) }).toEqual({
      created_at: '2026-11-05T12:00:00.000Z',
      last_activity_at: '2026-11-05T12:00:00.000Z',
      revoked_at: '2026-11-05T13:00:00.000Z',
      data: { userId: 'a0000000-0000-4000-8000-000000000001', createdAt: '2026-11-05T12:00:00.000Z', lastActivityAt: '2026-11-05T12:00:00.000Z', revokedAt: '2026-11-05T13:00:00.000Z' },
    });
    expect([repeated, versions]).toEqual([[], ['0001_init.sql', '0002_account_identity.sql', '0003_pets_species_and_weight_grams.sql', '0004_roles_and_pet_assignments.sql', '0005_audit_log_and_clinical_columns.sql', '0006_record_revision.sql', '0007_username_case_insensitive.sql', '0008_pets_microchip_global.sql', '0009_pet_media.sql', '0010_rate_limit_microchip_scope.sql', '0011_platform_parameters.sql', '0012_share_links.sql', '0013_home_scenes.sql', '0014_pet_life_status.sql', '0015_share_link_deceased_at.sql', '0016_pet_biography.sql', '0017_google_sso.sql', '0018_oauth_flow_delete_intent.sql', '0019_admin_portal.sql', '0020_account_status.sql', '0021_scene_enabled_seed.sql', '0022_scene_prompt_blocks_seed.sql', '0023_scene_attempts_provider_call.sql', '0024_home_scenes_image_mime_jpeg.sql', '0025_scene_model_preview_global.sql', '0026_scene_limits_reset.sql', '0027_scene_model_flash_image.sql', '0028_adult_declaration.sql', '0029_about_content.sql', '0030_scene_snapshot_v2.sql', '0031_admin_delegates.sql', '0032_user_avatar.sql', '0033_co_ownership.sql', '0034_co_ownership_audit.sql', '0035_co_ownership_rate_limit_scopes.sql', '0036_dispute_evidence_ip_rate_events.sql', '0037_admin_dispute_actors.sql', '0038_admin_audit_metadata.sql', '0039_care_mode.sql', '0040_care_dose_unit_sin_iu.sql', '0041_emergency_card.sql', '0042_share_link_pets.sql', '0043_invitaciones_enviadas_015.sql', '0044_care_links.sql', '0045_admin_governance_solo.sql', '0046_promo_visits.sql', '0047_notifications_016.sql', '0048_scene_attempt_cost.sql', '0049_scene_email_quota_usage.sql', '0050_household_invitations_invite_channel.sql', '0051_users_terms_acceptance.sql', '0052_avatar_focus.sql', '0053_admin_credentials.sql', '0054_admin_profiles.sql', '0055_admin_notification_reads.sql', '0056_ai_usage.sql', '0057_ai_consents.sql', '0058_suggestions.sql', '0059_suggestion_public_description.sql', '0060_ai_assistant_turns.sql', '0061_users_birth_date.sql', '0062_email_unico_023.sql', '0063_user_existence_trace_023.sql', '0064_users_must_change_password_023.sql', '0065_vet_link_total_023.sql', '0066_scene_global_quota_66_023.sql', '0067_email_invitations_023.sql', '0068_oauth_flow_invitation_023.sql', '0069_email_verification_tokens_023.sql', '0070_email_hash_version_023.sql', '0071_finder_contacts_023.sql', '0072_finder_contact_daily_023.sql', '0073_password_reset_tokens_023.sql', '0074_notification_email_preferences_023.sql', '0075_notification_email_dispatch_023.sql', '0076_email_subscriptions_023.sql', '0077_email_suppressions_023.sql', '0078_care_action_photos_023.sql', '0079_care_action_photos_no_purge_023.sql', '0080_email_invitations_ciphertext_023.sql', '0081_user_existence_trace_reserva_motivo_023.sql', '0082_admin_quota_reset_log_024.sql', '0083_users_last_active_at_024.sql', '0084_oauth_flow_create_password_intent_024.sql', '0085_registration_summary_state_024.sql', '0086_usage_daily_counters_024.sql', '0087_usage_daily_backfill_024.sql']]);
  });

  it('[REQ-ACC-001][ERR-INTERNAL-UNEXPECTED] la base rechaza un idioma fuera de es/en/pt, un ámbito de frecuencia desconocido y un rol o estado de invitación inválido', () => {
    const db = memoryDb();
    const user = (extra: string) => db.exec(`INSERT INTO users (id, username, password_hash, data, preferred_language) VALUES ('u1', 'x', 'h', '{}', '${extra}')`);
    expect(() => user('fr')).toThrow(/CHECK constraint failed/);
    expect(() => db.exec("INSERT INTO rate_limit_events (id, scope, subject_user_id, occurred_at) VALUES ('1', 'OTRO', 'nadie', 'ahora')")).toThrow(/CHECK constraint failed/);
    db.exec("INSERT INTO users (id, username, password_hash, data) VALUES ('u2', 'y', 'h', '{}')");
    db.exec("INSERT INTO households (id, owner_user_id, data) VALUES ('h1', 'u2', '{}')");
    expect(() => db.exec("INSERT INTO household_invitations (id, household_id, invitee_username, invitee_user_id, invited_by_user_id, role_on_join, status, created_at) VALUES ('i1', 'h1', 'z', NULL, 'u2', 'OWNER', 'INVITED', 'ahora')")).toThrow(/CHECK constraint failed/);
    expect(() => db.exec("INSERT INTO household_invitations (id, household_id, invitee_username, invitee_user_id, invited_by_user_id, role_on_join, status, created_at) VALUES ('i1', 'h1', 'z', NULL, 'u2', 'READER', 'LEFT', 'ahora')")).toThrow(/CHECK constraint failed/);
  });

  it('[ERR-INTERNAL-UNEXPECTED] una migración que falla no deja nada a medias y la apertura se rechaza con ERR-INTERNAL-UNEXPECTED', () => {
    const dir = tempDir();
    const migrations = join(dir, 'migrations');
    mkdirSync(migrations);
    writeFileSync(join(migrations, '0001_ok.sql'), 'CREATE TABLE a (x TEXT) STRICT;');
    writeFileSync(join(migrations, '0002_rota.sql'), 'CREATE TABLE b (x TEXT) STRICT; INSERT INTO tabla_inexistente VALUES (1);');
    const path = join(dir, 'argos.sqlite');
    let error: unknown = null;
    try {
      openSqliteDatabase(path, { migrationsDir: migrations });
    } catch (e) {
      error = e;
    }
    mkdirSync(join(dir, 'vacia'));
    const db = openSqliteDatabase(path, { migrationsDir: join(dir, 'vacia') });
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").pluck().all();
    const versions = db.prepare('SELECT version FROM schema_migrations').pluck().all();
    db.close();
    expect([domainFields(error), tables, versions]).toEqual([{ code: 'ERR-INTERNAL-UNEXPECTED', status: 500, finalState: null }, ['a', 'schema_migrations'], ['0001_ok.sql']]);
  });

  it('[ERR-INTERNAL-UNEXPECTED] F4: un archivo que no es una base SQLite produce ERR-INTERNAL-UNEXPECTED controlado, sin caída', () => {
    const path = join(tempDir(), 'corrupta.sqlite');
    writeFileSync(path, 'esto no es una base de datos SQLite, solo texto suficientemente largo para la cabecera'.repeat(20));
    let error: unknown = null;
    try {
      openSqliteDatabase(path);
    } catch (e) {
      error = e;
    }
    expect(domainFields(error)).toEqual({ code: 'ERR-INTERNAL-UNEXPECTED', status: 500, finalState: null });
  });
});

describe('mascotas multi-especie y peso en gramos sobre SQLite (REQ-MIG-001, INV-PET2-001, ADR-002-09)', () => {
  const chip = '981020000000001';
  const pet = (id: string, extra: Record<string, unknown> = {}) => ({ ...ARGOS, id, ...extra }) as typeof ARGOS;

  it('[INV-PET2-001][REQ-PET2-001] cada una de las 8 especies, con speciesOther, neutered y microchip, se guarda y se lee igual y repite sus campos en columnas', async () => {
    const db = memoryDb();
    const uow = new SqliteUnitOfWork(db);
    await seedSqlite(uow);
    const species = ['CANINE', 'FELINE', 'RABBIT', 'FERRET', 'BIRD', 'REPTILE', 'SMALL_MAMMAL', 'OTHER'];
    const pets = species.map((sp, i) =>
      pet(`0000000${i}-0000-4000-8000-000000000000`, {
        species: sp,
        speciesOther: sp === 'OTHER' ? 'Erizo africano' : null,
        neutered: i % 3 === 0 ? true : i % 3 === 1 ? false : null,
        microchipId: sp === 'FELINE' ? null : `98102000000000${i}`,
        birthDateIsEstimate: i % 2 === 0,
      }),
    );
    await uow.runInTransaction(async (r) => {
      for (const p of pets) await r.pets.save(p);
    });
    const ids = new Set(pets.map((p) => p.id));
    const read = (await uow.runInTransaction((r) => r.pets.listByOwners([ARGOS.ownerUserId]))).filter((p) => ids.has(p.id));
    expect([...read].sort((a, b) => a.id.localeCompare(b.id))).toEqual(pets.map((p) => ({ ...p, lifeStatus: 'ALIVE', deceasedAt: null, version: 1 }))); // 007: campos nuevos con sus valores por defecto
    const columns = db
      .prepare(`SELECT species, species_other, neutered, microchip_id, birth_date_is_estimate FROM pets WHERE id IN (${pets.map(() => '?').join(',')}) ORDER BY id`)
      .all(...pets.map((p) => p.id));
    expect(columns).toEqual(
      pets.map((p) => ({
        species: p.species,
        species_other: p.speciesOther,
        neutered: p.neutered === null ? null : p.neutered ? 1 : 0,
        microchip_id: p.microchipId,
        birth_date_is_estimate: p.birthDateIsEstimate ? 1 : 0,
      })),
    );
  });

  it('[REQ-PET4-001][INV-PET4-001] el microchip repetido, del mismo propietario o de otro, lo rechaza el índice único global; editar la misma mascota no choca', async () => {
    const uow = new SqliteUnitOfWork(memoryDb());
    await seedSqlite(uow);
    const a = pet('0000000a-0000-4000-8000-000000000000', { microchipId: chip });
    await uow.runInTransaction((r) => r.pets.save(a));
    await uow.runInTransaction((r) => r.pets.save({ ...a, name: 'Otro nombre' }));
    const dup = pet('0000000b-0000-4000-8000-000000000000', { microchipId: chip });
    expect(String(await rejectionOf(uow.runInTransaction((r) => r.pets.save(dup))))).toMatch(/UNIQUE constraint failed/);
    expect(String(await rejectionOf(uow.runInTransaction((r) => r.pets.save({ ...dup, ownerUserId: fixtures.users[1].id }))))).toMatch(/UNIQUE constraint failed: pets\.microchip_id/);
    const stored = await uow.runInTransaction(async (r) => [await r.pets.findById(dup.id), (await r.pets.findById(a.id))!.name]);
    expect(stored).toEqual([null, 'Otro nombre']);
  });

  it('[ADR-002-09][INV-REC2-002] cada peso guarda weight_grams entero igual a su valor en kg por 1000 y la lectura rechaza una columna que no coincide con el objeto', async () => {
    const db = memoryDb();
    const uow = new SqliteUnitOfWork(db);
    await seedSqlite(uow);
    const base = envelope.records.weights[0]!;
    const small = pet('0000000c-0000-4000-8000-000000000000', { species: 'RABBIT' });
    await uow.runInTransaction(async (r) => {
      await r.pets.save(small);
      await r.records.add('weights', { ...base, id: '0000000d-0000-4000-8000-000000000000', petId: small.id, weightKg: 0.028 });
      await r.records.add('weights', { ...base, id: '0000000e-0000-4000-8000-000000000000', petId: small.id, weightKg: 1.275 });
    });
    const grams = db.prepare('SELECT id, weight_grams FROM weights WHERE pet_id = ? ORDER BY id').all(small.id);
    expect(grams).toEqual([
      { id: '0000000d-0000-4000-8000-000000000000', weight_grams: 28 },
      { id: '0000000e-0000-4000-8000-000000000000', weight_grams: 1275 },
    ]);
    db.prepare("UPDATE weights SET weight_grams = 29 WHERE id = '0000000d-0000-4000-8000-000000000000'").run();
    const error = await rejectionOf(uow.runInTransaction((r) => r.records.listForPet(small.id)));
    expect(domainFields(error)).toEqual({ code: 'ERR-INTERNAL-UNEXPECTED', status: 500, finalState: null });
    db.prepare("UPDATE pets SET species = 'FELINE' WHERE id = ?").run(small.id);
    expect(domainFields(await rejectionOf(uow.runInTransaction((r) => r.pets.findById(small.id))))).toEqual({ code: 'ERR-INTERNAL-UNEXPECTED', status: 500, finalState: null });
  });
});

describe('particularidades de SqliteUnitOfWork y los repositorios SQLite', () => {
  it('[INV-PET-005] borrar la mascota borra en cascada, en la misma sentencia, sus registros de los 6 módulos y nada más', async () => {
    const db = memoryDb();
    const uow = new SqliteUnitOfWork(db);
    await seedSqlite(uow);
    const otherPet = envelope.records.dewormings[0]!.petId;
    const before = await uow.runInTransaction(async (r) => Object.values(await r.records.listForPet(otherPet)).flat().length);
    await uow.runInTransaction((r) => r.pets.delete(ARGOS.id));
    const leftovers = ['weights', 'body_measurements', 'vaccinations', 'dewormings', 'medical_visits', 'custom_parameters'].map(
      (table) => db.prepare(`SELECT COUNT(*) FROM ${table} WHERE pet_id = ?`).pluck().get(ARGOS.id),
    );
    const after = await uow.runInTransaction(async (r) => Object.values(await r.records.listForPet(otherPet)).flat().length);
    expect([leftovers, after === before, after > 0]).toEqual([[0, 0, 0, 0, 0, 0], true, true]);
  });

  it('[INV-PET-005] reemplazar una mascota con save no borra sus registros (UPSERT, no INSERT OR REPLACE)', async () => {
    const uow = new SqliteUnitOfWork(memoryDb());
    await seedSqlite(uow);
    const before = await uow.runInTransaction((r) => r.records.listForPet(ARGOS.id));
    await uow.runInTransaction((r) => r.pets.save({ ...ARGOS, name: 'Argos II' }));
    const after = await uow.runInTransaction(async (r) => [(await r.pets.findById(ARGOS.id))!.name, await r.records.listForPet(ARGOS.id)]);
    expect(after).toEqual(['Argos II', before]);
  });

  it('[INV-PET-005] si la transacción falla después de borrar la mascota, la mascota y sus registros siguen intactos', async () => {
    const db = memoryDb();
    const uow = new SqliteUnitOfWork(db);
    await seedSqlite(uow);
    const before = dumpSqlite(db);
    const error = await rejectionOf(
      uow.runInTransaction(async (r) => {
        await r.pets.delete(ARGOS.id);
        throw new Error('fallo después del borrado');
      }),
    );
    expect([(error as Error).message, dumpSqlite(db)]).toEqual(['fallo después del borrado', before]);
  });

  it('[REQ-HOUSE-004] C5: borrar el hogar borra en cascada sus membresías; las mascotas y otros hogares no se tocan', async () => {
    const db = memoryDb();
    const uow = new SqliteUnitOfWork(db);
    await seedSqlite(uow);
    const petsBefore = db.prepare('SELECT COUNT(*) FROM pets').pluck().get();
    await uow.runInTransaction((r) => r.households.deleteWithMemberships(HOUSEHOLD.id));
    const counts = ['households', 'household_members', 'pets'].map((t) => db.prepare(`SELECT COUNT(*) FROM ${t}`).pluck().get());
    expect(counts).toEqual([0, 0, petsBefore]);
  });

  it('[INV-HOUSE-003] el índice único rechaza una segunda membresía ACTIVE del mismo par y admite otra si la anterior está cerrada', async () => {
    const uow = new SqliteUnitOfWork(memoryDb());
    await seedSqlite(uow);
    const active = MEMBERSHIPS.find((m) => m.status === 'ACTIVE' && m.role === 'MEMBER') ?? MEMBERSHIPS[1]!;
    const duplicate = { ...active, membershipId: 'dddddddd-dddd-4ddd-8ddd-dddddddddd01', status: 'ACTIVE' as const };
    const rejected = await rejectionOf(uow.runInTransaction((r) => r.households.saveMembership(duplicate)));
    await uow.runInTransaction(async (r) => {
      await r.households.saveMembership({ ...active, status: 'LEFT' });
      await r.households.saveMembership(duplicate);
    });
    const statuses = await uow.runInTransaction(async (r) =>
      (await r.households.listMembershipsOfUsers([active.userId])).filter((m) => m.householdId === active.householdId).map((m) => `${m.membershipId}:${m.status}`).sort(),
    );
    expect([(rejected as { code?: string }).code, statuses]).toEqual(['SQLITE_CONSTRAINT_UNIQUE', [`${active.membershipId}:LEFT`, `${duplicate.membershipId}:ACTIVE`].sort()]);
  });

  it('[INV-AUTH-003] el token de sesión se guarda como SHA-256 y el hash de la contraseña fuera de data; ninguno aparece en claro en la base', async () => {
    const dir = tempDir();
    const path = join(dir, 'argos.sqlite');
    const db = openSqliteDatabase(path);
    const uow = new SqliteUnitOfWork(db);
    const token = 'token-secreto-de-prueba-0001';
    const user = { ...fixtures.users[0], email: null, preferredLanguage: 'es' as const, timezone: 'America/Bogota', passwordHash: 'scrypt$16384$8$1$c2FsdA==$aGFzaA==' };
    await uow.runInTransaction(async (r) => {
      await r.users.insert(user);
      await r.sessions.save(token, { userId: user.id, createdAt: '2026-11-05T12:00:00.000Z', lastActivityAt: '2026-11-05T12:00:00.000Z', revokedAt: null });
    });
    const rows = [db.prepare('SELECT token_hash FROM sessions').pluck().get(), (db.prepare('SELECT data FROM users').pluck().get() as string).includes('scrypt$')];
    const found = await uow.runInTransaction((r) => r.sessions.findByToken(token));
    db.pragma('wal_checkpoint(TRUNCATE)');
    db.close();
    const file = readFileSync(path).toString('latin1');
    expect([rows, found?.userId, file.includes(token), file.includes(sessionTokenHash(token))]).toEqual([
      [sessionTokenHash(token), false],
      user.id,
      false,
      true,
    ]);
  });

  it('[ERR-INTERNAL-UNEXPECTED] F4: un dato corrupto (JSON roto, contrato incumplido o columnas incoherentes) produce ERR-INTERNAL-UNEXPECTED, descarta la transacción y la siguiente funciona', async () => {
    const db = memoryDb();
    const uow = new SqliteUnitOfWork(db);
    await seedSqlite(uow);
    const read = (work: (r: RepositorySet) => Promise<unknown>) => rejectionOf(uow.runInTransaction(work)).then(domainFields);
    db.prepare('UPDATE pets SET data = ? WHERE id = ?').run('{"id": ', ARGOS.id);
    const brokenJson = await read((r) => r.pets.findById(ARGOS.id));
    db.prepare('UPDATE pets SET data = ? WHERE id = ?').run(JSON.stringify({ ...ARGOS, species: 'DRAGON' }), ARGOS.id);
    const brokenContract = await read((r) => r.pets.listByOwners([ARGOS.ownerUserId]));
    db.prepare('UPDATE pets SET data = ?, owner_user_id = ? WHERE id = ?').run(JSON.stringify(ARGOS), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa99', ARGOS.id);
    const incoherent = await read((r) => r.pets.findById(ARGOS.id));
    db.prepare('UPDATE weights SET data = ? WHERE id = ?').run('[]', envelope.records.weights[0]!.id);
    const brokenRecord = await read((r) => r.records.listForPet(envelope.records.weights[0]!.petId));
    db.prepare('UPDATE household_members SET status = ? WHERE membership_id = ?').run('LEFT', MEMBERSHIPS[0]!.membershipId);
    const brokenMembership = await read((r) => r.households.listMemberships(HOUSEHOLD.id));
    db.prepare("INSERT INTO login_attempts (username, failures) VALUES ('roto', '{\"a\":1}')").run();
    const brokenFailures = await read((r) => r.loginAttempts.listFailures('roto'));
    const stillWorks = await uow.runInTransaction(async (r) => (await r.households.findById(HOUSEHOLD.id))!.name);
    const expected = { code: 'ERR-INTERNAL-UNEXPECTED', status: 500, finalState: null };
    expect([brokenJson, brokenContract, incoherent, brokenRecord, brokenMembership, brokenFailures, stillWorks]).toEqual([
      expected,
      expected,
      expected,
      expected,
      expected,
      expected,
      HOUSEHOLD.name,
    ]);
  });

  it('[ERR-INTERNAL-UNEXPECTED] un objeto que incumple el contrato no se escribe: ERR-INTERNAL-UNEXPECTED y nada cambia', async () => {
    const uow = new SqliteUnitOfWork(memoryDb());
    const error = await rejectionOf(uow.runInTransaction((r) => r.pets.save({ ...ARGOS, birthDate: '2026-02-30' })));
    expect([domainFields(error), await uow.runInTransaction((r) => r.pets.findById(ARGOS.id))]).toEqual([
      { code: 'ERR-INTERNAL-UNEXPECTED', status: 500, finalState: null },
      null,
    ]);
  });

  it('[INV-ARCH-005] si el COMMIT falla (clave foránea diferida), se hace ROLLBACK y se propaga el error original del almacenamiento', async () => {
    const db = memoryDb();
    const uow = new SqliteUnitOfWork(db);
    await seedSqlite(uow);
    const before = dumpSqlite(db);
    const error = await rejectionOf(
      uow.runInTransaction(async (r) => {
        db.pragma('defer_foreign_keys = ON');
        await r.pets.save({ ...ARGOS, name: 'No debe quedar' });
        await r.records.add('weights', { ...envelope.records.weights[0]!, id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01', petId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee99' });
      }),
    );
    expect([(error as { code?: string }).code, error instanceof DomainError, db.inTransaction, dumpSqlite(db)]).toEqual([
      'SQLITE_CONSTRAINT_FOREIGNKEY',
      false,
      false,
      before,
    ]);
  });

  it('[ERR-INTERNAL-UNEXPECTED] C-6: si el ROLLBACK falla, la transacción se rechaza con ERR-INTERNAL-UNEXPECTED y finalState UNKNOWN', async () => {
    const db = memoryDb();
    const uow = new SqliteUnitOfWork(db);
    const error = await rejectionOf(
      uow.runInTransaction(async (r) => {
        await r.pets.save(ARGOS);
        db.exec('COMMIT');
        throw new Error('fallo tras una confirmación ajena');
      }),
    );
    const next = await uow.runInTransaction((r) => r.pets.findById(ARGOS.id));
    expect([domainFields(error), next]).toEqual([{ code: 'ERR-INTERNAL-UNEXPECTED', status: 500, finalState: 'UNKNOWN' }, { ...ARGOS, lifeStatus: 'ALIVE', deceasedAt: null, version: 1 }]);
  });
});
