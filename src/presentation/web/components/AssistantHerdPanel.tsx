/**
 * Panel «Asistente de la Manada» junto a «Escena» (022, T3279; REQ-IAD22-013, REQ-IAD22-014): selector NATIVO de UNA mascota (solo con lectura clínica) y el mismo chat de T3270 (`AssistantChat`,
 * `scope="HERD"`), que reinicia los turnos al cambiar de mascota y reutiliza `POST /api/pets/{petId}/assistant` sin contrato nuevo. Interruptor, cuota y consentimiento son los de la ficha (por
 * usuario). Ni la selección ni el texto se persisten.
 *
 * @implements REQ-IAD22-013, REQ-IAD22-014, REQ-IAD22-005, INV-022-004, INV-022-005, NFR-022-005
 */
import { useMemo, useState } from 'react';
import type { AssistantApi } from '../assistant-api.ts';
import { INITIAL_HERD, eligibleHerdPets, herdAfterGone, herdAfterSelect, type HerdState } from '../assistant-herd.ts';
import { AssistantChat } from './AssistantChat.tsx';

export function AssistantHerdPanel({ idPrefix, pets, headingLevel = 4, api }: {
  readonly idPrefix: string;
  /** Mascotas de la Manada tal como las entrega `GET /households/{id}/pets` (la fila declara los campos que usa). */
  readonly pets: ReadonlyArray<{ readonly profile: { readonly id: string; readonly name: string }; readonly myRole: string | undefined }>;
  readonly headingLevel?: 3 | 4;
  readonly api?: AssistantApi;
}): JSX.Element {
  const [state, setState] = useState<HerdState>(INITIAL_HERD);
  const [goneIds, setGoneIds] = useState<ReadonlySet<string>>(new Set());
  const rows = useMemo(() => pets.map((p) => ({ id: p.profile.id, name: p.profile.name, myRole: p.myRole })), [pets]);
  const eligible = useMemo(() => eligibleHerdPets(rows, goneIds), [rows, goneIds]);
  const selected = eligible.find((p) => p.id === state.selectedId) ?? null;
  return (
    <AssistantChat
      idPrefix={idPrefix}
      scope="HERD"
      headingLevel={headingLevel}
      pet={selected}
      noEligible={eligible.length === 0}
      emptyLog={state.announce}
      herd={{ pets: eligible, selectedId: selected?.id ?? '', goneName: state.goneName, onSelect: (id) => setState((s) => herdAfterSelect(s, eligible, id)) }}
      onPetGone={(petId) => {
        const gone = eligible.find((p) => p.id === petId);
        setGoneIds((ids) => new Set([...ids, petId]));
        setState(herdAfterGone(gone?.name ?? 'la mascota'));
      }}
      {...(api === undefined ? {} : { api })}
    />
  );
}
