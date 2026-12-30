import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ClipboardList,
  Compass,
  FileText,
  GitCompare,
  GitFork,
  History,
  Lock,
  MapPin,
  Moon,
  NotebookPen,
  RefreshCw,
  Search,
  ShieldCheck,
  Sprout,
  Sun,
  X,
} from 'lucide-react';
import { ECO_SPOTS } from './data/ecoSpots';
import { BioAtlasLogo } from './components/common/BioAtlasLogo';
import {
  BioGlossaryModal,
  type BioGlossaryModalProps,
} from './components/common/BioGlossaryModal';
import { RecentSpeciesModal } from './components/common/RecentSpeciesModal';
import { MapExplorerView } from './components/map/MapExplorerView';
import { NotesView, type NotePrefill } from './components/notes/NotesView';
import { SpeciesGuideView } from './components/species/SpeciesGuideView';
import { TreeOfLifeView } from './components/tree/TreeOfLifeView';
import { SpeciesDetailModal } from './components/species/SpeciesDetailModal';
import { SpeciesCompareView } from './components/compare/SpeciesCompareView';
import { LiteratureView } from './components/literature/LiteratureView';
import { HostRelationsView } from './components/ecology/HostRelationsView';
import { FieldLogView } from './components/log/FieldLogView';
import { SourcesAndEthicsView } from './components/sources/SourcesAndEthicsView';
import {
  fetchRemoteAppVersion,
  isNewerVersion,
  reloadToVersion,
} from './services/appVersionCheck';
import {
  loadCustomSpots,
  saveCustomSpots,
} from './services/customSpotsStorage';
import {
  addSpeciesTag,
  loadSpeciesTagsMap,
  removeSpeciesTag,
  saveSpeciesTagsMap,
  toggleSpeciesTag,
} from './services/speciesTagsStorage';
import {
  clearSpeciesPhotoProgress,
  loadPhotoProgressMap,
  mergePersonalSpeciesBackup,
  savePhotoProgressMap,
  togglePhotoTrait,
} from './services/speciesPhotoProgressStorage';
import {
  clearOfficialChecklistCache,
  loadInsectsChecklist,
  loadJidfDragonflyIndex,
  resolveOfficialInsectForHostRow,
  setCuratedSpeciesIndex,
} from './services/officialChecklist';
import {
  createFieldTrip,
  loadActiveTripId,
  loadFieldTrips,
  removeTripSpeciesEntry,
  saveActiveTripId,
  saveFieldTrips,
  updateTripSpeciesEntry,
  upsertTripSpeciesEntry,
  type CreateFieldTripInput,
  type UpsertTripSpeciesInput,
} from './services/fieldTripStorage';
import {
  clearUnpinnedRecentSpecies,
  enrichRecentSpeciesMeta,
  loadRecentSpecies,
  recordRecentSpecies,
  removeRecentSpecies,
  saveRecentSpecies,
  togglePinRecentSpecies,
} from './services/recentSpeciesStorage';
import {
  clearTreeNavState,
} from './services/treeNavigationStorage';
import {
  clearActiveRegionCode,
  deleteCustomRegionBatch,
  getAvailableRegions,
  loadActiveRegionCode,
  loadCustomRegionBatches,
  saveActiveRegionCode,
  upsertCustomRegionBatch,
  type CustomGbifRegionBatch,
} from './services/regionRegistry';
import {
  lockVault,
  tryRestoreSavedVault,
  unlockVaultWithPassphrase,
} from './services/vaultCrypto';
import type {
  CuratedVaultBundle,
  EcoSpot,
  EcologyJumpRequest,
  FieldTrip,
  FieldTripSpeciesEntry,
  HostRelationRecord,
  JidfDragonflyIndexBundle,
  LiteratureJumpRequest,
  OfficialChecklistSpecies,
  RecentSpeciesRecord,
  Species,
  SpeciesMapFocusRequest,
  SpeciesPhotoProgressMap,
  SpeciesTagsMap,
  TaxonomyFilterJumpRequest,
} from './types/biodiversity';

type ActiveTab =
  | 'map'
  | 'notes'
  | 'guide'
  | 'tree'
  | 'literature'
  | 'ecology'
  | 'compare'
  | 'log'
  | 'sources';

const THEME_STORAGE_KEY = 'hk_bioatlas_theme_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('map');

  // Encrypted biological vault state (null = Simple Mode: only Eco Map + Take Notes)
  const [vaultBundle, setVaultBundle] = useState<CuratedVaultBundle | null>(
    null
  );
  const isUnlocked = vaultBundle !== null;
  const [jidfIndex, setJidfIndex] =
    useState<JidfDragonflyIndexBundle | null>(null);

  // User custom eco-spots (localStorage, available in both Simple & Unlocked modes)
  const [customSpots, setCustomSpots] = useState<EcoSpot[]>(() =>
    loadCustomSpots()
  );

  // Personal species Tags & order-specific Photo Progress (localStorage, unlocked mode)
  const [speciesTagsMap, setSpeciesTagsMap] = useState<SpeciesTagsMap>(() =>
    loadSpeciesTagsMap()
  );
  const [photoProgressMap, setPhotoProgressMap] =
    useState<SpeciesPhotoProgressMap>(() => loadPhotoProgressMap());

  // Field Trip Checklists & Active Trip (localStorage)
  const [fieldTrips, setFieldTrips] = useState<FieldTrip[]>(() =>
    loadFieldTrips()
  );
  const [activeTripId, setActiveTripId] = useState<string | null>(() =>
    loadActiveTripId()
  );

  // Recently Viewed Species & Quick Review Modal (localStorage)
  const [recentSpecies, setRecentSpecies] = useState<RecentSpeciesRecord[]>(() =>
    loadRecentSpecies()
  );
  const [recentModalOpen, setRecentModalOpen] = useState(false);

  // Multi-country exploration region ('HK' default, 'VN' Vietnam Odonata, or any GBIF-imported country)
  const [activeRegion, setActiveRegion] = useState<string>(() =>
    loadActiveRegionCode()
  );
  const [customRegionBatches, setCustomRegionBatches] = useState<
    CustomGbifRegionBatch[]
  >(() => loadCustomRegionBatches());

  const availableRegions = useMemo(
    () => getAvailableRegions(customRegionBatches),
    [customRegionBatches]
  );

  function handleSelectRegion(code: string) {
    const clean = code.trim().toUpperCase() || 'HK';
    setActiveRegion(clean);
    saveActiveRegionCode(clean);
  }

  function handleSaveCustomRegionBatch(batch: CustomGbifRegionBatch) {
    setCustomRegionBatches((prev) => upsertCustomRegionBatch(prev, batch));
    handleSelectRegion(batch.countryCode);
  }

  function handleDeleteCustomRegionBatch(batchId: string) {
    setCustomRegionBatches((prev) => {
      const next = deleteCustomRegionBatch(prev, batchId);
      const stillExists = getAvailableRegions(next).some(
        (r) => r.code === activeRegion
      );
      if (!stillExists) {
        setActiveRegion('HK');
        saveActiveRegionCode('HK');
      }
      return next;
    });
  }

  // Default null so opening the Eco Map reveals a pure unobstructed full map
  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const [selectedModalState, setSelectedModalState] = useState<{
    curatedId?: string;
    official?: OfficialChecklistSpecies;
  } | null>(null);

  const [comparePair, setComparePair] = useState<[string, string]>([
    'white-lipped-pit-viper',
    'greater-green-snake',
  ]);
  const [selectedDragonflyVsId, setSelectedDragonflyVsId] = useState<
    string | null
  >(null);
  const [logPrefill, setLogPrefill] = useState<{
    speciesId?: string;
    speciesName?: string;
    scientificName?: string;
    spotId?: string;
  } | null>(null);
  const [notePrefill, setNotePrefill] = useState<NotePrefill | null>(null);
  const [ecologyJump, setEcologyJump] = useState<EcologyJumpRequest | null>(
    null
  );
  const [literatureJump, setLiteratureJump] =
    useState<LiteratureJumpRequest | null>(null);
  const [guideTaxonJump, setGuideTaxonJump] =
    useState<TaxonomyFilterJumpRequest | null>(null);
  const [speciesMapFocus, setSpeciesMapFocus] =
    useState<SpeciesMapFocusRequest | null>(null);

  // Restore saved vault key on startup (if previously unlocked on this device)
  // and switch default landing tab to Species Guide & Checklist
  useEffect(() => {
    let cancelled = false;
    tryRestoreSavedVault()
      .then((bundle) => {
        if (!cancelled && bundle) {
          setCuratedSpeciesIndex(bundle.speciesList, bundle.curatedAliases);
          setVaultBundle(bundle);
          setActiveTab((prev) => (prev === 'map' ? 'guide' : prev));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    saveCustomSpots(customSpots);
  }, [customSpots]);

  useEffect(() => {
    saveSpeciesTagsMap(speciesTagsMap);
  }, [speciesTagsMap]);

  useEffect(() => {
    savePhotoProgressMap(photoProgressMap);
  }, [photoProgressMap]);

  useEffect(() => {
    saveFieldTrips(fieldTrips);
  }, [fieldTrips]);

  useEffect(() => {
    saveActiveTripId(activeTripId);
  }, [activeTripId]);

  useEffect(() => {
    saveRecentSpecies(recentSpecies);
  }, [recentSpecies]);

  // Load encrypted Reels (2019/2020) 33 HK dragonfly survey eco-spots ONLY when unlocked
  useEffect(() => {
    if (!isUnlocked) {
      setJidfIndex(null);
      return;
    }
    let cancelled = false;
    loadJidfDragonflyIndex()
      .then((idx) => {
        if (!cancelled) setJidfIndex(idx);
      })
      .catch(() => {
        if (!cancelled) setJidfIndex(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isUnlocked]);

  // Combine 15 baseline spots (enriched with encrypted highlights/species & Reels 2020 survey data when unlocked)
  // + encrypted Reels (2020) additional dragonfly survey eco-spots + user custom spots
  const allSpots = useMemo<EcoSpot[]>(() => {
    const enrichments = vaultBundle?.spotEnrichments;
    const mergedBySpotId = new Map(
      (isUnlocked && jidfIndex ? jidfIndex.sites : [])
        .filter((s) => s.mergedEcoSpotId)
        .map((s) => [s.mergedEcoSpotId!, s])
    );

    const baseSpots = ECO_SPOTS.map((spot) => {
      const extra = enrichments?.[spot.id];
      const reels = mergedBySpotId.get(spot.id);
      if (!extra && !reels) return spot;
      return {
        ...spot,
        ...(extra
          ? {
              ecologicalHighlights: extra.ecologicalHighlights,
              featuredSpeciesIds: extra.featuredSpeciesIds,
            }
          : {}),
        ...(reels ? { reelsSurvey: reels } : {}),
      };
    });

    const reelsExtraSpots: EcoSpot[] =
      isUnlocked && jidfIndex
        ? jidfIndex.sites
            .filter((s) => !s.mergedEcoSpotId)
            .map((s) => ({
              id: `reels-site-${s.siteNumber}`,
              zhName: s.zhName,
              enName: s.enName,
              region: s.region,
              districtZh: s.districtZh,
              coordinates: s.coordinates,
              primaryHabitat: s.primaryHabitat,
              habitats: [s.primaryHabitat],
              conservationDesignation: s.isNewKeySite
                ? 'Reels (2020) 新增蜻蜓重點保育熱點'
                : 'Reels (2020) 香港蜻蜓重點調查點',
              bestMonths: [4, 5, 6, 7, 8, 9],
              ecologicalHighlights: `Reels (2020) 調查點 #${s.siteNumber}（代碼 ${s.siteCode}${s.conservationRank != null ? ` · 保育價值排名 #${s.conservationRank}，得分 ${s.conservationScore}` : ''}）。${s.summaryEn.slice(0, 260)}${s.summaryEn.length > 260 ? '…' : ''}`,
              accessSummary: `${s.districtZh}${s.elevationM != null ? ` · 海拔約 ${s.elevationM} m` : ''} · 原文實測 GPS：${s.gpsRaw}`,
              featuredSpeciesIds: [],
              sources: [
                {
                  title: `Reels, G.T. (2020) IDF No. 31, Site #${s.siteNumber} (P.${s.pdfPage})`,
                  publisher: 'International Dragonfly Fund',
                  url: 'https://www.dragonflyfund.org/',
                },
              ],
              isReelsSurveySite: true,
              reelsSurvey: s,
            }))
        : [];

    return [...baseSpots, ...reelsExtraSpots, ...customSpots];
  }, [vaultBundle, isUnlocked, jidfIndex, customSpots]);

  const curatedSpeciesList = useMemo<Species[]>(
    () => vaultBundle?.speciesList ?? [],
    [vaultBundle]
  );

  // Light / Night-Observation Dark Mode
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // ignore
    }
    return false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  // Global cross-language quick search (Unlocked Mode only)
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const [glossaryModalOpts, setGlossaryModalOpts] = useState<Omit<
    BioGlossaryModalProps,
    'onClose'
  > | null>(null);

  const handleOpenGlossary = useCallback(
    (opts?: Omit<BioGlossaryModalProps, 'onClose'>) => {
      setGlossaryModalOpts(opts ?? {});
    },
    []
  );

  // iPhone PWA & Web zero-SW version freshness detection
  const [availableUpdateVersion, setAvailableUpdateVersion] = useState<
    string | null
  >(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateStatusToast, setUpdateStatusToast] = useState<string | null>(
    null
  );
  const lastVersionCheckAtRef = useRef<number>(0);
  const updateToastTimerRef = useRef<number | null>(null);

  const showUpdateToast = useCallback((msg: string) => {
    setUpdateStatusToast(msg);
    if (updateToastTimerRef.current) {
      window.clearTimeout(updateToastTimerRef.current);
    }
    updateToastTimerRef.current = window.setTimeout(() => {
      setUpdateStatusToast(null);
      updateToastTimerRef.current = null;
    }, 2800);
  }, []);

  const checkAppVersion = useCallback(
    async (opts?: { manual?: boolean }) => {
      const manual = Boolean(opts?.manual);
      const now = Date.now();
      if (!manual && now - lastVersionCheckAtRef.current < 60_000) {
        return;
      }
      lastVersionCheckAtRef.current = now;
      if (manual) setCheckingUpdate(true);
      try {
        const remote = await fetchRemoteAppVersion(now);
        if (!remote) {
          if (manual) showUpdateToast('暫時未能連線檢查更新（離線模式仍可正常使用）');
          return;
        }
        if (isNewerVersion(remote.version, __APP_VERSION__)) {
          setAvailableUpdateVersion(remote.version);
          setUpdateBannerDismissed(false);
          if (manual) {
            reloadToVersion(remote.version);
          }
        } else if (manual) {
          showUpdateToast(`已是最新版本 v${__APP_VERSION__}`);
        }
      } finally {
        if (manual) setCheckingUpdate(false);
      }
    },
    [showUpdateToast]
  );

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      void checkAppVersion({ manual: false });
    }, 1200);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkAppVersion({ manual: false });
      }
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        void checkAppVersion({ manual: false });
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.clearTimeout(initialTimer);
      if (updateToastTimerRef.current) {
        window.clearTimeout(updateToastTimerRef.current);
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [checkAppVersion]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const quickSearchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q || !isUnlocked)
      return { spots: [] as EcoSpot[], species: [] as Species[] };

    const spots = allSpots
      .filter((s) =>
        `${s.zhName} ${s.enName} ${s.districtZh}`.toLowerCase().includes(q)
      )
      .slice(0, 4);

    const species = curatedSpeciesList
      .filter((sp) =>
        `${sp.zhName} ${sp.enName} ${sp.scientificName}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 6);

    return { spots, species };
  }, [globalQuery, isUnlocked, allSpots, curatedSpeciesList]);

  const activeCuratedSpecies = useMemo(() => {
    if (!isUnlocked) return null;
    const id =
      selectedModalState?.curatedId ??
      selectedModalState?.official?.curatedSpeciesId;
    if (!id) return null;
    return curatedSpeciesList.find((s) => s.id === id) ?? null;
  }, [selectedModalState, isUnlocked, curatedSpeciesList]);

  function handleLockVault() {
    lockVault();
    clearOfficialChecklistCache();
    clearTreeNavState();
    clearActiveRegionCode();
    setActiveRegion('HK');
    setVaultBundle(null);
    setSelectedModalState(null);
    setGlobalQuery('');
    setSearchFocused(false);
    setEcologyJump(null);
    setLiteratureJump(null);
    setGuideTaxonJump(null);
    setSelectedDragonflyVsId(null);
    setSpeciesMapFocus(null);
    setActiveTab((prev) =>
      prev === 'map' || prev === 'notes' ? prev : 'map'
    );
  }

  /**
   * Stealth note command handler:
   * - "/lock" (when unlocked) -> locks vault & returns to Simple Mode
   * - "/unlock <passphrase>" -> decrypts vault via Web Crypto AES-256-GCM
   * - Bare single-line passphrase when locked -> quietly tests vault decryption;
   *   if authentic, unlocks without saving note; otherwise saves as a normal note!
   */
  async function handleCheckNoteCommand(
    titleInput: string,
    contentInput: string,
    tagsRaw: string
  ): Promise<'unlocked' | 'locked' | 'invalid_unlock' | 'normal'> {
    const primary = (contentInput || titleInput).trim();
    if (!primary) return 'normal';

    if (primary === '/lock') {
      if (isUnlocked) {
        handleLockVault();
        return 'locked';
      }
      return 'normal';
    }

    if (primary.startsWith('/unlock ')) {
      const candidate = primary.slice('/unlock '.length).trim();
      const bundle = await unlockVaultWithPassphrase(candidate);
      if (bundle) {
        setCuratedSpeciesIndex(bundle.speciesList, bundle.curatedAliases);
        setVaultBundle(bundle);
        setActiveTab('guide');
        return 'unlocked';
      }
      return 'invalid_unlock';
    }

    // Bare passphrase convenience when currently locked (single-line, no tags)
    if (
      !isUnlocked &&
      !tagsRaw.trim() &&
      !primary.includes('\n') &&
      primary.length >= 4 &&
      primary.length <= 64
    ) {
      const bundle = await unlockVaultWithPassphrase(primary);
      if (bundle) {
        setCuratedSpeciesIndex(bundle.speciesList, bundle.curatedAliases);
        setVaultBundle(bundle);
        setActiveTab('guide');
        return 'unlocked';
      }
    }

    return 'normal';
  }

  function handleSaveCustomSpot(spot: EcoSpot) {
    setCustomSpots((prev) => {
      const exists = prev.some((s) => s.id === spot.id);
      return exists
        ? prev.map((s) => (s.id === spot.id ? spot : s))
        : [spot, ...prev];
    });
  }

  function handleDeleteCustomSpot(spotId: string) {
    setCustomSpots((prev) => prev.filter((s) => s.id !== spotId));
  }

  function handleAddSpeciesTag(scientificName: string, rawTag: string) {
    setSpeciesTagsMap((prev) => addSpeciesTag(prev, scientificName, rawTag));
  }

  function handleRemoveSpeciesTag(scientificName: string, tag: string) {
    setSpeciesTagsMap((prev) => removeSpeciesTag(prev, scientificName, tag));
  }

  function handleToggleSpeciesTag(scientificName: string, tag: string) {
    setSpeciesTagsMap((prev) => toggleSpeciesTag(prev, scientificName, tag));
  }

  function handleTogglePhotoTrait(scientificName: string, trait: string) {
    setPhotoProgressMap((prev) => togglePhotoTrait(prev, scientificName, trait));
  }

  function handleClearPhotoProgress(scientificName: string) {
    setPhotoProgressMap((prev) => clearSpeciesPhotoProgress(prev, scientificName));
  }

  function handleImportPersonalBackup(imported: {
    speciesTags: SpeciesTagsMap;
    photoProgress: SpeciesPhotoProgressMap;
  }) {
    const merged = mergePersonalSpeciesBackup(
      speciesTagsMap,
      photoProgressMap,
      imported
    );
    setSpeciesTagsMap(merged.speciesTags);
    setPhotoProgressMap(merged.photoProgress);
  }

  function handleJumpToSpot(spotId: string) {
    setSelectedSpotId(spotId);
    setActiveTab('map');
    setSearchFocused(false);
    setGlobalQuery('');
  }

  function handleShowSpeciesOnMap(req: SpeciesMapFocusRequest) {
    if (!isUnlocked) return;
    setSelectedModalState(null);
    setSelectedSpotId(null);
    setSpeciesMapFocus(req);
    setActiveTab('map');
  }

  const activeTrip = useMemo(
    () => fieldTrips.find((t) => t.id === activeTripId) ?? null,
    [fieldTrips, activeTripId]
  );

  const handleCreateTrip = useCallback((input: CreateFieldTripInput): FieldTrip => {
    const created = createFieldTrip(input);
    setFieldTrips((prev) => [created, ...prev]);
    return created;
  }, []);

  const handleUpdateTripMeta = useCallback(
    (
      tripId: string,
      patch: Partial<
        Pick<
          FieldTrip,
          'title' | 'date' | 'timeOfDay' | 'locationName' | 'spotId' | 'routeOrWeather' | 'notes'
        >
      >
    ) => {
      const now = new Date().toISOString();
      setFieldTrips((prev) =>
        prev.map((t) => (t.id === tripId ? { ...t, ...patch, updatedAt: now } : t))
      );
    },
    []
  );

  const handleDeleteTrip = useCallback((tripId: string) => {
    setFieldTrips((prev) => prev.filter((t) => t.id !== tripId));
    setActiveTripId((prev) => (prev === tripId ? null : prev));
  }, []);

  const handleUpsertTripEntry = useCallback(
    (tripId: string, payload: UpsertTripSpeciesInput) => {
      setFieldTrips((prev) => upsertTripSpeciesEntry(prev, tripId, payload));
    },
    []
  );

  const handleUpdateTripEntry = useCallback(
    (
      tripId: string,
      entryId: string,
      patch: Partial<Pick<FieldTripSpeciesEntry, 'count' | 'method' | 'notes'>>
    ) => {
      setFieldTrips((prev) => updateTripSpeciesEntry(prev, tripId, entryId, patch));
    },
    []
  );

  const handleRemoveTripEntry = useCallback(
    (tripId: string, entryIdOrSciName: string) => {
      setFieldTrips((prev) =>
        removeTripSpeciesEntry(prev, tripId, entryIdOrSciName)
      );
    },
    []
  );

  const handleEnrichRecentSpecies = useCallback(
    (
      scientificName: string,
      patch: { twName?: string; thumbnailUrl?: string }
    ) => {
      setRecentSpecies((prev) =>
        enrichRecentSpeciesMeta(prev, scientificName, patch)
      );
    },
    []
  );

  function handleOpenCuratedSpecies(speciesId: string) {
    if (!isUnlocked) return;
    const found = curatedSpeciesList.find((s) => s.id === speciesId);
    if (found) {
      setRecentSpecies((prev) =>
        recordRecentSpecies(prev, { species: found, regionCode: activeRegion })
      );
    }
    setSelectedModalState({ curatedId: speciesId });
    setSearchFocused(false);
    setGlobalQuery('');
  }

  function handleOpenOfficialSpecies(item: OfficialChecklistSpecies) {
    if (!isUnlocked) return;
    const matchedCurated = item.curatedSpeciesId
      ? curatedSpeciesList.find((s) => s.id === item.curatedSpeciesId)
      : undefined;
    setRecentSpecies((prev) =>
      recordRecentSpecies(prev, {
        species: matchedCurated,
        official: item,
        regionCode: item.regionCode || activeRegion,
      })
    );
    setSelectedModalState({
      curatedId: item.curatedSpeciesId,
      official: item,
    });
  }

  function handleOpenRecentRecord(rec: RecentSpeciesRecord) {
    if (!isUnlocked) return;
    if (rec.officialSnapshot) {
      handleOpenOfficialSpecies(rec.officialSnapshot);
      return;
    }
    if (rec.curatedSpeciesId) {
      handleOpenCuratedSpecies(rec.curatedSpeciesId);
      return;
    }
    handleOpenOfficialSpecies({
      id: `recent-${rec.key}`,
      scientificName: rec.scientificName,
      enName: rec.enName || '',
      zhName: rec.zhName,
      zhNameTw: rec.twName,
      phylum: '',
      phylumZh: '',
      className: '',
      classZh: '',
      order: rec.order || '',
      orderZh: rec.orderZh || '',
      family: rec.family || '',
      familyZh: rec.familyZh || '',
      genus: rec.scientificName.split(/\s+/)[0] || '',
      genusZh: '',
      regionCode: rec.regionCode || activeRegion,
      checklistZh: '近期瀏覽紀錄',
      sourceKind: 'inat_hk',
    });
  }

  async function handleOpenHostInsect(row: HostRelationRecord) {
    if (!isUnlocked) return;
    try {
      const insects = await loadInsectsChecklist();
      const resolved = resolveOfficialInsectForHostRow(row, insects);
      handleOpenOfficialSpecies(resolved);
    } catch {
      const fallback = resolveOfficialInsectForHostRow(row, []);
      handleOpenOfficialSpecies(fallback);
    }
  }

  function handleJumpToEcology(req: EcologyJumpRequest) {
    setSelectedModalState(null);
    setEcologyJump(req);
    setActiveTab('ecology');
  }

  function handleJumpToLiterature(req: LiteratureJumpRequest) {
    setSelectedModalState(null);
    setLiteratureJump(req);
    setActiveTab('literature');
  }

  function handleJumpToTaxonomy(req: TaxonomyFilterJumpRequest) {
    setSelectedModalState(null);
    setGuideTaxonJump(req);
    setActiveTab('guide');
  }

  function handleComparePair(leftId: string, rightId: string) {
    setSelectedDragonflyVsId(null);
    setComparePair([leftId, rightId]);
    setActiveTab('compare');
  }

  function handleJumpToDragonflyCompare(vsId: string) {
    setSelectedModalState(null);
    setSelectedDragonflyVsId(vsId);
    setActiveTab('compare');
  }

  function handleLogObservation(payload: {
    speciesId?: string;
    speciesName: string;
    scientificName: string;
  }) {
    setLogPrefill(payload);
    setActiveTab('log');
  }

  function handleLogSpot(spot: EcoSpot) {
    setLogPrefill({ spotId: spot.id });
    setActiveTab('log');
  }

  function handleQuickNoteForSpot(spot: EcoSpot) {
    setNotePrefill({
      targetType: 'spot',
      targetId: spot.id,
      targetLabel: spot.zhName,
    });
    setActiveTab('notes');
  }

  function handleQuickNoteForSpecies(payload: {
    speciesId?: string;
    speciesName: string;
    scientificName: string;
  }) {
    setNotePrefill({
      targetType: 'species',
      targetId: payload.speciesId,
      targetLabel: `${payload.speciesName} (${payload.scientificName})`,
    });
    setActiveTab('notes');
  }

  const navItems = useMemo<
    Array<{ id: ActiveTab; label: string; icon: typeof Compass }>
  >(() => {
    const basic: Array<{ id: ActiveTab; label: string; icon: typeof Compass }> = [
      { id: 'map', label: '生態地圖', icon: Compass },
      { id: 'notes', label: '隨手筆記', icon: NotebookPen },
    ];
    if (!isUnlocked) return basic;
    return [
      { id: 'guide', label: '物種名錄與圖鑑', icon: BookOpen },
      { id: 'tree', label: '生命樹', icon: GitFork },
      { id: 'map', label: '生態地圖', icon: Compass },
      { id: 'notes', label: '隨手筆記', icon: NotebookPen },
      { id: 'compare', label: '相似種對比', icon: GitCompare },
      { id: 'literature', label: '文獻', icon: FileText },
      { id: 'ecology', label: '寄主生態與文獻', icon: Sprout },
      { id: 'log', label: '觀察日誌', icon: ClipboardList },
      { id: 'sources', label: '出處與守則', icon: ShieldCheck },
    ];
  }, [isUnlocked]);

  const isFullMap = activeTab === 'map';

  return (
    <div
      className={`flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)] ${
        isFullMap ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'
      }`}
    >
      {/* Sticky Editorial Header */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-1.5 gap-y-1.5 px-2.5 py-2 sm:gap-2.5 sm:px-4 sm:py-2.5">
          {/* Brand + Version Badge (single compact non-truncating row on iPhone) */}
          <div className="flex min-w-0 items-center gap-1.5 sm:flex-initial sm:gap-2.5">
            <BioAtlasLogo className="h-7 w-7 shrink-0 rounded-xl shadow-xs sm:h-10 sm:w-10" />
            <div className="min-w-0">
              <div className="flex items-center gap-1 sm:gap-1.5">
                <h1 className="shrink-0 whitespace-nowrap font-serif-editorial text-[13px] font-bold leading-tight tracking-tight text-[var(--text-primary)] sm:text-lg">
                  香港生態誌{' '}
                  <span className="hidden font-sans text-xs font-medium text-[var(--accent-primary)] sm:inline">
                    HK BioAtlas
                  </span>
                </h1>
                <button
                  type="button"
                  data-testid="app-version-badge"
                  onClick={() => void checkAppVersion({ manual: true })}
                  disabled={checkingUpdate}
                  title={`版本 v${__APP_VERSION__} · 建置日期 ${__BUILD_DATE__}（點擊檢查並即時更新）`}
                  aria-label={`目前版本 v${__APP_VERSION__}，點擊檢查更新`}
                  className="relative inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--accent-primary)]/30 bg-[var(--accent-soft)] px-1 py-0.5 font-mono-sci text-[9px] font-semibold text-[var(--accent-primary)] transition-colors hover:bg-[var(--accent-primary)]/20 disabled:opacity-60 sm:px-2 sm:text-[10px]"
                >
                  <span>v{__APP_VERSION__}</span>
                  {availableUpdateVersion && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                    />
                  )}
                </button>
              </div>
              <p className="hidden truncate text-[11px] text-[var(--text-muted)] sm:block">
                {isUnlocked
                  ? '香港多界生態多樣性探索 · AFCD 官方名錄 ＋ HKBIH ＋ eBird（逾 15,800 種）'
                  : '香港郊野生態地圖與個人隨手筆記'}
              </p>
            </div>
          </div>

          {/* Global Quick Search + Compact Glossary Button (Row 2 on iPhone; keeps Row 1 untouched!) */}
          {isUnlocked && (
            <div className="order-3 flex w-full items-center gap-1.5 sm:order-2 sm:w-auto">
              <div
                ref={searchBoxRef}
                className="relative flex-1 sm:w-56 md:w-68"
              >
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)] sm:left-3 sm:top-2.5 sm:h-4 sm:w-4" />
                <input
                  type="search"
                  value={globalQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => setGlobalQuery(e.target.value)}
                  placeholder="快速搜尋精選物種／學名／景點…"
                  aria-label="全域中英學名快速搜尋"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none sm:py-1.5 sm:pl-9"
                />

                {searchFocused && globalQuery.trim() && (
                  <div className="absolute left-0 right-0 top-10 z-50 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-2 shadow-xl">
                    {quickSearchResults.species.length === 0 &&
                    quickSearchResults.spots.length === 0 ? (
                      <p className="p-2 text-center text-xs text-[var(--text-muted)]">
                        精選清單未找到「{globalQuery}」，可切換至「物種名錄與圖鑑」檢索全港 10,996 種官方名錄
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {quickSearchResults.species.length > 0 && (
                          <div>
                            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                              深度導賞物種
                            </p>
                            {quickSearchResults.species.map((sp) => (
                              <button
                                key={sp.id}
                                type="button"
                                onClick={() => handleOpenCuratedSpecies(sp.id)}
                                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--accent-soft)]"
                              >
                                <div>
                                  <span className="font-semibold text-[var(--text-primary)]">
                                    {sp.zhName}
                                  </span>{' '}
                                  <span className="text-[var(--text-muted)]">
                                    {sp.enName}
                                  </span>
                                </div>
                                <span className="font-mono-sci text-[10px] italic text-[var(--text-muted)]">
                                  {sp.scientificName}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                        {quickSearchResults.spots.length > 0 && (
                          <div>
                            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                              香港生態景點
                            </p>
                            {quickSearchResults.spots.map((spot) => (
                              <button
                                key={spot.id}
                                type="button"
                                onClick={() => handleJumpToSpot(spot.id)}
                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--accent-soft)]"
                              >
                                <MapPin className="h-3.5 w-3.5 text-[var(--accent-primary)] shrink-0" />
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {spot.zhName}
                                </span>
                                <span className="text-[var(--text-muted)]">
                                  {spot.districtZh}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                data-testid="open-glossary-btn"
                onClick={() => handleOpenGlossary()}
                title="打開中英自然專有名詞詞典與各部位形態形容詞總覽"
                aria-label="中英專有名詞詞典"
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] sm:py-1.5"
              >
                <BookOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>詞典</span>
              </button>
            </div>
          )}

          {/* Header Utility Controls: Region Switcher + Recent Review + Lock (when unlocked) + Night/Day Theme */}
          <div className="order-2 flex shrink-0 items-center gap-1 sm:order-3 sm:gap-1.5">
            {isUnlocked && (
              <select
                aria-label="切換探索國家或地區"
                title="切換探索國家或地區（香港／越南／GBIF 導入國家）"
                value={activeRegion}
                onChange={(e) => handleSelectRegion(e.target.value)}
                className="max-w-[74px] rounded-lg border border-[var(--accent-primary)]/35 bg-[var(--accent-soft)] px-1 py-1 text-[11px] font-semibold text-[var(--accent-primary)] focus:border-[var(--accent-primary)] focus:outline-none sm:max-w-[132px] sm:px-2 sm:py-1.5 sm:text-xs"
              >
                {availableRegions.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.flag} {r.zhName}
                  </option>
                ))}
              </select>
            )}
            {isUnlocked && (
              <button
                type="button"
                onClick={() => setRecentModalOpen(true)}
                className="relative inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] sm:px-2.5 sm:py-1.5"
                title="最近瀏覽物種與快速溫習"
                aria-label={`最近瀏覽物種與快速溫習（共 ${recentSpecies.length} 種）`}
              >
                <History className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span className="hidden sm:inline">最近溫習</span>
                {recentSpecies.length > 0 && (
                  <span className="rounded-full bg-[var(--accent-primary)] px-1 py-0.2 font-mono-sci text-[9px] font-bold leading-4 text-white sm:px-1.5 sm:text-[10px] dark:text-[#0c1210]">
                    {recentSpecies.length}
                  </span>
                )}
              </button>
            )}
            {isUnlocked && (
              <button
                type="button"
                onClick={handleLockVault}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] sm:px-2.5 sm:py-1.5"
                title="鎖定進階生物資料並返回簡約模式"
                aria-label="鎖定並返回簡約模式"
              >
                <Lock className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span className="hidden sm:inline">鎖定</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] sm:px-2.5 sm:py-1.5"
              aria-label={isDark ? '切換至日間模式' : '切換至夜觀模式'}
              title={
                isDark
                  ? '切換至日間自然誌模式'
                  : '切換至夜間觀察低眩光模式'
              }
            >
              {isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  <span className="hidden sm:inline">日間模式</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  <span className="hidden sm:inline">夜觀模式</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Module Navigation Tabs */}
        <nav
          aria-label="主導覽選單"
          className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]"
        >
          <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 sm:px-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 sm:py-2 sm:text-sm ${
                    active
                      ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                      : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Non-Overlapping Inline Version Update Banner / Manual Check Toast */}
        {availableUpdateVersion && !updateBannerDismissed && (
          <div
            role="status"
            aria-label="新版本更新通知"
            className="border-t border-emerald-500/30 bg-emerald-500/12 px-3 py-1.5 text-xs text-emerald-950 dark:text-emerald-100"
          >
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
              <span className="min-w-0 truncate font-medium">
                發現新版本{' '}
                <strong className="font-mono-sci">
                  v{availableUpdateVersion}
                </strong>
                （保留全部筆記與行程）
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => reloadToVersion(availableUpdateVersion)}
                  className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-500 dark:text-[#08131a]"
                >
                  <RefreshCw className="h-3 w-3" />
                  即時更新
                </button>
                <button
                  type="button"
                  onClick={() => setUpdateBannerDismissed(true)}
                  aria-label="稍後再更新"
                  className="rounded-md p-1 text-emerald-800/75 hover:bg-emerald-500/15 dark:text-emerald-200/80"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {(!availableUpdateVersion || updateBannerDismissed) &&
          updateStatusToast && (
            <div
              role="status"
              aria-live="polite"
              className="border-t border-[var(--border-subtle)] bg-[var(--accent-soft)] px-3 py-1 text-center text-[11px] font-medium text-[var(--accent-primary)]"
            >
              {updateStatusToast}
            </div>
          )}
      </header>

      {/* Main Content */}
      <main
        className={
          isFullMap
            ? 'relative min-h-0 flex-1 w-full overflow-hidden'
            : 'mx-auto min-w-0 w-full max-w-7xl flex-1 px-3 py-3 sm:px-4 sm:py-5'
        }
      >
        {activeTab === 'map' && (
          <MapExplorerView
            isUnlocked={isUnlocked}
            spots={allSpots}
            speciesList={curatedSpeciesList}
            selectedSpotId={selectedSpotId}
            onSelectSpot={setSelectedSpotId}
            onSelectSpecies={handleOpenCuratedSpecies}
            onSelectOfficialSpecies={handleOpenOfficialSpecies}
            onQuickLogSpot={handleLogSpot}
            onQuickNoteSpot={handleQuickNoteForSpot}
            onSaveCustomSpot={handleSaveCustomSpot}
            onDeleteCustomSpot={handleDeleteCustomSpot}
            speciesMapFocus={speciesMapFocus}
            onClearSpeciesMapFocus={() => setSpeciesMapFocus(null)}
          />
        )}

        {activeTab === 'notes' && (
          <NotesView
            isUnlocked={isUnlocked}
            spots={allSpots}
            speciesList={curatedSpeciesList}
            prefill={notePrefill}
            onClearPrefill={() => setNotePrefill(null)}
            onJumpToSpot={handleJumpToSpot}
            onOpenCuratedSpecies={handleOpenCuratedSpecies}
            onCheckCommand={handleCheckNoteCommand}
          />
        )}

        {isUnlocked && activeTab === 'guide' && (
          <SpeciesGuideView
            activeRegion={activeRegion}
            customRegionBatches={customRegionBatches}
            speciesList={curatedSpeciesList}
            spots={allSpots}
            speciesTagsMap={speciesTagsMap}
            photoProgressMap={photoProgressMap}
            onImportPersonalBackup={handleImportPersonalBackup}
            onSelectCuratedSpecies={handleOpenCuratedSpecies}
            onSelectOfficialSpecies={handleOpenOfficialSpecies}
            onComparePair={handleComparePair}
            taxonomyJump={guideTaxonJump}
            onConsumeTaxonomyJump={() => setGuideTaxonJump(null)}
          />
        )}

        {isUnlocked && activeTab === 'tree' && (
          <TreeOfLifeView
            activeRegion={activeRegion}
            customRegionBatches={customRegionBatches}
            onSelectRegion={handleSelectRegion}
            onSaveCustomRegionBatch={handleSaveCustomRegionBatch}
            onDeleteCustomRegionBatch={handleDeleteCustomRegionBatch}
            spots={allSpots}
            onSelectOfficialSpecies={handleOpenOfficialSpecies}
            onJumpToTaxonomy={handleJumpToTaxonomy}
            onShowSpeciesOnMap={handleShowSpeciesOnMap}
            onJumpToLiterature={handleJumpToLiterature}
          />
        )}

        {isUnlocked && activeTab === 'literature' && (
          <LiteratureView
            onOpenOfficialSpecies={handleOpenOfficialSpecies}
            jumpRequest={literatureJump}
            onConsumeJump={() => setLiteratureJump(null)}
            onOpenGlossary={handleOpenGlossary}
          />
        )}

        {isUnlocked && activeTab === 'ecology' && (
          <HostRelationsView
            onOpenInsectDetail={handleOpenHostInsect}
            jumpRequest={ecologyJump}
            onConsumeJump={() => setEcologyJump(null)}
          />
        )}

        {isUnlocked && activeTab === 'compare' && (
          <SpeciesCompareView
            speciesList={curatedSpeciesList}
            classicPairs={vaultBundle?.classicComparisonPairs ?? []}
            leftId={comparePair[0]}
            rightId={comparePair[1]}
            activeDragonflyVsId={selectedDragonflyVsId}
            onSelectDragonflyVs={setSelectedDragonflyVsId}
            onChangePair={(l, r) => {
              setSelectedDragonflyVsId(null);
              setComparePair([l, r]);
            }}
            onOpenDetail={handleOpenCuratedSpecies}
            onOpenOfficialSpecies={handleOpenOfficialSpecies}
          />
        )}

        {isUnlocked && activeTab === 'log' && (
          <FieldLogView
            speciesList={curatedSpeciesList}
            spots={allSpots}
            activeRegion={activeRegion}
            trips={fieldTrips}
            activeTripId={activeTripId}
            onSetActiveTripId={setActiveTripId}
            onCreateTrip={handleCreateTrip}
            onUpdateTripMeta={handleUpdateTripMeta}
            onDeleteTrip={handleDeleteTrip}
            onUpsertTripEntry={handleUpsertTripEntry}
            onUpdateTripEntry={handleUpdateTripEntry}
            onRemoveTripEntry={handleRemoveTripEntry}
            onReplaceTrips={setFieldTrips}
            prefill={logPrefill}
            onClearPrefill={() => setLogPrefill(null)}
            onOpenSpecies={handleOpenCuratedSpecies}
            onOpenOfficialSpecies={handleOpenOfficialSpecies}
          />
        )}

        {isUnlocked && activeTab === 'sources' && <SourcesAndEthicsView />}
      </main>

      {/* Footer (hidden on Full-Viewport Map tab) */}
      {!isFullMap && (
        <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-center text-[11px] text-[var(--text-muted)]">
          <div className="mx-auto max-w-7xl px-4">
            {isUnlocked ? (
              <>
                香港生態誌（HK BioAtlas）
                <strong className="font-mono-sci text-[var(--text-secondary)]">
                  v{__APP_VERSION__}
                </strong>{' '}
                · 建置日期 {__BUILD_DATE__} · 漁護署官方名錄 ＋ HKBIH 全 15 大多界資料庫 ＋ eBird 香港鳥類（15,815 種）· 即時整合 iNaturalist 與 GBIF
              </>
            ) : (
              <>
                香港生態誌（HK BioAtlas）
                <strong className="font-mono-sci text-[var(--text-secondary)]">
                  v{__APP_VERSION__}
                </strong>{' '}
                · 香港郊野生態地圖與個人隨手筆記
              </>
            )}
          </div>
        </footer>
      )}

      {/* Unified Species Monograph Modal (Unlocked Mode only) */}
      {isUnlocked &&
        selectedModalState &&
        (activeCuratedSpecies || selectedModalState.official) && (
          <SpeciesDetailModal
            species={activeCuratedSpecies}
            officialSpecies={selectedModalState.official}
            activeRegion={activeRegion}
            customRegionBatches={customRegionBatches}
            spots={allSpots}
            allSpecies={curatedSpeciesList}
            speciesTagsMap={speciesTagsMap}
            photoProgressMap={photoProgressMap}
            onAddSpeciesTag={handleAddSpeciesTag}
            onRemoveSpeciesTag={handleRemoveSpeciesTag}
            onToggleSpeciesTag={handleToggleSpeciesTag}
            onTogglePhotoTrait={handleTogglePhotoTrait}
            onClearPhotoProgress={handleClearPhotoProgress}
            onClose={() => setSelectedModalState(null)}
            onJumpToSpot={handleJumpToSpot}
            onComparePair={handleComparePair}
            onLogObservation={handleLogObservation}
            onTakeNote={handleQuickNoteForSpecies}
            onJumpToEcology={handleJumpToEcology}
            onJumpToTaxonomy={handleJumpToTaxonomy}
            onJumpToDragonflyCompare={handleJumpToDragonflyCompare}
            onJumpToLiterature={handleJumpToLiterature}
            onSelectOfficialSpecies={handleOpenOfficialSpecies}
            onShowOnMap={handleShowSpeciesOnMap}
            trips={fieldTrips}
            activeTripId={activeTripId}
            onSetActiveTripId={setActiveTripId}
            onCreateTrip={handleCreateTrip}
            onUpsertTripEntry={handleUpsertTripEntry}
            onRemoveTripEntry={handleRemoveTripEntry}
            onEnrichRecentSpecies={handleEnrichRecentSpecies}
            onOpenGlossary={handleOpenGlossary}
          />
        )}

      {/* Bilingual Natural History Dictionary & Comparative Morphology Modal */}
      {isUnlocked && glossaryModalOpts && (
        <BioGlossaryModal
          {...glossaryModalOpts}
          onClose={() => setGlossaryModalOpts(null)}
        />
      )}

      {/* Recently Viewed Species & Quick Review Modal */}
      {isUnlocked && recentModalOpen && (
        <RecentSpeciesModal
          records={recentSpecies}
          activeTrip={activeTrip}
          onClose={() => setRecentModalOpen(false)}
          onOpenRecentSpecies={handleOpenRecentRecord}
          onTogglePin={(key) =>
            setRecentSpecies((prev) => togglePinRecentSpecies(prev, key))
          }
          onRemoveRecent={(key) =>
            setRecentSpecies((prev) => removeRecentSpecies(prev, key))
          }
          onClearUnpinned={() =>
            setRecentSpecies((prev) => clearUnpinnedRecentSpecies(prev))
          }
          onQuickAddToActiveTrip={
            activeTrip
              ? (payload) => handleUpsertTripEntry(activeTrip.id, payload)
              : undefined
          }
        />
      )}
    </div>
  );
}
