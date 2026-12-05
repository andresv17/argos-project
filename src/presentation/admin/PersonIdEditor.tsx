/**
 * Bloque «Identificador de persona» de cada administrador en `#perfiles` (feature 015, Bloque F, T2078, REQ-ADM15-002; 021, #139, decisión de Neo 2026-12-04). Solo lo monta la persona
 * administradora raíz y es de SOLO LECTURA: el identificador lo genera el sistema al crear la cuenta de administrador (`person_id` por defecto, CSPRNG de dominio), así que el portal ya no
 * ofrece generar, asignar ni cambiarlo a mano. Si la cuenta tiene identificador se muestra su máscara (INV-ADM15-006: el valor completo nunca vuelve a salir); si no (cuenta anterior), «Sin asignar».
 *
 * @implements REQ-ADM15-002, INV-ADM15-006
 */
import { AdminInfoTip } from './AdminInfoTip.tsx';
import type { PersonView } from './governance-api.ts';
import { PERSON_ID_HEADING, PERSON_ID_TIP, personStatusText } from './governance-view.ts';

export interface PersonIdViewProps {
  readonly idSuffix: string;
  readonly person: PersonView | null;
}

/** Vista pura (sin efectos) del identificador de una persona administradora: encabezado con su ayuda y el estado enmascarado. */
export function PersonIdView({ idSuffix, person }: PersonIdViewProps): JSX.Element {
  return (
    <div data-testid="person-id-block" className="mt-3 rounded-2xl border border-slate-300 bg-admin-cream p-4">
      <dl className="grid gap-1 text-sm text-text-primary">
        <dt className="flex items-center gap-3 font-semibold">
          {PERSON_ID_HEADING}
          <AdminInfoTip id={`pid-tip-${idSuffix}`} label={PERSON_ID_HEADING}>
            {PERSON_ID_TIP}
          </AdminInfoTip>
        </dt>
        <dd data-testid="person-id-status">{personStatusText(person)}</dd>
      </dl>
    </div>
  );
}

export function PersonIdBlock({ delegateId, person }: { readonly delegateId: string; readonly person: PersonView | null }): JSX.Element {
  return <PersonIdView idSuffix={delegateId} person={person} />;
}
