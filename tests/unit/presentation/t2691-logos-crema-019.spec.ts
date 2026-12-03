/**
 * T2691 (019, cierre): los logos y simbolos `*-crema.svg` de `public/brand/` no llevan el rectangulo de fondo `#1F3D36` sobre la barra `#121623`.
 *
 * @implements REQ-BRA19-002
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DIR = 'public/brand';

describe('T2691 logos crema sin fondo [REQ-BRA19-002]', () => {
  it('[REQ-BRA19-002] ningun *-crema.svg incluye <rect fill="#1F3D36"> y existe al menos el logo horizontal', () => {
    const cremas = readdirSync(DIR).filter((f) => /-crema\.svg$/.test(f));
    expect(cremas).toContain('tipi-logo-horizontal-crema.svg');
    const bad = cremas.filter((f) => /<rect[^>]*fill="#1F3D36"/i.test(readFileSync(`${DIR}/${f}`, 'utf8')));
    expect(bad).toEqual([]);
  });
});
