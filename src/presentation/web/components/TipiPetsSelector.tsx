/**
 * Selector de mascotas propias para asignar a un Tipi (Feature 017, T2333; acta /sati T2330 §3): casillas nativas de 48 px, contador `role="status"` unico, tope de peticion 20 que deshabilita
 * las casillas sin marcar, y estados cargando / error / vacio sin controles muertos. Sin «Seleccionar todas». `pets` son las tarjetas de «Mis mascotas» YA filtradas (`ownedPetCards`) o `null` mientras cargan.
 *
 * @implements SC-017-005, REQ-MPT17-003, EDGE-017-002, INV-MPT17-001, NFR-017-004
 */
import { Link, useInRouterContext } from 'react-router-dom';
import { PETS_REQUEST_CAP, selectedCountText } from '../tipi-pets.ts';
import { SPECIES_LABEL, type PetCardView } from '../view-model.ts';
import { HOUSEHOLD_PHRASE as HP } from '../terms.ts';

const LINK_CLASS = 'inline-flex min-h-12 items-center font-semibold underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

export function TipiPetsSelector({ pets, failed, selected, onToggle, disabled = false, legend = 'Mascotas para asignar (opcional)', idPrefix = 'tipi-pets', tone }: {
  readonly pets: readonly PetCardView[] | null;
  readonly failed: boolean;
  readonly selected: readonly string[];
  readonly onToggle: (petId: string) => void;
  readonly disabled?: boolean;
  readonly legend?: string;
  readonly idPrefix?: string;
  /** Draft 3 (019, T2641): `dark` = sobre tarjeta forest (texto claro, chips `white/10`, marcada en lime). */
  readonly tone?: 'dark';
}): JSX.Element {
  const dark = tone === 'dark';
  const TEXT = dark ? 'text-white' : 'text-slate-800';
  const MUTED = dark ? 'text-white/70' : 'text-text-muted';
  const inRouter = useInRouterContext();
  const helpId = `${idPrefix}-help`;
  const countId = `${idPrefix}-count`;
  if (pets === null) {
    return failed ? (
      <p role="alert" className={`text-sm font-semibold ${dark ? 'text-red-200' : 'text-red-900'}`}>
        No pudimos cargar tus mascotas. Puedes crear {HP.la} igual y asignarlas después.
      </p>
    ) : (
      <p role="status" className={`text-sm ${TEXT}`}>
        Cargando tus mascotas…
      </p>
    );
  }
  if (pets.length === 0) {
    const labelId = `${idPrefix}-empty-legend`;
    return (
      <div role="group" aria-labelledby={labelId} className="grid gap-2">
        <p id={labelId} className={`text-sm font-medium ${TEXT}`}>
          {legend}
        </p>
        <p className={`text-sm ${TEXT}`}>Aún no tienes mascotas propias para asignar. Crea una en Mis mascotas y asígnala después desde {HP.esta}.</p>
        {inRouter ? (
          <Link to="/" className={`${LINK_CLASS} ${dark ? 'text-lime' : 'text-primary'}`}>
            Ir a Mis mascotas
          </Link>
        ) : (
          <a href="/" className={`${LINK_CLASS} ${dark ? 'text-lime' : 'text-primary'}`}>
            Ir a Mis mascotas
          </a>
        )}
      </div>
    );
  }
  const full = selected.length >= PETS_REQUEST_CAP;
  return (
    <fieldset disabled={disabled} aria-describedby={`${helpId} ${countId}`} className="grid min-w-0 grid-cols-1 gap-2 border-0 p-0">
      <legend className={`text-[10px] font-semibold tracking-widest ${dark ? 'text-white/70' : 'text-midnight/60'}`}>{legend}</legend>
      <p id={helpId} className={`text-sm ${MUTED}`}>
        Solo aparecen las mascotas de las que eres titular o co-propietario. Podrás asignar más después.
      </p>
      <ul aria-label="Mis mascotas disponibles" className="grid grid-cols-1 gap-1">
        {pets.map((pet) => {
          const id = pet.profile.id;
          const checked = selected.includes(id);
          return (
            <li key={id}>
              <label className={`flex min-h-12 w-full min-w-0 cursor-pointer items-center gap-3 rounded-2xl px-3 text-sm ${dark ? 'border border-white/10 bg-white/5 text-white' : 'px-1 text-slate-900'}`}>
                <input
                  type="checkbox"
                  name="petIds"
                  value={id}
                  checked={checked}
                  disabled={!checked && full}
                  onChange={() => onToggle(id)}
                  className={`h-6 w-6 shrink-0 ${dark ? 'appearance-none rounded-md border-2 border-white/30 bg-transparent checked:border-lime checked:bg-lime checked:bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 16 16%27%3E%3Cpath d=%27M3 8.5l3.2 3.2L13 4.8%27 fill=%27none%27 stroke=%27%23123524%27 stroke-width=%272.4%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27/%3E%3C/svg%3E")] checked:bg-center checked:bg-no-repeat' : 'accent-primary'} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2`}
                />
                <span className="min-w-0 break-words font-semibold">{pet.profile.name}</span>
                <span className={`min-w-0 break-words ${MUTED}`}>{SPECIES_LABEL[pet.profile.species]}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <p id={countId} role="status" className={`text-sm ${TEXT}`}>
        {selectedCountText(selected.length)}
      </p>
    </fieldset>
  );
}
