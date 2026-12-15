/**
 * T420 (REQ-PG-001, REQ-PG-006, REQ-PG-012): configuración del pool `pg` verificada con un doble del constructor
 * inyectado, sin conectarse a PostgreSQL. La conexión real se OMITE si falta TEST_DATABASE_URL (igual que T418).
 */
import { readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  PG_CONNECTION_TIMEOUT_MS,
  PG_IDLE_TIMEOUT_MS,
  PG_KEEPALIVE_INITIAL_DELAY_MS,
  closePool,
  createPostgresPool,
  type PoolConstructor,
  type PoolLike,
  type PoolSettings,
} from '../../../src/infrastructure/persistence/postgres/postgres-database.ts';

const TEST_DATABASE_URL = process.env['TEST_DATABASE_URL'];
const URL_SECRETA = 'postgres://argos_app:clave-super-secreta@db.ejemplo.neon.tech/argos'; // argos-scan:allow

interface Doble {
  readonly ctor: PoolConstructor;
  readonly settings: PoolSettings[];
  readonly pool: { handlers: Map<string, (error: Error) => void>; end: ReturnType<typeof vi.fn> };
}

function crearDoble(): Doble {
  const settings: PoolSettings[] = [];
  const pool = { handlers: new Map<string, (error: Error) => void>(), end: vi.fn(async () => undefined) };
  const ctor: PoolConstructor = (config) => {
    settings.push(config);
    const like: PoolLike = {
      on(event, handler) {
        pool.handlers.set(event, handler);
        return like;
      },
      end: pool.end,
      connect: async () => ({ query: async () => ({ rows: [], rowCount: 0 }), release: () => undefined }),
      query: async () => ({ rows: [], rowCount: 0 }),
    };
    return like;
  };
  return { ctor, settings, pool };
}

describe('createPostgresPool (doble del constructor, sin Postgres)', () => {
  it('toma max de pgPoolMax de AppConfig y la URL como connectionString', () => {
    const d = crearDoble();
    createPostgresPool({ connectionString: URL_SECRETA, pgPoolMax: 7 }, { createPool: d.ctor, log: () => undefined });
    expect(d.settings).toHaveLength(1);
    expect(d.settings[0]?.max).toBe(7);
    expect(d.settings[0]?.connectionString).toBe(URL_SECRETA);
  });

  it('fija timeouts y keepAlive cortos (REQ-PG-012)', () => {
    const d = crearDoble();
    createPostgresPool({ connectionString: URL_SECRETA, pgPoolMax: 5 }, { createPool: d.ctor, log: () => undefined });
    expect(d.settings[0]?.idleTimeoutMillis).toBe(PG_IDLE_TIMEOUT_MS);
    expect(d.settings[0]?.connectionTimeoutMillis).toBe(PG_CONNECTION_TIMEOUT_MS);
    expect(d.settings[0]?.keepAlive).toBe(true);
    expect(d.settings[0]?.keepAliveInitialDelayMillis).toBe(PG_KEEPALIVE_INITIAL_DELAY_MS);
    expect(PG_IDLE_TIMEOUT_MS).toBe(10_000);
    expect(PG_CONNECTION_TIMEOUT_MS).toBe(5_000);
    expect(PG_KEEPALIVE_INITIAL_DELAY_MS).toBe(10_000);
  });

  it('registra pool.on("error") y el manejador no incluye URL, clave ni host', () => {
    const d = crearDoble();
    const lines: string[] = [];
    createPostgresPool({ connectionString: URL_SECRETA, pgPoolMax: 5 }, { createPool: d.ctor, log: (l) => lines.push(l) });
    const handler = d.pool.handlers.get('error');
    expect(typeof handler).toBe('function');
    const err = Object.assign(new Error(`connect ECONNRESET ${URL_SECRETA}`), { code: 'ECONNRESET' });
    handler?.(err);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('ECONNRESET');
    expect(lines[0]).not.toContain('clave-super-secreta');
    expect(lines[0]).not.toContain('db.ejemplo.neon.tech');
    expect(lines[0]).not.toContain('postgres://');
  });

  it('el manejador de error no lanza (no tumba el proceso)', () => {
    const d = crearDoble();
    createPostgresPool({ connectionString: URL_SECRETA, pgPoolMax: 5 }, { createPool: d.ctor, log: () => undefined });
    expect(d.pool.handlers.get('error')?.(new Error('boom'))).toBeUndefined();
  });

  it('rechaza pgPoolMax fuera de 1..10 o no entero', () => {
    const d = crearDoble();
    for (const bad of [0, 11, 2.5, Number.NaN]) {
      expect(() => createPostgresPool({ connectionString: URL_SECRETA, pgPoolMax: bad }, { createPool: d.ctor })).toThrow(RangeError);
    }
    expect(d.settings).toHaveLength(0);
  });

  it('no consulta schema_migrations ni abre conexión al crearse (REQ-PG-006, T464 lo hace)', () => {
    const d = crearDoble();
    const pool = createPostgresPool({ connectionString: URL_SECRETA, pgPoolMax: 5 }, { createPool: d.ctor, log: () => undefined });
    expect(Object.keys(pool).sort()).toEqual(['connect', 'end', 'on', 'query']);
  });
});

describe('T831 (006): el pool no migra; la ruta 0009_home_scenes.sql existe y es la última de Postgres', () => {
  it('el directorio de migraciones de Postgres termina en 0083_usage_daily_backfill_024.sql (024 M HUM: 0083 relleno historico de usage_daily_counters, aditiva; antes 0082_usage_daily_counters_024.sql (024 M T4132: 0082 usage_daily_counters, aditiva; antes 0081_registration_summary_state_024.sql (024 F T4015: 0081 registration_summary_state, aditiva; antes 0080_oauth_flow_create_password_intent_024.sql (024 D T3974: 0080 intencion CREATE_PASSWORD de oauth_flow_states; antes 0079_users_last_active_at_024.sql (024 B T3933: 0079 users.last_active_at, aditiva; antes 0078_admin_quota_reset_log_024.sql (024 B T3927: 0078 admin_quota_reset_log, aditiva; antes 0077_user_existence_trace_reserva_motivo_023.sql (023 C T3830/T3832: 0077 reserved_until y deletion_reason en user_existence_trace e indice unico parcial de filas vivas, aditiva; antes 0076_email_invitations_ciphertext_023.sql (023 F D23-27: 0076 ADD COLUMN email_ciphertext y email_key_version con CHECK de ciclo de vida, aditiva; antes 0075_care_action_photos_no_purge_023.sql: 023 I 0.2.0, DROP hard_purge_at y FK de autoria SET NULL; antes 0074_care_action_photos_023.sql) (023 I T3693: 0074 care_action_photos y care_action_photo_daily, aditiva; antes 0073_email_suppressions_023.sql) (023 F R4 T3761/T3763: 0072 email_subscriptions y 0073 email_suppressions, aditivas; antes 0071_notification_email_dispatch_023.sql) (023 F R3 T3752/T3753: 0070 notification_email_preferences y 0071 notification_email_dispatch, aditivas; antes 0069_password_reset_tokens_023.sql) (023 F R1 T3738: 0069 password_reset_tokens, aditiva; antes 0068_finder_contact_daily_023.sql) (023 G T3656: 0068 pet_finder_contact_daily, aditiva; antes 0067_finder_contacts_023.sql) (023 G T3653: 0067 pet_finder_contacts, aditiva; antes 0066_email_hash_version_023.sql) (023 F C-4: 0066 email_hash_version en email_invitations y email_verification_tokens, aditiva; antes 0065_email_verification_tokens_023.sql) (023 F T3810: 0065 email_verification_tokens, aditiva, solo hashes; antes 0064_oauth_flow_invitation_023.sql) (023 F 4B: 0064 oauth_flow_states.invitation_id, aditiva; antes 0063_email_invitations_023.sql) (023 F T3626: 0063 email_invitations, aditiva, solo hashes; antes 0062_scene_global_quota_66_023.sql) (023 T3618 D-2: 0062 UPDATE condicional de scene.global_quota_max 80 a 66, sin cambio de esquema; antes 0061_vet_link_total_023.sql) (023 C T3579: 0060 users.must_change_password y temporary_password_issued_at, aditiva; antes 0059_user_existence_trace_023.sql) (023 C T3573: 0059 traza minima de usuarios, aditiva; antes 0058_email_unico_023.sql) (023 A E1 T3801/T3802/T3803: 0058 correo unico, auth_identities.email y users.primary_email_source, aditiva; antes 0057_users_birth_date.sql) (023 A T3515: 0057 ADD COLUMN users.birth_date, aditiva; antes 0056_ai_assistant_turns.sql) (022 E1 T3435: 0056 aditiva; antes 0055_suggestion_public_description.sql) (022 T3418: 0055 ADD COLUMN public_description, aditiva; antes 0054_suggestions.sql) (022 T3311: 0054 suggestions, aditiva; antes 0053_ai_consents.sql) (022 T3268: 0052 ai_usage y 0053 ai_consents, aditivas; antes 0051_admin_notification_reads.sql) (021 P T3157: 0051 admin_notification_reads, aditiva; antes 0050_admin_profiles.sql (021 I-bis T3133: 0050 admin_profiles, aditiva; antes 0049_admin_credentials.sql (021 Bloque O T3113: 0049 admin_credentials, admin_credential_sessions y admin_credential_attempts, aditiva; antes 0048_avatar_focus.sql (021 Bloque N: 0048 avatar_focus_x/y en pets y users, aditiva; antes 0047_users_terms_acceptance.sql (021 Bloque L: 0047 users.terms_accepted_at y terms_version, aditiva; antes 0046_household_invitations_invite_channel.sql (021 Bloque B: 0046 household_invitations.invite_channel, aditiva; antes 0045_scene_email_quota_usage.sql (017 T2421: 0045 scene_email_quota_usage + semilla scene.global_quota_max = 80, aditiva; antes 0044_scene_attempt_cost.sql (017 T2413: 0044 scene_attempts.provider_cost_micro_usd, aditiva; antes 0043_notifications_016.sql (016 T2222: 0043 notifications y notification_preferences; antes 0042_promo_visits.sql (015 T2093: 0042 promo_visits (src, day, count); antes 0041_admin_governance_solo.sql (015 T2076: 0041 columnas solo_* de owner_requests e índice lower(person_id); antes 0040_care_links.sql (015 T2055: 0040 care_links, care_link_routine_optins, care_link_audit y columnas de autoría por enlace en care_log_entries, fase A aditiva; antes 0039_invitaciones_enviadas_015.sql (015 T2033: 0039 co_owner_invitation_unresolved, ámbitos y subject_ip_hmac de rate_limit_events; antes 0038_share_link_pets.sql (012 T1692: 0038 alcance PETS: share_links.scope y share_link_pets sin position; antes 0037_emergency_card.sql (012 T1673: 0037 ficha QR: users.phone, pets.critical_allergies, pet_emergency_cards, pet_emergency_phone_consents, auditoría y ámbitos QR; antes 0036_care_dose_unit_sin_iu.sql (012 T1658: 0036 retiro de IU del CHECK de dose_unit; antes 0035_care_mode.sql (012 T1652: 0035 care_routines, care_log_entries y pet_caregiver_access; antes 0034_admin_audit_metadata.sql (012 H-01: 0034 admin_audit_entries.metadata; antes 0033_admin_dispute_actors.sql (012 T1648: 0033 person_id y columnas *_admin_id de owner_requests; antes 0032_dispute_evidence_ip_rate_events.sql (012 T1633: 0032 dispute_evidence e ip_rate_events); antes 0031_co_ownership_rate_limit_scopes.sql (012 B-4: 0031 CHECK de rate_limit_events.scope con CO_OWNER_INVITE y OWNER_REQUEST; antes 0030_co_ownership_audit.sql (012 T1616: 0030 CHECK de audit_log.mutation_type con los tipos de la co-propiedad; antes 0029_co_ownership.sql (012 T1613: 0029 pets.ownership_version, pet_co_owners, owner_requests y FK de pet_assignments; antes 0028_user_avatar.sql (011 T1556: 0028 columnas de foto de perfil; antes 0027_admin_delegates.sql (011 T1527: 0027 tabla admin_delegates; antes 0026_scene_snapshot_v2.sql (011 T1519: 0026 saneado del snapshot de la escena a v2; antes 0025_about_content.sql (010 T1429: 0025 tabla about_content; antes 0024_adult_declaration.sql (010 T1423: 0024 declaración de mayoría de edad; antes 0023_scene_model_flash_image.sql (009 fix producción: 0023 retiro de gemini-3.1-flash-image-preview; 009 Fase 5d: 0022 reinicio real de limites, D9-31; 009 fix producción: 0021 modelo preview + global; 006 enmienda N2: 0020 image/jpeg en home_scenes.image_mime; 009: 0019 modelo y región por intento, 0018 siembra del prompt, 0017 siembra de scene.enabled, 0016 estado de aprobación de la cuenta, 0015 portal de administración, 0014 intención DELETE de oauth_flow_states; 008: 0013 acceso con Google, 0012 biografía; 007: 0010 estado de vida, 0011 opt-in del enlace; la 0009_home_scenes.sql es de 006) (el pool nunca las aplica, REQ-PG-006)', () => {
    const names = readdirSync(new URL('../../../src/infrastructure/persistence/postgres/migrations/', import.meta.url)).sort();
    expect(names.at(-1)).toBe('0083_usage_daily_backfill_024.sql'); // 023 (A, T3515): 0057 ADD COLUMN users.birth_date, aditiva; antes 0056_ai_assistant_turns.sql; // 022 (E1, T3435): 0056 ai_assistant_turns + CHECK 'AI' + relleno; antes 0055_suggestion_public_description.sql; // 022 (T3418): 0055 ADD COLUMN suggestion_groups.public_description, aditiva; antes 0054_suggestions.sql; 022 (T3311): 0054 suggestion_groups, suggestions y suggestion_operators, aditiva; antes 0053_ai_consents.sql; 022 (T3268): 0052 ai_usage y 0053 ai_consents, aditivas; antes 0051_admin_notification_reads.sql; // 012 B-4: 0031 ámbitos de límite de la co-propiedad; antes 0030_co_ownership_audit.sql
    expect(names).toHaveLength(83);
  });
});

describe('closePool', () => {
  it('llama a end() una vez y es idempotente', async () => {
    const d = crearDoble();
    const pool = createPostgresPool({ connectionString: URL_SECRETA, pgPoolMax: 5 }, { createPool: d.ctor, log: () => undefined });
    await closePool(pool);
    await closePool(pool);
    expect(d.pool.end).toHaveBeenCalledTimes(1);
  });

  it('si end() falla, closePool no lanza y registra solo el código', async () => {
    const d = crearDoble();
    d.pool.end.mockRejectedValueOnce(Object.assign(new Error(URL_SECRETA), { code: 'ECONNRESET' }));
    const lines: string[] = [];
    const pool = createPostgresPool({ connectionString: URL_SECRETA, pgPoolMax: 5 }, { createPool: d.ctor, log: (l) => lines.push(l) });
    await expect(closePool(pool)).resolves.toBeUndefined();
    expect(lines).toEqual(['pg pool end error code=ECONNRESET']);
  });
});

describe.skipIf(!TEST_DATABASE_URL)(
  'pool real (SE OMITE: falta la variable TEST_DATABASE_URL; levanta docker-compose.test.yml y defínela)',
  () => {
    it('conecta, responde SELECT 1 y cierra', async () => {
      const pool = createPostgresPool({ connectionString: TEST_DATABASE_URL ?? '', pgPoolMax: 2 });
      const { rows } = await pool.query('SELECT 1 AS n');
      expect(rows[0]?.['n']).toBe(1);
      await closePool(pool);
    });
  },
);
