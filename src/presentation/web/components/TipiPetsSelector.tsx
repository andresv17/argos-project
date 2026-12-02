/**
 * Selector de mascotas propias para asignar a un Tipi (Feature 017, T2333; acta /sati T2330 §3): casillas nativas de 48 px, contador `role="status"` unico, tope de peticion 20 que deshabilita
 * las casillas sin marcar, y estados cargando / error / vacio sin controles muertos. Sin «Seleccionar todas». `pets` son las tarjetas de «Mis mascotas» YA filtradas (`ownedPetCards`) o `null` mientras cargan.
 *
 * @implements SC-017-005, REQ-MPT17-003, EDGE-017-002, INV-MPT17-001, NFR-017-004
 */
import { Link, useInRouterContext } from 'react-router-dom';
import { PETS_REQUEST_CAP, selectedCountText } from '../tipi-pets.ts';
import { SPECIES_LABEL, type PetCardView } from '../view-model.ts';

const LINK_CLASS = 'inline-flex min-h-12 items-center font-semibold text-primary underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

export function TipiPetsSelector({ pets, failed, selected, onToggle, disabled = false, legend = 'Mascotas para asignar (opcional)', idPrefix = 'tipi-pets' }: {
  readonly pets: readonly PetCardView[] | null;
  readonly failed: boolean;
  readonly selected: readonly string[];
  readonly onToggle: (petId: string) => void;
  readonly disabled?: boolean;
  readonly legend?: string;
  readonly idPrefix?: string;
}): JSX.Element {
  const inRouter = useInRouterContext();
  const helpId = `${idPrefix}-help`;
  const countId = `${idPrefix}-count`;
  if (pets === null) {
    return failed ? (
      <p role="alert" className="text-sm font-semibold text-red-900">
        No pudimos cargar tus mascotas. Puedes crear el Tipi igual y asignarlas después.
      </p>
    ) : (
      <p role="status" className="text-sm text-slate-800">
        Cargando tus mascotas…
      </p>
    );
  }
  if (pets.length === 0) {
    const labelId = `${idPrefix}-empty-legend`;
    return (
      <div role="group" aria-labelledby={labelId} className="grid gap-2">
        <p id={labelId} className="text-sm font-medium text-slate-800">
          {legend}
        </p>
        <p className="text-sm text-slate-800">Aún no tienes mascotas propias para asignar. Crea una en Mis mascotas y asígnala después desde este Tipi.</p>
        {inRouter ? (
          <Link to="/" className={LINK_CLASS}>
            Ir a Mis mascotas
          </Link>
        ) : (
          <a href="/" className={LINK_CLASS}>
            Ir a Mis mascotas
          </a>
        )}
      </div>
    );
  }
  const full = selected.length >= PETS_REQUEST_CAP;
  return (
    <fieldset disabled={disabled} aria-describedby={`${helpId} ${countId}`} className="grid min-w-0 grid-cols-1 gap-2 border-0 p-0">
      <legend className="text-sm font-medium text-slate-800">{legend}</legend>
      <p id={helpId} className="text-sm text-text-muted">
        Solo aparecen las mascotas de las que eres titular o co-propietario. Podrás asignar más después.
      </p>
      <ul aria-label="Mis mascotas disponibles" className="grid grid-cols-1 gap-1">
        {pets.map((pet) => {
          const id = pet.profile.id;
          const checked = selected.includes(id);
          return (
            <li key={id}>
              <label className="flex min-h-12 w-full min-w-0 cursor-pointer items-center gap-3 rounded-xl px-1 text-sm text-slate-900">
                <input
                  type="checkbox"
                  name="petIds"
                  value={id}
                  checked={checked}
                  disabled={!checked && full}
                  onChange={() => onToggle(id)}
                  className="h-6 w-6 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
                />
                <span className="min-w-0 break-words font-semibold">{pet.profile.name}</span>
                <span className="min-w-0 break-words text-text-muted">{SPECIES_LABEL[pet.profile.species]}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <p id={countId} role="status" className="text-sm text-slate-800">
        {selectedCountText(selected.length)}
      </p>
    </fieldset>
  );
}
