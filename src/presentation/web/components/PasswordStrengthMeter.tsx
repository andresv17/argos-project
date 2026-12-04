/**
 * Medidor de fortaleza de la contraseña (021, T3076; REQ-REG21-004, INV-021-006). Región `aria-live="polite"` con el nivel en texto (no solo color) y la lista de requisitos con su estado
 * escrito («Falta: …»). Recibe el valor solo para evaluarlo en el render: no lo guarda, no lo envía, no lo registra y no lo pinta.
 *
 * @implements REQ-REG21-004, INV-021-006
 */
import { PASSWORD_LEVEL_TEXT, PASSWORD_RULE_LABEL, passwordStrength, type PasswordRuleId } from '../password-strength.ts';

const RULES: readonly PasswordRuleId[] = ['length', 'upper', 'digit', 'symbol'];
const BARS: Readonly<Record<string, number>> = { EMPTY: 0, WEAK: 1, FAIR: 3, STRONG: 4 };
const BAR_COLOR: Readonly<Record<string, string>> = { WEAK: 'bg-danger', FAIR: 'bg-amber-600', STRONG: 'bg-forest' };

export function PasswordStrengthMeter({ id, value }: { readonly id: string; readonly value: string }): JSX.Element {
  const { met, level } = passwordStrength(value);
  const filled = BARS[level] ?? 0;
  return (
    <div id={`${id}-strength`} className="grid gap-2 text-sm text-text-primary">
      <div aria-hidden="true" className="flex gap-1">
        {RULES.map((rule, index) => (
          <span key={rule} className={`h-1.5 flex-1 rounded-full ${index < filled ? (BAR_COLOR[level] ?? 'bg-slate-300') : 'bg-slate-200'}`} />
        ))}
      </div>
      <p aria-live="polite" role="status" className="font-semibold">
        {PASSWORD_LEVEL_TEXT[level]}
      </p>
      <ul className="grid gap-0.5 text-slate-800">
        {RULES.map((rule) => (
          <li key={rule}>{met[rule] ? `Listo: ${PASSWORD_RULE_LABEL[rule]}` : `Falta: ${PASSWORD_RULE_LABEL[rule]}`}</li>
        ))}
      </ul>
    </div>
  );
}
