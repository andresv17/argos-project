/**
 * Vista previa autenticada del resumen (S5b de `/sati`, T776, D5-15; REQ-SUM-004): el propietario o el ADMIN ve lo que verá el veterinario, con las casillas de la
 * pantalla «Compartir» (`includeMicrochip`, `includeClinicalFiles`). No crea ni muestra ningún token y no hay descarga de archivos desde aquí.
 *
 * @implements REQ-SUM-004, D5-15, SC-005-031, SC-005-045
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BackButton } from '../components/BackNav.tsx';
import { SharedSummaryDocument } from '../components/SharedSummary.tsx';
import { createShareApi, previewAvatarPath, ShareApiError, type ShareApi, type ShareRef, type SharedSummaryViewModel } from '../share-api.ts';
import { shareProblemMessage } from '../share-view.ts';
import { StatusBubble } from '../components/StatusBubble.tsx';

export function SummaryPreviewPage({ api }: { readonly api?: ShareApi }): JSX.Element {
  const { petId, householdId } = useParams();
  const [query] = useSearchParams();
  const navigate = useNavigate();
  const [view, setView] = useState<SharedSummaryViewModel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const includeMicrochip = query.get('includeMicrochip') === 'true';
  const includeClinicalFiles = query.get('includeClinicalFiles') === 'true';
  const includeDeceasedAt = query.get('includeDeceasedAt') === 'true';
  // 012 (T1696): la vista previa de un subconjunto lleva la lista candidata en la query repetida `petIds`.
  const petIds = query.getAll('petIds').join(',');

  useEffect(() => {
    const client = api ?? createShareApi();
    const ref: ShareRef = householdId === undefined ? { scope: 'PET', id: petId ?? '' } : petIds === '' ? { scope: 'HOUSEHOLD', id: householdId } : { scope: 'PETS', id: householdId, petIds: petIds.split(',') };
    client.preview(ref, { includeMicrochip, includeClinicalFiles, includeDeceasedAt }).then(setView, (e: unknown) => setError(shareProblemMessage(e instanceof ShareApiError ? e.code : 'ERR-INTERNAL-UNEXPECTED')));
  }, [api, petId, householdId, petIds, includeMicrochip, includeClinicalFiles, includeDeceasedAt]);

  return (
    <div className="mx-auto grid w-full min-w-0 max-w-4xl gap-3">
      <div className="print-hide">
        <BackButton onClick={() => navigate(-1)}>Volver</BackButton>
      </div>
      {error !== null ? (
        <StatusBubble variant="error">{error}</StatusBubble>
      ) : view === null ? (
        <p role="status" className="text-sm text-slate-800">
          Cargando…
        </p>
      ) : (
        <SharedSummaryDocument view={view} mode="PREVIEW" downloadHref={null} onPrint={() => window.print()} avatarHref={(i) => previewAvatarPath(view.petIds?.[i] ?? (householdId === undefined ? petId : undefined))} />
      )}
    </div>
  );
}
