/**
 * T778 [US5] el contrato del resumen como entrada de Fase 5 (REQ-SUM-006; SC-005-033): versionado, de esquema cerrado, sin datos de contacto, sin cambios en `package.json`
 * y compilando con Ajv 2020 junto a los esquemas anteriores. No se integra ningún proveedor de IA en 005 (cualquier envío a terceros es Nivel 2 y requiere `/rama`).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import { buildClinicalSummary, CLINICAL_SUMMARY_VERSION } from '../../../src/domain/summary/clinical-summary.ts';
import { ARGOS, canonicalState } from '../../fixtures/application-harness.ts';
import { upgradePet, upgradeRecords } from '../../fixtures/storage-upgrade.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
/**
 * SHA-256 de `package.json` y `package-lock.json` tal como estaban en el último commit de la feature 004 (44c83e0), fijados a mano (NFR-005-004).
 * El contrato «sin SDK de IA ni dependencia nueva en 005» es el estado de 004. No se usa git en tiempo de ejecución porque el checkout de CI es superficial
 * (fetch-depth 1) y 44c83e0 no existe allí. Cualquier cambio legítimo de dependencias debe actualizar estos hashes de forma consciente y autorizada.
 * Se obtuvieron con `git show 44c83e0:<archivo> | shasum -a 256`.
 */
const PINNED_SHA256 = {
  // T805 (N2-08, Neo): único cambio autorizado de package.json tras 44c83e0, el script test:gate (compile y trazabilidad 006). El hash anterior era ca9158d5...; dependencias y lock siguen intactos (lo demuestra el hash del lock y t805-test-gate-006.spec.ts).
  // 015 T2092 (Q15-14 = A, firmado por Neo): único cambio de package.json en 015, `version` 1.0.0 -> 0.15.0 (REQ-PUB15-001); dependencias y lock intactos (el hash del lock no cambia). Hash anterior: d239eba5...
  // 016 T2285 (Neo): único cambio de package.json en 016, version 0.15.0 -> 0.16.0 (hash anterior a59c9bf8...); dependencias y lock intactos.
  // 017 T2390 (Neo): único cambio de package.json en 017, version 0.16.0 -> 0.17.0 (hash anterior 0470aaa0...); dependencias y lock intactos.
  // 018 cierre (Neo): único cambio de package.json en 018, version 0.17.0 -> 0.18.0 (hash anterior 7887d687...); dependencias y lock intactos.
  // 019 cierre (Q19-05, T2683): único cambio de package.json en 019, version 0.18.0 -> 0.19.0 (hash anterior 1d86b0b5...); dependencias y lock intactos.
  // 020 cierre (Q20-05, T2853, Neo): único cambio de package.json en 020, version 1.0.0 -> 1.1.0 (hash anterior d239eba5...); dependencias y lock intactos.
  // 021 cierre (Q21-10, T3000, REQ-VER21-002): único cambio de package.json en 021, version 1.1.0 -> 1.2.0 (hash anterior b3af01c3...); dependencias y lock intactos.
  // 022 T3281 (control de build del aviso, orden de Neo 2026-12-07; commit 222c05b): único cambio de package.json en 022, scripts `verify:notice` (nuevo) y `build` (prefijo `npm run verify:notice &&`); version, dependencias y lock intactos (hash anterior 8791154d...).
  // 022 cierre (orden de Neo 2026-12-09): único cambio de package.json en cierre 022, version 1.2.0 -> 1.3.0 (hash anterior 0ab6ef27...); dependencias y lock intactos.
  // 023 cierre (T3794, orden de Neo 2026-12-13): único cambio de package.json en cierre 023, version 1.3.0 -> 1.4.0 (hash anterior 9eda78fb...); dependencias y lock intactos.
  // 024 cierre (T4203, orden de Neo 2026-12-14): único cambio de package.json en cierre 024, version 1.4.0 -> 1.5.0 (hash anterior d1944734...); dependencias y lock intactos.
  'package.json': '11fe8aec8ae4bfee239ce50d8153ac62f8716f226ca94b63d4eb4e4795d57c39',
  'package-lock.json': 'cb1c84443f10107c56e0486b3084aba191a0d95fcbe490a95779c1232038ef25',
} as const;
const SCHEMA_FILE = join(ROOT, 'specs/005-album-archivos-clinicos/contracts/schemas/clinical-summary.schema.json');
const schema = JSON.parse(readFileSync(SCHEMA_FILE, 'utf8')) as Record<string, unknown>;

/** Recorre el esquema y devuelve cada nodo de tipo `object` con su ruta. */
function objectNodes(node: unknown, path: string, out: Array<{ path: string; node: Record<string, unknown> }> = []): Array<{ path: string; node: Record<string, unknown> }> {
  if (Array.isArray(node)) node.forEach((child, i) => objectNodes(child, `${path}[${i}]`, out));
  else if (node !== null && typeof node === 'object') {
    const record = node as Record<string, unknown>;
    if (record['type'] === 'object') out.push({ path, node: record });
    for (const [key, child] of Object.entries(record)) objectNodes(child, `${path}/${key}`, out);
  }
  return out;
}

/** Nombres de propiedad de todo el esquema. */
function propertyNames(node: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(node)) node.forEach((child) => propertyNames(child, out));
  else if (node !== null && typeof node === 'object') {
    const record = node as Record<string, unknown>;
    const props = record['properties'];
    if (props !== null && typeof props === 'object') Object.keys(props).forEach((k) => out.add(k));
    Object.values(record).forEach((child) => propertyNames(child, out));
  }
  return out;
}

describe('T778 contrato del resumen versionado y cerrado (REQ-SUM-006, SC-005-033)', () => {
  it('[REQ-SUM-006][SC-005-033] la versión del esquema, la constante del dominio y el campo summaryVersion del resumen construido coinciden', () => {
    const state = canonicalState();
    const records = upgradeRecords(state.records);
    const pet = upgradePet(ARGOS);
    const collections = {
      weights: records.weights.filter((r) => r.petId === pet.id),
      bodyMeasurements: records.bodyMeasurements.filter((r) => r.petId === pet.id),
      vaccinations: records.vaccinations.filter((r) => r.petId === pet.id),
      dewormings: records.dewormings.filter((r) => r.petId === pet.id),
      medicalVisits: records.medicalVisits.filter((r) => r.petId === pet.id),
      customParameters: records.customParameters.filter((r) => r.petId === pet.id),
    };
    const summary = buildClinicalSummary('PET', [{ pet, records: collections, files: [] }], '2026-11-18T12:00:00.000Z', { includeMicrochip: false, includeClinicalFiles: false });
    // 007/T1026: la enmienda MINOR 1.1.0 del esquema es aditiva y el formato del documento (`summaryVersion`) sigue en 1.0.0; el MAJOR del contrato coincide con el del documento.
    const contractVersion = (schema['x-sdd-metadata'] as { version: string }).version;
    expect(contractVersion.split('.')[0]).toBe(CLINICAL_SUMMARY_VERSION.split('.')[0]);
    // Detector de deriva MINOR (restaura la igualdad exacta de 6e7f0a3): cada version del documento tiene UNA version de contrato esperada. Una enmienda MINOR nueva del
    // contrato de 005 sin actualizar esta tabla (junto con su cableado) rompe la prueba; subir `summaryVersion` sin entrada tambien.
    const CONTRACT_VERSION_OF_DOCUMENT: Readonly<Record<string, string>> = { '1.0.0': '1.2.0' }; // 012/T1692 (ENM-005-E): MINOR 1.2.0 aditiva (SummaryScope +PETS); el documento sigue en summaryVersion 1.0.0
    expect(CONTRACT_VERSION_OF_DOCUMENT[CLINICAL_SUMMARY_VERSION], 'deriva MINOR: el contrato de 005 cambio de version sin actualizar la tabla documento-contrato').toBe(contractVersion);
    expect(((schema['$defs'] as Record<string, { properties: { summaryVersion: { const: string } } }>)['ClinicalSummary'] ?? { properties: { summaryVersion: { const: '' } } }).properties.summaryVersion.const).toBe(CLINICAL_SUMMARY_VERSION);
    expect(summary.summaryVersion).toBe(CLINICAL_SUMMARY_VERSION);
    expect(CLINICAL_SUMMARY_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('[REQ-SUM-006][SC-005-033] todo objeto del esquema es cerrado (additionalProperties false): un campo nuevo no entra sin una versión nueva', () => {
    const open = objectNodes(schema, '#').filter(({ node }) => node['additionalProperties'] !== false).map(({ path }) => path);
    expect(open).toEqual([]);
  });

  it('[REQ-SUM-006][SC-005-033] el esquema no tiene datos de contacto ni identidad de usuario (correo, teléfono, dirección, usuario, hogar, nombres de archivo ni claves)', () => {
    const forbidden = /^(email|e-?mail|correo|phone|telefono|teléfono|mobile|celular|address|direccion|dirección|username|userId|ownerUserId|householdId|originalName|objectKey|storageKey|avatar|photo|contact.*)$/i;
    expect([...propertyNames(schema)].filter((name) => forbidden.test(name))).toEqual([]);
  });

  it('[REQ-SUM-006][SC-005-033] no hay dependencia nueva: package.json es idéntico al de la feature 004 y no se integra ningún proveedor de IA', () => {
    const pkg = readFileSync(join(ROOT, 'package.json'), 'utf8');
    expect(pkg).not.toMatch(/openai|@anthropic-ai|@google\/generative-ai|@google-cloud\/vertexai|langchain|cohere|mistral/i);
    for (const [file, expected] of Object.entries(PINNED_SHA256)) {
      const actual = createHash('sha256').update(readFileSync(join(ROOT, file))).digest('hex');
      expect({ file, sha256: actual }).toEqual({ file, sha256: expected });
    }
  });

  it('[REQ-SUM-006][SC-005-033] los cuatro esquemas de la 005 compilan con Ajv 2020 estricto junto a los de la 004 y sus $ref externos resuelven', () => {
    const ajv = new Ajv2020({ strict: true, strictTypes: true, allowUnionTypes: true, allErrors: true, multipleOfPrecision: 10 });
    addFormats(ajv);
    for (const keyword of ['x-sdd-metadata', 'x-sdd-status', 'x-sdd-error', '$anchor']) ajv.addKeyword(keyword);
    const loaded = new Set<string>();
    for (const feature of ['002', '003', '004', '005']) {
      const dir = readdirSync(join(ROOT, 'specs')).find((d) => d.startsWith(`${feature}-`));
      const schemasDir = dir === undefined ? '' : join(ROOT, 'specs', dir, 'contracts/schemas');
      if (!existsSync(schemasDir)) continue;
      for (const file of readdirSync(schemasDir).filter((f) => f.endsWith('.schema.json')).sort()) {
        const doc = JSON.parse(readFileSync(join(schemasDir, file), 'utf8')) as { $id: string };
        if (loaded.has(doc.$id)) continue;
        loaded.add(doc.$id);
        ajv.addSchema(doc, doc.$id);
      }
    }
    for (const file of ['clinical-summary', 'share-link', 'album', 'platform-parameter']) {
      const id = `https://argos.local/contracts/schemas/${file}.schema.json`;
      expect(loaded.has(id), id).toBe(true);
      expect(typeof ajv.getSchema(id), id).toBe('function');
    }
  });
});
