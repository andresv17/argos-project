/**
 * T3083 (REQ-CIC21-001, REQ-CIC21-002, DD-21-11): umbral de cobertura.
 * Constitución §5 (95 %) se mantiene en local. Dispensa soberana de Neo (Nivel 2, T3081): 92 % en GitHub Actions
 * (GITHUB_ACTIONS === 'true') para evitar falsos negativos por diferencias de entorno. La constitución no se edita.
 */
export function coverageThresholds(env: Record<string, string | undefined>): { lines: number; branches: number } {
  const ci = env['GITHUB_ACTIONS'] === 'true';
  return ci ? { lines: 92, branches: 92 } : { lines: 95, branches: 95 };
}
