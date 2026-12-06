/**
 * Fortaleza de contraseña en el cliente (021, T3076; REQ-REG21-004, INV-021-006, DD-21-05). Función pura que espeja los requisitos de composición de `domain/auth/password-policy.ts`
 * (10 a 128 caracteres Unicode, una mayúscula `Lu`, un dígito ASCII y un símbolo de los 32 ASCII); presentación no importa del dominio, por eso se replican las constantes y una prueba
 * las compara. Es una ayuda visual: el servidor sigue siendo la autoridad (también rechaza contraseñas muy comunes). Nada se guarda, se envía ni se registra.
 *
 * @implements REQ-REG21-004, INV-021-006
 */
export const PASSWORD_RULES = { minLength: 10, maxLength: 128, symbols: '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~' } as const;

export type PasswordRuleId = 'length' | 'upper' | 'digit' | 'symbol';
export type PasswordLevel = 'EMPTY' | 'WEAK' | 'FAIR' | 'STRONG';
export interface PasswordStrength {
  readonly met: Readonly<Record<PasswordRuleId, boolean>>;
  readonly level: PasswordLevel;
}

export function passwordStrength(password: string): PasswordStrength {
  const characters = Array.from(password);
  const met = {
    length: characters.length >= PASSWORD_RULES.minLength && characters.length <= PASSWORD_RULES.maxLength,
    upper: /\p{Lu}/u.test(password),
    digit: /[0-9]/.test(password),
    symbol: characters.some((character) => PASSWORD_RULES.symbols.includes(character)),
  };
  const count = Object.values(met).filter(Boolean).length;
  const level: PasswordLevel = password === '' ? 'EMPTY' : count === 4 ? 'STRONG' : count === 3 ? 'FAIR' : 'WEAK';
  return { met, level };
}

export const PASSWORD_RULE_LABEL: Readonly<Record<PasswordRuleId, string>> = {
  length: `${PASSWORD_RULES.minLength} a ${PASSWORD_RULES.maxLength} caracteres`,
  upper: 'mayúscula',
  digit: 'número',
  symbol: 'símbolo',
};

export const PASSWORD_LEVEL_TEXT: Readonly<Record<PasswordLevel, string>> = {
  EMPTY: 'Escribe tu contraseña para ver su seguridad.',
  WEAK: 'Seguridad de la contraseña: Débil',
  FAIR: 'Seguridad de la contraseña: Media',
  STRONG: 'Cumple los requisitos',
};
