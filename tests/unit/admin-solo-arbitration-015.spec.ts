import { describe, expect, it } from 'vitest';
import { PID_24, PID_24_B, PID_8, PID_8_B, addHours, addMs, limit015, loadGovernanceModule } from '../fixtures/admin-governance-015.ts';

/**
 * T2073 (Feature 015, Bloque F, GH #91; PRUEBAS ROJAS hasta T2077; `/keymaker`): máquina `STATE-ADMSOLO15-001` 0.3.0 y conteo `dual` como funciones PURAS de `src/domain/admin/solo-arbitration.ts` (módulo AUSENTE:
 * rojo por ausencia) y constantes de `feature-015-limits.ts`. API supuesta: `countActiveAdminsWithPersonId`, `isDualControl`, `isRootPartyToConflict`, `soloExecutesAfter`, `deriveSoloState`, `transitionSolo`.
 * Errores del catálogo por `DomainError.code`. Reloj SIEMPRE inyectado (`now` por parámetro, sin reloj real).
 *
 * @implements REQ-ADM15-003, REQ-ADM15-004, INV-ADM15-003, INV-ADM15-005, TRI-F-09..16, TRI-F-19, RD-10, EDGE-015-028..030, EDGE-015-032, EDGE-015-036, EDGE-015-050, EDGE-015-052, EDGE-015-054
 * Cubre SC-015-035..045
 */
type SoloState = 'BLOCKED' | 'SOLO_ENABLED' | 'SOLO_EXECUTABLE' | 'EXECUTED' | 'CANCELLED' | 'SUPERSEDED_BY_DUAL' | 'MOOT';
type Outcome = 'REJECT' | 'ADD_CO_OWNER' | 'REQUEST_CHANGE_PRINCIPAL';
interface Snapshot {
  state: SoloState;
  outcome: Outcome | null;
  enabledAt: string | null;
  executesAfter: string | null;
  enableCount: number;
  resolvedAt: string | null;
}
interface AdminFact {
  adminId: string;
  verifiedGoogle: boolean;
  disabled: boolean;
  personId: string | null;
}
interface Party {
  userId: string;
  personId: string | null;
}
interface SoloModule {
  countActiveAdminsWithPersonId(admins: readonly AdminFact[]): number;
  isDualControl(admins: readonly AdminFact[]): boolean;
  isRootPartyToConflict(input: { rootUserId: string | null; rootPersonId: string | null; parties: readonly Party[] }): boolean;
  soloExecutesAfter(enabledAt: string): string;
  deriveSoloState(snapshot: Snapshot, now: string, dual: boolean): SoloState;
  transitionSolo(snapshot: Snapshot, event: Record<string, unknown>): Snapshot;
}
const load = (): Promise<SoloModule> => loadGovernanceModule<SoloModule>('solo-arbitration');

const T0 = '2026-11-05T12:00:00.000Z';
const BLOCKED: Snapshot = { state: 'BLOCKED', outcome: null, enabledAt: null, executesAfter: null, enableCount: 0, resolvedAt: null };
const enabled = (over: Partial<Snapshot> = {}): Snapshot => ({ state: 'SOLO_ENABLED', outcome: 'ADD_CO_OWNER', enabledAt: T0, executesAfter: addHours(T0, 120), enableCount: 1, resolvedAt: null, ...over });
const admin = (id: string, personId: string | null, over: Partial<AdminFact> = {}): AdminFact => ({ adminId: id, verifiedGoogle: true, disabled: false, personId, ...over });
const okEnable = { type: 'ENABLE_SOLO', now: T0, outcome: 'REJECT', dual: false, rootPersonId: PID_24, rootIsParty: false, partyMappingKnown: true, eligibleDispute: true };
const okExecute = { type: 'EXECUTE_SOLO', dual: false, rootIsParty: false, partyMappingKnown: true, targetStillSubject: true, requestsStillValid: true };
const codeOf = (work: () => unknown): string => {
  try {
    work();
    return 'OK';
  } catch (error) {
    return (error as { code?: string }).code ?? `SIN-CODIGO:${String(error)}`;
  }
};

describe('T2073 constantes de 015 (INV-ARCH-006): una sola fuente para los números', () => {
  it('[D8][Q15-10] ADMIN_SOLO_NOTICE_HOURS = 120 y ADMIN_SOLO_ENABLES_PER_DISPUTE = 2 viven en feature-015-limits.ts', async () => {
    expect(await limit015('ADMIN_SOLO_NOTICE_HOURS')).toBe(120);
    expect(await limit015('ADMIN_SOLO_ENABLES_PER_DISPUTE')).toBe(2);
  });
  it('[Q15-09] ABSENCE_MIN_INACTIVE_DAYS_MAX = 180 y el piso inamovible 14 declarados en el mismo archivo', async () => {
    expect(await limit015('ABSENCE_MIN_INACTIVE_DAYS_MAX')).toBe(180);
    expect(await limit015('ABSENCE_MIN_INACTIVE_DAYS_FLOOR')).toBe(14);
    expect(await limit015('ABSENCE_MIN_INACTIVE_DAYS_DEFAULT')).toBe(30);
  });
});

describe('T2073 conteo dual (D4, TRI-F-19, EDGE-015-050, RD-14)', () => {
  it('[D4] solo cuentan administradores con sesión Google verificada, no desactivados y con person_id válido y DISTINTO en forma canónica', async () => {
    const m = await load();
    expect(m.countActiveAdminsWithPersonId([admin('a', PID_24), admin('b', PID_24_B)])).toBe(2);
    expect(m.isDualControl([admin('a', PID_24), admin('b', PID_24_B)])).toBe(true);
    expect(m.countActiveAdminsWithPersonId([admin('a', PID_24), admin('b', null)])).toBe(1);
    expect(m.isDualControl([admin('a', PID_24), admin('b', null)])).toBe(false);
    expect(m.countActiveAdminsWithPersonId([admin('a', PID_24), admin('b', PID_24_B, { verifiedGoogle: false })])).toBe(1); // invitación pendiente: sin sesión Google
    expect(m.countActiveAdminsWithPersonId([])).toBe(0);
  });

  it('[RD-14] un administrador DESACTIVADO no cuenta como activo y su person_id no sirve para el control dual', async () => {
    const m = await load();
    expect(m.isDualControl([admin('a', PID_24), admin('b', PID_24_B, { disabled: true })])).toBe(false);
    expect(m.countActiveAdminsWithPersonId([admin('a', PID_24), admin('b', PID_24_B, { disabled: true })])).toBe(1);
  });

  it('[EDGE-015-050][M-4] el mismo person_id con otras mayúsculas es la misma persona: dos cuentas no hacen dual', async () => {
    const m = await load();
    expect(m.countActiveAdminsWithPersonId([admin('a', 'AbC12345'), admin('b', 'abc12345')])).toBe(1);
    expect(m.isDualControl([admin('a', 'AbC12345'), admin('b', 'aBc12345')])).toBe(false);
    expect(m.isDualControl([admin('a', PID_8), admin('b', PID_8_B)])).toBe(true);
  });
});

describe('T2073 parte del conflicto (M-3, REQ-ADM15-004, TRI-F-15)', () => {
  const parties: Party[] = [{ userId: 'u-solicitante', personId: null }, { userId: 'u-target', personId: null }, { userId: 'u-titular', personId: null }];

  it('[REQ-ADM15-004] el raíz que NO es ninguna parte puede actuar', async () => {
    const m = await load();
    expect(m.isRootPartyToConflict({ rootUserId: 'u-otro', rootPersonId: PID_24, parties })).toBe(false);
  });

  it('[M-3] bloquea al raíz que es la cuenta solicitante, la cuenta target o cualquier titular vigente (por users.id)', async () => {
    const m = await load();
    for (const userId of ['u-solicitante', 'u-target', 'u-titular']) expect(m.isRootPartyToConflict({ rootUserId: userId, rootPersonId: PID_24, parties }), userId).toBe(true);
  });

  it('[M-3][EDGE-015-050] bloquea por person_id coincidente aunque la cuenta difiera, y también por diferencia solo de mayúsculas', async () => {
    const m = await load();
    const withPerson: Party[] = [{ userId: 'u-solicitante', personId: PID_24 }, { userId: 'u-target', personId: null }];
    expect(m.isRootPartyToConflict({ rootUserId: 'u-otro', rootPersonId: PID_24, parties: withPerson })).toBe(true);
    expect(m.isRootPartyToConflict({ rootUserId: 'u-otro', rootPersonId: PID_24.toUpperCase(), parties: withPerson })).toBe(true);
    expect(m.isRootPartyToConflict({ rootUserId: 'u-otro', rootPersonId: PID_24_B, parties: withPerson })).toBe(false);
  });

  it('[TRI-F-15] FALLA CERRADO: si el mapeo admin_identities-users no se puede determinar (rootUserId nulo), la vía queda bloqueada', async () => {
    const m = await load();
    expect(m.isRootPartyToConflict({ rootUserId: null, rootPersonId: PID_24, parties })).toBe(true);
  });
});

describe('T2073 STATE-ADMSOLO15-001: habilitar (TRI-F-09, TRI-F-10, TRI-F-11, TRI-F-16)', () => {
  it('[STATE-ADMSOLO15-001] [REQ-ADM15-003] ENABLE_SOLO sella el desenlace, fija la ventana de 120 h y cuenta la habilitación', async () => {
    const m = await load();
    const out = m.transitionSolo(BLOCKED, okEnable);
    expect(out).toEqual({ state: 'SOLO_ENABLED', outcome: 'REJECT', enabledAt: T0, executesAfter: addHours(T0, 120), enableCount: 1, resolvedAt: null });
    expect(m.soloExecutesAfter(T0)).toBe(addHours(T0, 120));
  });

  it('[TRI-F-09] los tres desenlaces cerrados se sellan; cualquier otro es inválido', async () => {
    const m = await load();
    for (const outcome of ['REJECT', 'ADD_CO_OWNER', 'REQUEST_CHANGE_PRINCIPAL']) expect(m.transitionSolo(BLOCKED, { ...okEnable, outcome }).outcome).toBe(outcome);
    for (const outcome of ['END_CO_OWNERSHIP', 'reject', '', null, 7]) expect(codeOf(() => m.transitionSolo(BLOCKED, { ...okEnable, outcome })), String(outcome)).toBe('ERR-SCHEMA-VALIDATION-FAILED');
  });

  it('[INV-ADM15-005] el desenlace sellado no se muta sin cancelar: habilitar de nuevo con otro desenlace estando habilitada es NOT-AVAILABLE', async () => {
    const m = await load();
    expect(codeOf(() => m.transitionSolo(enabled(), { ...okEnable, outcome: 'REJECT' }))).toBe('ERR-ADM15-SOLO-NOT-AVAILABLE');
    expect(enabled().outcome).toBe('ADD_CO_OWNER');
  });

  it('[EDGE-015-028] con control dual (>= 2 administradores con person_id distinto) habilitar es ERR-ADM15-SOLO-NOT-AVAILABLE', async () => {
    const m = await load();
    expect(codeOf(() => m.transitionSolo(BLOCKED, { ...okEnable, dual: true }))).toBe('ERR-ADM15-SOLO-NOT-AVAILABLE');
  });

  it('[EDGE-015-054][TRI-F-16] el raíz sin person_id propio no puede habilitar (NOT-AVAILABLE, indicador «falta tu person_id»)', async () => {
    const m = await load();
    expect(codeOf(() => m.transitionSolo(BLOCKED, { ...okEnable, rootPersonId: null }))).toBe('ERR-ADM15-SOLO-NOT-AVAILABLE');
  });

  it('[REQ-ADM15-004] si el raíz es parte del conflicto o el mapeo es indeterminable: NOT-AVAILABLE', async () => {
    const m = await load();
    expect(codeOf(() => m.transitionSolo(BLOCKED, { ...okEnable, rootIsParty: true }))).toBe('ERR-ADM15-SOLO-NOT-AVAILABLE');
    expect(codeOf(() => m.transitionSolo(BLOCKED, { ...okEnable, partyMappingKnown: false }))).toBe('ERR-ADM15-SOLO-NOT-AVAILABLE');
  });

  it('[TRI-F-13] solo CHIP_APPROPRIATION en UNDER_REVIEW es elegible; otra disputa, tipo o estado: el mismo NOT-AVAILABLE', async () => {
    const m = await load();
    expect(codeOf(() => m.transitionSolo(BLOCKED, { ...okEnable, eligibleDispute: false }))).toBe('ERR-ADM15-SOLO-NOT-AVAILABLE');
  });

  it('[EDGE-015-030][TRI-F-11] el tope es 2: con enableCount = 2 la tercera habilitación es ERR-ADM15-SOLO-LIMIT, también tras cancelar o DUAL_LOST', async () => {
    const m = await load();
    expect(codeOf(() => m.transitionSolo({ ...BLOCKED, enableCount: 2 }, okEnable))).toBe('ERR-ADM15-SOLO-LIMIT');
    const afterCancel = m.transitionSolo(m.transitionSolo(BLOCKED, okEnable), { type: 'CANCEL_SOLO' });
    const second = m.transitionSolo(afterCancel, okEnable);
    expect(second.enableCount).toBe(2);
    expect(codeOf(() => m.transitionSolo(m.transitionSolo(second, { type: 'CANCEL_SOLO' }), okEnable))).toBe('ERR-ADM15-SOLO-LIMIT');
  });
});

describe('T2073 STATE-ADMSOLO15-001: ventana de 120 h y ejecución (TRI-F-10, TRI-F-12, TRI-F-14, RD-10)', () => {
  it('[TRI-F-10] derivación: SOLO_ENABLED hasta 119 h 59 min 59 s 999 ms y SOLO_EXECUTABLE desde las 120 h exactas', async () => {
    const m = await load();
    const edge = addHours(T0, 120);
    expect(m.deriveSoloState(enabled(), addMs(edge, -1), false)).toBe('SOLO_ENABLED');
    expect(m.deriveSoloState(enabled(), edge, false)).toBe('SOLO_EXECUTABLE');
    expect(m.deriveSoloState(enabled(), addHours(T0, 400), false)).toBe('SOLO_EXECUTABLE');
  });

  it('[TRI-F-10] a 119 h 59 min 59 s: ERR-ADM15-SOLO-WINDOW-OPEN y nada cambia; a 120 h exactas ejecuta', async () => {
    const m = await load();
    const early = { ...okExecute, now: addMs(addHours(T0, 120), -1_000) };
    expect(codeOf(() => m.transitionSolo(enabled(), early))).toBe('ERR-ADM15-SOLO-WINDOW-OPEN');
    const done = m.transitionSolo(enabled(), { ...okExecute, now: addHours(T0, 120) });
    expect(done.state).toBe('EXECUTED');
  });

  it('[INV-ADM15-005][TRI-F-09] ejecutar aplica EXACTAMENTE el desenlace sellado: un outcome en el evento se ignora o se rechaza, nunca se aplica', async () => {
    const m = await load();
    const now = addHours(T0, 121);
    const done = m.transitionSolo(enabled({ outcome: 'ADD_CO_OWNER' }), { ...okExecute, now });
    expect(done.outcome).toBe('ADD_CO_OWNER');
    const hijack = codeOf(() => m.transitionSolo(enabled({ outcome: 'ADD_CO_OWNER' }), { ...okExecute, now, outcome: 'REJECT' }));
    expect(['OK', 'ERR-SCHEMA-VALIDATION-FAILED']).toContain(hijack);
    if (hijack === 'OK') expect(m.transitionSolo(enabled({ outcome: 'ADD_CO_OWNER' }), { ...okExecute, now, outcome: 'REJECT' }).outcome).toBe('ADD_CO_OWNER');
  });

  it('[RD-10] SOLO EXECUTE_SOLO fija resolved_at (al instante de ejecución); la fecha de la ventana y el conteo no cambian', async () => {
    const m = await load();
    const now = addHours(T0, 130);
    const done = m.transitionSolo(enabled(), { ...okExecute, now });
    expect(done.resolvedAt).toBe(now);
    expect(done.executesAfter).toBe(addHours(T0, 120));
    expect(done.enableCount).toBe(1);
  });

  it('[TRI-F-12] ejecutar una disputa ya ejecutada, cancelada, MOOT, bloqueada o sustituida por dual: ERR-ADM15-SOLO-NOT-AVAILABLE sin segundo efecto', async () => {
    const m = await load();
    const now = addHours(T0, 130);
    for (const state of ['EXECUTED', 'CANCELLED', 'MOOT', 'BLOCKED', 'SUPERSEDED_BY_DUAL'] as const) {
      expect(codeOf(() => m.transitionSolo({ ...enabled(), state }, { ...okExecute, now })), state).toBe('ERR-ADM15-SOLO-NOT-AVAILABLE');
    }
  });

  it('[TRI-F-14][REQ-ADM15-004] al ejecutar se REVALIDA: dual = true, raíz ya parte (el person_id cambió en 120 h) o mapeo indeterminable -> NOT-AVAILABLE sin efecto parcial', async () => {
    const m = await load();
    const now = addHours(T0, 130);
    const before = enabled();
    for (const patch of [{ dual: true }, { rootIsParty: true }, { partyMappingKnown: false }]) {
      expect(codeOf(() => m.transitionSolo(before, { ...okExecute, now, ...patch })), JSON.stringify(patch)).toBe('ERR-ADM15-SOLO-NOT-AVAILABLE');
    }
    expect(before).toEqual(enabled());
  });

  it('[TRI-F-14][EDGE-015-032] si el target ya no es el sujeto o las solicitudes selladas dejaron de estar vigentes: MOOT, sin aplicar el desenlace', async () => {
    const m = await load();
    const now = addHours(T0, 130);
    for (const patch of [{ targetStillSubject: false }, { requestsStillValid: false }]) {
      const out = m.transitionSolo(enabled(), { ...okExecute, now, ...patch });
      expect(out.state, JSON.stringify(patch)).toBe('MOOT');
      expect(out.resolvedAt).toBe(null);
    }
    expect(m.transitionSolo(enabled(), { type: 'TARGET_LEFT_OR_TRIGGER_LOST' }).state).toBe('MOOT');
  });

  it('[TRI-F-10] cambiar la configuración después de habilitar no mueve la ventana sellada (executesAfter es dato persistido, no derivado del parámetro)', async () => {
    const m = await load();
    const sealed = enabled({ executesAfter: addHours(T0, 120) });
    expect(m.deriveSoloState(sealed, addHours(T0, 119), false)).toBe('SOLO_ENABLED');
    expect(m.soloExecutesAfter(T0)).toBe(addHours(T0, 120));
  });
});

describe('T2073 STATE-ADMSOLO15-001: cancelar, dual y vuelta (RD-10, EDGE-015-029, EDGE-015-030, EDGE-015-052)', () => {
  it('[H-12][RD-10] CANCEL_SOLO desde SOLO_ENABLED y SOLO_EXECUTABLE vuelve a BLOCKED, CONSERVA el conteo, limpia la habilitación y NO fija resolved_at', async () => {
    const m = await load();
    for (const state of ['SOLO_ENABLED', 'SOLO_EXECUTABLE'] as const) {
      const out = m.transitionSolo({ ...enabled(), state }, { type: 'CANCEL_SOLO' });
      expect(out, state).toEqual({ state: 'BLOCKED', outcome: null, enabledAt: null, executesAfter: null, enableCount: 1, resolvedAt: null });
    }
  });

  it('[EDGE-015-030] cancelar sin habilitación vigente es NOT-AVAILABLE', async () => {
    const m = await load();
    for (const state of ['BLOCKED', 'EXECUTED', 'MOOT'] as const) expect(codeOf(() => m.transitionSolo({ ...BLOCKED, state }, { type: 'CANCEL_SOLO' })), state).toBe('ERR-ADM15-SOLO-NOT-AVAILABLE');
  });

  it('[EDGE-015-028][RD-10] SECOND_ADMIN_ACTIVE desde BLOCKED, SOLO_ENABLED o SOLO_EXECUTABLE pasa a SUPERSEDED_BY_DUAL sin fijar resolved_at', async () => {
    const m = await load();
    for (const from of [BLOCKED, enabled(), { ...enabled(), state: 'SOLO_EXECUTABLE' as const }]) {
      const out = m.transitionSolo(from, { type: 'SECOND_ADMIN_ACTIVE' });
      expect(out.state).toBe('SUPERSEDED_BY_DUAL');
      expect(out.resolvedAt).toBe(null);
      expect(out.enableCount).toBe(from.enableCount);
    }
  });

  it('[EDGE-015-029][EDGE-015-052] DUAL_LOST: SUPERSEDED_BY_DUAL vuelve a BLOCKED conservando el conteo (tope total por disputa); la oscilación no reabre habilitaciones', async () => {
    const m = await load();
    const superseded = m.transitionSolo(enabled({ enableCount: 2 }), { type: 'SECOND_ADMIN_ACTIVE' });
    const back = m.transitionSolo(superseded, { type: 'DUAL_LOST' });
    expect(back).toEqual({ state: 'BLOCKED', outcome: null, enabledAt: null, executesAfter: null, enableCount: 2, resolvedAt: null });
    expect(codeOf(() => m.transitionSolo(back, okEnable))).toBe('ERR-ADM15-SOLO-LIMIT');
  });

  it('[EDGE-015-036] un estado terminal (EXECUTED, MOOT) no admite más eventos', async () => {
    const m = await load();
    for (const state of ['EXECUTED', 'MOOT'] as const) {
      for (const event of [{ type: 'CANCEL_SOLO' }, { type: 'SECOND_ADMIN_ACTIVE' }, okEnable]) expect(codeOf(() => m.transitionSolo({ ...enabled(), state }, event)), `${state} ${String(event.type)}`).toBe('ERR-ADM15-SOLO-NOT-AVAILABLE');
    }
  });
});
