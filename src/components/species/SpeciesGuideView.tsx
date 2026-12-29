import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bird,
  BookOpen,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  ExternalLink,
  Filter,
  GitCompare,
  Layers,
  Loader2,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Upload,
} from 'lucide-react';
import {
  ACTIVITY_META,
  HABITAT_META,
  IUCN_META,
  MONTH_LABELS,
  TAXON_META,
} from '../../data/constants';
import {
  DEFAULT_SPECIES_FILTER,
  filterSpecies,
  type SpeciesFilterCriteria,
} from '../../data/searchAndFilter';
import {
  buildOfficialRecordForEBirdSighting,
  findDragonflyProfile,
  findHkbihProfile,
  loadBiodiversityForRegion,
  loadChordataChecklist,
  loadDragonflyGuide,
  loadEBirdHKBundle,
  loadHkbihAddedSpecies,
  loadHkbihProfiles,
  loadInsectsChecklist,
  loadTaxonomyIndex,
  mapEBirdAddedBirds,
  normalizeBinomialKey,
} from '../../services/officialChecklist';
import {
  lookupCountryMeta,
  type CustomGbifRegionBatch,
} from '../../services/regionRegistry';
import {
  getAllTagStats,
  getTagsForSpecies,
} from '../../services/speciesTagsStorage';
import {
  getSpeciesPhotoSummary,
  parseImportedPersonalSpeciesDataJson,
  serializePersonalSpeciesDataToJson,
} from '../../services/speciesPhotoProgressStorage';
import {
  buildPhylogeneticRankMaps,
  buildTreeOfLife,
} from '../../services/treeOfLifeBuilder';
import type {
  ActivityPeriod,
  BioKingdom,
  DragonflyGuideBundle,
  EBirdHKBundle,
  EBirdSightingRecord,
  EcoSpot,
  HabitatType,
  HkbihProfilesBundle,
  IUCNStatus,
  OfficialChecklistSpecies,
  Species,
  SpeciesPhotoProgressMap,
  SpeciesTagsMap,
  TaxonGroup,
  TaxonomyFilterJumpRequest,
  TaxonomyIndex,
} from '../../types/biodiversity';
import {
  IucnBadge,
  LegalBadge,
  SeasonMiniStrip,
  TaxonBadge,
  VerifiedPhotoBox,
} from '../common/Badges';

interface SpeciesGuideViewProps {
  activeRegion?: string;
  customRegionBatches?: CustomGbifRegionBatch[];
  speciesList: Species[];
  spots: EcoSpot[];
  speciesTagsMap: SpeciesTagsMap;
  photoProgressMap: SpeciesPhotoProgressMap;
  onImportPersonalBackup?: (imported: {
    speciesTags: SpeciesTagsMap;
    photoProgress: SpeciesPhotoProgressMap;
  }) => void;
  onSelectCuratedSpecies: (speciesId: string) => void;
  onSelectOfficialSpecies: (item: OfficialChecklistSpecies) => void;
  onComparePair: (leftId: string, rightId: string) => void;
  taxonomyJump?: TaxonomyFilterJumpRequest | null;
  onConsumeTaxonomyJump?: () => void;
}

const PAGE_SIZE = 60;

type PhotoFilterStatus = 'all' | 'started' | 'complete' | 'unstarted';

export function SpeciesGuideView({
  activeRegion = 'HK',
  customRegionBatches = [],
  speciesList,
  spots,
  speciesTagsMap,
  photoProgressMap,
  onImportPersonalBackup,
  onSelectCuratedSpecies,
  onSelectOfficialSpecies,
  onComparePair,
  taxonomyJump,
  onConsumeTaxonomyJump,
}: SpeciesGuideViewProps) {
  const [mode, setMode] = useState<'official' | 'curated'>('official');

  // Curated Deep-Dive filter state
  const [filters, setFilters] = useState<SpeciesFilterCriteria>(
    DEFAULT_SPECIES_FILTER
  );

  // Official AFCD + HKBIH Multi-Kingdom Taxonomic Backbone state
  const [taxIndex, setTaxIndex] = useState<TaxonomyIndex | null>(null);
  const [chordataList, setChordataList] = useState<OfficialChecklistSpecies[]>(
    []
  );
  const [insectsList, setInsectsList] = useState<OfficialChecklistSpecies[]>(
    []
  );
  const [hkbihAddedList, setHkbihAddedList] = useState<
    OfficialChecklistSpecies[]
  >([]);
  const [ebirdAddedList, setEBirdAddedList] = useState<
    OfficialChecklistSpecies[]
  >([]);
  const [ebirdBundle, setEBirdBundle] = useState<EBirdHKBundle | null>(null);
  const [showEBirdFeed, setShowEBirdFeed] = useState(false);
  const [ebirdFeedTab, setEBirdFeedTab] = useState<'notable' | 'recent'>(
    'notable'
  );
  const [hkbihProfiles, setHkbihProfiles] =
    useState<HkbihProfilesBundle | null>(null);
  const [loadingOfficial, setLoadingOfficial] = useState(true);
  const [officialError, setOfficialError] = useState<string | null>(null);

  const [selectedKingdom, setSelectedKingdom] = useState<'all' | BioKingdom>(
    'all'
  );
  const [selectedPhylum, setSelectedPhylum] = useState<string>('all');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedOrder, setSelectedOrder] = useState<string>('all');
  const [selectedSuborder, setSelectedSuborder] = useState<string>('all');
  const [selectedFamily, setSelectedFamily] = useState<string>('all');
  const [selectedSubfamily, setSelectedSubfamily] = useState<string>('all');
  const [selectedGenus, setSelectedGenus] = useState<string>('all');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [selectedPhotoStatus, setSelectedPhotoStatus] =
    useState<PhotoFilterStatus>('all');
  const [officialQuery, setOfficialQuery] = useState('');
  const [officialSortMode, setOfficialSortMode] = useState<'phylo' | 'alpha'>(
    'phylo'
  );
  const [onlyWithZh, setOnlyWithZh] = useState(false);
  const [onlyCuratedLinked, setOnlyCuratedLinked] = useState(false);
  const [onlyWithDragonflyGuide, setOnlyWithDragonflyGuide] = useState(false);
  const [onlyWithHkbih, setOnlyWithHkbih] = useState(false);
  const [onlyHkbihProtected, setOnlyHkbihProtected] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragonflyGuide, setDragonflyGuide] =
    useState<DragonflyGuideBundle | null>(null);
  const [regionSpeciesList, setRegionSpeciesList] = useState<
    OfficialChecklistSpecies[]
  >([]);
  const [loadingRegionSpecies, setLoadingRegionSpecies] = useState(false);
  const [page, setPage] = useState(1);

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

  // Load non-HK region checklist (e.g., Vietnam 499 Odonata + GBIF imports) when activeRegion changes
  useEffect(() => {
    if (activeRegion === 'HK') {
      setRegionSpeciesList([]);
      setLoadingRegionSpecies(false);
      return;
    }
    let cancelled = false;
    setLoadingRegionSpecies(true);
    setMode('official');
    setSelectedKingdom('all');
    setSelectedPhylum('all');
    setSelectedClass('all');
    setSelectedOrder('all');
    setSelectedSuborder('all');
    setSelectedFamily('all');
    setSelectedSubfamily('all');
    setSelectedGenus('all');
    setPage(1);
    loadBiodiversityForRegion(activeRegion, customSpeciesForRegion)
      .then((list) => {
        if (!cancelled) setRegionSpeciesList(list);
      })
      .catch(() => {
        if (!cancelled) setRegionSpeciesList([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingRegionSpecies(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeRegion, customSpeciesForRegion]);

  // Apply incoming taxonomic jump from SpeciesDetailModal taxonomic tree
  useEffect(() => {
    if (!taxonomyJump) return;
    setMode('official');
    setSelectedKingdom('all');
    setSelectedPhylum(taxonomyJump.phylum || 'all');
    setSelectedClass(taxonomyJump.className || 'all');
    setSelectedOrder(taxonomyJump.order || 'all');
    setSelectedSuborder(taxonomyJump.suborder || 'all');
    setSelectedFamily(taxonomyJump.family || 'all');
    setSelectedSubfamily(taxonomyJump.subfamily || 'all');
    setSelectedGenus(taxonomyJump.genus || 'all');
    setSelectedTag('all');
    setSelectedPhotoStatus('all');
    setOfficialQuery('');
    setOnlyWithZh(false);
    setOnlyCuratedLinked(false);
    setOnlyWithDragonflyGuide(false);
    setOnlyWithHkbih(false);
    setOnlyHkbihProtected(false);
    setShowAdvancedFilters(true);
    setPage(1);
    onConsumeTaxonomyJump?.();
  }, [taxonomyJump, onConsumeTaxonomyJump]);

  const curatedById = useMemo(
    () => new Map(speciesList.map((s) => [s.id, s])),
    [speciesList]
  );

  useEffect(() => {
    let cancelled = false;
    setLoadingOfficial(true);
    setOfficialError(null);

    Promise.all([
      loadTaxonomyIndex(),
      loadChordataChecklist(),
      loadInsectsChecklist(),
      loadHkbihAddedSpecies().catch(() => [] as OfficialChecklistSpecies[]),
      loadDragonflyGuide().catch(() => null),
      loadEBirdHKBundle().catch(() => null),
    ])
      .then(([idx, chordates, insects, hkbihAdded, dfGuide, ebBundle]) => {
        if (cancelled) return;
        setTaxIndex(idx);
        setChordataList(chordates);
        setInsectsList(insects);
        setHkbihAddedList(hkbihAdded);
        setDragonflyGuide(dfGuide);
        setEBirdBundle(ebBundle);
        setEBirdAddedList(ebBundle ? mapEBirdAddedBirds(ebBundle) : []);
        if (
          ebBundle &&
          ebBundle.notableSightings.length === 0 &&
          ebBundle.recentSightings.length > 0
        ) {
          setEBirdFeedTab('recent');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setOfficialError(
            err instanceof Error ? err.message : '未能載入漁護署官方名錄'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingOfficial(false);
      });

    // Background-load HKBIH detailed profiles for badges & legal filter without delaying list paint
    loadHkbihProfiles()
      .then((bundle) => {
        if (!cancelled) setHkbihProfiles(bundle);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  // Combined official multi-kingdom biodiversity list for the active region (HK or VN / GBIF country)
  const rawAllOfficialSpecies = useMemo<OfficialChecklistSpecies[]>(() => {
    if (activeRegion !== 'HK') {
      return regionSpeciesList;
    }
    const base: OfficialChecklistSpecies[] = [
      ...chordataList.map((c) => ({
        ...c,
        kingdom: 'Animalia' as BioKingdom,
        kingdomZh: '動物界',
        regionCode: 'HK',
      })),
      ...insectsList.map((i) => ({
        ...i,
        kingdom: 'Animalia' as BioKingdom,
        kingdomZh: '動物界',
        regionCode: 'HK',
      })),
      ...hkbihAddedList.map((h) => ({ ...h, regionCode: 'HK' })),
      ...ebirdAddedList.map((e) => ({ ...e, regionCode: 'HK' })),
    ];
    if (customSpeciesForRegion.length === 0) return base;
    const seen = new Set(base.map((s) => normalizeBinomialKey(s.scientificName)));
    const extras = customSpeciesForRegion.filter((s) => {
      const b = normalizeBinomialKey(s.scientificName);
      if (!b || seen.has(b)) return false;
      seen.add(b);
      return true;
    });
    return [...base, ...extras];
  }, [
    activeRegion,
    regionSpeciesList,
    chordataList,
    insectsList,
    hkbihAddedList,
    ebirdAddedList,
    customSpeciesForRegion,
  ]);

  // Shared Tree of Life phylogenetic order maps across all 15,815+ HK species (Clements/eBird + Misof 2014 + AFCD + APG IV)
  const phyloMaps = useMemo(() => {
    const ebirdOrderBySci: Record<string, number> = {};
    if (ebirdBundle?.bySci) {
      for (const [sci, meta] of Object.entries(ebirdBundle.bySci)) {
        if (typeof meta?.o === 'number') {
          ebirdOrderBySci[sci.toLowerCase()] = meta.o;
        }
      }
    }
    const idx = buildTreeOfLife(rawAllOfficialSpecies, { ebirdOrderBySci });
    return buildPhylogeneticRankMaps(idx);
  }, [rawAllOfficialSpecies, ebirdBundle]);

  // Default phylogenetic ordering applied cleanly across the entire Species Guide catalog
  const allOfficialSpecies = useMemo<OfficialChecklistSpecies[]>(() => {
    if (officialSortMode === 'alpha') {
      return [...rawAllOfficialSpecies].sort((a, b) =>
        a.scientificName.localeCompare(b.scientificName)
      );
    }
    return [...rawAllOfficialSpecies].sort((a, b) => {
      const oa = phyloMaps.speciesOrderById.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const ob = phyloMaps.speciesOrderById.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      if (oa !== ob) return oa - ob;
      return a.scientificName.localeCompare(b.scientificName);
    });
  }, [rawAllOfficialSpecies, phyloMaps, officialSortMode]);

  const uniqueNotableSightings = useMemo<EBirdSightingRecord[]>(() => {
    if (!ebirdBundle) return [];
    const seen = new Set<string>();
    const out: EBirdSightingRecord[] = [];
    for (const s of ebirdBundle.notableSightings) {
      const key = `${s.speciesCode}|${s.locId}|${s.obsDt.slice(0, 10)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(s);
    }
    return out;
  }, [ebirdBundle]);

  function handleOpenEBirdFeedSpecies(sighting: EBirdSightingRecord) {
    const exact = sighting.sciName.trim().toLowerCase();
    const bin = normalizeBinomialKey(sighting.sciName);
    const hit = allOfficialSpecies.find(
      (m) =>
        m.ebirdSpeciesCode === sighting.speciesCode ||
        m.scientificName.trim().toLowerCase() === exact ||
        normalizeBinomialKey(m.scientificName) === bin
    );
    if (hit) {
      onSelectOfficialSpecies(hit);
      return;
    }
    onSelectOfficialSpecies(
      buildOfficialRecordForEBirdSighting(sighting, ebirdBundle)
    );
  }

  const kingdomCounts = useMemo(() => {
    const counts: Record<'all' | BioKingdom, number> = {
      all: allOfficialSpecies.length,
      Animalia: 0,
      Plantae: 0,
      Algae: 0,
      Fungi: 0,
    };
    for (const item of allOfficialSpecies) {
      const k = (item.kingdom || 'Animalia') as BioKingdom;
      counts[k] = (counts[k] || 0) + 1;
    }
    return counts;
  }, [allOfficialSpecies]);

  const kingdomScopedSpecies = useMemo(() => {
    if (selectedKingdom === 'all') return allOfficialSpecies;
    return allOfficialSpecies.filter(
      (item) => (item.kingdom || 'Animalia') === selectedKingdom
    );
  }, [allOfficialSpecies, selectedKingdom]);

  const availablePhyla = useMemo(() => {
    const map = new Map<string, { name: string; zh: string; count: number }>();
    for (const item of kingdomScopedSpecies) {
      if (!item.phylum) continue;
      const existing = map.get(item.phylum);
      if (existing) {
        existing.count++;
        if (!existing.zh && item.phylumZh) existing.zh = item.phylumZh;
      } else {
        map.set(item.phylum, {
          name: item.phylum,
          zh: item.phylumZh || item.phylum,
          count: 1,
        });
      }
    }
    return [...map.values()].sort((a, b) => {
      if (officialSortMode === 'phylo') {
        const oa =
          phyloMaps.rankOrderByName.phylum.get(a.name.toLowerCase()) ??
          Number.MAX_SAFE_INTEGER;
        const ob =
          phyloMaps.rankOrderByName.phylum.get(b.name.toLowerCase()) ??
          Number.MAX_SAFE_INTEGER;
        if (oa !== ob) return oa - ob;
      }
      return a.name.localeCompare(b.name);
    });
  }, [kingdomScopedSpecies, phyloMaps, officialSortMode]);

  const availableClasses = useMemo(() => {
    const map = new Map<
      string,
      { name: string; zh: string; phylumName: string; count: number }
    >();
    for (const item of kingdomScopedSpecies) {
      if (selectedPhylum !== 'all' && item.phylum !== selectedPhylum) continue;
      if (!item.className) continue;
      const existing = map.get(item.className);
      if (existing) {
        existing.count++;
        if (!existing.zh && item.classZh) existing.zh = item.classZh;
      } else {
        map.set(item.className, {
          name: item.className,
          zh: item.classZh || item.className,
          phylumName: item.phylum,
          count: 1,
        });
      }
    }
    return [...map.values()].sort((a, b) => {
      if (officialSortMode === 'phylo') {
        const oa =
          phyloMaps.rankOrderByName.class.get(a.name.toLowerCase()) ??
          Number.MAX_SAFE_INTEGER;
        const ob =
          phyloMaps.rankOrderByName.class.get(b.name.toLowerCase()) ??
          Number.MAX_SAFE_INTEGER;
        if (oa !== ob) return oa - ob;
      }
      return a.name.localeCompare(b.name);
    });
  }, [kingdomScopedSpecies, selectedPhylum, phyloMaps, officialSortMode]);

  const availableOrders = useMemo(() => {
    const map = new Map<string, { name: string; zh: string; count: number }>();
    for (const item of kingdomScopedSpecies) {
      if (selectedPhylum !== 'all' && item.phylum !== selectedPhylum) continue;
      if (selectedClass !== 'all' && item.className !== selectedClass) continue;
      if (!item.order) continue;
      const existing = map.get(item.order);
      if (existing) {
        existing.count++;
        if (!existing.zh && item.orderZh) existing.zh = item.orderZh;
      } else {
        map.set(item.order, {
          name: item.order,
          zh: item.orderZh || '',
          count: 1,
        });
      }
    }
    return [...map.values()].sort((a, b) => {
      if (officialSortMode === 'phylo') {
        const oa =
          phyloMaps.rankOrderByName.order.get(a.name.toLowerCase()) ??
          Number.MAX_SAFE_INTEGER;
        const ob =
          phyloMaps.rankOrderByName.order.get(b.name.toLowerCase()) ??
          Number.MAX_SAFE_INTEGER;
        if (oa !== ob) return oa - ob;
      }
      return a.name.localeCompare(b.name);
    });
  }, [kingdomScopedSpecies, selectedPhylum, selectedClass, phyloMaps, officialSortMode]);

  const availableSuborders = useMemo(() => {
    const map = new Map<string, { name: string; zh: string; count: number }>();
    for (const item of kingdomScopedSpecies) {
      if (selectedPhylum !== 'all' && item.phylum !== selectedPhylum) continue;
      if (selectedClass !== 'all' && item.className !== selectedClass) continue;
      if (selectedOrder !== 'all' && item.order !== selectedOrder) continue;
      const sub = item.suborder?.trim();
      if (!sub) continue;
      const existing = map.get(sub);
      if (existing) {
        existing.count++;
        if (!existing.zh && item.suborderZh) existing.zh = item.suborderZh;
      } else {
        map.set(sub, { name: sub, zh: item.suborderZh || '', count: 1 });
      }
    }
    return [...map.values()].sort((a, b) => {
      if (officialSortMode === 'phylo') {
        const oa =
          phyloMaps.suborderOrderByName.get(a.name.toLowerCase()) ??
          Number.MAX_SAFE_INTEGER;
        const ob =
          phyloMaps.suborderOrderByName.get(b.name.toLowerCase()) ??
          Number.MAX_SAFE_INTEGER;
        if (oa !== ob) return oa - ob;
      }
      return a.name.localeCompare(b.name);
    });
  }, [kingdomScopedSpecies, selectedPhylum, selectedClass, selectedOrder, phyloMaps, officialSortMode]);

  const availableFamilies = useMemo(() => {
    const map = new Map<string, { name: string; zh: string; count: number }>();
    for (const item of kingdomScopedSpecies) {
      if (selectedPhylum !== 'all' && item.phylum !== selectedPhylum) continue;
      if (selectedClass !== 'all' && item.className !== selectedClass) continue;
      if (selectedOrder !== 'all' && item.order !== selectedOrder) continue;
      if (
        selectedSuborder !== 'all' &&
        (item.suborder?.trim() || '') !== selectedSuborder
      )
        continue;
      if (!item.family) continue;
      const existing = map.get(item.family);
      if (existing) {
        existing.count++;
        if (!existing.zh && item.familyZh) existing.zh = item.familyZh;
      } else {
        map.set(item.family, {
          name: item.family,
          zh: item.familyZh || '',
          count: 1,
        });
      }
    }
    return [...map.values()].sort((a, b) => {
      if (officialSortMode === 'phylo') {
        const oa =
          phyloMaps.rankOrderByName.family.get(a.name.toLowerCase()) ??
          Number.MAX_SAFE_INTEGER;
        const ob =
          phyloMaps.rankOrderByName.family.get(b.name.toLowerCase()) ??
          Number.MAX_SAFE_INTEGER;
        if (oa !== ob) return oa - ob;
      }
      return a.name.localeCompare(b.name);
    });
  }, [
    kingdomScopedSpecies,
    selectedPhylum,
    selectedClass,
    selectedOrder,
    selectedSuborder,
    phyloMaps,
    officialSortMode,
  ]);

  const isSubfamilyFilterEnabled =
    selectedOrder !== 'all' ||
    selectedSuborder !== 'all' ||
    selectedFamily !== 'all';

  const availableSubfamilies = useMemo(() => {
    if (!isSubfamilyFilterEnabled) return [];
    const map = new Map<string, { name: string; zh: string; count: number }>();
    for (const item of kingdomScopedSpecies) {
      if (selectedPhylum !== 'all' && item.phylum !== selectedPhylum) continue;
      if (selectedClass !== 'all' && item.className !== selectedClass) continue;
      if (selectedOrder !== 'all' && item.order !== selectedOrder) continue;
      if (
        selectedSuborder !== 'all' &&
        (item.suborder?.trim() || '') !== selectedSuborder
      )
        continue;
      if (selectedFamily !== 'all' && item.family !== selectedFamily) continue;
      const sf = item.subfamily?.trim();
      if (!sf) continue;
      const existing = map.get(sf);
      if (existing) {
        existing.count++;
        if (!existing.zh && item.subfamilyZh) existing.zh = item.subfamilyZh;
      } else {
        map.set(sf, { name: sf, zh: item.subfamilyZh || '', count: 1 });
      }
    }
    return [...map.values()].sort((a, b) => {
      if (officialSortMode === 'phylo') {
        const oa =
          phyloMaps.subfamilyOrderByName.get(a.name.toLowerCase()) ??
          Number.MAX_SAFE_INTEGER;
        const ob =
          phyloMaps.subfamilyOrderByName.get(b.name.toLowerCase()) ??
          Number.MAX_SAFE_INTEGER;
        if (oa !== ob) return oa - ob;
      }
      return a.name.localeCompare(b.name);
    });
  }, [
    kingdomScopedSpecies,
    isSubfamilyFilterEnabled,
    selectedPhylum,
    selectedClass,
    selectedOrder,
    selectedSuborder,
    selectedFamily,
    phyloMaps,
    officialSortMode,
  ]);

  // Genus filter activates once an Order, Suborder, Family or Subfamily is chosen (or within Plantae/Algae/Fungi)
  const isGenusFilterEnabled =
    selectedOrder !== 'all' ||
    selectedSuborder !== 'all' ||
    selectedFamily !== 'all' ||
    selectedSubfamily !== 'all' ||
    selectedKingdom === 'Plantae' ||
    selectedKingdom === 'Algae' ||
    selectedKingdom === 'Fungi';

  const availableGenera = useMemo(() => {
    if (!isGenusFilterEnabled) return [];
    const map = new Map<string, { name: string; zh: string; count: number }>();
    for (const item of kingdomScopedSpecies) {
      if (selectedPhylum !== 'all' && item.phylum !== selectedPhylum) continue;
      if (selectedClass !== 'all' && item.className !== selectedClass) continue;
      if (selectedOrder !== 'all' && item.order !== selectedOrder) continue;
      if (
        selectedSuborder !== 'all' &&
        (item.suborder?.trim() || '') !== selectedSuborder
      )
        continue;
      if (selectedFamily !== 'all' && item.family !== selectedFamily) continue;
      if (
        selectedSubfamily !== 'all' &&
        (item.subfamily?.trim() || '') !== selectedSubfamily
      )
        continue;
      const g = item.genus;
      if (!g) continue;
      const existing = map.get(g);
      if (existing) {
        existing.count++;
        if (!existing.zh && item.genusZh) existing.zh = item.genusZh;
      } else {
        map.set(g, { name: g, zh: item.genusZh || '', count: 1 });
      }
    }
    return [...map.values()].sort((a, b) => {
      if (officialSortMode === 'phylo') {
        const oa =
          phyloMaps.genusOrderByName.get(a.name.toLowerCase()) ??
          Number.MAX_SAFE_INTEGER;
        const ob =
          phyloMaps.genusOrderByName.get(b.name.toLowerCase()) ??
          Number.MAX_SAFE_INTEGER;
        if (oa !== ob) return oa - ob;
      }
      return a.name.localeCompare(b.name);
    });
  }, [
    kingdomScopedSpecies,
    isGenusFilterEnabled,
    selectedPhylum,
    selectedClass,
    selectedOrder,
    selectedSuborder,
    selectedFamily,
    selectedSubfamily,
    phyloMaps,
    officialSortMode,
  ]);

  const allTagStats = useMemo(
    () => getAllTagStats(speciesTagsMap),
    [speciesTagsMap]
  );

  const filteredOfficial = useMemo(() => {
    const q = officialQuery.trim().toLowerCase();
    return kingdomScopedSpecies.filter((item) => {
      if (selectedPhylum !== 'all' && item.phylum !== selectedPhylum)
        return false;
      if (selectedClass !== 'all' && item.className !== selectedClass)
        return false;
      if (selectedOrder !== 'all' && item.order !== selectedOrder) return false;
      if (
        selectedSuborder !== 'all' &&
        (item.suborder?.trim() || '') !== selectedSuborder
      )
        return false;
      if (selectedFamily !== 'all' && item.family !== selectedFamily)
        return false;
      if (
        selectedSubfamily !== 'all' &&
        (item.subfamily?.trim() || '') !== selectedSubfamily
      )
        return false;
      if (selectedGenus !== 'all' && item.genus !== selectedGenus) return false;

      if (selectedTag !== 'all') {
        const tags = getTagsForSpecies(speciesTagsMap, item.scientificName);
        if (selectedTag === '__any__') {
          if (tags.length === 0) return false;
        } else if (!tags.includes(selectedTag)) {
          return false;
        }
      }

      if (selectedPhotoStatus !== 'all') {
        const summary = getSpeciesPhotoSummary(
          photoProgressMap,
          item.scientificName,
          {
            kingdom: item.kingdom,
            order: item.order,
            className: item.className,
            hkbihGroupId: item.hkbihGroupId,
          }
        );
        if (selectedPhotoStatus === 'started' && summary.completed === 0)
          return false;
        if (selectedPhotoStatus === 'complete' && !summary.isComplete)
          return false;
        if (selectedPhotoStatus === 'unstarted' && summary.completed > 0)
          return false;
      }

      if (onlyWithZh && !item.zhName) return false;
      if (onlyCuratedLinked && !item.curatedSpeciesId) return false;
      if (onlyWithDragonflyGuide) {
        if (item.order !== 'Odonata' || !dragonflyGuide) return false;
        if (!findDragonflyProfile(dragonflyGuide, item.scientificName, item.zhName)) {
          return false;
        }
      }
      if (onlyWithHkbih) {
        const hasHkbih =
          item.sourceKind === 'hkbih' ||
          (hkbihProfiles != null &&
            findHkbihProfile(
              hkbihProfiles,
              item.scientificName,
              item.hkbihSpeciesId
            ) !== null);
        if (!hasHkbih) return false;
      }
      if (onlyHkbihProtected) {
        const prof = hkbihProfiles
          ? findHkbihProfile(
              hkbihProfiles,
              item.scientificName,
              item.hkbihSpeciesId
            )
          : null;
        const isProtected =
          item.hkbihHasCap ||
          Boolean(prof?.c170 || prof?.c586 || prof?.c96);
        if (!isProtected) return false;
      }

      if (q) {
        const tags = getTagsForSpecies(speciesTagsMap, item.scientificName);
        const synText = (item.synonyms ?? []).join(' ');
        const vnDistText = item.regionDistribution
          ? `${item.regionDistribution.north || ''} ${item.regionDistribution.central || ''} ${item.regionDistribution.south || ''}`
          : '';
        const hay = `${item.scientificName} ${item.zhName} ${item.zhNameTw || ''} ${item.enName} ${synText} ${vnDistText} ${item.iucnCategory || ''} ${item.kingdomZh || ''} ${item.hkbihGroupZh || ''} ${item.plantTypeZh || ''} ${item.order} ${item.orderZh} ${item.suborder || ''} ${item.suborderZh || ''} ${item.superfamily || ''} ${item.superfamilyZh || ''} ${item.family} ${item.familyZh} ${item.subfamily || ''} ${item.subfamilyZh || ''} ${item.genus} ${item.genusZh} ${item.authority || ''} ${tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    kingdomScopedSpecies,
    selectedPhylum,
    selectedClass,
    selectedOrder,
    selectedSuborder,
    selectedFamily,
    selectedSubfamily,
    selectedGenus,
    selectedTag,
    selectedPhotoStatus,
    speciesTagsMap,
    photoProgressMap,
    onlyWithZh,
    onlyCuratedLinked,
    onlyWithDragonflyGuide,
    onlyWithHkbih,
    onlyHkbihProtected,
    dragonflyGuide,
    hkbihProfiles,
    officialQuery,
  ]);

  const photographedInFilteredCount = useMemo(() => {
    let count = 0;
    for (const item of filteredOfficial) {
      const summary = getSpeciesPhotoSummary(
        photoProgressMap,
        item.scientificName,
        {
          kingdom: item.kingdom,
          order: item.order,
          className: item.className,
          hkbihGroupId: item.hkbihGroupId,
        }
      );
      if (summary.completed > 0) count++;
    }
    return count;
  }, [filteredOfficial, photoProgressMap]);

  const activeAdvancedFilterCount = useMemo(() => {
    let count = 0;
    if (selectedPhylum !== 'all') count++;
    if (selectedClass !== 'all') count++;
    if (selectedOrder !== 'all') count++;
    if (selectedSuborder !== 'all') count++;
    if (selectedFamily !== 'all') count++;
    if (selectedSubfamily !== 'all') count++;
    if (selectedGenus !== 'all') count++;
    if (selectedTag !== 'all') count++;
    if (selectedPhotoStatus !== 'all') count++;
    if (onlyWithZh) count++;
    if (onlyCuratedLinked) count++;
    if (onlyWithDragonflyGuide) count++;
    if (onlyWithHkbih) count++;
    if (onlyHkbihProtected) count++;
    return count;
  }, [
    selectedPhylum,
    selectedClass,
    selectedOrder,
    selectedSuborder,
    selectedFamily,
    selectedSubfamily,
    selectedGenus,
    selectedTag,
    selectedPhotoStatus,
    onlyWithZh,
    onlyCuratedLinked,
    onlyWithDragonflyGuide,
    onlyWithHkbih,
    onlyHkbihProtected,
  ]);

  // Reset pagination whenever official filters change
  useEffect(() => {
    setPage(1);
  }, [
    selectedKingdom,
    selectedPhylum,
    selectedClass,
    selectedOrder,
    selectedSuborder,
    selectedFamily,
    selectedSubfamily,
    selectedGenus,
    selectedTag,
    selectedPhotoStatus,
    onlyWithZh,
    onlyCuratedLinked,
    onlyWithDragonflyGuide,
    onlyWithHkbih,
    onlyHkbihProtected,
    officialQuery,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredOfficial.length / PAGE_SIZE));
  const paginatedOfficial = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredOfficial.slice(start, start + PAGE_SIZE);
  }, [filteredOfficial, page]);

  // Curated filtered list
  const filteredCurated = useMemo(
    () => filterSpecies(speciesList, filters),
    [speciesList, filters]
  );

  const activeCuratedFilterCount = useMemo(() => {
    let count = 0;
    if (filters.query.trim()) count++;
    if (filters.taxonGroup !== 'all') count++;
    if (filters.habitat !== 'all') count++;
    if (filters.iucn !== 'all') count++;
    if (filters.protectedCap170Only) count++;
    if (filters.protectedCap586Only) count++;
    if (filters.month !== 'all') count++;
    if (filters.activity !== 'all') count++;
    if (filters.spotId !== 'all') count++;
    return count;
  }, [filters]);

  function resetOfficialFilters() {
    setSelectedKingdom('all');
    setSelectedPhylum('all');
    setSelectedClass('all');
    setSelectedOrder('all');
    setSelectedSuborder('all');
    setSelectedFamily('all');
    setSelectedSubfamily('all');
    setSelectedGenus('all');
    setSelectedTag('all');
    setSelectedPhotoStatus('all');
    setOfficialQuery('');
    setOnlyWithZh(false);
    setOnlyCuratedLinked(false);
    setOnlyWithDragonflyGuide(false);
    setOnlyWithHkbih(false);
    setOnlyHkbihProtected(false);
    setPage(1);
  }

  function handleExportPersonalBackup() {
    const json = serializePersonalSpeciesDataToJson(
      speciesTagsMap,
      photoProgressMap
    );
    const stamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hk-bioatlas-tags-photos-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice('已匯出個人 Tag 與拍攝進度 JSON 備份。');
  }

  function handleImportBackupFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !onImportPersonalBackup) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = parseImportedPersonalSpeciesDataJson(
          String(reader.result ?? '')
        );
        onImportPersonalBackup(imported);
        const tagSpecies = Object.keys(imported.speciesTags).length;
        const photoSpecies = Object.keys(imported.photoProgress).length;
        setBackupNotice(
          `成功合併匯入：${tagSpecies} 種物種標籤、${photoSpecies} 種拍攝進度。`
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

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Compact Top Mode Switcher Bar */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 shadow-xs sm:px-4 sm:py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-1.5 font-serif-editorial text-base font-bold text-[var(--text-primary)] sm:text-lg">
              <Layers className="h-4 w-4 shrink-0 text-[var(--accent-primary)] sm:h-5 sm:w-5" />
              {activeRegion === 'HK'
                ? '香港官方物種名錄與圖鑑'
                : `${regionMeta.flag} ${regionMeta.zhName}物種名錄與圖鑑`}
            </h2>
            <p className="mt-0.5 hidden text-xs text-[var(--text-muted)] sm:block">
              {activeRegion === 'HK'
                ? '整合漁護署官方名錄、《香港昆蟲名錄 第二版》、HKBIH 全 15 大多界物種資料庫及 eBird 香港鳥類資料'
                : `目前顯示 ${regionMeta.zhName}（${regionMeta.code}）收錄名錄，並即時接駁 iNaturalist（place_id=${regionMeta.inatPlaceId ?? '全球'}）與 GBIF（country=${regionMeta.gbifCountryCode}）`}
            </p>
          </div>

          <div className="inline-flex w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5 sm:w-auto sm:p-1">
            <button
              type="button"
              onClick={() => setMode('official')}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors sm:flex-initial sm:px-3 ${
                mode === 'official'
                  ? 'bg-[var(--accent-primary)] text-white shadow-xs dark:text-[#0c1210]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span>官方名錄</span>
              <span className="font-mono-sci opacity-90">
                (
                {allOfficialSpecies.length > 0
                  ? allOfficialSpecies.length.toLocaleString()
                  : taxIndex
                    ? taxIndex.totalAnimaliaSpecies.toLocaleString()
                    : '…'}
                )
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMode('curated')}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors sm:flex-initial sm:px-3 ${
                mode === 'curated'
                  ? 'bg-[var(--accent-primary)] text-white shadow-xs dark:text-[#0c1210]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>深度導賞 ({speciesList.length})</span>
            </button>
          </div>
        </div>
      </section>

      {/* ==================== OFFICIAL TAXONOMIC BACKBONE MODE ==================== */}
      {mode === 'official' && (
        <div className="space-y-3">
          {/* Collapsible Hong Kong 14-Day eBird Sightings & Notable Rare Birds Drawer */}
          {ebirdBundle &&
            (ebirdBundle.recentSightings.length > 0 ||
              ebirdBundle.notableSightings.length > 0) && (
              <section
                aria-label="香港近 14 日 eBird 鳥訊與罕鳥"
                className="rounded-xl border border-sky-500/30 bg-[var(--bg-surface)] shadow-xs overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setShowEBirdFeed((v) => !v)}
                  aria-expanded={showEBirdFeed}
                  className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-sky-500/5 sm:px-4"
                >
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <Bird className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                    <span className="font-bold text-[var(--text-primary)]">
                      香港近 {ebirdBundle.recentWindowDays} 日 eBird 鳥訊與罕鳥
                    </span>
                    <span className="rounded-full bg-sky-500/15 px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                      近期 {ebirdBundle.recentSightings.length} 種
                    </span>
                    {ebirdBundle.stats.notableSpeciesCount > 0 && (
                      <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                        罕鳥 {ebirdBundle.stats.notableSpeciesCount} 種
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                    <span className="hidden font-mono-sci sm:inline">
                      更新 {ebirdBundle.generatedAt.slice(0, 10)}
                    </span>
                    {showEBirdFeed ? (
                      <ChevronUp className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                    )}
                  </div>
                </button>

                {showEBirdFeed && (
                  <div className="border-t border-[var(--border-subtle)] px-3 py-3 space-y-2.5 sm:px-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setEBirdFeedTab('notable')}
                          className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                            ebirdFeedTab === 'notable'
                              ? 'bg-amber-600 text-white'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          罕鳥通報 Notable ({uniqueNotableSightings.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setEBirdFeedTab('recent')}
                          className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                            ebirdFeedTab === 'recent'
                              ? 'bg-sky-600 text-white'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          全部近期目擊 Recent ({ebirdBundle.recentSightings.length})
                        </button>
                      </div>

                      <a
                        href={ebirdBundle.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:underline dark:text-sky-300"
                      >
                        eBird 香港主頁 <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>

                    <div className="grid max-h-72 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                      {(ebirdFeedTab === 'notable'
                        ? uniqueNotableSightings
                        : ebirdBundle.recentSightings
                      )
                        .slice(0, 60)
                        .map((s) => (
                          <button
                            key={`${ebirdFeedTab}-${s.speciesCode}-${s.subId}-${s.locId}`}
                            type="button"
                            onClick={() => handleOpenEBirdFeedSpecies(s)}
                            className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-left transition-colors hover:border-sky-500 hover:bg-sky-500/5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="truncate text-xs font-bold text-[var(--text-primary)]">
                                  {s.comNameZh || s.comNameEn || s.sciName}
                                </span>
                                {s.isNotable && (
                                  <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.2 text-[9px] font-bold text-amber-800 dark:text-amber-300">
                                    罕鳥
                                  </span>
                                )}
                              </div>
                              <p className="truncate font-mono-sci text-[10px] italic text-[var(--text-muted)]">
                                {s.sciName}
                              </p>
                              <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-[var(--text-secondary)]">
                                <MapPin className="h-2.5 w-2.5 shrink-0 text-sky-600 dark:text-sky-400" />
                                <span className="truncate">{s.locName}</span>
                              </p>
                            </div>
                            <div className="shrink-0 text-right font-mono-sci text-[10px] text-[var(--text-muted)]">
                              <div>{s.obsDt.slice(5, 10)}</div>
                              {s.howMany != null && <div>×{s.howMany}</div>}
                            </div>
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </section>
            )}

          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-xs sm:p-4">
            {/* Row 1: Search + Advanced Filter Toggle + Live Match & Photo Count */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={officialQuery}
                  onChange={(e) => setOfficialQuery(e.target.value)}
                  placeholder="搜尋學名／中文／英文／科／屬／Tag…"
                  aria-label="搜尋官方物種名錄"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowAdvancedFilters((v) => !v)}
                aria-expanded={showAdvancedFilters}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  showAdvancedFilters || activeAdvancedFilterCount > 0
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>進階篩選</span>
                {activeAdvancedFilterCount > 0 && (
                  <span className="rounded-full bg-[var(--accent-primary)] px-1.5 py-0.2 font-mono-sci text-[10px] text-white dark:text-[#0c1210]">
                    {activeAdvancedFilterCount}
                  </span>
                )}
                {showAdvancedFilters ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {/* Row 2: Multi-Kingdom Switcher Pills (動物界 / 植物界 / 海藻 / 真菌界) */}
            {allOfficialSpecies.length > 0 && (
              <div
                role="group"
                aria-label="生物界別切換"
                className="mt-2 flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5"
              >
                {(
                  [
                    { id: 'all' as const, label: '全部生物' },
                    { id: 'Animalia' as const, label: '動物界' },
                    { id: 'Plantae' as const, label: '植物界' },
                    { id: 'Algae' as const, label: '海藻' },
                    { id: 'Fungi' as const, label: '真菌界' },
                  ] as const
                )
                  .filter((k) => k.id === 'all' || kingdomCounts[k.id] > 0)
                  .map((k) => {
                    const active = selectedKingdom === k.id;
                    return (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => {
                          setSelectedKingdom(k.id);
                          setSelectedPhylum('all');
                          setSelectedClass('all');
                          setSelectedOrder('all');
                          setSelectedSuborder('all');
                          setSelectedFamily('all');
                          setSelectedSubfamily('all');
                          setSelectedGenus('all');
                        }}
                        className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                        }`}
                      >
                        {k.label} ({kingdomCounts[k.id].toLocaleString()})
                      </button>
                    );
                  })}
              </div>
            )}

            {/* Row 3: Single-line Horizontal Scrollable Class / Taxon Group Quick Pills */}
            {availableClasses.length > 0 && (
              <div className="mt-1.5 flex items-center gap-2">
                <div className="flex min-w-0 flex-1 flex-nowrap gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPhylum('all');
                      setSelectedClass('all');
                      setSelectedOrder('all');
                      setSelectedSuborder('all');
                      setSelectedFamily('all');
                      setSelectedSubfamily('all');
                      setSelectedGenus('all');
                    }}
                    className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      selectedPhylum === 'all' && selectedClass === 'all'
                        ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                    }`}
                  >
                    全部類群 ({kingdomScopedSpecies.length.toLocaleString()})
                  </button>
                  {availableClasses.map((cls) => {
                    const active = selectedClass === cls.name;
                    return (
                      <button
                        key={`${cls.phylumName}-${cls.name}`}
                        type="button"
                        onClick={() => {
                          setSelectedPhylum(cls.phylumName);
                          setSelectedClass(cls.name);
                          setSelectedOrder('all');
                          setSelectedSuborder('all');
                          setSelectedFamily('all');
                          setSelectedSubfamily('all');
                          setSelectedGenus('all');
                        }}
                        className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                        }`}
                      >
                        {cls.zh} ({cls.count.toLocaleString()})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Compact Status Bar: Matched Count, Photographed Count & Reset */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-mono-sci font-semibold text-[var(--accent-primary)]">
                  {activeRegion !== 'HK'
                    ? `${regionMeta.flag} ${regionMeta.zhName} · `
                    : ''}
                  {loadingRegionSpecies
                    ? '載入地區名錄中…'
                    : `符合 ${filteredOfficial.length.toLocaleString()} 種`}
                </span>
                {photographedInFilteredCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 font-mono-sci font-semibold text-emerald-700 dark:text-emerald-300">
                    <Camera className="h-3 w-3" /> 已拍 {photographedInFilteredCount} 種
                  </span>
                )}
                {!showAdvancedFilters && selectedOrder !== 'all' && (
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[var(--text-secondary)]">
                    目：{selectedOrder}
                    {selectedSuborder !== 'all' ? ` › ${selectedSuborder}` : ''}
                    {selectedFamily !== 'all' ? ` › ${selectedFamily}` : ''}
                    {selectedSubfamily !== 'all' ? ` › ${selectedSubfamily}` : ''}
                    {selectedGenus !== 'all' ? ` › ${selectedGenus}` : ''}
                  </span>
                )}
                {!showAdvancedFilters && selectedTag !== 'all' && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/12 px-2 py-0.5 font-medium text-sky-700 dark:text-sky-300">
                    <Tag className="h-2.5 w-2.5" />
                    {selectedTag === '__any__' ? '已標記 Tag' : `#${selectedTag}`}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  aria-label="物種名錄排序方式"
                  value={officialSortMode}
                  onChange={(e) => {
                    setOfficialSortMode(e.target.value as 'phylo' | 'alpha');
                    setPage(1);
                  }}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)]"
                >
                  <option value="phylo">排序：親緣系統序</option>
                  <option value="alpha">排序：學名 A–Z</option>
                </select>
                {(activeAdvancedFilterCount > 0 || officialQuery) && (
                  <button
                    type="button"
                    onClick={resetOfficialFilters}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                  >
                    <RotateCcw className="h-3 w-3" /> 重設
                  </button>
                )}
              </div>
            </div>

            {/* Collapsible Compact Advanced Taxonomic + Tag + Photo Filters */}
            {showAdvancedFilters && (
              <div className="mt-3 space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  <select
                    aria-label="門 Phylum 篩選"
                    value={selectedPhylum}
                    onChange={(e) => {
                      setSelectedPhylum(e.target.value);
                      setSelectedClass('all');
                      setSelectedOrder('all');
                      setSelectedSuborder('all');
                      setSelectedFamily('all');
                      setSelectedSubfamily('all');
                      setSelectedGenus('all');
                    }}
                    className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="all">全部門 (Phylum · {availablePhyla.length})</option>
                    {availablePhyla.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.zh} {p.name} ({p.count.toLocaleString()})
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="綱 Class 篩選"
                    value={selectedClass}
                    onChange={(e) => {
                      setSelectedClass(e.target.value);
                      setSelectedOrder('all');
                      setSelectedSuborder('all');
                      setSelectedFamily('all');
                      setSelectedSubfamily('all');
                      setSelectedGenus('all');
                    }}
                    className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="all">全部綱 (Class)</option>
                    {availableClasses.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.zh} {c.name} ({c.count.toLocaleString()})
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="目 Order 篩選"
                    value={selectedOrder}
                    onChange={(e) => {
                      setSelectedOrder(e.target.value);
                      setSelectedSuborder('all');
                      setSelectedFamily('all');
                      setSelectedSubfamily('all');
                      setSelectedGenus('all');
                    }}
                    className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="all">
                      全部目 (Order · {availableOrders.length})
                    </option>
                    {availableOrders.map((o) => (
                      <option key={o.name} value={o.name}>
                        {o.zh ? `${o.zh} ` : ''}
                        {o.name} ({o.count.toLocaleString()})
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="亞目 Suborder 篩選"
                    value={selectedSuborder}
                    disabled={availableSuborders.length === 0}
                    onChange={(e) => {
                      setSelectedSuborder(e.target.value);
                      setSelectedFamily('all');
                      setSelectedSubfamily('all');
                      setSelectedGenus('all');
                    }}
                    className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {availableSuborders.length === 0 ? (
                      <option value="all">無細分亞目</option>
                    ) : (
                      <>
                        <option value="all">
                          全部亞目 (Suborder · {availableSuborders.length})
                        </option>
                        {availableSuborders.map((so) => (
                          <option key={so.name} value={so.name}>
                            {so.zh ? `${so.zh} ` : ''}
                            {so.name} ({so.count.toLocaleString()})
                          </option>
                        ))}
                      </>
                    )}
                  </select>

                  <select
                    aria-label="科 Family 篩選"
                    value={selectedFamily}
                    onChange={(e) => {
                      setSelectedFamily(e.target.value);
                      setSelectedSubfamily('all');
                      setSelectedGenus('all');
                    }}
                    className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="all">
                      全部科 (Family · {availableFamilies.length})
                    </option>
                    {availableFamilies.map((f) => (
                      <option key={f.name} value={f.name}>
                        {f.zh ? `${f.zh} ` : ''}
                        {f.name} ({f.count.toLocaleString()})
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="亞科 Subfamily 篩選"
                    value={selectedSubfamily}
                    disabled={
                      !isSubfamilyFilterEnabled ||
                      availableSubfamilies.length === 0
                    }
                    onChange={(e) => {
                      setSelectedSubfamily(e.target.value);
                      setSelectedGenus('all');
                    }}
                    title={
                      !isSubfamilyFilterEnabled
                        ? '請先選擇「目」、「亞目」或「科」以啟用亞科篩選'
                        : '按亞科篩選物種'
                    }
                    className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {!isSubfamilyFilterEnabled ? (
                      <option value="all">全部亞科 (先選目/科)</option>
                    ) : availableSubfamilies.length === 0 ? (
                      <option value="all">無細分亞科</option>
                    ) : (
                      <>
                        <option value="all">
                          全部亞科 (Subfamily · {availableSubfamilies.length})
                        </option>
                        {availableSubfamilies.map((sf) => (
                          <option key={sf.name} value={sf.name}>
                            {sf.zh ? `${sf.zh} ` : ''}
                            {sf.name} ({sf.count.toLocaleString()})
                          </option>
                        ))}
                      </>
                    )}
                  </select>

                  <select
                    aria-label="屬 Genus 篩選"
                    value={selectedGenus}
                    disabled={!isGenusFilterEnabled}
                    onChange={(e) => setSelectedGenus(e.target.value)}
                    title={
                      isGenusFilterEnabled
                        ? '按屬篩選物種'
                        : '請先選擇「目」或「科」以啟用屬篩選'
                    }
                    className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {!isGenusFilterEnabled ? (
                      <option value="all">全部屬 (先選目/科)</option>
                    ) : (
                      <>
                        <option value="all">
                          全部屬 (Genus · {availableGenera.length})
                        </option>
                        {availableGenera.map((g) => (
                          <option key={g.name} value={g.name}>
                            {g.zh ? `${g.zh} ` : ''}
                            {g.name} ({g.count.toLocaleString()})
                          </option>
                        ))}
                      </>
                    )}
                  </select>

                  <select
                    aria-label="個人 Tag 篩選"
                    value={selectedTag}
                    onChange={(e) => setSelectedTag(e.target.value)}
                    className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="all">全部 Tag 標籤</option>
                    <option value="__any__">
                      任何已標記物種 ({Object.keys(speciesTagsMap).length})
                    </option>
                    {allTagStats.map((t) => (
                      <option key={t.tag} value={t.tag}>
                        #{t.tag} ({t.count})
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="拍攝記錄進度篩選"
                    value={selectedPhotoStatus}
                    onChange={(e) =>
                      setSelectedPhotoStatus(
                        e.target.value as PhotoFilterStatus
                      )
                    }
                    className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="all">全部拍攝狀態</option>
                    <option value="started">已有拍攝記錄</option>
                    <option value="complete">已完成全部拍攝特徵</option>
                    <option value="unstarted">尚未拍攝</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-xs text-[var(--text-secondary)]">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={onlyWithZh}
                        onChange={(e) => setOnlyWithZh(e.target.checked)}
                        className="rounded accent-[var(--accent-primary)]"
                      />
                      附官方中文名
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={onlyCuratedLinked}
                        onChange={(e) => setOnlyCuratedLinked(e.target.checked)}
                        className="rounded accent-[var(--accent-primary)]"
                      />
                      深度導賞檔案
                    </label>
                    {dragonflyGuide && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
                        <input
                          type="checkbox"
                          checked={onlyWithDragonflyGuide}
                          onChange={(e) =>
                            setOnlyWithDragonflyGuide(e.target.checked)
                          }
                          className="rounded accent-amber-600"
                        />
                        香港蜻蜓圖鑑 ({dragonflyGuide.speciesCount})
                      </label>
                    )}
                    {(hkbihAddedList.length > 0 || hkbihProfiles) && (
                      <>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-teal-700 dark:text-teal-300">
                          <input
                            type="checkbox"
                            checked={onlyWithHkbih}
                            onChange={(e) => setOnlyWithHkbih(e.target.checked)}
                            className="rounded accent-teal-600"
                          />
                          附 HKBIH 官方檔案
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
                          <input
                            type="checkbox"
                            checked={onlyHkbihProtected}
                            onChange={(e) =>
                              setOnlyHkbihProtected(e.target.checked)
                            }
                            className="rounded accent-emerald-600"
                          />
                          法例保護 (第170/586/96章)
                        </label>
                      </>
                    )}
                  </div>

                  {/* Personal Tags + Photo Progress JSON Backup */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleExportPersonalBackup}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                      title="匯出個人 Tag 與拍攝進度 JSON 備份"
                    >
                      <Download className="h-3 w-3" /> 備份 Tag/拍攝
                    </button>
                    {onImportPersonalBackup && (
                      <>
                        <button
                          type="button"
                          onClick={() => backupFileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                          title="匯入並合併個人 Tag 與拍攝進度 JSON"
                        >
                          <Upload className="h-3 w-3" /> 匯入
                        </button>
                        <input
                          ref={backupFileInputRef}
                          type="file"
                          accept="application/json,.json"
                          onChange={handleImportBackupFile}
                          className="hidden"
                        />
                      </>
                    )}
                  </div>
                </div>

                {backupNotice && (
                  <p className="rounded-md bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-primary)]">
                    {backupNotice}
                  </p>
                )}
              </div>
            )}
          </section>

          {loadingOfficial ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-16 text-sm text-[var(--text-muted)]">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-primary)]" />
              正在載入漁護署官方動物多樣性與昆蟲第二版名錄…
            </div>
          ) : officialError ? (
            <div className="rounded-xl border border-red-500/30 bg-[var(--danger-soft)] p-6 text-center text-sm text-[var(--danger)]">
              {officialError}
            </div>
          ) : (
            <>
              {/* High-Speed Paginated Official Checklist Grid */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {paginatedOfficial.map((item) => {
                  const curated = item.curatedSpeciesId
                    ? curatedById.get(item.curatedSpeciesId)
                    : undefined;
                  const dfProfile =
                    item.order === 'Odonata' && dragonflyGuide
                      ? findDragonflyProfile(
                          dragonflyGuide,
                          item.scientificName,
                          item.zhName
                        )
                      : null;
                  const itemTags = getTagsForSpecies(
                    speciesTagsMap,
                    item.scientificName
                  );
                  const photoSummary = getSpeciesPhotoSummary(
                    photoProgressMap,
                    item.scientificName,
                    {
                      kingdom: item.kingdom,
                      order: item.order,
                      className: item.className,
                      hkbihGroupId: item.hkbihGroupId,
                    }
                  );
                  const hasHkbihBadge =
                    item.sourceKind === 'hkbih' ||
                    (hkbihProfiles != null &&
                      findHkbihProfile(
                        hkbihProfiles,
                        item.scientificName,
                        item.hkbihSpeciesId
                      ) !== null);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectOfficialSpecies(item)}
                      className="group flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-left transition-all hover:border-[var(--accent-primary)] hover:shadow-sm sm:p-3.5"
                    >
                      {curated && (
                        <img
                          src={curated.referencePhoto.url}
                          alt={curated.zhName}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-16 w-16 rounded-lg object-cover shrink-0 bg-[var(--bg-muted)]"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                            {item.classZh || item.hkbihGroupZh}
                            {item.orderZh && item.orderZh !== item.classZh
                              ? ` · ${item.orderZh}`
                              : item.order && item.order !== item.className
                                ? ` · ${item.order}`
                                : ''}
                          </span>
                          {curated && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                              <Sparkles className="h-2.5 w-2.5" /> 深度導賞
                            </span>
                          )}
                          {dfProfile && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              蜻蜓圖鑑{dfProfile.bodyLength ? ` · ${dfProfile.bodyLength}` : ''}
                            </span>
                          )}
                          {hasHkbihBadge && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-teal-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                              HKBIH
                              {item.hkbihNative ? ` · ${item.hkbihNative}` : ''}
                            </span>
                          )}
                          {item.sourceKind === 'ebird' && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                              eBird 香港
                            </span>
                          )}
                          {item.hkbihHasCap && (
                            <span className="inline-flex items-center rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                              法例保護
                            </span>
                          )}
                          {photoSummary.completed > 0 && (
                            <span
                              className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono-sci text-[10px] font-semibold ${
                                photoSummary.isComplete
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                              }`}
                            >
                              <Camera className="h-2.5 w-2.5" />
                              {photoSummary.completed}/{photoSummary.total}
                            </span>
                          )}
                          {item.pdfPage && (
                            <span className="font-mono-sci text-[10px] text-[var(--text-muted)]">
                              P.{item.pdfPage}
                            </span>
                          )}
                        </div>

                        <h3 className="mt-1.5 truncate font-serif-editorial text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)]">
                          {item.zhName || curated?.zhName || item.scientificName}
                        </h3>

                        <p className="truncate font-mono-sci text-xs italic text-[var(--text-secondary)]">
                          {item.scientificName}
                          {item.authority ? (
                            <span className="not-italic text-[10px] text-[var(--text-muted)]">
                              {' '}
                              {item.authority}
                            </span>
                          ) : null}
                        </p>

                        {(item.enName || curated?.enName) && (
                          <p className="truncate text-[11px] text-[var(--text-muted)]">
                            {item.enName || curated?.enName}
                          </p>
                        )}

                        <p className="mt-1.5 truncate text-[10px] text-[var(--text-muted)]">
                          科：{item.familyZh ? `${item.familyZh} ` : ''}
                          {item.family}
                          {item.subfamily
                            ? ` › ${item.subfamilyZh ? `${item.subfamilyZh} ` : ''}${item.subfamily}`
                            : ''}
                          {item.genus
                            ? ` · 屬：${item.genusZh ? `${item.genusZh} ` : ''}${item.genus}`
                            : ''}
                          {item.synonyms && item.synonyms.length > 0
                            ? ` · ${item.synonyms.length} 異名`
                            : ''}
                        </p>

                        {itemTags.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {itemTags.map((tag) => (
                              <span
                                key={tag}
                                className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/12 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {filteredOfficial.length === 0 && (
                <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] py-12 text-center text-sm text-[var(--text-muted)]">
                  沒有符合條件嘅官方名錄物種，請嘗試放寬篩選條件。
                </div>
              )}

              {/* Pagination Controls */}
              {filteredOfficial.length > PAGE_SIZE && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs">
                  <span className="text-[var(--text-muted)]">
                    第 <strong className="text-[var(--text-primary)]">{page}</strong> /{' '}
                    {totalPages} 頁（共 {filteredOfficial.length.toLocaleString()} 種）
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)] disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> 上一頁
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)] disabled:opacity-40"
                    >
                      下一頁 <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ==================== CURATED 28 DEEP-DIVE MODE ==================== */}
      {mode === 'curated' && (
        <div className="space-y-4">
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-[var(--accent-primary)]" />
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  深度導賞多維篩選
                </span>
                <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent-primary)]">
                  顯示 {filteredCurated.length} / {speciesList.length} 種
                </span>
              </div>

              {activeCuratedFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => setFilters(DEFAULT_SPECIES_FILTER)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> 重設篩選 (
                  {activeCuratedFilterCount})
                </button>
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setFilters((f) => ({ ...f, taxonGroup: 'all' }))}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  filters.taxonGroup === 'all'
                    ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                }`}
              >
                全部類群 ({speciesList.length})
              </button>
              {(Object.keys(TAXON_META) as TaxonGroup[]).map((taxon) => {
                const count = speciesList.filter(
                  (s) => s.taxonGroup === taxon
                ).length;
                return (
                  <button
                    key={taxon}
                    type="button"
                    onClick={() =>
                      setFilters((f) => ({ ...f, taxonGroup: taxon }))
                    }
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      filters.taxonGroup === taxon
                        ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                    }`}
                  >
                    {TAXON_META[taxon].zh} ({count})
                  </button>
                );
              })}
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative sm:col-span-2 lg:col-span-1">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={filters.query}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, query: e.target.value }))
                  }
                  placeholder="中文／英文／拉丁學名…"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <select
                aria-label="生境篩選"
                value={filters.habitat}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    habitat: e.target.value as HabitatType | 'all',
                  }))
                }
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="all">全部生境</option>
                {(Object.keys(HABITAT_META) as HabitatType[]).map((h) => (
                  <option key={h} value={h}>
                    {HABITAT_META[h].zh}
                  </option>
                ))}
              </select>

              <select
                aria-label="IUCN 等級篩選"
                value={filters.iucn}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    iucn: e.target.value as IUCNStatus | 'all',
                  }))
                }
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="all">全部 IUCN 等級</option>
                {(['CR', 'EN', 'VU', 'NT', 'LC'] as IUCNStatus[]).map(
                  (code) => (
                    <option key={code} value={code}>
                      {IUCN_META[code].zh}
                    </option>
                  )
                )}
              </select>

              <select
                aria-label="活躍月份篩選"
                value={filters.month}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    month:
                      e.target.value === 'all' ? 'all' : Number(e.target.value),
                  }))
                }
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="all">全年月份</option>
                {MONTH_LABELS.map((label, idx) => (
                  <option key={label} value={idx + 1}>
                    {label}活躍
                  </option>
                ))}
              </select>

              <select
                aria-label="生態景點篩選"
                value={filters.spotId}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, spotId: e.target.value }))
                }
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="all">全部香港生態景點</option>
                {spots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.zhName}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={filters.protectedCap170Only}
                  onChange={(e) =>
                    setFilters((f) => ({
                      ...f,
                      protectedCap170Only: e.target.checked,
                    }))
                  }
                  className="rounded accent-[var(--accent-primary)]"
                />
                僅顯示第170章附表2受保護物種
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={filters.protectedCap586Only}
                  onChange={(e) =>
                    setFilters((f) => ({
                      ...f,
                      protectedCap586Only: e.target.checked,
                    }))
                  }
                  className="rounded accent-[var(--accent-primary)]"
                />
                僅顯示第586章 CITES 管制物種
              </label>
              <div className="flex items-center gap-1.5">
                <span className="text-[var(--text-muted)]">活動時段：</span>
                {(['all', 'diurnal', 'nocturnal'] as const).map((act) => (
                  <button
                    key={act}
                    type="button"
                    onClick={() =>
                      setFilters((f) => ({
                        ...f,
                        activity: act as ActivityPeriod | 'all',
                      }))
                    }
                    className={`rounded px-2 py-0.5 text-xs ${
                      filters.activity === act
                        ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                        : 'hover:bg-[var(--bg-muted)]'
                    }`}
                  >
                    {act === 'all' ? '不限' : ACTIVITY_META[act].zh}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {filteredCurated.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredCurated.map((sp) => {
                const spTags = getTagsForSpecies(
                  speciesTagsMap,
                  sp.scientificName
                );
                const spPhoto = getSpeciesPhotoSummary(
                  photoProgressMap,
                  sp.scientificName,
                  { taxonGroup: sp.taxonGroup }
                );
                return (
                  <article
                    key={sp.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-all hover:border-[var(--accent-primary)] hover:shadow-md"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectCuratedSpecies(sp.id)}
                      className="flex flex-1 flex-col text-left"
                    >
                      <div className="p-2.5 pb-0">
                        <VerifiedPhotoBox
                          photo={sp.referencePhoto}
                          alt={`${sp.zhName} (${sp.scientificName})`}
                          aspectClass="aspect-[4/3]"
                        />
                      </div>
                      <div className="flex flex-1 flex-col p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <TaxonBadge taxon={sp.taxonGroup} />
                          <div className="flex items-center gap-1">
                            {spPhoto.completed > 0 && (
                              <span
                                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono-sci text-[10px] font-semibold ${
                                  spPhoto.isComplete
                                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                                }`}
                              >
                                <Camera className="h-2.5 w-2.5" />
                                {spPhoto.completed}/{spPhoto.total}
                              </span>
                            )}
                            <IucnBadge status={sp.iucnStatus} compact />
                          </div>
                        </div>
                        <h3 className="mt-2 font-serif-editorial text-base font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)]">
                          {sp.zhName}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {sp.enName}
                        </p>
                        <p className="font-mono-sci text-[11px] italic text-[var(--text-muted)]">
                          {sp.scientificName}
                        </p>

                        <div className="mt-2.5 flex flex-wrap gap-1">
                          <LegalBadge labels={sp.hkProtection} />
                        </div>

                        {spTags.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {spTags.map((tag) => (
                              <span
                                key={tag}
                                className="inline-flex items-center rounded-full bg-sky-500/12 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}

                        <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {sp.diagnosticTraits[0]}
                        </p>

                        <div className="mt-auto pt-3">
                          <div className="mb-1 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                            <span>香港活躍月份 (1–12月)</span>
                            <span>{ACTIVITY_META[sp.activityPeriod].zh}</span>
                          </div>
                          <SeasonMiniStrip activeMonths={sp.activeMonths} />
                        </div>
                      </div>
                    </button>

                    {sp.similarSpecies.length > 0 && (
                      <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2">
                        <button
                          type="button"
                          onClick={() =>
                            onComparePair(sp.id, sp.similarSpecies[0].speciesId)
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                        >
                          <GitCompare className="h-3.5 w-3.5" /> 與易混淆種並列對比
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] py-14 text-center">
              <p className="text-sm font-medium text-[var(--text-secondary)]">
                沒有符合目前篩選條件嘅深度導賞物種
              </p>
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_SPECIES_FILTER)}
                className="mt-3 rounded-lg bg-[var(--accent-primary)] px-3.5 py-1.5 text-xs font-semibold text-white dark:text-[#0c1210]"
              >
                重設全部篩選條件
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
