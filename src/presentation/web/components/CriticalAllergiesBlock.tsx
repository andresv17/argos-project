/**
 * Bloque «Alergias críticas» de la ficha del Tipi (Feature 014, Bloque D, `[GH:#94]`, acta Sati §5): lista de lectura para todo rol que ve la ficha y, para titulares y ADMIN de hogar,
 * un `details` cerrado «Editar alergias críticas» con el editor existente (sin QR: la ficha de emergencia sigue solo en «Mis mascotas»). Las alergias son texto de React (nunca HTML).
 * La frase de lista vacía es la segunda mitad literal de `publicNoAllergies` (revisada por `/maggie m-6`). El servidor sigue siendo la autoridad (403/404 uniforme).
 *
 * @implements REQ-CON14-005, INV-CON14-001, REQ-QR12-002
 */
import { CriticalAllergiesEditor } from './EmergencyAllergies.tsx';
import { EMERGENCY_UI } from '../emergency-texts.ts';
import { RING } from './RegistroPanel.tsx';

export const NO_ALLERGIES_TEXT = 'No hay alergias críticas registradas en esta ficha. Esto no significa que la mascota no tenga alergias.';

export function CriticalAllergiesBlock({ petId, allergies, canEdit, onSaved }: {
  readonly petId: string;
  /** `undefined` = el servidor no entregó el campo: sin lista; si se puede editar, el editor queda deshabilitado (nunca borra lo que no pudo leer). */
  readonly allergies: readonly string[] | undefined;
  readonly canEdit: boolean;
  readonly onSaved?: () => void;
}): JSX.Element | null {
  if (allergies === undefined && !canEdit) return null;
  return (
    <section aria-labelledby="allergies-title" className="grid min-w-0 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 id="allergies-title" className="text-lg font-semibold">
        {EMERGENCY_UI.allergiesTitle}
      </h3>
      {allergies === undefined ? null : allergies.length === 0 ? (
        <p className="max-w-prose text-sm text-slate-800">{NO_ALLERGIES_TEXT}</p>
      ) : (
        <ul className="grid list-disc gap-1 pl-5 text-sm text-slate-900">
          {allergies.map((item) => (
            <li key={item} className="break-words">
              {item}
            </li>
          ))}
        </ul>
      )}
      {canEdit ? (
        <details>
          <summary className={`inline-flex min-h-11 cursor-pointer items-center rounded-full px-2 text-sm font-semibold text-slate-900 underline ${RING}`}>Editar alergias críticas</summary>
          <div className="mt-2">
            <CriticalAllergiesEditor petId={petId} initial={allergies} headingLevel={3} embedded {...(onSaved === undefined ? {} : { onSaved })} />
          </div>
        </details>
      ) : null}
    </section>
  );
}
