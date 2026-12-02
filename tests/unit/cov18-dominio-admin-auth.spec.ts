import { describe, expect, it } from 'vitest';
import { checkLastSuperAdmin, nextStatus } from '../../src/domain/admin/delegate-rules.ts';
import { isRootPartyToConflict } from '../../src/domain/admin/person-id.ts';
import { transitionSolo, type SoloSnapshot } from '../../src/domain/admin/solo-arbitration.ts';
import { canonicalJson } from '../../src/domain/audit/canonical-json.ts';
import { requireAdultDeclaration } from '../../src/domain/auth/adult-declaration.ts';

/**
 * Cobertura de ramas (Feature 018, Bloque C, T2581; REQ-COV18-001, REQ-COV18-003): cada prueba apunta a una rama concreta y comprueba un resultado observable.
 * @implements REQ-COV18-001, REQ-COV18-003
 */
const snap = (state: SoloSnapshot['state'], extra: Partial<SoloSnapshot> = {}): SoloSnapshot => ({ state, outcome: null, enabledAt: null, executesAfter: null, enableCount: 0, resolvedAt: null, ...extra });
const code = (fn: () => unknown): string => {
  try {
    fn();
  } catch (error) {
    return (error as { code: string }).code;
  }
  return 'OK';
};

describe('delegate-rules: transiciones sin destino', () => {
  const base = { providerSubject: null };
  it('CHANGE_ROLE y DISABLE sobre un delegado deshabilitado no tienen destino', () => {
    expect(nextStatus('CHANGE_ROLE', { status: 'DISABLED', ...base })).toBeNull();
    expect(nextStatus('DISABLE', { status: 'DISABLED', ...base })).toBeNull();
    expect(nextStatus('CHANGE_ROLE', { status: 'ACTIVE', ...base })).toBe('ACTIVE');
  });
  it('REINVITE de un deshabilitado sin ancla vuelve a INVITED; con ancla no procede', () => {
    expect(nextStatus('REINVITE', { status: 'DISABLED', providerSubject: null })).toBe('INVITED');
    expect(nextStatus('REINVITE', { status: 'DISABLED', providerSubject: 'sub' })).toBeNull();
  });
  it('la guarda del último SUPER_ADMIN pasa con un raíz o un activo restante y niega con ninguno', () => {
    expect(checkLastSuperAdmin(['raiz@x.test'], 0)).toEqual({ ok: true });
    expect(checkLastSuperAdmin([], 1)).toEqual({ ok: true });
    expect(checkLastSuperAdmin([], 0)).toEqual({ ok: false, code: 'ERR-ADM11-LAST-SUPER-ADMIN' });
  });
});

describe('person-id: raíz sin person_id', () => {
  it('sin person_id del raíz solo cuenta el identificador de usuario', () => {
    const parties = [{ userId: 'u-1', personId: 'AAAA' }];
    expect(isRootPartyToConflict({ rootUserId: 'u-9', rootPersonId: null, parties })).toBe(false);
    expect(isRootPartyToConflict({ rootUserId: 'u-1', rootPersonId: null, parties })).toBe(true);
  });
});

describe('solo-arbitration: ramas de error de la máquina de estados', () => {
  it('ENABLE_SOLO y EXECUTE_SOLO exigen `now` textual', () => {
    const enable = { type: 'ENABLE_SOLO', outcome: 'REJECT', eligibleDispute: true, rootPersonId: 'p', partyMappingKnown: true };
    expect(code(() => transitionSolo(snap('BLOCKED'), enable))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(code(() => transitionSolo(snap('SOLO_ENABLED'), { type: 'EXECUTE_SOLO', partyMappingKnown: true }))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
  });
  it('DUAL_LOST solo procede desde SUPERSEDED_BY_DUAL y vuelve a BLOCKED conservando el conteo', () => {
    expect(code(() => transitionSolo(snap('BLOCKED'), { type: 'DUAL_LOST' }))).toBe('ERR-ADM15-SOLO-NOT-AVAILABLE');
    const next = transitionSolo(snap('SUPERSEDED_BY_DUAL', { enableCount: 1 }), { type: 'DUAL_LOST' });
    expect(next.state).toBe('BLOCKED');
    expect(next.enableCount).toBe(1);
  });
  it('TARGET_LEFT_OR_TRIGGER_LOST rechaza un estado terminal y marca MOOT en uno vivo', () => {
    expect(code(() => transitionSolo(snap('EXECUTED'), { type: 'TARGET_LEFT_OR_TRIGGER_LOST' }))).toBe('ERR-ADM15-SOLO-NOT-AVAILABLE');
    expect(transitionSolo(snap('BLOCKED'), { type: 'TARGET_LEFT_OR_TRIGGER_LOST' }).state).toBe('MOOT');
  });
  it('un evento desconocido se rechaza como formato inválido', () => {
    expect(code(() => transitionSolo(snap('BLOCKED'), { type: 'NO_EXISTE' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
  });
});

describe('canonical-json: valores no serializables', () => {
  it('rechaza números no finitos y tipos no serializables', () => {
    expect(() => canonicalJson(Number.POSITIVE_INFINITY)).toThrow('número no finito');
    expect(() => canonicalJson(() => 1)).toThrow('tipo no serializable (function)');
  });
  it('un elemento undefined de un arreglo se serializa como null', () => {
    expect(canonicalJson([1, undefined, 'a'])).toBe('[1,null,"a"]');
  });
});

describe('adult-declaration: cuerpo que no es objeto', () => {
  it('un cuerpo no objeto pasa intacto al esquema siguiente', () => {
    expect(requireAdultDeclaration('texto')).toBe('texto');
    expect(requireAdultDeclaration(null)).toBeNull();
  });
});
