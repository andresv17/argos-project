/**
 * T3712 (Feature 023, Bloque J, [GH:#113]; REQ-NOV23-002, REQ-NOV23-004, REQ-NOV23-005, EDGE-023-012): `content/novedades.json` es la fuente de verdad en Git; su forma es valida, el orden es estricto de la
 * mas nueva a la mas antigua, el texto es para duenos (sin jerga ni menciones geograficas) y la version mas reciente coincide con `package.json`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NEWS_HEADLINE_MAX } from '../../../src/domain/email/news-template.ts';
import { compareVersions, formatCivilDateLong, hasNewMinorOrMajor, isSemver, slugToVersion, versionToSlug, visibleNovedades, type NovedadEntry } from '../../../src/domain/novedades/novedades.ts';
import { LATEST_NOVEDAD_VERSION, NOVEDADES } from '../../../src/domain/novedades/novedades-content.ts';

const ROOT = process.cwd();
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string };
const FILE = JSON.parse(readFileSync(join(ROOT, 'content/novedades.json'), 'utf8')) as NovedadEntry[];
/** Jerga y referencias geograficas vetadas en el texto para duenos (REQ-NOV23-004; decision de Neo). */
const DENIED = /\b(API|JWT|endpoint|migraci[oó]n|migraciones|token|tokens|contrato|backend|frontend|PostgreSQL|SQLite|Cloud Run|deploy|commit|webhook|HMAC|RFC|SemVer|Colombia|Bogot[aá]|Medell[ií]n|Cali)\b/i;

const textsOf = (entry: NovedadEntry): string[] => [entry.headline, entry.summary, ...entry.sections.flatMap((s) => [s.heading, ...s.items])];

describe('T3712 content/novedades.json: fuente y forma (REQ-NOV23-002)', () => {
  it('REQ-NOV23-002: el modulo lee el mismo archivo de la raiz (sin tabla ni copia) y trae al menos una entrada', () => {
    expect(NOVEDADES).toEqual(FILE);
    expect(NOVEDADES.length).toBeGreaterThanOrEqual(1);
  });
  it('cada entrada tiene version SemVer, fecha civil valida, titular <= 120, resumen y secciones con items', () => {
    for (const entry of FILE) {
      expect(Object.keys(entry).sort(), entry.version).toEqual(['date', 'headline', 'sections', 'summary', 'version']);
      expect(isSemver(entry.version), entry.version).toBe(true);
      expect(formatCivilDateLong(entry.date), entry.version).toMatch(/^\d{1,2} de [a-z]+ de \d{4}$/);
      expect(entry.headline.trim().length, entry.version).toBeGreaterThan(0);
      expect(entry.headline.length, entry.version).toBeLessThanOrEqual(NEWS_HEADLINE_MAX);
      expect(entry.summary.trim().length, entry.version).toBeGreaterThan(0);
      expect(entry.summary.length, entry.version).toBeLessThanOrEqual(400);
      expect(entry.sections.length, entry.version).toBeGreaterThanOrEqual(1);
      for (const section of entry.sections) {
        expect(Object.keys(section).sort()).toEqual(['heading', 'items']);
        expect(section.heading.trim().length).toBeGreaterThan(0);
        expect(section.items.length).toBeGreaterThanOrEqual(1);
        for (const item of section.items) expect(item.trim().length).toBeGreaterThan(0);
      }
    }
  });
  it('el orden es estricto de la mas nueva a la mas antigua, sin versiones repetidas y con fechas que no crecen hacia atras', () => {
    const versions = FILE.map((e) => e.version);
    expect(new Set(versions).size).toBe(versions.length);
    for (let i = 1; i < FILE.length; i += 1) {
      expect(compareVersions(FILE[i - 1]!.version, FILE[i]!.version), `${FILE[i - 1]!.version} > ${FILE[i]!.version}`).toBeGreaterThan(0);
      expect(FILE[i - 1]!.date >= FILE[i]!.date).toBe(true);
    }
  });
  it('el texto no es HTML ni Markdown (la pagina lo pinta como texto plano)', () => {
    for (const entry of FILE) for (const text of textsOf(entry)) expect(text).not.toMatch(/[<>`]|\*\*|\]\(|^#|\n/);
  });
});

describe('T3712 redaccion para duenos (REQ-NOV23-004)', () => {
  it('REQ-NOV23-004: ningun texto usa jerga tecnica ni menciona lugares', () => {
    for (const entry of FILE) for (const text of textsOf(entry)) expect(text, `${entry.version}: ${text}`).not.toMatch(DENIED);
  });
});

describe('T3712 alineacion con package.json (REQ-NOV23-005, EDGE-023-012)', () => {
  it('EDGE-023-012, REQ-NOV23-005: la version mas reciente del contenido es exactamente la version del producto', () => {
    expect(LATEST_NOVEDAD_VERSION).toBe(pkg.version);
    expect(FILE[0]!.version).toBe(pkg.version);
  });
});

describe('T3712 reglas puras de novedades', () => {
  it('el slug sustituye el punto por guion y vuelve; lo que no es version no resuelve', () => {
    expect(versionToSlug('1.4.0')).toBe('v1-4-0');
    expect(slugToVersion('v1-4-0')).toBe('1.4.0');
    expect(slugToVersion('v10-0-12')).toBe('10.0.12');
    for (const bad of ['1-4-0', 'v1.4.0', 'v1-4', 'v1-4-0-1', 'vx-y-z', '', 'v01-4-0', 'v1-4-0%2e']) expect(slugToVersion(bad), bad).toBeNull();
  });
  it('la fecha se escribe con el mes en letras y sin zona horaria', () => {
    expect(formatCivilDateLong('2026-12-18')).toBe('18 de diciembre de 2026');
    expect(formatCivilDateLong('2026-01-05')).toBe('5 de enero de 2026');
    expect(formatCivilDateLong('2026-13-01')).toBeNull();
    expect(formatCivilDateLong('18/12/2026')).toBeNull();
  });
  it('el tope muestra las 10 mas recientes', () => {
    const many = Array.from({ length: 14 }, (_, i) => ({ ...FILE[0]!, version: `1.${14 - i}.0` }));
    expect(visibleNovedades(many).map((e) => e.version)).toEqual(many.slice(0, 10).map((e) => e.version));
  });
  it('el indicador solo se enciende con una version MENOR o MAYOR nueva, nunca con un parche ni sin version vista', () => {
    expect(hasNewMinorOrMajor('1.4.0', '1.3.0')).toBe(true);
    expect(hasNewMinorOrMajor('2.0.0', '1.9.9')).toBe(true);
    expect(hasNewMinorOrMajor('1.3.1', '1.3.0')).toBe(false);
    expect(hasNewMinorOrMajor('1.3.0', '1.3.0')).toBe(false);
    expect(hasNewMinorOrMajor('1.3.0', '1.4.0')).toBe(false);
    expect(hasNewMinorOrMajor('1.4.0', null)).toBe(false);
    expect(hasNewMinorOrMajor('1.4.0', 'basura')).toBe(false);
    expect(hasNewMinorOrMajor(null, '1.3.0')).toBe(false);
  });
});
