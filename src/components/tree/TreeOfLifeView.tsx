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
  ImageOff,
  KeyRound,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  Navigation,
  NotebookPen,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { MONTH_LABELS } from '../../data/constants';
import { fetchTaxonHKSpeciesGallery } from '../../services/inaturalist';
import {
  loadAllOfficialBiodiversity,
  normalizeBinomialKey,
} from '../../services/officialChecklist';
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
import {
  buildTreeOfLife,
  collectOfficialSpeciesForNode,
  searchTreeNodes,
  TREE_RANK_META,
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
  DichotomousKey,
  DichotomousKeyCouplet,
  EcoSpot,
  GenusHKPhotoSpecies,
  OfficialChecklistSpecies,
  PersonalTaxonNotesMap,
  SpeciesMapFocusRequest,
  TaxonAuthoritativeSummary,
  TaxonHKGalleryResult,
  TaxonomyFilterJumpRequest,
} from '../../types/biodiversity';

interface TreeOfLifeViewProps {
  spots: EcoSpot[];
  onSelectOfficialSpecies: (item: OfficialChecklistSpecies) => void;
  onJumpToTaxonomy?: (req: TaxonomyFilterJumpRequest) => void;
  onShowSpeciesOnMap?: (req: SpeciesMapFocusRequest) => void;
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
  spots,
  onSelectOfficialSpecies,
  onJumpToTaxonomy,
  onShowSpeciesOnMap,
}: TreeOfLifeViewProps) {
  const [initialNav] = useState(() => loadTreeNavState());

  const [treeIndex, setTreeIndex] = useState<TreeOfLifeIndex | null>(null);
  const [loadingTree, setLoadingTree] = useState(true);
  const [treeError, setTreeError] = useState<string | null>(null);

  const [selectedKey, setSelectedKey] = useState<string | null>(
    initialNav.selectedKey
  );
  const [expandedSidebarKeys, setExpandedSidebarKeys] = useState<Set<string>>(
    () => new Set(initialNav.expandedSidebarKeys)
  );

  // Cross-rank quick jump search
  const [jumpQuery, setJumpQuery] = useState('');
  const [childFilter, setChildFilter] = useState('');
  const [childSort, setChildSort] = useState<'count' | 'alpha'>('count');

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
  const [showAuxInatSection, setShowAuxInatSection] = useState(false);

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
      setShowAuxInatSection(false);
    }
  }

  useEffect(() => {
    savePersonalTaxonNotes(taxonNotesMap);
  }, [taxonNotesMap]);

  useEffect(() => {
    let cancelled = false;
    setLoadingTree(true);
    setTreeError(null);
    loadAllOfficialBiodiversity()
      .then((all) => {
        if (cancelled) return;
        setTreeIndex(buildTreeOfLife(all));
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
  }, []);

  const selectedNode: TreeTaxonNode | null = useMemo(() => {
    if (!treeIndex || !selectedKey) return null;
    return treeIndex.byKey[selectedKey] ?? null;
  }, [treeIndex, selectedKey]);

  const supportsVisualGallery =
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
    return '全香港';
  }, [galleryPlaceId, selectedSpotForFilter, galleryRadiusKm]);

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

  const jumpSearchResults = useMemo(() => {
    if (!treeIndex || !jumpQuery.trim()) return [];
    return searchTreeNodes(treeIndex, jumpQuery, 18);
  }, [treeIndex, jumpQuery]);

  // Fetch Wikipedia authoritative summary when selectedNode changes (preserves restored visual mode!)
  useEffect(() => {
    setIsEditingNote(false);
    setIsAddingKey(false);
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

  // Fetch iNaturalist HK species visual gallery whenever visual mode is active (Order / Family / Genus)
  useEffect(() => {
    if (
      !selectedNode ||
      !isVisualGalleryActive ||
      (selectedNode.rank !== 'order' &&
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
      perPage: 100,
    })
      .then((res) => {
        if (!cancelled) setTaxonGallery(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setGalleryError(
            err instanceof Error
              ? err.message
              : 'iNaturalist 香港圖鑑暫未能連線，以下仍完整列出本地官方名錄物種。'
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

  // Child nodes for current level (Kingdoms if root, otherwise selectedNode.childrenKeys)
  const visibleChildren = useMemo<TreeTaxonNode[]>(() => {
    if (!treeIndex) return [];
    const keys = selectedNode ? selectedNode.childrenKeys : treeIndex.rootKeys;
    const nodes = keys.map((k) => treeIndex.byKey[k]).filter(Boolean);
    const q = childFilter.trim().toLowerCase();
    const filtered = q
      ? nodes.filter((n) =>
          `${n.zhName} ${n.scientificName}`.toLowerCase().includes(q)
        )
      : nodes;
    if (childSort === 'alpha') {
      return [...filtered].sort((a, b) =>
        a.scientificName.localeCompare(b.scientificName)
      );
    }
    return filtered;
  }, [treeIndex, selectedNode, childFilter, childSort]);

  // All official species beneath selected Order / Family / Genus node
  const nodeOfficialSpecies = useMemo<OfficialChecklistSpecies[]>(() => {
    if (!treeIndex || !selectedNode || !isVisualGalleryActive) return [];
    return collectOfficialSpeciesForNode(treeIndex, selectedNode.key);
  }, [treeIndex, selectedNode, isVisualGalleryActive]);

  // Primary Official HK Catalog cards (with iNaturalist HK photo & obs-count compensation)
  // + Separate Auxiliary iNaturalist HK out-of-checklist compensation list
  const { officialGalleryCards, auxInatCards } = useMemo(() => {
    if (!selectedNode || !isVisualGalleryActive) {
      return {
        officialGalleryCards: [] as MergedTaxonSpeciesCard[],
        auxInatCards: [] as MergedTaxonSpeciesCard[],
      };
    }

    const inatByBinomial = new Map<string, GenusHKPhotoSpecies>();
    for (const item of taxonGallery?.species ?? []) {
      const bin = normalizeBinomialKey(item.scientificName);
      if (bin && !inatByBinomial.has(bin)) {
        inatByBinomial.set(bin, item);
      }
    }

    const matchedInatBins = new Set<string>();
    const officialCards: MergedTaxonSpeciesCard[] = [];

    for (const sp of nodeOfficialSpecies) {
      const bin = normalizeBinomialKey(sp.scientificName);
      const inatMatch = inatByBinomial.get(bin);
      if (inatMatch) matchedInatBins.add(bin);
      officialCards.push({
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

    const auxCards: MergedTaxonSpeciesCard[] = [];
    for (const item of taxonGallery?.species ?? []) {
      const bin = normalizeBinomialKey(item.scientificName);
      if (matchedInatBins.has(bin)) continue;
      auxCards.push({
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

    return { officialGalleryCards: officialCards, auxInatCards: auxCards };
  }, [selectedNode, isVisualGalleryActive, nodeOfficialSpecies, taxonGallery]);

  const galleryStats = useMemo(() => {
    let withPhoto = 0;
    let noPhoto = 0;
    let matchedSt = 0;
    for (const c of officialGalleryCards) {
      if (c.hasPhoto) withPhoto++;
      else noPhoto++;
      if (c.matchedSpatioTemporal) matchedSt++;
    }
    return {
      official: officialGalleryCards.length,
      withPhoto,
      noPhoto,
      inatAux: auxInatCards.length,
      matchedSt,
    };
  }, [officialGalleryCards, auxInatCards]);

  const displayedGalleryCards = useMemo(() => {
    const filtered = officialGalleryCards.filter((c) => {
      if (galleryFilter === 'matched_st') return c.matchedSpatioTemporal;
      if (galleryFilter === 'with_photo') return c.hasPhoto;
      if (galleryFilter === 'no_photo') return !c.hasPhoto;
      return true;
    });

    return [...filtered].sort((a, b) => {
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
  }, [officialGalleryCards, galleryFilter, gallerySort]);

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
            {node.childrenKeys.slice(0, 80).map((ck) => renderSidebarNode(ck, depth + 1))}
            {node.childrenKeys.length > 80 && (
              <p
                className="py-1 text-[10px] text-[var(--text-muted)]"
                style={{ paddingLeft: `${(depth + 1) * 12 + 20}px` }}
              >
                …尚有 {node.childrenKeys.length - 80} 個子類群（請於右側列表瀏覽）
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  const totalPersonalNotes = Object.keys(taxonNotesMap).length;
  const isOrderOrFamily =
    selectedNode?.rank === 'order' || selectedNode?.rank === 'family';

  return (
    <div className="min-w-0 max-w-full overflow-x-clip space-y-3 sm:space-y-4">
      {/* Header + Cross-Rank Taxon Jump Search + Backup Controls (flex-col on mobile prevents narrow title squeeze!) */}
      <section className="min-w-0 max-w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-xs sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 sm:flex-1">
            <h2 className="flex items-center gap-1.5 font-serif-editorial text-base font-bold text-[var(--text-primary)] sm:text-lg">
              <GitFork className="h-4 w-4 shrink-0 text-[var(--accent-primary)] sm:h-5 sm:w-5" />
              <span className="min-w-0 break-words">
                香港生命樹（Tree of Life）與香港圖鑑
              </span>
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
              以香港官方名錄（AFCD ＋ HKBIH ＋ eBird 共{' '}
              {treeIndex ? treeIndex.totalSpecies.toLocaleString() : '…'} 種 ·{' '}
              {treeIndex ? treeIndex.totalGenera.toLocaleString() : '…'} 屬）為主幹，iNaturalist 觀察作實拍圖片與紀錄輔助補償；自動記憶你目前瀏覽層級
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:shrink-0">
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-1 font-medium text-amber-800 dark:text-amber-300">
              <NotebookPen className="h-3 w-3" /> 分類筆記 {totalPersonalNotes}
            </span>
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

          {jumpSearchResults.length > 0 && (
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
                    {node.speciesCount.toLocaleString()} 種
                  </span>
                </button>
              ))}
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
                className="min-w-0 max-w-full overflow-hidden space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-xs sm:p-4"
              >
                <div className="flex flex-col gap-2 border-b border-[var(--border-subtle)] pb-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 sm:flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-primary)]">
                        {TREE_RANK_META[selectedNode.rank].zh} ·{' '}
                        {TREE_RANK_META[selectedNode.rank].en}
                      </span>
                      <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 font-mono-sci text-[10px] text-[var(--text-secondary)]">
                        香港收錄 {selectedNode.speciesCount.toLocaleString()} 種
                        {selectedNode.rank !== 'genus'
                          ? ` · ${selectedNode.genusCount.toLocaleString()} 屬`
                          : ''}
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
                            <LayoutGrid className="h-3.5 w-3.5" /> 切換成香港圖鑑（圖示）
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
                        href={`https://www.inaturalist.org/observations?place_id=7613&q=${encodeURIComponent(selectedNode.scientificName)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent-primary)]"
                      >
                        iNat 香港 <ExternalLink className="h-3 w-3" />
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
                      <button
                        type="button"
                        onClick={() => setIsAddingKey((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-md border border-indigo-500/35 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
                      >
                        <Plus className="h-3 w-3" /> 新增檢索條目
                      </button>
                    </div>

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
                      !isAddingKey && (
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

            {/* ==================== VISUAL HK FIELD-GUIDE (Genus default OR Order/Family toggled) ==================== */}
            {selectedNode && isVisualGalleryActive ? (
              <section
                aria-label={`${selectedNode.scientificName} 香港實拍圖鑑`}
                className="min-w-0 max-w-full overflow-hidden space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-xs sm:p-4"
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
                        香港官方名錄圖鑑
                      </span>
                    </h3>
                    <p className="mt-0.5 break-words text-[11px] leading-relaxed text-[var(--text-muted)]">
                      主區完整列出香港官方名錄全數 {galleryStats.official.toLocaleString()} 種（無圖完整列出），由 iNaturalist 香港補償實拍圖與觀察次數
                      {galleryStats.inatAux > 0
                        ? `；另有 ${galleryStats.inatAux} 種名錄外輔助補償紀錄列於下方`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {loadingGallery && (
                      <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]" />
                        載入 iNat 香港圖片…
                      </span>
                    )}
                    {taxonGallery && (
                      <a
                        href={taxonGallery.inatUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)] hover:border-[var(--accent-primary)]"
                      >
                        iNaturalist 香港原頁 <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Month (1-12) + Location (14 HK Spots + Custom Spots + GPS 1-10km) Spatio-Temporal Filter Bar */}
                <div
                  aria-label="出現月份與香港地點篩選"
                  className="min-w-0 space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--text-primary)]">
                      <Calendar className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      按出現月份與香港地點即時篩選（iNaturalist HK）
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
                        aria-label="按香港地點篩選"
                        value={galleryPlaceId}
                        onChange={(e) => handleSelectPlaceFilter(e.target.value)}
                        className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                      >
                        <option value="all">全香港 (place_id=7613)</option>
                        <option value="gps">
                          {locatingGps ? '正在取得 GPS 定位…' : '📍 我的 GPS 附近'}
                        </option>
                        {spots.map((sp) => (
                          <option key={sp.id} value={sp.id}>
                            {sp.isCustom ? `★ ${sp.zhName}` : sp.zhName} ({sp.districtZh})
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
                          label: `全部香港官方名錄 (${galleryStats.official})`,
                        },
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
                  </div>

                  <select
                    aria-label="屬圖鑑排序方式"
                    value={gallerySort}
                    onChange={(e) =>
                      setGallerySort(e.target.value as TaxonGallerySort)
                    }
                    className="max-w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
                  >
                    <option value="photo_first">排序：有圖優先</option>
                    <option value="obs_desc">排序：香港觀察次數多至少</option>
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
                              香港 {card.hkObsCount.toLocaleString()} 筆
                            </span>
                          )}
                          {card.isInatOnly && (
                            <span className="absolute left-1.5 top-1.5 rounded bg-sky-600/90 px-1.5 py-0.5 text-[9px] font-bold text-white">
                              iNaturalist HK 紀錄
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
                        {card.official ? (
                          <button
                            type="button"
                            onClick={() =>
                              onSelectOfficialSpecies(card.official!)
                            }
                            className="flex w-full min-w-0 flex-1 flex-col text-left"
                          >
                            {cardVisualBody}
                          </button>
                        ) : (
                          <a
                            href={card.inat?.inatUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="flex w-full min-w-0 flex-1 flex-col text-left"
                          >
                            {cardVisualBody}
                          </a>
                        )}

                        <div className="flex min-w-0 items-center justify-between gap-1 border-t border-[var(--border-subtle)] px-2 py-1.5 text-[9px] text-[var(--text-muted)]">
                          <span className="truncate rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-medium">
                            {card.official
                              ? card.official.sourceKind === 'hkbih'
                                ? 'HKBIH'
                                : card.official.sourceKind === 'ebird'
                                  ? 'eBird HK'
                                  : 'AFCD 名錄'
                              : 'iNaturalist HK ↗'}
                          </span>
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
                    目前月份／地點或篩選條件下未見符合紀錄；可點上方「全部香港官方名錄」檢視該類群全部香港物種。
                  </p>
                )}

                {/* Dedicated Collapsible Auxiliary Compensation Section: Out-of-Checklist iNaturalist HK Observations */}
                {auxInatCards.length > 0 && (
                  <div
                    aria-label="iNaturalist 香港輔助補償紀錄"
                    className="mt-3 rounded-xl border border-sky-500/30 bg-sky-500/5 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setShowAuxInatSection((v) => !v)}
                      aria-expanded={showAuxInatSection}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-semibold text-sky-900 hover:bg-sky-500/10 dark:text-sky-200"
                    >
                      <span className="min-w-0 break-words">
                        iNaturalist 香港輔助補償紀錄（官方名錄外觀察，共{' '}
                        {auxInatCards.length} 種）
                      </span>
                      {showAuxInatSection ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                      )}
                    </button>

                    {showAuxInatSection && (
                      <div className="border-t border-sky-500/20 p-3 space-y-2">
                        <p className="text-[11px] text-[var(--text-muted)]">
                          以下物種未列於目前本地官方名錄（AFCD／HKBIH／eBird），屬 iNaturalist 香港（place_id=7613）之觀察紀錄，僅供野外比對與輔助補償參考（例如新紀錄種、異名或逸出種）。
                        </p>
                        <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3">
                          {auxInatCards.map((card) => {
                            const mapFocusPayload: SpeciesMapFocusRequest = {
                              scientificName: card.scientificName,
                              zhName: card.zhName || card.scientificName,
                              inatTaxonId: card.inat?.inatTaxonId ?? null,
                              isBird: selectedNode.ancestorKeys.includes('class:Aves'),
                              initialMonth: galleryMonth,
                            };
                            return (
                              <article
                                key={card.key}
                                className="group flex min-w-0 w-full flex-col overflow-hidden rounded-xl border border-sky-500/35 bg-[var(--bg-surface)]"
                              >
                                <a
                                  href={card.inat?.inatUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="flex w-full min-w-0 flex-1 flex-col text-left"
                                >
                                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--bg-muted)]">
                                    {card.inat?.photoUrl ? (
                                      <img
                                        src={card.inat.photoUrl}
                                        alt={card.zhName || card.scientificName}
                                        loading="lazy"
                                        referrerPolicy="no-referrer"
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-[var(--text-muted)]">
                                        <ImageOff className="h-5 w-5 opacity-55" />
                                        <span className="text-[10px]">暫無實拍圖片</span>
                                      </div>
                                    )}
                                    {card.hkObsCount > 0 && (
                                      <span className="absolute right-1.5 top-1.5 rounded-full bg-black/65 px-1.5 py-0.5 font-mono-sci text-[9px] font-semibold text-white">
                                        香港 {card.hkObsCount.toLocaleString()} 筆
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex w-full min-w-0 flex-1 flex-col p-2 text-left">
                                    <h4 className="w-full truncate font-serif-editorial text-xs font-bold text-[var(--text-primary)]">
                                      {card.zhName || card.scientificName}
                                    </h4>
                                    <p className="w-full truncate font-mono-sci text-[10px] italic text-[var(--text-secondary)]">
                                      {card.scientificName}
                                    </p>
                                  </div>
                                </a>
                                <div className="flex items-center justify-between gap-1 border-t border-[var(--border-subtle)] px-2 py-1.5 text-[9px] text-sky-700 dark:text-sky-300">
                                  <span className="truncate font-semibold">
                                    iNat HK 輔助補償
                                  </span>
                                  {onShowSpeciesOnMap && (
                                    <button
                                      type="button"
                                      onClick={() => onShowSpeciesOnMap(mapFocusPayload)}
                                      aria-label={`於地圖顯示 ${card.zhName || card.scientificName} 香港記錄位置`}
                                      className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-sky-500/35 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold hover:bg-sky-600 hover:text-white"
                                    >
                                      <MapPin className="h-2.5 w-2.5 shrink-0" /> 地圖
                                    </button>
                                  )}
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            ) : (
              /* ==================== CHILD TAXON DRILL-DOWN GRID (Root -> Family) ==================== */
              <section
                aria-label="下層分類節點清單"
                className="min-w-0 max-w-full overflow-hidden space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-xs sm:p-4"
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

                  {selectedNode && selectedNode.childrenKeys.length > 6 && (
                    <div className="flex flex-wrap items-center gap-1.5">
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
                          setChildSort(e.target.value as 'count' | 'alpha')
                        }
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs"
                      >
                        <option value="count">物種數</option>
                        <option value="alpha">A–Z</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {visibleChildren.map((child) => {
                    const hasNote = Boolean(taxonNotesMap[child.key]);
                    const keyCount = taxonNotesMap[child.key]?.keys?.length ?? 0;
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
                                <Sparkles className="h-2.5 w-2.5" /> 點開香港圖鑑
                              </span>
                            )}
                            {hasNote && (
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800 dark:text-amber-300">
                                已記筆記
                              </span>
                            )}
                            {keyCount > 0 && (
                              <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-700 dark:text-indigo-300">
                                檢索表 {keyCount}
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
                          <span className="inline-block rounded-full bg-[var(--bg-surface)] px-2 py-0.5 font-mono-sci text-[11px] font-bold text-[var(--text-primary)]">
                            {child.speciesCount.toLocaleString()} 種
                          </span>
                          {!isGenus && (
                            <p className="mt-1 font-mono-sci text-[10px] text-[var(--text-muted)]">
                              {child.childrenKeys.length} 子類群
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {visibleChildren.length === 0 && (
                  <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                    沒有符合「{childFilter}」嘅下層類群。
                  </p>
                )}
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
