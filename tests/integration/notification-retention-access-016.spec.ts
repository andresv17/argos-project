import { afterEach, describe, expect, it } from 'vitest';
import type { NotificationRecord } from '../../src/application/ports/notification.port.ts';
import { DeleteAccountWithGoogleUseCase } from '../../src/application/use-cases/account-google-deletion-use-cases.ts';
import { CreateCareLinkUseCase, RevokeCareLinkUseCase } from '../../src/application/use-cases/care-link-use-cases.ts';
import { ChangeMemberRoleUseCase, DeleteHouseholdUseCase, InviteMemberUseCase, LeaveHouseholdUseCase, RemoveMemberUseCase, RespondInvitationUseCase } from '../../src/application/use-cases/household-use-cases.ts';
import { runMaintenance } from '../../src/application/use-cases/maintenance-use-cases.ts';
import { DeletePetUseCase } from '../../src/application/use-cases/pet-use-cases.ts';
import { NOTIFICATION_DELETED_ACTOR_LABEL } from '../../src/domain/platform/feature-016-limits.ts';
import { ANDRES, ARGOS, CARLOS, LUCIA, LUNA, MARIA } from '../fixtures/application-harness.ts';
import { CARE_ENGINE_FACTORIES, EARLY, PET, careCases, usernameOf, type CareEngine } from '../fixtures/care-012.ts';
import { cases, makeCoOwners, unshare } from '../fixtures/co-ownership-012.ts';
import { HOUSEHOLD_ID } from '../fixtures/share-harness.ts';

/**
 * T2280 (Feature 016, Bloque G, GH #96; PRUEBAS ROJAS hasta T2281/T2282; `/keymaker`): (4) MATRIZ de pérdida de acceso de `REQ-RET16-003` con UNA prueba por caso y borrado transaccional (la fila
 * desaparece en la MISMA transacción del cambio de acceso), (6) purga seguida de barrido recrea 0 filas (`EDGE-016-029`) y (7) actor eliminado o que sale del hogar: `actor_user_id` `SET NULL` y
 * `params.actorLabel` sustituido por «Un miembro de tu Tipi» (`Q16-16` = B). Memoria y SQLite (PostgreSQL con `TEST_DATABASE_URL`).
 *
 * @implements REQ-RET16-001, REQ-RET16-003, REQ-EMI16-008, INV-NOT16-002
 * Cubre SC-016-019, SC-016-021; EDGE-016-002, EDGE-016-003, EDGE-016-004, EDGE-016-012, EDGE-016-027, EDGE-016-028, EDGE-016-029
 */
let engine: CareEngine | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

const SEEDED_AT = '2026-11-25T10:00:00.000Z';
const mid = (n: number): string => `f0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DAYS = [1, 2, 3, 4, 5, 6, 7];
let counter = 0;

type Kind = 'cg' | 'qr' | 'act' | 'hh' | 'dir';
/** Una fila de cada clase para un destinatario: CAREGIVER y HEALTH_QR de la mascota (solo titulares), ACTIVITY de la mascota (titulares o miembros del hogar), del hogar y dirigida (sin mascota ni hogar). */
function row(kind: Kind, recipientUserId: string, pet: string, actorUserId: string | null = null, actorLabel: string | null = null): NotificationRecord {
  counter += 1;
  const id = mid(counter);
  const base = { id, recipientUserId, targetRef: pet, petId: pet, householdId: null, sourceId: null, createdAt: SEEDED_AT, readAt: null, resolvedAt: null, actorUserId } as const;
  const label = actorLabel === null ? {} : { actorLabel };
  switch (kind) {
    case 'cg':
      return { ...base, category: 'CAREGIVER', type: 'CARE_DOSE_LOGGED', targetKind: 'PET_CARE', params: { petName: 'Mascota', occurredAt: SEEDED_AT, ...label }, dedupeKey: `CARE_DOSE_LOGGED:${id}` };
    case 'qr':
      return { ...base, category: 'HEALTH_QR', type: 'QR_SCANNED', targetKind: 'PET_QR', params: { petName: 'Mascota', occurredAt: SEEDED_AT }, dedupeKey: `QR_SCANNED:${id}` };
    case 'act':
      return { ...base, category: 'ACTIVITY', type: 'RECORD_CREATED', targetKind: 'PET_RECORDS', params: { petName: 'Mascota', ...label }, dedupeKey: `RECORD_CREATED:${id}` };
    case 'hh':
      return { ...base, category: 'ACTIVITY', type: 'MEMBER_JOINED', targetKind: 'HOUSEHOLD', targetRef: HOUSEHOLD_ID, petId: null, householdId: HOUSEHOLD_ID, params: { ...label }, dedupeKey: `MEMBER_JOINED:${id}` };
    case 'dir':
      return { ...base, category: 'ACTION_REQUIRED', type: 'CO_OWNER_INVITE_RECEIVED', targetKind: 'SOLICITUDES', targetRef: 'co-propiedad', petId: null, sourceId: `inv-${id.slice(-6)}`, params: {}, dedupeKey: `CO_OWNER_INVITE_RECEIVED:${id}` };
  }
}

for (const factory of CARE_ENGINE_FACTORIES) {
  describe.skipIf(!factory.enabled)(`T2280 pérdida de acceso y actor eliminado (${factory.name})`, { timeout: 60_000 }, () => {
    const boot = async () => {
      engine = await factory.make();
      engine.setNow(EARLY);
      return { e: engine, use: cases(engine.deps) };
    };
    const seed = async (e: CareEngine, rows: readonly NotificationRecord[]): Promise<NotificationRecord[]> => {
      for (const r of rows) await e.run((repos) => repos.notifications.insert(r, 500));
      return [...rows];
    };
    const all = (e: CareEngine): Promise<NotificationRecord[]> => e.run((r) => r.notifications.listAll());
    /** Los ids SEMBRADOS que siguen existiendo (los avisos que emite el propio caso de uso no cuentan). */
    const surviving = async (e: CareEngine, seeded: readonly NotificationRecord[]): Promise<string[]> => {
      const present = new Set((await all(e)).map((n) => n.id));
      return seeded.filter((n) => present.has(n.id)).map((n) => n.id);
    };
    const idsOf = (rows: readonly NotificationRecord[], ...kinds: Kind[]): string[] => {
      const wanted = new Set<string>(kinds.map((k) => (k === 'cg' ? 'CARE_DOSE_LOGGED' : k === 'qr' ? 'QR_SCANNED' : k === 'act' ? 'RECORD_CREATED' : k === 'hh' ? 'MEMBER_JOINED' : 'CO_OWNER_INVITE_RECEIVED')));
      return rows.filter((n) => wanted.has(n.type)).map((n) => n.id);
    };

    it('[REQ-RET16-003][SC-016-021][EDGE-016-002] matriz 1 — SALIR DE CO-PROPIEDAD (sin hogar): se borran todos los avisos de esa mascota del que sale; los del titular que queda y la clase dirigida no cambian', async () => {
      const { e, use } = await boot();
      await unshare(e.deps);
      await makeCoOwners(e, [CARLOS]);
      const carlos = await seed(e, [row('cg', CARLOS, PET), row('qr', CARLOS, PET), row('act', CARLOS, PET), row('dir', CARLOS, PET)]);
      const andres = await seed(e, [row('cg', ANDRES, PET), row('act', ANDRES, PET)]);
      await use.leave(CARLOS, PET);
      expect(await surviving(e, carlos)).toEqual(idsOf(carlos, 'dir'));
      expect(await surviving(e, andres)).toEqual(andres.map((n) => n.id));
    });

    it('[REQ-RET16-003][SC-016-021][EDGE-016-003] matriz 2 — DEGRADACIÓN SIN SALIDA: quien sale de la co-propiedad pero conserva la mascota por su hogar pierde CAREGIVER/HEALTH_QR y conserva ACTIVITY, el hogar y la clase dirigida', async () => {
      const { e, use } = await boot();
      await makeCoOwners(e, [MARIA]);
      const maria = await seed(e, [row('cg', MARIA, PET), row('qr', MARIA, PET), row('act', MARIA, PET), row('hh', MARIA, PET), row('dir', MARIA, PET)]);
      await use.leave(MARIA, PET);
      expect(await surviving(e, maria)).toEqual(idsOf(maria, 'act', 'hh', 'dir'));
    });

    it('[REQ-RET16-003][SC-016-021] matriz 3 — TRANSFERENCIA del principal: el principal anterior pasa a co-propietario ACTIVE y conserva TODOS sus avisos; el hook no borra de más', async () => {
      const { e, use } = await boot();
      await makeCoOwners(e, [MARIA]);
      const andres = await seed(e, [row('cg', ANDRES, PET), row('qr', ANDRES, PET), row('act', ANDRES, PET), row('dir', ANDRES, PET)]);
      const maria = await seed(e, [row('cg', MARIA, PET), row('act', MARIA, PET)]);
      const request = await use.request(ANDRES, PET, { action: 'CHANGE_PRINCIPAL', targetUserId: MARIA });
      const pending = (await e.run((r) => r.ownerRequests.listByPet(PET))).find((x) => x.id === request.id)!;
      for (const approver of pending.approverSet) await use.approve(approver, request.id);
      expect((await e.run((r) => r.pets.findById(PET)))?.ownerUserId).toBe(MARIA);
      expect(await surviving(e, andres)).toEqual(andres.map((n) => n.id));
      expect(await surviving(e, maria)).toEqual(maria.map((n) => n.id));
    });

    it('[REQ-RET16-003][SC-016-021][EDGE-016-004] matriz 4 — PROMOCIÓN/DEGRADACIÓN DE ROL en el hogar: el acceso depende de la membresía ACTIVE, no del rol; ningún aviso se borra', async () => {
      const { e } = await boot();
      const maria = await seed(e, [row('act', MARIA, PET), row('hh', MARIA, PET), row('dir', MARIA, PET)]);
      await new ChangeMemberRoleUseCase(e.deps).execute(ANDRES, HOUSEHOLD_ID, { userId: MARIA, role: 'ADMIN' });
      expect(await surviving(e, maria)).toEqual(maria.map((n) => n.id));
      await new ChangeMemberRoleUseCase(e.deps).execute(ANDRES, HOUSEHOLD_ID, { userId: MARIA, role: 'READER' });
      expect(await surviving(e, maria)).toEqual(maria.map((n) => n.id));
    });

    it('[REQ-RET16-003][SC-016-021] matriz 5 — FIN DEL MODO CUIDADOR / REVOCACIÓN DEL ENLACE: el aviso CARE_LINK_EXPIRING de ESE enlace se borra al revocarlo; el de otro enlace no', async () => {
      const { e } = await boot();
      const first = await new CreateCareLinkUseCase(e.deps).execute(ANDRES, PET, { label: 'Vecina', ttlHours: 24 });
      await new CreateCareLinkUseCase(e.deps).execute(ANDRES, PET, { label: 'Paseador', ttlHours: 24 });
      e.setNow('2026-11-26T12:00:00.000Z');
      await runMaintenance(e.deps);
      const expiring = (await all(e)).filter((n) => n.type === 'CARE_LINK_EXPIRING');
      expect(expiring).toHaveLength(2);
      await new RevokeCareLinkUseCase(e.deps).execute(ANDRES, PET, (first.link as { id: string }).id);
      const left = (await all(e)).filter((n) => n.type === 'CARE_LINK_EXPIRING');
      expect(left).toHaveLength(1);
      expect(left[0]?.dedupeKey).not.toBe(expiring.find((n) => !left.some((l) => l.id === n.id))?.dedupeKey);
    });

    it('[REQ-RET16-003][SC-016-021] matriz 6 — CIERRE DEL HOGAR: los miembros que solo veían la mascota por el hogar pierden esos avisos; el titular conserva los de su mascota', async () => {
      const { e } = await boot();
      const maria = await seed(e, [row('act', MARIA, PET), row('hh', MARIA, PET), row('dir', MARIA, PET)]);
      const andres = await seed(e, [row('act', ANDRES, PET), row('hh', ANDRES, PET)]);
      await new DeleteHouseholdUseCase(e.deps).execute(ANDRES, HOUSEHOLD_ID);
      expect(await surviving(e, maria)).toEqual(idsOf(maria, 'dir'));
      expect(await surviving(e, andres)).toEqual(idsOf(andres, 'act'));
    });

    it('[REQ-RET16-003][SC-016-021][EDGE-016-002] matriz 7 — SALIDA de un miembro del hogar: pierde los avisos del hogar y de las mascotas ajenas; los demás pierden los de la mascota que salió con él (ya no asignada)', async () => {
      const { e } = await boot();
      const maria = await seed(e, [row('act', MARIA, PET), row('hh', MARIA, PET), row('cg', MARIA, LUNA.id), row('dir', MARIA, PET)]);
      const andres = await seed(e, [row('act', ANDRES, PET), row('hh', ANDRES, PET), row('act', ANDRES, LUNA.id)]);
      await new LeaveHouseholdUseCase(e.deps).execute(MARIA, HOUSEHOLD_ID);
      expect(await surviving(e, maria)).toEqual([maria[2]!.id, maria[3]!.id]); // su mascota (cg de LUNA) y la dirigida
      expect(await surviving(e, andres)).toEqual([andres[0]!.id, andres[1]!.id]); // pierde ACTIVITY de LUNA
    });

    it('[REQ-RET16-003][SC-016-021] matriz 8 — REMOCIÓN de un miembro del hogar por el propietario: mismo resultado que la salida', async () => {
      const { e } = await boot();
      const maria = await seed(e, [row('act', MARIA, PET), row('hh', MARIA, PET), row('cg', MARIA, LUNA.id), row('dir', MARIA, PET)]);
      const andres = await seed(e, [row('act', ANDRES, PET), row('hh', ANDRES, PET), row('act', ANDRES, LUNA.id)]);
      await new RemoveMemberUseCase(e.deps).execute(ANDRES, HOUSEHOLD_ID, MARIA);
      expect(await surviving(e, maria)).toEqual([maria[2]!.id, maria[3]!.id]);
      expect(await surviving(e, andres)).toEqual([andres[0]!.id, andres[1]!.id]);
    });

    it('[REQ-RET16-003][SC-016-021] matriz 9 — REVOCACIÓN DE UNA INVITACIÓN ACEPTADA: quien aceptó y luego es retirado pierde los avisos del hogar y de sus mascotas por el hogar', async () => {
      const { e } = await boot();
      await new InviteMemberUseCase(e.deps).execute(ANDRES, HOUSEHOLD_ID, { username: usernameOf(LUCIA), roleOnJoin: 'READER' });
      await new RespondInvitationUseCase(e.deps).execute(LUCIA, HOUSEHOLD_ID, 'ACCEPT');
      const lucia = await seed(e, [row('act', LUCIA, PET), row('hh', LUCIA, PET), row('dir', LUCIA, PET)]);
      expect(await surviving(e, lucia)).toHaveLength(3);
      await new RemoveMemberUseCase(e.deps).execute(ANDRES, HOUSEHOLD_ID, LUCIA);
      expect(await surviving(e, lucia)).toEqual(idsOf(lucia, 'dir'));
    });

    it('[REQ-RET16-003][SC-016-021][EDGE-016-002] matriz 10 — ELIMINACIÓN DE CUENTA local: caen los avisos de la cuenta y los que otros tenían sobre sus mascotas; los de mascotas que siguen no cambian', async () => {
      const { e, use } = await boot();
      await unshare(e.deps);
      const maria = await seed(e, [row('cg', MARIA, LUNA.id), row('dir', MARIA, LUNA.id)]);
      const andres = await seed(e, [row('act', ANDRES, PET), row('cg', ANDRES, PET)]);
      await use.erase(MARIA);
      expect(await surviving(e, maria)).toEqual([]);
      expect(await surviving(e, andres)).toEqual(andres.map((n) => n.id));
    });

    it('[REQ-RET16-003][SC-016-021] matriz 11 — ELIMINACIÓN DE CUENTA por Google: usa la MISMA cascada compartida (eraseAccountInTransaction), de modo que el borrado transaccional es el mismo', async () => {
      const source = (await import('node:fs')).readFileSync('src/application/use-cases/account-google-deletion-use-cases.ts', 'utf8');
      expect(DeleteAccountWithGoogleUseCase.name).toBe('DeleteAccountWithGoogleUseCase');
      expect(source).toMatch(/eraseAccountInTransaction\(/);
    });

    it('[REQ-RET16-003][SC-016-021][EDGE-016-027] matriz 12 — ELIMINACIÓN DE MASCOTA: caen los avisos de todos los destinatarios sobre ella; los de otras mascotas y la clase dirigida no cambian', async () => {
      const { e } = await boot();
      await unshare(e.deps);
      const rows = await seed(e, [row('cg', ANDRES, PET), row('act', ANDRES, PET), row('dir', ANDRES, PET), row('cg', MARIA, LUNA.id)]);
      await new DeletePetUseCase(e.deps).execute(ANDRES, ARGOS.id);
      expect(await surviving(e, rows)).toEqual([rows[2]!.id, rows[3]!.id]);
    });

    it('[REQ-EMI16-008][EDGE-016-029][SC-016-019] purga seguida de barrido recrea 0 filas: una rutina vencida hace 60+ días, avisada y purgada, no vuelve a avisarse', async () => {
      const { e } = await boot();
      const use = careCases(e.deps);
      await use.createRoutine(ANDRES, PET, { kind: 'MEAL', title: 'Cena de noviembre', timesOfDay: ['09:00'], daysOfWeek: DAYS, startDate: '2026-11-12', endDate: '2026-11-20' });
      e.setNow('2026-11-26T15:00:00.000Z');
      await runMaintenance(e.deps);
      const created = (await all(e)).filter((n) => n.type === 'CARE_ROUTINE_OVERDUE');
      expect(created.length).toBeGreaterThan(0); // precondición: el barrido sí avisó dentro de la ventana
      e.setNow('2027-01-26T15:00:00.000Z'); // 61 días después: lo avisado venció (created_at < now − 60 d)
      await runMaintenance(e.deps);
      expect((await all(e)).filter((n) => n.type === 'CARE_ROUTINE_OVERDUE')).toHaveLength(0);
      await runMaintenance(e.deps);
      expect((await all(e)).filter((n) => n.type === 'CARE_ROUTINE_OVERDUE')).toHaveLength(0);
    });

    it('[Q16-16 = B][EDGE-016-028][REQ-RET16-003] ACTOR ELIMINADO: tras eliminar su cuenta, actor_user_id queda NULL y params.actorLabel pasa a «Un miembro de tu Tipi» en TODOS los avisos de otros; nada más cambia y su nombre no se persiste', async () => {
      const { e, use } = await boot();
      await unshare(e.deps);
      const mine = await seed(e, [row('act', CARLOS, PET, MARIA, 'maria.v'), row('cg', ANDRES, PET, MARIA, 'maria.v')]);
      const other = await seed(e, [row('act', CARLOS, PET, ANDRES, 'andres')]);
      await use.erase(MARIA);
      const after = await all(e);
      for (const original of mine) {
        const now = after.find((n) => n.id === original.id)!;
        expect(now.actorUserId).toBeNull();
        expect(now.params['actorLabel']).toBe(NOTIFICATION_DELETED_ACTOR_LABEL);
        expect(now.params['petName']).toBe('Mascota'); // el resto de params no cambia
        expect(now.createdAt).toBe(original.createdAt);
      }
      const untouched = after.find((n) => n.id === other[0]!.id)!;
      expect(untouched.actorUserId).toBe(ANDRES);
      expect(untouched.params['actorLabel']).toBe('andres');
      expect(JSON.stringify(after)).not.toContain('maria.v');
    });

    it('[Q16-16 = B][EDGE-016-028] SALIR DEL HOGAR: los avisos del hogar y de sus mascotas con el actor que sale pasan a «Un miembro de tu Tipi» y pierden actor_user_id; los ajenos al hogar no cambian', async () => {
      const { e } = await boot();
      const scoped = await seed(e, [row('hh', ANDRES, PET, MARIA, 'maria.v'), row('act', ANDRES, PET, MARIA, 'maria.v')]);
      const outside = await seed(e, [row('cg', ANDRES, PET, MARIA, 'maria.v')]); // CAREGIVER: no es del hogar
      const others = await seed(e, [row('hh', ANDRES, PET, ANDRES, 'andres')]);
      await new LeaveHouseholdUseCase(e.deps).execute(MARIA, HOUSEHOLD_ID);
      const after = await all(e);
      for (const original of scoped) {
        const now = after.find((n) => n.id === original.id)!;
        expect(now.params['actorLabel']).toBe(NOTIFICATION_DELETED_ACTOR_LABEL);
        expect(now.actorUserId).toBeNull();
      }
      expect(after.find((n) => n.id === outside[0]!.id)?.params['actorLabel']).toBe('maria.v');
      expect(after.find((n) => n.id === others[0]!.id)?.params['actorLabel']).toBe('andres');
    });
  });
}
