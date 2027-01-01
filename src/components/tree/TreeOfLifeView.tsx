import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  Camera,
  ChevronDown,
  ChevronRight,
  Download,
  Edit3,
  ExternalLink,
  GitFork,
  Globe2,
  Image as ImageIcon,
  ImageOff,
  KeyRound,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  Microscope,
  Navigation,
  NotebookPen,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MONTH_LABELS } from '../../data/constants';
import { fetchTaxonHKSpeciesGallery } from '../../services/inaturalist';
import {
  buildCnBirdOfficialRecord,
  buildCnDragonflyOfficialRecord,
  buildCnSpiderOfficialRecord,
  buildCollinsBirdOfficialRecord,
  buildTwButterflyOfficialRecord,
  extractGenusName,
  findBeamanMadgeBirdFamily,
  findButterflyMonographKeys,
  findCnBirdFamilyOverview,
  findCnBirdOrderOverview,
  findElphickBirdFamily,
  findHkButterflyNoteFamilies,
  findHkscBirdFamilyProfiles,
  findOdonataClassicKeys,
  findWinklerBirdFamily,
  loadBiodiversityForRegion,
  loadCnBirdsIndex,
  loadCnBirdsPlates,
  loadCnButterfliesIndex,
  loadCnButterfliesPlates,
  loadCnButterflyMonographs,
  loadCnDragonfliesIndex,
  loadCnDragonfliesPlates,
  loadCnOdonataClassics,
  loadCnSpidersIndex,
  loadCnSpidersPlates,
  loadCollinsBirdsBundle,
  loadDragonflyBooksIndex,
  loadEBirdHKBundle,
  loadHkButterflyNotes,
  loadHkuOdonataLarvaeIndex,
  loadHkuOdonataLarvaePlates,
  loadHkuReptilesIndex,
  loadSpiderBooksIndex,
  loadSpiderPlatesBundle,
  loadTwButterfliesBundle,
  loadWorldBirdMonographs,
  normalizeBinomialKey,
} from '../../services/officialChecklist';
import {
  importGbifCountryTaxonChecklist,
} from '../../services/gbifRegionImporter';
import {
  lookupCountryMeta,
  PRESET_COUNTRY_CATALOG,
  type CustomGbifRegionBatch,
} from '../../services/regionRegistry';
import { fetchTaxonAuthoritativeSummary } from '../../services/taxonEncyclopedia';
import {
  deletePersonalTaxonNote,
  loadPersonalTaxonNotes,
  mergePersonalTaxonNotes,
  parseImportedTaxonNotesJson,
  savePersonalTaxonNotes,
  serializeTaxonNotesToJson,
  serializeTaxonNotesToMarkdown,
  upsertPersonalTaxonNote,
} from '../../services/taxonNotesStorage';
import { TaxonNotesManagerModal } from './TaxonNotesManagerModal';
import {
  extractMorphologyMatrixFromTexts,
  MORPHOLOGY_CLADE_LABELS,
  type MorphologyClade,
  type MorphologyTextItem,
} from '../../services/morphologyMatrix';
import {
  buildINatSupplementarySpecies,
  buildPhylogeneticRankMaps,
  buildTreeOfLife,
  collectOfficialSpeciesForNode,
  searchTreeNodes,
  sortTreeChildNodes,
  TREE_RANK_META,
  type TreeChildSortMode,
  type TreeOfLifeIndex,
  type TreeTaxonNode,
} from '../../services/treeOfLifeBuilder';
import {
  loadTreeNavState,
  saveTreeNavState,
  type PersistedGalleryFilter,
  type PersistedGallerySort,
} from '../../services/treeNavigationStorage';
import type {
  BuiltinDichotomousKey,
  ClassicDichotomousKey,
  CnAtlasPlateItem,
  CnBirdsIndexBundle,
  CnBirdTaxonOverviewProfile,
  CnButterfliesIndexBundle,
  CnButterflyFamilyProfile,
  CnButterflyGenusProfile,
  CnButterflyMonographsBundle,
  CnDragonfliesIndexBundle,
  CnDragonflyTaxonProfile,
  CnOdonataClassicsBundle,
  CnSpiderFamilyProfile,
  CnSpidersIndexBundle,
  CollinsBirdFamilyProfile,
  CollinsBirdsBundle,
  DichotomousKey,
  DichotomousKeyCouplet,
  DragonflyAnatomyDiagram,
  DragonflyBooksIndexBundle,
  EcoSpot,
  GenusHKPhotoSpecies,
  HkButterflyNoteFamilyProfile,
  HkButterflyNotesBundle,
  HkuOdonataLarvaeIndexBundle,
  HkuReptilesIndexBundle,
  HkscBirdFamilyProfile,
  LiteratureJumpRequest,
  OfficialChecklistSpecies,
  PersonalTaxonNotesMap,
  SpeciesMapFocusRequest,
  SpiderBooksIndexBundle,
  SpiderFamilyProfile,
  TaxonAuthoritativeSummary,
  TaxonHKGalleryResult,
  TaxonomyFilterJumpRequest,
  TwButterfliesBundle,
  TwButterflyTaxonProfile,
  WorldBirdMonographsBundle,
} from '../../types/biodiversity';

interface TreeOfLifeViewProps {
  activeRegion?: string;
  customRegionBatches?: CustomGbifRegionBatch[];
  onSelectRegion?: (code: string) => void;
  onSaveCustomRegionBatch?: (batch: CustomGbifRegionBatch) => void;
  onDeleteCustomRegionBatch?: (batchId: string) => void;
  spots: EcoSpot[];
  onSelectOfficialSpecies: (item: OfficialChecklistSpecies) => void;
  onJumpToTaxonomy?: (req: TaxonomyFilterJumpRequest) => void;
  onShowSpeciesOnMap?: (req: SpeciesMapFocusRequest) => void;
  onJumpToLiterature?: (req: LiteratureJumpRequest) => void;
}

interface MergedTaxonSpeciesCard {
  key: string;
  scientificName: string;
  zhName: string;
  enName: string;
  official?: OfficialChecklistSpecies;
  inat?: GenusHKPhotoSpecies;
  hasPhoto: boolean;
  hkObsCount: number;
  isInatOnly: boolean;
  isCnAtlasStudy?: boolean;
  matchedSpatioTemporal: boolean;
}

type TaxonGalleryFilter = PersistedGalleryFilter;
type TaxonGallerySort = PersistedGallerySort;

const GALLERY_PAGE_STEP = 60;

function triggerFileDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function TreeOfLifeView({
  activeRegion = 'HK',
  customRegionBatches = [],
  onSelectRegion,
  onSaveCustomRegionBatch,
  onDeleteCustomRegionBatch,
  spots,
  onSelectOfficialSpecies,
  onJumpToTaxonomy,
  onShowSpeciesOnMap,
  onJumpToLiterature,
}: TreeOfLifeViewProps) {
  const [initialNav] = useState(() => loadTreeNavState());

  const [treeIndex, setTreeIndex] = useState<TreeOfLifeIndex | null>(null);
  const [loadingTree, setLoadingTree] = useState(true);
  const [treeError, setTreeError] = useState<string | null>(null);

  // In-app GBIF Country + Class/Order/Family/Genus Tree Importer state
  const [showGbifImporter, setShowGbifImporter] = useState(false);
  const [gbifCountryInput, setGbifCountryInput] = useState('TW');
  const [gbifTaxonInput, setGbifTaxonInput] = useState('Odonata');
  const [gbifRankInput, setGbifRankInput] = useState<
    '' | 'CLASS' | 'ORDER' | 'FAMILY' | 'GENUS'
  >('ORDER');
  const [gbifMaxSpecies, setGbifMaxSpecies] = useState<number>(200);
  const [gbifImporting, setGbifImporting] = useState(false);
  const [gbifProgress, setGbifProgress] = useState<string | null>(null);
  const [gbifImportError, setGbifImportError] = useState<string | null>(null);

  const regionMeta = useMemo(
    () => lookupCountryMeta(activeRegion, customRegionBatches),
    [activeRegion, customRegionBatches]
  );

  const customSpeciesForRegion = useMemo(() => {
    const code = activeRegion.toUpperCase();
    return customRegionBatches
      .filter((b) => b.countryCode === code)
      .flatMap((b) => b.species);
  }, [activeRegion, customRegionBatches]);

  const [selectedKey, setSelectedKey] = useState<string | null>(
    initialNav.selectedKey
  );
  const [expandedSidebarKeys, setExpandedSidebarKeys] = useState<Set<string>>(
    () => new Set(initialNav.expandedSidebarKeys)
  );

  // Cross-rank quick jump search & phylogenetic child sort (default: phylogenetic)
  const [jumpQuery, setJumpQuery] = useState('');
  const [childFilter, setChildFilter] = useState('');
  const [childSort, setChildSort] = useState<TreeChildSortMode>('phylo');
  const [expandedFullSidebarKeys, setExpandedFullSidebarKeys] = useState<
    Set<string>
  >(() => new Set());

  // Order / Family 1-click toggle into Visual Hong Kong Field-Guide mode
  const [taxonVisualMode, setTaxonVisualMode] = useState<boolean>(
    initialNav.taxonVisualMode
  );

  // Spatio-temporal filters for Visual Field-Guide (Month 1-12 + Spot / GPS radius)
  const [galleryMonth, setGalleryMonth] = useState<number | 'all'>(
    initialNav.galleryMonth
  );
  const [galleryPlaceId, setGalleryPlaceId] = useState<string>(
    initialNav.galleryPlaceId
  );
  const [galleryRadiusKm, setGalleryRadiusKm] = useState<number>(
    initialNav.galleryRadiusKm
  );
  const [gpsCoords, setGpsCoords] = useState<[number, number] | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Authoritative Wikipedia (zh-HK / EN) taxon summary
  const [wikiSummary, setWikiSummary] =
    useState<TaxonAuthoritativeSummary | null>(null);
  const [loadingWiki, setLoadingWiki] = useState(false);

  // Personal Taxon Notes & Dichotomous Keys (localStorage)
  const [taxonNotesMap, setTaxonNotesMap] = useState<PersonalTaxonNotesMap>(() =>
    loadPersonalTaxonNotes()
  );
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [noteSummaryInput, setNoteSummaryInput] = useState('');
  const [noteTraitsInput, setNoteTraitsInput] = useState('');
  const [noteRefsInput, setNoteRefsInput] = useState('');
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  // Dichotomous Key quick-add editor state (Order / Family / Genus)
  const [isAddingKey, setIsAddingKey] = useState(false);
  const [keyTitleInput, setKeyTitleInput] = useState('');
  const [keySourceInput, setKeySourceInput] = useState('');
  const [couplet1AInput, setCouplet1AInput] = useState('');
  const [couplet1AResult, setCouplet1AResult] = useState('');
  const [couplet1BInput, setCouplet1BInput] = useState('');
  const [couplet1BResult, setCouplet1BResult] = useState('');

  // Builtin Odonata Monograph Dichotomous Keys & Anatomy Diagrams (Wilson 1995 & AFCD 2004)
  const [dfBooksIndex, setDfBooksIndex] =
    useState<DragonflyBooksIndexBundle | null>(null);
  const [activeBuiltinKeyId, setActiveBuiltinKeyId] = useState<string | null>(
    null
  );
  const [keyDisplayMode, setKeyDisplayMode] = useState<'interactive' | 'table'>(
    'interactive'
  );
  const [keyStepHistory, setKeyStepHistory] = useState<
    Array<{ coupletNum: number; choiceLabel: string; choiceDesc: string }>
  >([]);
  const [currentCoupletNum, setCurrentCoupletNum] = useState<number>(1);
  const [keyFinalResult, setKeyFinalResult] = useState<string | null>(null);
  const [showAnatomyDrawer, setShowAnatomyDrawer] = useState(false);
  const [zoomedAnatomyDiagram, setZoomedAnatomyDiagram] =
    useState<DragonflyAnatomyDiagram | null>(null);

  // World Spider Families Study Reference (Jocqué & Dippenaar-Schoeman 2007, 107 families + 7 keys + 181 glossary)
  const [spiderBooksIndex, setSpiderBooksIndex] =
    useState<SpiderBooksIndexBundle | null>(null);
  const [spiderPlatesBySlug, setSpiderPlatesBySlug] = useState<Record<
    string,
    string
  > | null>(null);
  const [loadingSpiderPlates, setLoadingSpiderPlates] = useState(false);
  const [showSpiderFamilyPlate, setShowSpiderFamilyPlate] = useState(false);
  const [showSpiderMorphologyDrawer, setShowSpiderMorphologyDrawer] =
    useState(false);
  const [showSpiderGlossaryDrawer, setShowSpiderGlossaryDrawer] =
    useState(false);
  const [spiderGlossaryQuery, setSpiderGlossaryQuery] = useState('');
  const [zoomedSpiderImage, setZoomedSpiderImage] = useState<{
    title: string;
    subtitle?: string;
    dataUri: string;
  } | null>(null);

  // Chinese Spiders Atlas (71 families, 1,139 species) & Chinese Dragonflies Atlas (23 families, 175 genera, 820 species)
  const [cnSpidersIndex, setCnSpidersIndex] =
    useState<CnSpidersIndexBundle | null>(null);
  const [cnSpidersPlatesByFamily, setCnSpidersPlatesByFamily] = useState<Record<
    string,
    CnAtlasPlateItem
  > | null>(null);
  const [loadingCnSpiderPlate, setLoadingCnSpiderPlate] = useState(false);
  const [showCnSpiderPlate, setShowCnSpiderPlate] = useState(false);

  // HKU Odonata Larvae Pictorial Guide (72 HK species + 13 comparative anatomy plates)
  const [hkuLarvaeIndex, setHkuLarvaeIndex] =
    useState<HkuOdonataLarvaeIndexBundle | null>(null);
  const [hkuLarvaePlates, setHkuLarvaePlates] = useState<Record<
    string,
    string
  > | null>(null);
  const [loadingHkuLarvaePlates, setLoadingHkuLarvaePlates] = useState(false);
  const [showHkuLarvaeCard, setShowHkuLarvaeCard] = useState(false);
  const [showHkuLarvaePlatesDrawer, setShowHkuLarvaePlatesDrawer] =
    useState(false);

  // HKU Reptiles of Hong Kong (94 species + Karsen 1998 / Ades 2004 crosswalk)
  const [hkuReptilesIndex, setHkuReptilesIndex] =
    useState<HkuReptilesIndexBundle | null>(null);
  const [showHkuReptilesCard, setShowHkuReptilesCard] = useState(false);

  // Collapsible Comparative Morphology Adjective Matrix (Birds / Odonata / Butterflies / Spiders)
  const [showMorphologyMatrixCard, setShowMorphologyMatrixCard] =
    useState(false);
  const [activeMorphDescriptorKey, setActiveMorphDescriptorKey] = useState<
    string | null
  >(null);

  const [cnDragonfliesIndex, setCnDragonfliesIndex] =
    useState<CnDragonfliesIndexBundle | null>(null);
  const [cnDfOverviewPlates, setCnDfOverviewPlates] = useState<
    CnAtlasPlateItem[] | null
  >(null);
  const [loadingCnDfPlates, setLoadingCnDfPlates] = useState(false);
  const [showCnDfPlatesDrawer, setShowCnDfPlatesDrawer] = useState(false);

  // China Birds Handbooks (#12 HK/SC + #13 China 1,491 spp.) & China Butterflies Taxonomy (#17 12 families + keys + venation plates)
  const [cnBirdsIndex, setCnBirdsIndex] = useState<CnBirdsIndexBundle | null>(
    null
  );
  const [cnBirdOverviewPlates, setCnBirdOverviewPlates] = useState<
    CnAtlasPlateItem[] | null
  >(null);
  const [loadingCnBirdPlates, setLoadingCnBirdPlates] = useState(false);
  const [showCnBirdPlatesDrawer, setShowCnBirdPlatesDrawer] = useState(false);

  const [cnButterfliesIndex, setCnButterfliesIndex] =
    useState<CnButterfliesIndexBundle | null>(null);
  const [cnButterflyPlatesByFamily, setCnButterflyPlatesByFamily] =
    useState<Record<string, CnAtlasPlateItem> | null>(null);
  const [cnButterflyAllPlates, setCnButterflyAllPlates] = useState<
    CnAtlasPlateItem[] | null
  >(null);
  const [loadingCnButterflyPlates, setLoadingCnButterflyPlates] =
    useState(false);
  const [showCnButterflyFamilyPlate, setShowCnButterflyFamilyPlate] =
    useState(false);
  const [showCnButterflyPlatesDrawer, setShowCnButterflyPlatesDrawer] =
    useState(false);

  // Collins Birds of the World (~234 world bird families + 10,412 global species) & Butterfly Fauna of Taiwan (Vol. 1-5)
  const [collinsBirdsBundle, setCollinsBirdsBundle] =
    useState<CollinsBirdsBundle | null>(null);
  const [twButterfliesBundle, setTwButterfliesBundle] =
    useState<TwButterfliesBundle | null>(null);
  const [worldBirdMonographs, setWorldBirdMonographs] =
    useState<WorldBirdMonographsBundle | null>(null);
  const [hkButterflyNotes, setHkButterflyNotes] =
    useState<HkButterflyNotesBundle | null>(null);
  const [cnOdoClassicsBundle, setCnOdoClassicsBundle] =
    useState<CnOdonataClassicsBundle | null>(null);
  const [cnButtMonoBundle, setCnButtMonoBundle] =
    useState<CnButterflyMonographsBundle | null>(null);

  // 1-click toggle to hide/show non-HK study genera/families/species (中國大圖鑑 / 世界蜘蛛科)
  const [hideNonHkStudy, setHideNonHkStudy] = useState(false);
  const [onlyWithLiterature, setOnlyWithLiterature] = useState(false);
  const [notesManagerOpen, setNotesManagerOpen] = useState(false);

  // Visual HK Field-Guide (Order / Family / Genus via iNaturalist HK place_id=7613)
  const [taxonGallery, setTaxonGallery] = useState<TaxonHKGalleryResult | null>(
    null
  );
  const [loadingGallery, setLoadingGallery] = useState(false);
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const [galleryFilter, setGalleryFilter] = useState<TaxonGalleryFilter>(
    initialNav.galleryFilter
  );
  const [gallerySort, setGallerySort] = useState<TaxonGallerySort>(
    initialNav.gallerySort
  );
  const [visibleLimit, setVisibleLimit] = useState(GALLERY_PAGE_STEP);

  const currentMonthNum = useMemo(() => new Date().getMonth() + 1, []);

  // Persist browsing rank, expanded tree, visual mode & filters across tab switches and reloads
  useEffect(() => {
    saveTreeNavState({
      selectedKey,
      expandedSidebarKeys: [...expandedSidebarKeys],
      taxonVisualMode,
      galleryMonth,
      galleryPlaceId: galleryPlaceId === 'gps' && !gpsCoords ? 'all' : galleryPlaceId,
      galleryRadiusKm,
      galleryFilter,
      gallerySort,
    });
  }, [
    selectedKey,
    expandedSidebarKeys,
    taxonVisualMode,
    galleryMonth,
    galleryPlaceId,
    gpsCoords,
    galleryRadiusKm,
    galleryFilter,
    gallerySort,
  ]);

  function selectTreeNode(nextKey: string | null) {
    if (nextKey !== selectedKey) {
      setSelectedKey(nextKey);
      setTaxonVisualMode(false);
      setChildFilter('');
      setVisibleLimit(GALLERY_PAGE_STEP);
    }
  }

  useEffect(() => {
    savePersonalTaxonNotes(taxonNotesMap);
  }, [taxonNotesMap]);

  useEffect(() => {
    let cancelled = false;
    setLoadingTree(true);
    setTreeError(null);
    Promise.all([
      loadBiodiversityForRegion(activeRegion, customSpeciesForRegion),
      activeRegion === 'HK'
        ? loadEBirdHKBundle().catch(() => null)
        : Promise.resolve(null),
      activeRegion === 'HK'
        ? loadSpiderBooksIndex().catch(() => null)
        : Promise.resolve(null),
      activeRegion === 'HK'
        ? loadCnSpidersIndex().catch(() => null)
        : Promise.resolve(null),
      activeRegion === 'HK'
        ? loadCnDragonfliesIndex().catch(() => null)
        : Promise.resolve(null),
      activeRegion === 'HK'
        ? loadCnBirdsIndex().catch(() => null)
        : Promise.resolve(null),
      activeRegion === 'HK'
        ? loadCnButterfliesIndex().catch(() => null)
        : Promise.resolve(null),
      activeRegion === 'HK'
        ? loadCollinsBirdsBundle().catch(() => null)
        : Promise.resolve(null),
      activeRegion === 'HK'
        ? loadTwButterfliesBundle().catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([all, ebirdBundle, spiderIdx, cnSpIdx, cnDfIdx, cnBirdsIdx, cnButtIdx, collinsIdx, twButtIdx]) => {
        if (cancelled) return;
        setSpiderBooksIndex(spiderIdx);
        setCnSpidersIndex(cnSpIdx);
        setCnDragonfliesIndex(cnDfIdx);
        setCnBirdsIndex(cnBirdsIdx);
        setCnButterfliesIndex(cnButtIdx);
        setCollinsBirdsBundle(collinsIdx);
        setTwButterfliesBundle(twButtIdx);
        const ebirdOrderBySci: Record<string, number> = {};
        if (ebirdBundle?.bySci) {
          for (const [sci, meta] of Object.entries(ebirdBundle.bySci)) {
            if (typeof meta?.o === 'number') {
              ebirdOrderBySci[sci.toLowerCase()] = meta.o;
            }
          }
        }
        const built = buildTreeOfLife(all, {
          ebirdOrderBySci,
          extraSpiderFamilies: spiderIdx?.familiesList,
          extraCnSpiderGenera: cnSpIdx?.generaList,
          extraCnDragonflyGenera: cnDfIdx?.generaList,
          extraCnBirdGenera: cnBirdsIdx?.cnGeneraList,
          extraCnButterflyGenera: cnButtIdx?.generaList,
          extraCollinsBirdFamilies: collinsIdx?.familiesList,
          extraTwButterflyGenera: twButtIdx?.generaList,
        });
        setTreeIndex(built);
        setSelectedKey((prev) => {
          if (prev && built.byKey[prev]) return prev;
          if (activeRegion === 'VN' && built.byKey['order:Odonata']) {
            return 'order:Odonata';
          }
          return null;
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setTreeError(
            err instanceof Error ? err.message : '未能載入多界官方名錄建立生命樹'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingTree(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeRegion, customSpeciesForRegion]);

  async function handleRunGbifImport() {
    if (!gbifTaxonInput.trim() || !gbifCountryInput.trim()) return;
    setGbifImporting(true);
    setGbifImportError(null);
    setGbifProgress('正在連接 GBIF API…');
    try {
      const batch = await importGbifCountryTaxonChecklist({
        countryCode: gbifCountryInput,
        taxonName: gbifTaxonInput,
        rank: gbifRankInput || undefined,
        maxSpecies: gbifMaxSpecies,
        onProgress: (msg) => setGbifProgress(msg),
      });
      onSaveCustomRegionBatch?.(batch);
      setGbifProgress(
        `已完成導入：${batch.countryZh}（${batch.countryCode}）· ${batch.taxonQuery} 共 ${batch.species.length} 種！`
      );
    } catch (err) {
      setGbifImportError(
        err instanceof Error ? err.message : '未能從 GBIF 導入該國家分類名單'
      );
      setGbifProgress(null);
    } finally {
      setGbifImporting(false);
    }
  }

  const selectedNode: TreeTaxonNode | null = useMemo(() => {
    if (!treeIndex || !selectedKey) return null;
    return treeIndex.byKey[selectedKey] ?? null;
  }, [treeIndex, selectedKey]);

  const supportsVisualGallery =
    selectedNode?.rank === 'class' ||
    selectedNode?.rank === 'order' ||
    selectedNode?.rank === 'family' ||
    selectedNode?.rank === 'genus';

  const isVisualGalleryActive =
    selectedNode?.rank === 'genus' ||
    (supportsVisualGallery && taxonVisualMode);

  const selectedSpotForFilter = useMemo(() => {
    if (galleryPlaceId === 'all' || galleryPlaceId === 'gps') return null;
    return spots.find((s) => s.id === galleryPlaceId) ?? null;
  }, [spots, galleryPlaceId]);

  const activeGeoCoords = useMemo<[number, number] | null>(() => {
    if (galleryPlaceId === 'gps') return gpsCoords;
    if (selectedSpotForFilter) return selectedSpotForFilter.coordinates;
    return null;
  }, [galleryPlaceId, gpsCoords, selectedSpotForFilter]);

  const activePlaceLabel = useMemo(() => {
    if (galleryPlaceId === 'gps') return `我的附近 ${galleryRadiusKm} km`;
    if (selectedSpotForFilter)
      return `${selectedSpotForFilter.zhName} (${galleryRadiusKm} km)`;
    return activeRegion === 'HK' ? '全香港' : `全${regionMeta.zhName}`;
  }, [galleryPlaceId, selectedSpotForFilter, galleryRadiusKm, activeRegion, regionMeta.zhName]);

  const hasSpatioTemporalFilter =
    galleryMonth !== 'all' || activeGeoCoords !== null;

  const breadcrumbNodes = useMemo<TreeTaxonNode[]>(() => {
    if (!treeIndex || !selectedNode) return [];
    const chain: TreeTaxonNode[] = [];
    for (const k of selectedNode.ancestorKeys) {
      if (treeIndex.byKey[k]) chain.push(treeIndex.byKey[k]);
    }
    chain.push(selectedNode);
    return chain;
  }, [treeIndex, selectedNode]);

  const isInsideOdonata = useMemo(
    () =>
      breadcrumbNodes.some(
        (n) => n.scientificName.toLowerCase() === 'odonata'
      ),
    [breadcrumbNodes]
  );

  const isInsideAraneae = useMemo(
    () =>
      breadcrumbNodes.some(
        (n) => n.scientificName.toLowerCase() === 'araneae'
      ),
    [breadcrumbNodes]
  );

  const isInsideAves = useMemo(
    () =>
      breadcrumbNodes.some((n) => n.scientificName.toLowerCase() === 'aves'),
    [breadcrumbNodes]
  );

  const isInsideLepidoptera = useMemo(
    () =>
      breadcrumbNodes.some(
        (n) => n.scientificName.toLowerCase() === 'lepidoptera'
      ),
    [breadcrumbNodes]
  );

  const isInsideReptilia = useMemo(
    () =>
      breadcrumbNodes.some(
        (n) => n.scientificName.toLowerCase() === 'reptilia'
      ),
    [breadcrumbNodes]
  );

  // Lazy-load HKU Reptiles index whenever entering Reptilia
  useEffect(() => {
    if (!isInsideReptilia || hkuReptilesIndex) return;
    let cancelled = false;
    loadHkuReptilesIndex()
      .then((bundle) => {
        if (!cancelled) setHkuReptilesIndex(bundle);
      })
      .catch(() => {
        // optional shard
      });
    return () => {
      cancelled = true;
    };
  }, [isInsideReptilia, hkuReptilesIndex]);

  // Lazy-load HKU Odonata Larvae index whenever entering Odonata
  useEffect(() => {
    if (!isInsideOdonata || hkuLarvaeIndex) return;
    let cancelled = false;
    loadHkuOdonataLarvaeIndex()
      .then((bundle) => {
        if (!cancelled) setHkuLarvaeIndex(bundle);
      })
      .catch(() => {
        // optional shard
      });
    return () => {
      cancelled = true;
    };
  }, [isInsideOdonata, hkuLarvaeIndex]);

  async function handleToggleHkuLarvaePlatesDrawer() {
    if (showHkuLarvaePlatesDrawer) {
      setShowHkuLarvaePlatesDrawer(false);
      return;
    }
    setShowHkuLarvaePlatesDrawer(true);
    if (hkuLarvaePlates || loadingHkuLarvaePlates) return;
    setLoadingHkuLarvaePlates(true);
    try {
      const bundle = await loadHkuOdonataLarvaePlates();
      setHkuLarvaePlates(bundle.platesById || {});
    } catch {
      // ignore
    } finally {
      setLoadingHkuLarvaePlates(false);
    }
  }

  // Only ranks that actually carry literature metadata support the "只看有文獻" filter
  const supportsLitFilter = Boolean(
    selectedNode &&
      (selectedNode.rank === 'class' ||
        selectedNode.rank === 'order' ||
        selectedNode.rank === 'family')
  );

  useEffect(() => {
    if (!supportsLitFilter && onlyWithLiterature) {
      setOnlyWithLiterature(false);
    }
  }, [supportsLitFilter, onlyWithLiterature]);

  // Reset active morphology descriptor selection when changing tree node
  useEffect(() => {
    setActiveMorphDescriptorKey(null);
  }, [selectedNode?.key]);

  // Active clade for Comparative Anatomical Part Descriptor Matrix
  const activeMorphologyClade = useMemo<MorphologyClade | null>(() => {
    if (!selectedNode) return null;
    if (
      selectedNode.rank !== 'class' &&
      selectedNode.rank !== 'order' &&
      selectedNode.rank !== 'family'
    ) {
      return null;
    }
    if (isInsideAves) return 'birds';
    if (isInsideOdonata) return 'odonata';
    if (isInsideLepidoptera) return 'butterflies';
    if (isInsideAraneae) return 'spiders';
    if (isInsideReptilia) return 'reptiles';
    return null;
  }, [selectedNode, isInsideAves, isInsideOdonata, isInsideLepidoptera, isInsideAraneae, isInsideReptilia]);

  const nodeMorphologyMatrix = useMemo(() => {
    if (!activeMorphologyClade || !selectedNode) return null;
    const targetFamLower =
      selectedNode.rank === 'family'
        ? selectedNode.scientificName.trim().toLowerCase()
        : '';
    const items: MorphologyTextItem[] = [];

    if (activeMorphologyClade === 'birds') {
      if (worldBirdMonographs) {
        for (const fam of Object.values(worldBirdMonographs.winklerFamiliesByName || {})) {
          if (targetFamLower && fam.family.toLowerCase() !== targetFamLower) continue;
          const text = [fam.description, fam.habitat, fam.food]
            .filter(Boolean)
            .join(' ');
          if (text) {
            items.push({
              taxonName: fam.family,
              taxonNameZh: fam.enName,
              rank: 'family',
              sourceLabel: 'Bird Families of the World (Winkler 2015)',
              text,
            });
          }
        }
        for (const fam of Object.values(worldBirdMonographs.elphickFamiliesByName || {})) {
          if (targetFamLower && fam.family.toLowerCase() !== targetFamLower) continue;
          if (fam.summary) {
            items.push({
              taxonName: fam.family,
              rank: 'family',
              sourceLabel: `The Handbook of Bird Families (Elphick 2014) P.${fam.bookPage}`,
              text: fam.summary,
            });
          }
        }
      }
      if (cnBirdsIndex) {
        for (const list of Object.values(cnBirdsIndex.hkscFamiliesByName || {})) {
          for (const fam of list) {
            if (targetFamLower && fam.family.toLowerCase() !== targetFamLower) continue;
            if (fam.descriptionZh) {
              items.push({
                taxonName: fam.family,
                taxonNameZh: fam.zhName,
                rank: 'family',
                sourceLabel: `《中國香港及華南鳥類野外手冊》P.${fam.bookPage}`,
                text: fam.descriptionZh,
              });
            }
          }
        }
      }
    } else if (activeMorphologyClade === 'odonata') {
      if (hkuLarvaeIndex) {
        for (const acc of hkuLarvaeIndex.accounts || []) {
          if (targetFamLower && acc.family.toLowerCase() !== targetFamLower) continue;
          const text = [acc.appearanceEn, acc.habitatEn, acc.remarksEn]
            .filter(Boolean)
            .join(' ');
          if (text) {
            items.push({
              taxonName: acc.scientificName,
              taxonNameZh: acc.zhName || acc.enName,
              rank: 'species',
              sourceLabel: `HKU 稚蟲圖鑑 (${acc.family})`,
              text,
            });
          }
        }
      }
      if (cnDragonfliesIndex) {
        for (const fam of Object.values(cnDragonfliesIndex.familiesByName || {})) {
          if (targetFamLower && fam.name.toLowerCase() !== targetFamLower) continue;
          if (fam.descriptionZh) {
            items.push({
              taxonName: fam.name,
              taxonNameZh: fam.zhName,
              rank: 'family',
              sourceLabel: `《中國蜻蜓大圖鑑》P.${fam.bookPage}`,
              text: fam.descriptionZh,
            });
          }
        }
      }
      if (cnOdoClassicsBundle) {
        for (const acc of (cnOdoClassicsBundle.accounts || []).slice(0, 220)) {
          if (targetFamLower && (acc.family || '').toLowerCase() !== targetFamLower) continue;
          if (acc.descriptionZh) {
            items.push({
              taxonName: acc.scientificName,
              taxonNameZh: acc.zhName,
              rank: 'species',
              sourceLabel: `${acc.bookTitleZh} P.${acc.bookPage}`,
              text: acc.descriptionZh,
            });
          }
        }
      }
    } else if (activeMorphologyClade === 'butterflies') {
      if (hkButterflyNotes) {
        for (const fams of Object.values(hkButterflyNotes.familiesByModern || {})) {
          for (const f of fams) {
            if (targetFamLower && f.modernFamily.toLowerCase() !== targetFamLower) continue;
            const text = (f.traits || []).join(' ');
            if (text) {
              items.push({
                taxonName: f.modernFamily,
                taxonNameZh: f.traditionalFamilyZh,
                rank: 'family',
                sourceLabel: `綠色力量筆記 (2022) P.${f.page}`,
                text,
              });
            }
          }
        }
      }
      if (cnButtMonoBundle) {
        for (const acc of (cnButtMonoBundle.accounts || []).slice(0, 240)) {
          if (targetFamLower && (acc.family || '').toLowerCase() !== targetFamLower) continue;
          if (acc.descriptionZh) {
            items.push({
              taxonName: acc.scientificName,
              taxonNameZh: acc.zhName,
              rank: 'species',
              sourceLabel: `${acc.bookTitleZh} P.${acc.bookPage}`,
              text: acc.descriptionZh,
            });
          }
        }
      }
    } else if (activeMorphologyClade === 'spiders') {
      if (spiderBooksIndex) {
        for (const fam of Object.values(spiderBooksIndex.byFamily || {})) {
          if (targetFamLower && fam.family.toLowerCase() !== targetFamLower) continue;
          const text = [
            fam.diagnosticCharacters,
            ...(fam.descriptiveSections || []).map((s) => `${s.part} ${s.detail}`),
            fam.lifestyle,
          ]
            .filter(Boolean)
            .join(' ');
          if (text) {
            items.push({
              taxonName: fam.family,
              taxonNameZh: fam.zhName,
              rank: 'family',
              sourceLabel: `Spider Families of the World P.${fam.pdfPage}`,
              text,
            });
          }
        }
      }
      if (cnSpidersIndex) {
        for (const fam of Object.values(cnSpidersIndex.familiesByName || {})) {
          if (targetFamLower && fam.family.toLowerCase() !== targetFamLower) continue;
          if (fam.descriptionZh) {
            items.push({
              taxonName: fam.family,
              taxonNameZh: fam.zhName,
              rank: 'family',
              sourceLabel: `《中國蜘蛛生態大圖鑑》P.${fam.bookPage}`,
              text: fam.descriptionZh,
            });
          }
        }
      }
    } else if (activeMorphologyClade === 'reptiles') {
      if (hkuReptilesIndex) {
        for (const acc of hkuReptilesIndex.accounts || []) {
          if (targetFamLower && acc.family.toLowerCase() !== targetFamLower) continue;
          const text = [
            acc.venomousStatus,
            acc.descriptionEn,
            acc.habitatEn,
            acc.behaviourEn,
            acc.reproductionEn,
          ]
            .filter(Boolean)
            .join(' ');
          if (text) {
            items.push({
              taxonName: acc.scientificName,
              taxonNameZh: acc.zhName || acc.enName,
              rank: 'species',
              sourceLabel: `HKU 香港爬行動物圖鑑 (${acc.family})`,
              text,
            });
          }
        }
      }
    }

    if (items.length === 0) return null;
    const parts = extractMorphologyMatrixFromTexts(activeMorphologyClade, items, 12);
    const totalMatches = parts.reduce((acc, p) => acc + p.totalMatchedTaxa, 0);
    if (totalMatches === 0) return null;
    return { clade: activeMorphologyClade, parts, corpusCount: items.length };
  }, [
    activeMorphologyClade,
    selectedNode,
    worldBirdMonographs,
    cnBirdsIndex,
    hkuLarvaeIndex,
    cnDragonfliesIndex,
    cnOdoClassicsBundle,
    hkButterflyNotes,
    cnButtMonoBundle,
    spiderBooksIndex,
    cnSpidersIndex,
    hkuReptilesIndex,
  ]);

  const currentCnButterflyFamily = useMemo<CnButterflyFamilyProfile | null>(() => {
    if (
      !selectedNode ||
      selectedNode.rank !== 'family' ||
      !cnButterfliesIndex ||
      !isInsideLepidoptera
    ) {
      return null;
    }
    const key = selectedNode.scientificName.toLowerCase();
    return cnButterfliesIndex.familiesByName[key] ?? null;
  }, [selectedNode, cnButterfliesIndex, isInsideLepidoptera]);

  const currentCnButterflyGenus = useMemo<CnButterflyGenusProfile | null>(() => {
    if (
      !selectedNode ||
      selectedNode.rank !== 'genus' ||
      !cnButterfliesIndex ||
      !isInsideLepidoptera
    ) {
      return null;
    }
    const key = selectedNode.scientificName.toLowerCase();
    return cnButterfliesIndex.generaByName[key] ?? null;
  }, [selectedNode, cnButterfliesIndex, isInsideLepidoptera]);

  const currentHkscBirdFamilies = useMemo<HkscBirdFamilyProfile[]>(() => {
    if (!selectedNode || selectedNode.rank !== 'family' || !cnBirdsIndex || !isInsideAves) {
      return [];
    }
    return findHkscBirdFamilyProfiles(cnBirdsIndex, selectedNode.scientificName);
  }, [selectedNode, cnBirdsIndex, isInsideAves]);

  const currentCnBirdTaxonOverview = useMemo<CnBirdTaxonOverviewProfile | null>(() => {
    if (!selectedNode || !cnBirdsIndex || !isInsideAves) return null;
    if (selectedNode.rank === 'order') {
      return findCnBirdOrderOverview(cnBirdsIndex, selectedNode.scientificName);
    }
    if (selectedNode.rank === 'family') {
      return findCnBirdFamilyOverview(cnBirdsIndex, selectedNode.scientificName);
    }
    return null;
  }, [selectedNode, cnBirdsIndex, isInsideAves]);

  const currentCollinsBirdFamily = useMemo<CollinsBirdFamilyProfile | null>(() => {
    if (
      !selectedNode ||
      selectedNode.rank !== 'family' ||
      !collinsBirdsBundle ||
      !isInsideAves
    ) {
      return null;
    }
    return (
      collinsBirdsBundle.familiesByName[
        selectedNode.scientificName.toLowerCase()
      ] ?? null
    );
  }, [selectedNode, collinsBirdsBundle, isInsideAves]);

  const currentTwButterflyTaxon = useMemo<TwButterflyTaxonProfile | null>(() => {
    if (!selectedNode || !twButterfliesBundle || !isInsideLepidoptera) return null;
    const key = selectedNode.scientificName.toLowerCase();
    if (selectedNode.rank === 'family') {
      return twButterfliesBundle.familiesByName[key] ?? null;
    }
    if (selectedNode.rank === 'genus') {
      return twButterfliesBundle.generaByName[key] ?? null;
    }
    return null;
  }, [selectedNode, twButterfliesBundle, isInsideLepidoptera]);

  async function handleToggleCnBirdPlatesDrawer() {
    if (showCnBirdPlatesDrawer) {
      setShowCnBirdPlatesDrawer(false);
      return;
    }
    setShowCnBirdPlatesDrawer(true);
    if (cnBirdOverviewPlates || loadingCnBirdPlates) return;
    setLoadingCnBirdPlates(true);
    try {
      const bundle = await loadCnBirdsPlates();
      setCnBirdOverviewPlates(bundle.plates || []);
    } catch {
      // ignore
    } finally {
      setLoadingCnBirdPlates(false);
    }
  }

  async function ensureCnButterflyPlatesLoaded() {
    if (cnButterflyAllPlates || loadingCnButterflyPlates) return;
    setLoadingCnButterflyPlates(true);
    try {
      const bundle = await loadCnButterfliesPlates();
      const map: Record<string, CnAtlasPlateItem> = {};
      for (const [k, v] of Object.entries(bundle.byFamily || {})) {
        map[k.toLowerCase()] = v;
      }
      setCnButterflyPlatesByFamily(map);
      setCnButterflyAllPlates(bundle.plates || []);
    } catch {
      // ignore
    } finally {
      setLoadingCnButterflyPlates(false);
    }
  }

  async function handleToggleCnButterflyFamilyPlate() {
    if (showCnButterflyFamilyPlate) {
      setShowCnButterflyFamilyPlate(false);
      return;
    }
    setShowCnButterflyFamilyPlate(true);
    await ensureCnButterflyPlatesLoaded();
  }

  async function handleToggleCnButterflyPlatesDrawer() {
    if (showCnButterflyPlatesDrawer) {
      setShowCnButterflyPlatesDrawer(false);
      return;
    }
    setShowCnButterflyPlatesDrawer(true);
    await ensureCnButterflyPlatesLoaded();
  }

  const currentSpiderFamilyProfile = useMemo<SpiderFamilyProfile | null>(() => {
    if (!selectedNode || selectedNode.rank !== 'family' || !spiderBooksIndex) {
      return null;
    }
    return (
      spiderBooksIndex.byFamily[selectedNode.scientificName.toLowerCase()] ??
      null
    );
  }, [selectedNode, spiderBooksIndex]);

  const currentCnSpiderFamily = useMemo<CnSpiderFamilyProfile | null>(() => {
    if (!selectedNode || selectedNode.rank !== 'family' || !cnSpidersIndex) {
      return null;
    }
    return (
      cnSpidersIndex.familiesByName[
        selectedNode.scientificName.toLowerCase()
      ] ?? null
    );
  }, [selectedNode, cnSpidersIndex]);

  const currentCnDragonflyTaxon = useMemo<CnDragonflyTaxonProfile | null>(() => {
    if (!selectedNode || !cnDragonfliesIndex || !isInsideOdonata) return null;
    const key = selectedNode.scientificName.toLowerCase();
    if (selectedNode.rank === 'family') {
      return cnDragonfliesIndex.familiesByName[key] ?? null;
    }
    if (selectedNode.rank === 'genus') {
      return cnDragonfliesIndex.generaByName[key] ?? null;
    }
    return null;
  }, [selectedNode, cnDragonfliesIndex, isInsideOdonata]);

  async function handleToggleCnSpiderPlate() {
    if (showCnSpiderPlate) {
      setShowCnSpiderPlate(false);
      return;
    }
    setShowCnSpiderPlate(true);
    if (cnSpidersPlatesByFamily || loadingCnSpiderPlate) return;
    setLoadingCnSpiderPlate(true);
    try {
      const bundle = await loadCnSpidersPlates();
      const map: Record<string, CnAtlasPlateItem> = {};
      for (const [k, v] of Object.entries(bundle.byFamily)) {
        map[k.toLowerCase()] = v;
      }
      setCnSpidersPlatesByFamily(map);
    } catch {
      // ignore
    } finally {
      setLoadingCnSpiderPlate(false);
    }
  }

  async function handleToggleCnDfPlatesDrawer() {
    if (showCnDfPlatesDrawer) {
      setShowCnDfPlatesDrawer(false);
      return;
    }
    setShowCnDfPlatesDrawer(true);
    if (cnDfOverviewPlates || loadingCnDfPlates) return;
    setLoadingCnDfPlates(true);
    try {
      const bundle = await loadCnDragonfliesPlates();
      setCnDfOverviewPlates(bundle.plates || []);
    } catch {
      // ignore
    } finally {
      setLoadingCnDfPlates(false);
    }
  }

  const filteredSpiderGlossary = useMemo(() => {
    if (!spiderBooksIndex?.glossary) return [];
    const q = spiderGlossaryQuery.trim().toLowerCase();
    if (!q) return spiderBooksIndex.glossary.slice(0, 40);
    return spiderBooksIndex.glossary.filter(
      (g) =>
        g.term.toLowerCase().includes(q) ||
        g.definition.toLowerCase().includes(q)
    );
  }, [spiderBooksIndex, spiderGlossaryQuery]);

  async function handleToggleSpiderFamilyPlate() {
    if (showSpiderFamilyPlate) {
      setShowSpiderFamilyPlate(false);
      return;
    }
    setShowSpiderFamilyPlate(true);
    if (spiderPlatesBySlug || loadingSpiderPlates) return;
    setLoadingSpiderPlates(true);
    try {
      const bundle = await loadSpiderPlatesBundle();
      const map: Record<string, string> = {};
      for (const [k, v] of Object.entries(bundle.byFamily)) {
        map[k.toLowerCase()] = v.dataUri;
      }
      setSpiderPlatesBySlug(map);
    } catch {
      // ignore; UI shows fallback message
    } finally {
      setLoadingSpiderPlates(false);
    }
  }

  // Lazy-load built-in Odonata Dichotomous Keys & Anatomy diagrams when browsing Odonata
  useEffect(() => {
    if (!isInsideOdonata || dfBooksIndex) return;
    let cancelled = false;
    loadDragonflyBooksIndex()
      .then((idx) => {
        if (!cancelled) setDfBooksIndex(idx);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isInsideOdonata, dfBooksIndex]);

  // Lazy-load v2.25.0 World Bird Monographs, Odonata Classics, Butterfly Monographs & Green Power Butterfly Notes
  useEffect(() => {
    if (!isInsideAves || worldBirdMonographs) return;
    let cancelled = false;
    loadWorldBirdMonographs()
      .then((res) => {
        if (!cancelled) setWorldBirdMonographs(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isInsideAves, worldBirdMonographs]);

  useEffect(() => {
    if (!isInsideOdonata || cnOdoClassicsBundle) return;
    let cancelled = false;
    loadCnOdonataClassics()
      .then((res) => {
        if (!cancelled) setCnOdoClassicsBundle(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isInsideOdonata, cnOdoClassicsBundle]);

  useEffect(() => {
    if (!isInsideLepidoptera || cnButtMonoBundle) return;
    let cancelled = false;
    loadCnButterflyMonographs()
      .then((res) => {
        if (!cancelled) setCnButtMonoBundle(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isInsideLepidoptera, cnButtMonoBundle]);

  useEffect(() => {
    if (!isInsideLepidoptera || hkButterflyNotes) return;
    let cancelled = false;
    loadHkButterflyNotes()
      .then((res) => {
        if (!cancelled) setHkButterflyNotes(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isInsideLepidoptera, hkButterflyNotes]);

  const selectedWinklerOrder = useMemo(() => {
    if (!selectedNode || selectedNode.rank !== 'order' || !isInsideAves || !worldBirdMonographs) {
      return null;
    }
    return (
      worldBirdMonographs.winklerOrdersByName[
        selectedNode.scientificName.trim().toLowerCase()
      ] ?? null
    );
  }, [selectedNode, isInsideAves, worldBirdMonographs]);

  const selectedWinklerFamily = useMemo(() => {
    if (!selectedNode || selectedNode.rank !== 'family' || !isInsideAves || !worldBirdMonographs) {
      return null;
    }
    return findWinklerBirdFamily(worldBirdMonographs, selectedNode.scientificName);
  }, [selectedNode, isInsideAves, worldBirdMonographs]);

  const selectedElphickOrder = useMemo(() => {
    if (!selectedNode || selectedNode.rank !== 'order' || !isInsideAves || !worldBirdMonographs) {
      return null;
    }
    return (
      worldBirdMonographs.elphickOrdersByName[
        selectedNode.scientificName.trim().toLowerCase()
      ] ?? null
    );
  }, [selectedNode, isInsideAves, worldBirdMonographs]);

  const selectedElphickFamily = useMemo(() => {
    if (!selectedNode || selectedNode.rank !== 'family' || !isInsideAves || !worldBirdMonographs) {
      return null;
    }
    return findElphickBirdFamily(worldBirdMonographs, selectedNode.scientificName);
  }, [selectedNode, isInsideAves, worldBirdMonographs]);

  const selectedBeamanMadgeFamily = useMemo(() => {
    if (!selectedNode || selectedNode.rank !== 'family' || !isInsideAves || !worldBirdMonographs) {
      return null;
    }
    return findBeamanMadgeBirdFamily(
      worldBirdMonographs,
      selectedNode.scientificName
    );
  }, [selectedNode, isInsideAves, worldBirdMonographs]);

  const selectedGpButterflyFamilies = useMemo<HkButterflyNoteFamilyProfile[]>(() => {
    if (!selectedNode || selectedNode.rank !== 'family' || !isInsideLepidoptera || !hkButterflyNotes) {
      return [];
    }
    return findHkButterflyNoteFamilies(
      hkButterflyNotes,
      selectedNode.scientificName
    );
  }, [selectedNode, isInsideLepidoptera, hkButterflyNotes]);

  const builtinKeysForSelectedNode = useMemo<BuiltinDichotomousKey[]>(() => {
    if (!selectedNode) return [];
    const out: BuiltinDichotomousKey[] = [];
    const baseKey = selectedNode.key.split('@@')[0].toLowerCase();
    const sciLookup = `${selectedNode.rank}:${selectedNode.scientificName.toLowerCase()}`;
    const toBuiltin = (k: ClassicDichotomousKey): BuiltinDichotomousKey => {
      const bookIdMap: Record<
        ClassicDichotomousKey['bookId'],
        BuiltinDichotomousKey['bookId']
      > = {
        odo1984: 'odo-1984',
        odo2007: 'odo-2007',
        gomphidae: 'cn-gomphidae',
        dielei: 'cn-dielei',
        huidie: 'cn-huidie',
      };
      return {
        id: k.id,
        title: `${k.titleZh}（${k.bookTitleZh} P.${k.bookPage}）`,
        source: `${k.bookTitleZh} P.${k.bookPage}`,
        nodeKey: selectedNode.key,
        rank: selectedNode.rank,
        taxonSciName: selectedNode.scientificName,
        taxonZhName: selectedNode.zhName,
        bookId: bookIdMap[k.bookId],
        bookPage: k.bookPage,
        updatedAt: '2026-12-30',
        couplets: k.couplets.map((c, idx) => {
          const num = parseInt(c.number, 10) || idx + 1;
          const nextA = /^\d+$/.test(c.resultA.trim())
            ? parseInt(c.resultA.trim(), 10)
            : undefined;
          const nextB = /^\d+$/.test(c.resultB.trim())
            ? parseInt(c.resultB.trim(), 10)
            : undefined;
          return {
            number: num,
            leadA: {
              label: `${num}a`,
              description: c.leadA,
              nextCouplet: nextA,
              resultTaxon: nextA ? undefined : c.resultA,
            },
            leadB: {
              label: `${num}b`,
              description: c.leadB,
              nextCouplet: nextB,
              resultTaxon: nextB ? undefined : c.resultB,
            },
          };
        }),
      };
    };

    if (dfBooksIndex) {
      const direct = dfBooksIndex.keysByNodeKey[baseKey];
      if (direct && direct.length > 0) out.push(...direct);
      else if (dfBooksIndex.keysByNodeKey[sciLookup]) {
        out.push(...dfBooksIndex.keysByNodeKey[sciLookup]);
      }
    }
    if (
      cnOdoClassicsBundle &&
      (selectedNode.rank === 'order' ||
        selectedNode.rank === 'family' ||
        selectedNode.rank === 'genus')
    ) {
      const odoKeys = findOdonataClassicKeys(
        cnOdoClassicsBundle,
        selectedNode.rank,
        selectedNode.scientificName
      );
      for (const k of odoKeys) out.push(toBuiltin(k));
    }
    if (spiderBooksIndex && (baseKey === 'order:araneae' || sciLookup === 'order:araneae')) {
      out.push(...spiderBooksIndex.keys);
    }
    if (cnButterfliesIndex?.keysByNodeKey) {
      const bDirect = cnButterfliesIndex.keysByNodeKey[baseKey];
      if (bDirect && bDirect.length > 0) out.push(...bDirect);
      else if (cnButterfliesIndex.keysByNodeKey[sciLookup]) {
        out.push(...cnButterfliesIndex.keysByNodeKey[sciLookup]);
      }
    }
    if (
      cnButtMonoBundle &&
      (selectedNode.rank === 'order' ||
        selectedNode.rank === 'family' ||
        selectedNode.rank === 'genus')
    ) {
      const buttKeys = findButterflyMonographKeys(
        cnButtMonoBundle,
        selectedNode.rank,
        selectedNode.scientificName
      );
      for (const k of buttKeys) out.push(toBuiltin(k));
    }
    return out;
  }, [
    selectedNode,
    dfBooksIndex,
    spiderBooksIndex,
    cnButterfliesIndex,
    cnOdoClassicsBundle,
    cnButtMonoBundle,
  ]);

  const activeBuiltinKey = useMemo<BuiltinDichotomousKey | null>(() => {
    if (builtinKeysForSelectedNode.length === 0) return null;
    return (
      builtinKeysForSelectedNode.find((k) => k.id === activeBuiltinKeyId) ??
      builtinKeysForSelectedNode[0]
    );
  }, [builtinKeysForSelectedNode, activeBuiltinKeyId]);

  // Reset interactive key stepper when node or selected key changes
  useEffect(() => {
    const firstNum = activeBuiltinKey?.couplets[0]?.number ?? 1;
    setCurrentCoupletNum(firstNum);
    setKeyStepHistory([]);
    setKeyFinalResult(null);
  }, [selectedKey, activeBuiltinKey?.id]);

  function handleJumpFromKeyResult(resultLabel: string) {
    if (!treeIndex) return;
    const cleaned = resultLabel
      .replace(/（[^）]*）|\([^)]*\)/g, '')
      .replace(/\.+$/, '')
      .trim();
    if (!cleaned) return;

    // 1. Try matching a Tree of Life node (Family or Genus)
    const lower = cleaned.toLowerCase();
    const nodeHits = searchTreeNodes(treeIndex, cleaned, 8);
    const exactNode = nodeHits.find(
      (n) => n.scientificName.toLowerCase() === lower
    );
    if (exactNode) {
      selectTreeNode(exactNode.key);
      return;
    }

    // 2. Try matching an official species in current node's subtree
    if (selectedNode) {
      const subSpecies = collectOfficialSpeciesForNode(
        treeIndex,
        selectedNode.key
      );
      const bin = normalizeBinomialKey(cleaned);
      const spHit = subSpecies.find(
        (sp) =>
          sp.scientificName.toLowerCase() === lower ||
          normalizeBinomialKey(sp.scientificName) === bin ||
          sp.synonyms?.some((s) => s.toLowerCase().includes(bin))
      );
      if (spHit) {
        onSelectOfficialSpecies(spHit);
        return;
      }
    }

    if (nodeHits.length > 0) {
      selectTreeNode(nodeHits[0].key);
    }
  }

  const jumpSearchResults = useMemo(() => {
    if (!treeIndex || !jumpQuery.trim()) return [];
    return searchTreeNodes(treeIndex, jumpQuery, 18);
  }, [treeIndex, jumpQuery]);

  const jumpCnSpeciesResults = useMemo<OfficialChecklistSpecies[]>(() => {
    const q = jumpQuery.trim().toLowerCase();
    if (q.length < 2 || activeRegion !== 'HK') return [];
    const out: OfficialChecklistSpecies[] = [];
    if (cnSpidersIndex) {
      for (const sp of cnSpidersIndex.species) {
        if (
          sp.scientificName.toLowerCase().includes(q) ||
          sp.zhName.toLowerCase().includes(q) ||
          (sp.zhNameSimplified && sp.zhNameSimplified.toLowerCase().includes(q))
        ) {
          out.push(buildCnSpiderOfficialRecord(sp));
          if (out.length >= 6) break;
        }
      }
    }
    if (cnDragonfliesIndex) {
      let dfHits = 0;
      for (const sp of cnDragonfliesIndex.species) {
        if (
          sp.scientificName.toLowerCase().includes(q) ||
          sp.zhName.toLowerCase().includes(q) ||
          (sp.zhNameSimplified && sp.zhNameSimplified.toLowerCase().includes(q))
        ) {
          out.push(buildCnDragonflyOfficialRecord(sp));
          dfHits++;
          if (dfHits >= 6) break;
        }
      }
    }
    if (cnBirdsIndex) {
      let birdHits = 0;
      for (const sp of cnBirdsIndex.cnSpecies) {
        if (
          sp.scientificName.toLowerCase().includes(q) ||
          sp.zhName.toLowerCase().includes(q) ||
          sp.enName.toLowerCase().includes(q) ||
          (sp.zhNameSimplified && sp.zhNameSimplified.toLowerCase().includes(q))
        ) {
          out.push(buildCnBirdOfficialRecord(sp));
          birdHits++;
          if (birdHits >= 6) break;
        }
      }
    }
    if (twButterfliesBundle) {
      let twHits = 0;
      for (const sp of twButterfliesBundle.species) {
        if (
          sp.scientificName.toLowerCase().includes(q) ||
          sp.zhNameTw.toLowerCase().includes(q)
        ) {
          out.push(buildTwButterflyOfficialRecord(sp));
          twHits++;
          if (twHits >= 5) break;
        }
      }
    }
    if (collinsBirdsBundle && out.length < 18) {
      let colHits = 0;
      for (const sp of collinsBirdsBundle.species) {
        if (
          sp.scientificName.toLowerCase().includes(q) ||
          sp.enName.toLowerCase().includes(q)
        ) {
          out.push(buildCollinsBirdOfficialRecord(sp));
          colHits++;
          if (colHits >= 5) break;
        }
      }
    }
    return out;
  }, [
    jumpQuery,
    activeRegion,
    cnSpidersIndex,
    cnDragonfliesIndex,
    cnBirdsIndex,
    twButterfliesBundle,
    collinsBirdsBundle,
  ]);

  // Fetch Wikipedia authoritative summary when selectedNode changes (preserves restored visual mode!)
  useEffect(() => {
    setIsEditingNote(false);
    setIsAddingKey(false);
    setShowSpiderFamilyPlate(false);
    setShowCnSpiderPlate(false);
    setShowCnButterflyFamilyPlate(false);
    setTaxonGallery(null);
    setGalleryError(null);

    if (!selectedNode) {
      setWikiSummary(null);
      setLoadingWiki(false);
      return;
    }

    setExpandedSidebarKeys((prev) => {
      const next = new Set(prev);
      for (const ak of selectedNode.ancestorKeys) next.add(ak);
      next.add(selectedNode.key);
      return next;
    });

    let cancelled = false;
    setLoadingWiki(true);
    setWikiSummary(null);
    fetchTaxonAuthoritativeSummary(
      selectedNode.scientificName,
      selectedNode.zhName
    )
      .then((res) => {
        if (!cancelled) setWikiSummary(res);
      })
      .catch(() => {
        if (!cancelled) setWikiSummary(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingWiki(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNode]);

  // Switch filter pill automatically when user activates or clears Month/Location filter
  useEffect(() => {
    setVisibleLimit(GALLERY_PAGE_STEP);
    if (hasSpatioTemporalFilter) {
      setGalleryFilter('matched_st');
    } else if (galleryFilter === 'matched_st') {
      setGalleryFilter('all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasSpatioTemporalFilter, galleryMonth, galleryPlaceId, galleryRadiusKm]);

  // Fetch iNaturalist regional species visual gallery whenever visual mode is active (Class / Order / Family / Genus)
  useEffect(() => {
    if (
      !selectedNode ||
      !isVisualGalleryActive ||
      (selectedNode.rank !== 'class' &&
        selectedNode.rank !== 'order' &&
        selectedNode.rank !== 'family' &&
        selectedNode.rank !== 'genus')
    ) {
      setTaxonGallery(null);
      setLoadingGallery(false);
      return;
    }

    let cancelled = false;
    setLoadingGallery(true);
    setGalleryError(null);

    fetchTaxonHKSpeciesGallery({
      taxonName: selectedNode.scientificName,
      rank: selectedNode.rank,
      kingdom: selectedNode.kingdom,
      month: galleryMonth,
      lat: activeGeoCoords?.[0],
      lng: activeGeoCoords?.[1],
      radiusKm: galleryRadiusKm,
      placeLabel: activePlaceLabel,
      placeId: regionMeta.inatPlaceId,
      perPage: selectedNode.rank === 'genus' ? 100 : 500,
    })
      .then((res) => {
        if (!cancelled) setTaxonGallery(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setGalleryError(
            err instanceof Error
              ? err.message
              : `iNaturalist ${regionMeta.zhName}圖鑑暫未能連線，以下仍完整列出本地官方名錄物種。`
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingGallery(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    selectedNode,
    isVisualGalleryActive,
    galleryMonth,
    activeGeoCoords,
    galleryRadiusKm,
    activePlaceLabel,
    regionMeta.inatPlaceId,
  ]);

  function handleSelectPlaceFilter(val: string) {
    setGpsError(null);
    if (val !== 'gps') {
      setGalleryPlaceId(val);
      return;
    }
    if (gpsCoords) {
      setGalleryPlaceId('gps');
      return;
    }
    if (!navigator.geolocation) {
      setGpsError('此瀏覽器唔支援地理定位，請改選上方香港生態景點。');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords([pos.coords.latitude, pos.coords.longitude]);
        setGalleryPlaceId('gps');
        setLocatingGps(false);
      },
      () => {
        setGpsError('未能取得 GPS 定位，請改選香港生態景點。');
        setLocatingGps(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  const currentPersonalNote = selectedNode
    ? taxonNotesMap[selectedNode.key] ?? null
    : null;

  function openNoteEditor() {
    if (!selectedNode) return;
    setNoteSummaryInput(currentPersonalNote?.summary || '');
    setNoteTraitsInput((currentPersonalNote?.diagnosticTraits || []).join('\n'));
    setNoteRefsInput(currentPersonalNote?.references || '');
    setIsEditingNote(true);
  }

  function handleSavePersonalNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedNode) return;
    setTaxonNotesMap((prev) =>
      upsertPersonalTaxonNote(prev, {
        nodeKey: selectedNode.key,
        rank: selectedNode.rank,
        scientificName: selectedNode.scientificName,
        zhName: selectedNode.zhName,
        summary: noteSummaryInput,
        diagnosticTraits: noteTraitsInput.split(/\r?\n/),
        references: noteRefsInput,
      })
    );
    setIsEditingNote(false);
  }

  function handleAddDichotomousKey(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedNode || !keyTitleInput.trim()) return;
    if (!couplet1AInput.trim() || !couplet1BInput.trim()) return;

    const couplet: DichotomousKeyCouplet = {
      number: 1,
      leadA: {
        label: '1a',
        description: couplet1AInput.trim(),
        resultTaxon: couplet1AResult.trim() || undefined,
      },
      leadB: {
        label: '1b',
        description: couplet1BInput.trim(),
        resultTaxon: couplet1BResult.trim() || undefined,
      },
    };
    const newKey: DichotomousKey = {
      id: `key-${Date.now()}`,
      title: keyTitleInput.trim(),
      source: keySourceInput.trim() || undefined,
      couplets: [couplet],
      updatedAt: new Date().toISOString(),
    };

    const existingKeys = currentPersonalNote?.keys ?? [];
    setTaxonNotesMap((prev) =>
      upsertPersonalTaxonNote(prev, {
        nodeKey: selectedNode.key,
        rank: selectedNode.rank,
        scientificName: selectedNode.scientificName,
        zhName: selectedNode.zhName,
        summary: currentPersonalNote?.summary || '',
        diagnosticTraits: currentPersonalNote?.diagnosticTraits || [],
        references: currentPersonalNote?.references || '',
        keys: [...existingKeys, newKey],
      })
    );
    setKeyTitleInput('');
    setKeySourceInput('');
    setCouplet1AInput('');
    setCouplet1AResult('');
    setCouplet1BInput('');
    setCouplet1BResult('');
    setIsAddingKey(false);
  }

  function handleDeleteKey(keyId: string) {
    if (!selectedNode || !currentPersonalNote) return;
    const remaining = (currentPersonalNote.keys || []).filter(
      (k) => k.id !== keyId
    );
    setTaxonNotesMap((prev) =>
      upsertPersonalTaxonNote(prev, {
        nodeKey: selectedNode.key,
        rank: selectedNode.rank,
        scientificName: selectedNode.scientificName,
        zhName: selectedNode.zhName,
        summary: currentPersonalNote.summary,
        diagnosticTraits: currentPersonalNote.diagnosticTraits,
        references: currentPersonalNote.references,
        keys: remaining,
      })
    );
  }

  function handleImportBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = parseImportedTaxonNotesJson(String(reader.result ?? ''));
        setTaxonNotesMap((prev) => mergePersonalTaxonNotes(prev, imported));
        setBackupNotice(
          `成功合併匯入 ${Object.keys(imported).length} 個分類節點筆記。`
        );
      } catch (err) {
        setBackupNotice(
          err instanceof Error ? `匯入失敗：${err.message}` : '匯入 JSON 失敗。'
        );
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  }

  function buildJumpToGuidePayload(
    node: TreeTaxonNode
  ): TaxonomyFilterJumpRequest {
    const req: TaxonomyFilterJumpRequest = {};
    if (!treeIndex) return req;
    const chain = [...node.ancestorKeys.map((k) => treeIndex.byKey[k]), node];
    for (const item of chain) {
      if (!item || item.scientificName.startsWith('Unplaced')) continue;
      if (item.rank === 'phylum') req.phylum = item.scientificName;
      if (item.rank === 'class') req.className = item.scientificName;
      if (item.rank === 'order') req.order = item.scientificName;
      if (item.rank === 'family') req.family = item.scientificName;
      if (item.rank === 'genus') req.genus = item.scientificName;
    }
    return req;
  }

  const rawCurrentChildren = useMemo<TreeTaxonNode[]>(() => {
    if (!treeIndex) return [];
    const keys = selectedNode ? selectedNode.childrenKeys : treeIndex.rootKeys;
    return keys.map((k) => treeIndex.byKey[k]).filter(Boolean);
  }, [treeIndex, selectedNode]);

  const studyOnlyChildrenCount = useMemo(
    () => rawCurrentChildren.filter((n) => n.isStudyReferenceOnly).length,
    [rawCurrentChildren]
  );

  // Child nodes for current level (Kingdoms if root, otherwise selectedNode.childrenKeys)
  function getNodeLiteratureBadges(node: TreeTaxonNode): {
    litCount: number;
    keyCount: number;
    hasPlates: boolean;
  } {
    const k = node.scientificName.trim().toLowerCase();
    const baseKey = node.key.split('@@')[0].toLowerCase();
    const sciLookup = `${node.rank}:${k}`;
    let litCount = 0;
    let keyCount = taxonNotesMap[node.key]?.keys?.length ?? 0;
    let hasPlates = false;

    if (node.rank === 'order') {
      if (cnBirdsIndex?.cnOrdersByName?.[k]) litCount++;
      if (worldBirdMonographs?.winklerOrdersByName?.[k]) litCount++;
      if (worldBirdMonographs?.elphickOrdersByName?.[k]) litCount++;
      if (k === 'odonata' && (dfBooksIndex || cnDragonfliesIndex || cnOdoClassicsBundle || hkuLarvaeIndex)) {
        litCount += 2;
        if (hkuLarvaeIndex) hasPlates = true;
      }
      if (k === 'araneae' && (spiderBooksIndex || cnSpidersIndex)) {
        litCount += 2;
        if (spiderBooksIndex?.keys?.length) keyCount += spiderBooksIndex.keys.length;
      }
      if (k === 'lepidoptera' && (cnButterfliesIndex || twButterfliesBundle || cnButtMonoBundle || hkButterflyNotes)) {
        litCount += 2;
      }
      if ((k === 'squamata' || k === 'testudines') && hkuReptilesIndex) {
        litCount++;
        hasPlates = true;
      }
    } else if (node.rank === 'family') {
      if (cnBirdsIndex?.hkscFamiliesByName?.[k]?.length) litCount++;
      if (cnBirdsIndex?.cnFamiliesByName?.[k]) litCount++;
      if (collinsBirdsBundle?.familiesByName?.[k]) litCount++;
      if (worldBirdMonographs && findWinklerBirdFamily(worldBirdMonographs, node.scientificName)) litCount++;
      if (worldBirdMonographs && findElphickBirdFamily(worldBirdMonographs, node.scientificName)) litCount++;
      if (worldBirdMonographs && findBeamanMadgeBirdFamily(worldBirdMonographs, node.scientificName)) litCount++;
      if (spiderBooksIndex?.byFamily?.[k]) litCount++;
      if (cnSpidersIndex?.familiesByName?.[k]) {
        litCount++;
        hasPlates = true;
      }
      if (cnDragonfliesIndex?.familiesByName?.[k]) litCount++;
      if (hkuLarvaeIndex?.byFamily?.[k]?.length) {
        litCount++;
        hasPlates = true;
      }
      if (cnButterfliesIndex?.familiesByName?.[k]) {
        litCount++;
        hasPlates = true;
      }
      if (twButterfliesBundle?.familiesByName?.[k]) litCount++;
      if (hkButterflyNotes?.familiesByModern?.[k]?.length) litCount++;
      if (hkuReptilesIndex?.byFamily?.[k]?.length) {
        litCount++;
        hasPlates = true;
      }
    } else if (node.rank === 'genus') {
      if (cnDragonfliesIndex?.generaByName?.[k]) litCount++;
      if (cnButterfliesIndex?.generaByName?.[k]) litCount++;
      if (twButterfliesBundle?.generaByName?.[k]) litCount++;
    }

    // Built-in dichotomous keys across monographs
    if (dfBooksIndex?.keysByNodeKey) {
      keyCount +=
        (dfBooksIndex.keysByNodeKey[baseKey]?.length ?? 0) ||
        (dfBooksIndex.keysByNodeKey[sciLookup]?.length ?? 0);
    }
    if (cnButterfliesIndex?.keysByNodeKey) {
      keyCount +=
        (cnButterfliesIndex.keysByNodeKey[baseKey]?.length ?? 0) ||
        (cnButterfliesIndex.keysByNodeKey[sciLookup]?.length ?? 0);
    }
    if (cnOdoClassicsBundle?.keysByTarget) {
      keyCount += cnOdoClassicsBundle.keysByTarget[sciLookup]?.length ?? 0;
    }
    if (cnButtMonoBundle?.keysByTarget) {
      keyCount += cnButtMonoBundle.keysByTarget[sciLookup]?.length ?? 0;
    }

    return { litCount, keyCount, hasPlates };
  }

  function getSpeciesLiteratureBadges(sciName: string): {
    litCount: number;
    hasPlates: boolean;
  } {
    const exact = sciName.trim().toLowerCase();
    const bin = normalizeBinomialKey(sciName);
    let litCount = 0;
    let hasPlates = false;
    if (cnBirdsIndex?.hkscBySci?.[exact] !== undefined || cnBirdsIndex?.hkscBySci?.[bin] !== undefined) litCount++;
    if (cnBirdsIndex?.cnBySci?.[exact] !== undefined || cnBirdsIndex?.cnBySci?.[bin] !== undefined) litCount++;
    if (collinsBirdsBundle?.bySci?.[exact] !== undefined || collinsBirdsBundle?.bySci?.[bin] !== undefined) litCount++;
    if (worldBirdMonographs?.bmSpeciesBySci?.[exact] || worldBirdMonographs?.bmSpeciesBySci?.[bin]) litCount++;
    if (cnDragonfliesIndex?.bySci?.[exact] !== undefined || cnDragonfliesIndex?.bySci?.[bin] !== undefined) litCount++;
    if (cnOdoClassicsBundle?.bySci?.[exact]?.length || cnOdoClassicsBundle?.bySci?.[bin]?.length) litCount++;
    if (dfBooksIndex?.bySci?.[exact] || dfBooksIndex?.bySci?.[bin]) litCount++;
    if (hkuLarvaeIndex?.bySci?.[exact] || hkuLarvaeIndex?.bySci?.[bin]) {
      litCount++;
      hasPlates = true;
    }
    if (cnSpidersIndex?.bySci?.[exact] !== undefined || cnSpidersIndex?.bySci?.[bin] !== undefined) litCount++;
    if (twButterfliesBundle?.bySci?.[exact] !== undefined || twButterfliesBundle?.bySci?.[bin] !== undefined) litCount++;
    if (cnButtMonoBundle?.bySci?.[exact]?.length || cnButtMonoBundle?.bySci?.[bin]?.length) litCount++;
    if (hkButterflyNotes?.speciesBySci?.[exact]?.length || hkButterflyNotes?.speciesBySci?.[bin]?.length) litCount++;
    if (hkuReptilesIndex?.bySci?.[exact] || hkuReptilesIndex?.bySci?.[bin]) {
      litCount++;
      hasPlates = true;
    }
    return { litCount, hasPlates };
  }

  const visibleChildren = useMemo<TreeTaxonNode[]>(() => {
    let base = hideNonHkStudy
      ? rawCurrentChildren.filter((n) => !n.isStudyReferenceOnly)
      : rawCurrentChildren;
    if (supportsLitFilter && onlyWithLiterature) {
      base = base.filter((n) => {
        const b = getNodeLiteratureBadges(n);
        return b.litCount > 0 || b.keyCount > 0 || b.hasPlates;
      });
    }
    const q = childFilter.trim().toLowerCase();
    const filtered = q
      ? base.filter((n) =>
          `${n.zhName} ${n.scientificName}`.toLowerCase().includes(q)
        )
      : base;
    return sortTreeChildNodes(filtered, childSort);
  }, [
    rawCurrentChildren,
    hideNonHkStudy,
    supportsLitFilter,
    onlyWithLiterature,
    childFilter,
    childSort,
    cnBirdsIndex,
    collinsBirdsBundle,
    worldBirdMonographs,
    hkButterflyNotes,
    spiderBooksIndex,
    cnSpidersIndex,
    cnDragonfliesIndex,
    cnButterfliesIndex,
    twButterfliesBundle,
    dfBooksIndex,
    hkuLarvaeIndex,
    hkuReptilesIndex,
    cnOdoClassicsBundle,
    cnButtMonoBundle,
    taxonNotesMap,
  ]);

  const phyloMaps = useMemo(
    () => (treeIndex ? buildPhylogeneticRankMaps(treeIndex) : null),
    [treeIndex]
  );

  // All official species beneath selected Order / Family / Genus node (strictly phylogenetic order)
  const nodeOfficialSpecies = useMemo<OfficialChecklistSpecies[]>(() => {
    if (!treeIndex || !selectedNode || !isVisualGalleryActive) return [];
    return collectOfficialSpeciesForNode(treeIndex, selectedNode.key);
  }, [treeIndex, selectedNode, isVisualGalleryActive]);

  // Unified Species Grid: Official HK Catalog (primary) + out-of-checklist iNat HK records (with "iNat" Tag)
  const unifiedGalleryCards = useMemo<MergedTaxonSpeciesCard[]>(() => {
    if (!selectedNode || !isVisualGalleryActive) {
      return [];
    }

    const inatByBinomial = new Map<string, GenusHKPhotoSpecies>();
    for (const item of taxonGallery?.species ?? []) {
      const bin = normalizeBinomialKey(item.scientificName);
      if (bin && !inatByBinomial.has(bin)) {
        inatByBinomial.set(bin, item);
      }
    }

    const matchedInatBins = new Set<string>();
    const merged: MergedTaxonSpeciesCard[] = [];

    const officialBins = new Set<string>();
    for (const sp of nodeOfficialSpecies) {
      const bin = normalizeBinomialKey(sp.scientificName);
      if (bin) officialBins.add(bin);
      const inatMatch = inatByBinomial.get(bin);
      if (inatMatch) matchedInatBins.add(bin);
      merged.push({
        key: `off:${sp.id}`,
        scientificName: sp.scientificName,
        zhName: sp.zhName || inatMatch?.commonName || '',
        enName: sp.enName || '',
        official: sp,
        inat: inatMatch,
        hasPhoto: Boolean(inatMatch?.photoUrl),
        hkObsCount: inatMatch?.hkObsCount ?? 0,
        isInatOnly: false,
        matchedSpatioTemporal: Boolean(inatMatch),
      });
    }

    for (const item of taxonGallery?.species ?? []) {
      const bin = normalizeBinomialKey(item.scientificName);
      if (matchedInatBins.has(bin)) continue;
      merged.push({
        key: `inat:${item.inatTaxonId}`,
        scientificName: item.scientificName,
        zhName: item.commonName || '',
        enName: '',
        inat: item,
        hasPhoto: Boolean(item.photoUrl),
        hkObsCount: item.hkObsCount,
        isInatOnly: true,
        matchedSpatioTemporal: true,
      });
    }

    // Mix in China Spider Atlas / China Dragonfly Atlas study species (tagged '中國大圖鑑') unless hidden
    if (activeRegion === 'HK' && !hideNonHkStudy) {
      const targetNameLower = selectedNode.scientificName.toLowerCase();
      if (cnSpidersIndex && (isInsideAraneae || targetNameLower === 'arachnida')) {
        for (const sp of cnSpidersIndex.species) {
          const matchesNode =
            targetNameLower === 'arachnida' ||
            selectedNode.rank === 'order' ||
            (selectedNode.rank === 'family' &&
              sp.family.toLowerCase() === targetNameLower) ||
            (selectedNode.rank === 'genus' &&
              sp.genus.toLowerCase() === targetNameLower);
          if (!matchesNode) continue;
          const bin = normalizeBinomialKey(sp.scientificName);
          if (officialBins.has(bin) || matchedInatBins.has(bin)) continue;
          officialBins.add(bin);
          const inatMatch = inatByBinomial.get(bin);
          merged.push({
            key: `cnsp:${sp.id}`,
            scientificName: sp.scientificName,
            zhName: sp.zhName,
            enName: '',
            official: buildCnSpiderOfficialRecord(sp),
            inat: inatMatch,
            hasPhoto: Boolean(inatMatch?.photoUrl),
            hkObsCount: inatMatch?.hkObsCount ?? 0,
            isInatOnly: false,
            isCnAtlasStudy: true,
            matchedSpatioTemporal: Boolean(inatMatch),
          });
        }
      }
      if (cnDragonfliesIndex && (isInsideOdonata || targetNameLower === 'insecta')) {
        for (const sp of cnDragonfliesIndex.species) {
          const matchesNode =
            targetNameLower === 'insecta' ||
            selectedNode.rank === 'order' ||
            (selectedNode.rank === 'family' &&
              sp.family.toLowerCase() === targetNameLower) ||
            (selectedNode.rank === 'genus' &&
              sp.genus.toLowerCase() === targetNameLower);
          if (!matchesNode) continue;
          const bin = normalizeBinomialKey(sp.scientificName);
          if (officialBins.has(bin) || matchedInatBins.has(bin)) continue;
          officialBins.add(bin);
          const inatMatch = inatByBinomial.get(bin);
          merged.push({
            key: `cndf:${sp.id}`,
            scientificName: sp.scientificName,
            zhName: sp.zhName,
            enName: '',
            official: buildCnDragonflyOfficialRecord(sp),
            inat: inatMatch,
            hasPhoto: Boolean(inatMatch?.photoUrl),
            hkObsCount: inatMatch?.hkObsCount ?? 0,
            isInatOnly: false,
            isCnAtlasStudy: true,
            matchedSpatioTemporal: Boolean(inatMatch),
          });
        }
      }
      if (cnBirdsIndex && isInsideAves) {
        for (const sp of cnBirdsIndex.cnSpecies) {
          const matchesNode =
            selectedNode.rank === 'class' ||
            (selectedNode.rank === 'order' &&
              sp.order.toLowerCase() === targetNameLower) ||
            (selectedNode.rank === 'family' &&
              sp.family.toLowerCase() === targetNameLower) ||
            (selectedNode.rank === 'genus' &&
              sp.genus.toLowerCase() === targetNameLower);
          if (!matchesNode) continue;
          const bin = normalizeBinomialKey(sp.scientificName);
          if (officialBins.has(bin) || matchedInatBins.has(bin)) continue;
          officialBins.add(bin);
          const inatMatch = inatByBinomial.get(bin);
          merged.push({
            key: `cnbird:${sp.id}`,
            scientificName: sp.scientificName,
            zhName: sp.zhName,
            enName: sp.enName,
            official: buildCnBirdOfficialRecord(sp),
            inat: inatMatch,
            hasPhoto: Boolean(inatMatch?.photoUrl),
            hkObsCount: inatMatch?.hkObsCount ?? 0,
            isInatOnly: false,
            isCnAtlasStudy: true,
            matchedSpatioTemporal: Boolean(inatMatch),
          });
        }
      }
      if (
        collinsBirdsBundle &&
        isInsideAves &&
        (selectedNode.rank === 'family' || selectedNode.rank === 'genus')
      ) {
        for (const sp of collinsBirdsBundle.species) {
          const matchesNode =
            (selectedNode.rank === 'family' &&
              sp.family.toLowerCase() === targetNameLower) ||
            (selectedNode.rank === 'genus' &&
              sp.genus.toLowerCase() === targetNameLower);
          if (!matchesNode) continue;
          const bin = normalizeBinomialKey(sp.scientificName);
          if (officialBins.has(bin) || matchedInatBins.has(bin)) continue;
          officialBins.add(bin);
          const inatMatch = inatByBinomial.get(bin);
          merged.push({
            key: `collins:${sp.id}`,
            scientificName: sp.scientificName,
            zhName: sp.enName,
            enName: sp.sizeCm || '',
            official: buildCollinsBirdOfficialRecord(sp),
            inat: inatMatch,
            hasPhoto: Boolean(inatMatch?.photoUrl),
            hkObsCount: inatMatch?.hkObsCount ?? 0,
            isInatOnly: false,
            isCnAtlasStudy: true,
            matchedSpatioTemporal: Boolean(inatMatch),
          });
        }
      }
      if (twButterfliesBundle && isInsideLepidoptera) {
        for (const sp of twButterfliesBundle.species) {
          const matchesNode =
            selectedNode.rank === 'order' ||
            (selectedNode.rank === 'family' &&
              sp.family.toLowerCase() === targetNameLower) ||
            (selectedNode.rank === 'genus' &&
              sp.genus.toLowerCase() === targetNameLower);
          if (!matchesNode) continue;
          const bin = normalizeBinomialKey(sp.scientificName);
          if (officialBins.has(bin) || matchedInatBins.has(bin)) continue;
          officialBins.add(bin);
          const inatMatch = inatByBinomial.get(bin);
          merged.push({
            key: `twbutt:${sp.id}`,
            scientificName: sp.scientificName,
            zhName: sp.zhNameTw,
            enName: '',
            official: buildTwButterflyOfficialRecord(sp),
            inat: inatMatch,
            hasPhoto: Boolean(inatMatch?.photoUrl),
            hkObsCount: inatMatch?.hkObsCount ?? 0,
            isInatOnly: false,
            isCnAtlasStudy: true,
            matchedSpatioTemporal: Boolean(inatMatch),
          });
        }
      }
    }

    return merged;
  }, [
    selectedNode,
    isVisualGalleryActive,
    nodeOfficialSpecies,
    taxonGallery,
    activeRegion,
    hideNonHkStudy,
    cnSpidersIndex,
    cnDragonfliesIndex,
    cnBirdsIndex,
    collinsBirdsBundle,
    twButterfliesBundle,
    isInsideAraneae,
    isInsideOdonata,
    isInsideAves,
    isInsideLepidoptera,
  ]);

  const galleryStats = useMemo(() => {
    let official = 0;
    let inatAux = 0;
    let cnAtlas = 0;
    let withPhoto = 0;
    let noPhoto = 0;
    let matchedSt = 0;
    for (const c of unifiedGalleryCards) {
      if (c.isInatOnly) inatAux++;
      else if (c.isCnAtlasStudy) cnAtlas++;
      else official++;
      if (c.hasPhoto) withPhoto++;
      else noPhoto++;
      if (c.matchedSpatioTemporal) matchedSt++;
    }
    return {
      total: unifiedGalleryCards.length,
      official,
      inatAux,
      cnAtlas,
      withPhoto,
      noPhoto,
      matchedSt,
    };
  }, [unifiedGalleryCards]);

  const displayedGalleryCards = useMemo(() => {
    const filtered = unifiedGalleryCards.filter((c) => {
      if (galleryFilter === 'official') return !c.isInatOnly && !c.isCnAtlasStudy;
      if (galleryFilter === 'inat') return c.isInatOnly;
      if (galleryFilter === 'matched_st') return c.matchedSpatioTemporal;
      if (galleryFilter === 'with_photo') return c.hasPhoto;
      if (galleryFilter === 'no_photo') return !c.hasPhoto;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (gallerySort === 'phylo') {
        // Strict Tree of Life phylogenetic interleaving: official & "iNat" species sit side-by-side by Genus phylogeny!
        const genusA = (
          a.official?.genus || extractGenusName(a.scientificName)
        ).toLowerCase();
        const genusB = (
          b.official?.genus || extractGenusName(b.scientificName)
        ).toLowerCase();
        const gOrdA =
          phyloMaps?.genusOrderByName.get(genusA) ?? Number.MAX_SAFE_INTEGER;
        const gOrdB =
          phyloMaps?.genusOrderByName.get(genusB) ?? Number.MAX_SAFE_INTEGER;
        if (gOrdA !== gOrdB) return gOrdA - gOrdB;

        // If neither genus exists in the official HK tree, group by genus name alphabetically
        if (gOrdA === Number.MAX_SAFE_INTEGER && genusA !== genusB) {
          return genusA.localeCompare(genusB);
        }

        // Within the same genus: official species first in phylogenetic order, followed seamlessly by sister "iNat" species
        if (a.isInatOnly !== b.isInatOnly) {
          return a.isInatOnly ? 1 : -1;
        }
        if (a.official && b.official && phyloMaps) {
          const spOrdA =
            phyloMaps.speciesOrderById.get(a.official.id) ??
            Number.MAX_SAFE_INTEGER;
          const spOrdB =
            phyloMaps.speciesOrderById.get(b.official.id) ??
            Number.MAX_SAFE_INTEGER;
          if (spOrdA !== spOrdB) return spOrdA - spOrdB;
        }
        return a.scientificName.localeCompare(b.scientificName);
      }

      // Non-phylogenetic sort modes: official HK catalog first, then "iNat" tagged records
      if (a.isInatOnly !== b.isInatOnly) {
        return a.isInatOnly ? 1 : -1;
      }
      if (gallerySort === 'photo_first') {
        if (a.hasPhoto !== b.hasPhoto) return a.hasPhoto ? -1 : 1;
        if (b.hkObsCount !== a.hkObsCount) return b.hkObsCount - a.hkObsCount;
        return a.scientificName.localeCompare(b.scientificName);
      }
      if (gallerySort === 'obs_desc') {
        if (b.hkObsCount !== a.hkObsCount) return b.hkObsCount - a.hkObsCount;
        return a.scientificName.localeCompare(b.scientificName);
      }
      return a.scientificName.localeCompare(b.scientificName);
    });
  }, [unifiedGalleryCards, galleryFilter, gallerySort, phyloMaps]);

  function toggleSidebarExpand(key: string) {
    setExpandedSidebarKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function renderSidebarNode(nodeKey: string, depth: number) {
    if (!treeIndex) return null;
    const node = treeIndex.byKey[nodeKey];
    if (!node) return null;
    if (hideNonHkStudy && node.isStudyReferenceOnly) return null;
    const isSelected = selectedKey === node.key;
    const isExpanded = expandedSidebarKeys.has(node.key);
    const hasKids = node.childrenKeys.length > 0;
    const hasNote = Boolean(taxonNotesMap[node.key]);

    return (
      <div key={node.key}>
        <div
          className={`flex items-center gap-1 rounded-lg py-1 pr-2 text-xs transition-colors ${
            isSelected
              ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]'
          }`}
          style={{ paddingLeft: `${depth * 12 + 4}px` }}
        >
          {hasKids ? (
            <button
              type="button"
              onClick={() => toggleSidebarExpand(node.key)}
              aria-label={`展開或收合 ${node.zhName || node.scientificName}`}
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-black/5"
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
          ) : (
            <span className="inline-block w-4 shrink-0" />
          )}
          <button
            type="button"
            onClick={() => selectTreeNode(node.key)}
            className="flex min-w-0 flex-1 items-center justify-between gap-1 text-left"
          >
            <span className="truncate">
              {node.zhName || node.scientificName}
              {node.zhName && (
                <span className="ml-1 font-mono-sci text-[10px] italic opacity-70">
                  {node.scientificName}
                </span>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {hasNote && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-amber-500"
                  title="已記錄個人分類筆記"
                />
              )}
              <span className="font-mono-sci text-[10px] opacity-70">
                {node.speciesCount.toLocaleString()}
              </span>
            </span>
          </button>
        </div>

        {hasKids && isExpanded && (
          <div>
            {(expandedFullSidebarKeys.has(node.key)
              ? node.childrenKeys
              : node.childrenKeys.slice(0, 80)
            ).map((ck) => renderSidebarNode(ck, depth + 1))}
            {node.childrenKeys.length > 80 &&
              !expandedFullSidebarKeys.has(node.key) && (
                <button
                  type="button"
                  onClick={() =>
                    setExpandedFullSidebarKeys((prev) => {
                      const next = new Set(prev);
                      next.add(node.key);
                      return next;
                    })
                  }
                  className="py-1 text-left text-[10px] font-semibold text-[var(--accent-primary)] hover:underline"
                  style={{ paddingLeft: `${(depth + 1) * 12 + 20}px` }}
                >
                  ＋ 展開全部 {node.childrenKeys.length.toLocaleString()} 個子類群（尚有{' '}
                  {(node.childrenKeys.length - 80).toLocaleString()} 項）
                </button>
              )}
          </div>
        )}
      </div>
    );
  }

  const totalPersonalNotes = Object.keys(taxonNotesMap).length;
  const isOrderOrFamily =
    selectedNode?.rank === 'class' ||
    selectedNode?.rank === 'order' ||
    selectedNode?.rank === 'family';

  return (
    <div className="min-w-0 max-w-full space-y-3 pb-[calc(2.5rem+env(safe-area-inset-bottom))] sm:space-y-4">
      {/* Header + Cross-Rank Taxon Jump Search + Backup Controls (flex-col on mobile prevents narrow title squeeze!) */}
      <section className="min-w-0 max-w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-xs sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 sm:flex-1">
            <h2 className="flex items-center gap-1.5 font-serif-editorial text-base font-bold text-[var(--text-primary)] sm:text-lg">
              <GitFork className="h-4 w-4 shrink-0 text-[var(--accent-primary)] sm:h-5 sm:w-5" />
              <span className="min-w-0 break-words">
                {activeRegion === 'HK'
                  ? '香港生命樹（Tree of Life）與香港圖鑑'
                  : `${regionMeta.flag} ${regionMeta.zhName}生命樹（Tree of Life）與當地圖鑑`}
              </span>
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
              {activeRegion === 'HK' ? (
                <>
                  以香港官方名錄（AFCD ＋ HKBIH ＋ eBird 共{' '}
                  {treeIndex ? treeIndex.totalSpecies.toLocaleString() : '…'} 種 ·{' '}
                  {treeIndex ? treeIndex.totalGenera.toLocaleString() : '…'} 屬）為主幹，iNaturalist 觀察作實拍圖片與紀錄輔助補償；自動記憶你目前瀏覽層級
                </>
              ) : (
                <>
                  目前探索地區：<strong>{regionMeta.zhName}（{regionMeta.enName}）</strong> · 已收錄{' '}
                  {treeIndex ? treeIndex.totalSpecies.toLocaleString() : '…'} 種 ·{' '}
                  {treeIndex ? treeIndex.totalGenera.toLocaleString() : '…'} 屬（按生命樹親緣排序，即時對應當地 iNaturalist／GBIF 數據）
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:shrink-0">
            {onSaveCustomRegionBatch && (
              <button
                type="button"
                onClick={() => setShowGbifImporter((v) => !v)}
                aria-expanded={showGbifImporter}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-semibold transition-colors ${
                  showGbifImporter
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : 'border-teal-500/40 bg-teal-500/10 text-teal-800 hover:bg-teal-500/20 dark:text-teal-300'
                }`}
              >
                <Globe2 className="h-3 w-3" /> GBIF 導入國家類群
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotesManagerOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/45 bg-amber-500/12 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
              title="快速搜尋分類筆記、一次導出或勾選分次整合"
            >
              <NotebookPen className="h-3 w-3" /> 分類筆記庫 ({totalPersonalNotes})
            </button>
            <button
              type="button"
              onClick={() => {
                const stamp = new Date().toISOString().slice(0, 10);
                triggerFileDownload(
                  `hk-bioatlas-tree-notes-${stamp}.json`,
                  serializeTaxonNotesToJson(taxonNotesMap),
                  'application/json;charset=utf-8'
                );
                setBackupNotice('已匯出生命樹分類筆記與檢索表 JSON 備份。');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            >
              <Download className="h-3 w-3" /> JSON
            </button>
            <button
              type="button"
              onClick={() => {
                const stamp = new Date().toISOString().slice(0, 10);
                triggerFileDownload(
                  `hk-bioatlas-tree-notes-${stamp}.md`,
                  serializeTaxonNotesToMarkdown(taxonNotesMap),
                  'text/markdown;charset=utf-8'
                );
                setBackupNotice('已匯出生命樹分類筆記 Markdown 文件。');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            >
              <Download className="h-3 w-3" /> MD
            </button>
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            >
              <Upload className="h-3 w-3" /> 匯入
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportBackup}
            />
          </div>
        </div>

        {backupNotice && (
          <p className="mt-2 rounded-lg bg-[var(--accent-soft)] px-3 py-1.5 text-xs text-[var(--accent-primary)]">
            {backupNotice}
          </p>
        )}

        {/* Collapsible GBIF Country + Class/Order/Family/Genus Tree-of-Life Importer */}
        {showGbifImporter && onSaveCustomRegionBatch && (
          <div
            aria-label="從 GBIF 導入其他國家類群生命樹"
            className="mt-3 rounded-xl border border-teal-500/35 bg-teal-500/6 p-3 space-y-2.5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 font-bold text-teal-900 dark:text-teal-200">
                <Globe2 className="h-4 w-4" /> 從 GBIF 導入指定國家與綱／目／科／屬生命樹
              </h3>
              <span className="text-[10px] text-[var(--text-muted)]">
                資料來源：公開 GBIF Backbone ＋ Occurrence Facets（存於本機瀏覽器）
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <label className="space-y-1">
                <span className="block text-[10px] font-semibold text-[var(--text-secondary)]">
                  目標國家（ISO 2碼）
                </span>
                <div className="flex gap-1">
                  <select
                    aria-label="選擇常用國家"
                    value={
                      PRESET_COUNTRY_CATALOG.some(
                        (c) => c.code === gbifCountryInput.toUpperCase()
                      )
                        ? gbifCountryInput.toUpperCase()
                        : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) setGbifCountryInput(e.target.value);
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs"
                  >
                    <option value="">自訂代碼…</option>
                    {PRESET_COUNTRY_CATALOG.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.zhName} ({c.code})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    maxLength={2}
                    aria-label="國家 ISO 代碼"
                    value={gbifCountryInput}
                    onChange={(e) =>
                      setGbifCountryInput(e.target.value.toUpperCase())
                    }
                    className="w-12 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-1 text-center font-mono-sci text-xs uppercase"
                  />
                </div>
              </label>

              <label className="space-y-1">
                <span className="block text-[10px] font-semibold text-[var(--text-secondary)]">
                  分類群拉丁名（綱／目／科／屬）
                </span>
                <input
                  type="text"
                  aria-label="GBIF 分類拉丁名"
                  value={gbifTaxonInput}
                  onChange={(e) => setGbifTaxonInput(e.target.value)}
                  placeholder="例如 Odonata、Papilionidae、Aves"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 font-mono-sci text-xs"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[10px] font-semibold text-[var(--text-secondary)]">
                  階層（可選）
                </span>
                <select
                  aria-label="GBIF 分類階層"
                  value={gbifRankInput}
                  onChange={(e) =>
                    setGbifRankInput(
                      e.target.value as '' | 'CLASS' | 'ORDER' | 'FAMILY' | 'GENUS'
                    )
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs"
                >
                  <option value="">自動判定</option>
                  <option value="CLASS">綱 Class</option>
                  <option value="ORDER">目 Order</option>
                  <option value="FAMILY">科 Family</option>
                  <option value="GENUS">屬 Genus</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[10px] font-semibold text-[var(--text-secondary)]">
                  單次上限
                </span>
                <div className="flex gap-1.5">
                  <select
                    aria-label="GBIF 導入物種上限"
                    value={gbifMaxSpecies}
                    onChange={(e) => setGbifMaxSpecies(Number(e.target.value))}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs"
                  >
                    <option value={100}>100 種</option>
                    <option value={200}>200 種</option>
                    <option value={400}>400 種</option>
                  </select>
                  <button
                    type="button"
                    disabled={gbifImporting}
                    onClick={() => void handleRunGbifImport()}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    {gbifImporting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    導入
                  </button>
                </div>
              </label>
            </div>

            {/* Quick Clade Chips */}
            <div className="flex flex-wrap items-center gap-1 text-[10px]">
              <span className="text-[var(--text-muted)]">常用類群：</span>
              {(
                [
                  { label: '蜻蛉目 Odonata', name: 'Odonata', rank: 'ORDER' },
                  { label: '鳳蝶科 Papilionidae', name: 'Papilionidae', rank: 'FAMILY' },
                  { label: '鱗翅目 Lepidoptera', name: 'Lepidoptera', rank: 'ORDER' },
                  { label: '鳥綱 Aves', name: 'Aves', rank: 'CLASS' },
                  { label: '兩棲綱 Amphibia', name: 'Amphibia', rank: 'CLASS' },
                ] as const
              ).map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => {
                    setGbifTaxonInput(c.name);
                    setGbifRankInput(c.rank);
                  }}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-secondary)] hover:border-teal-500"
                >
                  {c.label}
                </button>
              ))}
            </div>

            {gbifProgress && (
              <p className="rounded-lg bg-teal-500/12 px-2.5 py-1.5 text-[11px] font-medium text-teal-900 dark:text-teal-200">
                {gbifProgress}
              </p>
            )}
            {gbifImportError && (
              <p className="rounded-lg bg-[var(--danger-soft)] px-2.5 py-1.5 text-[11px] text-[var(--danger)]">
                {gbifImportError}
              </p>
            )}

            {customRegionBatches.length > 0 && (
              <div className="space-y-1 border-t border-teal-500/20 pt-2">
                <p className="text-[10px] font-semibold text-[var(--text-secondary)]">
                  已導入之 GBIF 國家類群（{customRegionBatches.length} 批）：
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {customRegionBatches.map((b) => (
                    <div
                      key={b.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px]"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectRegion?.(b.countryCode)}
                        className="font-semibold text-[var(--accent-primary)] hover:underline"
                      >
                        {b.countryZh} ({b.countryCode}) · {b.taxonQuery} (
                        {b.species.length} 種)
                      </button>
                      {onDeleteCustomRegionBatch && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomRegionBatch(b.id)}
                          aria-label={`移除 ${b.countryZh} ${b.taxonQuery} 導入批次`}
                          className="text-[var(--text-muted)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Cross-rank Search Bar */}
        <div className="relative mt-3 min-w-0">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
          <input
            type="search"
            value={jumpQuery}
            onChange={(e) => setJumpQuery(e.target.value)}
            placeholder="快速跳轉任何界／門／綱／目／科／屬（例：節肢動物、蜻科、Papilio）…"
            aria-label="搜尋生命樹分類節點"
            className="w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />

          {(jumpSearchResults.length > 0 || jumpCnSpeciesResults.length > 0) && (
            <div className="absolute left-0 right-0 top-9 z-30 max-h-72 overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1.5 shadow-xl">
              {jumpSearchResults.map((node) => (
                <button
                  key={node.key}
                  type="button"
                  onClick={() => {
                    selectTreeNode(node.key);
                    setJumpQuery('');
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--accent-soft)]"
                >
                  <div className="min-w-0 flex items-center gap-1.5">
                    <span className="shrink-0 rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                      {TREE_RANK_META[node.rank].zh}
                    </span>
                    <span className="truncate font-semibold text-[var(--text-primary)]">
                      {node.zhName || node.scientificName}
                    </span>
                    {node.zhName && (
                      <span className="truncate font-mono-sci text-[11px] italic text-[var(--text-muted)]">
                        {node.scientificName}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 font-mono-sci text-[10px] text-[var(--text-muted)]">
                    {node.isStudyReferenceOnly
                      ? node.studySourceTag || '學習專著'
                      : `${node.speciesCount.toLocaleString()} 種`}
                  </span>
                </button>
              ))}
              {jumpCnSpeciesResults.length > 0 && (
                <div className="mt-1 border-t border-[var(--border-subtle)] pt-1">
                  <p className="px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                    《中國蜘蛛／蜻蜓大圖鑑》直達物種詳情
                  </p>
                  {jumpCnSpeciesResults.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        onSelectOfficialSpecies(sp);
                        setJumpQuery('');
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-violet-500/12"
                    >
                      <div className="min-w-0 flex items-center gap-1.5">
                        <span className="shrink-0 rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-800 dark:text-violet-300">
                          中國大圖鑑
                        </span>
                        <span className="truncate font-semibold text-[var(--text-primary)]">
                          {sp.zhName}
                        </span>
                        <span className="truncate font-mono-sci text-[11px] italic text-[var(--text-muted)]">
                          {sp.scientificName}
                        </span>
                      </div>
                      <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                        {sp.familyZh}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Interactive Breadcrumb Trail (strictly self-scrolling, never widens parent) */}
        <nav
          aria-label="生命樹分類路徑麵包屑"
          className="mt-2.5 flex w-full max-w-full flex-nowrap items-center gap-1 overflow-x-auto pb-0.5 text-xs"
        >
          <button
            type="button"
            onClick={() => selectTreeNode(null)}
            className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 font-semibold transition-colors ${
              selectedKey === null
                ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
            }`}
          >
            生命樹總覽 (4 界)
          </button>

          {breadcrumbNodes.map((b) => {
            const isCurrent = b.key === selectedKey;
            return (
              <div key={b.key} className="flex shrink-0 items-center gap-1">
                <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <button
                  type="button"
                  onClick={() => selectTreeNode(b.key)}
                  className={`whitespace-nowrap rounded-full px-2.5 py-1 font-medium transition-colors ${
                    isCurrent
                      ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                  }`}
                >
                  <span className="mr-1 text-[10px] opacity-80">
                    {TREE_RANK_META[b.rank].zh}
                  </span>
                  {b.zhName || b.scientificName}
                </button>
              </div>
            );
          })}
        </nav>
      </section>

      {loadingTree && (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-12 text-sm text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
          正在建構全港多界生命樹…
        </div>
      )}

      {treeError && (
        <div className="rounded-xl border border-red-500/40 bg-[var(--danger-soft)] p-4 text-xs text-[var(--danger)]">
          {treeError}
        </div>
      )}

      {/* Desktop Split Layout: Collapsible Outline Tree (Left) + Node Detail & Children/Visual Gallery (Right) */}
      {!loadingTree && treeIndex && (
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Desktop Collapsible Tree Outline */}
          <aside
            aria-label="生命樹階層大綱"
            className="hidden min-w-0 lg:col-span-4 lg:flex lg:max-h-[75dvh] lg:flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-xs"
          >
            <div className="mb-2 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                分類階層大綱
              </span>
              <span className="font-mono-sci text-[10px] text-[var(--text-muted)]">
                {treeIndex.totalNodes.toLocaleString()} 節點
              </span>
            </div>
            <div className="flex-1 overflow-y-auto pr-1">
              {treeIndex.rootKeys.map((rk) => renderSidebarNode(rk, 0))}
            </div>
          </aside>

          {/* Main Stage (strictly min-w-0 so CSS Grid NEVER overflows mobile viewport!) */}
          <div className="min-w-0 space-y-3 lg:col-span-8">
            {/* Selected Node Header + Authoritative Summary + Personal Notes + Dichotomous Key */}
            {selectedNode && (
              <section
                aria-label={`${selectedNode.zhName || selectedNode.scientificName} 分類詳情`}
                className="min-w-0 max-w-full space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-xs sm:p-4"
              >
                <div className="flex flex-col gap-2 border-b border-[var(--border-subtle)] pb-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 sm:flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-primary)]">
                        {TREE_RANK_META[selectedNode.rank].zh} ·{' '}
                        {TREE_RANK_META[selectedNode.rank].en}
                      </span>
                      <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 font-mono-sci text-[10px] text-[var(--text-secondary)]">
                        {selectedNode.isStudyReferenceOnly
                          ? `${selectedNode.studySourceTag || '學習專著'}（香港官方名錄暫無紀錄${
                              selectedNode.cnStudySpeciesCount
                                ? ` · 中國大圖鑑收錄 ${selectedNode.cnStudySpeciesCount} 種`
                                : ''
                            }）`
                          : `${regionMeta.zhName}收錄 ${selectedNode.speciesCount.toLocaleString()} 種${
                              selectedNode.rank !== 'genus'
                                ? ` · ${selectedNode.genusCount.toLocaleString()} 屬`
                                : ''
                            }${
                              selectedNode.cnStudySpeciesCount
                                ? ` · 中國大圖鑑 ${selectedNode.cnStudySpeciesCount} 種`
                                : ''
                            }`}
                      </span>
                    </div>
                    <h3 className="mt-1.5 break-words font-serif-editorial text-xl font-bold text-[var(--text-primary)]">
                      {selectedNode.zhName || selectedNode.scientificName}
                    </h3>
                    <p className="break-words font-mono-sci text-xs italic text-[var(--text-secondary)]">
                      {selectedNode.scientificName}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {isOrderOrFamily && (
                      <button
                        type="button"
                        onClick={() => setTaxonVisualMode((v) => !v)}
                        aria-pressed={taxonVisualMode}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          taxonVisualMode
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                            : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300'
                        }`}
                      >
                        {taxonVisualMode ? (
                          <>
                            <List className="h-3.5 w-3.5" /> 切回子類群清單
                          </>
                        ) : (
                          <>
                            <LayoutGrid className="h-3.5 w-3.5" /> 切換成
                            {regionMeta.zhName}圖鑑（圖示）
                          </>
                        )}
                      </button>
                    )}
                    {onJumpToTaxonomy && selectedNode.rank !== 'kingdom' && (
                      <button
                        type="button"
                        onClick={() =>
                          onJumpToTaxonomy(buildJumpToGuidePayload(selectedNode))
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-white dark:hover:text-[#0c1210]"
                      >
                        喺名錄檢視 <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={openNoteEditor}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      {currentPersonalNote ? '編輯筆記' : '新增分類筆記'}
                    </button>
                  </div>
                </div>

                {/* 1. Authoritative Wikipedia Summary Card */}
                <div
                  aria-label="權威分類簡介"
                  className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                      <BookOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      權威分類參考簡介
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {wikiSummary && (
                        <a
                          href={wikiSummary.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-primary)] hover:underline"
                        >
                          {wikiSummary.sourceLabel}{' '}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      <a
                        href={`https://www.inaturalist.org/observations?place_id=${regionMeta.inatPlaceId}&q=${encodeURIComponent(selectedNode.scientificName)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent-primary)]"
                      >
                        iNat {regionMeta.zhName} <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>

                  {loadingWiki ? (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> 正在向維基百科查詢權威分類說明…
                    </p>
                  ) : wikiSummary ? (
                    <div className="mt-2 flex flex-col gap-2.5 sm:flex-row">
                      {wikiSummary.thumbnailUrl && (
                        <img
                          src={wikiSummary.thumbnailUrl}
                          alt={wikiSummary.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-24 w-24 shrink-0 rounded-lg object-cover bg-[var(--bg-muted)]"
                        />
                      )}
                      <p className="min-w-0 break-words leading-relaxed text-[var(--text-secondary)]">
                        {wikiSummary.extract}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-1.5 break-words text-[var(--text-muted)]">
                      維基百科暫未收錄「{selectedNode.scientificName}」嘅獨立摘要條目；你可點擊右上角「新增分類筆記」自行記錄權威文獻特徵與分類重點。
                    </p>
                  )}
                </div>

                {/* 1b. World Spider Families Authoritative Study Card (Jocqué & Dippenaar-Schoeman 2007) */}
                {currentSpiderFamilyProfile && (
                  <div
                    aria-label="世界蜘蛛科權威學習檔案"
                    className="min-w-0 rounded-lg border border-violet-500/30 bg-violet-500/5 p-3 text-xs space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-violet-600/15 px-1.5 py-0.5 text-[10px] font-bold text-violet-800 dark:text-violet-300">
                            《Spider Families of the World》(2007)
                          </span>
                          <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono-sci text-[10px] text-[var(--text-secondary)]">
                            {currentSpiderFamilyProfile.clade}
                          </span>
                          <span className="font-mono-sci text-[10px] text-[var(--text-muted)]">
                            p.{currentSpiderFamilyProfile.bookPage}
                          </span>
                        </div>
                        <p className="mt-1 font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                          {currentSpiderFamilyProfile.zhName}{' '}
                          <span className="font-mono-sci text-xs font-normal text-[var(--text-secondary)]">
                            {currentSpiderFamilyProfile.family}{' '}
                            {currentSpiderFamilyProfile.authorYear}
                          </span>
                        </p>
                        {(currentSpiderFamilyProfile.enName ||
                          currentSpiderFamilyProfile.typeGenus) && (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {currentSpiderFamilyProfile.enName
                              ? `英文俗名：${currentSpiderFamilyProfile.enName}`
                              : ''}
                            {currentSpiderFamilyProfile.typeGenus
                              ? `${currentSpiderFamilyProfile.enName ? ' · ' : ''}模式屬：${currentSpiderFamilyProfile.typeGenus}`
                              : ''}
                          </p>
                        )}
                      </div>
                      {currentSpiderFamilyProfile.hasPlate && (
                        <button
                          type="button"
                          onClick={handleToggleSpiderFamilyPlate}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-violet-500/40 bg-violet-500/12 px-2.5 py-1 text-[11px] font-semibold text-violet-800 hover:bg-violet-500/20 dark:text-violet-200"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          {showSpiderFamilyPlate
                            ? '收合科學線描圖版'
                            : `檢視科學線描圖版 (p.${currentSpiderFamilyProfile.bookPage + 1})`}
                        </button>
                      )}
                    </div>

                    {showSpiderFamilyPlate && (
                      <div className="rounded-lg border border-violet-500/25 bg-[var(--bg-surface)] p-2">
                        {loadingSpiderPlates ? (
                          <p className="flex items-center gap-1.5 py-4 text-[11px] text-[var(--text-muted)]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            正在解密載入世界蜘蛛科科學線描圖版…
                          </p>
                        ) : spiderPlatesBySlug?.[
                            currentSpiderFamilyProfile.family.toLowerCase()
                          ] ? (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomedSpiderImage({
                                title: `${currentSpiderFamilyProfile.zhName} ${currentSpiderFamilyProfile.family} 科學線描圖版`,
                                subtitle: `Jocqué & Dippenaar-Schoeman (2007), p.${currentSpiderFamilyProfile.bookPage + 1}`,
                                dataUri:
                                  spiderPlatesBySlug[
                                    currentSpiderFamilyProfile.family.toLowerCase()
                                  ],
                              })
                            }
                            className="block w-full text-left"
                          >
                            <img
                              src={
                                spiderPlatesBySlug[
                                  currentSpiderFamilyProfile.family.toLowerCase()
                                ]
                              }
                              alt={`${currentSpiderFamilyProfile.family} scientific plate`}
                              loading="lazy"
                              className="mx-auto max-h-72 rounded bg-white object-contain"
                            />
                            <p className="mt-1 text-center text-[10px] text-violet-700 dark:text-violet-300">
                              點擊放大檢視完整科學線描圖版（Jocqué &amp; Dippenaar-Schoeman 2007）
                            </p>
                          </button>
                        ) : (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            暫未載入此科圖版。
                          </p>
                        )}
                      </div>
                    )}

                    {currentSpiderFamilyProfile.diagnosticCharacters && (
                      <div className="rounded-md bg-[var(--bg-surface)] p-2.5">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-violet-700 dark:text-violet-300">
                          鑑別特徵（Diagnostic characters）
                        </p>
                        <p className="mt-0.5 leading-relaxed text-[var(--text-primary)]">
                          {currentSpiderFamilyProfile.diagnosticCharacters}
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {currentSpiderFamilyProfile.distribution && (
                        <div className="rounded-md bg-[var(--bg-surface)] p-2">
                          <p className="text-[10px] font-bold text-[var(--text-muted)]">
                            全球分佈（Distribution）
                          </p>
                          <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                            {currentSpiderFamilyProfile.distribution}
                          </p>
                        </div>
                      )}
                      {currentSpiderFamilyProfile.lifestyle && (
                        <div className="rounded-md bg-[var(--bg-surface)] p-2">
                          <p className="text-[10px] font-bold text-[var(--text-muted)]">
                            生態習性與結網（Lifestyle）
                          </p>
                          <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                            {currentSpiderFamilyProfile.lifestyle}
                          </p>
                        </div>
                      )}
                    </div>

                    {currentSpiderFamilyProfile.descriptiveSections.length >
                      0 && (
                      <details className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                        <summary className="cursor-pointer font-semibold text-violet-800 dark:text-violet-300">
                          完整形態描述（Body size / Eyes / Legs / Genitalia 等{' '}
                          {
                            currentSpiderFamilyProfile.descriptiveSections
                              .length
                          }{' '}
                          項）
                        </summary>
                        <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                          {currentSpiderFamilyProfile.descriptiveSections.map(
                            (sec, idx) => (
                              <li key={idx}>
                                <strong className="text-[var(--text-primary)]">
                                  {sec.part}：
                                </strong>
                                {sec.detail}
                              </li>
                            )
                          )}
                        </ul>
                      </details>
                    )}

                    <p className="text-[10px] text-[var(--text-muted)]">
                      出處：R. Jocqué &amp; A.S. Dippenaar-Schoeman (2007),{' '}
                      <em>Spider Families of the World</em>, Royal Museum for
                      Central Africa, p.{currentSpiderFamilyProfile.bookPage}。
                    </p>
                  </div>
                )}

                {/* 1c. Chinese Spiders Atlas Family Card (Zhang Zhisheng & Wang Luyu, 71 families) */}
                {currentCnSpiderFamily && (
                  <div
                    aria-label="中國蜘蛛生態大圖鑑科級檔案"
                    className="min-w-0 rounded-lg border border-fuchsia-500/30 bg-fuchsia-500/5 p-3 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="rounded bg-fuchsia-600/15 px-1.5 py-0.5 text-[10px] font-bold text-fuchsia-800 dark:text-fuchsia-300">
                          《中國蜘蛛生態大圖鑑》中文科級特徵（P.
                          {currentCnSpiderFamily.bookPage} · 收錄{' '}
                          {currentCnSpiderFamily.speciesCount} 種）
                        </span>
                        <p className="mt-1 font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                          {currentCnSpiderFamily.zhName}{' '}
                          <span className="font-mono-sci text-xs font-normal text-[var(--text-secondary)]">
                            {currentCnSpiderFamily.family}
                          </span>
                        </p>
                      </div>
                      {currentCnSpiderFamily.hasPlate && (
                        <button
                          type="button"
                          onClick={handleToggleCnSpiderPlate}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-fuchsia-500/40 bg-fuchsia-500/12 px-2.5 py-1 text-[11px] font-semibold text-fuchsia-800 hover:bg-fuchsia-500/20 dark:text-fuchsia-200"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          {showCnSpiderPlate
                            ? '收合顯微鑑定圖版'
                            : '檢視科級顯微鑑定圖版'}
                        </button>
                      )}
                    </div>
                    {showCnSpiderPlate && (
                      <div className="rounded-lg border border-fuchsia-500/25 bg-[var(--bg-surface)] p-2">
                        {loadingCnSpiderPlate ? (
                          <p className="flex items-center gap-1.5 py-3 text-[11px] text-[var(--text-muted)]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            正在解密載入本科顯微鑑定圖版…
                          </p>
                        ) : cnSpidersPlatesByFamily?.[
                            currentCnSpiderFamily.family.toLowerCase()
                          ] ? (
                          <button
                            type="button"
                            onClick={() => {
                              const plt =
                                cnSpidersPlatesByFamily[
                                  currentCnSpiderFamily.family.toLowerCase()
                                ];
                              setZoomedSpiderImage({
                                title: plt.titleZh,
                                subtitle: plt.subtitleZh,
                                dataUri: plt.dataUri,
                              });
                            }}
                            className="block w-full text-left"
                          >
                            <img
                              src={
                                cnSpidersPlatesByFamily[
                                  currentCnSpiderFamily.family.toLowerCase()
                                ].dataUri
                              }
                              alt={`${currentCnSpiderFamily.zhName} 顯微鑑定圖版`}
                              loading="lazy"
                              className="mx-auto max-h-72 rounded bg-white object-contain"
                            />
                            <p className="mt-1 text-center text-[10px] text-fuchsia-700 dark:text-fuchsia-300">
                              點擊放大檢視《中國蜘蛛生態大圖鑑》顯微鑑定圖版
                            </p>
                          </button>
                        ) : (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            本科暫無獨立顯微圖版頁。
                          </p>
                        )}
                      </div>
                    )}
                    {currentCnSpiderFamily.descriptionZh && (
                      <p className="leading-relaxed text-[var(--text-secondary)]">
                        {currentCnSpiderFamily.descriptionZh}
                      </p>
                    )}
                  </div>
                )}

                {/* 1d. Chinese Dragonflies Atlas Family / Genus Card (Zhang Haomiao, 23 families / 175 genera) */}
                {currentCnDragonflyTaxon && (
                  <div
                    aria-label="中國蜻蜓大圖鑑科屬檔案"
                    className="min-w-0 rounded-lg border border-sky-500/30 bg-sky-500/5 p-3 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded bg-sky-600/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-800 dark:text-sky-300">
                        《中國蜻蜓大圖鑑》
                        {currentCnDragonflyTaxon.rank === 'family' ? '科級' : '屬級'}
                        雙語檔案（第 {currentCnDragonflyTaxon.volume === 1 ? '上' : '下'}
                        冊 P.{currentCnDragonflyTaxon.bookPage}）
                      </span>
                      {currentCnDragonflyTaxon.authorYear && (
                        <span className="font-mono-sci text-[10px] text-[var(--text-muted)]">
                          {currentCnDragonflyTaxon.authorYear}
                        </span>
                      )}
                    </div>
                    {currentCnDragonflyTaxon.descriptionZh && (
                      <p className="leading-relaxed text-[var(--text-primary)]">
                        {currentCnDragonflyTaxon.descriptionZh}
                      </p>
                    )}
                    {currentCnDragonflyTaxon.descriptionEn && (
                      <details className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                        <summary className="cursor-pointer font-semibold text-sky-800 dark:text-sky-300">
                          展開英文原著描述（English Account）
                        </summary>
                        <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                          {currentCnDragonflyTaxon.descriptionEn}
                        </p>
                      </details>
                    )}
                  </div>
                )}

                {/* 1e. Chinese Butterflies Taxonomy Family / Genus Card (Zhou Yao, 12 traditional -> 6 modern families) */}
                {currentCnButterflyFamily && (
                  <div
                    aria-label="中國蝴蝶分類與鑑定科級檔案"
                    className="min-w-0 rounded-lg border border-rose-500/30 bg-rose-500/5 p-3 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="rounded bg-rose-600/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-800 dark:text-rose-300">
                          《中國蝴蝶分類與鑑定》（周堯）科級檔案（P.
                          {currentCnButterflyFamily.bookPage} · 收錄{' '}
                          {currentCnButterflyFamily.genusCount} 屬）
                        </span>
                        <p className="mt-1 font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                          {currentCnButterflyFamily.zhName}{' '}
                          <span className="font-mono-sci text-xs font-normal text-[var(--text-secondary)]">
                            {currentCnButterflyFamily.family}
                          </span>
                        </p>
                      </div>
                      {currentCnButterflyFamily.hasVenationPlate && (
                        <button
                          type="button"
                          onClick={handleToggleCnButterflyFamilyPlate}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/12 px-2.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-500/20 dark:text-rose-200"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          {showCnButterflyFamilyPlate
                            ? '收合翅脈線描圖版'
                            : '檢視科級代表翅脈圖'}
                        </button>
                      )}
                    </div>
                    {showCnButterflyFamilyPlate && (
                      <div className="rounded-lg border border-rose-500/25 bg-[var(--bg-surface)] p-2">
                        {loadingCnButterflyPlates ? (
                          <p className="flex items-center gap-1.5 py-3 text-[11px] text-[var(--text-muted)]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            正在解密載入本科代表翅脈線描圖版…
                          </p>
                        ) : cnButterflyPlatesByFamily?.[
                            currentCnButterflyFamily.family.toLowerCase()
                          ] ? (
                          <button
                            type="button"
                            onClick={() => {
                              const plt =
                                cnButterflyPlatesByFamily[
                                  currentCnButterflyFamily.family.toLowerCase()
                                ];
                              setZoomedSpiderImage({
                                title: plt.titleZh,
                                subtitle: plt.subtitleZh,
                                dataUri: plt.dataUri,
                              });
                            }}
                            className="block w-full text-left"
                          >
                            <img
                              src={
                                cnButterflyPlatesByFamily[
                                  currentCnButterflyFamily.family.toLowerCase()
                                ].dataUri
                              }
                              alt={`${currentCnButterflyFamily.zhName} 代表翅脈圖版`}
                              loading="lazy"
                              className="mx-auto max-h-72 rounded bg-white object-contain"
                            />
                            <p className="mt-1 text-center text-[10px] text-rose-700 dark:text-rose-300">
                              點擊放大檢視《中國蝴蝶分類與鑑定》代表翅脈線描圖版
                            </p>
                          </button>
                        ) : (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            本科暫無獨立翅脈圖版。
                          </p>
                        )}
                      </div>
                    )}
                    {currentCnButterflyFamily.descriptionZh && (
                      <p className="leading-relaxed text-[var(--text-secondary)]">
                        {currentCnButterflyFamily.descriptionZh}
                      </p>
                    )}
                  </div>
                )}

                {currentCnButterflyGenus && (
                  <div
                    aria-label="中國蝴蝶分類與鑑定屬級檔案"
                    className="min-w-0 rounded-lg border border-rose-500/30 bg-rose-500/5 p-3 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded bg-rose-600/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-800 dark:text-rose-300">
                        《中國蝴蝶分類與鑑定》（周堯）屬級形態檔案（P.
                        {currentCnButterflyGenus.bookPage}）
                      </span>
                      <span className="font-mono-sci text-[10px] text-[var(--text-muted)]">
                        原歸 {currentCnButterflyGenus.traditionalFamilyZh}
                        {currentCnButterflyGenus.traditionalFamily !==
                        currentCnButterflyGenus.modernFamily
                          ? ` → 現代併入 ${currentCnButterflyGenus.modernFamilyZh}`
                          : ''}
                      </span>
                    </div>
                    <p className="font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                      {currentCnButterflyGenus.zhName}{' '}
                      <span className="font-mono-sci text-xs font-normal italic text-[var(--text-secondary)]">
                        {currentCnButterflyGenus.genus}
                      </span>
                      {currentCnButterflyGenus.authorYear && (
                        <span className="ml-1.5 font-mono-sci text-[11px] font-normal text-[var(--text-muted)]">
                          {currentCnButterflyGenus.authorYear}
                        </span>
                      )}
                    </p>
                    {currentCnButterflyGenus.typeSpecies && (
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        <strong>模式種（Type species）：</strong>
                        <span className="font-mono-sci italic">
                          {currentCnButterflyGenus.typeSpecies}
                        </span>
                      </p>
                    )}
                    {currentCnButterflyGenus.diagnosisZh && (
                      <p className="leading-relaxed text-[var(--text-primary)]">
                        {currentCnButterflyGenus.diagnosisZh}
                      </p>
                    )}
                    {currentCnButterflyGenus.genitaliaZh && (
                      <div className="rounded-md bg-[var(--bg-surface)] p-2">
                        <p className="text-[10px] font-bold text-rose-700 dark:text-rose-300">
                          雄外生殖器特徵
                        </p>
                        <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                          {currentCnButterflyGenus.genitaliaZh}
                        </p>
                      </div>
                    )}
                    {currentCnButterflyGenus.hostPlantsZh && (
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        <strong>寄主植物：</strong>
                        {currentCnButterflyGenus.hostPlantsZh}
                      </p>
                    )}
                  </div>
                )}

                {/* 1f. Book #12 HK & South China Birds Family Descriptions (supports multi-section & 2001->modern mapping) */}
                {currentHkscBirdFamilies.length > 0 && (
                  <div
                    aria-label="中國香港及華南鳥類野外手冊科級記述"
                    className="min-w-0 rounded-lg border border-cyan-500/35 bg-cyan-500/5 p-3 text-xs space-y-2.5"
                  >
                    {currentHkscBirdFamilies.map((famProf, idx) => (
                      <div
                        key={`${famProf.zhName}-${famProf.bookPage}-${idx}`}
                        className={
                          idx > 0
                            ? 'border-t border-cyan-500/20 pt-2.5 space-y-1.5'
                            : 'space-y-1.5'
                        }
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded bg-cyan-600/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan-800 dark:text-cyan-300">
                                《中國香港及華南鳥類野外手冊》科級記述（P.{famProf.bookPage}）
                              </span>
                              {famProf.mappingNoteZh && (
                                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                                  {famProf.mappingNoteZh}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                              {famProf.zhName}{' '}
                              {famProf.enName && (
                                <span className="text-xs font-normal text-[var(--text-secondary)]">
                                  {famProf.enName}
                                </span>
                              )}{' '}
                              <span className="font-mono-sci text-xs font-normal italic text-[var(--text-muted)]">
                                {famProf.bookFamilyRaw}
                              </span>
                            </p>
                          </div>
                          {onJumpToLiterature && (
                            <button
                              type="button"
                              onClick={() =>
                                onJumpToLiterature({
                                  collectionId: 'hksc-birds',
                                  issueId: famProf.chapterId,
                                  page: famProf.bookPage,
                                  highlightTerm: famProf.zhName,
                                  speciesLabel: famProf.zhName,
                                })
                              }
                              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-semibold text-cyan-800 hover:bg-cyan-500/20 dark:text-cyan-300"
                            >
                              前往文獻 P.{famProf.bookPage}{' '}
                              <ArrowUpRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        <p className="leading-relaxed text-[var(--text-primary)]">
                          {famProf.descriptionZh}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* 1g. Book #13 China Birdwatching Handbook Order / Passerine Family Overview */}
                {currentCnBirdTaxonOverview && (
                  <div
                    aria-label="中國鳥類觀察手冊目科總論"
                    className="min-w-0 rounded-lg border border-blue-500/35 bg-blue-500/5 p-3 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="rounded bg-blue-600/15 px-1.5 py-0.5 text-[10px] font-bold text-blue-800 dark:text-blue-300">
                          《中國鳥類觀察手冊》
                          {currentCnBirdTaxonOverview.rank === 'order' ? '目級總論' : '科級總論'}
                          （P.{currentCnBirdTaxonOverview.bookPage}）
                        </span>
                        <p className="mt-1 font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                          {currentCnBirdTaxonOverview.zhName}{' '}
                          <span className="font-mono-sci text-xs font-normal text-[var(--text-secondary)]">
                            {currentCnBirdTaxonOverview.name}
                          </span>
                        </p>
                      </div>
                      {onJumpToLiterature && (
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToLiterature({
                              collectionId: 'cn-birds-2021',
                              issueId: currentCnBirdTaxonOverview.chapterId,
                              page: currentCnBirdTaxonOverview.bookPage,
                              highlightTerm: currentCnBirdTaxonOverview.name,
                              speciesLabel: currentCnBirdTaxonOverview.zhName,
                            })
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-500/40 bg-blue-500/10 px-2 py-0.5 text-[11px] font-semibold text-blue-800 hover:bg-blue-500/20 dark:text-blue-300"
                        >
                          前往文獻 P.{currentCnBirdTaxonOverview.bookPage}{' '}
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    {currentCnBirdTaxonOverview.descriptionZh && (
                      <p className="leading-relaxed text-[var(--text-primary)]">
                        {currentCnBirdTaxonOverview.descriptionZh}
                      </p>
                    )}
                    {currentCnBirdTaxonOverview.statsNoteZh && (
                      <p className="rounded-md bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-medium text-blue-800 dark:text-blue-300">
                        {currentCnBirdTaxonOverview.statsNoteZh}
                      </p>
                    )}
                  </div>
                )}

                {/* 1h. Book #11 Collins Birds of the World Family Overview */}
                {currentCollinsBirdFamily && (
                  <div
                    aria-label="Collins 世界鳥類科級檔案"
                    className="min-w-0 rounded-lg border border-indigo-500/35 bg-indigo-500/5 p-3 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="rounded bg-indigo-600/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800 dark:text-indigo-300">
                          《Collins Birds of the World》世界鳥科（全球收錄{' '}
                          {currentCollinsBirdFamily.speciesCount} 種
                          {currentCollinsBirdFamily.firstPlate
                            ? ` · Plate ${currentCollinsBirdFamily.firstPlate}`
                            : ''}
                          ）
                        </span>
                        <p className="mt-1 font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                          {currentCollinsBirdFamily.zhName}{' '}
                          <span className="text-xs font-normal text-[var(--text-secondary)]">
                            {currentCollinsBirdFamily.enName}
                          </span>{' '}
                          <span className="font-mono-sci text-xs font-normal italic text-[var(--text-muted)]">
                            {currentCollinsBirdFamily.family}
                          </span>
                        </p>
                      </div>
                      {onJumpToLiterature && currentCollinsBirdFamily.chapterId && (
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToLiterature({
                              collectionId: 'collins-birds',
                              issueId: currentCollinsBirdFamily.chapterId!,
                              page: currentCollinsBirdFamily.firstPdfPage,
                              highlightTerm: currentCollinsBirdFamily.family,
                              speciesLabel: currentCollinsBirdFamily.zhName,
                            })
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-indigo-500/40 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-500/20 dark:text-indigo-300"
                        >
                          前往文獻{' '}
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      點上方「切換成香港圖鑑（圖示）」即可於本科瀏覽全數{' '}
                      {currentCollinsBirdFamily.speciesCount} 種全球鳥類檔案與 iNaturalist 實拍圖（可隨時一鍵「只看香港」收埋非香港種）。
                    </p>
                  </div>
                )}

                {/* 1i. Books #20-25 Butterfly Fauna of Taiwan Family / Genus Card */}
                {currentTwButterflyTaxon && (
                  <div
                    aria-label="臺灣蝶類誌科屬檔案"
                    className="min-w-0 rounded-lg border border-pink-500/35 bg-pink-500/5 p-3 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="rounded bg-pink-600/15 px-1.5 py-0.5 text-[10px] font-bold text-pink-800 dark:text-pink-300">
                          《臺灣蝶類誌》第 {currentTwButterflyTaxon.volume} 卷
                          {currentTwButterflyTaxon.rank === 'family' ? '科級' : '屬級'}
                          雙語檔案（徐堉峰等 · P.{currentTwButterflyTaxon.bookPage}）
                        </span>
                        <p className="mt-1 font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                          {currentTwButterflyTaxon.zhName}{' '}
                          <span className="font-mono-sci text-xs font-normal italic text-[var(--text-secondary)]">
                            {currentTwButterflyTaxon.name}
                          </span>
                        </p>
                      </div>
                      {onJumpToLiterature && (
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToLiterature({
                              collectionId: 'tw-butterflies',
                              issueId: currentTwButterflyTaxon.chapterId,
                              page: currentTwButterflyTaxon.bookPage,
                              highlightTerm: currentTwButterflyTaxon.name,
                              speciesLabel: currentTwButterflyTaxon.zhName,
                            })
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-pink-500/40 bg-pink-500/10 px-2 py-0.5 text-[11px] font-semibold text-pink-800 hover:bg-pink-500/20 dark:text-pink-300"
                        >
                          前往文獻 P.{currentTwButterflyTaxon.bookPage}{' '}
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    {currentTwButterflyTaxon.typeSpecies && (
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        <strong>模式種：</strong>
                        <span className="font-mono-sci italic">
                          {currentTwButterflyTaxon.typeSpecies}
                        </span>
                      </p>
                    )}
                    {currentTwButterflyTaxon.descriptionZh && (
                      <p className="leading-relaxed text-[var(--text-primary)]">
                        {currentTwButterflyTaxon.descriptionZh}
                      </p>
                    )}
                    {currentTwButterflyTaxon.descriptionEn && (
                      <details className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                        <summary className="cursor-pointer font-semibold text-pink-800 dark:text-pink-300">
                          展開英文專業描述（English Taxon Account）
                        </summary>
                        <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                          {currentTwButterflyTaxon.descriptionEn}
                        </p>
                      </details>
                    )}
                  </div>
                )}

                {/* 2. Personal Taxon Notes Viewer / Editor */}
                {(currentPersonalNote || isEditingNote) && (
                  <div
                    aria-label="我的分類筆記與形態描述"
                    className="min-w-0 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-300">
                        <NotebookPen className="h-3.5 w-3.5" />
                        我的分類筆記與形態重點
                      </span>
                      {currentPersonalNote && !isEditingNote && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={openNoteEditor}
                            className="rounded border border-amber-500/35 px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-500/15 dark:text-amber-300"
                          >
                            編輯
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setTaxonNotesMap((prev) =>
                                deletePersonalTaxonNote(prev, selectedNode.key)
                              )
                            }
                            aria-label="刪除分類筆記"
                            className="rounded border border-red-500/30 p-1 text-[var(--danger)] hover:bg-red-500/10"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    {isEditingNote ? (
                      <form onSubmit={handleSavePersonalNote} className="space-y-2">
                        <div>
                          <label
                            htmlFor="taxon-note-summary"
                            className="mb-1 block font-semibold text-[var(--text-secondary)]"
                          >
                            分類總述／權威描述摘錄
                          </label>
                          <textarea
                            id="taxon-note-summary"
                            rows={3}
                            value={noteSummaryInput}
                            onChange={(e) => setNoteSummaryInput(e.target.value)}
                            placeholder="例如：節肢動物具分節附肢與外骨骼；或記錄本類群於香港嘅生態特徵…"
                            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="taxon-note-traits"
                            className="mb-1 block font-semibold text-[var(--text-secondary)]"
                          >
                            形態與辨識要點（每行一項）
                          </label>
                          <textarea
                            id="taxon-note-traits"
                            rows={3}
                            value={noteTraitsInput}
                            onChange={(e) => setNoteTraitsInput(e.target.value)}
                            placeholder={'例：前翅具明顯翅痣\n腹部具金屬光澤'}
                            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="taxon-note-refs"
                            className="mb-1 block font-semibold text-[var(--text-secondary)]"
                          >
                            資料出處／參考書目（選填）
                          </label>
                          <input
                            id="taxon-note-refs"
                            type="text"
                            value={noteRefsInput}
                            onChange={(e) => setNoteRefsInput(e.target.value)}
                            placeholder="例：AFCD《香港昆蟲名錄》／《中國動物志》"
                            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                          />
                        </div>
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setIsEditingNote(false)}
                            className="rounded-lg border border-[var(--border-subtle)] px-3 py-1 text-[var(--text-secondary)]"
                          >
                            取消
                          </button>
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-3 py-1 font-semibold text-white dark:text-[#0c1210]"
                          >
                            <Save className="h-3.5 w-3.5" /> 儲存分類筆記
                          </button>
                        </div>
                      </form>
                    ) : (
                      currentPersonalNote && (
                        <div className="space-y-2 break-words">
                          {currentPersonalNote.summary && (
                            <p className="whitespace-pre-wrap leading-relaxed text-[var(--text-primary)]">
                              {currentPersonalNote.summary}
                            </p>
                          )}
                          {currentPersonalNote.diagnosticTraits.length > 0 && (
                            <ul className="list-disc space-y-0.5 pl-4 text-[var(--text-secondary)]">
                              {currentPersonalNote.diagnosticTraits.map((t, i) => (
                                <li key={i}>{t}</li>
                              ))}
                            </ul>
                          )}
                          {currentPersonalNote.references && (
                            <p className="text-[11px] text-[var(--text-muted)]">
                              出處：{currentPersonalNote.references}
                            </p>
                          )}
                        </div>
                      )
                    )}
                  </div>
                )}

                {/* v2.25.0: World Bird Monographs (Winkler 2015, Elphick 2014, Beaman & Madge) for Aves Order/Family Nodes */}
                {(selectedWinklerOrder ||
                  selectedWinklerFamily ||
                  selectedElphickOrder ||
                  selectedElphickFamily ||
                  selectedBeamanMadgeFamily) && (
                  <div
                    aria-label="世界鳥類權威專著科目導讀"
                    className="min-w-0 space-y-2 text-xs"
                  >
                    {selectedWinklerOrder && (
                      <details className="rounded-lg border border-sky-500/35 bg-sky-500/6 p-3">
                        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 font-bold text-sky-900 dark:text-sky-200">
                          <span>
                            Bird Families of the World (Winkler 2015) · Order {selectedWinklerOrder.order}
                          </span>
                          <span className="text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                            展開導讀 ▾
                          </span>
                        </summary>
                        <div className="mt-2 space-y-1.5 border-t border-sky-500/20 pt-2 leading-relaxed text-[var(--text-secondary)]">
                          {selectedWinklerOrder.families.length > 0 && (
                            <p className="text-[11px]">
                              <strong className="text-[var(--text-primary)]">Families:</strong>{' '}
                              {selectedWinklerOrder.families.join(', ')}
                            </p>
                          )}
                          <p>{selectedWinklerOrder.summary}</p>
                        </div>
                      </details>
                    )}

                    {selectedWinklerFamily && (
                      <details className="rounded-lg border border-sky-500/35 bg-sky-500/6 p-3">
                        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 font-bold text-sky-900 dark:text-sky-200">
                          <span>
                            Bird Families of the World (Winkler 2015) · {selectedWinklerFamily.family}
                            {selectedWinklerFamily.enName ? ` (${selectedWinklerFamily.enName})` : ''} · P.{selectedWinklerFamily.bookPage}
                          </span>
                          <span className="text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                            展開導讀 ▾
                          </span>
                        </summary>
                        <div className="mt-2 space-y-2 border-t border-sky-500/20 pt-2 leading-relaxed text-[var(--text-secondary)]">
                          {onJumpToLiterature && (
                            <button
                              type="button"
                              onClick={() =>
                                onJumpToLiterature({
                                  collectionId: 'winkler-bird-families',
                                  issueId: selectedWinklerFamily.chapterId,
                                  page: selectedWinklerFamily.bookPage,
                                  highlightTerm: selectedWinklerFamily.family,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-500/20 dark:text-sky-300"
                            >
                              前往文獻 P.{selectedWinklerFamily.bookPage} <ArrowUpRight className="h-3 w-3" />
                            </button>
                          )}
                          {selectedWinklerFamily.relatedFamilies && (
                            <p><strong className="text-[var(--text-primary)]">Related Families:</strong> {selectedWinklerFamily.relatedFamilies}</p>
                          )}
                          {selectedWinklerFamily.similarBirds && (
                            <p><strong className="text-[var(--text-primary)]">Similar Birds:</strong> {selectedWinklerFamily.similarBirds}</p>
                          )}
                          {selectedWinklerFamily.description && (
                            <p><strong className="text-[var(--text-primary)]">Description:</strong> {selectedWinklerFamily.description}</p>
                          )}
                          {selectedWinklerFamily.habitat && (
                            <p><strong className="text-[var(--text-primary)]">Habitat:</strong> {selectedWinklerFamily.habitat}</p>
                          )}
                          {selectedWinklerFamily.food && (
                            <p><strong className="text-[var(--text-primary)]">Food:</strong> {selectedWinklerFamily.food}</p>
                          )}
                          {selectedWinklerFamily.breeding && (
                            <p><strong className="text-[var(--text-primary)]">Breeding:</strong> {selectedWinklerFamily.breeding}</p>
                          )}
                          {selectedWinklerFamily.conservation && (
                            <p><strong className="text-[var(--text-primary)]">Conservation:</strong> {selectedWinklerFamily.conservation}</p>
                          )}
                          {selectedWinklerFamily.relationships && (
                            <p><strong className="text-[var(--text-primary)]">Relationships:</strong> {selectedWinklerFamily.relationships}</p>
                          )}
                        </div>
                      </details>
                    )}

                    {(selectedElphickOrder || selectedElphickFamily) && (
                      <details className="rounded-lg border border-blue-500/35 bg-blue-500/6 p-3">
                        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 font-bold text-blue-900 dark:text-blue-200">
                          <span>
                            The Handbook of Bird Families (Elphick 2014) ·{' '}
                            {selectedElphickFamily
                              ? `${selectedElphickFamily.family} (P.${selectedElphickFamily.bookPage})`
                              : `${selectedElphickOrder!.order} (P.${selectedElphickOrder!.bookPage})`}
                          </span>
                          <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                            展開專述 ▾
                          </span>
                        </summary>
                        <div className="mt-2 space-y-2 border-t border-blue-500/20 pt-2 leading-relaxed text-[var(--text-secondary)]">
                          {onJumpToLiterature && (
                            <button
                              type="button"
                              onClick={() => {
                                const target = selectedElphickFamily ?? selectedElphickOrder!;
                                onJumpToLiterature({
                                  collectionId: 'elphick-bird-families',
                                  issueId: target.chapterId,
                                  page: target.bookPage,
                                  highlightTerm: selectedElphickFamily?.family || selectedElphickOrder?.order,
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-blue-500/40 bg-blue-500/10 px-2 py-0.5 text-[11px] font-semibold text-blue-800 hover:bg-blue-500/20 dark:text-blue-300"
                            >
                              前往文獻 P.{(selectedElphickFamily ?? selectedElphickOrder!).bookPage} <ArrowUpRight className="h-3 w-3" />
                            </button>
                          )}
                          <p>{(selectedElphickFamily ?? selectedElphickOrder!).summary}</p>
                        </div>
                      </details>
                    )}

                    {selectedBeamanMadgeFamily && (
                      <details className="rounded-lg border border-indigo-500/35 bg-indigo-500/6 p-3">
                        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 font-bold text-indigo-900 dark:text-indigo-200">
                          <span>
                            Handbook of Bird Identification (Beaman &amp; Madge) · {selectedBeamanMadgeFamily.family} 換羽與辨識總論
                          </span>
                          <span className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                            展開總論 ▾
                          </span>
                        </summary>
                        <div className="mt-2 space-y-2 border-t border-indigo-500/20 pt-2 leading-relaxed text-[var(--text-secondary)]">
                          {onJumpToLiterature && (
                            <button
                              type="button"
                              onClick={() =>
                                onJumpToLiterature({
                                  collectionId: 'beaman-madge-birds',
                                  issueId: selectedBeamanMadgeFamily.chapterId,
                                  page: 1,
                                  highlightTerm: selectedBeamanMadgeFamily.family,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-indigo-500/40 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-500/20 dark:text-indigo-300"
                            >
                              前往文獻 <ArrowUpRight className="h-3 w-3" />
                            </button>
                          )}
                          {selectedBeamanMadgeFamily.keyFeatures && (
                            <p className="rounded bg-indigo-500/10 px-2 py-1 font-medium text-indigo-900 dark:text-indigo-200">
                              Key ID Features: {selectedBeamanMadgeFamily.keyFeatures}
                            </p>
                          )}
                          <p className="whitespace-pre-line">{selectedBeamanMadgeFamily.overview}</p>
                        </div>
                      </details>
                    )}
                  </div>
                )}

                {/* v2.25.0: Green Power HK Butterfly Surveyor Family Notes (for Lepidoptera Butterfly Families) */}
                {selectedGpButterflyFamilies.length > 0 && (
                  <details
                    aria-label="綠色力量蝴蝶普查員本科實戰要點"
                    className="min-w-0 rounded-lg border border-emerald-500/35 bg-emerald-500/6 p-3 text-xs"
                  >
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 font-bold text-emerald-900 dark:text-emerald-200">
                      <span>
                        綠色力量「蝴蝶普查員」本科香港實戰要點（
                        {selectedGpButterflyFamilies.map((f) => f.traditionalFamilyZh).join('・')}）
                      </span>
                      <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        展開要點 ▾
                      </span>
                    </summary>
                    <div className="mt-2 space-y-2.5 border-t border-emerald-500/20 pt-2">
                      {selectedGpButterflyFamilies.map((fam) => (
                        <div
                          key={fam.traditionalFamilyZh}
                          className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[var(--text-primary)]">
                              {fam.traditionalFamilyZh}（第 {fam.lecturePart} 部份 P.{fam.page}）
                            </span>
                            {onJumpToLiterature && (
                              <button
                                type="button"
                                onClick={() =>
                                  onJumpToLiterature({
                                    collectionId: 'gp-butterfly-notes',
                                    issueId: fam.chapterId,
                                    page: fam.page,
                                    highlightTerm: fam.traditionalFamilyZh,
                                  })
                                }
                                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                              >
                                前往筆記 P.{fam.page} <ArrowUpRight className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                          <ul className="list-disc space-y-0.5 pl-4 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                            {fam.traits.map((t, ti) => (
                              <li key={ti}>{t}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </details>
                )}

                {/* 3. Extensible Dichotomous Identification Keys (Order / Family / Genus) */}
                {supportsVisualGallery && (
                  <div
                    aria-label="科屬檢索表區"
                    className="min-w-0 rounded-lg border border-indigo-500/25 bg-indigo-500/5 p-3 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-bold text-indigo-800 dark:text-indigo-300">
                        <KeyRound className="h-3.5 w-3.5 shrink-0" />
                        科／屬二歧檢索表（Identification Keys）
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isInsideOdonata &&
                          dfBooksIndex &&
                          dfBooksIndex.anatomyDiagrams.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setShowAnatomyDrawer((v) => !v)}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                            >
                              <ImageIcon className="h-3 w-3" />
                              {showAnatomyDrawer
                                ? '收合解剖圖解'
                                : `解剖／翅脈圖解 (${dfBooksIndex.anatomyDiagrams.length})`}
                            </button>
                          )}
                        {isInsideOdonata && cnDragonfliesIndex && (
                          <button
                            type="button"
                            onClick={handleToggleCnDfPlatesDrawer}
                            className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-500/20 dark:text-sky-300"
                          >
                            <ImageIcon className="h-3 w-3" />
                            {showCnDfPlatesDrawer
                              ? '收合中國圖鑑形態圖'
                              : '中國蜻蜓概述形態圖'}
                          </button>
                        )}
                        {isInsideAraneae &&
                          spiderBooksIndex &&
                          spiderBooksIndex.morphologyDiagrams.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setShowSpiderMorphologyDrawer((v) => !v)
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-violet-500/40 bg-violet-500/10 px-2 py-0.5 text-[11px] font-semibold text-violet-800 hover:bg-violet-500/20 dark:text-violet-300"
                            >
                              <ImageIcon className="h-3 w-3" />
                              {showSpiderMorphologyDrawer
                                ? '收合形態圖解'
                                : `蜘蛛形態圖解 (${spiderBooksIndex.morphologyDiagrams.length})`}
                            </button>
                          )}
                        {isInsideAraneae &&
                          spiderBooksIndex &&
                          spiderBooksIndex.glossary.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setShowSpiderGlossaryDrawer((v) => !v)
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-teal-500/40 bg-teal-500/10 px-2 py-0.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-500/20 dark:text-teal-300"
                            >
                              <BookOpen className="h-3 w-3" />
                              {showSpiderGlossaryDrawer
                                ? '收合術語表'
                                : `術語速查 (${spiderBooksIndex.glossary.length})`}
                            </button>
                          )}
                        {isInsideAves && cnBirdsIndex && (
                          <button
                            type="button"
                            onClick={handleToggleCnBirdPlatesDrawer}
                            className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-semibold text-cyan-800 hover:bg-cyan-500/20 dark:text-cyan-300"
                          >
                            <ImageIcon className="h-3 w-3" />
                            {showCnBirdPlatesDrawer
                              ? '收合鳥類形態圖'
                              : '鳥類羽區與形態圖解'}
                          </button>
                        )}
                        {isInsideLepidoptera && cnButterfliesIndex && (
                          <button
                            type="button"
                            onClick={handleToggleCnButterflyPlatesDrawer}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-800 hover:bg-rose-500/20 dark:text-rose-300"
                          >
                            <ImageIcon className="h-3 w-3" />
                            {showCnButterflyPlatesDrawer
                              ? '收合蝴蝶翅脈圖版'
                              : '蝴蝶形態與 12 科翅脈圖'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsAddingKey((v) => !v)}
                          className="inline-flex items-center gap-1 rounded-md border border-indigo-500/35 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
                        >
                          <Plus className="h-3 w-3" /> 新增檢索條目
                        </button>
                      </div>
                    </div>

                    {/* Quick Anatomy & Wing Venation Reference Strip while using Keys */}
                    {showAnatomyDrawer &&
                      dfBooksIndex &&
                      dfBooksIndex.anatomyDiagrams.length > 0 && (
                        <div className="rounded-lg border border-amber-500/35 bg-[var(--bg-surface)] p-2.5 space-y-2">
                          <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                            《香港蜻蜓圖鑑》2004 解剖與翅脈術語速查（點擊放大）
                          </p>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {dfBooksIndex.anatomyDiagrams.map((diag) => (
                              <button
                                key={diag.id}
                                type="button"
                                onClick={() => setZoomedAnatomyDiagram(diag)}
                                className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-left transition-colors hover:border-amber-500"
                              >
                                <img
                                  src={diag.dataUri}
                                  alt={diag.titleZh}
                                  loading="lazy"
                                  className="h-24 w-full rounded bg-white object-contain"
                                />
                                <p className="mt-1 line-clamp-2 text-[10px] font-semibold text-[var(--text-primary)]">
                                  {diag.titleZh}
                                </p>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                    {/* Chinese Dragonflies Overview Morphology Plates Drawer */}
                    {isInsideOdonata && showCnDfPlatesDrawer && (
                      <div className="rounded-lg border border-sky-500/35 bg-[var(--bg-surface)] p-2.5 space-y-2">
                        <p className="text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                          《中國蜻蜓大圖鑑》總論形態與特徵圖版（點擊放大）
                        </p>
                        {loadingCnDfPlates ? (
                          <p className="flex items-center gap-1.5 py-3 text-[11px] text-[var(--text-muted)]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            正在解密載入中國蜻蜓形態圖版…
                          </p>
                        ) : cnDfOverviewPlates && cnDfOverviewPlates.length > 0 ? (
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {cnDfOverviewPlates.map((plt) => (
                              <button
                                key={plt.id}
                                type="button"
                                onClick={() =>
                                  setZoomedSpiderImage({
                                    title: plt.titleZh,
                                    subtitle: plt.subtitleZh,
                                    dataUri: plt.dataUri,
                                  })
                                }
                                className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-left transition-colors hover:border-sky-500"
                              >
                                <img
                                  src={plt.dataUri}
                                  alt={plt.titleZh}
                                  loading="lazy"
                                  className="h-24 w-full rounded bg-white object-contain"
                                />
                                <p className="mt-1 line-clamp-2 text-[10px] font-semibold text-[var(--text-primary)]">
                                  {plt.titleZh}
                                </p>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            暫無已載入之概述圖版。
                          </p>
                        )}
                      </div>
                    )}

                    {/* Spider Morphology Reference Strip (Jocqué & Dippenaar-Schoeman 2007, p.14-19) */}
                    {isInsideAraneae &&
                      showSpiderMorphologyDrawer &&
                      spiderBooksIndex &&
                      spiderBooksIndex.morphologyDiagrams.length > 0 && (
                        <div className="rounded-lg border border-violet-500/35 bg-[var(--bg-surface)] p-2.5 space-y-2">
                          <p className="text-[11px] font-semibold text-violet-800 dark:text-violet-300">
                            《Spider Families of the World》2007 蜘蛛形態解剖圖解（p.14–19，點擊放大）
                          </p>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {spiderBooksIndex.morphologyDiagrams.map((diag) => (
                              <button
                                key={diag.id}
                                type="button"
                                onClick={() =>
                                  setZoomedSpiderImage({
                                    title: diag.titleZh,
                                    subtitle: `${diag.titleEn} · p.${diag.page}`,
                                    dataUri: diag.dataUri,
                                  })
                                }
                                className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-left transition-colors hover:border-violet-500"
                              >
                                <img
                                  src={diag.dataUri}
                                  alt={diag.titleZh}
                                  loading="lazy"
                                  className="h-24 w-full rounded bg-white object-contain"
                                />
                                <p className="mt-1 line-clamp-2 text-[10px] font-semibold text-[var(--text-primary)]">
                                  {diag.titleZh}
                                </p>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                    {/* Searchable Spider Morphology Glossary (181 terms) */}
                    {isInsideAraneae &&
                      showSpiderGlossaryDrawer &&
                      spiderBooksIndex && (
                        <div className="rounded-lg border border-teal-500/35 bg-[var(--bg-surface)] p-2.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                              蜘蛛形態術語速查 Glossary（共{' '}
                              {spiderBooksIndex.glossary.length} 條）
                            </p>
                            <input
                              type="search"
                              aria-label="搜尋蜘蛛術語"
                              value={spiderGlossaryQuery}
                              onChange={(e) =>
                                setSpiderGlossaryQuery(e.target.value)
                              }
                              placeholder="例：cribellum / epigyne / calamistrum…"
                              className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] sm:w-64"
                            />
                          </div>
                          <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
                            {filteredSpiderGlossary.map((g, idx) => (
                              <div
                                key={`${g.term}-${idx}`}
                                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5"
                              >
                                <span className="font-mono-sci font-bold text-teal-800 dark:text-teal-300">
                                  {g.term}
                                </span>
                                <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                                  {g.definition}
                                </p>
                              </div>
                            ))}
                            {filteredSpiderGlossary.length === 0 && (
                              <p className="py-3 text-center text-[var(--text-muted)]">
                                未見符合「{spiderGlossaryQuery}」嘅術語。
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                    {/* Bird Topography & Feather Morphology Plates Drawer (#12 + #13) */}
                    {isInsideAves && showCnBirdPlatesDrawer && (
                      <div className="rounded-lg border border-cyan-500/35 bg-[var(--bg-surface)] p-2.5 space-y-2">
                        <p className="text-[11px] font-semibold text-cyan-800 dark:text-cyan-300">
                          鳥類羽區結構、飛羽與形態圖解（《香港及華南鳥類野外手冊》＋《中國鳥類觀察手冊》· 點擊放大）
                        </p>
                        {loadingCnBirdPlates ? (
                          <p className="flex items-center gap-1.5 py-3 text-[11px] text-[var(--text-muted)]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            正在解密載入鳥類形態圖版…
                          </p>
                        ) : cnBirdOverviewPlates && cnBirdOverviewPlates.length > 0 ? (
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {cnBirdOverviewPlates.map((plt) => (
                              <button
                                key={plt.id}
                                type="button"
                                onClick={() =>
                                  setZoomedSpiderImage({
                                    title: plt.titleZh,
                                    subtitle: plt.subtitleZh,
                                    dataUri: plt.dataUri,
                                  })
                                }
                                className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-left transition-colors hover:border-cyan-500"
                              >
                                <img
                                  src={plt.dataUri}
                                  alt={plt.titleZh}
                                  loading="lazy"
                                  className="h-24 w-full rounded bg-white object-contain"
                                />
                                <p className="mt-1 line-clamp-2 text-[10px] font-semibold text-[var(--text-primary)]">
                                  {plt.titleZh}
                                </p>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            暫無已載入之鳥類形態圖版。
                          </p>
                        )}
                      </div>
                    )}

                    {/* Butterfly Morphology & 12-Family Wing Venation Plates Drawer (#17) */}
                    {isInsideLepidoptera && showCnButterflyPlatesDrawer && (
                      <div className="rounded-lg border border-rose-500/35 bg-[var(--bg-surface)] p-2.5 space-y-2">
                        <p className="text-[11px] font-semibold text-rose-800 dark:text-rose-300">
                          《中國蝴蝶分類與鑑定》形態總論與 12 科代表翅脈線描圖版（點擊放大）
                        </p>
                        {loadingCnButterflyPlates ? (
                          <p className="flex items-center gap-1.5 py-3 text-[11px] text-[var(--text-muted)]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            正在解密載入蝴蝶形態與翅脈圖版…
                          </p>
                        ) : cnButterflyAllPlates && cnButterflyAllPlates.length > 0 ? (
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {cnButterflyAllPlates.map((plt) => (
                              <button
                                key={plt.id}
                                type="button"
                                onClick={() =>
                                  setZoomedSpiderImage({
                                    title: plt.titleZh,
                                    subtitle: plt.subtitleZh,
                                    dataUri: plt.dataUri,
                                  })
                                }
                                className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-left transition-colors hover:border-rose-500"
                              >
                                <img
                                  src={plt.dataUri}
                                  alt={plt.titleZh}
                                  loading="lazy"
                                  className="h-24 w-full rounded bg-white object-contain"
                                />
                                <p className="mt-1 line-clamp-2 text-[10px] font-semibold text-[var(--text-primary)]">
                                  {plt.titleZh}
                                </p>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            暫無已載入之蝴蝶翅脈圖版。
                          </p>
                        )}
                      </div>
                    )}

                    {/* Builtin Monograph Interactive Dichotomous Keys (AFCD 2004 / Wilson 1995 / Spiders 2007 / Butterflies 1998) */}
                    {builtinKeysForSelectedNode.length > 0 &&
                      activeBuiltinKey && (
                        <div
                          aria-label="專著內建互動二歧檢索表"
                          className="rounded-lg border border-indigo-500/35 bg-[var(--bg-surface)] p-3 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="inline-block rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                {activeBuiltinKey.bookId === 'spiders-2007'
                                  ? '世界蜘蛛科專著內建檢索表（Jocqué & Dippenaar-Schoeman 2007）'
                                  : activeBuiltinKey.bookId === 'cn-butterflies-1998'
                                    ? '《中國蝴蝶分類與鑑定》（周堯）內建檢索表'
                                    : activeBuiltinKey.bookId === 'cn-gomphidae'
                                      ? '《中國春蜓分類》（趙修復）內建檢索表'
                                      : activeBuiltinKey.bookId === 'odo-1984'
                                        ? '《中國習見蜻蜓》（1984）內建檢索表'
                                        : activeBuiltinKey.bookId === 'odo-2007'
                                          ? '《中國常見蜻蜓圖說》（2007）內建檢索表'
                                          : activeBuiltinKey.bookId === 'cn-huidie'
                                            ? '《中國灰蝶志》（王敏・范驍凌）內建檢索表'
                                            : activeBuiltinKey.bookId === 'cn-dielei'
                                              ? '《中國蝶類志》（周堯）內建檢索表'
                                              : '專著內建檢索表（AFCD 2004 / Wilson 1995）'}
                              </span>
                              <p className="mt-1 break-words font-bold text-[var(--text-primary)]">
                                {activeBuiltinKey.title}
                              </p>
                              {activeBuiltinKey.source && (
                                <p className="text-[10px] text-[var(--text-muted)]">
                                  出處：{activeBuiltinKey.source}
                                </p>
                              )}
                            </div>
                            <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5 text-[10px]">
                              <button
                                type="button"
                                onClick={() => setKeyDisplayMode('interactive')}
                                className={`rounded px-2 py-0.5 font-semibold ${
                                  keyDisplayMode === 'interactive'
                                    ? 'bg-indigo-600 text-white'
                                    : 'text-[var(--text-secondary)]'
                                }`}
                              >
                                逐步檢索
                              </button>
                              <button
                                type="button"
                                onClick={() => setKeyDisplayMode('table')}
                                className={`rounded px-2 py-0.5 font-semibold ${
                                  keyDisplayMode === 'table'
                                    ? 'bg-indigo-600 text-white'
                                    : 'text-[var(--text-secondary)]'
                                }`}
                              >
                                全表 ({activeBuiltinKey.couplets.length})
                              </button>
                            </div>
                          </div>

                          {builtinKeysForSelectedNode.length > 1 && (
                            <div className="flex flex-wrap gap-1">
                              {builtinKeysForSelectedNode.map((k) => (
                                <button
                                  key={k.id}
                                  type="button"
                                  onClick={() => setActiveBuiltinKeyId(k.id)}
                                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-colors ${
                                    k.id === activeBuiltinKey.id
                                      ? 'bg-indigo-600 text-white'
                                      : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                                  }`}
                                >
                                  {k.title.replace(/（[^）]+）$/, '')}
                                </button>
                              ))}
                            </div>
                          )}

                          {keyDisplayMode === 'interactive' ? (
                            <div className="space-y-2">
                              {keyStepHistory.length > 0 && (
                                <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-md bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[10px] text-[var(--text-muted)]">
                                  <span className="truncate">
                                    已選路徑：
                                    {keyStepHistory
                                      .map((s) => s.choiceLabel)
                                      .join(' → ')}
                                  </span>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const prev =
                                          keyStepHistory[
                                            keyStepHistory.length - 1
                                          ];
                                        setKeyStepHistory((h) => h.slice(0, -1));
                                        setCurrentCoupletNum(prev.coupletNum);
                                        setKeyFinalResult(null);
                                      }}
                                      className="font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
                                    >
                                      上一步
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setKeyStepHistory([]);
                                        setCurrentCoupletNum(
                                          activeBuiltinKey.couplets[0]?.number ??
                                            1
                                        );
                                        setKeyFinalResult(null);
                                      }}
                                      className="font-semibold text-[var(--text-secondary)] hover:underline"
                                    >
                                      重設
                                    </button>
                                  </div>
                                </div>
                              )}

                              {keyFinalResult ? (
                                <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-2">
                                  <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                                    檢索結果（Identification Result）
                                  </p>
                                  <p className="font-serif-editorial text-base font-bold text-[var(--text-primary)]">
                                    {keyFinalResult}
                                  </p>
                                  <div className="flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleJumpFromKeyResult(keyFinalResult)
                                      }
                                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                    >
                                      跳轉至該分類／物種{' '}
                                      <ArrowUpRight className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setKeyStepHistory([]);
                                        setCurrentCoupletNum(
                                          activeBuiltinKey.couplets[0]?.number ??
                                            1
                                        );
                                        setKeyFinalResult(null);
                                      }}
                                      className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                                    >
                                      重新檢索
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                (() => {
                                  const activeCouplet =
                                    activeBuiltinKey.couplets.find(
                                      (c) => c.number === currentCoupletNum
                                    ) ?? activeBuiltinKey.couplets[0];
                                  if (!activeCouplet) return null;
                                  return (
                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                      {[
                                        activeCouplet.leadA,
                                        activeCouplet.leadB,
                                      ].map((lead) => (
                                        <button
                                          key={lead.label}
                                          type="button"
                                          onClick={() => {
                                            setKeyStepHistory((prev) => [
                                              ...prev,
                                              {
                                                coupletNum:
                                                  activeCouplet.number,
                                                choiceLabel: lead.label,
                                                choiceDesc: lead.description,
                                              },
                                            ]);
                                            if (lead.nextCouplet != null) {
                                              const exists =
                                                activeBuiltinKey.couplets.some(
                                                  (c) =>
                                                    c.number ===
                                                    lead.nextCouplet
                                                );
                                              if (exists) {
                                                setCurrentCoupletNum(
                                                  lead.nextCouplet
                                                );
                                                return;
                                              }
                                            }
                                            setKeyFinalResult(
                                              lead.resultTaxon ||
                                                (lead.nextCouplet != null
                                                  ? `請續查第 ${lead.nextCouplet} 項對偶`
                                                  : lead.description)
                                            );
                                          }}
                                          className="flex flex-col justify-between gap-2 rounded-lg border border-indigo-500/30 bg-[var(--bg-elevated)] p-2.5 text-left transition-colors hover:border-indigo-500 hover:bg-indigo-500/10"
                                        >
                                          <p className="break-words text-[11px] leading-relaxed text-[var(--text-primary)]">
                                            <strong className="mr-1 font-mono-sci text-indigo-700 dark:text-indigo-300">
                                              {lead.label}.
                                            </strong>
                                            {lead.description}
                                          </p>
                                          <span className="self-end rounded bg-indigo-500/12 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                            {lead.resultTaxon
                                              ? `→ ${lead.resultTaxon}`
                                              : lead.nextCouplet != null
                                                ? `前往第 ${lead.nextCouplet} 項 →`
                                                : '選擇此項 →'}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  );
                                })()
                              )}
                            </div>
                          ) : (
                            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                              {activeBuiltinKey.couplets.map((c) => (
                                <div
                                  key={c.number}
                                  className="space-y-1 border-t border-[var(--border-subtle)] pt-1.5 text-[11px]"
                                >
                                  {[c.leadA, c.leadB].map((lead) => (
                                    <div
                                      key={lead.label}
                                      className="flex flex-wrap items-baseline justify-between gap-2"
                                    >
                                      <span className="min-w-0 break-words">
                                        <strong className="font-mono-sci text-indigo-700 dark:text-indigo-300">
                                          {lead.label}.
                                        </strong>{' '}
                                        {lead.description}
                                      </span>
                                      {lead.resultTaxon ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleJumpFromKeyResult(
                                              lead.resultTaxon!
                                            )
                                          }
                                          className="shrink-0 font-semibold text-[var(--accent-primary)] hover:underline"
                                        >
                                          → {lead.resultTaxon}
                                        </button>
                                      ) : lead.nextCouplet != null ? (
                                        <span className="shrink-0 font-mono-sci text-[10px] text-[var(--text-muted)]">
                                          → {lead.nextCouplet}
                                        </span>
                                      ) : null}
                                    </div>
                                  ))}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                    {currentPersonalNote?.keys &&
                    currentPersonalNote.keys.length > 0 ? (
                      <div className="space-y-2">
                        {currentPersonalNote.keys.map((k) => (
                          <div
                            key={k.id}
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="break-words font-bold text-[var(--text-primary)]">
                                  {k.title}
                                </p>
                                {k.source && (
                                  <p className="text-[10px] text-[var(--text-muted)]">
                                    出處：{k.source}
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeleteKey(k.id)}
                                aria-label={`刪除檢索表 ${k.title}`}
                                className="shrink-0 rounded p-1 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-[var(--danger)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            {k.couplets.map((c) => (
                              <div
                                key={c.number}
                                className="space-y-1 border-t border-[var(--border-subtle)] pt-1.5 text-[11px]"
                              >
                                <div className="flex flex-wrap items-baseline justify-between gap-2">
                                  <span className="min-w-0 break-words">
                                    <strong className="font-mono-sci text-indigo-700 dark:text-indigo-300">
                                      {c.leadA.label}.
                                    </strong>{' '}
                                    {c.leadA.description}
                                  </span>
                                  {c.leadA.resultTaxon && (
                                    <span className="shrink-0 font-semibold text-[var(--accent-primary)]">
                                      → {c.leadA.resultTaxon}
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-baseline justify-between gap-2">
                                  <span className="min-w-0 break-words">
                                    <strong className="font-mono-sci text-indigo-700 dark:text-indigo-300">
                                      {c.leadB.label}.
                                    </strong>{' '}
                                    {c.leadB.description}
                                  </span>
                                  {c.leadB.resultTaxon && (
                                    <span className="shrink-0 font-semibold text-[var(--accent-primary)]">
                                      → {c.leadB.resultTaxon}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    ) : (
                      !isAddingKey &&
                      builtinKeysForSelectedNode.length === 0 && (
                        <p className="break-words text-[11px] leading-relaxed text-[var(--text-muted)]">
                          此節點已預留結構化二歧檢索表接口（Couplet 1a / 1b），日後可直接導入香港各科屬專業檢索表，你而家亦可以先手動建立常用檢索條目。
                        </p>
                      )
                    )}

                    {isAddingKey && (
                      <form
                        onSubmit={handleAddDichotomousKey}
                        className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
                      >
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            required
                            aria-label="檢索表標題"
                            value={keyTitleInput}
                            onChange={(e) => setKeyTitleInput(e.target.value)}
                            placeholder="檢索表標題（例：香港本屬常見種檢索）"
                            className="min-w-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs"
                          />
                          <input
                            type="text"
                            aria-label="檢索表出處"
                            value={keySourceInput}
                            onChange={(e) => setKeySourceInput(e.target.value)}
                            placeholder="參考出處（選填）"
                            className="min-w-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs"
                          />
                        </div>
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                          <input
                            type="text"
                            required
                            aria-label="檢索條件 1a"
                            value={couplet1AInput}
                            onChange={(e) => setCouplet1AInput(e.target.value)}
                            placeholder="1a 特徵描述…"
                            className="min-w-0 sm:col-span-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs"
                          />
                          <input
                            type="text"
                            aria-label="檢索結果 1a"
                            value={couplet1AResult}
                            onChange={(e) => setCouplet1AResult(e.target.value)}
                            placeholder="→ 指向物種／類群"
                            className="min-w-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs"
                          />
                        </div>
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                          <input
                            type="text"
                            required
                            aria-label="檢索條件 1b"
                            value={couplet1BInput}
                            onChange={(e) => setCouplet1BInput(e.target.value)}
                            placeholder="1b 對立特徵描述…"
                            className="min-w-0 sm:col-span-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs"
                          />
                          <input
                            type="text"
                            aria-label="檢索結果 1b"
                            value={couplet1BResult}
                            onChange={(e) => setCouplet1BResult(e.target.value)}
                            placeholder="→ 指向物種／類群"
                            className="min-w-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs"
                          />
                        </div>
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setIsAddingKey(false)}
                            className="rounded-md border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-secondary)]"
                          >
                            取消
                          </button>
                          <button
                            type="submit"
                            className="rounded-md bg-indigo-600 px-3 py-1 font-semibold text-white hover:bg-indigo-700"
                          >
                            加入檢索表
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* ==================== HKU ODONATA LARVAE GUIDE & 13 COMPARATIVE PLATES (Odonata Order / Family) ==================== */}
            {isInsideOdonata &&
              hkuLarvaeIndex &&
              selectedNode &&
              (selectedNode.rank === 'order' ||
                (selectedNode.rank === 'family' &&
                  (hkuLarvaeIndex.byFamily[
                    selectedNode.scientificName.toLowerCase()
                  ]?.length ?? 0) > 0)) && (
                <section
                  aria-label="HKU 香港蜻蜓稚蟲圖鑑與對比解剖圖版"
                  className="min-w-0 max-w-full rounded-xl border border-teal-500/35 bg-teal-500/5 p-3 shadow-xs sm:p-4"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => setShowHkuLarvaeCard((v) => !v)}
                      className="flex w-full min-w-0 items-start gap-1.5 text-left sm:w-auto sm:flex-1 sm:items-center"
                    >
                      {showHkuLarvaeCard ? (
                        <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 sm:mt-0 dark:text-teal-300" />
                      ) : (
                        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 sm:mt-0 dark:text-teal-300" />
                      )}
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-serif-editorial text-sm font-bold leading-snug text-teal-900 dark:text-teal-200">
                          HKU 香港蜻蜓稚蟲（水蠆）鑑定指南與 13 幅解剖對比圖版
                        </span>
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-teal-500/15 px-2 py-0.5 text-[10px] font-semibold text-teal-800 dark:text-teal-200">
                          {selectedNode.rank === 'family'
                            ? `本科收錄 ${hkuLarvaeIndex.byFamily[selectedNode.scientificName.toLowerCase()]?.length ?? 0} 種稚蟲`
                            : `全港 ${hkuLarvaeIndex.totalSpecies} 種稚蟲`}
                        </span>
                      </div>
                    </button>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-5 sm:pl-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleHkuLarvaePlatesDrawer()}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-teal-500/40 bg-teal-500/15 px-2.5 py-1 text-[11px] font-semibold text-teal-900 hover:bg-teal-500/25 dark:text-teal-200"
                      >
                        <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                        {showHkuLarvaePlatesDrawer
                          ? '收起 13 幅對比圖版'
                          : '13 幅解剖對比圖版'}
                      </button>
                      {onJumpToLiterature && (
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToLiterature({
                              collectionId: 'hku-odonata-larvae',
                              issueId:
                                selectedNode.rank === 'family'
                                  ? `hku-odonata-fam-${selectedNode.scientificName.toLowerCase()}`
                                  : 'hku-odonata-overview',
                              page: 1,
                            })
                          }
                          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:border-teal-500 dark:text-teal-300"
                        >
                          文獻全文 <ArrowUpRight className="h-3 w-3 shrink-0" />
                        </button>
                      )}
                    </div>
                  </div>

                  {showHkuLarvaeCard && (
                    <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {hkuLarvaeIndex.overviewIntroEn && (
                        <p>{hkuLarvaeIndex.overviewIntroEn}</p>
                      )}
                      {hkuLarvaeIndex.idFeaturesGuide.length > 0 && (
                        <div className="rounded-lg border border-teal-500/25 bg-[var(--bg-surface)] p-2.5">
                          <p className="mb-1.5 text-[11px] font-bold text-teal-900 dark:text-teal-200">
                            HKU 稚蟲分科／分屬 9 大鑑定要點（Checklist）：
                          </p>
                          <ol className="list-decimal space-y-1 pl-4 text-[11px]">
                            {hkuLarvaeIndex.idFeaturesGuide.map((step, i) => (
                              <li key={i}>{step}</li>
                            ))}
                          </ol>
                        </div>
                      )}
                      <p className="text-[10px] text-[var(--text-muted)]">
                        出處：{hkuLarvaeIndex.sourceOrg} ·{' '}
                        <a
                          href={hkuLarvaeIndex.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="underline hover:text-teal-600"
                        >
                          odonata.html
                        </a>
                      </p>
                    </div>
                  )}

                  {showHkuLarvaePlatesDrawer && (
                    <div className="mt-3 space-y-2">
                      {loadingHkuLarvaePlates ? (
                        <p className="flex items-center gap-1.5 py-3 text-xs text-[var(--text-muted)]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
                          正在按需解密 13 幅 HKU 稚蟲對比解剖圖版…
                        </p>
                      ) : hkuLarvaePlates ? (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                          {hkuLarvaeIndex.overviewPlates.map((pl) => {
                            const uri = hkuLarvaePlates[pl.id];
                            if (!uri) return null;
                            return (
                              <button
                                key={pl.id}
                                type="button"
                                onClick={() =>
                                  setZoomedSpiderImage({
                                    title: pl.labelZh,
                                    subtitle: `${pl.labelEn} · HKU School of Biological Sciences`,
                                    dataUri: uri,
                                  })
                                }
                                className="group flex flex-col overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-left hover:border-teal-500"
                              >
                                <img
                                  src={uri}
                                  alt={pl.labelZh}
                                  loading="lazy"
                                  className="h-28 w-full bg-white object-contain p-1 transition-transform group-hover:scale-[1.02]"
                                />
                                <span className="line-clamp-2 px-2 py-1.5 text-[10px] font-semibold text-[var(--text-primary)]">
                                  {pl.labelZh}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  )}
                </section>
              )}

            {/* ==================== HKU REPTILES OF HONG KONG GUIDE CARD (Reptilia Class / Order / Family) ==================== */}
            {isInsideReptilia &&
              hkuReptilesIndex &&
              selectedNode &&
              (selectedNode.rank === 'class' ||
                selectedNode.rank === 'order' ||
                (selectedNode.rank === 'family' &&
                  (hkuReptilesIndex.byFamily[
                    selectedNode.scientificName.toLowerCase()
                  ]?.length ?? 0) > 0)) && (
                <section
                  aria-label="HKU 香港爬行動物圖鑑總覽"
                  className="min-w-0 max-w-full rounded-xl border border-emerald-500/35 bg-emerald-500/5 p-3 shadow-xs sm:p-4"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => setShowHkuReptilesCard((v) => !v)}
                      className="flex w-full min-w-0 items-start gap-1.5 text-left sm:w-auto sm:flex-1 sm:items-center"
                    >
                      {showHkuReptilesCard ? (
                        <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 sm:mt-0 dark:text-emerald-300" />
                      ) : (
                        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 sm:mt-0 dark:text-emerald-300" />
                      )}
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-serif-editorial text-sm font-bold leading-snug text-emerald-950 dark:text-emerald-200">
                          HKU 香港爬行動物圖鑑（Karsen 1998 更新版 · 含毒蛇警示與歷史名錄）
                        </span>
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200">
                          {selectedNode.rank === 'family'
                            ? `本科收錄 ${hkuReptilesIndex.byFamily[selectedNode.scientificName.toLowerCase()]?.length ?? 0} 種`
                            : `全港 ${hkuReptilesIndex.totalSpecies} 種 · ${hkuReptilesIndex.totalPhotos} 圖`}
                        </span>
                      </div>
                    </button>
                    {onJumpToLiterature && (
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-5 sm:pl-0">
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToLiterature({
                              collectionId: 'hku-reptiles',
                              issueId:
                                selectedNode.rank === 'family'
                                  ? `hku-reptiles-fam-${selectedNode.scientificName.toLowerCase()}`
                                  : 'hku-reptiles-checklist',
                              page: 1,
                            })
                          }
                          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-500/25 dark:text-emerald-200"
                        >
                          94 種對照表與全文 <ArrowUpRight className="h-3 w-3 shrink-0" />
                        </button>
                      </div>
                    )}
                  </div>
                  {showHkuReptilesCard && (
                    <div className="mt-3 space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {hkuReptilesIndex.introEn && (
                        <p className="whitespace-pre-line">{hkuReptilesIndex.introEn}</p>
                      )}
                      <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                        已配對現有 AFCD／HKBIH {hkuReptilesIndex.matchedExistingCount} 種，並補充併入 {hkuReptilesIndex.addedUniqueCount} 種 HKU 獨有紀錄（含 {hkuReptilesIndex.venomousCount} 種劇毒／微毒蛇安全標註）。
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        出處：{hkuReptilesIndex.sourceOrg} ·{' '}
                        <a
                          href={hkuReptilesIndex.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="underline hover:text-emerald-600"
                        >
                          hkreptiles/index.html
                        </a>{' '}
                        ·{' '}
                        <a
                          href={hkuReptilesIndex.checklistPdfUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="underline hover:text-emerald-600"
                        >
                          HKU_Reptile_Checklist.pdf
                        </a>
                      </p>
                    </div>
                  )}
                </section>
              )}

            {/* ==================== COMPARATIVE ANATOMICAL PART DESCRIPTOR MATRIX ==================== */}
            {nodeMorphologyMatrix && (
              <section
                aria-label="各部位形態形容詞與變化歸納"
                className="min-w-0 max-w-full rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 shadow-xs sm:p-4"
              >
                <button
                  type="button"
                  onClick={() => setShowMorphologyMatrixCard((v) => !v)}
                  className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1.5 text-left"
                >
                  <div className="flex min-w-0 items-start gap-1.5 sm:items-center">
                    {showMorphologyMatrixCard ? (
                      <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 sm:mt-0 dark:text-emerald-300" />
                    ) : (
                      <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 sm:mt-0 dark:text-emerald-300" />
                    )}
                    <Microscope className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 sm:mt-0 dark:text-emerald-300" />
                    <span className="font-serif-editorial text-sm font-bold leading-snug text-emerald-950 dark:text-emerald-200">
                      各部位形態形容詞與變化歸納（
                      {MORPHOLOGY_CLADE_LABELS[nodeMorphologyMatrix.clade].labelZh}）
                    </span>
                  </div>
                  <span className="ml-5 shrink-0 whitespace-nowrap rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 sm:ml-0 dark:text-emerald-200">
                    {nodeMorphologyMatrix.corpusCount} 篇專著即時歸納
                  </span>
                </button>

                {showMorphologyMatrixCard && (
                  <div className="mt-3 space-y-2.5">
                    <p className="text-[11px] text-[var(--text-muted)]">
                      點選任一部位形容詞膠囊，即時展開本層專著原文與對應類群（點擊科名可直接跳轉生命樹節點）：
                    </p>
                    {nodeMorphologyMatrix.parts.map((part) => {
                      const activeDesc = part.descriptors.find(
                        (d) => `${part.id}:${d.id}` === activeMorphDescriptorKey
                      );
                      return (
                        <div
                          key={part.id}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[var(--text-primary)]">
                              {part.emoji} {part.partZh}{' '}
                              <span className="font-mono-sci text-[10px] font-normal text-[var(--text-muted)]">
                                {part.partEn}
                              </span>
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)]">
                              {part.totalMatchedTaxa} 類群
                            </span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {part.descriptors.map((desc) => {
                              const key = `${part.id}:${desc.id}`;
                              const isSel = activeMorphDescriptorKey === key;
                              return (
                                <button
                                  key={desc.id}
                                  type="button"
                                  disabled={desc.count === 0}
                                  onClick={() =>
                                    setActiveMorphDescriptorKey(isSel ? null : key)
                                  }
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-35 ${
                                    isSel
                                      ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-[#08131a]'
                                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-emerald-500'
                                  }`}
                                >
                                  <span>{desc.labelZh}</span>
                                  <span className="font-mono-sci text-[10px] opacity-80">
                                    ({desc.count})
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          {activeDesc && (
                            <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto rounded-lg border border-emerald-500/30 bg-[var(--bg-elevated)] p-2">
                              <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                                {activeDesc.labelZh}（{activeDesc.labelEn}）— 命中{' '}
                                {activeDesc.count} 個類群：
                              </p>
                              {activeDesc.examples.map((ex, idx) => {
                                const matchingChild =
                                  ex.rank === 'family' && treeIndex
                                    ? Object.values(treeIndex.byKey).find(
                                        (n) =>
                                          n.rank === 'family' &&
                                          n.scientificName.toLowerCase() ===
                                            ex.taxonName.toLowerCase()
                                      )
                                    : null;
                                return (
                                  <div
                                    key={`${ex.taxonName}-${idx}`}
                                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[11px]"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-1">
                                      {matchingChild ? (
                                        <button
                                          type="button"
                                          onClick={() => selectTreeNode(matchingChild.key)}
                                          className="font-semibold text-[var(--accent-primary)] underline-offset-2 hover:underline"
                                        >
                                          {ex.taxonNameZh ? `${ex.taxonNameZh} ` : ''}
                                          <span className="font-mono-sci italic">
                                            {ex.taxonName}
                                          </span>{' '}
                                          →
                                        </button>
                                      ) : (
                                        <span className="font-semibold text-[var(--text-primary)]">
                                          {ex.taxonNameZh ? `${ex.taxonNameZh} ` : ''}
                                          <span className="font-mono-sci italic text-[var(--accent-primary)]">
                                            {ex.taxonName}
                                          </span>
                                        </span>
                                      )}
                                      <span className="text-[10px] text-[var(--text-muted)]">
                                        {ex.sourceLabel}
                                      </span>
                                    </div>
                                    <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                                      {ex.snippet}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* ==================== VISUAL REGION FIELD-GUIDE (Genus default OR Order/Family toggled) ==================== */}
            {selectedNode && isVisualGalleryActive ? (
              <section
                aria-label={`${selectedNode.scientificName} ${regionMeta.zhName}實拍圖鑑`}
                className="min-w-0 max-w-full space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-xs sm:p-4"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 sm:flex-1">
                    <h3 className="flex flex-wrap items-center gap-1.5 font-serif-editorial text-base font-bold text-[var(--text-primary)]">
                      <Camera className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                      <span className="min-w-0 break-words">
                        {selectedNode.zhName ? `${selectedNode.zhName} ` : ''}
                        <span className="font-mono-sci italic">
                          {selectedNode.scientificName}
                        </span>{' '}
                        {regionMeta.zhName}物種圖鑑
                      </span>
                    </h3>
                    <p className="mt-0.5 break-words text-[11px] leading-relaxed text-[var(--text-muted)]">
                      預設依生命樹親緣關係排列全數 {galleryStats.official.toLocaleString()} 種
                      {regionMeta.zhName}官方名錄（含無圖物種），由 iNaturalist{' '}
                      {regionMeta.zhName}補償實拍圖與觀察次數
                      {galleryStats.inatAux > 0
                        ? `；並按同屬親緣併入 ${galleryStats.inatAux} 種標記「iNat」之${regionMeta.zhName}補充紀錄（點擊皆可開物種詳細頁）`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {loadingGallery && (
                      <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]" />
                        載入 iNat {regionMeta.zhName}圖片…
                      </span>
                    )}
                    {taxonGallery && (
                      <a
                        href={taxonGallery.inatUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)] hover:border-[var(--accent-primary)]"
                      >
                        iNaturalist {regionMeta.zhName}原頁{' '}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Month (1-12) + Location (HK Spots + Custom Spots + GPS 1-10km) Spatio-Temporal Filter Bar */}
                <div
                  aria-label={`出現月份與${regionMeta.zhName}地點篩選`}
                  className="min-w-0 space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--text-primary)]">
                      <Calendar className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      按出現月份與{regionMeta.zhName}地點即時篩選（iNaturalist{' '}
                      {regionMeta.code}）
                    </span>
                    {hasSpatioTemporalFilter && (
                      <button
                        type="button"
                        onClick={() => {
                          setGalleryMonth('all');
                          setGalleryPlaceId('all');
                          setGpsError(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                      >
                        <RotateCcw className="h-3 w-3" /> 重設時空篩選
                      </button>
                    )}
                  </div>

                  <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-12">
                    {/* Month Select + Quick "This Month" Button */}
                    <div className="flex min-w-0 items-center gap-1.5 sm:col-span-5">
                      <select
                        aria-label="按出現月份篩選"
                        value={galleryMonth === 'all' ? 'all' : String(galleryMonth)}
                        onChange={(e) =>
                          setGalleryMonth(
                            e.target.value === 'all'
                              ? 'all'
                              : Number(e.target.value)
                          )
                        }
                        className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                      >
                        <option value="all">全部月份（全年）</option>
                        {MONTH_LABELS.map((label, idx) => (
                          <option key={label} value={String(idx + 1)}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setGalleryMonth((m) =>
                            m === currentMonthNum ? 'all' : currentMonthNum
                          )
                        }
                        aria-pressed={galleryMonth === currentMonthNum}
                        className={`shrink-0 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                          galleryMonth === currentMonthNum
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                        }`}
                      >
                        本月({currentMonthNum}月)
                      </button>
                    </div>

                    {/* Place / Spot / GPS Select + Radius */}
                    <div className="flex min-w-0 items-center gap-1.5 sm:col-span-7">
                      <select
                        aria-label={`按${regionMeta.zhName}地點篩選`}
                        value={galleryPlaceId}
                        onChange={(e) => handleSelectPlaceFilter(e.target.value)}
                        className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                      >
                        <option value="all">
                          全{regionMeta.zhName} (place_id={regionMeta.inatPlaceId})
                        </option>
                        <option value="gps">
                          {locatingGps ? '正在取得 GPS 定位…' : '📍 我的 GPS 附近'}
                        </option>
                        {activeRegion === 'HK' &&
                          spots.map((sp) => (
                            <option key={sp.id} value={sp.id}>
                              {sp.isCustom ? `★ ${sp.zhName}` : sp.zhName} (
                              {sp.districtZh})
                            </option>
                          ))}
                      </select>

                      {activeGeoCoords && (
                        <select
                          aria-label="地點搜尋半徑"
                          value={String(galleryRadiusKm)}
                          onChange={(e) =>
                            setGalleryRadiusKm(Number(e.target.value))
                          }
                          className="shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 font-mono-sci text-xs text-[var(--text-primary)]"
                        >
                          <option value="1">1 km</option>
                          <option value="3">3 km</option>
                          <option value="5">5 km</option>
                          <option value="10">10 km</option>
                        </select>
                      )}
                    </div>
                  </div>

                  {gpsError && (
                    <p className="flex items-center gap-1 text-[11px] text-[var(--accent-amber)]">
                      <Navigation className="h-3 w-3 shrink-0" /> {gpsError}
                    </p>
                  )}

                  {hasSpatioTemporalFilter && (
                    <p className="text-[11px] text-[var(--accent-primary)]">
                      目前時空條件：
                      <strong>
                        {galleryMonth === 'all' ? '全年' : `${galleryMonth}月`} ·{' '}
                        {activePlaceLabel}
                      </strong>
                      （iNaturalist 實測有紀錄{' '}
                      <strong>{galleryStats.matchedSt}</strong> 種）
                    </p>
                  )}
                </div>

                {galleryError && (
                  <p className="rounded-lg border border-amber-500/35 bg-[var(--accent-amber-soft)] px-3 py-2 text-xs text-[var(--accent-amber)]">
                    {galleryError}
                  </p>
                )}

                {/* Filter Pills + Sort Controls (wraps cleanly on narrow iPhone) */}
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap gap-1 text-[11px]">
                    {(
                      [
                        ...(hasSpatioTemporalFilter
                          ? [
                              {
                                id: 'matched_st' as const,
                                label: `符合時空紀錄 (${galleryStats.matchedSt})`,
                              },
                            ]
                          : []),
                        {
                          id: 'all',
                          label: `全部 (${galleryStats.total})`,
                        },
                        {
                          id: 'official',
                          label: `${regionMeta.zhName}官方名錄 (${galleryStats.official})`,
                        },
                        ...(galleryStats.inatAux > 0
                          ? [
                              {
                                id: 'inat' as const,
                                label: `iNat (${galleryStats.inatAux})`,
                              },
                            ]
                          : []),
                        {
                          id: 'with_photo',
                          label: `有實拍圖 (${galleryStats.withPhoto})`,
                        },
                        {
                          id: 'no_photo',
                          label: `暫無圖片 (${galleryStats.noPhoto})`,
                        },
                      ] as Array<{ id: TaxonGalleryFilter; label: string }>
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setGalleryFilter(f.id);
                          setVisibleLimit(GALLERY_PAGE_STEP);
                        }}
                        className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
                          galleryFilter === f.id
                            ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                    {activeRegion === 'HK' &&
                      (galleryStats.cnAtlas > 0 ||
                        hideNonHkStudy) &&
                      (isInsideAraneae ||
                        isInsideOdonata ||
                        selectedNode.scientificName.toLowerCase() === 'arachnida' ||
                        selectedNode.scientificName.toLowerCase() === 'insecta') && (
                        <button
                          type="button"
                          onClick={() => setHideNonHkStudy((v) => !v)}
                          aria-pressed={hideNonHkStudy}
                          className={`rounded-full border px-2.5 py-1 font-semibold transition-colors ${
                            hideNonHkStudy
                              ? 'border-violet-600 bg-violet-600 text-white'
                              : 'border-violet-500/40 bg-violet-500/10 text-violet-800 hover:bg-violet-500/20 dark:text-violet-300'
                          }`}
                        >
                          {hideNonHkStudy
                            ? '已收埋非香港種（點此顯示中國大圖鑑）'
                            : `只看香港（收埋中國大圖鑑 ${galleryStats.cnAtlas} 種）`}
                        </button>
                      )}
                  </div>

                  <select
                    aria-label="屬圖鑑排序方式"
                    value={gallerySort}
                    onChange={(e) =>
                      setGallerySort(e.target.value as TaxonGallerySort)
                    }
                    className="max-w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
                  >
                    <option value="phylo">排序：親緣系統序</option>
                    <option value="photo_first">排序：有圖優先</option>
                    <option value="obs_desc">
                      排序：{regionMeta.zhName}觀察次數多至少
                    </option>
                    <option value="alpha">排序：學名 A–Z</option>
                  </select>
                </div>

                {/* Visual Photo Grid (Strictly min-w-0 & w-full -> ZERO horizontal overflow on iPhone!) */}
                <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5">
                  {displayedGalleryCards.slice(0, visibleLimit).map((card) => {
                    const cardVisualBody = (
                      <>
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--bg-muted)]">
                          {card.inat?.photoUrl ? (
                            <img
                              src={card.inat.photoUrl}
                              alt={card.zhName || card.scientificName}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover transition-transform group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-[var(--text-muted)]">
                              <ImageOff className="h-5 w-5 opacity-55" />
                              <span className="text-[10px] font-medium leading-tight">
                                暫無 iNaturalist 實拍圖片
                              </span>
                            </div>
                          )}

                          {card.hkObsCount > 0 && (
                            <span className="absolute right-1.5 top-1.5 rounded-full bg-black/65 px-1.5 py-0.5 font-mono-sci text-[9px] font-semibold text-white sm:px-2 sm:text-[10px]">
                              {regionMeta.zhName} {card.hkObsCount.toLocaleString()} 筆
                            </span>
                          )}
                          {card.isInatOnly && (
                            <span className="absolute left-1.5 top-1.5 rounded bg-sky-600/90 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white shadow-xs">
                              iNat
                            </span>
                          )}
                        </div>

                        <div className="flex w-full min-w-0 flex-1 flex-col p-2 text-left sm:p-2.5">
                          <h4 className="w-full truncate font-serif-editorial text-xs font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] sm:text-sm">
                            {card.zhName || card.scientificName}
                          </h4>
                          <p className="w-full truncate font-mono-sci text-[10px] italic text-[var(--text-secondary)] sm:text-[11px]">
                            {card.scientificName}
                          </p>
                          {card.enName && (
                            <p className="w-full truncate text-[10px] text-[var(--text-muted)]">
                              {card.enName}
                            </p>
                          )}
                        </div>
                      </>
                    );

                    const mapFocusPayload: SpeciesMapFocusRequest = {
                      scientificName: card.scientificName,
                      zhName: card.zhName || card.scientificName,
                      enName: card.enName || undefined,
                      inatTaxonId: card.inat?.inatTaxonId ?? null,
                      isBird:
                        card.official?.className === 'Aves' ||
                        card.official?.sourceKind === 'ebird' ||
                        selectedNode.ancestorKeys.includes('class:Aves'),
                      ebirdSpeciesCode: card.official?.ebirdSpeciesCode,
                      initialMonth: galleryMonth,
                    };

                    return (
                      <article
                        key={card.key}
                        className={`group flex min-w-0 w-full flex-col overflow-hidden rounded-xl border bg-[var(--bg-elevated)] transition-all hover:shadow-sm ${
                          card.isInatOnly
                            ? 'border-sky-500/35 hover:border-sky-500'
                            : 'border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (card.official) {
                              onSelectOfficialSpecies(card.official);
                            } else if (card.inat) {
                              onSelectOfficialSpecies(
                                buildINatSupplementarySpecies({
                                  inat: card.inat,
                                  treeIndex,
                                  contextNode: selectedNode,
                                })
                              );
                            }
                          }}
                          className="flex w-full min-w-0 flex-1 flex-col text-left"
                        >
                          {cardVisualBody}
                        </button>

                        <div className="flex min-w-0 items-center justify-between gap-1 border-t border-[var(--border-subtle)] px-2 py-1.5 text-[9px] text-[var(--text-muted)]">
                          <div className="flex min-w-0 flex-wrap items-center gap-1">
                            <span
                              className={`truncate rounded px-1.5 py-0.5 font-semibold ${
                                card.isInatOnly
                                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                  : card.isCnAtlasStudy
                                    ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                                    : 'bg-[var(--bg-muted)] font-medium'
                              }`}
                            >
                              {card.official
                                ? card.official.sourceKind === 'collins_world_birds'
                                  ? 'Collins 世界鳥類'
                                  : card.official.sourceKind === 'tw_butterflies_fauna'
                                    ? '臺灣蝶類誌'
                                    : card.official.sourceKind === 'cn_birds_handbook'
                                      ? '中國鳥類手冊'
                                      : card.official.sourceKind === 'cn_spiders_atlas' ||
                                          card.official.sourceKind ===
                                            'cn_dragonflies_atlas'
                                        ? '中國大圖鑑'
                                        : card.official.sourceKind === 'hkbih'
                                          ? 'HKBIH'
                                          : card.official.sourceKind === 'ebird'
                                            ? 'eBird HK'
                                            : activeRegion === 'HK'
                                              ? 'AFCD 名錄'
                                              : `${regionMeta.zhName}名錄`
                                : 'iNat'}
                            </span>
                            {(() => {
                              const spBadges = getSpeciesLiteratureBadges(card.scientificName);
                              return (
                                <>
                                  {spBadges.litCount > 0 && (
                                    <span
                                      title={`收錄 ${spBadges.litCount} 本專著文獻檔案`}
                                      className="rounded bg-blue-500/12 px-1 py-0.5 font-semibold text-blue-700 dark:text-blue-300"
                                    >
                                      文獻{spBadges.litCount > 1 ? `×${spBadges.litCount}` : ''}
                                    </span>
                                  )}
                                  {spBadges.hasPlates && (
                                    <span
                                      title="配有水鳥辨識對比圖版"
                                      className="rounded bg-sky-500/15 px-1 py-0.5 font-semibold text-sky-700 dark:text-sky-300"
                                    >
                                      圖版
                                    </span>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                          {onShowSpeciesOnMap && (
                            <button
                              type="button"
                              onClick={() => onShowSpeciesOnMap(mapFocusPayload)}
                              aria-label={`於地圖顯示 ${card.zhName || card.scientificName} 香港記錄位置`}
                              title="一鍵於生態地圖顯示此物種香港觀察記錄位置"
                              className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-600 hover:text-white dark:text-emerald-300"
                            >
                              <MapPin className="h-2.5 w-2.5 shrink-0" /> 地圖
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>

                {displayedGalleryCards.length > visibleLimit && (
                  <button
                    type="button"
                    onClick={() =>
                      setVisibleLimit((n) => n + GALLERY_PAGE_STEP)
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 text-center text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
                  >
                    顯示更多物種（已顯示 {visibleLimit} /{' '}
                    {displayedGalleryCards.length.toLocaleString()} 種）
                  </button>
                )}

                {displayedGalleryCards.length === 0 && (
                  <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                    目前月份／地點或篩選條件下未見符合紀錄；可點上方「全部」檢視該類群全部物種。
                  </p>
                )}
              </section>
            ) : (
              /* ==================== CHILD TAXON DRILL-DOWN GRID (Root -> Family) ==================== */
              <section
                aria-label="下層分類節點清單"
                className="min-w-0 max-w-full space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-xs sm:p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex min-w-0 items-center gap-1.5 font-serif-editorial text-sm font-bold text-[var(--text-primary)] sm:text-base">
                    <Layers className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                    <span className="break-words">
                      {selectedNode
                        ? `轄下${
                            TREE_RANK_META[
                              TREE_RANK_META[selectedNode.rank].nextRank ||
                                'genus'
                            ].zh
                          }級類群（共 ${selectedNode.childrenKeys.length.toLocaleString()} 項 · 全量完整列出）`
                        : '選擇生物界別開始探索生命樹'}
                    </span>
                  </h3>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedNode &&
                      (selectedNode.rank === 'class' ||
                        selectedNode.rank === 'order' ||
                        selectedNode.rank === 'family') && (
                        <button
                          type="button"
                          onClick={() => setOnlyWithLiterature((v) => !v)}
                          aria-pressed={onlyWithLiterature}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                            onlyWithLiterature
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-blue-500/40 bg-blue-500/10 text-blue-800 hover:bg-blue-500/20 dark:text-blue-300'
                          }`}
                        >
                          {onlyWithLiterature ? '✓ 只看有文獻' : '只看有文獻'}
                        </button>
                      )}
                    {studyOnlyChildrenCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setHideNonHkStudy((v) => !v)}
                        aria-pressed={hideNonHkStudy}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          hideNonHkStudy
                            ? 'border-violet-600 bg-violet-600 text-white'
                            : 'border-violet-500/40 bg-violet-500/10 text-violet-800 hover:bg-violet-500/20 dark:text-violet-300'
                        }`}
                      >
                        {hideNonHkStudy
                          ? `已收埋 ${studyOnlyChildrenCount} 個非香港類群（點此顯示）`
                          : `只看香港（收埋 ${studyOnlyChildrenCount} 個非香港類群）`}
                      </button>
                    )}
                    {selectedNode && selectedNode.childrenKeys.length > 6 && (
                      <>
                        <input
                          type="search"
                          value={childFilter}
                          onChange={(e) => setChildFilter(e.target.value)}
                          placeholder="過濾本層中／拉丁名…"
                          aria-label="過濾目前分類層級子節點"
                          className="w-36 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs sm:w-44"
                        />
                        <select
                          aria-label="子節點排序"
                          value={childSort}
                          onChange={(e) =>
                            setChildSort(e.target.value as TreeChildSortMode)
                          }
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs"
                        >
                          <option value="phylo">親緣系統序</option>
                          <option value="alpha">A–Z</option>
                          <option value="count">物種數</option>
                        </select>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {visibleChildren.map((child) => {
                    const hasNote = Boolean(taxonNotesMap[child.key]);
                    const litBadges = getNodeLiteratureBadges(child);
                    const isGenus = child.rank === 'genus';
                    return (
                      <button
                        key={child.key}
                        type="button"
                        onClick={() => selectTreeNode(child.key)}
                        className="group flex min-w-0 w-full items-start justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-left transition-all hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]/30"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                              {TREE_RANK_META[child.rank].zh}
                            </span>
                            {isGenus && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/12 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300">
                                <Sparkles className="h-2.5 w-2.5" /> 點開
                                {regionMeta.zhName}圖鑑
                              </span>
                            )}
                            {child.isStudyReferenceOnly && (
                              <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-violet-700 dark:text-violet-300">
                                {child.studySourceTag || '學習專著'}
                              </span>
                            )}
                            {(child.subcladeZh || child.subcladeName) && (
                              <span
                                title={
                                  child.subcladeName
                                    ? `親緣支系：${child.subcladeZh ? `${child.subcladeZh} ` : ''}${child.subcladeName}`
                                    : undefined
                                }
                                className="max-w-full truncate rounded bg-teal-500/10 px-1.5 py-0.5 text-[9px] font-medium text-teal-800 dark:text-teal-300"
                              >
                                {child.subcladeZh || child.subcladeName}
                              </span>
                            )}
                            {hasNote && (
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800 dark:text-amber-300">
                                已記筆記
                              </span>
                            )}
                            {litBadges.litCount > 0 && (
                              <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-blue-800 dark:text-blue-300">
                                文獻{litBadges.litCount > 1 ? `×${litBadges.litCount}` : ''}
                              </span>
                            )}
                            {litBadges.keyCount > 0 && (
                              <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-700 dark:text-indigo-300">
                                檢索表 {litBadges.keyCount}
                              </span>
                            )}
                            {litBadges.hasPlates && (
                              <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-sky-800 dark:text-sky-300">
                                圖版
                              </span>
                            )}
                          </div>
                          <h4 className="mt-1.5 truncate font-serif-editorial text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)]">
                            {child.zhName || child.scientificName}
                          </h4>
                          <p className="truncate font-mono-sci text-[11px] italic text-[var(--text-muted)]">
                            {child.scientificName}
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          {child.isStudyReferenceOnly ? (
                            <>
                              <span className="inline-block whitespace-nowrap rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold text-violet-800 dark:text-violet-300">
                                {child.cnStudySpeciesCount
                                  ? `中國 ${child.cnStudySpeciesCount} 種`
                                  : '學習專著'}
                              </span>
                              <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                                點開查特徵
                              </p>
                            </>
                          ) : (
                            <>
                              <span className="inline-block whitespace-nowrap rounded-full bg-[var(--bg-surface)] px-2 py-0.5 font-mono-sci text-[11px] font-bold text-[var(--text-primary)]">
                                {child.speciesCount.toLocaleString()} 種
                              </span>
                              {!isGenus && (
                                <p className="mt-1 font-mono-sci text-[10px] text-[var(--text-muted)]">
                                  {child.childrenKeys.length} 子類群
                                </p>
                              )}
                              {child.cnStudySpeciesCount ? (
                                <p className="mt-0.5 text-[9px] font-medium text-violet-700 dark:text-violet-300">
                                  ＋中國圖鑑 {child.cnStudySpeciesCount} 種
                                </p>
                              ) : null}
                            </>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {visibleChildren.length === 0 && (
                  <div className="space-y-2 py-8 text-center text-xs text-[var(--text-muted)]">
                    <p>
                      {childFilter.trim()
                        ? `沒有符合「${childFilter}」嘅下層類群。`
                        : supportsLitFilter && onlyWithLiterature
                          ? '本層暫未載入符合「只看有文獻」嘅下層類群。'
                          : hideNonHkStudy
                            ? '目前「只看香港」已收埋本層所有非香港學習類群。'
                            : '本層暫無下層類群紀錄。'}
                    </p>
                    {(childFilter.trim() ||
                      onlyWithLiterature ||
                      hideNonHkStudy) && (
                      <button
                        type="button"
                        onClick={() => {
                          setChildFilter('');
                          setOnlyWithLiterature(false);
                          setHideNonHkStudy(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-primary)] hover:opacity-90"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        顯示全部下層類群
                      </button>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      )}

      {/* Zoomed Dragonfly Anatomy & Wing Venation Lightbox */}
      {zoomedAnatomyDiagram && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zoomedAnatomyDiagram.titleZh}
          onClick={() => setZoomedAnatomyDiagram(null)}
          className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-[var(--bg-surface)] p-3 shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                  {zoomedAnatomyDiagram.titleZh}
                </p>
                {zoomedAnatomyDiagram.captionZh && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {zoomedAnatomyDiagram.captionZh}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setZoomedAnatomyDiagram(null)}
                aria-label="關閉解剖圖解預覽"
                className="shrink-0 rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto rounded-lg bg-white p-2">
              <img
                src={zoomedAnatomyDiagram.dataUri}
                alt={zoomedAnatomyDiagram.titleZh}
                className="mx-auto max-h-[78dvh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
      {/* Zoomed Spider Plate / Morphology Diagram Lightbox */}
      {zoomedSpiderImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zoomedSpiderImage.title}
          onClick={() => setZoomedSpiderImage(null)}
          className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-[var(--bg-surface)] p-3 shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                  {zoomedSpiderImage.title}
                </p>
                {zoomedSpiderImage.subtitle && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {zoomedSpiderImage.subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setZoomedSpiderImage(null)}
                aria-label="關閉蜘蛛圖版預覽"
                className="shrink-0 rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto rounded-lg bg-white p-2">
              <img
                src={zoomedSpiderImage.dataUri}
                alt={zoomedSpiderImage.title}
                className="mx-auto max-h-[78dvh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
      {/* Taxon Notes Manager Modal (Full-text Search, Partial/All Export & Multi-file Smart Merge) */}
      {notesManagerOpen && (
        <TaxonNotesManagerModal
          notesMap={taxonNotesMap}
          onClose={() => setNotesManagerOpen(false)}
          onJumpToNode={(nodeKey) => {
            if (treeIndex?.byKey[nodeKey]) {
              selectTreeNode(nodeKey);
              const node = treeIndex.byKey[nodeKey];
              setExpandedSidebarKeys((prev) => {
                const next = new Set(prev);
                for (const anc of node.ancestorKeys) next.add(anc);
                next.add(nodeKey);
                return next;
              });
            }
          }}
          onReplaceNotesMap={(next) => {
            setTaxonNotesMap(next);
            setBackupNotice('已更新並整合分類筆記。');
          }}
          onDeleteNote={(nodeKey) =>
            setTaxonNotesMap((prev) => deletePersonalTaxonNote(prev, nodeKey))
          }
        />
      )}
    </div>
  );
}
