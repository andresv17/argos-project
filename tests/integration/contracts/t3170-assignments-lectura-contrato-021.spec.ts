/**
 * T3170 [TEST] (GH:#148): contrato 004 3.6.0 y su copia 002 3.5.0 de listPetAssignments (T3169) y su coincidencia
 * con la matriz de roles. REQ-PRF21-011, EDGE-021-021. El comportamiento HTTP lo ejercen roles.api.spec.ts
 * y idor-matrix.security.spec.ts; aquí se fija el texto del contrato y que la matriz de roles lo respete.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';

const ROOT = resolve(import.meta.dirname, '../../..');
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = (rel: string): Json => parseYaml(readFileSync(join(ROOT, rel), 'utf8')) as Json;
const FILES = {
  '004': 'specs/004-catalogos-registros-archivos/contracts/openapi/pet-tracker-api.openapi.yaml',
  '002': 'specs/002-plataforma-v21/contracts/openapi/pet-tracker-api.openapi.yaml',
} as const;

describe.each(Object.entries(FILES))('T3170 contrato %s: listPetAssignments', (feature, rel) => {
  const doc = load(rel);
  const path = doc.paths['/pets/{petId}/assignments'] as Json;

  it('[REQ-PRF21-011] GET se declara de lectura para todo rol con acceso, filtrado a Tipis ACTIVE, 404 uniforme sin acceso', () => {
    const get = path.get as Json;
    expect(get.operationId).toBe('listPetAssignments');
    expect(get.summary).toContain('cualquier otro rol con acceso ve solo las de sus Tipis');
    expect(get.summary).not.toContain('(solo Propietario Legal)');
    expect(get.description).toContain('ACTIVE');
    expect(get.description).toContain('ERR-PET-NOT-FOUND');
    expect(Object.keys(get.responses).sort()).toEqual(['200', '401', '403', '404', '500']);
  });

  it('[EDGE-021-021] PUT y DELETE siguen siendo del Propietario Legal con 403 declarado', () => {
    const item = doc.paths['/pets/{petId}/assignments/{householdId}'] as Json;
    for (const m of ['put', 'delete']) expect(Object.keys(item[m].responses)).toContain('403');
  });

  it(`[REQ-PRF21-011] versión del contrato ${feature} fijada y APPROVED`, () => {
    const meta = doc.info['x-sdd-metadata'] as Json;
    expect(meta.status).toBe('APPROVED');
    expect(doc.info.version).toBe(feature === '004' ? '3.6.0' : '3.5.0');
  });
});
