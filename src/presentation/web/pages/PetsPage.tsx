/**
 * Pantalla principal: selector de contexto, filtro, tarjetas y ficha de la mascota activa. Todos los datos
 * llegan de la API; la página solo orquesta peticiones y estado de pantalla.
 *
 * @implements REQ-UI-001, REQ-UI-002, REQ-UI-007, REQ-PET-004, REQ-CLI5-001, REQ-MAS19-001, REQ-MAS19-003, REQ-UXM20-002, EDGE-022-001, REQ-PUL22-003
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { locatePetContext, parsePetParam, PET_PARAM } from '../pet-deep-link.ts';
import { useDebouncedValue } from '../use-debounced-value.ts';
import { ContextSelector, PET_PANEL_ID } from '../components/ContextSelector.tsx';
import { FormError } from '../components/Field.tsx';
import { DeletePetDialog, PetDashboard, type ActiveTab } from '../components/PetDashboard.tsx';
import { activeTabToUrl, qrTabPolicy, tabButtonId, urlToActiveTab } from '../pet-sections.ts';
import { petAllowance, useUrlTabState } from '../use-url-tab-state.ts';
import { reloadAtTop } from '../reload-at-top.ts';
import { PetCardList, PetFilter, shouldShowSelectPrompt } from '../components/PetCards.tsx';
import { PetsRailAddButton, nextModeOnAddToggle } from '../components/PetsRailAddButton.tsx';
import { PetTransferPanel } from '../components/TransferOwnership.tsx';
import { PetForm, type PetFormBody } from '../components/PetForm.tsx';
import { AvatarEditor } from '../components/AvatarFramer.tsx';
import { PetReferenceNote } from '../components/HouseholdPhoto.tsx';
import { AssistantChat } from '../components/AssistantChat.tsx';
import { ClinicalFilesPanel } from '../components/ClinicalFilesPanel.tsx';
import { OwnersPanel, OwnershipInbox } from '../components/CoOwners.tsx';
import { createCoOwnershipApi, type OwnershipView } from '../co-ownership-api.ts';
import { eligibleSharePets, loadCoOwnedPetIds } from '../share-eligible-pets.ts';
import { createChipApi } from '../chip-api.ts';
import { createMediaApi } from '../media-api.ts';
import { createPetWithPhoto, photoUploadFailedNotice } from '../pet-photo-create.ts';
import { ChipRegisteredDialog, MyChipRequests } from '../components/ChipRegisteredDialog.tsx';
import { activeOwnerCount, hasMultipleActiveOwners } from '../co-ownership-gating.ts';
import { CarePanel } from '../components/CarePanel.tsx';
import { ShareLinksPanel } from '../components/ShareLinks.tsx';
import { createEmergencyApi } from '../emergency-api.ts';
import { EmergencyCardPanel } from '../components/EmergencyCard.tsx';
import { PetCardDownload } from '../components/PetCardDownload.tsx';
import { FinderContactsPanel } from '../components/FinderContactsPanel.tsx';
import { QrPublicPhotoNotice, ShareMultiPetNotice } from '../components/PetQrNotices.tsx';
import { ConsultBanner } from '../components/ConsultBanner.tsx';
import { consultPolicy } from '../consult-policy.ts';
import { CriticalAllergiesEditor } from '../components/EmergencyAllergies.tsx';
import { CriticalAllergiesBlock } from '../components/CriticalAllergiesBlock.tsx';
import { PhotoAlbum } from '../components/PhotoAlbum.tsx';
import { ApiProblem, CSRF_PARAMS, RECORD_CONFLICT_CODE, catalogProblem, isMicrochipRegistered, isPetVersionConflict, problemMessage, unwrap } from '../api.ts';
import { addRecord, deleteRecord, updateRecord, type RecordModule } from '../records.ts';
import type { FormBody } from '../validation.ts';
import { useSession } from '../session.tsx';
import {
  contextOptions,
  petsTabOptions,
  tipiSelectorOptions,
  TIPIS_TAB_ID,
  MINE_CONTEXT_ID,
  type ContextOption,
  type PetCardView,
  type PetDashboardView,
  type PetFilterValue,
  avatarFocusOf,
  avatarVersionOf,
  canSeeAlerts,
  type HouseholdView,
  type Schemas,
  ownedPetCards,
} from '../view-model.ts';
import { StatusBubble } from '../components/StatusBubble.tsx';
import { ListSkeleton, SlowLoadNotice } from '../components/LoadingStates.tsx';
import { sessionCache, swrRead } from '../swr-cache.ts';
import { canReadPetLocation } from '../pet-tips.ts';
import { HOUSEHOLD_PHRASE as HP } from '../terms.ts';

type Mode = 'VIEW' | 'CREATE' | 'EDIT' | 'DELETE' | 'TRANSFER';

const messageOf = (error: unknown): string => problemMessage(error instanceof ApiProblem ? error.problem : catalogProblem('ERR-INTERNAL-UNEXPECTED'));

export function PetsPage(): JSX.Element {
  const { api, user } = useSession();
  const [households, setHouseholds] = useState<HouseholdView[]>([]);
  const [householdsLoaded, setHouseholdsLoaded] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const [finderScrollSignal, setFinderScrollSignal] = useState<string | null>(() => (location.hash === '#contactos-qr' ? location.key : null));
  useEffect(() => {
    if (location.hash === '#contactos-qr') setFinderScrollSignal(location.key);
  }, [location.hash, location.key]);
  const [options, setOptions] = useState<ContextOption[]>(contextOptions([]));
  const [contextId, setContextId] = useState(MINE_CONTEXT_ID);
  const [q, setQ] = useState('');
  const [species, setSpecies] = useState<PetFilterValue | ''>('');
  const searchText = useDebouncedValue(q);
  const [cards, setCards] = useState<PetCardView[]>([]);
  // 021 (T3024, REQ-PER21-004): hasta la primera respuesta de las tarjetas se muestra el esqueleto (no el vacío); con datos en memoria (SWR) no hay espera.
  const [cardsLoaded, setCardsLoaded] = useState(false);
  const [coOwnedPetIds, setCoOwnedPetIds] = useState<ReadonlySet<string>>(new Set());
  const [activePetId, setActivePetId] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<PetDashboardView | null>(null);
  const [mode, setMode] = useState<Mode>('VIEW');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // 022 (#154, EDGE-022-001): aviso de Advertencia ligado a la mascota recien creada cuya foto no se guardo; solo se ve en su ficha.
  const [photoWarning, setPhotoWarning] = useState<{ readonly petId: string; readonly text: string } | null>(null);
  // H-K1: número de propietarios ACTIVE de la mascota abierta (solo se consulta al propietario); `null` mientras se desconoce.
  const [ownerInfo, setOwnerInfo] = useState<{ readonly petId: string; readonly count: number } | null>(null);
  const cardsRequest = useRef(0);
  const dashboardRequest = useRef(0);

  useEffect(() => {
    unwrap(api.GET('/households'))
      .then((loaded) => {
        setHouseholds(loaded);
        setOptions(contextOptions(loaded));
        setHouseholdsLoaded(true);
      })
      .catch((e: unknown) => {
        setError(messageOf(e));
        setHouseholdsLoaded(true);
      });
  }, [api]);

  // 021 (T3024, REQ-PER21-001, DD-21-06): las lecturas de tarjetas y ficha pasan por la caché SWR en memoria (clave usuario + ruta). `fresh` (mutaciones y recargas explícitas) invalida y relee sin pintar datos viejos.
  const userId = user?.id ?? null;
  const invalidatePets = useCallback((): void => {
    if (userId !== null) sessionCache.invalidate(userId);
  }, [userId]);
  // 021 (T3026, REQ-PER21-003): `options` cambia de identidad al llegar `/households`; leerlo por ref evita relanzar `GET /pets` (lectura duplicada) cuando el contexto elegido no cambió.
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const loadCards = useCallback(async (fresh = false): Promise<void> => {
    const ticket = ++cardsRequest.current;
    const context = optionsRef.current.find((o) => o.id === contextId)?.context ?? { kind: 'MINE' as const };
    const query: { q?: string; filter?: PetFilterValue } = {};
    if (searchText.trim() !== '') query.q = searchText.trim();
    if (species !== '') query.filter = species;
    if (fresh) invalidatePets();
    const search = new URLSearchParams(query as Record<string, string>).toString();
    const resource = context.kind === 'MINE' ? `/pets?${search}` : `/households/${context.householdId}/pets?${search}`;
    const result = await swrRead<PetCardView[]>({
      cache: sessionCache,
      userId,
      resource,
      fetcher: async () => {
        const next: PetCardView[] =
          context.kind === 'MINE'
            ? ownedPetCards(await unwrap(api.GET('/pets', { params: { query } })))
            : (await unwrap(api.GET('/households/{householdId}/pets', { params: { path: { householdId: context.householdId }, query } }))).pets;
        return next;
      },
      onData: (next) => {
        if (ticket !== cardsRequest.current) return;
        setCards(next);
        setCardsLoaded(true);
        setActivePetId((current) => (current !== null && next.some((c) => c.profile.id === current) ? current : (next[0]?.profile.id ?? null)));
      },
    });
    if (!result.ok && ticket === cardsRequest.current) {
      setError(messageOf(result.error));
      setCardsLoaded(true);
    }
  }, [api, contextId, searchText, species, userId, invalidatePets]);

  const loadDashboard = useCallback(async (fresh = false): Promise<void> => {
    const ticket = ++dashboardRequest.current;
    if (activePetId === null) {
      setDashboard(null);
      return;
    }
    if (fresh) invalidatePets();
    const result = await swrRead<PetDashboardView>({
      cache: sessionCache,
      userId,
      resource: `/pets/${activePetId}/dashboard`,
      fetcher: () => unwrap(api.GET('/pets/{petId}/dashboard', { params: { path: { petId: activePetId } } })),
      onData: (view) => {
        if (ticket === dashboardRequest.current) setDashboard(view);
      },
    });
    if (!result.ok && ticket === dashboardRequest.current) setError(messageOf(result.error));
  }, [api, activePetId, userId, invalidatePets]);

  useEffect(() => {
    void loadCards();
  }, [loadCards]);
  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);
  // 020 (T2753, REQ-QRF20-004): el titular conoce si el QR de emergencia está encendido para la insignia del hero; el resto de roles (y el contexto Tipi) lee «Perfil activo». Un fallo no rompe la ficha.
  const emergencyClient = useMemo(() => createEmergencyApi(), []);
  // 023 (M-1): SVG del QR recién emitido (solo en memoria, mientras el panel lo muestra); lo entrega `EmergencyCardPanel` por `onIssued`.
  const [issuedQr, setIssuedQr] = useState<{ readonly petId: string; readonly qrSvg: string } | null>(null);
  const [emergencyOn, setEmergencyOn] = useState<{ readonly petId: string; readonly on: boolean; readonly deactivated: boolean } | null>(null);
  const emergencyPetId = dashboard !== null && dashboard.myRole === 'OWNER' && contextId === MINE_CONTEXT_ID ? dashboard.profile.id : null;
  const loadEmergencyStatus = useCallback(async (): Promise<void> => {
    if (emergencyPetId === null) {
      setEmergencyOn(null);
      return;
    }
    try {
      const status = await emergencyClient.getStatus(emergencyPetId);
      setEmergencyOn({ petId: emergencyPetId, on: status.status === 'ON', deactivated: status.status === 'OFF' && status.statusReason !== null });
    } catch {
      setEmergencyOn(null);
    }
  }, [emergencyClient, emergencyPetId]);
  useEffect(() => {
    void loadEmergencyStatus();
  }, [loadEmergencyStatus]);
  // MEDIA-1 (annex §4, §5.3): en el contexto de un hogar, las mascotas que co-poseo como ACTIVE también entran en el selector del subconjunto.
  useEffect(() => {
    if (user === null || contextId === MINE_CONTEXT_ID) {
      setCoOwnedPetIds(new Set());
      return;
    }
    let alive = true;
    const mineIds = new Set(cards.filter((c) => c.profile.ownerUserId === user.id).map((c) => c.profile.id));
    void loadCoOwnedPetIds(createCoOwnershipApi(), user.id, cards.map((c) => c.profile.id), mineIds).then((ids) => {
      if (alive) setCoOwnedPetIds(ids);
    });
    return () => {
      alive = false;
    };
  }, [cards, contextId, user]);

  // H-K1: la ficha del propietario consulta cuántos propietarios ACTIVE hay para decidir si ofrece Eliminar/Transferir; si falla, conserva el comportamiento previo (el servidor rechaza con 409).
  useEffect(() => {
    if (dashboard === null || dashboard.myRole !== 'OWNER') return;
    let cancelled = false;
    const petId = dashboard.profile.id;
    createCoOwnershipApi()
      .getOwnership(petId)
      .then((view) => {
        if (!cancelled) setOwnerInfo({ petId, count: activeOwnerCount(view) });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [dashboard]);

  // 019 (feedback de Neo): la ubicación del héroe son los Tipis donde está la mascota (`GET /pets/{petId}/assignments` + nombres de `GET /households`); sin Tipi asignado se muestra «Sin Tipi asignado»; si la consulta falla, no se muestra la etiqueta.
  const [petTipis, setPetTipis] = useState<{ readonly petId: string; readonly names: string | null } | null>(null);
  const dashboardPetId = dashboard?.profile.id ?? null;
  // 021 (T3061, DD-21-02, EDGE-021-021): la ubicación/Tipi se pide y se pinta para cualquier rol con acceso a la ficha (decisión de Neo, #148 punto 4); los nombres salen de los Tipis de los que el usuario es miembro.
  const canReadLocation = canReadPetLocation(dashboard?.permissions);
  useEffect(() => {
    if (dashboardPetId === null || !householdsLoaded || !canReadLocation) return;
    let alive = true;
    unwrap(api.GET('/pets/{petId}/assignments', { params: { path: { petId: dashboardPetId } } }))
      .then((assignments) => {
        const assigned = new Set(assignments.map((a) => a.householdId));
        if (alive) setPetTipis({ petId: dashboardPetId, names: households.filter((h) => assigned.has(h.household.id)).map((h) => h.household.name).join(', ') });
      })
      .catch(() => {
        if (alive) setPetTipis({ petId: dashboardPetId, names: null });
      });
    return () => {
      alive = false;
    };
  }, [api, dashboardPetId, households, householdsLoaded, canReadLocation]);

  const refreshAll = async (): Promise<void> => {
    invalidatePets();
    await loadCards(true);
    await loadDashboard(true);
  };

  // 014, Bloque D (`[GH:#94]`): «Gestionar en Mis mascotas» conserva la mascota activa, cambia al contexto MINE y mueve el foco al título de la ficha (WCAG 2.4.3).
  const focusPetTitle = useRef<string | null>(null);
  useEffect(() => {
    if (focusPetTitle.current === null || contextId !== MINE_CONTEXT_ID || dashboard === null || dashboard.profile.id !== focusPetTitle.current) return;
    focusPetTitle.current = null;
    document.getElementById('pet-title')?.focus();
  }, [contextId, dashboard]);
  const manageInMine = (petId: string, petName: string): void => {
    focusPetTitle.current = petId;
    urlTab.reset();
    setContextId(MINE_CONTEXT_ID);
    setMode('VIEW');
    setError(null);
    setNotice(`Ficha de ${petName} en Mis mascotas.`);
  };

  // 016, Bloque F (REQ-NOT16-009 «Regla ?pet=», `[GH:#87]`): `/?pet=<uuid>` abre la ficha de esa mascota. Solo UUID v4 en minúsculas (si no, se ignora); se busca en «Mis mascotas» y luego en cada hogar, se fija el
  // contexto y la mascota activa, el foco va al título de la ficha (WCAG 2.4.3) y el parámetro se retira con `replace` para que «Atrás» y recargar no reabran la ficha. Sin acceso: aviso neutro y la lista.
  const petParam = parsePetParam(searchParams.get(PET_PARAM));
  const [deepLinkFocus, setDeepLinkFocus] = useState<string | null>(null);
  const deepLinkHandled = useRef<string | null>(null);
  useEffect(() => {
    if (petParam === null) {
      deepLinkHandled.current = null;
      return;
    }
    if (!householdsLoaded || deepLinkHandled.current === petParam) return;
    deepLinkHandled.current = petParam;
    const dropParam = (): void => {
      const next = new URLSearchParams(searchParams);
      next.delete(PET_PARAM);
      setSearchParams(next, { replace: true });
    };
    void locatePetContext(petParam, options, async (context) =>
      context.kind === 'MINE' ? ownedPetCards(await unwrap(api.GET('/pets', { params: { query: {} } }))) : (await unwrap(api.GET('/households/{householdId}/pets', { params: { path: { householdId: context.householdId }, query: {} } }))).pets,
    ).then((foundContextId) => {
      dropParam();
      if (foundContextId === null) {
        setFinderScrollSignal(null);
        urlTab.reset(); // acta sati §5: una ficha ajena descarta también tab/sub
        setNotice('Ya no tienes acceso a esa mascota.');
        return;
      }
      setDeepLinkFocus(petParam);
      setContextId(foundContextId);
      setActivePetId(petParam);
      setMode('VIEW');
      setError(null);
      setNotice(null);
    });
  }, [petParam, householdsLoaded, options, api, searchParams, setSearchParams]);
  useEffect(() => {
    if (deepLinkFocus === null || dashboard === null || dashboard.profile.id !== deepLinkFocus) return;
    setDeepLinkFocus(null);
    if (finderScrollSignal === null) document.getElementById('pet-title')?.focus();
  }, [dashboard, deepLinkFocus, finderScrollSignal]);

  const onSelectContext = (rawId: string): void => {
    let id = rawId;
    if (id === TIPIS_TAB_ID) {
      // 020 (F6): el botón de Tipis muestra la vista de mascotas de siempre con un selector de Tipi; si ya estás en un Tipi no cambia, y si no, entra al primero (propios primero).
      if (contextId !== MINE_CONTEXT_ID) {
        reloadAtTop(window.location.href); // HUM 024: clic en la pestaña activa = recarga (sin #fragmento, arriba del todo)
        return;
      }
      const first = tipiSelectorOptions(households)[0];
      if (first === undefined) return;
      id = first.id;
    }
    // HUM 024 (orden de Neo «b»): un clic en la pestaña de contexto en la que ya estás recarga la página (navegación al mismo URL), como una página web normal.
    if (id === contextId) {
      reloadAtTop(window.location.href);
      return;
    }
    urlTab.reset();
    setNotice(null); // T2712b (REQ-UXM20-002): el aviso «Ficha de X en Mis mascotas» tampoco sobrevive al cambio de contexto (vista de un Tipi)
    setContextId(id);
    setMode('VIEW');
    setError(null);
  };

  // 012 (T1636): el 409 «microchip registrado» no se muestra como error del formulario: abre el diálogo de tres salidas (corregir, co-propiedad, es mía). El chip se guarda solo para enviarlo.
  const chipApi = useMemo(() => createChipApi(), []);
  const [chipDialog, setChipDialog] = useState<string | null>(null);
  const askAboutChip = (body: PetFormBody): void => {
    const value = (body as Record<string, unknown>)['microchipId'];
    setChipDialog(typeof value === 'string' ? value : '');
  };

  // 022 (#154, AD-22-02): crear (POST /pets) y luego subir la foto retenida (PUT /pets/{id}/avatar). Si la subida falla la mascota ya existe: se avisa y el reintento es desde la ficha (EDGE-022-001).
  const mediaApi = useMemo(() => createMediaApi(), []);
  const createPet = async (body: PetFormBody, photo?: Blob): Promise<void> => {
    const created = await createPetWithPhoto({
      photo,
      putAvatar: (petId, blob) => mediaApi.putAvatar(petId, blob),
      create: () =>
        unwrap(api.POST('/pets', { params: CSRF_PARAMS, body: body as unknown as Schemas['CreatePetInput'] })).catch((e: unknown) => {
          if (!isMicrochipRegistered(e)) throw e;
          askAboutChip(body);
          return null;
        }),
    });
    if (created === null) return;
    const { pet, photoFailed } = created;
    setMode('VIEW');
    setContextId(MINE_CONTEXT_ID);
    setActivePetId(pet.id);
    urlTab.reset();
    setPhotoWarning(photoFailed ? { petId: pet.id, text: photoUploadFailedNotice(pet.name) } : null);
    await loadCards(true);
  };

  const editPet = async (body: PetFormBody): Promise<void> => {
    if (activePetId === null) return;
    // EDGE-007-009: la ficha viaja con la versión leída (`If-Match`); si otra persona la cambió, el servidor responde 412 «Esta ficha cambió, recarga».
    const version = dashboard?.profile.version ?? 1;
    try {
      await unwrap(api.PATCH('/pets/{petId}', { params: { header: { ...CSRF_PARAMS.header, 'If-Match': `"${version}"` }, path: { petId: activePetId } }, body: body as Schemas['UpdatePetInput'] }));
    } catch (e) {
      if (isMicrochipRegistered(e)) {
        askAboutChip(body);
        return;
      }
      // 412: la ficha cambió; se recarga y el formulario (con `key` por versión) vuelve a montarse con lo vigente, junto al mensaje fijo del catálogo.
      if (isPetVersionConflict(e)) {
        setError(messageOf(e));
        await refreshAll();
        return;
      }
      throw e;
    }
    setError(null);
    setMode('VIEW');
    await refreshAll();
  };

  const deletePet = async (): Promise<void> => {
    if (activePetId === null) return;
    try {
      await unwrap(api.DELETE('/pets/{petId}', { params: { ...CSRF_PARAMS, path: { petId: activePetId } } }));
      setMode('VIEW');
      setActivePetId(null);
      urlTab.reset();
        await loadCards(true);
    } catch (e) {
      setError(messageOf(e));
    }
  };

  const onAddRecord = async (module: RecordModule, body: FormBody): Promise<void> => {
    if (activePetId === null) return;
    await addRecord(api, module, activePetId, body);
    await refreshAll();
  };

  const onEditRecord = async (module: RecordModule, recordId: string, body: FormBody, revision: number): Promise<void> => {
    if (activePetId === null) return;
    try {
      await updateRecord(api, module, activePetId, recordId, body, revision);
    } catch (e) {
      // REQ-BOR-005: ante un 409 de revisión se recarga la ficha para que la persona vea lo que cambió y reintente con la revisión vigente.
      if (e instanceof ApiProblem && e.problem.code === RECORD_CONFLICT_CODE) await refreshAll();
      throw e;
    }
    await refreshAll();
  };

  const onDeleteRecord = async (module: RecordModule, recordId: string): Promise<void> => {
    if (activePetId === null) return;
    await deleteRecord(api, module, activePetId, recordId);
    await refreshAll();
  };

  const isMine = contextId === MINE_CONTEXT_ID;
  const filtered = q.trim() !== '' || species !== '';
  const emptyHint = filtered ? undefined : isMine ? 'Usa «Nueva mascota» para añadir la primera.' : `Quien sea dueño puede asignar mascotas ${HP.al} desde Editar.`;
  // «Compartir con veterinario» (REQ-VET-001, D5-19): el alcance hogar se ofrece solo si el contexto activo es un hogar donde soy propietario o ADMIN y poseo mascotas en él.
  // MEDIA-1 (annex §4, §5.3): elegibles = principales propias + co-poseídas ACTIVE (mismo criterio que el servidor).
  const sharePets = user === null ? [] : eligibleSharePets(cards, user.id, coOwnedPetIds);
  const ownedInContext = isMine || user === null ? 0 : sharePets.length;
  const shareHousehold = !isMine && ownedInContext > 0 && households.some((h) => h.household.id === contextId && h.myRole === 'ADMIN') ? { id: contextId, petCount: ownedInContext } : null;
  // 012 (T1696, D12-19): en el contexto de un hogar la ficha ofrece el MISMO selector de subconjunto que Hogares; en «Mis mascotas» no hay hogar ni selector (REQ-PET11-001).
  // 014, Bloque D: en el contexto de un hogar («Tipi») la ficha es de consulta; en «Mis mascotas» no cambia nada.
  const consult = !isMine && dashboard !== null && user !== null ? consultPolicy(dashboard, { context: 'HOUSEHOLD', viewerUserId: user.id }) : undefined;
  const contextLabel = options.find((o) => o.id === contextId)?.label ?? '';
  // 023 (T3673, REQ-CAR23-005; M-1): UN solo carné, en su pestaña «Carné» (`?tab=carne`, tras «QR»). Lo ven quienes ven la ficha con acceso (titular, copropietarios, administrador del Tipi y cuidador); el lector y el modo consulta no.
  // Con la tarjeta de emergencia recién emitida (activar o regenerar) el carné incluye el QR (QR-1); si no, sale sin QR y con la nota.
  const cardSlot =
    dashboard !== null && consult === undefined && dashboard.myRole !== 'READER' ? (
      <PetCardDownload profile={dashboard.profile} age={dashboard.computedAge} qrSvg={issuedQr !== null && issuedQr.petId === dashboard.profile.id ? issuedQr.qrSvg : null} qrCardOff={emergencyOn !== null && emergencyOn.petId === dashboard.profile.id && emergencyOn.deactivated} owner={user !== null && dashboard.owner.userId === user.id ? { name: user.displayName, phone: (user as { readonly phone?: string | null }).phone ?? null, email: user.email } : null} customParameters={dashboard.customParameters} />
    ) : undefined;
  // 017 (T2322, REQ-TAB17-001..003, AD-17-08): pestaña y subsección de la ficha en `?tab=`/`?sub=`. Hasta que el panel de ESTA mascota está cargado (se conocen los flags del rol) el estado es «pendiente»;
  // la edición del perfil no entra en la lista (solo oculta pestañas; la URL no se reescribe al editar). `?pet` sigue de un solo uso (D-1 = A).
  const owned = consult === undefined;
  const petAllow =
    dashboard !== null && dashboard.profile.id === activePetId
      ? petAllowance({
          showHistory: true,
          showAssistant: canSeeAlerts(dashboard.myRole), // 022 (T3270): misma regla que la ranura `assistantSlot`
          showAlbum: owned,
          showShare: owned && (dashboard.myRole === 'OWNER' || dashboard.myRole === 'ADMIN'),
          showQr: owned && qrTabPolicy(dashboard.myRole).showTab,
          showCard: cardSlot !== undefined,
          showOwners: owned && user !== null && dashboard.myRole === 'OWNER',
          showCare: owned && (dashboard.myRole === 'OWNER' || dashboard.myRole === 'CAREGIVER'),
          editing: false,
        })
      : null;
  const urlTab = useUrlTabState('pet', petAllow, (prev, next) => {
    // Atrás/Adelante: el foco pasa a la pestaña recién activa solo si cambió (WCAG 2.4.3); sin anuncio nuevo.
    if (prev.tab === next.tab && prev.sub === next.sub) return;
    document.getElementById(next.tab === 'registro' && prev.tab !== 'registro' ? 'section-tab-registro' : tabButtonId(next.tab, next.sub))?.focus();
  });
  const activeTab: ActiveTab = urlToActiveTab(urlTab.tab, urlTab.sub);
  // 024 (Resolución 6, REQ-NAV24-003): `#cuidados` y `#registros` (avisos de cuidado y de registros) hacen scroll exacto al título de su pestaña una vez cargada la ficha de ESA mascota; el scroll se repite solo si llega un aviso nuevo (location.key).
  const fichaAnchorDone = useRef<string | null>(null);
  useEffect(() => {
    const anchor = location.hash === '#cuidados' ? 'care' : location.hash === '#registros' ? 'registros' : null;
    if (anchor === null || dashboard === null || fichaAnchorDone.current === location.key) return;
    const target = document.getElementById(anchor === 'care' ? `care-title-${dashboard.profile.id}` : 'section-panel-registro');
    if (target === null) return;
    fichaAnchorDone.current = location.key;
    target.scrollIntoView?.({ block: 'start' });
  }, [dashboard, location.hash, location.key, urlTab.tab]);
  const onTabChange = (next: ActiveTab): void => {
    const target = activeTabToUrl(next);
    if (target.tab !== urlTab.tab || target.sub !== urlTab.sub) setNotice(null); // T2712 (REQ-UXM20-002): el aviso se limpia al cambiar de pestaña
    if (target.tab !== urlTab.tab) urlTab.selectTab(target.tab);
    if (target.sub !== null) urlTab.selectSub(target.sub);
  };
  // T2711 (REQ-UXM20-001): «+» alterna el alta; al cerrar, el foco vuelve al «+».
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const closeCreate = (): void => {
    setMode('VIEW');
    addButtonRef.current?.focus();
  };
  const onToggleCreate = (): void => {
    if (nextModeOnAddToggle<Mode>(mode, 'CREATE', 'VIEW') === 'VIEW') closeCreate();
    else setMode('CREATE');
  };
  const householdChoices = options.flatMap((o) => (o.context.kind === 'HOUSEHOLD' ? [{ id: o.context.householdId, name: o.label }] : []));
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <h1 className="sr-only">Mascotas</h1>
      <OwnershipInbox />
      <MyChipRequests api={chipApi} />
      <ContextSelector options={petsTabOptions(households)} activeId={isMine ? MINE_CONTEXT_ID : TIPIS_TAB_ID} onSelect={onSelectContext} />
      {!isMine && <ContextSelector label={`Tus ${HP.p}`} options={tipiSelectorOptions(households)} activeId={contextId} onSelect={onSelectContext} />}
      <div id={PET_PANEL_ID} role="tabpanel" aria-labelledby={`context-tab-${isMine ? MINE_CONTEXT_ID : contextId}`} className="grid min-w-0 grid-cols-1 gap-4">
        <PetFilter
          q={q}
          species={species}
          onChange={(nextQ, nextSpecies) => {
            setQ(nextQ);
            setSpecies(nextSpecies);
          }}
        />
        {/* 019 (T2623, REQ-MAS19-003, Q19-02 = 1): la imagen del hogar queda OCULTA en Mascotas (interruptor de presentación). Para reubicarla basta volver a montar aquí el componente
            de imagen del hogar con el mismo contrato; sus módulos no se tocan y Hogares la sigue mostrando (ver ui_blueprint.md V7). */}
        {cardsLoaded ? null : (
          <div className="grid min-w-0 gap-4">
            <SlowLoadNotice pending />
            <ListSkeleton />
          </div>
        )}
        <div className={cardsLoaded ? 'grid min-w-0 grid-cols-1 gap-6' : 'hidden'}>
          <section aria-label="Mascotas del contexto" className="flex min-w-0 items-center gap-3">
            <PetCardList
              cards={cards}
              activePetId={activePetId}
              {...(emptyHint === undefined ? {} : { emptyHint })}
              emptyHighlight={isMine && !filtered}
              onSelect={(id) => {
                if (id !== activePetId) {
                  urlTab.reset();
                  setNotice(null); // T2712 (REQ-UXM20-002): el aviso «Ficha de X en Mis mascotas» no sobrevive al cambio de mascota
                }
                setActivePetId(id);
                setMode('VIEW');
              }}
            />
            {isMine ? (
              // Draft 1 (019) + T2711 (020): único «Nueva mascota» del DOM; alterna abrir/cerrar el alta.
              <PetsRailAddButton buttonRef={addButtonRef} open={mode === 'CREATE'} onToggle={onToggleCreate} />
            ) : null}
          </section>
          <section aria-label="Ficha de la mascota" className="grid min-w-0 grid-cols-1 content-start gap-3">
            <FormError message={error} />
            {chipDialog === null ? null : (
              <ChipRegisteredDialog
                chip={chipDialog}
                api={chipApi}
                onCorrect={() => {
                  setChipDialog(null);
                  document.querySelector<HTMLInputElement>('input[name="microchipId"]')?.focus();
                }}
                onClose={() => setChipDialog(null)}
              />
            )}
            {notice === null ? null : (
              <StatusBubble variant="success">
                {notice}
              </StatusBubble>
            )}
            {photoWarning !== null && mode === 'VIEW' && dashboard?.profile.id === photoWarning.petId ? (
              <StatusBubble variant="warning">
                {photoWarning.text}
              </StatusBubble>
            ) : null}
            {mode === 'CREATE' ? (
              <PetForm profile={null} households={householdChoices} onSubmit={createPet} onCancel={closeCreate} />
            ) : dashboard === null ? (
              shouldShowSelectPrompt(cards.length) ? <p className="text-sm font-semibold text-slate-800">Selecciona una mascota para ver su ficha.</p> : null
            ) : (
              <>
              {consult === undefined ? null : (
                <ConsultBanner petName={dashboard.profile.name} contextLabel={contextLabel} manageLink={consult.manageLink} onManage={() => manageInMine(dashboard.profile.id, dashboard.profile.name)} />
              )}
              <PetDashboard
                key={`dashboard-${dashboard.profile.id}`}
                consult={consult}
                locationLabel={petTipis !== null && petTipis.petId === dashboard.profile.id && petTipis.names !== null ? (petTipis.names === '' ? `Sin ${HP.s} asignado` : petTipis.names) : ''}
                {...(consult === undefined || !canSeeAlerts(dashboard.myRole) // T2721 (INV-020-002): sin READ_ALERTS el servidor entrega [] y «No hay alergias críticas» sería falso consuelo: se oculta el bloque
                  ? {}
                  : {
                      allergiesSlot: (
                        <CriticalAllergiesBlock
                          key={`tipi-allergies-${dashboard.profile.id}`}
                          petId={dashboard.profile.id}
                          allergies={(dashboard.profile as { readonly criticalAllergies?: readonly string[] }).criticalAllergies}
                          canEdit={dashboard.myRole === 'OWNER' || dashboard.myRole === 'ADMIN'}
                          onSaved={() => void loadDashboard(true)}
                        />
                      ),
                    })}
                dashboard={dashboard}
                {...(cardSlot === undefined ? {} : { cardSlot })}
                emergencyCardOn={emergencyOn !== null && emergencyOn.petId === dashboard.profile.id && emergencyOn.on}
                activeTab={activeTab}
                onTabChange={onTabChange}
                onAddRecord={onAddRecord}
                onEditRecord={onEditRecord}
                onDeleteRecord={onDeleteRecord}
                onEdit={() => setMode('EDIT')}
                onDelete={() => setMode('DELETE')}
                multiOwner={dashboard.myRole === 'OWNER' && ownerInfo?.petId === dashboard.profile.id && hasMultipleActiveOwners(ownerInfo.count)}
                onTransfer={() => {
                  setNotice(null);
                  setMode('TRANSFER');
                }}
                {...(consult === undefined && mode === 'EDIT' && dashboard.permissions.editPetBasics
                  ? {
                      editSlot: (
                        <>
                          <PetForm
                            key={`edit-${dashboard.profile.id}-v${dashboard.profile.version ?? 1}`}
                            profile={dashboard.profile}
                            canAssign={dashboard.permissions.assignPetToHouseholds}
                            photoSlot={
                              <AvatarEditor
                                key={`avatar-${dashboard.profile.id}`}
                                petId={dashboard.profile.id}
                                petName={dashboard.profile.name}
                                avatarVersion={avatarVersionOf(dashboard.profile)}
                                avatarFocus={avatarFocusOf(dashboard.profile)}
                                onChanged={refreshAll}
                              />
                            }
                            onSubmit={editPet}
                            onCancel={() => setMode('VIEW')}
                          />
                          <PetReferenceNote hasAvatar={avatarVersionOf(dashboard.profile) !== null} />
                        </>
                      ),
                    }
                  : {})}
                mediaSlot={
                  <ClinicalFilesPanel
                    key={`media-${dashboard.profile.id}`}
                    petId={dashboard.profile.id}
                    petName={dashboard.profile.name}
                    canUpload={dashboard.permissions.writeHealthEvents && consult?.readOnlyRegistro !== true}
                    canDelete={dashboard.permissions.deleteHealthEvents && consult?.readOnlyRegistro !== true}
                  />
                }
                {...(canSeeAlerts(dashboard.myRole)
                  ? {
                      // 022 (T3270): «Asistente» junto a «Historial / archivos»; solo con lectura clínica (el READER no la tiene). Apagado, el panel se pinta en gris.
                      assistantSlot: <AssistantChat key={`assistant-${dashboard.profile.id}`} idPrefix={`asistente-${dashboard.profile.id}`} scope="PET" pet={{ id: dashboard.profile.id, name: dashboard.profile.name }} />,
                    }
                  : {})}
                albumSlot={
                  consult !== undefined ? undefined : (
                  <PhotoAlbum
                    key={`album-${dashboard.profile.id}`}
                    petId={dashboard.profile.id}
                    petName={dashboard.profile.name}
                    canUpload={dashboard.permissions.writeHealthEvents}
                    canDelete={dashboard.permissions.deleteHealthEvents}
                    embedded
                  />
                  )
                }
                {...(consult === undefined && (dashboard.myRole === 'OWNER' || dashboard.myRole === 'ADMIN')
                  ? {
                      shareSlot: (
                        <>
                          <ShareMultiPetNotice />
                          <ShareLinksPanel key={`share-${dashboard.profile.id}`} petId={dashboard.profile.id} petName={dashboard.profile.name} household={shareHousehold} householdPets={shareHousehold === null ? undefined : sharePets} canCreateLinks hideScopeChoice={shareHousehold === null} />
                        </>
                      ),
                    }
                  : {})}
                {...(consult === undefined && qrTabPolicy(dashboard.myRole).showTab
                  ? {
                      qrSlot: (
                        <>
                          {qrTabPolicy(dashboard.myRole).showCard && <QrPublicPhotoNotice />}
                          {qrTabPolicy(dashboard.myRole).showCard && <EmergencyCardPanel key={`qr-${dashboard.profile.id}`} petId={dashboard.profile.id} petName={dashboard.profile.name} onChanged={() => void loadEmergencyStatus()} hasPhone={typeof (user as { readonly phone?: string | null } | null)?.phone === 'string'} onIssued={(qrSvg) => setIssuedQr(qrSvg === null ? null : { petId: dashboard.profile.id, qrSvg })} />}
                          {/* 023 (T3656): contactos que dejo el lector del QR; solo titulares (OWNER). */}
                          {qrTabPolicy(dashboard.myRole).showCard && <FinderContactsPanel key={`finder-${dashboard.profile.id}`} petId={dashboard.profile.id} petName={dashboard.profile.name} scrollSignal={finderScrollSignal} />}
                          {/* 012, T1676 / 020 (Q-B4): las alergias críticas alimentan solo la ficha pública, así que se editan en la pestaña «QR» (OWNER y ADMIN). */}
                          {qrTabPolicy(dashboard.myRole).showAllergies && <CriticalAllergiesEditor key={`allergies-${dashboard.profile.id}`} petId={dashboard.profile.id} initial={(dashboard.profile as { readonly criticalAllergies?: readonly string[] }).criticalAllergies} />}
                        </>
                      ),
                    }
                  : {})}
                {...(consult === undefined && user !== null && dashboard.myRole === 'OWNER'
                  ? { ownersSlot: <OwnersPanel key={`owners-${dashboard.profile.id}`} petId={dashboard.profile.id} petName={dashboard.profile.name} currentUserId={user.id} onChanged={() => void refreshAll()} onOwnershipLoaded={(view: OwnershipView) => setOwnerInfo({ petId: dashboard.profile.id, count: activeOwnerCount(view) })} /> }
                  : {})}
                {...(consult === undefined && (dashboard.myRole === 'OWNER' || dashboard.myRole === 'CAREGIVER')
                  ? { careSlot: <CarePanel key={`care-${dashboard.profile.id}`} petId={dashboard.profile.id} petName={dashboard.profile.name} /> }
                  : {})}
                {...(consult === undefined && mode === 'TRANSFER' && dashboard.permissions.transferPetOwnership
                  ? {
                      transferSlot: (
                        <PetTransferPanel
                          key={`transfer-${dashboard.profile.id}`}
                          petId={dashboard.profile.id}
                          petName={dashboard.profile.name}
                          ownerUserId={dashboard.profile.ownerUserId}
                          onTransferred={async (text) => {
                            setMode('VIEW');
                            setNotice(text);
                            await refreshAll();
                          }}
                          onCancel={() => setMode('VIEW')}
                        />
                      ),
                    }
                  : {})}
                {...(consult === undefined && mode === 'DELETE' && dashboard.permissions.deletePet
                  ? { deleteSlot: <DeletePetDialog petName={dashboard.profile.name} onConfirm={() => void deletePet()} onCancel={() => setMode('VIEW')} /> }
                  : {})}
              />
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
