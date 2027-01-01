import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  Bird,
  BookOpen,
  Bug,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Circle,
  Clock,
  Compass,
  Database,
  ExternalLink,
  FileText,
  GitCompare,
  Layers,
  Loader2,
  MapPin,
  Minus,
  NotebookPen,
  Plus,
  PlusCircle,
  Ruler,
  Search,
  ShieldCheck,
  Sprout,
  Tag,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { ACTIVITY_META, MONTH_LABELS } from '../../data/constants';
import {
  fetchGbifHKStats,
  resolveGbifTaxonKeyByScientificName,
} from '../../services/gbif';
import {
  fetchSpeciesRecentHK,
  fetchSpeciesSeasonalityHK,
  fetchTaiwanCommonName,
  resolveINatTaxonByScientificName,
  type ResolvedINatTaxon,
} from '../../services/inaturalist';
import {
  lookupCountryMeta,
  type CustomGbifRegionBatch,
} from '../../services/regionRegistry';
import {
  buildOfficialRecordForDragonflyProfile,
  findBeamanMadgeBirdAccount,
  findButterflyMonographAccounts,
  findCnBirdAccount,
  findCnButterflyGenusProfile,
  findCnDragonflyAccount,
  findCnSpiderAccount,
  findCollinsBirdAccount,
  findDragonflyBookAccount,
  findDragonflyComparisonsForSpecies,
  findDragonflyProfile,
  findEBirdSightingsForSpecies,
  findEBirdTaxonForSpecies,
  findHkbihProfile,
  findHkButterflyNoteAccounts,
  findHkuLarvaAccountForSpecies,
  findHkuReptileAccountForSpecies,
  findHkscBirdAccount,
  findLiteratureEntryForSpecies,
  findOdonataClassicAccounts,
  findOfficialSpeciesForCurated,
  findReelsAssessmentForSpecies,
  findTwButterflyAccount,
  getEcologicalRelationsForInsect,
  loadAllOfficialBiodiversity,
  loadCnBirdsIndex,
  loadCnButterfliesIndex,
  loadCnButterflyMonographs,
  loadCnDragonfliesIndex,
  loadCnOdonataClassics,
  loadCnSpidersIndex,
  loadCollinsBirdsBundle,
  loadDragonflyBooksIndex,
  loadDragonflyGuide,
  loadEBirdHKBundle,
  loadHkbihProfiles,
  loadHkButterflyNotes,
  loadHkuOdonataLarvaeIndex,
  loadHkuOdonataLarvaePhotos,
  loadHkuReptilesIndex,
  loadHkuReptilesPhotos,
  loadJidfDragonflyIndex,
  loadLiteratureIndex,
  loadTwButterfliesBundle,
  loadWorldBirdMonographs,
} from '../../services/officialChecklist';
import {
  getTagsForSpecies,
  SUGGESTED_SPECIES_TAGS,
} from '../../services/speciesTagsStorage';
import {
  DETECTION_METHOD_LABELS,
  findEntryInTrip,
  type CreateFieldTripInput,
  type UpsertTripSpeciesInput,
} from '../../services/fieldTripStorage';
import { getSpeciesPhotoSummary } from '../../services/speciesPhotoProgressStorage';
import type { BioGlossaryModalProps } from '../common/BioGlossaryModal';
import type {
  BeamanMadgeSpeciesAccount,
  Citation,
  ClassicMonographSpeciesAccount,
  CnBirdAccount,
  CnButterflyGenusProfile,
  CnDragonflySpeciesAccount,
  CnSpiderSpeciesAccount,
  CollinsBirdSpeciesAccount,
  DragonflyBookSpeciesAccount,
  DragonflyGuideBundle,
  DragonflyGuideProfile,
  DragonflyVsComparison,
  EBirdHKBundle,
  EBirdSightingRecord,
  EBirdTaxonMeta,
  EcoSpot,
  EcologyJumpRequest,
  FieldTrip,
  FieldTripDetectionMethod,
  GbifHKStats,
  HkbihCompactProfile,
  HkbihProfilesBundle,
  HkButterflyNoteSpeciesAccount,
  HkuOdonataLarvaAccount,
  HkuReptileAccount,
  HkscBirdAccount,
  HostCategory,
  HostRelationRecord,
  INatObservationRecord,
  JidfDragonflyIndexBundle,
  LiteratureJumpRequest,
  OfficialChecklistSpecies,
  ReelsSpeciesAssessment,
  Species,
  SpeciesLiteratureEntry,
  SpeciesMapFocusRequest,
  SpeciesPhotoProgressMap,
  SpeciesTagsMap,
  TaxonomyFilterJumpRequest,
  TwButterflySpeciesAccount,
} from '../../types/biodiversity';
import {
  CitationList,
  HabitatBadge,
  IucnBadge,
  LegalBadge,
  SensitivityNotice,
  TaxonBadge,
  VerifiedPhotoBox,
} from '../common/Badges';
import { CollapsibleDetailCard } from '../common/CollapsibleDetailCard';
import { SpeciesAudioSection } from '../common/SpeciesAudioSection';
import { isVocalSpeciesTaxon } from '../../services/soundRecordings';

interface SpeciesDetailModalProps {
  species?: Species | null;
  officialSpecies?: OfficialChecklistSpecies | null;
  activeRegion?: string;
  customRegionBatches?: CustomGbifRegionBatch[];
  spots: EcoSpot[];
  allSpecies: Species[];
  speciesTagsMap?: SpeciesTagsMap;
  photoProgressMap?: SpeciesPhotoProgressMap;
  onAddSpeciesTag?: (scientificName: string, rawTag: string) => void;
  onRemoveSpeciesTag?: (scientificName: string, tag: string) => void;
  onToggleSpeciesTag?: (scientificName: string, tag: string) => void;
  onTogglePhotoTrait?: (scientificName: string, trait: string) => void;
  onClearPhotoProgress?: (scientificName: string) => void;
  onClose: () => void;
  onJumpToSpot: (spotId: string) => void;
  onComparePair: (leftId: string, rightId: string) => void;
  onLogObservation: (payload: {
    speciesId?: string;
    speciesName: string;
    scientificName: string;
  }) => void;
  onTakeNote?: (payload: {
    speciesId?: string;
    speciesName: string;
    scientificName: string;
  }) => void;
  onJumpToEcology?: (req: EcologyJumpRequest) => void;
  onJumpToTaxonomy?: (req: TaxonomyFilterJumpRequest) => void;
  onJumpToDragonflyCompare?: (vsId: string) => void;
  onJumpToLiterature?: (req: LiteratureJumpRequest) => void;
  onSelectOfficialSpecies?: (item: OfficialChecklistSpecies) => void;
  onShowOnMap?: (req: SpeciesMapFocusRequest) => void;
  trips?: FieldTrip[];
  activeTripId?: string | null;
  onSetActiveTripId?: (tripId: string | null) => void;
  onCreateTrip?: (input: CreateFieldTripInput) => FieldTrip;
  onUpsertTripEntry?: (tripId: string, payload: UpsertTripSpeciesInput) => void;
  onRemoveTripEntry?: (tripId: string, entryIdOrSciName: string) => void;
  onEnrichRecentSpecies?: (
    scientificName: string,
    patch: { twName?: string; thumbnailUrl?: string }
  ) => void;
  onOpenGlossary?: (opts?: Omit<BioGlossaryModalProps, 'onClose'>) => void;
}

type TaxonRankKey = 'phylum' | 'class' | 'order' | 'family' | 'genus';

const ALL_DETAIL_SECTION_IDS = [
  'overview',
  'formerNames',
  'regionalProfile',
  'personalTags',
  'photoProgress',
  'officialTree',
  'dragonflyBooks',
  'cnDragonfly',
  'odonataClassics',
  'hkuOdonataLarva',
  'hkuReptile',
  'cnSpider',
  'reelsAssessment',
  'hkbih',
  'literature',
  'audio',
  'ebird',
  'hkscBird',
  'cnBird',
  'collinsBird',
  'beamanMadgeBird',
  'twButterfly',
  'hkButterflyNotes',
  'butterflyMonographs',
  'cnButterflyGenus',
  'curatedTraits',
  'hkDragonflyGuide',
  'synonyms',
  'hostRelations',
  'seasonality',
  'spots',
  'similar',
  'liveDatabases',
  'citations',
] as const;

type DetailSectionId = (typeof ALL_DETAIL_SECTION_IDS)[number];

const DEFAULT_OPEN_SECTIONS: Partial<Record<DetailSectionId, boolean>> = {
  overview: true,
};

export function SpeciesDetailModal({
  species,
  officialSpecies,
  activeRegion = 'HK',
  customRegionBatches = [],
  spots,
  allSpecies,
  speciesTagsMap = {},
  photoProgressMap = {},
  onAddSpeciesTag,
  onRemoveSpeciesTag,
  onToggleSpeciesTag,
  onTogglePhotoTrait,
  onClearPhotoProgress,
  onClose,
  onJumpToSpot,
  onComparePair,
  onLogObservation,
  onTakeNote,
  onJumpToEcology,
  onJumpToTaxonomy,
  onJumpToDragonflyCompare,
  onJumpToLiterature,
  onSelectOfficialSpecies,
  onShowOnMap,
  trips = [],
  activeTripId = null,
  onSetActiveTripId,
  onCreateTrip,
  onUpsertTripEntry,
  onRemoveTripEntry,
  onEnrichRecentSpecies,
  onOpenGlossary,
}: SpeciesDetailModalProps) {
  const [customTagInput, setCustomTagInput] = useState('');
  const [tripPanelOpen, setTripPanelOpen] = useState(false);
  const [selectedTargetTripId, setSelectedTargetTripId] = useState<string>(
    () => activeTripId ?? trips[0]?.id ?? '__new__'
  );
  const [quickTripCount, setQuickTripCount] = useState(1);
  const [quickTripMethod, setQuickTripMethod] =
    useState<FieldTripDetectionMethod>('seen');
  const [quickTripNote, setQuickTripNote] = useState('');
  const [newTripTitle, setNewTripTitle] = useState('');
  const [newTripLocation, setNewTripLocation] = useState('');
  const [newTripDate, setNewTripDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [tripToast, setTripToast] = useState<string | null>(null);
  const [recentObs, setRecentObs] = useState<INatObservationRecord[]>([]);
  const [totalINatHK, setTotalINatHK] = useState<number | null>(null);
  const [resolvedINat, setResolvedINat] = useState<ResolvedINatTaxon | null>(
    null
  );
  const [histogram, setHistogram] = useState<Record<number, number> | null>(
    null
  );
  const [gbifStats, setGbifStats] = useState<GbifHKStats | null>(null);
  const [twNameInfo, setTwNameInfo] = useState<{
    name: string;
    source: string;
  } | null>(null);
  const [loadingTwName, setLoadingTwName] = useState(false);
  const [loadingLive, setLoadingLive] = useState(true);
  const [liveError, setLiveError] = useState<string | null>(null);

  // Auto-resolve AFCD official taxonomy record when opened from a curated species (e.g. Map)
  const [autoOfficial, setAutoOfficial] =
    useState<OfficialChecklistSpecies | null>(null);

  // Interactive Taxonomic Tree sibling members panel
  const [expandedRank, setExpandedRank] = useState<TaxonRankKey | null>(null);
  const [allAnimalia, setAllAnimalia] = useState<
    OfficialChecklistSpecies[] | null
  >(null);
  const [loadingSiblings, setLoadingSiblings] = useState(false);
  const [siblingSearch, setSiblingSearch] = useState('');

  // Part II Ecological Host Relations (loaded for insects)
  const [hostRelations, setHostRelations] = useState<{
    plantHosts: HostRelationRecord[];
    storedProducts: HostRelationRecord[];
    naturalEnemies: HostRelationRecord[];
    vertebrateHosts: HostRelationRecord[];
  } | null>(null);
  const [loadingHosts, setLoadingHosts] = useState(false);

  // HK Dragonfly (hkdragonfly.com) structured guide profile & vs comparisons (for Odonata)
  const [dragonflyBundle, setDragonflyBundle] =
    useState<DragonflyGuideBundle | null>(null);
  const [dragonflyProfile, setDragonflyProfile] =
    useState<DragonflyGuideProfile | null>(null);
  const [dragonflyComparisons, setDragonflyComparisons] = useState<
    DragonflyVsComparison[]
  >([]);
  const [dragonflyBookAccount, setDragonflyBookAccount] =
    useState<DragonflyBookSpeciesAccount | null>(null);
  const [jidfIndex, setJidfIndex] =
    useState<JidfDragonflyIndexBundle | null>(null);
  const [reelsAssessment, setReelsAssessment] =
    useState<ReelsSpeciesAssessment | null>(null);
  const [hkuLarvaAccount, setHkuLarvaAccount] =
    useState<HkuOdonataLarvaAccount | null>(null);
  const [hkuLarvaPhotosById, setHkuLarvaPhotosById] = useState<Record<
    string,
    string
  > | null>(null);
  const [loadingHkuLarvaPhotos, setLoadingHkuLarvaPhotos] = useState(false);
  const [showHkuLarvaPhotos, setShowHkuLarvaPhotos] = useState(false);
  const [zoomedHkuLarvaPhoto, setZoomedHkuLarvaPhoto] = useState<{
    title: string;
    subtitle: string;
    dataUri: string;
  } | null>(null);
  const [hkuReptileAccount, setHkuReptileAccount] =
    useState<HkuReptileAccount | null>(null);
  const [hkuReptilePhotosById, setHkuReptilePhotosById] = useState<Record<
    string,
    string
  > | null>(null);
  const [loadingHkuReptilePhotos, setLoadingHkuReptilePhotos] = useState(false);
  const [showHkuReptilePhotos, setShowHkuReptilePhotos] = useState(false);

  // HKBIH (bih.gov.hk) official structured species profile (for all 15 groups)
  const [hkbihBundle, setHkbihBundle] = useState<HkbihProfilesBundle | null>(
    null
  );
  const [hkbihProfile, setHkbihProfile] = useState<HkbihCompactProfile | null>(
    null
  );

  // Hong Kong Biodiversity Newsletter (Issues 1–28) bidirectional excerpts
  const [literatureEntry, setLiteratureEntry] =
    useState<SpeciesLiteratureEntry | null>(null);

  // eBird Hong Kong official taxonomy, 14-day sightings & optional EBD monthly freq (for Aves)
  const [ebirdBundle, setEBirdBundle] = useState<EBirdHKBundle | null>(null);
  const [ebirdTaxon, setEBirdTaxon] = useState<EBirdTaxonMeta | null>(null);
  const [ebirdSightings, setEBirdSightings] = useState<EBirdSightingRecord[]>(
    []
  );
  const [cnSpiderAccount, setCnSpiderAccount] =
    useState<CnSpiderSpeciesAccount | null>(null);
  const [cnDragonflyAccount, setCnDragonflyAccount] =
    useState<CnDragonflySpeciesAccount | null>(null);
  const [hkscBirdAccount, setHkscBirdAccount] =
    useState<HkscBirdAccount | null>(null);
  const [cnBirdAccount, setCnBirdAccount] = useState<CnBirdAccount | null>(null);
  const [cnButterflyGenusProfile, setCnButterflyGenusProfile] =
    useState<CnButterflyGenusProfile | null>(null);
  const [collinsBirdAccount, setCollinsBirdAccount] =
    useState<CollinsBirdSpeciesAccount | null>(null);
  const [twButterflyAccount, setTwButterflyAccount] =
    useState<TwButterflySpeciesAccount | null>(null);
  const [beamanMadgeAccount, setBeamanMadgeAccount] =
    useState<BeamanMadgeSpeciesAccount | null>(null);
  const [hkButterflyNotes, setHkButterflyNotes] = useState<
    HkButterflyNoteSpeciesAccount[]
  >([]);
  const [odonataClassicAccounts, setOdonataClassicAccounts] = useState<
    ClassicMonographSpeciesAccount[]
  >([]);
  const [butterflyMonoAccounts, setButterflyMonoAccounts] = useState<
    ClassicMonographSpeciesAccount[]
  >([]);
  const [openSections, setOpenSections] = useState<
    Partial<Record<DetailSectionId, boolean>>
  >(() => ({ ...DEFAULT_OPEN_SECTIONS }));

  const activeOfficial = officialSpecies ?? autoOfficial;

  const isSectionOpen = (id: DetailSectionId) => Boolean(openSections[id]);
  const toggleSection = (id: DetailSectionId) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };
  const expandAllSections = () => {
    const next: Partial<Record<DetailSectionId, boolean>> = {};
    for (const id of ALL_DETAIL_SECTION_IDS) next[id] = true;
    setOpenSections(next);
  };
  const collapseAllSections = () => {
    setOpenSections({});
  };

  const primaryTitle =
    species?.zhName ||
    activeOfficial?.zhName ||
    activeOfficial?.scientificName ||
    '';
  const secondaryEn = species?.enName || activeOfficial?.enName || '';
  const scientificName =
    species?.scientificName || activeOfficial?.scientificName || '';
  const isVocalTaxon = useMemo(
    () =>
      isVocalSpeciesTaxon({
        kingdom: activeOfficial?.kingdom,
        className: activeOfficial?.className,
        order: activeOfficial?.order,
        family: activeOfficial?.family,
        taxonGroup: species?.taxonGroup,
      }),
    [
      activeOfficial?.kingdom,
      activeOfficial?.className,
      activeOfficial?.order,
      activeOfficial?.family,
      species?.taxonGroup,
    ]
  );

  useEffect(() => {
    setOpenSections({ ...DEFAULT_OPEN_SECTIONS });
  }, [scientificName, species?.id]);
  const isInsect =
    species?.taxonGroup === 'insects' ||
    activeOfficial?.sourceKind === 'afcd_insects_2nd_ed';
  const isBird =
    species?.taxonGroup === 'birds' ||
    activeOfficial?.className === 'Aves' ||
    activeOfficial?.sourceKind === 'ebird' ||
    activeOfficial?.sourceKind === 'cn_birds_handbook' ||
    activeOfficial?.sourceKind === 'collins_world_birds';

  const effectiveRegionCode = (
    activeOfficial?.regionCode ||
    activeRegion ||
    'HK'
  ).toUpperCase();
  const regionMeta = useMemo(
    () => lookupCountryMeta(effectiveRegionCode, customRegionBatches),
    [effectiveRegionCode, customRegionBatches]
  );

  // Extract structured former/historical name references (e.g. AFCD 2011 Hong Kong Dragonfly book)
  const formerNameNotes = useMemo(() => {
    const syns = activeOfficial?.synonyms ?? [];
    return syns.filter((s) =>
      /^(舊中文名|舊學名|舊科名|原表拼寫)/.test(s.trim())
    );
  }, [activeOfficial?.synonyms]);

  const linkedSpots = species
    ? spots.filter((s) => species.hotspotIds.includes(s.id))
    : [];

  useEffect(() => {
    setExpandedRank(null);
    setSiblingSearch('');
    if (officialSpecies || !species) {
      setAutoOfficial(null);
      return;
    }
    let cancelled = false;
    findOfficialSpeciesForCurated(species.id, species.scientificName)
      .then((found) => {
        if (!cancelled) setAutoOfficial(found);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [officialSpecies, species]);

  async function handleToggleTaxonRank(rank: TaxonRankKey) {
    if (expandedRank === rank) {
      setExpandedRank(null);
      setSiblingSearch('');
      return;
    }
    setExpandedRank(rank);
    setSiblingSearch('');
    if (!allAnimalia) {
      setLoadingSiblings(true);
      try {
        const list = await loadAllOfficialBiodiversity();
        setAllAnimalia(list);
      } catch {
        setAllAnimalia([]);
      } finally {
        setLoadingSiblings(false);
      }
    }
  }

  const siblingMembers = useMemo(() => {
    if (!expandedRank || !activeOfficial || !allAnimalia) return [];
    return allAnimalia.filter((item) => {
      if (item.phylum !== activeOfficial.phylum) return false;
      if (expandedRank === 'phylum') return true;
      if (item.className !== activeOfficial.className) return false;
      if (expandedRank === 'class') return true;
      if (item.order !== activeOfficial.order) return false;
      if (expandedRank === 'order') return true;
      if (item.family !== activeOfficial.family) return false;
      if (expandedRank === 'family') return true;
      return item.genus === activeOfficial.genus;
    });
  }, [expandedRank, activeOfficial, allAnimalia]);

  const filteredSiblings = useMemo(() => {
    const q = siblingSearch.trim().toLowerCase();
    if (!q) return siblingMembers;
    return siblingMembers.filter((m) =>
      `${m.zhName} ${m.scientificName} ${m.enName} ${m.family} ${m.familyZh} ${m.genus} ${m.genusZh}`
        .toLowerCase()
        .includes(q)
    );
  }, [siblingMembers, siblingSearch]);

  function buildJumpPayloadForRank(
    rank: TaxonRankKey,
    rec: OfficialChecklistSpecies
  ): TaxonomyFilterJumpRequest {
    if (rank === 'phylum') return { phylum: rec.phylum };
    if (rank === 'class')
      return { phylum: rec.phylum, className: rec.className };
    if (rank === 'order')
      return {
        phylum: rec.phylum,
        className: rec.className,
        order: rec.order,
      };
    if (rank === 'family')
      return {
        phylum: rec.phylum,
        className: rec.className,
        order: rec.order,
        family: rec.family,
      };
    return {
      phylum: rec.phylum,
      className: rec.className,
      order: rec.order,
      family: rec.family,
      genus: rec.genus,
    };
  }

  function getBestEcologyTab(): HostCategory {
    if (!hostRelations) return 'plant';
    const counts: Array<[HostCategory, number]> = [
      ['plant', hostRelations.plantHosts.length],
      ['enemies', hostRelations.naturalEnemies.length],
      ['stored', hostRelations.storedProducts.length],
      ['vertebrates', hostRelations.vertebrateHosts.length],
    ];
    counts.sort((a, b) => b[1] - a[1]);
    return counts[0][0];
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Load live iNaturalist & GBIF Hong Kong data (curated IDs OR dynamic resolution by scientific name)
  useEffect(() => {
    if (!scientificName) return;
    let cancelled = false;
    setLoadingLive(true);
    setLiveError(null);
    setRecentObs([]);
    setTotalINatHK(null);
    setResolvedINat(null);
    setHistogram(null);
    setGbifStats(null);

    async function loadLive() {
      const errors: string[] = [];

      // 1) Resolve / fetch iNaturalist (region-aware place_id: HK=7613, VN=6847, or imported country)
      let resolvedInatIdForTw: number | null = null;
      try {
        let inatId =
          species?.inatTaxonId ?? activeOfficial?.inatTaxonId ?? null;
        if (!inatId) {
          const resolved = await resolveINatTaxonByScientificName(scientificName);
          if (cancelled) return;
          setResolvedINat(resolved);
          inatId = resolved?.id ?? null;
        }
        resolvedInatIdForTw = inatId;
        if (inatId) {
          const targetPlaceId = regionMeta.inatPlaceId ?? 7613;
          const [recentRes, histRes] = await Promise.allSettled([
            fetchSpeciesRecentHK(inatId, 8, targetPlaceId),
            fetchSpeciesSeasonalityHK(inatId, targetPlaceId),
          ]);
          if (!cancelled) {
            if (recentRes.status === 'fulfilled') {
              setRecentObs(recentRes.value.observations);
              setTotalINatHK(recentRes.value.totalResults);
            } else {
              errors.push(`iNaturalist ${regionMeta.zhName}近期觀察暫未能連線`);
            }
            if (histRes.status === 'fulfilled') {
              setHistogram(histRes.value);
            }
          }
        }
      } catch {
        errors.push('iNaturalist 學名查詢暫未能連線');
      }

      // 1b) Fetch authoritative Taiwan Chinese common name (applies to ALL species across all regions)
      if (!cancelled) {
        if (activeOfficial?.zhNameTw) {
          setTwNameInfo({
            name: activeOfficial.zhNameTw,
            source:
              activeOfficial.sourceKind === 'vn_odonata_checklist'
                ? '越南蜻蜓名錄 (TW) / iNaturalist'
                : '名錄紀錄 (TW)',
          });
          setLoadingTwName(false);
        } else {
          setLoadingTwName(true);
          fetchTaiwanCommonName(scientificName, resolvedInatIdForTw)
            .then((res) => {
              if (!cancelled) setTwNameInfo(res);
            })
            .catch(() => {
              if (!cancelled) setTwNameInfo(null);
            })
            .finally(() => {
              if (!cancelled) setLoadingTwName(false);
            });
        }
      }

      // 2) Resolve / fetch GBIF (region-aware country code)
      try {
        let gbifKey =
          species?.gbifTaxonKey ?? activeOfficial?.gbifTaxonKey ?? null;
        if (!gbifKey) {
          gbifKey = await resolveGbifTaxonKeyByScientificName(scientificName);
        }
        if (gbifKey && !cancelled) {
          const stats = await fetchGbifHKStats(
            gbifKey,
            regionMeta.gbifCountryCode
          );
          if (!cancelled) setGbifStats(stats);
        }
      } catch {
        errors.push(`GBIF ${regionMeta.zhName}統計暫未能連線`);
      }

      if (!cancelled) {
        if (errors.length > 0) setLiveError(errors.join('；'));
        setLoadingLive(false);
      }
    }

    setTwNameInfo(
      activeOfficial?.zhNameTw
        ? {
            name: activeOfficial.zhNameTw,
            source:
              activeOfficial.sourceKind === 'vn_odonata_checklist'
                ? '越南蜻蜓名錄 (TW) / iNaturalist'
                : '名錄紀錄 (TW)',
          }
        : null
    );
    loadLive();
    return () => {
      cancelled = true;
    };
  }, [
    species?.inatTaxonId,
    species?.gbifTaxonKey,
    activeOfficial?.inatTaxonId,
    activeOfficial?.gbifTaxonKey,
    activeOfficial?.zhNameTw,
    activeOfficial?.sourceKind,
    scientificName,
    regionMeta.inatPlaceId,
    regionMeta.gbifCountryCode,
    regionMeta.zhName,
  ]);

  // Load Part II Ecological Relations for insects
  useEffect(() => {
    if (!isInsect || !scientificName) {
      setHostRelations(null);
      return;
    }
    let cancelled = false;
    setLoadingHosts(true);
    getEcologicalRelationsForInsect(scientificName)
      .then((rel) => {
        if (!cancelled) setHostRelations(rel);
      })
      .catch(() => {
        if (!cancelled) setHostRelations(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingHosts(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isInsect, scientificName]);

  // Load HK Dragonfly Guide profile when viewing an Odonata species
  const isOdonata =
    activeOfficial?.order === 'Odonata' ||
    species?.id === 'crimson-dropwing';

  useEffect(() => {
    if (!isOdonata || !scientificName) {
      setDragonflyProfile(null);
      setDragonflyComparisons([]);
      setDragonflyBookAccount(null);
      setReelsAssessment(null);
      setHkuLarvaAccount(null);
      setShowHkuLarvaPhotos(false);
      return;
    }
    let cancelled = false;
    loadDragonflyGuide()
      .then((bundle) => {
        if (cancelled) return;
        setDragonflyBundle(bundle);
        const found = findDragonflyProfile(bundle, scientificName, primaryTitle);
        setDragonflyProfile(found);
        setDragonflyComparisons(
          found ? findDragonflyComparisonsForSpecies(bundle, found) : []
        );
      })
      .catch(() => {
        if (!cancelled) {
          setDragonflyProfile(null);
          setDragonflyComparisons([]);
        }
      });

    loadDragonflyBooksIndex()
      .then((booksIdx) => {
        if (cancelled) return;
        setDragonflyBookAccount(
          findDragonflyBookAccount(
            booksIdx,
            scientificName,
            activeOfficial?.synonyms
          )
        );
      })
      .catch(() => {
        if (!cancelled) setDragonflyBookAccount(null);
      });

    loadJidfDragonflyIndex()
      .then((jidf) => {
        if (cancelled) return;
        setJidfIndex(jidf);
        setReelsAssessment(
          findReelsAssessmentForSpecies(
            jidf,
            scientificName,
            activeOfficial?.synonyms
          )
        );
      })
      .catch(() => {
        if (!cancelled) setReelsAssessment(null);
      });

    loadCnDragonfliesIndex()
      .then((cnDf) => {
        if (cancelled) return;
        setCnDragonflyAccount(
          findCnDragonflyAccount(cnDf, scientificName, activeOfficial?.synonyms)
        );
      })
      .catch(() => {
        if (!cancelled) setCnDragonflyAccount(null);
      });

    loadCnOdonataClassics()
      .then((classics) => {
        if (cancelled) return;
        setOdonataClassicAccounts(
          findOdonataClassicAccounts(
            classics,
            scientificName,
            activeOfficial?.synonyms
          )
        );
      })
      .catch(() => {
        if (!cancelled) setOdonataClassicAccounts([]);
      });

    loadHkuOdonataLarvaeIndex()
      .then((hkuIdx) => {
        if (cancelled) return;
        setHkuLarvaAccount(
          findHkuLarvaAccountForSpecies(
            hkuIdx,
            scientificName,
            activeOfficial?.synonyms
          )
        );
        setShowHkuLarvaPhotos(false);
      })
      .catch(() => {
        if (!cancelled) setHkuLarvaAccount(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOdonata, scientificName, primaryTitle, activeOfficial?.synonyms]);

  // Load Chinese Spiders Atlas account when viewing any spider species (Araneae)
  const isSpider =
    activeOfficial?.order === 'Araneae' ||
    activeOfficial?.sourceKind === 'cn_spiders_atlas';

  useEffect(() => {
    if (!isSpider || !scientificName) {
      setCnSpiderAccount(null);
      return;
    }
    let cancelled = false;
    loadCnSpidersIndex()
      .then((cnSp) => {
        if (cancelled) return;
        setCnSpiderAccount(
          findCnSpiderAccount(cnSp, scientificName, activeOfficial?.synonyms)
        );
      })
      .catch(() => {
        if (!cancelled) setCnSpiderAccount(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isSpider, scientificName, activeOfficial?.synonyms]);

  // Load HKU Reptiles of Hong Kong account when viewing any reptile species (Reptilia)
  const isReptile =
    activeOfficial?.className === 'Reptilia' ||
    activeOfficial?.sourceKind === 'hku_reptiles' ||
    species?.taxonGroup === 'reptiles';

  useEffect(() => {
    if (!isReptile || !scientificName) {
      setHkuReptileAccount(null);
      setShowHkuReptilePhotos(false);
      return;
    }
    let cancelled = false;
    loadHkuReptilesIndex()
      .then((hkuRep) => {
        if (cancelled) return;
        setHkuReptileAccount(
          findHkuReptileAccountForSpecies(
            hkuRep,
            scientificName,
            activeOfficial?.synonyms
          )
        );
        setShowHkuReptilePhotos(false);
      })
      .catch(() => {
        if (!cancelled) setHkuReptileAccount(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isReptile, scientificName, activeOfficial?.synonyms]);

  async function handleOpenSimilarDragonfly(zhOrSci: string) {
    if (!onSelectOfficialSpecies) return;
    try {
      const [all, guide] = await Promise.all([
        loadAllOfficialBiodiversity().catch(
          () => [] as OfficialChecklistSpecies[]
        ),
        dragonflyBundle
          ? Promise.resolve(dragonflyBundle)
          : loadDragonflyGuide().catch(() => null),
      ]);
      const targetProfile = guide
        ? findDragonflyProfile(guide, zhOrSci, zhOrSci)
        : null;
      const officialHit = all.find(
        (m) =>
          (targetProfile?.afcdSpeciesId &&
            m.id === targetProfile.afcdSpeciesId) ||
          (targetProfile &&
            m.scientificName.toLowerCase() ===
              targetProfile.scientificName.toLowerCase()) ||
          m.zhName === zhOrSci ||
          m.scientificName.toLowerCase() === zhOrSci.toLowerCase()
      );
      if (officialHit) {
        onSelectOfficialSpecies(officialHit);
      } else if (targetProfile) {
        onSelectOfficialSpecies(
          buildOfficialRecordForDragonflyProfile(targetProfile)
        );
      }
    } catch {
      // ignore
    }
  }

  const maxHistCount = histogram
    ? Math.max(1, ...Object.values(histogram))
    : 1;

  // Build consolidated official citations
  const officialCitations: Citation[] = [];
  if (activeOfficial?.sourceKind === 'afcd_insects_2nd_ed') {
    officialCitations.push({
      title: activeOfficial.isPart2Fallback
        ? `劉紹基（2025）。《香港昆蟲名錄 第二版》Part II 生態附錄（第 ${activeOfficial.pdfPage ?? '?'} 頁）`
        : `劉紹基（2025）。《香港昆蟲名錄 第二版》Part I（第 ${activeOfficial.pdfPage ?? '?'} 頁）`,
      publisher: '漁農自然護理署 (AFCD) · ISBN 978-988-70800-0-8',
      url: 'https://www.afcd.gov.hk/tc_chi/quarantine/qua_plants/files/Checklist_2nd_Edition.pdf',
    });
    if (activeOfficial.zhName && activeOfficial.zhNameSource) {
      const isAfcd = activeOfficial.zhNameSource.includes('AFCD');
      const isWiki = activeOfficial.zhNameSource.includes('Wikipedia');
      officialCitations.push({
        title: `中文俗名出處（${activeOfficial.zhName}）：${activeOfficial.zhNameSource}`,
        publisher: isAfcd
          ? '漁農自然護理署 (data.gov.hk)'
          : isWiki
            ? '中文維基百科 (zh-hk)'
            : 'iNaturalist',
        url: isAfcd
          ? 'https://data.gov.hk/tc-data/dataset/hk-afcd-afcdlist-checklist-of-biodiversity'
          : isWiki
            ? `https://zh.wikipedia.org/zh-hk/${encodeURIComponent(activeOfficial.zhName)}`
            : `https://www.inaturalist.org/search?q=${encodeURIComponent(activeOfficial.scientificName)}`,
      });
    }
  } else if (activeOfficial?.sourceKind === 'afcd_csv') {
    officialCitations.push({
      title: `香港生物多樣性物種名錄 — ${activeOfficial.checklistZh || activeOfficial.checklistEn || '動物名錄'}`,
      publisher: '漁農自然護理署 (data.gov.hk)',
      url: 'https://data.gov.hk/tc-data/dataset/hk-afcd-afcdlist-checklist-of-biodiversity',
    });
  } else if (activeOfficial?.sourceKind === 'ebird') {
    officialCitations.push({
      title: `eBird 香港鳥類名錄與 Clements 分類系統（${activeOfficial.ebirdSpeciesCode || scientificName}）`,
      publisher: 'Cornell Lab of Ornithology (eBird)',
      url: activeOfficial.ebirdSpeciesCode
        ? `https://ebird.org/species/${activeOfficial.ebirdSpeciesCode}/HK`
        : 'https://ebird.org/region/HK',
    });
  } else if (activeOfficial?.sourceKind === 'inat_hk') {
    officialCitations.push({
      title: `iNaturalist ${regionMeta.zhName}物種檔案（${scientificName}）`,
      publisher: 'iNaturalist',
      url:
        activeOfficial.inatUrl ||
        (activeOfficial.inatTaxonId
          ? `https://www.inaturalist.org/taxa/${activeOfficial.inatTaxonId}`
          : `https://www.inaturalist.org/observations?place_id=${regionMeta.inatPlaceId ?? 7613}&q=${encodeURIComponent(scientificName)}`),
    });
  } else if (activeOfficial?.sourceKind === 'vn_odonata_checklist') {
    officialCitations.push({
      title: `Checklist of Vietnam Odonata (Table S1.1 · 2026-07-12, 499 species)`,
      publisher: 'Vietnam Odonata Checklist Reference',
      url:
        'https://www.gbif.org/occurrence/search?country=VN&q=' +
        encodeURIComponent(scientificName),
    });
  } else if (activeOfficial?.sourceKind === 'gbif_country') {
    officialCitations.push({
      title: `${activeOfficial.checklistZh || `GBIF ${regionMeta.zhName}名錄`}（${scientificName}）`,
      publisher: 'GBIF Backbone Taxonomy',
      url: activeOfficial.gbifTaxonKey
        ? `https://www.gbif.org/species/${activeOfficial.gbifTaxonKey}`
        : `https://www.gbif.org/occurrence/search?country=${regionMeta.gbifCountryCode}&q=${encodeURIComponent(scientificName)}`,
    });
  }
  if (ebirdTaxon && activeOfficial?.sourceKind !== 'ebird') {
    officialCitations.push({
      title: `eBird 香港官方鳥種檔案與 Bar Chart（${ebirdTaxon.c}）`,
      publisher: 'Cornell Lab of Ornithology (eBird)',
      url: `https://ebird.org/species/${ebirdTaxon.c}/HK`,
    });
  }
  if (species) {
    officialCitations.push(...species.sources);
  } else {
    officialCitations.push({
      title: `香港生物多樣性資訊站 (HKBIH) 檢索`,
      publisher: '漁農自然護理署 (AFCD)',
      url: 'https://bih.gov.hk/',
    });
  }

  const effectiveINatId =
    species?.inatTaxonId ??
    activeOfficial?.inatTaxonId ??
    resolvedINat?.id ??
    null;
  const effectiveGbifKey = species?.gbifTaxonKey ?? gbifStats?.taxonKey ?? null;
  const displayPhoto = species?.referencePhoto ?? resolvedINat?.defaultPhoto ?? null;

  const totalHostRelCount = hostRelations
    ? hostRelations.plantHosts.length +
      hostRelations.storedProducts.length +
      hostRelations.naturalEnemies.length +
      hostRelations.vertebrateHosts.length
    : 0;

  const currentTags = useMemo(
    () => getTagsForSpecies(speciesTagsMap, scientificName),
    [speciesTagsMap, scientificName]
  );

  const customOnlyTags = useMemo(
    () =>
      currentTags.filter(
        (t) =>
          !(SUGGESTED_SPECIES_TAGS as readonly string[]).includes(t)
      ),
    [currentTags]
  );

  const photoSummary = useMemo(
    () =>
      getSpeciesPhotoSummary(photoProgressMap, scientificName, {
        kingdom: activeOfficial?.kingdom,
        order: activeOfficial?.order,
        className: activeOfficial?.className,
        taxonGroup: species?.taxonGroup,
        hkbihGroupId: activeOfficial?.hkbihGroupId,
      }),
    [photoProgressMap, scientificName, activeOfficial, species]
  );

  // Resolve official HKBIH species profile (lazy-decrypted & cached)
  useEffect(() => {
    if (!scientificName) {
      setHkbihProfile(null);
      return;
    }
    let cancelled = false;
    loadHkbihProfiles()
      .then((bundle) => {
        if (cancelled) return;
        setHkbihBundle(bundle);
        const found = findHkbihProfile(
          bundle,
          scientificName,
          activeOfficial?.hkbihSpeciesId
        );
        setHkbihProfile(found);
      })
      .catch(() => {
        if (!cancelled) setHkbihProfile(null);
      });
    return () => {
      cancelled = true;
    };
  }, [scientificName, activeOfficial?.hkbihSpeciesId]);

  // Resolve 《香港物種探索》 newsletter excerpts for this species
  useEffect(() => {
    if (!scientificName) {
      setLiteratureEntry(null);
      return;
    }
    let cancelled = false;
    loadLiteratureIndex()
      .then((idx) => {
        if (cancelled) return;
        setLiteratureEntry(findLiteratureEntryForSpecies(idx, scientificName));
      })
      .catch(() => {
        if (!cancelled) setLiteratureEntry(null);
      });
    return () => {
      cancelled = true;
    };
  }, [scientificName]);

  // Resolve eBird Hong Kong taxonomy, recent 14-day sightings, Chinese Bird Handbooks (#12 + #13) & Collins World Birds (#11) for birds
  useEffect(() => {
    if (!isBird || !scientificName) {
      setEBirdTaxon(null);
      setEBirdSightings([]);
      setHkscBirdAccount(null);
      setCnBirdAccount(null);
      setCollinsBirdAccount(null);
      setBeamanMadgeAccount(null);
      return;
    }
    let cancelled = false;
    loadEBirdHKBundle()
      .then((bundle) => {
        if (cancelled) return;
        setEBirdBundle(bundle);
        const meta = findEBirdTaxonForSpecies(
          bundle,
          scientificName,
          activeOfficial?.ebirdSpeciesCode
        );
        setEBirdTaxon(meta);
        setEBirdSightings(
          meta ? findEBirdSightingsForSpecies(bundle, meta.c) : []
        );
      })
      .catch(() => {
        if (!cancelled) {
          setEBirdTaxon(null);
          setEBirdSightings([]);
        }
      });

    loadCnBirdsIndex()
      .then((birdsIdx) => {
        if (cancelled) return;
        setHkscBirdAccount(
          findHkscBirdAccount(birdsIdx, scientificName, activeOfficial?.synonyms)
        );
        setCnBirdAccount(
          findCnBirdAccount(birdsIdx, scientificName, activeOfficial?.synonyms)
        );
      })
      .catch(() => {
        if (!cancelled) {
          setHkscBirdAccount(null);
          setCnBirdAccount(null);
        }
      });

    loadCollinsBirdsBundle()
      .then((collins) => {
        if (cancelled) return;
        setCollinsBirdAccount(
          findCollinsBirdAccount(collins, scientificName, activeOfficial?.synonyms)
        );
      })
      .catch(() => {
        if (!cancelled) setCollinsBirdAccount(null);
      });

    loadWorldBirdMonographs()
      .then((wb) => {
        if (cancelled) return;
        setBeamanMadgeAccount(
          findBeamanMadgeBirdAccount(
            wb,
            scientificName,
            activeOfficial?.synonyms
          )
        );
      })
      .catch(() => {
        if (!cancelled) setBeamanMadgeAccount(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isBird, scientificName, activeOfficial?.ebirdSpeciesCode, activeOfficial?.synonyms]);

  // Resolve 《中國蝴蝶分類與鑑定》 genus-level reference & 《臺灣蝶類誌》 species account for Lepidoptera
  const isLepidoptera =
    activeOfficial?.order === 'Lepidoptera' ||
    activeOfficial?.sourceKind === 'tw_butterflies_fauna';
  useEffect(() => {
    const genusName =
      activeOfficial?.genus || scientificName.trim().split(/\s+/)[0] || '';
    if (!isLepidoptera || !genusName) {
      setCnButterflyGenusProfile(null);
      setTwButterflyAccount(null);
      setButterflyMonoAccounts([]);
      setHkButterflyNotes([]);
      return;
    }
    let cancelled = false;
    loadCnButterfliesIndex()
      .then((buttIdx) => {
        if (cancelled) return;
        setCnButterflyGenusProfile(
          findCnButterflyGenusProfile(buttIdx, genusName)
        );
      })
      .catch(() => {
        if (!cancelled) setCnButterflyGenusProfile(null);
      });
    loadTwButterfliesBundle()
      .then((twButt) => {
        if (cancelled) return;
        const hit = findTwButterflyAccount(
          twButt,
          scientificName,
          activeOfficial?.synonyms
        );
        setTwButterflyAccount(hit);
        if (hit?.zhNameTw) {
          setTwNameInfo({
            name: hit.zhNameTw,
            source: `《臺灣蝶類誌》第 ${hit.volume} 卷（林務局）`,
          });
          setLoadingTwName(false);
        }
      })
      .catch(() => {
        if (!cancelled) setTwButterflyAccount(null);
      });
    loadCnButterflyMonographs()
      .then((mono) => {
        if (cancelled) return;
        setButterflyMonoAccounts(
          findButterflyMonographAccounts(
            mono,
            scientificName,
            activeOfficial?.synonyms
          )
        );
      })
      .catch(() => {
        if (!cancelled) setButterflyMonoAccounts([]);
      });
    loadHkButterflyNotes()
      .then((notes) => {
        if (cancelled) return;
        setHkButterflyNotes(
          findHkButterflyNoteAccounts(notes, scientificName, primaryTitle)
        );
      })
      .catch(() => {
        if (!cancelled) setHkButterflyNotes([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isLepidoptera, activeOfficial?.genus, activeOfficial?.synonyms, scientificName]);

  function handleCustomTagSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = customTagInput.trim();
    if (!trimmed || !onAddSpeciesTag || !scientificName) return;
    onAddSpeciesTag(scientificName, trimmed);
    setCustomTagInput('');
  }

  // Sync resolved Taiwan name & thumbnail back into Recently Viewed cache
  useEffect(() => {
    if (!onEnrichRecentSpecies || !scientificName) return;
    const thumb =
      species?.referencePhoto?.url ||
      resolvedINat?.defaultPhoto?.url ||
      recentObs[0]?.photoUrl ||
      undefined;
    if (twNameInfo?.name || thumb) {
      onEnrichRecentSpecies(scientificName, {
        twName: twNameInfo?.name,
        thumbnailUrl: thumb,
      });
    }
  }, [
    onEnrichRecentSpecies,
    scientificName,
    twNameInfo?.name,
    species?.referencePhoto?.url,
    resolvedINat?.defaultPhoto?.url,
    recentObs,
  ]);

  const activeTrip = useMemo(
    () => trips.find((t) => t.id === activeTripId) ?? null,
    [trips, activeTripId]
  );

  const activeTripEntry = useMemo(
    () => findEntryInTrip(activeTrip, scientificName || primaryTitle),
    [activeTrip, scientificName, primaryTitle]
  );

  const targetTrip = useMemo(
    () => trips.find((t) => t.id === selectedTargetTripId) ?? null,
    [trips, selectedTargetTripId]
  );

  const targetTripEntry = useMemo(
    () => findEntryInTrip(targetTrip, scientificName || primaryTitle),
    [targetTrip, scientificName, primaryTitle]
  );

  useEffect(() => {
    if (activeTripId && trips.some((t) => t.id === activeTripId)) {
      setSelectedTargetTripId(activeTripId);
    } else if (trips.length > 0 && selectedTargetTripId === '__new__' && !tripPanelOpen) {
      setSelectedTargetTripId(trips[0].id);
    }
  }, [activeTripId, trips, selectedTargetTripId, tripPanelOpen]);

  useEffect(() => {
    if (targetTripEntry) {
      setQuickTripCount(targetTripEntry.count);
      setQuickTripMethod(targetTripEntry.method);
      setQuickTripNote(targetTripEntry.notes);
    } else {
      setQuickTripCount(1);
      setQuickTripMethod('seen');
      setQuickTripNote('');
    }
  }, [targetTripEntry, scientificName]);

  function buildTripSpeciesPayload(overrides?: {
    count?: number;
    method?: FieldTripDetectionMethod;
    notes?: string;
  }): UpsertTripSpeciesInput {
    return {
      scientificName: scientificName || primaryTitle,
      zhName: primaryTitle,
      enName: secondaryEn || undefined,
      twName: twNameInfo?.name || activeOfficial?.zhNameTw || undefined,
      curatedSpeciesId: species?.id || activeOfficial?.curatedSpeciesId,
      officialSnapshot: activeOfficial || undefined,
      taxonGroupLabel:
        activeOfficial?.classZh ||
        activeOfficial?.orderZh ||
        species?.familyZh ||
        undefined,
      orderZh: activeOfficial?.orderZh || undefined,
      family: activeOfficial?.family || species?.familyEn || undefined,
      familyZh: activeOfficial?.familyZh || species?.familyZh || undefined,
      count: overrides?.count ?? 1,
      method: overrides?.method ?? 'seen',
      notes: overrides?.notes ?? '',
    };
  }

  function handleQuickOneTapTrip() {
    if (!onUpsertTripEntry) return;
    if (!activeTrip) {
      setSelectedTargetTripId(trips[0]?.id ?? '__new__');
      setTripPanelOpen((o) => !o);
      return;
    }
    if (!activeTripEntry) {
      onUpsertTripEntry(activeTrip.id, buildTripSpeciesPayload());
      setTripToast(`已加入「${activeTrip.title}」`);
      setTimeout(() => setTripToast(null), 2400);
    } else {
      setSelectedTargetTripId(activeTrip.id);
      setTripPanelOpen((o) => !o);
    }
  }

  function handleSaveQuickTripPanel(e: React.FormEvent) {
    e.preventDefault();
    if (!onUpsertTripEntry) return;
    if (selectedTargetTripId === '__new__') {
      if (!onCreateTrip) return;
      const title = newTripTitle.trim() || newTripLocation.trim();
      if (!title) return;
      const created = onCreateTrip({
        title,
        locationName: newTripLocation.trim() || title,
        date: newTripDate,
        regionCode: effectiveRegionCode,
      });
      onSetActiveTripId?.(created.id);
      onUpsertTripEntry(
        created.id,
        buildTripSpeciesPayload({
          count: quickTripCount,
          method: quickTripMethod,
          notes: quickTripNote,
        })
      );
      setSelectedTargetTripId(created.id);
      setNewTripTitle('');
      setNewTripLocation('');
      setTripPanelOpen(false);
      setTripToast(`已建立行程「${created.title}」並加入物種`);
      setTimeout(() => setTripToast(null), 2600);
      return;
    }

    const chosen = trips.find((t) => t.id === selectedTargetTripId);
    if (!chosen) return;
    onSetActiveTripId?.(chosen.id);
    onUpsertTripEntry(
      chosen.id,
      buildTripSpeciesPayload({
        count: quickTripCount,
        method: quickTripMethod,
        notes: quickTripNote,
      })
    );
    setTripPanelOpen(false);
    setTripToast(`已更新於行程「${chosen.title}」`);
    setTimeout(() => setTripToast(null), 2400);
  }

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/60 p-2 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`${primaryTitle} 物種詳細檔案`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] shadow-2xl">
        {/* Sticky Modal Header (stacked on narrow iPhone to prevent badge/title vertical squeeze) */}
        <header className="relative flex flex-col gap-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3 sm:px-5 sm:py-4">
          <div className="min-w-0 pr-10 sm:flex-1 sm:pr-0">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
              {species && <TaxonBadge taxon={species.taxonGroup} />}
              {species && <IucnBadge status={species.iucnStatus} />}
              {species && <LegalBadge labels={species.hkProtection} />}
              {activeOfficial && (
                <span
                  className={`inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                    activeOfficial.sourceKind === 'inat_hk'
                      ? 'border-sky-500/35 bg-sky-500/12 text-sky-800 dark:text-sky-200'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Layers
                    className={`h-3 w-3 shrink-0 ${
                      activeOfficial.sourceKind === 'inat_hk'
                        ? 'text-sky-600 dark:text-sky-300'
                        : 'text-[var(--accent-primary)]'
                    }`}
                  />
                  <span className="truncate">
                    {activeOfficial.sourceKind === 'afcd_insects_2nd_ed'
                      ? activeOfficial.isPart2Fallback
                        ? `AFCD 昆蟲名錄第二版 Part II P.${activeOfficial.pdfPage}`
                        : `AFCD 昆蟲名錄第二版 P.${activeOfficial.pdfPage}`
                      : activeOfficial.sourceKind === 'hkbih'
                        ? `HKBIH 官方資料庫 · ${activeOfficial.hkbihGroupZh || activeOfficial.kingdomZh || ''}`
                        : activeOfficial.sourceKind === 'ebird'
                          ? `eBird 香港鳥類名錄${activeOfficial.ebirdSpeciesCode ? ` · ${activeOfficial.ebirdSpeciesCode}` : ''}`
                          : activeOfficial.sourceKind === 'inat_hk'
                            ? `iNat ${regionMeta.zhName}補充紀錄`
                            : activeOfficial.sourceKind === 'vn_odonata_checklist'
                              ? '🇻🇳 越南蜻蜓名錄 (2026)'
                              : activeOfficial.sourceKind === 'cn_spiders_atlas'
                                ? '《中國蜘蛛生態大圖鑑》學習種'
                                : activeOfficial.sourceKind === 'cn_dragonflies_atlas'
                                  ? '《中國蜻蜓大圖鑑》學習種'
                                  : activeOfficial.sourceKind === 'cn_birds_handbook'
                                    ? '《中國鳥類觀察手冊》學習種'
                                    : activeOfficial.sourceKind === 'collins_world_birds'
                                      ? '《Collins 世界鳥類》學習種'
                                      : activeOfficial.sourceKind === 'tw_butterflies_fauna'
                                        ? '《臺灣蝶類誌》學習種'
                                        : activeOfficial.sourceKind === 'hku_reptiles'
                                          ? 'HKU 香港爬行動物名錄補充'
                                          : activeOfficial.sourceKind === 'gbif_country'
                                ? `${regionMeta.flag} ${activeOfficial.checklistZh || `GBIF ${regionMeta.zhName}`}`
                                : `AFCD 官方名錄 · ${activeOfficial.checklistZh}`}
                  </span>
                </span>
              )}
              {hkuReptileAccount?.venomousStatus && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                    /non-venomous/i.test(hkuReptileAccount.venomousStatus)
                      ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
                      : /mildly/i.test(hkuReptileAccount.venomousStatus)
                        ? 'border-amber-500/50 bg-amber-500/15 text-amber-900 dark:text-amber-200'
                        : 'border-red-500/55 bg-red-500/15 text-red-800 dark:text-red-200'
                  }`}
                >
                  {/non-venomous/i.test(hkuReptileAccount.venomousStatus)
                    ? `✓ 無毒 (${hkuReptileAccount.venomousStatus})`
                    : /mildly/i.test(hkuReptileAccount.venomousStatus)
                      ? `⚠️ 微毒 (${hkuReptileAccount.venomousStatus})`
                      : `⚠️ 毒蛇 (${hkuReptileAccount.venomousStatus})`}
                </span>
              )}
              {activeOfficial?.zhNameSource && (
                <span className="inline-flex max-w-full items-center rounded-full border border-[var(--accent-primary)]/30 bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-primary)]">
                  <span className="truncate">
                    中文名出處：{activeOfficial.zhNameSource}
                  </span>
                </span>
              )}
            </div>

            <h2 className="mt-1.5 break-words font-serif-editorial text-xl font-bold leading-snug text-[var(--text-primary)] sm:text-2xl">
              {primaryTitle}
            </h2>
            {/* Universal Taiwan Chinese Common Name Row (applies to all species across all kingdoms & countries) */}
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="inline-flex items-center rounded bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                台灣名
              </span>
              {twNameInfo ? (
                <>
                  <span className="font-medium text-[var(--text-primary)]">
                    {twNameInfo.name}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    （{twNameInfo.source}）
                  </span>
                </>
              ) : loadingTwName ? (
                <span className="text-[11px] text-[var(--text-muted)]">
                  查詢台灣俗名中…
                </span>
              ) : (
                <span className="text-[11px] text-[var(--text-muted)]">
                  暫無台灣俗名紀錄
                </span>
              )}
            </div>
            {secondaryEn && (
              <p className="mt-0.5 break-words text-sm text-[var(--text-secondary)]">
                {secondaryEn}
              </p>
            )}
            <p className="mt-0.5 break-words text-sm text-[var(--text-secondary)]">
              <span className="font-mono-sci italic">{scientificName}</span>
              {activeOfficial?.authority ? (
                <span className="ml-1.5 text-xs text-[var(--text-muted)]">
                  {activeOfficial.authority}
                </span>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
            {onUpsertTripEntry && (
              <div className="inline-flex items-stretch overflow-hidden rounded-lg border border-teal-500/45 bg-teal-500/10">
                <button
                  type="button"
                  onClick={handleQuickOneTapTrip}
                  aria-label={
                    activeTripEntry
                      ? `已在進行中行程 ${activeTrip?.title ?? ''}，點按調整`
                      : activeTrip
                        ? `一鍵加入進行中行程 ${activeTrip.title}`
                        : '加入野外鑑定行程清單'
                  }
                  title={
                    activeTrip
                      ? activeTripEntry
                        ? `已在行程「${activeTrip.title}」內，點按修改數量／備註`
                        : `一鍵免離頁加入進行中行程「${activeTrip.title}」`
                      : '選擇或即場新建野外鑑定行程'
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    activeTripEntry
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'text-teal-800 hover:bg-teal-600 hover:text-white dark:text-teal-200'
                  }`}
                >
                  {activeTripEntry ? (
                    <>
                      <Check className="h-3.5 w-3.5 shrink-0" /> 已在行程
                    </>
                  ) : (
                    <>
                      <Compass className="h-3.5 w-3.5 shrink-0" /> 加入行程
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setTripPanelOpen((o) => !o)}
                  aria-label="展開或收起行程快選面板"
                  title="切換目標行程、即場開新行程或修改數量／備註"
                  className={`border-l px-1.5 py-1.5 transition-colors ${
                    activeTripEntry
                      ? 'border-emerald-500/50 bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'border-teal-500/35 text-teal-800 hover:bg-teal-600 hover:text-white dark:text-teal-200'
                  }`}
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      tripPanelOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>
            )}
            {onShowOnMap && scientificName && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onShowOnMap({
                    scientificName,
                    zhName: primaryTitle,
                    enName: secondaryEn || undefined,
                    inatTaxonId: effectiveINatId,
                    isBird,
                    ebirdSpeciesCode:
                      ebirdTaxon?.c || activeOfficial?.ebirdSpeciesCode,
                    locationSensitivity: species?.locationSensitivity,
                  });
                }}
                aria-label="於地圖顯示香港記錄位置"
                title="一鍵跳轉至生態地圖顯示此物種香港觀察記錄點位"
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-600 hover:text-white dark:text-emerald-300"
              >
                <MapPin className="h-3.5 w-3.5 shrink-0" /> 地圖分佈
              </button>
            )}
            {onOpenGlossary && (
              <button
                type="button"
                onClick={() =>
                  onOpenGlossary({
                    initialTab: 'dictionary',
                    initialCategory: isBird
                      ? 'birds'
                      : isOdonata
                        ? 'odonata'
                        : isLepidoptera
                          ? 'butterflies'
                          : isSpider
                            ? 'spiders'
                            : isReptile
                              ? 'reptiles'
                              : 'all',
                  })
                }
                title="不關閉此物種頁即時查閱中英專有名詞詞典"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]"
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" /> 詞典
              </button>
            )}
            {onTakeNote && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTakeNote({
                    speciesId: species?.id,
                    speciesName: primaryTitle,
                    scientificName,
                  });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]"
              >
                <NotebookPen className="h-3.5 w-3.5 shrink-0" /> 筆記
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogObservation({
                  speciesId: species?.id,
                  speciesName: primaryTitle,
                  scientificName,
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] dark:text-[#0c1210]"
            >
              <PlusCircle className="h-3.5 w-3.5 shrink-0" /> 記錄觀察
            </button>
            <button
              type="button"
              onClick={onClose}
              className="absolute right-3.5 top-3.5 inline-flex shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] sm:static"
              aria-label="關閉視窗"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
          {tripToast && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/12 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {tripToast}
              </span>
              <button
                type="button"
                onClick={() => setTripToast(null)}
                className="text-[11px] underline"
              >
                關閉
              </button>
            </div>
          )}

          {/* Inline Quick Field Trip Panel (no modal exit required) */}
          {tripPanelOpen && onUpsertTripEntry && (
            <form
              onSubmit={handleSaveQuickTripPanel}
              aria-label="快速加入野外行程面板"
              className="rounded-xl border border-teal-500/40 bg-teal-500/6 p-3.5 text-xs space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 font-bold text-teal-900 dark:text-teal-200">
                  <Compass className="h-4 w-4" />
                  加入野外鑑定行程清單（免離頁）
                </h3>
                <button
                  type="button"
                  onClick={() => setTripPanelOpen(false)}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)]"
                  aria-label="收起行程快選"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                  目標行程
                </label>
                <select
                  value={selectedTargetTripId}
                  onChange={(e) => setSelectedTargetTripId(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  {trips.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.id === activeTripId ? '★ ' : ''}
                      {t.title}（{t.date} · {t.entries.length} 種）
                    </option>
                  ))}
                  <option value="__new__">＋ 即場開新行程（例如：八仙嶺）…</option>
                </select>
              </div>

              {selectedTargetTripId === '__new__' && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={newTripTitle}
                    onChange={(e) => setNewTripTitle(e.target.value)}
                    placeholder="行程名稱（如：八仙嶺）"
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                  />
                  <input
                    type="text"
                    value={newTripLocation}
                    onChange={(e) => setNewTripLocation(e.target.value)}
                    placeholder="地點（選填，預設同行名）"
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                  />
                  <input
                    type="date"
                    value={newTripDate}
                    onChange={(e) => setNewTripDate(e.target.value)}
                    className="block h-[32px] w-full min-w-0 max-w-full appearance-none rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)]"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    數量：
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuickTripCount((c) => Math.max(1, c - 1))}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
                    aria-label="減少數量"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="min-w-[24px] text-center font-mono-sci font-bold">
                    {quickTripCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuickTripCount((c) => c + 1)}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
                    aria-label="增加數量"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {(['seen', 'photographed', 'heard', 'uncertain'] as const).map(
                    (m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setQuickTripMethod(m)}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          quickTripMethod === m
                            ? 'bg-teal-700 text-white dark:bg-teal-500 dark:text-[#0c1210]'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {DETECTION_METHOD_LABELS[m]}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={quickTripNote}
                  onChange={(e) => setQuickTripNote(e.target.value)}
                  placeholder="快速備註（選填：位置、行為、雌雄…）"
                  className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-teal-500 dark:text-[#0c1210]"
                >
                  {selectedTargetTripId === '__new__'
                    ? '建立並加入'
                    : targetTripEntry
                      ? '更新行程紀錄'
                      : '加入此行程'}
                </button>
                {targetTrip && targetTripEntry && onRemoveTripEntry && (
                  <button
                    type="button"
                    onClick={() => {
                      onRemoveTripEntry(targetTrip.id, targetTripEntry.id);
                      setTripPanelOpen(false);
                      setTripToast(`已從「${targetTrip.title}」移除`);
                      setTimeout(() => setTripToast(null), 2200);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-500/35 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                  >
                    <Trash2 className="h-3 w-3" /> 移除
                  </button>
                )}
              </div>
            </form>
          )}

          {species?.locationSensitivity === 'high' && <SensitivityNotice />}

          {/* Collapsible Directory Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              各欄目皆可點擊收合或展開，方便閱讀
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={expandAllSections}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
              >
                <ChevronsUpDown className="h-3.5 w-3.5" />
                全部展開
              </button>
              <button
                type="button"
                onClick={collapseAllSections}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
              >
                <ChevronsDownUp className="h-3.5 w-3.5" />
                全部收合
              </button>
            </div>
          </div>

          {/* Reference Photo + Curated Metadata (DEFAULT EXPANDED, also collapsible) */}
          {(species || displayPhoto) && (
            <CollapsibleDetailCard
              title="參考實拍相片與基本檔案"
              subtitle={
                species
                  ? `${species.sizeRange} · ${ACTIVITY_META[species.activityPeriod].zh} · ${species.localStatus}`
                  : 'iNaturalist 參考實拍與官方名錄摘要'
              }
              icon={<Camera className="h-4 w-4 text-[var(--accent-primary)]" />}
              isOpen={isSectionOpen('overview')}
              onToggle={() => toggleSection('overview')}
              ariaLabel="參考實拍相片與基本檔案"
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                {displayPhoto && (
                  <div className={species ? 'md:col-span-6' : 'md:col-span-5'}>
                    <VerifiedPhotoBox
                      photo={displayPhoto}
                      alt={`${primaryTitle} (${scientificName})`}
                      aspectClass="aspect-[4/3]"
                      showFullCredit
                    />
                  </div>
                )}

                {species ? (
                  <div className="space-y-3 md:col-span-6">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                        <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                          <Ruler className="h-3.5 w-3.5" /> 參考體型
                        </div>
                        <p className="mt-1 text-xs font-medium text-[var(--text-primary)]">
                          {species.sizeRange}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                        <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                          <Clock className="h-3.5 w-3.5" /> 活動節律
                        </div>
                        <p className="mt-1 text-xs font-medium text-[var(--text-primary)]">
                          {ACTIVITY_META[species.activityPeriod].zh}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                        <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)]" />
                        本地狀態與法律保護
                      </div>
                      <p className="mt-1 text-[var(--text-secondary)]">
                        本地狀態：{species.localStatus}
                      </p>
                      <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[var(--text-secondary)]">
                        {species.hkProtection.map((law) => (
                          <li key={law}>{law}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                      <p className="mb-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                        典型生境
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {species.habitats.map((h) => (
                          <HabitatBadge key={h} habitat={h} />
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-xs leading-relaxed text-[var(--text-secondary)] md:col-span-7">
                    <p className="font-semibold text-[var(--text-primary)]">
                      官方名錄條目說明
                    </p>
                    <p className="mt-1.5">
                      {activeOfficial?.isPart2Fallback
                        ? `此條目摘自漁農自然護理署《香港昆蟲名錄（第二版）》Part II 生態關聯附錄（P.${activeOfficial.pdfPage}），並未獨立列載於 Part I 主名錄（多屬僅鑑定至屬 sp. 或附錄沿用名）。`
                        : '此物種收錄於香港特別行政區漁農自然護理署官方名錄。'}
                      上方參考實拍相片與下方香港觀察數據由本系統按學名{' '}
                      <span className="font-mono-sci italic">{scientificName}</span>{' '}
                      即時向 iNaturalist 與 GBIF 公開資料庫檢索載入。
                    </p>
                  </div>
                )}
              </div>
            </CollapsibleDetailCard>
          )}

          {/* Former Names & Taxonomic Changes Reference (e.g. AFCD 2011 HK Dragonfly Book old names) */}
          {formerNameNotes.length > 0 && (
            <CollapsibleDetailCard
              title="舊名與分類變遷參考（保留對照）"
              badge={
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                  {formerNameNotes.length} 筆
                </span>
              }
              borderClassName="border-amber-500/35"
              bgClassName="bg-amber-500/8"
              bodyClassName="space-y-1.5 text-xs"
              isOpen={isSectionOpen('formerNames')}
              onToggle={() => toggleSection('formerNames')}
            >
              <ul className="space-y-1 text-[var(--text-secondary)]">
                {formerNameNotes.map((note) => (
                  <li key={note} className="leading-relaxed">
                    • {note}
                  </li>
                ))}
              </ul>
            </CollapsibleDetailCard>
          )}

          {/* Vietnam / Regional Detailed Checklist Profile (IUCN, North/Central/South Provinces, COI Barcode, HK Overlap) */}
          {(activeOfficial?.regionDistribution ||
            activeOfficial?.iucnCategory ||
            activeOfficial?.coiBarcodeAvailable != null ||
            activeOfficial?.sharedWithHK ||
            activeOfficial?.gbifOccurrenceCount != null) && (
            <CollapsibleDetailCard
              title={`${regionMeta.flag} ${regionMeta.zhName}（${regionMeta.enName}）地區詳細檔案`}
              ariaLabel="地區物種詳細檔案"
              borderClassName="border-teal-500/35"
              bgClassName="bg-teal-500/6"
              bodyClassName="space-y-2.5 text-xs"
              isOpen={isSectionOpen('regionalProfile')}
              onToggle={() => toggleSection('regionalProfile')}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                {activeOfficial.iucnCategory && (
                  <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-mono-sci text-[10px] font-bold text-amber-900 dark:text-amber-200">
                    IUCN {activeOfficial.iucnCategory}
                  </span>
                )}
                {activeOfficial.coiBarcodeAvailable != null && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      activeOfficial.coiBarcodeAvailable
                        ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                        : 'bg-[var(--bg-muted)] text-[var(--text-muted)]'
                    }`}
                  >
                    COI 條碼：
                    {activeOfficial.coiBarcodeAvailable ? '已有序列 (Yes)' : '暫無 (No)'}
                  </span>
                )}
                {activeOfficial.sharedWithHK && (
                  <span className="rounded-full border border-[var(--accent-primary)]/35 bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                    🇭🇰 港越共有種
                  </span>
                )}
                {typeof activeOfficial.gbifOccurrenceCount === 'number' && (
                  <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-[var(--text-secondary)]">
                    GBIF {regionMeta.code}：{activeOfficial.gbifOccurrenceCount.toLocaleString()} 筆
                  </span>
                )}
              </div>

              {activeOfficial.regionDistribution && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {activeOfficial.regionDistribution.north && (
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-teal-700 dark:text-teal-300">
                        北越分佈（Northern）
                      </p>
                      <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                        {activeOfficial.regionDistribution.north}
                      </p>
                    </div>
                  )}
                  {activeOfficial.regionDistribution.central && (
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-teal-700 dark:text-teal-300">
                        中越分佈（Central）
                      </p>
                      <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                        {activeOfficial.regionDistribution.central}
                      </p>
                    </div>
                  )}
                  {activeOfficial.regionDistribution.south && (
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-teal-700 dark:text-teal-300">
                        南越分佈（Southern）
                      </p>
                      <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                        {activeOfficial.regionDistribution.south}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </CollapsibleDetailCard>
          )}

          {/* Personal Species Tags & Order-Specific Photo Recording Progress */}
          {(onToggleSpeciesTag || onTogglePhotoTrait) && scientificName && (
            <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
              {/* Personal Tags Box */}
              {onToggleSpeciesTag && (
                <CollapsibleDetailCard
                  title="個人標籤（Tag）"
                  icon={<Tag className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />}
                  badge={
                    currentTags.length > 0 ? (
                      <span className="rounded-full bg-sky-500/12 px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                        {currentTags.length} 個
                      </span>
                    ) : null
                  }
                  borderClassName="border-sky-500/25"
                  ariaLabel="個人物種標籤"
                  bodyClassName="space-y-2.5"
                  isOpen={isSectionOpen('personalTags')}
                  onToggle={() => toggleSection('personalTags')}
                >
                  {/* Quick Suggested Tags: 見過、認得、已記錄 */}
                  <div className="flex flex-wrap gap-1.5">
                    {SUGGESTED_SPECIES_TAGS.map((tag) => {
                      const active = currentTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => onToggleSpeciesTag(scientificName, tag)}
                          aria-pressed={active}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'border-sky-500 bg-sky-600 text-white dark:bg-sky-500 dark:text-[#08131a]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-sky-400'
                          }`}
                        >
                          #{tag}
                        </button>
                      );
                    })}

                    {/* User's custom added tags */}
                    {customOnlyTags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/12 px-2.5 py-1 text-xs font-medium text-sky-700 dark:text-sky-300"
                      >
                        #{tag}
                        {onRemoveSpeciesTag && (
                          <button
                            type="button"
                            onClick={() =>
                              onRemoveSpeciesTag(scientificName, tag)
                            }
                            aria-label={`移除標籤 ${tag}`}
                            className="rounded-full p-0.5 hover:bg-sky-500/20"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>

                  {onAddSpeciesTag && (
                    <form
                      onSubmit={handleCustomTagSubmit}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={customTagInput}
                        onChange={(e) => setCustomTagInput(e.target.value)}
                        placeholder="輸入自訂 Tag（如：沙羅洞首拍）…"
                        aria-label="新增自訂物種標籤"
                        className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-[#08131a]"
                      >
                        <Plus className="h-3.5 w-3.5" /> 加入
                      </button>
                    </form>
                  )}
                </CollapsibleDetailCard>
              )}

              {/* Order / Class Specific Photo Recording Progress Box */}
              {onTogglePhotoTrait && (
                <CollapsibleDetailCard
                  title="拍攝記錄進度"
                  subtitle={photoSummary.template.label}
                  icon={<Camera className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />}
                  badge={
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono-sci text-[10px] font-semibold ${
                        photoSummary.isComplete
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-teal-500/12 text-teal-700 dark:text-teal-300'
                      }`}
                    >
                      {photoSummary.completed}/{photoSummary.total} ·{' '}
                      {photoSummary.percent}%
                    </span>
                  }
                  borderClassName="border-teal-500/25"
                  ariaLabel="拍攝記錄進度"
                  bodyClassName="space-y-2.5"
                  isOpen={isSectionOpen('photoProgress')}
                  onToggle={() => toggleSection('photoProgress')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          photoSummary.isComplete
                            ? 'bg-emerald-500'
                            : 'bg-teal-500'
                        }`}
                        style={{ width: `${photoSummary.percent}%` }}
                      />
                    </div>
                    {photoSummary.completed > 0 && onClearPhotoProgress && (
                      <button
                        type="button"
                        onClick={() => onClearPhotoProgress(scientificName)}
                        className="shrink-0 text-[10px] text-[var(--text-muted)] hover:text-red-500"
                      >
                        清除
                      </button>
                    )}
                  </div>

                  {/* Trait Checklist Toggle Buttons */}
                  <div className="flex flex-wrap gap-1.5">
                    {photoSummary.template.traits.map((trait) => {
                      const checked = photoSummary.checked.includes(trait);
                      return (
                        <button
                          key={trait}
                          type="button"
                          onClick={() =>
                            onTogglePhotoTrait(scientificName, trait)
                          }
                          aria-pressed={checked}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                            checked
                              ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-teal-400'
                          }`}
                        >
                          {checked ? (
                            <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Circle className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                          )}
                          {trait}
                        </button>
                      );
                    })}
                  </div>
                </CollapsibleDetailCard>
              )}
            </div>
          )}

          {/* Interactive Official AFCD Taxonomic Tree (門 › 綱 › 目 › 科 › 屬 › 種) */}
          {activeOfficial && (
            <CollapsibleDetailCard
              title="漁護署官方分類樹"
              subtitle={`${activeOfficial.orderZh || activeOfficial.order} › ${activeOfficial.familyZh || activeOfficial.family}${activeOfficial.genus ? ` › ${activeOfficial.genus}` : ''}`}
              icon={<Layers className="h-4 w-4 text-[var(--accent-primary)]" />}
              ariaLabel="漁護署官方分類樹"
              bodyClassName="space-y-2"
              isOpen={isSectionOpen('officialTree')}
              onToggle={() => toggleSection('officialTree')}
            >
              <p className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)]">
                點擊任一上級分類即可瀏覽香港同類成員
              </p>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(
                  [
                    {
                      rank: 'phylum' as TaxonRankKey,
                      label: '門',
                      zh: activeOfficial.phylumZh,
                      latin: activeOfficial.phylum,
                    },
                    {
                      rank: 'class' as TaxonRankKey,
                      label: '綱',
                      zh: activeOfficial.classZh,
                      latin: activeOfficial.className,
                    },
                    {
                      rank: 'order' as TaxonRankKey,
                      label: '目',
                      zh: activeOfficial.orderZh,
                      latin: activeOfficial.order,
                    },
                    {
                      rank: 'family' as TaxonRankKey,
                      label: '科',
                      zh: activeOfficial.familyZh,
                      latin: activeOfficial.family,
                      highlight: true,
                    },
                    ...(activeOfficial.genus
                      ? [
                          {
                            rank: 'genus' as TaxonRankKey,
                            label: '屬',
                            zh: activeOfficial.genusZh,
                            latin: activeOfficial.genus,
                            highlight: true,
                            italic: true,
                          },
                        ]
                      : []),
                  ] as Array<{
                    rank: TaxonRankKey;
                    label: string;
                    zh: string;
                    latin: string;
                    highlight?: boolean;
                    italic?: boolean;
                  }>
                ).map((node, idx) => {
                  const isOpen = expandedRank === node.rank;
                  return (
                    <span
                      key={node.rank}
                      className="inline-flex items-center gap-1.5"
                    >
                      {idx > 0 && (
                        <span className="text-[var(--text-muted)]">›</span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleTaxonRank(node.rank)}
                        aria-expanded={isOpen}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-left transition-colors ${
                          isOpen
                            ? 'bg-[var(--accent-primary)] font-semibold text-white shadow-xs dark:text-[#0c1210]'
                            : node.highlight
                              ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/20'
                              : 'bg-[var(--bg-muted)] text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]'
                        }`}
                      >
                        <span>
                          {node.label}：{node.zh ? `${node.zh} ` : ''}
                          <span className={node.italic ? 'italic' : ''}>
                            {node.latin}
                          </span>
                        </span>
                        <ChevronDown
                          className={`h-3 w-3 shrink-0 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </span>
                  );
                })}
                <span className="text-[var(--text-muted)]">›</span>
                <span className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-1 font-medium text-[var(--text-primary)]">
                  種：{primaryTitle}
                </span>
              </div>

              {(activeOfficial.suborder ||
                activeOfficial.superfamily ||
                activeOfficial.subfamily) && (
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-[var(--text-muted)]">
                  {activeOfficial.suborder && (
                    <span>
                      亞目：
                      {activeOfficial.suborderZh
                        ? `${activeOfficial.suborderZh} `
                        : ''}
                      {activeOfficial.suborder}
                    </span>
                  )}
                  {activeOfficial.superfamily && (
                    <span>
                      總科：
                      {activeOfficial.superfamilyZh
                        ? `${activeOfficial.superfamilyZh} `
                        : ''}
                      {activeOfficial.superfamily}
                    </span>
                  )}
                  {activeOfficial.subfamily && (
                    <span>
                      亞科：
                      {activeOfficial.subfamilyZh
                        ? `${activeOfficial.subfamilyZh} `
                        : ''}
                      {activeOfficial.subfamily}
                    </span>
                  )}
                </div>
              )}

              {/* Inline Expanded Sibling Members Panel */}
              {expandedRank && (
                <div className="mt-3 rounded-lg border border-[var(--accent-primary)]/30 bg-[var(--bg-elevated)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {expandedRank === 'phylum' &&
                        `同門成員：${activeOfficial.phylumZh} ${activeOfficial.phylum}`}
                      {expandedRank === 'class' &&
                        `同綱成員：${activeOfficial.classZh} ${activeOfficial.className}`}
                      {expandedRank === 'order' &&
                        `同目成員：${activeOfficial.orderZh ? `${activeOfficial.orderZh} ` : ''}${activeOfficial.order}`}
                      {expandedRank === 'family' &&
                        `同科成員：${activeOfficial.familyZh ? `${activeOfficial.familyZh} ` : ''}${activeOfficial.family}`}
                      {expandedRank === 'genus' &&
                        `同屬成員：${activeOfficial.genusZh ? `${activeOfficial.genusZh} ` : ''}${activeOfficial.genus}`}
                      {!loadingSiblings && (
                        <span className="ml-1.5 font-mono-sci text-[11px] font-normal text-[var(--text-muted)]">
                          （香港官方名錄共 {siblingMembers.length.toLocaleString()} 種）
                        </span>
                      )}
                    </div>

                    {onJumpToTaxonomy && (
                      <button
                        type="button"
                        onClick={() =>
                          onJumpToTaxonomy(
                            buildJumpPayloadForRank(expandedRank, activeOfficial)
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-white dark:hover:text-[#0c1210]"
                      >
                        喺物種名錄頁篩選查看全部
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {loadingSiblings ? (
                    <div className="mt-2.5 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]" />
                      正在讀取同分類物種成員…
                    </div>
                  ) : (
                    <>
                      {siblingMembers.length > 18 && (
                        <div className="relative mt-2">
                          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
                          <input
                            type="search"
                            value={siblingSearch}
                            onChange={(e) => setSiblingSearch(e.target.value)}
                            placeholder="喺此分類內快速篩選成員（中／學名）…"
                            className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 pl-8 pr-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                          />
                        </div>
                      )}
                      <div className="mt-2.5 grid max-h-52 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                        {filteredSiblings.slice(0, 36).map((member) => {
                          const isCurrent =
                            member.scientificName.toLowerCase() ===
                            scientificName.toLowerCase();
                          return (
                            <button
                              key={member.id}
                              type="button"
                              disabled={isCurrent || !onSelectOfficialSpecies}
                              onClick={() => onSelectOfficialSpecies?.(member)}
                              className={`flex flex-col rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors ${
                                isCurrent
                                  ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:bg-[var(--bg-muted)]'
                              }`}
                            >
                              <span className="truncate font-semibold">
                                {member.zhName || member.scientificName}
                                {isCurrent ? '（目前檢視）' : ''}
                              </span>
                              <span className="truncate font-mono-sci text-[10px] italic text-[var(--text-muted)]">
                                {member.scientificName}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {filteredSiblings.length > 36 && (
                        <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                          目前顯示前 36 種（共 {filteredSiblings.length.toLocaleString()} 種），可使用上方搜尋或點擊「喺物種名錄頁篩選查看全部」檢視完整清單。
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}
            </CollapsibleDetailCard>
          )}

          {/* Classic HK Dragonfly Monographs: Wilson (1995) & AFCD Field Guide (2nd ed., 2004) */}
          {dragonflyBookAccount && (
            <CollapsibleDetailCard
              title="《香港蜻蜓》經典專著檔案（Wilson 1995 & AFCD 2004）"
              subtitle="整合 1995 市政局英文原典與 2004 漁護署第二版圖鑑"
              icon={<BookOpen className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
              borderClassName="border-amber-500/35"
              ariaLabel="香港蜻蜓經典專著檔案（1995 與 2004）"
              isOpen={isSectionOpen('dragonflyBooks')}
              onToggle={() => toggleSection('dragonflyBooks')}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[var(--text-muted)]">
                  已自動銜接 2021 最新分類學名
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {dragonflyBookAccount.book2004 && onJumpToLiterature && (
                    <button
                      type="button"
                      onClick={() =>
                        onJumpToLiterature({
                          collectionId: 'dragonflies-2004',
                          issueId: dragonflyBookAccount.book2004!.chapterId,
                          page: dragonflyBookAccount.book2004!.page,
                          highlightTerm:
                            dragonflyBookAccount.book2004!.bookSciName,
                          speciesLabel: primaryTitle,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                    >
                      2004 原頁 (P.{dragonflyBookAccount.book2004.page})
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  )}
                  {dragonflyBookAccount.book1995 && onJumpToLiterature && (
                    <button
                      type="button"
                      onClick={() =>
                        onJumpToLiterature({
                          collectionId: 'dragonflies-1995',
                          issueId: dragonflyBookAccount.book1995!.chapterId,
                          page: dragonflyBookAccount.book1995!.page,
                          highlightTerm:
                            dragonflyBookAccount.book1995!.bookSciName,
                          speciesLabel: primaryTitle,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] hover:border-amber-500 hover:text-amber-800 dark:hover:text-amber-300"
                    >
                      1995 原頁 (P.{dragonflyBookAccount.book1995.page})
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Measurements Table (2004 structured mm + 1995 fallback) */}
              {(dragonflyBookAccount.book2004?.measurements ||
                dragonflyBookAccount.book1995?.measurements) && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 space-y-2">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                    <Ruler className="h-3.5 w-3.5" /> 長度與量度 Measurements（毫米 mm）
                  </p>
                  {dragonflyBookAccount.book2004?.measurements && (
                    <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                      {dragonflyBookAccount.book2004.measurements
                        .maleAbdomenAppMm && (
                        <div className="rounded-md bg-[var(--bg-surface)] px-2.5 py-1.5">
                          <dt className="text-[10px] text-[var(--text-muted)]">
                            雄腹＋肛附器
                          </dt>
                          <dd className="font-mono-sci font-bold text-[var(--text-primary)]">
                            {
                              dragonflyBookAccount.book2004.measurements
                                .maleAbdomenAppMm
                            }{' '}
                            mm
                          </dd>
                        </div>
                      )}
                      {dragonflyBookAccount.book2004.measurements
                        .maleHindwingMm && (
                        <div className="rounded-md bg-[var(--bg-surface)] px-2.5 py-1.5">
                          <dt className="text-[10px] text-[var(--text-muted)]">
                            雄後翅
                          </dt>
                          <dd className="font-mono-sci font-bold text-[var(--text-primary)]">
                            {
                              dragonflyBookAccount.book2004.measurements
                                .maleHindwingMm
                            }{' '}
                            mm
                          </dd>
                        </div>
                      )}
                      {dragonflyBookAccount.book2004.measurements
                        .femaleAbdomenAppMm && (
                        <div className="rounded-md bg-[var(--bg-surface)] px-2.5 py-1.5">
                          <dt className="text-[10px] text-[var(--text-muted)]">
                            雌腹＋肛附器
                          </dt>
                          <dd className="font-mono-sci font-bold text-[var(--text-primary)]">
                            {
                              dragonflyBookAccount.book2004.measurements
                                .femaleAbdomenAppMm
                            }{' '}
                            mm
                          </dd>
                        </div>
                      )}
                      {dragonflyBookAccount.book2004.measurements
                        .femaleHindwingMm && (
                        <div className="rounded-md bg-[var(--bg-surface)] px-2.5 py-1.5">
                          <dt className="text-[10px] text-[var(--text-muted)]">
                            雌後翅
                          </dt>
                          <dd className="font-mono-sci font-bold text-[var(--text-primary)]">
                            {
                              dragonflyBookAccount.book2004.measurements
                                .femaleHindwingMm
                            }{' '}
                            mm
                          </dd>
                        </div>
                      )}
                      {dragonflyBookAccount.book2004.measurements.larvaMm && (
                        <div className="rounded-md bg-[var(--bg-surface)] px-2.5 py-1.5">
                          <dt className="text-[10px] text-[var(--text-muted)]">
                            稚蟲 Larva
                          </dt>
                          <dd className="font-mono-sci font-bold text-[var(--text-primary)]">
                            {dragonflyBookAccount.book2004.measurements.larvaMm}{' '}
                            mm
                          </dd>
                        </div>
                      )}
                    </dl>
                  )}
                  {dragonflyBookAccount.book1995?.measurements && (
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-muted)]">
                        1995 原典量度：
                      </span>
                      {dragonflyBookAccount.book1995.measurements}
                    </p>
                  )}
                </div>
              )}

              {/* 2004 Bilingual Field Guide Account */}
              {dragonflyBookAccount.book2004 && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-bold text-[var(--text-primary)]">
                      《香港蜻蜓圖鑑》（第二版，2004 · 漁護署）
                    </span>
                    {dragonflyBookAccount.book2004.bookSciName.toLowerCase() !==
                      scientificName.toLowerCase() && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono-sci text-[10px] italic text-amber-800 dark:text-amber-300">
                        2004 書名：{dragonflyBookAccount.book2004.bookSciName}
                      </span>
                    )}
                  </div>
                  {dragonflyBookAccount.book2004.summaryZh && (
                    <p className="leading-relaxed text-[var(--text-primary)]">
                      {dragonflyBookAccount.book2004.summaryZh}
                    </p>
                  )}
                  {dragonflyBookAccount.book2004.summaryEn && (
                    <p className="leading-relaxed text-[11px] text-[var(--text-secondary)]">
                      {dragonflyBookAccount.book2004.summaryEn}
                    </p>
                  )}
                  {(dragonflyBookAccount.book2004.statusDistributionZh ||
                    dragonflyBookAccount.book2004.statusDistributionEn) && (
                    <div className="rounded-md bg-[var(--bg-surface)] p-2.5 space-y-1">
                      <p className="text-[10px] font-semibold text-[var(--text-muted)]">
                        2004 香港情況及分布
                      </p>
                      {dragonflyBookAccount.book2004.statusDistributionZh && (
                        <p className="text-[var(--text-primary)]">
                          {dragonflyBookAccount.book2004.statusDistributionZh}
                        </p>
                      )}
                      {dragonflyBookAccount.book2004.statusDistributionEn && (
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {dragonflyBookAccount.book2004.statusDistributionEn}
                        </p>
                      )}
                    </div>
                  )}
                  {(dragonflyBookAccount.book2004.furtherRangeZh ||
                    dragonflyBookAccount.book2004.furtherRangeEn) && (
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-muted)]">
                        其他出沒地區：
                      </strong>
                      {dragonflyBookAccount.book2004.furtherRangeZh ||
                        dragonflyBookAccount.book2004.furtherRangeEn}
                    </p>
                  )}
                </div>
              )}

              {/* 1995 Wilson Monograph Account (Detailed Male/Female Morphology & Historical Distribution) */}
              {dragonflyBookAccount.book1995 && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-bold text-[var(--text-primary)]">
                      Hong Kong Dragonflies（K.D.P. Wilson, 1995 · 市政局）
                    </span>
                    {dragonflyBookAccount.book1995.bookSciName.toLowerCase() !==
                      scientificName.toLowerCase() && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono-sci text-[10px] italic text-amber-800 dark:text-amber-300">
                        1995 書名：{dragonflyBookAccount.book1995.bookSciName}
                      </span>
                    )}
                  </div>
                  {dragonflyBookAccount.book1995.intro && (
                    <p className="leading-relaxed text-[11px] text-[var(--text-secondary)]">
                      {dragonflyBookAccount.book1995.intro}
                    </p>
                  )}
                  {(dragonflyBookAccount.book1995.descriptionMale ||
                    dragonflyBookAccount.book1995.descriptionFemale) && (
                    <details className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                      <summary className="cursor-pointer select-none text-[11px] font-bold text-[var(--accent-primary)]">
                        展開 1995 詳盡雌雄形態描述（Male / Female Description）
                      </summary>
                      <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                        {dragonflyBookAccount.book1995.descriptionMale && (
                          <p>
                            <strong className="text-[var(--text-primary)]">
                              Male (♂)：
                            </strong>
                            {dragonflyBookAccount.book1995.descriptionMale}
                          </p>
                        )}
                        {dragonflyBookAccount.book1995.descriptionFemale && (
                          <p>
                            <strong className="text-[var(--text-primary)]">
                              Female (♀)：
                            </strong>
                            {dragonflyBookAccount.book1995.descriptionFemale}
                          </p>
                        )}
                      </div>
                    </details>
                  )}
                  {dragonflyBookAccount.book1995.hkDistribution && (
                    <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">
                        1995 香港歷史分佈：
                      </strong>
                      {dragonflyBookAccount.book1995.hkDistribution}
                    </p>
                  )}
                  {dragonflyBookAccount.book1995.furtherRange && (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      <strong>Further range (1995)：</strong>
                      {dragonflyBookAccount.book1995.furtherRange}
                    </p>
                  )}
                </div>
              )}
            </CollapsibleDetailCard>
          )}

          {/* Chinese Dragonflies Illustrated Atlas Card (Zhang Haomiao, Vol. 1 & 2) */}
          {cnDragonflyAccount && (
            <CollapsibleDetailCard
              title={`《中國蜻蜓大圖鑑》權威雙語檔案（第 ${cnDragonflyAccount.volume === 1 ? '上' : '下'}冊 P.${cnDragonflyAccount.bookPage}）`}
              subtitle={`張浩淼 著 · 原書中文名：${cnDragonflyAccount.zhName}`}
              icon={<BookOpen className="h-4 w-4 text-sky-600 dark:text-sky-400" />}
              borderClassName="border-sky-500/35"
              ariaLabel="中國蜻蜓大圖鑑權威檔案"
              isOpen={isSectionOpen('cnDragonfly')}
              onToggle={() => toggleSection('cnDragonfly')}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-[11px] text-[var(--text-muted)]">
                  張浩淼 著（重慶大學出版社）· 原書中文名：
                  <strong className="text-[var(--text-primary)]">
                    {cnDragonflyAccount.zhName}
                  </strong>
                  {cnDragonflyAccount.familyZh
                    ? ` · ${cnDragonflyAccount.familyZh} ${cnDragonflyAccount.family}`
                    : ''}
                </p>
                {onJumpToLiterature && (
                  <button
                    type="button"
                    onClick={() =>
                      onJumpToLiterature({
                        collectionId: 'cn-dragonflies-2019',
                        issueId: cnDragonflyAccount.chapterId,
                        page: cnDragonflyAccount.bookPage,
                        highlightTerm: cnDragonflyAccount.scientificName,
                        speciesLabel: cnDragonflyAccount.zhName,
                      })
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-500/20 dark:text-sky-300"
                  >
                    前往文獻 P.{cnDragonflyAccount.bookPage}{' '}
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                {cnDragonflyAccount.measurementsZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                      長度量度
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-primary)]">
                      {cnDragonflyAccount.measurementsZh}
                    </p>
                  </div>
                )}
                {cnDragonflyAccount.flightSeasonZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                      飛行期
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-primary)]">
                      {cnDragonflyAccount.flightSeasonZh}
                    </p>
                  </div>
                )}
              </div>

              {cnDragonflyAccount.morphologyZh && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
                  <p className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                    形態特徵
                  </p>
                  <p className="mt-1 leading-relaxed text-[var(--text-primary)]">
                    {cnDragonflyAccount.morphologyZh}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                {cnDragonflyAccount.habitatZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      棲息環境
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {cnDragonflyAccount.habitatZh}
                    </p>
                  </div>
                )}
                {cnDragonflyAccount.distributionZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      中國及亞洲分佈
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {cnDragonflyAccount.distributionZh}
                    </p>
                  </div>
                )}
              </div>

              {cnDragonflyAccount.identificationEn && (
                <details className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs">
                  <summary className="cursor-pointer font-semibold text-sky-800 dark:text-sky-300">
                    展開英文原著辨識（English Identification）
                  </summary>
                  <p className="mt-1.5 leading-relaxed text-[var(--text-secondary)]">
                    {cnDragonflyAccount.identificationEn}
                  </p>
                </details>
              )}
            </CollapsibleDetailCard>
          )}

          {/* v2.23.0: Collapsible Chinese Odonata Classic Monographs Accordion (1984 / 2007 / Gomphidae) */}
          {odonataClassicAccounts.length > 0 && (
            <CollapsibleDetailCard
              title="經典蜻蜓專著補充檔案"
              subtitle="1984《中國蜻蜓》· 2007《中國蜻蜓分類》·《中國春蜓分類》"
              icon={<BookOpen className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />}
              badge={
                <span className="rounded-full bg-teal-500/15 px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-teal-800 dark:text-teal-300">
                  {odonataClassicAccounts.length} 筆
                </span>
              }
              borderClassName="border-teal-500/35"
              ariaLabel="中國蜻蜓經典專著補充檔案"
              bodyClassName="space-y-2"
              isOpen={isSectionOpen('odonataClassics')}
              onToggle={() => toggleSection('odonataClassics')}
            >
              <div className="space-y-1.5">
                {odonataClassicAccounts.map((acc) => {
                  const colId =
                    acc.bookId === 'odo1984'
                      ? 'odo-1984'
                      : acc.bookId === 'odo2007'
                        ? 'odo-2007'
                        : 'cn-gomphidae';
                  return (
                    <details
                      key={acc.id}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
                    >
                      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 font-semibold text-[var(--text-primary)]">
                        <span>
                          {acc.bookTitleZh} · P.{acc.bookPage}（{acc.zhName}）
                        </span>
                        <span className="text-[10px] font-normal text-[var(--accent-primary)]">
                          展開全文 ▾
                        </span>
                      </summary>
                      <div className="mt-2 space-y-1.5 border-t border-[var(--border-subtle)] pt-2 leading-relaxed text-[var(--text-secondary)]">
                        <p className="whitespace-pre-wrap">{acc.descriptionZh}</p>
                        {acc.distributionZh && (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            <strong>分佈：</strong>
                            {acc.distributionZh}
                          </p>
                        )}
                        {onJumpToLiterature && (
                          <button
                            type="button"
                            onClick={() =>
                              onJumpToLiterature({
                                collectionId: colId,
                                issueId: acc.chapterId,
                                page: acc.bookPage,
                                highlightTerm: acc.scientificName,
                                speciesLabel: acc.zhName,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-teal-500/40 bg-teal-500/10 px-2 py-0.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-500/20 dark:text-teal-300"
                          >
                            前往文獻 P.{acc.bookPage}{' '}
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </details>
                  );
                })}
              </div>
            </CollapsibleDetailCard>
          )}

          {/* Chinese Spiders Illustrated Atlas Card (Zhang Zhisheng & Wang Luyu) */}
          {cnSpiderAccount && (
            <CollapsibleDetailCard
              title={`《中國蜘蛛生態大圖鑑》權威檔案（P.${cnSpiderAccount.bookPage}）`}
              subtitle={`張志升、王露雨 主編 · ${cnSpiderAccount.zhName}`}
              icon={<BookOpen className="h-4 w-4 text-violet-600 dark:text-violet-400" />}
              borderClassName="border-violet-500/35"
              ariaLabel="中國蜘蛛生態大圖鑑權威檔案"
              isOpen={isSectionOpen('cnSpider')}
              onToggle={() => toggleSection('cnSpider')}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-[11px] text-[var(--text-muted)]">
                  張志升、王露雨 主編（重慶大學出版社）· 原書中文名：
                  <strong className="text-[var(--text-primary)]">
                    {cnSpiderAccount.zhName}
                  </strong>
                  {cnSpiderAccount.familyZh
                    ? ` · ${cnSpiderAccount.familyZh} ${cnSpiderAccount.family}`
                    : ''}
                </p>
                {onJumpToLiterature && (
                  <button
                    type="button"
                    onClick={() =>
                      onJumpToLiterature({
                        collectionId: 'cn-spiders-2017',
                        issueId: cnSpiderAccount.chapterId,
                        page: cnSpiderAccount.bookPage,
                        highlightTerm: cnSpiderAccount.scientificName,
                        speciesLabel: cnSpiderAccount.zhName,
                      })
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-violet-500/40 bg-violet-500/10 px-2 py-0.5 text-[11px] font-semibold text-violet-800 hover:bg-violet-500/20 dark:text-violet-300"
                  >
                    前往文獻 P.{cnSpiderAccount.bookPage}{' '}
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
              </div>

              {cnSpiderAccount.diagnosisZh && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
                  <p className="text-[10px] font-bold text-violet-700 dark:text-violet-300">
                    特徵識別
                  </p>
                  <p className="mt-1 leading-relaxed text-[var(--text-primary)]">
                    {cnSpiderAccount.diagnosisZh}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                {cnSpiderAccount.habitsZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      生活習性
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {cnSpiderAccount.habitsZh}
                    </p>
                  </div>
                )}
                {cnSpiderAccount.distributionZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      地理分佈
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {cnSpiderAccount.distributionZh}
                    </p>
                  </div>
                )}
              </div>
            </CollapsibleDetailCard>
          )}

          {/* HKU Freshwater Macroinvertebrates — Odonata Larva Pictorial Guide Card */}
          {hkuLarvaAccount && (
            <CollapsibleDetailCard
              title="HKU 香港蜻蜓稚蟲（水蠆）圖鑑檔案"
              subtitle={`School of Biological Sciences, HKU · ${hkuLarvaAccount.suborder === 'Anisoptera' ? '差翅亞目' : '束翅亞目'} · ${hkuLarvaAccount.family}`}
              icon={<Bug className="h-4 w-4 text-teal-600 dark:text-teal-400" />}
              badge={
                <span className="rounded-full bg-teal-500/15 px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-teal-800 dark:text-teal-300">
                  {hkuLarvaAccount.photos.length} 張顯微解剖圖
                </span>
              }
              borderClassName="border-teal-500/35"
              bgClassName="bg-teal-500/5"
              ariaLabel="HKU 香港蜻蜓稚蟲圖鑑檔案"
              isOpen={isSectionOpen('hkuOdonataLarva')}
              onToggle={() => toggleSection('hkuOdonataLarva')}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-[var(--text-muted)]">
                  HKU 頁面學名：
                  <span className="font-mono-sci italic text-[var(--text-primary)]">
                    {hkuLarvaAccount.hkuSciName}
                  </span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <a
                    href={hkuLarvaAccount.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-semibold text-teal-700 hover:border-teal-500 dark:text-teal-300"
                  >
                    HKU 原頁 <ExternalLink className="h-3 w-3" />
                  </a>
                  {onJumpToLiterature && (
                    <button
                      type="button"
                      onClick={() =>
                        onJumpToLiterature({
                          collectionId: 'hku-odonata-larvae',
                          issueId: `hku-odonata-fam-${hkuLarvaAccount.family.toLowerCase()}`,
                          page: 1,
                          highlightTerm: hkuLarvaAccount.scientificName,
                          speciesLabel: primaryTitle,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-teal-500/40 bg-teal-500/10 px-2 py-0.5 font-semibold text-teal-800 hover:bg-teal-500/20 dark:text-teal-300"
                    >
                      稚蟲文獻 <ArrowUpRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              {hkuLarvaAccount.habitatEn && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-teal-700 dark:text-teal-300">
                    稚蟲生境 Habitat
                  </p>
                  <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                    {hkuLarvaAccount.habitatEn}
                  </p>
                </div>
              )}

              {hkuLarvaAccount.appearanceEn && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-teal-700 dark:text-teal-300">
                    外部形態與鑑別 General Appearance
                  </p>
                  <p className="mt-1 leading-relaxed text-[var(--text-primary)]">
                    {hkuLarvaAccount.appearanceEn}
                  </p>
                </div>
              )}

              {hkuLarvaAccount.remarksEn && (
                <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                  備註：{hkuLarvaAccount.remarksEn}
                </p>
              )}

              {hkuLarvaAccount.photos.length > 0 && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={async () => {
                      if (showHkuLarvaPhotos) {
                        setShowHkuLarvaPhotos(false);
                        return;
                      }
                      setShowHkuLarvaPhotos(true);
                      const firstId = hkuLarvaAccount.photos[0]?.id;
                      if (
                        (hkuLarvaPhotosById && firstId && hkuLarvaPhotosById[firstId]) ||
                        loadingHkuLarvaPhotos
                      ) {
                        return;
                      }
                      setLoadingHkuLarvaPhotos(true);
                      try {
                        const shard = await loadHkuOdonataLarvaePhotos(
                          hkuLarvaAccount.suborder
                        );
                        setHkuLarvaPhotosById((prev) => ({
                          ...(prev || {}),
                          ...(shard.photosById || {}),
                        }));
                      } catch {
                        // ignore
                      } finally {
                        setLoadingHkuLarvaPhotos(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-500/40 bg-teal-500/12 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-500/20 dark:text-teal-200"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {showHkuLarvaPhotos
                      ? `收起稚蟲顯微照片 (${hkuLarvaAccount.photos.length})`
                      : `按需展開稚蟲顯微解剖照片 (${hkuLarvaAccount.photos.length} 張)`}
                  </button>

                  {showHkuLarvaPhotos && (
                    loadingHkuLarvaPhotos ? (
                      <p className="flex items-center gap-1.5 py-2 text-xs text-[var(--text-muted)]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
                        正在按需解密 HKU{' '}
                        {hkuLarvaAccount.suborder === 'Anisoptera'
                          ? '差翅亞目'
                          : '束翅亞目'}{' '}
                        稚蟲顯微圖庫…
                      </p>
                    ) : hkuLarvaPhotosById ? (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {hkuLarvaAccount.photos.map((ph) => {
                          const uri = hkuLarvaPhotosById[ph.id];
                          if (!uri) return null;
                          return (
                            <button
                              key={ph.id}
                              type="button"
                              onClick={() =>
                                setZoomedHkuLarvaPhoto({
                                  title: `${primaryTitle} — ${ph.labelZh}`,
                                  subtitle: `${hkuLarvaAccount.hkuSciName} · HKU SBS`,
                                  dataUri: uri,
                                })
                              }
                              className="group flex flex-col overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-left hover:border-teal-500"
                            >
                              <img
                                src={uri}
                                alt={ph.labelZh}
                                loading="lazy"
                                className="h-28 w-full bg-white object-cover transition-transform group-hover:scale-[1.03]"
                              />
                              <span className="truncate px-2 py-1 text-[10px] font-semibold text-[var(--text-primary)]">
                                {ph.labelZh}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null
                  )}
                </div>
              )}
            </CollapsibleDetailCard>
          )}

          {/* HKU Reptiles of Hong Kong (94 species + Checklist Crosswalk + Lazy Photo Gallery) */}
          {hkuReptileAccount && (
            <CollapsibleDetailCard
              title="HKU 香港爬行動物圖鑑檔案（Karsen 1998 更新版）"
              subtitle={`Ecological Restoration & Conservation Lab, HKU · ${
                hkuReptileAccount.group === 'snakes'
                  ? '蛇亞目 Serpentes'
                  : hkuReptileAccount.group === 'lizards'
                    ? '蜥蜴亞目 Lacertilia'
                    : '龜鱉目 Testudines'
              } · ${hkuReptileAccount.family}`}
              icon={<ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
              badge={
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                  {hkuReptileAccount.photos.length > 0
                    ? `${hkuReptileAccount.photos.length} 張實拍圖`
                    : hkuReptileAccount.originStatus || 'HKU 名錄'}
                </span>
              }
              borderClassName="border-emerald-500/35"
              bgClassName="bg-emerald-500/5"
              ariaLabel="HKU 香港爬行動物圖鑑檔案"
              isOpen={isSectionOpen('hkuReptile')}
              onToggle={() => toggleSection('hkuReptile')}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[var(--text-muted)]">
                    HKU 頁面學名：
                    <span className="font-mono-sci italic text-[var(--text-primary)]">
                      {hkuReptileAccount.hkuSciName}
                    </span>
                  </span>
                  {hkuReptileAccount.originStatus && (
                    <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                      現況：{hkuReptileAccount.originStatus}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <a
                    href={hkuReptileAccount.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-semibold text-emerald-700 hover:border-emerald-500 dark:text-emerald-300"
                  >
                    HKU 原頁 <ExternalLink className="h-3 w-3" />
                  </a>
                  {onJumpToLiterature && (
                    <button
                      type="button"
                      onClick={() =>
                        onJumpToLiterature({
                          collectionId: 'hku-reptiles',
                          issueId: `hku-reptiles-fam-${hkuReptileAccount.family.toLowerCase()}`,
                          page: 1,
                          highlightTerm: hkuReptileAccount.scientificName,
                          speciesLabel: primaryTitle,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-semibold text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300"
                    >
                      爬行類文獻 <ArrowUpRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              {(hkuReptileAccount.sizeText ||
                hkuReptileAccount.otherZhNames ||
                hkuReptileAccount.otherEnNames) && (
                <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  {hkuReptileAccount.sizeText && (
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                      <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        體長／背甲長 Size
                      </p>
                      <p className="mt-0.5 text-[var(--text-primary)]">
                        {hkuReptileAccount.sizeText}
                      </p>
                    </div>
                  )}
                  {(hkuReptileAccount.otherZhNames ||
                    hkuReptileAccount.otherEnNames) && (
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                      <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        別名 Other Names
                      </p>
                      <p className="mt-0.5 text-[var(--text-secondary)]">
                        {[
                          hkuReptileAccount.otherZhNames,
                          hkuReptileAccount.otherEnNames,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {(hkuReptileAccount.karsen1998 ||
                hkuReptileAccount.adesKendrick2004 ||
                hkuReptileAccount.uetz) && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/8 p-2.5 text-[11px]">
                  <p className="font-bold text-amber-900 dark:text-amber-300">
                    HKU Checklist (2012) 三書歷史學名對照
                  </p>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[var(--text-secondary)]">
                    <span>
                      Ades &amp; Kendrick (2004):{' '}
                      <strong className="font-mono-sci">
                        {hkuReptileAccount.adesKendrick2004 || '—'}
                      </strong>
                    </span>
                    <span>
                      Karsen et al. (1998):{' '}
                      <strong className="font-mono-sci">
                        {hkuReptileAccount.karsen1998 || '—'}
                      </strong>
                    </span>
                    <span>
                      Uetz:{' '}
                      <strong className="font-mono-sci">
                        {hkuReptileAccount.uetz || '—'}
                      </strong>
                    </span>
                  </div>
                </div>
              )}

              {hkuReptileAccount.descriptionEn && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                    形態與辨識 Description
                  </p>
                  <p className="mt-1 whitespace-pre-line leading-relaxed text-[var(--text-primary)]">
                    {hkuReptileAccount.descriptionEn}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                {hkuReptileAccount.habitatEn && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      生境 Habitat
                    </p>
                    <p className="mt-0.5 whitespace-pre-line leading-relaxed text-[var(--text-secondary)]">
                      {hkuReptileAccount.habitatEn}
                    </p>
                  </div>
                )}
                {hkuReptileAccount.behaviourEn && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      習性與行為 Behaviour
                    </p>
                    <p className="mt-0.5 whitespace-pre-line leading-relaxed text-[var(--text-secondary)]">
                      {hkuReptileAccount.behaviourEn}
                    </p>
                  </div>
                )}
                {hkuReptileAccount.dietEn && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      食性 Diet
                    </p>
                    <p className="mt-0.5 whitespace-pre-line leading-relaxed text-[var(--text-secondary)]">
                      {hkuReptileAccount.dietEn}
                    </p>
                  </div>
                )}
                {hkuReptileAccount.reproductionEn && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      繁殖 Reproduction
                    </p>
                    <p className="mt-0.5 whitespace-pre-line leading-relaxed text-[var(--text-secondary)]">
                      {hkuReptileAccount.reproductionEn}
                    </p>
                  </div>
                )}
                {hkuReptileAccount.distributionEn && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      分佈 Distribution
                    </p>
                    <p className="mt-0.5 whitespace-pre-line leading-relaxed text-[var(--text-secondary)]">
                      {hkuReptileAccount.distributionEn}
                    </p>
                  </div>
                )}
                {hkuReptileAccount.conservationStatusEn && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      保育現況 Conservation Status
                    </p>
                    <p className="mt-0.5 whitespace-pre-line leading-relaxed text-[var(--text-secondary)]">
                      {hkuReptileAccount.conservationStatusEn}
                    </p>
                  </div>
                )}
              </div>

              {hkuReptileAccount.photos.length > 0 && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={async () => {
                      if (showHkuReptilePhotos) {
                        setShowHkuReptilePhotos(false);
                        return;
                      }
                      setShowHkuReptilePhotos(true);
                      const firstId = hkuReptileAccount.photos[0]?.id;
                      if (
                        (hkuReptilePhotosById &&
                          firstId &&
                          hkuReptilePhotosById[firstId]) ||
                        loadingHkuReptilePhotos
                      ) {
                        return;
                      }
                      setLoadingHkuReptilePhotos(true);
                      try {
                        const shard = await loadHkuReptilesPhotos(
                          hkuReptileAccount.group
                        );
                        setHkuReptilePhotosById((prev) => ({
                          ...(prev || {}),
                          ...(shard.photosById || {}),
                        }));
                      } catch {
                        // ignore
                      } finally {
                        setLoadingHkuReptilePhotos(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-500/20 dark:text-emerald-200"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {showHkuReptilePhotos
                      ? `收起 HKU 實拍相簿 (${hkuReptileAccount.photos.length})`
                      : `按需展開 HKU 多角度實拍相簿 (${hkuReptileAccount.photos.length} 張)`}
                  </button>

                  {showHkuReptilePhotos &&
                    (loadingHkuReptilePhotos ? (
                      <p className="flex items-center gap-1.5 py-2 text-xs text-[var(--text-muted)]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                        正在按需解密 HKU{' '}
                        {hkuReptileAccount.group === 'snakes'
                          ? '蛇類'
                          : hkuReptileAccount.group === 'lizards'
                            ? '蜥蜴'
                            : '龜鱉'}{' '}
                        實拍圖庫…
                      </p>
                    ) : hkuReptilePhotosById ? (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {hkuReptileAccount.photos.map((ph) => {
                          const uri = hkuReptilePhotosById[ph.id];
                          if (!uri) return null;
                          return (
                            <button
                              key={ph.id}
                              type="button"
                              onClick={() =>
                                setZoomedHkuLarvaPhoto({
                                  title: `${primaryTitle} — ${ph.labelZh}`,
                                  subtitle: `${hkuReptileAccount.hkuSciName} · © Ecological Restoration & Conservation Lab, HKU`,
                                  dataUri: uri,
                                })
                              }
                              className="group flex flex-col overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-left hover:border-emerald-500"
                            >
                              <img
                                src={uri}
                                alt={ph.labelZh}
                                loading="lazy"
                                className="h-28 w-full bg-white object-cover transition-transform group-hover:scale-[1.03]"
                              />
                              <span className="truncate px-2 py-1 text-[10px] font-semibold text-[var(--text-primary)]">
                                {ph.labelZh}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null)}
                </div>
              )}
              <p className="text-[10px] text-[var(--text-muted)]">
                © Ecological Restoration &amp; Conservation Lab, School of Biological Sciences, HKU（個人加密學習存檔）
              </p>
            </CollapsibleDetailCard>
          )}

          {/* Reels (2019 / 2020) IDF Hong Kong Conservation Value & 33-Site Survey Occurrence Card */}
          {reelsAssessment && jidfIndex && (
            <CollapsibleDetailCard
              title="Reels (2019 / 2020) 本地保育評估與 33 調查點實錄"
              subtitle="Journal of the International Dragonfly Fund (IDF Nos. 30–31)"
              icon={<ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
              badge={
                reelsAssessment.recordedSiteNumbers.length > 0 ? (
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                    {reelsAssessment.recordedSiteNumbers.length} 處
                  </span>
                ) : null
              }
              borderClassName="border-emerald-500/35"
              ariaLabel="Reels 2019 2020 香港蜻蜓保育評估與調查點實錄"
              isOpen={isSectionOpen('reelsAssessment')}
              onToggle={() => toggleSection('reelsAssessment')}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[var(--text-muted)]">
                  Graham T. Reels · Journal of the International Dragonfly Fund (IDF Nos. 30–31)
                </p>
                {onJumpToLiterature && (
                  <div className="flex flex-wrap gap-1.5">
                    {reelsAssessment.table2Page && (
                      <button
                        type="button"
                        onClick={() =>
                          onJumpToLiterature({
                            collectionId: 'jidf-reels',
                            issueId: 'jidf2019-table2',
                            page: reelsAssessment.table2Page,
                            highlightTerm: reelsAssessment.bookSciName,
                            speciesLabel: primaryTitle,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300"
                      >
                        IDF No.30 P.{reelsAssessment.table2Page}
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onJumpToLiterature({
                          collectionId: 'jidf-reels',
                          issueId: 'jidf2020-sites',
                          page: 6,
                          highlightTerm: reelsAssessment.bookSciName,
                          speciesLabel: primaryTitle,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] hover:border-emerald-500"
                    >
                      IDF No.31 調查報告 <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {reelsAssessment.conservationStatus && (
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-bold text-emerald-800 dark:text-emerald-300">
                    Reels 2019 本地現況：{reelsAssessment.conservationStatus}
                  </span>
                )}
                {reelsAssessment.redList && (
                  <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 font-mono-sci text-[11px] font-semibold text-[var(--text-secondary)]">
                    Red List: {reelsAssessment.redList}
                  </span>
                )}
              </div>

              {reelsAssessment.notesEn && (
                <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {reelsAssessment.notesEn}
                </p>
              )}

              {reelsAssessment.recordedSiteNumbers.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                    2016–2017 全港 33 點重點調查實錄地點（共{' '}
                    {reelsAssessment.recordedSiteNumbers.length} 處，點擊直達生態地圖）：
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {reelsAssessment.recordedSiteNumbers.map((num) => {
                      const st = jidfIndex.sites.find((s) => s.siteNumber === num);
                      if (!st) return null;
                      const targetSpotId =
                        st.mergedEcoSpotId || `reels-site-${st.siteNumber}`;
                      return (
                        <button
                          key={num}
                          type="button"
                          onClick={() => {
                            onClose();
                            onJumpToSpot(targetSpotId);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-900 transition-colors hover:bg-emerald-500/20 dark:text-emerald-200"
                        >
                          <MapPin className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span>{st.zhName}</span>
                          {st.conservationRank != null && (
                            <span className="font-mono-sci text-[10px] opacity-75">
                              #{st.conservationRank}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </CollapsibleDetailCard>
          )}

          {/* HKBIH (bih.gov.hk) Official Structured Species Profile */}
          {hkbihProfile && (
            <CollapsibleDetailCard
              title="香港生物多樣性資訊站（HKBIH）官方檔案"
              subtitle={`類群：${hkbihProfile.gz}${hkbihProfile.sg ? ` · ${hkbihProfile.sg}` : ''}${hkbihProfile.pt ? ` · ${hkbihProfile.pt}` : ''}`}
              icon={<ShieldCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />}
              borderClassName="border-teal-500/35"
              ariaLabel="香港生物多樣性資訊站官方檔案"
              isOpen={isSectionOpen('hkbih')}
              onToggle={() => toggleSection('hkbih')}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[var(--text-muted)]">
                  類群：{hkbihProfile.gz}
                  {hkbihProfile.sg ? ` · ${hkbihProfile.sg}` : ''}
                  {hkbihProfile.pt ? ` · ${hkbihProfile.pt}` : ''}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <a
                    href={hkbihProfile.u}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-teal-500/40 bg-teal-500/10 px-2.5 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-500/20 dark:text-teal-300"
                  >
                    前往 HKBIH 原頁 <ExternalLink className="h-3 w-3" />
                  </a>
                  {hkbihProfile.du && (
                    <a
                      href={hkbihProfile.du}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
                    >
                      香港植物標本室 <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>

              {/* Legal Protection, Origin & Conservation Status Badges */}
              {(hkbihProfile.c170 ||
                hkbihProfile.c586 ||
                hkbihProfile.c96 ||
                hkbihProfile.nat ||
                hkbihProfile.end ||
                hkbihProfile.inv ||
                hkbihProfile.iucn ||
                hkbihProfile.hkr ||
                hkbihProfile.fel ||
                hkbihProfile.cvr ||
                hkbihProfile.rpp ||
                hkbihProfile.cpr ||
                hkbihProfile.cit) && (
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {hkbihProfile.c170 && (
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                      香港法例第 170 章保護
                    </span>
                  )}
                  {hkbihProfile.c586 && (
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                      香港法例第 586 章保護
                    </span>
                  )}
                  {hkbihProfile.c96 && (
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                      香港法例第 96 章保護
                    </span>
                  )}
                  {hkbihProfile.nat && (
                    <span className="rounded-md bg-[var(--bg-muted)] px-2 py-0.5 font-medium text-[var(--text-primary)]">
                      {hkbihProfile.nat}
                    </span>
                  )}
                  {hkbihProfile.end && (
                    <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                      {hkbihProfile.end}
                    </span>
                  )}
                  {hkbihProfile.inv && (
                    <span className="rounded-md bg-red-500/15 px-2 py-0.5 font-semibold text-red-700 dark:text-red-300">
                      {hkbihProfile.inv}
                    </span>
                  )}
                  {hkbihProfile.iucn && (
                    <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent-primary)]">
                      IUCN：{hkbihProfile.iucn}
                    </span>
                  )}
                  {hkbihProfile.hkr && (
                    <span className="rounded-md bg-[var(--bg-muted)] px-2 py-0.5 text-[var(--text-secondary)]">
                      香港紅皮書：{hkbihProfile.hkr}
                    </span>
                  )}
                  {hkbihProfile.fel && (
                    <span className="rounded-md bg-[var(--bg-muted)] px-2 py-0.5 text-[var(--text-secondary)]">
                      Fellowes (2002)：{hkbihProfile.fel}
                    </span>
                  )}
                  {hkbihProfile.cvr && (
                    <span className="rounded-md bg-[var(--bg-muted)] px-2 py-0.5 text-[var(--text-secondary)]">
                      中國脊椎動物紅皮書：{hkbihProfile.cvr}
                    </span>
                  )}
                  {hkbihProfile.rpp && (
                    <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-medium text-amber-700 dark:text-amber-300">
                      香港珍稀瀕危植物：{hkbihProfile.rpp}
                    </span>
                  )}
                  {hkbihProfile.cpr && (
                    <span className="rounded-md bg-[var(--bg-muted)] px-2 py-0.5 text-[var(--text-secondary)]">
                      中國植物紅皮書：{hkbihProfile.cpr}
                    </span>
                  )}
                  {hkbihProfile.cit && (
                    <span className="rounded-md bg-[var(--bg-muted)] px-2 py-0.5 text-[var(--text-secondary)]">
                      CITES：{hkbihProfile.cit}
                    </span>
                  )}
                </div>
              )}

              {/* Plant Flowering & Fruiting Periods */}
              {(hkbihProfile.fl || hkbihProfile.fr) && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {hkbihProfile.fl && (
                    <div className="rounded-lg bg-[var(--bg-elevated)] p-2.5 text-xs">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                        開花期
                      </span>
                      <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
                        {hkbihProfile.fl}
                      </p>
                    </div>
                  )}
                  {hkbihProfile.fr && (
                    <div className="rounded-lg bg-[var(--bg-elevated)] p-2.5 text-xs">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                        結果期
                      </span>
                      <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
                        {hkbihProfile.fr}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Official Description, Habitat & Distribution */}
              {(hkbihProfile.dt || hkbihProfile.de) && (
                <div className="rounded-lg bg-[var(--bg-elevated)] p-3 text-xs leading-relaxed text-[var(--text-primary)]">
                  <p className="mb-1 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                    官方形態與生態描述
                  </p>
                  <p className="whitespace-pre-line">
                    {hkbihProfile.dt || hkbihProfile.de}
                  </p>
                </div>
              )}

              {(hkbihProfile.ht || hkbihProfile.ld || hkbihProfile.gd) && (
                <dl className="grid grid-cols-1 gap-2 rounded-lg bg-[var(--bg-elevated)] p-3 text-xs sm:grid-cols-2">
                  {hkbihProfile.ht && (
                    <div>
                      <dt className="text-[11px] font-semibold text-[var(--text-muted)]">
                        典型生境
                      </dt>
                      <dd className="mt-0.5 leading-relaxed text-[var(--text-primary)]">
                        {hkbihProfile.ht}
                      </dd>
                    </div>
                  )}
                  {hkbihProfile.ld && (
                    <div>
                      <dt className="text-[11px] font-semibold text-[var(--text-muted)]">
                        香港本地分佈
                      </dt>
                      <dd className="mt-0.5 leading-relaxed text-[var(--text-primary)]">
                        {hkbihProfile.ld}
                      </dd>
                    </div>
                  )}
                  {hkbihProfile.gd && (
                    <div className="sm:col-span-2">
                      <dt className="text-[11px] font-semibold text-[var(--text-muted)]">
                        全球分佈
                      </dt>
                      <dd className="mt-0.5 leading-relaxed text-[var(--text-primary)]">
                        {hkbihProfile.gd}
                      </dd>
                    </div>
                  )}
                </dl>
              )}

              {(hkbihProfile.az || hkbihProfile.syn || hkbihProfile.rm) && (
                <div className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                  {hkbihProfile.az && <p>別名：{hkbihProfile.az}</p>}
                  {hkbihProfile.syn && (
                    <p>
                      異名：
                      <span className="font-mono-sci italic">
                        {hkbihProfile.syn}
                      </span>
                    </p>
                  )}
                  {hkbihProfile.rm && <p>備註：{hkbihProfile.rm}</p>}
                </div>
              )}

              <p className="border-t border-[var(--border-subtle)] pt-2 text-[10px] text-[var(--text-muted)]">
                資料來源：{hkbihBundle?.copyright || '漁農自然護理署 香港生物多樣性資訊站（HKBIH · bih.gov.hk）'}
                {hkbihProfile.dp ? ` · 資料提供者：${hkbihProfile.dp}` : ''}
                {hkbihProfile.do ? ` · 資料擁有人：${hkbihProfile.do}` : ''}
              </p>
            </CollapsibleDetailCard>
          )}

          {/* 《香港物種探索》 Bidirectional Literature & ID Excerpts */}
          {literatureEntry && literatureEntry.excerpts.length > 0 && (
            <CollapsibleDetailCard
              title="《香港物種探索》文獻與辨識摘錄"
              subtitle={`第 1–28 期共提及 ${literatureEntry.totalMentions} 頁次`}
              icon={<FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />}
              badge={
                <span className="rounded-full bg-indigo-500/12 px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                  {literatureEntry.excerpts.length} 摘錄
                </span>
              }
              borderClassName="border-indigo-500/30"
              ariaLabel="香港物種探索文獻與辨識摘錄"
              isOpen={isSectionOpen('literature')}
              onToggle={() => toggleSection('literature')}
            >
              <p className="text-[11px] text-[var(--text-muted)]">
                漁護署《香港物種探索》（第 1–28 期）共提及{' '}
                <strong className="text-[var(--text-primary)]">
                  {literatureEntry.totalMentions}
                </strong>{' '}
                頁次；以下自動整理最具辨識與生態實用價值的段落：
              </p>

              <div className="space-y-2.5">
                {literatureEntry.excerpts.map((ex, idx) => (
                  <div
                    key={`${ex.issueId}-${ex.page}-${idx}`}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="rounded bg-indigo-500/12 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                          {ex.issueLabel}
                          {ex.page > 0 ? ` · P.${ex.page}` : ' · 附表'}
                        </span>
                        {ex.dateLabel && (
                          <span className="text-[10px] text-[var(--text-muted)]">
                            {ex.dateLabel}
                          </span>
                        )}
                        {ex.categories.map((cat) => (
                          <span
                            key={cat}
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              cat === '辨識特徵'
                                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                : cat === '生境生態'
                                  ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                                  : cat === '分佈季節'
                                    ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300'
                                    : cat === '新紀錄／保育'
                                      ? 'bg-rose-500/15 text-rose-800 dark:text-rose-300'
                                      : 'bg-[var(--bg-muted)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {cat}
                          </span>
                        ))}
                      </div>

                      {onJumpToLiterature && (
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToLiterature({
                              issueId: ex.issueId,
                              page: ex.page,
                              highlightTerm: ex.matchedTerm,
                              speciesLabel: primaryTitle,
                              openSupplement: ex.page === 0,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-indigo-500/35 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300 shrink-0"
                        >
                          {ex.page > 0
                            ? `前往文獻閱讀全文（P.${ex.page}）`
                            : '前往第 26 期附表'}
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                      {ex.snippet}
                    </p>
                  </div>
                ))}
              </div>

              {literatureEntry.occurrences.length >
                literatureEntry.excerpts.length &&
                onJumpToLiterature && (
                  <div className="border-t border-[var(--border-subtle)] pt-2">
                    <p className="text-[10px] font-semibold text-[var(--text-muted)]">
                      全部出現期數與頁碼（點擊直達原文）：
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {literatureEntry.occurrences.slice(0, 24).map(([issId, issNum, pg], i) => (
                        <button
                          key={`${issId}-${pg}-${i}`}
                          type="button"
                          onClick={() =>
                            onJumpToLiterature({
                              issueId: issId,
                              page: pg,
                              highlightTerm: scientificName,
                              speciesLabel: primaryTitle,
                            })
                          }
                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono-sci text-[10px] text-[var(--text-secondary)] hover:border-indigo-500 hover:text-indigo-700 dark:hover:text-indigo-300"
                        >
                          #{issNum} P.{pg}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
            </CollapsibleDetailCard>
          )}

          {/* Dual-Source Animal Vocalizations & Sonograms (Xeno-canto v3 + iNaturalist; vocal taxa only) */}
          {isVocalTaxon && (
            <CollapsibleDetailCard
              title="動物叫聲與聲譜（Xeno-canto & iNaturalist）"
              subtitle="鳥類／兩棲／哺乳／鳴蟲實地錄音與聲譜"
              icon={<Volume2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
              borderClassName="border-emerald-500/30"
              bodyClassName="p-0"
              isOpen={isSectionOpen('audio')}
              onToggle={() => toggleSection('audio')}
            >
              <SpeciesAudioSection
                scientificName={scientificName}
                zhName={primaryTitle}
                inatTaxonId={effectiveINatId}
                taxonomy={{
                  kingdom: activeOfficial?.kingdom,
                  className: activeOfficial?.className,
                  order: activeOfficial?.order,
                  family: activeOfficial?.family,
                  taxonGroup: species?.taxonGroup,
                }}
              />
            </CollapsibleDetailCard>
          )}

          {/* eBird Hong Kong Official Profile, 14-Day Sightings & Macaulay Library Links (Birds only) */}
          {isBird && ebirdTaxon && (
            <CollapsibleDetailCard
              title={`eBird 香港官方檔案與近 ${ebirdBundle?.recentWindowDays ?? 14} 日鳥訊`}
              subtitle={`Clements #${ebirdTaxon.to} · code: ${ebirdTaxon.c}`}
              icon={<Bird className="h-4 w-4 text-sky-600 dark:text-sky-400" />}
              badge={
                ebirdSightings.length > 0 ? (
                  <span className="rounded-full bg-sky-500/15 px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                    {ebirdSightings.length} 筆
                  </span>
                ) : null
              }
              borderClassName="border-sky-500/35"
              ariaLabel="eBird 香港官方檔案與近 14 日鳥訊"
              isOpen={isSectionOpen('ebird')}
              onToggle={() => toggleSection('ebird')}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[var(--text-muted)]">
                  Cornell Lab of Ornithology · Clements 分類序 #{ebirdTaxon.to}
                  {ebirdTaxon.zh ? ` · eBird 港名：${ebirdTaxon.zh}` : ''}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border border-sky-500/35 bg-sky-500/12 px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                    code: {ebirdTaxon.c}
                  </span>
                  {ebirdTaxon.hk === 1 && (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                      香港 eBird 名錄物種
                    </span>
                  )}
                </div>
              </div>

              {/* Three Official eBird Direct Links */}
              <div className="flex flex-wrap gap-2">
                <a
                  href={`https://ebird.org/species/${ebirdTaxon.c}/HK`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  eBird 香港專頁 <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href={`https://ebird.org/barchart?r=HK&spp=${ebirdTaxon.c}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
                >
                  <BarChart3 className="h-3.5 w-3.5" /> 香港全年 Bar Chart{' '}
                  <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href={`https://media.ebird.org/catalog?taxonCode=${ebirdTaxon.c}&regionCode=HK`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-sky-500 hover:text-sky-700 dark:hover:text-sky-300"
                >
                  Macaulay Library 相片／錄音庫{' '}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              {/* Recent 14-day HK Sightings for this species */}
              {ebirdSightings.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    香港近 {ebirdBundle?.recentWindowDays ?? 14} 日目擊紀錄（共{' '}
                    {ebirdSightings.length} 筆）
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {ebirdSightings.slice(0, 8).map((s) => (
                      <div
                        key={`${s.subId}-${s.locId}-${s.obsDt}`}
                        className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {s.locName}
                            </span>
                            {s.isNotable && (
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.2 text-[9px] font-bold text-amber-800 dark:text-amber-300">
                                罕鳥 Notable
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 font-mono-sci text-[10px] text-[var(--text-muted)]">
                            {s.obsDt}
                            {s.howMany != null ? ` · 數量 ${s.howMany}` : ''}
                            {s.userDisplayName ? ` · ${s.userDisplayName}` : ''}
                          </p>
                        </div>
                        {s.subId && (
                          <a
                            href={`https://ebird.org/checklist/${s.subId}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex shrink-0 items-center gap-0.5 rounded border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
                          >
                            清單 <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  最近 {ebirdBundle?.recentWindowDays ?? 14} 日快照中暫未見此鳥種於香港嘅最新回報，可點擊上方「香港全年 Bar Chart」檢視歷年香港各月出現頻率。
                </p>
              )}

              {/* Optional 12-Month Local EBD Frequency Chart */}
              {ebirdTaxon.mf && ebirdTaxon.mf.length === 12 && (
                <div className="border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                    <span className="font-semibold text-[var(--text-primary)]">
                      eBird 香港 1–12 月清單出現頻率（本地 EBD 統計）
                    </span>
                    {ebirdBundle?.ebdMeta && (
                      <span className="text-[10px] text-[var(--text-muted)]">
                        共 {ebirdBundle.ebdMeta.totalCompleteChecklists.toLocaleString()} 份完整清單
                      </span>
                    )}
                  </div>
                  <div className="mt-2 grid grid-cols-12 items-end gap-1">
                    {ebirdTaxon.mf.map((freq, idx) => {
                      const maxFreq = Math.max(1, ...(ebirdTaxon.mf || [1]));
                      const hPct =
                        freq > 0
                          ? Math.max(12, Math.round((freq / maxFreq) * 100))
                          : 4;
                      return (
                        <div
                          key={idx}
                          className="flex flex-col items-center gap-1"
                          title={`${idx + 1}月：${freq}%`}
                        >
                          <div className="flex h-14 w-full items-end rounded-t bg-[var(--bg-muted)]/60 p-0.5">
                            <div
                              className={`w-full rounded-t ${
                                freq > 0 ? 'bg-sky-500' : 'bg-[var(--border-strong)] opacity-40'
                              }`}
                              style={{ height: `${hPct}%` }}
                            />
                          </div>
                          <span className="font-mono-sci text-[9px] text-[var(--text-muted)]">
                            {idx + 1}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <p className="border-t border-[var(--border-subtle)] pt-2 text-[10px] text-[var(--text-muted)]">
                資料出處：eBird API 2.0 (Cornell Lab of Ornithology) · 香港快照更新於{' '}
                {ebirdBundle?.generatedAt.slice(0, 10) || '近期'}
              </p>
            </CollapsibleDetailCard>
          )}

          {/* Book #12: 《中國香港及華南鳥類野外手冊》（尹璉、費嘉倫、林超英） */}
          {hkscBirdAccount && (
            <CollapsibleDetailCard
              title="《中國香港及華南鳥類野外手冊》野外辨識檔案"
              subtitle={`尹璉、費嘉倫、林超英 著 · ${hkscBirdAccount.zhName} · P.${hkscBirdAccount.bookPage}`}
              icon={<Bird className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />}
              borderClassName="border-cyan-500/35"
              ariaLabel="中國香港及華南鳥類野外手冊檔案"
              isOpen={isSectionOpen('hkscBird')}
              onToggle={() => toggleSection('hkscBird')}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-[11px] text-[var(--text-muted)]">
                  尹璉、費嘉倫、林超英 著 · 書名：{hkscBirdAccount.zhName}（
                  {hkscBirdAccount.enName}）· P.{hkscBirdAccount.bookPage}
                </p>
                {onJumpToLiterature && (
                  <button
                    type="button"
                    onClick={() =>
                      onJumpToLiterature({
                        collectionId: 'hksc-birds',
                        issueId: hkscBirdAccount.chapterId,
                        page: hkscBirdAccount.bookPage,
                        highlightTerm: hkscBirdAccount.scientificName,
                        speciesLabel: hkscBirdAccount.zhName,
                      })
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-semibold text-cyan-800 hover:bg-cyan-500/20 dark:text-cyan-300"
                  >
                    前往文獻 P.{hkscBirdAccount.bookPage}{' '}
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
              </div>

              {hkscBirdAccount.observationNotesZh && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
                  <p className="text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                    觀察要點
                  </p>
                  <p className="mt-1 leading-relaxed text-[var(--text-primary)]">
                    {hkscBirdAccount.observationNotesZh}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                {hkscBirdAccount.statusZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      居留狀況
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {hkscBirdAccount.statusZh}
                    </p>
                  </div>
                )}
                {hkscBirdAccount.distributionZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      華南及香港分佈
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {hkscBirdAccount.distributionZh}
                    </p>
                  </div>
                )}
              </div>
            </CollapsibleDetailCard>
          )}

          {/* Book #13: 《中國鳥類觀察手冊》（劉陽、陳水華 主編） */}
          {cnBirdAccount && (
            <CollapsibleDetailCard
              title="《中國鳥類觀察手冊》全國觀察檔案"
              subtitle={`劉陽、陳水華 主編 · ${cnBirdAccount.zhName} · P.${cnBirdAccount.bookPage}`}
              icon={<BookOpen className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
              borderClassName="border-blue-500/35"
              ariaLabel="中國鳥類觀察手冊檔案"
              isOpen={isSectionOpen('cnBird')}
              onToggle={() => toggleSection('cnBird')}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-[11px] text-[var(--text-muted)]">
                  劉陽、陳水華 主編 · 湖南科學技術出版社 · {cnBirdAccount.zhName}（
                  {cnBirdAccount.enName}）· P.{cnBirdAccount.bookPage}
                </p>
                {onJumpToLiterature && (
                  <button
                    type="button"
                    onClick={() =>
                      onJumpToLiterature({
                        collectionId: 'cn-birds-2021',
                        issueId: cnBirdAccount.chapterId,
                        page: cnBirdAccount.bookPage,
                        highlightTerm: cnBirdAccount.scientificName,
                        speciesLabel: cnBirdAccount.zhName,
                      })
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-500/40 bg-blue-500/10 px-2 py-0.5 text-[11px] font-semibold text-blue-800 hover:bg-blue-500/20 dark:text-blue-300"
                  >
                    前往文獻 P.{cnBirdAccount.bookPage}{' '}
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
              </div>

              {(cnBirdAccount.lengthCm || cnBirdAccount.wingspanCm) && (
                <div className="flex flex-wrap gap-2 text-xs">
                  {cnBirdAccount.lengthCm && (
                    <span className="rounded-md bg-blue-500/12 px-2 py-0.5 font-mono-sci font-semibold text-blue-800 dark:text-blue-200">
                      體長 L：{cnBirdAccount.lengthCm}
                    </span>
                  )}
                  {cnBirdAccount.wingspanCm && (
                    <span className="rounded-md bg-blue-500/12 px-2 py-0.5 font-mono-sci font-semibold text-blue-800 dark:text-blue-200">
                      翼展 WS：{cnBirdAccount.wingspanCm}
                    </span>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                {cnBirdAccount.habitatZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-blue-700 dark:text-blue-300">
                      生境
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-primary)]">
                      {cnBirdAccount.habitatZh}
                    </p>
                  </div>
                )}
                {cnBirdAccount.habitsZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-blue-700 dark:text-blue-300">
                      習性
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-primary)]">
                      {cnBirdAccount.habitsZh}
                    </p>
                  </div>
                )}
                {cnBirdAccount.distributionZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      全國分佈
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {cnBirdAccount.distributionZh}
                    </p>
                  </div>
                )}
                {cnBirdAccount.voiceZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      鳴聲記述
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {cnBirdAccount.voiceZh}
                    </p>
                  </div>
                )}
              </div>
            </CollapsibleDetailCard>
          )}

          {/* Book #11: Collins Birds of the World Global Field Guide Card */}
          {collinsBirdAccount && (
            <CollapsibleDetailCard
              title="《Collins Birds of the World》全球野外檔案"
              subtitle={`${collinsBirdAccount.enName}${collinsBirdAccount.plateNumber ? ` · Plate ${collinsBirdAccount.plateNumber}` : ''}${collinsBirdAccount.sizeCm ? ` · ${collinsBirdAccount.sizeCm}` : ''}`}
              icon={<Bird className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />}
              borderClassName="border-indigo-500/35"
              ariaLabel="Collins 世界鳥類檔案"
              isOpen={isSectionOpen('collinsBird')}
              onToggle={() => toggleSection('collinsBird')}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-[11px] text-[var(--text-muted)]">
                  {collinsBirdAccount.enName} · {collinsBirdAccount.familyZh}{' '}
                  {collinsBirdAccount.family}
                  {collinsBirdAccount.plateNumber
                    ? ` · Plate ${collinsBirdAccount.plateNumber}`
                    : ''}
                  {collinsBirdAccount.sizeCm ? ` · ${collinsBirdAccount.sizeCm}` : ''}
                </p>
                {onJumpToLiterature && (
                  <button
                    type="button"
                    onClick={() =>
                      onJumpToLiterature({
                        collectionId: 'collins-birds',
                        issueId: collinsBirdAccount.chapterId,
                        page: collinsBirdAccount.pdfPage,
                        highlightTerm: collinsBirdAccount.scientificName,
                        speciesLabel: collinsBirdAccount.enName,
                      })
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-indigo-500/40 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-500/20 dark:text-indigo-300"
                  >
                    前往文獻 <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
              </div>

              {collinsBirdAccount.notesEn && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
                  <p className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                    Field Identification &amp; Behaviour
                  </p>
                  <p className="mt-1 leading-relaxed text-[var(--text-primary)]">
                    {collinsBirdAccount.notesEn}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
                {collinsBirdAccount.voiceEn && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      Voice (V)
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {collinsBirdAccount.voiceEn}
                    </p>
                  </div>
                )}
                {collinsBirdAccount.habitatEn && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      Habitat (H)
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {collinsBirdAccount.habitatEn}
                    </p>
                  </div>
                )}
                {collinsBirdAccount.distributionEn && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      Global Distribution (D)
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {collinsBirdAccount.distributionEn}
                    </p>
                  </div>
                )}
              </div>
            </CollapsibleDetailCard>
          )}

          {/* Book #15: The Handbook of Bird Identification (Beaman & Madge) */}
          {beamanMadgeAccount && (
            <CollapsibleDetailCard
              title="《The Handbook of Bird Identification》羽衣與換羽深度檔案"
              subtitle={`Mark Beaman & Steve Madge · ${beamanMadgeAccount.enName}${beamanMadgeAccount.measurements ? ` · ${beamanMadgeAccount.measurements.slice(0, 48)}` : ''}`}
              icon={<Bird className="h-4 w-4 text-sky-600 dark:text-sky-400" />}
              borderClassName="border-sky-500/35"
              ariaLabel="Beaman and Madge 鳥類羽衣與換羽辨識檔案"
              isOpen={isSectionOpen('beamanMadgeBird')}
              onToggle={() => toggleSection('beamanMadgeBird')}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-[11px] text-[var(--text-muted)]">
                  Mark Beaman &amp; Steve Madge · {beamanMadgeAccount.enName} (
                  <span className="font-mono-sci italic">
                    {beamanMadgeAccount.scientificName}
                  </span>
                  )
                </p>
                {onJumpToLiterature && (
                  <button
                    type="button"
                    onClick={() =>
                      onJumpToLiterature({
                        collectionId: 'beaman-madge-birds',
                        issueId: beamanMadgeAccount.chapterId,
                        page: 1,
                        highlightTerm: beamanMadgeAccount.scientificName,
                        speciesLabel: beamanMadgeAccount.enName,
                      })
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-500/20 dark:text-sky-300"
                  >
                    前往文獻 <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
              </div>

              {beamanMadgeAccount.measurements && (
                <p className="rounded-md bg-sky-500/10 px-2.5 py-1.5 font-mono-sci text-[11px] font-semibold text-sky-900 dark:text-sky-200">
                  {beamanMadgeAccount.measurements}
                </p>
              )}

              {beamanMadgeAccount.identification && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
                  <p className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                    IDENTIFICATION（野外辨識與相似種）
                  </p>
                  <p className="mt-1 leading-relaxed text-[var(--text-primary)]">
                    {beamanMadgeAccount.identification}
                  </p>
                </div>
              )}

              {beamanMadgeAccount.sexAge && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
                  <p className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                    SEX / AGE &amp; MOULT（性別、齡期羽衣與換羽）
                  </p>
                  <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                    {beamanMadgeAccount.sexAge}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                {beamanMadgeAccount.voice && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      VOICE（鳴聲）
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {beamanMadgeAccount.voice}
                    </p>
                  </div>
                )}
                {beamanMadgeAccount.statusHabitat && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      STATUS / HABITAT（生境與現況）
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {beamanMadgeAccount.statusHabitat}
                    </p>
                  </div>
                )}
                {beamanMadgeAccount.variation && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 sm:col-span-2">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      GEOGRAPHICAL VARIATION（亞種變異）
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {beamanMadgeAccount.variation}
                    </p>
                  </div>
                )}
              </div>
            </CollapsibleDetailCard>
          )}

          {/* Books #5-6: Green Power HK Butterfly Surveyor Training Notes (2022) */}
          {hkButterflyNotes.length > 0 && (
            <CollapsibleDetailCard
              title="綠色力量「蝴蝶普查員」香港實戰辨認筆記（2022）"
              subtitle={`第 ${hkButterflyNotes[0].lecturePart} 部份 P.${hkButterflyNotes[0].page} · 條列辨認特徵與香港相似種對比`}
              icon={<Sprout className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
              badge={
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                  {hkButterflyNotes.length} 條目
                </span>
              }
              borderClassName="border-emerald-500/35"
              ariaLabel="綠色力量蝴蝶普查員香港實戰辨認筆記"
              isOpen={isSectionOpen('hkButterflyNotes')}
              onToggle={() => toggleSection('hkButterflyNotes')}
            >
              <div className="space-y-3">
                {hkButterflyNotes.map((acc) => (
                  <div
                    key={acc.id}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[var(--text-primary)]">
                        {acc.zhName}
                        {acc.formNote ? `（${acc.formNote}）` : ''}
                        <span className="ml-1.5 font-normal text-[11px] text-[var(--text-muted)]">
                          {acc.traditionalFamilyZh} · 第 {acc.lecturePart} 部份 P.{acc.page}
                        </span>
                      </span>
                      {onJumpToLiterature && (
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToLiterature({
                              collectionId: 'gp-butterfly-notes',
                              issueId: acc.chapterId,
                              page: acc.page,
                              highlightTerm: acc.zhName,
                              speciesLabel: acc.zhName,
                            })
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300"
                        >
                          前往筆記 P.{acc.page} <ArrowUpRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    {acc.diagnosticBullets.length > 0 && (
                      <div>
                        <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          實戰辨認特徵
                        </p>
                        <ol className="mt-1 list-decimal space-y-0.5 pl-4 leading-relaxed text-[var(--text-primary)]">
                          {acc.diagnosticBullets.map((b, bi) => (
                            <li key={bi}>{b}</li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {acc.similarSpecies.length > 0 && (
                      <div className="border-t border-[var(--border-subtle)] pt-2 space-y-1.5">
                        <p className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          香港常見相似種區別（點擊物種名直跳詳情）
                        </p>
                        <div className="space-y-1">
                          {acc.similarSpecies.map((sim, si) => (
                            <div
                              key={`${sim.zhName}-${si}`}
                              className="flex flex-wrap items-baseline gap-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]"
                            >
                              {sim.scientificName && onSelectOfficialSpecies ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const all = await loadAllOfficialBiodiversity();
                                    const targetLower = sim.scientificName.toLowerCase();
                                    const hit = all.find(
                                      (s) =>
                                        s.scientificName.toLowerCase() === targetLower ||
                                        s.scientificName.toLowerCase().startsWith(targetLower.split(' ').slice(0, 2).join(' '))
                                    );
                                    if (hit) onSelectOfficialSpecies(hit);
                                  }}
                                  className="font-semibold text-[var(--accent-primary)] underline decoration-dotted hover:decoration-solid"
                                >
                                  {sim.zhName}
                                </button>
                              ) : (
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {sim.zhName}
                                </span>
                              )}
                              {sim.differenceZh && (
                                <span>— {sim.differenceZh}</span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </CollapsibleDetailCard>
          )}

          {/* Books #20-25: 《臺灣蝶類誌》全五卷雙語專業檔案（寄主植物・臺灣名・生物學・標本紀錄） */}
          {twButterflyAccount && (
            <CollapsibleDetailCard
              title={`《臺灣蝶類誌》雙語專業檔案（第 ${twButterflyAccount.volume} 卷 · ${twButterflyAccount.familyZh}）`}
              subtitle={`徐堉峰等著 · 臺灣名：${twButterflyAccount.zhNameTw} · P.${twButterflyAccount.bookPage}`}
              icon={<Sprout className="h-4 w-4 text-pink-600 dark:text-pink-400" />}
              borderClassName="border-pink-500/35"
              ariaLabel="臺灣蝶類誌雙語專業檔案"
              isOpen={isSectionOpen('twButterfly')}
              onToggle={() => toggleSection('twButterfly')}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-[11px] text-[var(--text-muted)]">
                  徐堉峰等著 · 林務局 · 臺灣權威名：
                  <strong className="text-[var(--text-primary)]">
                    {twButterflyAccount.zhNameTw}
                  </strong>
                  {twButterflyAccount.altNamesTw?.length
                    ? `（別名：${twButterflyAccount.altNamesTw.join('／')}）`
                    : ''}
                  {' · '}P.{twButterflyAccount.bookPage}
                </p>
                {onJumpToLiterature && (
                  <button
                    type="button"
                    onClick={() =>
                      onJumpToLiterature({
                        collectionId: 'tw-butterflies',
                        issueId: twButterflyAccount.chapterId,
                        page: twButterflyAccount.bookPage,
                        highlightTerm: twButterflyAccount.scientificName,
                        speciesLabel: twButterflyAccount.zhNameTw,
                      })
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-pink-500/40 bg-pink-500/10 px-2 py-0.5 text-[11px] font-semibold text-pink-800 hover:bg-pink-500/20 dark:text-pink-300"
                  >
                    前往文獻 P.{twButterflyAccount.bookPage}{' '}
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
              </div>

              {(twButterflyAccount.hostPlantsZh || twButterflyAccount.hostPlantsEn) && (
                <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3 text-xs space-y-1">
                  <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    幼蟲寄主植物（Larval Host Plants）
                  </p>
                  {twButterflyAccount.hostPlantsZh && (
                    <p className="leading-relaxed text-[var(--text-primary)]">
                      {twButterflyAccount.hostPlantsZh}
                    </p>
                  )}
                  {twButterflyAccount.hostPlantsEn && (
                    <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {twButterflyAccount.hostPlantsEn}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                {twButterflyAccount.taiwanDistZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-pink-700 dark:text-pink-300">
                      臺灣分佈
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-primary)]">
                      {twButterflyAccount.taiwanDistZh}
                    </p>
                  </div>
                )}
                {twButterflyAccount.globalDistZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      世界分佈
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {twButterflyAccount.globalDistZh}
                    </p>
                  </div>
                )}
                {twButterflyAccount.biologyZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 sm:col-span-2">
                    <p className="text-[10px] font-bold text-pink-700 dark:text-pink-300">
                      生物學（世代／越冬／習性）
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-primary)]">
                      {twButterflyAccount.biologyZh}
                    </p>
                  </div>
                )}
                {twButterflyAccount.remarksZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 sm:col-span-2">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      分類與生態註記
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                      {twButterflyAccount.remarksZh}
                    </p>
                  </div>
                )}
                {twButterflyAccount.specimenRecordsZh && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 sm:col-span-2">
                    <p className="text-[10px] font-bold text-[var(--text-muted)]">
                      第五卷圖版標本採集與飼養紀錄
                    </p>
                    <p className="mt-0.5 font-mono-sci text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {twButterflyAccount.specimenRecordsZh}
                    </p>
                  </div>
                )}
              </div>
            </CollapsibleDetailCard>
          )}

          {/* v2.23.0: Collapsible Chinese Butterfly Monographs Accordion (蝶類志 + 灰蝶志) */}
          {butterflyMonoAccounts.length > 0 && (
            <CollapsibleDetailCard
              title="經典蝶類專著補充檔案"
              subtitle="《中國蝶類志》·《中國灰蝶志》"
              icon={<BookOpen className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />}
              badge={
                <span className="rounded-full bg-purple-500/15 px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-purple-800 dark:text-purple-300">
                  {butterflyMonoAccounts.length} 筆
                </span>
              }
              borderClassName="border-purple-500/35"
              ariaLabel="中國蝶類經典專著補充檔案"
              bodyClassName="space-y-2"
              isOpen={isSectionOpen('butterflyMonographs')}
              onToggle={() => toggleSection('butterflyMonographs')}
            >
              <div className="space-y-1.5">
                {butterflyMonoAccounts.map((acc) => {
                  const colId =
                    acc.bookId === 'huidie' ? 'cn-huidie' : 'cn-dielei';
                  return (
                    <details
                      key={acc.id}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
                    >
                      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 font-semibold text-[var(--text-primary)]">
                        <span>
                          {acc.bookTitleZh} · P.{acc.bookPage}（{acc.zhName}）
                        </span>
                        <span className="text-[10px] font-normal text-[var(--accent-primary)]">
                          展開全文 ▾
                        </span>
                      </summary>
                      <div className="mt-2 space-y-1.5 border-t border-[var(--border-subtle)] pt-2 leading-relaxed text-[var(--text-secondary)]">
                        <p className="whitespace-pre-wrap">{acc.descriptionZh}</p>
                        {acc.hostPlantsZh && (
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                            <strong>寄主植物：</strong>
                            {acc.hostPlantsZh}
                          </p>
                        )}
                        {acc.distributionZh && (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            <strong>分佈：</strong>
                            {acc.distributionZh}
                          </p>
                        )}
                        {onJumpToLiterature && (
                          <button
                            type="button"
                            onClick={() =>
                              onJumpToLiterature({
                                collectionId: colId,
                                issueId: acc.chapterId,
                                page: acc.bookPage,
                                highlightTerm: acc.scientificName,
                                speciesLabel: acc.zhName,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-purple-500/40 bg-purple-500/10 px-2 py-0.5 text-[11px] font-semibold text-purple-800 hover:bg-purple-500/20 dark:text-purple-300"
                          >
                            前往文獻 P.{acc.bookPage}{' '}
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </details>
                  );
                })}
              </div>
            </CollapsibleDetailCard>
          )}

          {/* Book #17: 《中國蝴蝶分類與鑑定》（周堯）屬級形態與寄主參考 */}
          {cnButterflyGenusProfile && (
            <CollapsibleDetailCard
              title="《中國蝴蝶分類與鑑定》屬級形態與寄主參考"
              subtitle={`周堯 著 · ${cnButterflyGenusProfile.zhName} (${cnButterflyGenusProfile.genus}) · P.${cnButterflyGenusProfile.bookPage}`}
              icon={<BookOpen className="h-4 w-4 text-rose-600 dark:text-rose-400" />}
              borderClassName="border-rose-500/35"
              ariaLabel="中國蝴蝶分類與鑑定屬級參考"
              isOpen={isSectionOpen('cnButterflyGenus')}
              onToggle={() => toggleSection('cnButterflyGenus')}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-[11px] text-[var(--text-muted)]">
                  周堯 著 · {cnButterflyGenusProfile.zhName}（
                  <span className="font-mono-sci italic">
                    {cnButterflyGenusProfile.genus}
                  </span>
                  ）· 原歸 {cnButterflyGenusProfile.traditionalFamilyZh} · P.
                  {cnButterflyGenusProfile.bookPage}
                </p>
                {onJumpToLiterature && (
                  <button
                    type="button"
                    onClick={() =>
                      onJumpToLiterature({
                        collectionId: 'cn-butterflies-1998',
                        issueId: cnButterflyGenusProfile.chapterId,
                        page: cnButterflyGenusProfile.bookPage,
                        highlightTerm: cnButterflyGenusProfile.genus,
                        speciesLabel: cnButterflyGenusProfile.zhName,
                      })
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-800 hover:bg-rose-500/20 dark:text-rose-300"
                  >
                    前往文獻 P.{cnButterflyGenusProfile.bookPage}{' '}
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
              </div>

              {cnButterflyGenusProfile.typeSpecies && (
                <p className="text-xs text-[var(--text-secondary)]">
                  <strong>模式種：</strong>
                  <span className="font-mono-sci italic">
                    {cnButterflyGenusProfile.typeSpecies}
                  </span>
                </p>
              )}

              {cnButterflyGenusProfile.diagnosisZh && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
                  <p className="text-[10px] font-bold text-rose-700 dark:text-rose-300">
                    屬級翅脈與外部形態特徵
                  </p>
                  <p className="mt-1 leading-relaxed text-[var(--text-primary)]">
                    {cnButterflyGenusProfile.diagnosisZh}
                  </p>
                </div>
              )}

              {(cnButterflyGenusProfile.genitaliaZh ||
                cnButterflyGenusProfile.hostPlantsZh) && (
                <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  {cnButterflyGenusProfile.genitaliaZh && (
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                      <p className="text-[10px] font-bold text-[var(--text-muted)]">
                        雄外生殖器特徵
                      </p>
                      <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                        {cnButterflyGenusProfile.genitaliaZh}
                      </p>
                    </div>
                  )}
                  {cnButterflyGenusProfile.hostPlantsZh && (
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                      <p className="text-[10px] font-bold text-[var(--text-muted)]">
                        幼蟲寄主植物
                      </p>
                      <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                        {cnButterflyGenusProfile.hostPlantsZh}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </CollapsibleDetailCard>
          )}

          {/* Curated Morphological Traits & Ecology */}
          {species && (
            <CollapsibleDetailCard
              title="關鍵形態辨識特徵與生態"
              subtitle={`共 ${species.diagnosticTraits.length} 項關鍵特徵`}
              icon={<BookOpen className="h-4 w-4 text-[var(--accent-primary)]" />}
              isOpen={isSectionOpen('curatedTraits')}
              onToggle={() => toggleSection('curatedTraits')}
            >
              <ul className="space-y-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {species.diagnosticTraits.map((trait, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)] shrink-0" />
                    <span>{trait}</span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-[var(--border-subtle)] pt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                <p>{species.ecologyNotes}</p>
              </div>
            </CollapsibleDetailCard>
          )}

          {/* HK Dragonfly (hkdragonfly.com) Detailed Field Profile & VS Comparisons */}
          {dragonflyProfile && (
            <CollapsibleDetailCard
              title="香港蜻蜓圖鑑檔案（hkdragonfly.com）"
              subtitle={dragonflyProfile.flightSeason || dragonflyProfile.bodyLength || '辨認特徵與相似種對比'}
              icon={<Bug className="h-4 w-4 text-amber-500" />}
              borderClassName="border-amber-500/35"
              ariaLabel="香港蜻蜓圖鑑檔案"
              isOpen={isSectionOpen('hkDragonflyGuide')}
              onToggle={() => toggleSection('hkDragonflyGuide')}
            >
              <div className="flex flex-wrap items-center justify-end gap-2">
                <a
                  href={dragonflyProfile.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                >
                  原頁查閱（含實拍圖集） <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                {dragonflyProfile.bodyLength && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <span className="text-[11px] text-[var(--text-muted)]">體長</span>
                    <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
                      {dragonflyProfile.bodyLength}
                    </p>
                  </div>
                )}
                {dragonflyProfile.flightSeason && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <span className="text-[11px] text-[var(--text-muted)]">香港飛行期</span>
                    <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
                      {dragonflyProfile.flightSeason}
                    </p>
                  </div>
                )}
                {dragonflyProfile.habitat && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <span className="text-[11px] text-[var(--text-muted)]">典型生境</span>
                    <p className="mt-0.5 text-[var(--text-primary)]">
                      {dragonflyProfile.habitat}
                    </p>
                  </div>
                )}
                {dragonflyProfile.hkDistribution && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                    <span className="text-[11px] text-[var(--text-muted)]">在香港的分佈</span>
                    <p className="mt-0.5 text-[var(--text-primary)]">
                      {dragonflyProfile.hkDistribution}
                    </p>
                  </div>
                )}
              </div>

              {dragonflyProfile.traitsGeneral.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-bold text-[var(--text-primary)]">
                    辨認特徵
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {dragonflyProfile.traitsGeneral.map((t, idx) => (
                      <li key={idx}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}

              {(dragonflyProfile.traitsMale.length > 0 ||
                dragonflyProfile.traitsFemale.length > 0) && (
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {dragonflyProfile.traitsMale.length > 0 && (
                    <div className="rounded-lg border border-sky-500/25 bg-sky-500/5 p-3">
                      <p className="text-xs font-bold text-sky-700 dark:text-sky-300">
                        辨認特徵（雄 ♂）
                      </p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {dragonflyProfile.traitsMale.map((t, idx) => (
                          <li key={idx}>{t}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {dragonflyProfile.traitsFemale.length > 0 && (
                    <div className="rounded-lg border border-rose-500/25 bg-rose-500/5 p-3">
                      <p className="text-xs font-bold text-rose-700 dark:text-rose-300">
                        辨認特徵（雌 ♀）
                      </p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {dragonflyProfile.traitsFemale.map((t, idx) => (
                          <li key={idx}>{t}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {dragonflyProfile.extraNotes.length > 0 && (
                <div className="mt-3 rounded-lg bg-[var(--bg-elevated)] p-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {dragonflyProfile.extraNotes.join(' ')}
                </div>
              )}

              {(dragonflyProfile.similarSpeciesNames.length > 0 ||
                dragonflyComparisons.length > 0) && (
                <div className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-3">
                  {dragonflyProfile.similarSpeciesNames.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-xs font-semibold text-[var(--text-muted)]">
                        相關相似種（點擊切換查看詳情）：
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {dragonflyProfile.similarSpeciesNames.map((name) => (
                          <button
                            key={name}
                            type="button"
                            onClick={() => handleOpenSimilarDragonfly(name)}
                            className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--accent-primary)] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {dragonflyComparisons.length > 0 && onJumpToDragonflyCompare && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {dragonflyComparisons.map((cmp) => (
                        <button
                          key={cmp.id}
                          type="button"
                          onClick={() => onJumpToDragonflyCompare(cmp.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-500/20 dark:text-amber-300"
                        >
                          <GitCompare className="h-3.5 w-3.5 shrink-0" />
                          前往相似種對比：{cmp.title}
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <p className="mt-3 border-t border-[var(--border-subtle)] pt-2 text-[10px] text-[var(--text-muted)]">
                資料來源：香港蜻蜓（hkdragonfly.com）·{' '}
                {dragonflyBundle?.copyright ||
                  '© 2019 by Ernest Chiu, Tom Li & Nelson Wan'}
                （相片均即時載自 iNaturalist CC 授權實拍，未複製原站影像）
              </p>
            </CollapsibleDetailCard>
          )}

          {/* Part I Synonyms (from AFCD Checklist of Insects 2nd Edition) */}
          {activeOfficial?.synonyms && activeOfficial.synonyms.length > 0 && (
            <CollapsibleDetailCard
              title="歷史異名與同物異名（Synonyms）"
              subtitle="源自《香港昆蟲名錄 第二版》"
              badge={
                <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-[var(--text-secondary)]">
                  {activeOfficial.synonyms.length} 筆
                </span>
              }
              isOpen={isSectionOpen('synonyms')}
              onToggle={() => toggleSection('synonyms')}
            >
              <ul className="max-h-40 space-y-1 overflow-y-auto pr-1 font-mono-sci text-xs text-[var(--text-secondary)]">
                {activeOfficial.synonyms.map((syn, i) => (
                  <li
                    key={i}
                    className="rounded bg-[var(--bg-elevated)] px-2.5 py-1"
                  >
                    {syn}
                  </li>
                ))}
              </ul>
            </CollapsibleDetailCard>
          )}

          {/* Part II Ecological Host Relationships (for Insects) */}
          {isInsect && (
            <CollapsibleDetailCard
              title="寄主與生態關係（《香港昆蟲名錄 第二版》Part II）"
              icon={<Sprout className="h-4 w-4 text-[var(--accent-primary)]" />}
              badge={
                loadingHosts ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--text-muted)]" />
                ) : totalHostRelCount > 0 ? (
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                    {totalHostRelCount} 筆
                  </span>
                ) : null
              }
              isOpen={isSectionOpen('hostRelations')}
              onToggle={() => toggleSection('hostRelations')}
            >
              <div className="flex flex-wrap items-center justify-end gap-2">
                {loadingHosts && (
                  <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> 查詢寄主記錄…
                  </span>
                )}
                {!loadingHosts && totalHostRelCount > 0 && onJumpToEcology && (
                  <button
                    type="button"
                    onClick={() =>
                      onJumpToEcology({
                        tab: getBestEcologyTab(),
                        query: scientificName,
                        label: `${primaryTitle} (${scientificName})`,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-white dark:hover:text-[#0c1210]"
                  >
                    喺生態關聯表檢索全部 ({totalHostRelCount})
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
              </div>

              {!loadingHosts && totalHostRelCount === 0 && (
                <p className="mt-2 text-xs text-[var(--text-muted)]">
                  《香港昆蟲名錄（第二版）》Part II 未列載此物種嘅寄主植物、倉儲或寄生宿主記錄。
                </p>
              )}

              {hostRelations && totalHostRelCount > 0 && (
                <div className="mt-3 space-y-3 text-xs">
                  {hostRelations.plantHosts.length > 0 && (
                    <div>
                      <p className="mb-1.5 font-semibold text-[var(--accent-primary)]">
                        寄主植物（{hostRelations.plantHosts.length} 筆 · 點擊標籤可於寄主表檢索該植物全部關聯昆蟲）
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {hostRelations.plantHosts.slice(0, 24).map((h, i) => (
                          <button
                            key={i}
                            type="button"
                            disabled={!onJumpToEcology}
                            onClick={() =>
                              onJumpToEcology?.({
                                tab: 'plant',
                                query: h.hostName,
                                label: `寄主植物：${h.hostName}`,
                              })
                            }
                            className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-left text-[11px] text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]"
                            title={`點擊於 Part II.1 寄主植物表檢索（P.${h.pdfPage}）`}
                          >
                            {h.hostZhName && (
                              <span className="mr-1 font-semibold text-emerald-700 dark:text-emerald-400">
                                {h.hostZhName}
                              </span>
                            )}
                            <span className="italic">{h.hostName}</span>
                            {h.hostCommonName ? ` (${h.hostCommonName})` : ''}
                            {h.hostFamilyZh || h.hostFamily
                              ? ` · ${h.hostFamilyZh ? `${h.hostFamilyZh} ` : ''}${h.hostFamily}`
                              : ''}
                          </button>
                        ))}
                        {hostRelations.plantHosts.length > 24 &&
                          onJumpToEcology && (
                            <button
                              type="button"
                              onClick={() =>
                                onJumpToEcology({
                                  tab: 'plant',
                                  query: scientificName,
                                  label: `${primaryTitle} 全部寄主植物`,
                                })
                              }
                              className="inline-flex items-center gap-0.5 self-center rounded-md px-2 py-1 text-[11px] font-semibold text-[var(--accent-primary)] hover:underline"
                            >
                              查看全部 {hostRelations.plantHosts.length} 筆寄主記錄
                              <ArrowUpRight className="h-3 w-3" />
                            </button>
                          )}
                      </div>
                    </div>
                  )}

                  {hostRelations.naturalEnemies.length > 0 && (
                    <div>
                      <p className="mb-1.5 font-semibold text-amber-600 dark:text-amber-400">
                        無脊椎動物宿主／共棲夥伴（
                        {hostRelations.naturalEnemies.length} 筆）
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {hostRelations.naturalEnemies.slice(0, 16).map((h, i) => (
                          <button
                            key={i}
                            type="button"
                            disabled={!onJumpToEcology}
                            onClick={() =>
                              onJumpToEcology?.({
                                tab: 'enemies',
                                query: h.hostName,
                                label: `無脊椎宿主／共棲：${h.hostName}`,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] transition-colors hover:border-amber-500 hover:bg-amber-500/10"
                          >
                            <Bug className="h-3 w-3 text-amber-500" />
                            <span className="italic">{h.hostName}</span>
                            {h.hostCommonName ? ` (${h.hostCommonName})` : ''}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {hostRelations.storedProducts.length > 0 && (
                    <div>
                      <p className="mb-1.5 font-semibold text-[var(--text-primary)]">
                        倉儲物品關聯（{hostRelations.storedProducts.length} 筆）
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {hostRelations.storedProducts.map((h, i) => (
                          <button
                            key={i}
                            type="button"
                            disabled={!onJumpToEcology}
                            onClick={() =>
                              onJumpToEcology?.({
                                tab: 'stored',
                                query: h.hostName,
                                label: `倉儲物品：${h.hostName}`,
                              })
                            }
                            className="rounded-md bg-[var(--bg-muted)] px-2 py-1 text-[11px] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]"
                          >
                            {h.hostName}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {hostRelations.vertebrateHosts.length > 0 && (
                    <div>
                      <p className="mb-1.5 font-semibold text-[var(--danger)]">
                        脊椎動物宿主／醫學相關（
                        {hostRelations.vertebrateHosts.length} 筆）
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {hostRelations.vertebrateHosts.map((h, i) => (
                          <button
                            key={i}
                            type="button"
                            disabled={!onJumpToEcology}
                            onClick={() =>
                              onJumpToEcology?.({
                                tab: 'vertebrates',
                                query: h.hostName,
                                label: `脊椎動物宿主：${h.hostName}`,
                              })
                            }
                            className="rounded-md border border-red-500/30 bg-[var(--danger-soft)] px-2 py-1 text-[11px] text-[var(--danger)] transition-colors hover:bg-red-500/20"
                          >
                            {h.hostName}
                            {h.hostCommonName ? ` (${h.hostCommonName})` : ''}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CollapsibleDetailCard>
          )}

          {/* 12-Month Regional Seasonality Chart */}
          {(species || histogram) && (
            <CollapsibleDetailCard
              title={`${regionMeta.zhName}全年季節分佈（1–12月）`}
              subtitle={
                histogram
                  ? `iNaturalist ${regionMeta.zhName}歷年月度記錄比例`
                  : `${regionMeta.zhName}文獻主要活躍月份`
              }
              icon={<Calendar className="h-4 w-4 text-[var(--accent-primary)]" />}
              isOpen={isSectionOpen('seasonality')}
              onToggle={() => toggleSection('seasonality')}
            >
              <span className="block text-[11px] text-[var(--text-muted)]">
                {histogram
                  ? `長條高度＝iNaturalist ${regionMeta.zhName}歷年可查證月度記錄比例`
                  : `底點＝${regionMeta.zhName}文獻主要活躍月份`}
              </span>
              {species && (
                <p className="text-xs text-[var(--text-secondary)]">
                  {species.seasonalNotes}
                </p>
              )}

              <div className="grid grid-cols-12 items-start gap-1 sm:gap-1.5">
                {MONTH_LABELS.map((label, idx) => {
                  const month = idx + 1;
                  const isCuratedActive = species
                    ? species.activeMonths.includes(month)
                    : (histogram?.[month] ?? 0) > 0;
                  const obsCount = histogram ? (histogram[month] ?? 0) : null;
                  const barPct =
                    obsCount !== null
                      ? Math.max(
                          obsCount > 0 ? 12 : 4,
                          Math.round((obsCount / maxHistCount) * 100)
                        )
                      : isCuratedActive
                        ? 75
                        : 12;

                  return (
                    <div
                      key={label}
                      className="flex min-w-0 flex-col items-center gap-1.5"
                      title={
                        obsCount !== null
                          ? `${label}：iNaturalist ${regionMeta.zhName}記錄 ${obsCount} 筆`
                          : `${label}`
                      }
                    >
                      <div className="flex h-20 w-full items-end rounded-t bg-[var(--bg-muted)]/60 p-0.5">
                        <div
                          className={`w-full rounded-t transition-all ${
                            isCuratedActive
                              ? 'bg-[var(--accent-primary)]'
                              : 'bg-[var(--border-strong)] opacity-60'
                          }`}
                          style={{ height: `${barPct}%` }}
                        />
                      </div>
                      <span className="whitespace-nowrap text-[10px] leading-none tabular-nums text-[var(--text-muted)]">
                        {month}
                        <span className="hidden sm:inline">月</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </CollapsibleDetailCard>
          )}

          {/* Linked HK Eco-Spots & Similar Species (for curated species) */}
          {species && (
            <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
              <CollapsibleDetailCard
                title="香港代表觀察地點"
                subtitle="點擊跳轉全地圖"
                icon={<MapPin className="h-4 w-4 text-[var(--accent-primary)]" />}
                badge={
                  <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-[var(--text-secondary)]">
                    {linkedSpots.length} 處
                  </span>
                }
                isOpen={isSectionOpen('spots')}
                onToggle={() => toggleSection('spots')}
              >
                <div className="flex flex-wrap gap-2">
                  {linkedSpots.map((spot) => (
                    <button
                      key={spot.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onJumpToSpot(spot.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
                    >
                      <MapPin className="h-3 w-3 text-[var(--accent-primary)]" />
                      {spot.zhName}
                    </button>
                  ))}
                </div>
              </CollapsibleDetailCard>

              <CollapsibleDetailCard
                title="易混淆相似物種對比"
                icon={<GitCompare className="h-4 w-4 text-[var(--accent-primary)]" />}
                badge={
                  species.similarSpecies.length > 0 ? (
                    <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-[var(--text-secondary)]">
                      {species.similarSpecies.length} 組
                    </span>
                  ) : null
                }
                isOpen={isSectionOpen('similar')}
                onToggle={() => toggleSection('similar')}
              >
                {species.similarSpecies.length > 0 ? (
                  <div className="space-y-2">
                    {species.similarSpecies.map((sim) => {
                      const other = allSpecies.find(
                        (s) => s.id === sim.speciesId
                      );
                      if (!other) return null;
                      return (
                        <div
                          key={sim.speciesId}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--text-primary)]">
                              vs {other.zhName}（{other.scientificName}）
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onComparePair(species.id, other.id);
                              }}
                              className="rounded-md bg-[var(--accent-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--accent-primary)] hover:underline shrink-0"
                            >
                              開啟並列對比
                            </button>
                          </div>
                          <p className="mt-1 text-xs text-[var(--text-secondary)]">
                            {sim.summary}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    你可前往「相似種對比」分頁自由挑選任何物種作並列對照。
                  </p>
                )}
              </CollapsibleDetailCard>
            </div>
          )}

          {/* Dual Live Public Database Panel */}
          <CollapsibleDetailCard
            title={`即時公開生物多樣性資料庫（iNaturalist & GBIF ${regionMeta.zhName}記錄）`}
            icon={<Database className="h-4 w-4 text-[var(--accent-primary)]" />}
            badge={
              loadingLive ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--text-muted)]" />
              ) : totalINatHK !== null || gbifStats ? (
                <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-[var(--accent-primary)]">
                  iNat {totalINatHK ?? 0} · GBIF {gbifStats?.totalOccurrences ?? 0}
                </span>
              ) : null
            }
            isOpen={isSectionOpen('liveDatabases')}
            onToggle={() => toggleSection('liveDatabases')}
          >
            {loadingLive && (
              <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> 載入即時記錄中…
              </span>
            )}

            {liveError && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-[var(--accent-amber-soft)] px-3 py-2 text-xs text-[var(--accent-amber)]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{liveError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    iNaturalist {regionMeta.zhName}研究級觀察
                  </span>
                  <a
                    href={
                      effectiveINatId
                        ? `https://www.inaturalist.org/observations?place_id=${regionMeta.inatPlaceId ?? 7613}&taxon_id=${effectiveINatId}&verifiable=any`
                        : `https://www.inaturalist.org/search?q=${encodeURIComponent(scientificName)}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                  >
                    原頁查證 <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <p className="mt-1 font-mono-sci text-xl font-bold text-[var(--accent-primary)]">
                  {totalINatHK !== null
                    ? `${totalINatHK.toLocaleString()} 筆`
                    : loadingLive
                      ? '查詢中…'
                      : '暫無記錄'}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  place_id={regionMeta.inatPlaceId ?? 7613}
                  {effectiveINatId ? ` · taxon_id=${effectiveINatId}` : ''}
                </p>
              </div>

              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    GBIF {regionMeta.zhName}公開出現記錄 (country={regionMeta.gbifCountryCode})
                  </span>
                  <a
                    href={
                      effectiveGbifKey
                        ? `https://www.gbif.org/occurrence/search?taxon_key=${effectiveGbifKey}&country=${regionMeta.gbifCountryCode}`
                        : `https://www.gbif.org/species/search?q=${encodeURIComponent(scientificName)}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                  >
                    GBIF 頁面 <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <p className="mt-1 font-mono-sci text-xl font-bold text-[var(--accent-primary)]">
                  {gbifStats
                    ? `${gbifStats.totalOccurrences.toLocaleString()} 筆`
                    : loadingLive
                      ? '查詢中…'
                      : '暫無記錄'}
                </p>
                {gbifStats && gbifStats.datasets.length > 0 && (
                  <div className="mt-1.5 space-y-1">
                    {gbifStats.datasets.slice(0, 2).map((ds) => (
                      <a
                        key={ds.datasetKey}
                        href={ds.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] hover:text-[var(--accent-primary)]"
                      >
                        <span className="truncate">{ds.title}</span>
                        <span className="font-mono-sci shrink-0">
                          {ds.count.toLocaleString()}
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {recentObs.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
                  {regionMeta.zhName}近期研究級實拍觀察（iNaturalist 即時載入）
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {recentObs.map((obs) => (
                    <a
                      key={obs.id}
                      href={obs.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="group overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] transition-colors hover:border-[var(--accent-primary)]"
                    >
                      {obs.photoUrl && (
                        <div className="relative aspect-[4/3] overflow-hidden bg-[var(--bg-muted)]">
                          <img
                            src={obs.photoUrl}
                            alt={`${primaryTitle} - ${obs.observedOn}`}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform group-hover:scale-105"
                          />
                          {obs.obscured && (
                            <span className="absolute left-1 top-1 rounded bg-amber-600/90 px-1.5 py-0.5 text-[9px] font-medium text-white">
                              座標模糊化
                            </span>
                          )}
                        </div>
                      )}
                      <div className="p-2 text-[11px]">
                        <p className="font-medium text-[var(--text-primary)]">
                          {obs.observedOn}
                        </p>
                        <p className="truncate text-[var(--text-muted)]">
                          {obs.userName}
                        </p>
                        <p className="truncate text-[10px] text-[var(--text-muted)]">
                          {obs.photoLicense}
                        </p>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </CollapsibleDetailCard>

          {/* Verified Citations */}
          <CollapsibleDetailCard
            title="權威參考文獻與資料出處"
            icon={<ShieldCheck className="h-4 w-4 text-[var(--accent-primary)]" />}
            badge={
              <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-[var(--text-secondary)]">
                {officialCitations.length} 來源
              </span>
            }
            isOpen={isSectionOpen('citations')}
            onToggle={() => toggleSection('citations')}
          >
            <CitationList citations={officialCitations} />
          </CollapsibleDetailCard>
        </div>
      </div>

      {/* Zoomed HKU Odonata Larva Macro Photo Lightbox */}
      {zoomedHkuLarvaPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zoomedHkuLarvaPhoto.title}
          onClick={() => setZoomedHkuLarvaPhoto(null)}
          className="fixed inset-0 z-[1350] flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-[var(--bg-surface)] p-3 shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                  {zoomedHkuLarvaPhoto.title}
                </p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">
                  {zoomedHkuLarvaPhoto.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZoomedHkuLarvaPhoto(null)}
                aria-label="關閉稚蟲照片預覽"
                className="shrink-0 rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto rounded-lg bg-white p-2">
              <img
                src={zoomedHkuLarvaPhoto.dataUri}
                alt={zoomedHkuLarvaPhoto.title}
                className="mx-auto max-h-[78dvh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
