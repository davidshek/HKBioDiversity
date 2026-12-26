import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Filter,
  GitCompare,
  Layers,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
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
  findDragonflyProfile,
  loadChordataChecklist,
  loadDragonflyGuide,
  loadInsectsChecklist,
  loadTaxonomyIndex,
} from '../../services/officialChecklist';
import type {
  ActivityPeriod,
  DragonflyGuideBundle,
  EcoSpot,
  HabitatType,
  IUCNStatus,
  OfficialChecklistSpecies,
  Species,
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
  speciesList: Species[];
  spots: EcoSpot[];
  onSelectCuratedSpecies: (speciesId: string) => void;
  onSelectOfficialSpecies: (item: OfficialChecklistSpecies) => void;
  onComparePair: (leftId: string, rightId: string) => void;
  taxonomyJump?: TaxonomyFilterJumpRequest | null;
  onConsumeTaxonomyJump?: () => void;
}

const PAGE_SIZE = 60;

export function SpeciesGuideView({
  speciesList,
  spots,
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

  // Official AFCD Taxonomic Backbone state
  const [taxIndex, setTaxIndex] = useState<TaxonomyIndex | null>(null);
  const [chordataList, setChordataList] = useState<OfficialChecklistSpecies[]>(
    []
  );
  const [insectsList, setInsectsList] = useState<OfficialChecklistSpecies[]>(
    []
  );
  const [loadingOfficial, setLoadingOfficial] = useState(true);
  const [officialError, setOfficialError] = useState<string | null>(null);

  const [selectedPhylum, setSelectedPhylum] = useState<string>('all');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedOrder, setSelectedOrder] = useState<string>('all');
  const [selectedFamily, setSelectedFamily] = useState<string>('all');
  const [selectedGenus, setSelectedGenus] = useState<string>('all');
  const [officialQuery, setOfficialQuery] = useState('');
  const [onlyWithZh, setOnlyWithZh] = useState(false);
  const [onlyCuratedLinked, setOnlyCuratedLinked] = useState(false);
  const [onlyWithDragonflyGuide, setOnlyWithDragonflyGuide] = useState(false);
  const [dragonflyGuide, setDragonflyGuide] =
    useState<DragonflyGuideBundle | null>(null);
  const [page, setPage] = useState(1);

  // Apply incoming taxonomic jump from SpeciesDetailModal taxonomic tree
  useEffect(() => {
    if (!taxonomyJump) return;
    setMode('official');
    setSelectedPhylum(taxonomyJump.phylum || 'all');
    setSelectedClass(taxonomyJump.className || 'all');
    setSelectedOrder(taxonomyJump.order || 'all');
    setSelectedFamily(taxonomyJump.family || 'all');
    setSelectedGenus(taxonomyJump.genus || 'all');
    setOfficialQuery('');
    setOnlyWithZh(false);
    setOnlyCuratedLinked(false);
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
      loadDragonflyGuide().catch(() => null),
    ])
      .then(([idx, chordates, insects, dfGuide]) => {
        if (cancelled) return;
        setTaxIndex(idx);
        setChordataList(chordates);
        setInsectsList(insects);
        setDragonflyGuide(dfGuide);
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

    return () => {
      cancelled = true;
    };
  }, []);

  // Cascading taxonomic options derived directly from AFCD official taxonomyTree
  const availableClasses = useMemo(() => {
    if (!taxIndex) return [];
    const phyla =
      selectedPhylum === 'all'
        ? taxIndex.taxonomyTree
        : taxIndex.taxonomyTree.filter((p) => p.name === selectedPhylum);
    return phyla.flatMap((p) =>
      p.classes.map((c) => ({ ...c, phylumName: p.name }))
    );
  }, [taxIndex, selectedPhylum]);

  const availableOrders = useMemo(() => {
    const classes =
      selectedClass === 'all'
        ? availableClasses
        : availableClasses.filter((c) => c.name === selectedClass);
    return classes
      .flatMap((c) => c.orders)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [availableClasses, selectedClass]);

  const availableFamilies = useMemo(() => {
    const orders =
      selectedOrder === 'all'
        ? availableOrders
        : availableOrders.filter((o) => o.name === selectedOrder);
    return orders
      .flatMap((o) => o.families)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [availableOrders, selectedOrder]);

  // Combined official Animalia list
  const allOfficialSpecies = useMemo(
    () => [...chordataList, ...insectsList],
    [chordataList, insectsList]
  );

  // Genus filter activates only once an Order or Family is chosen (avoids 5,700-item unfiltered dropdown)
  const isGenusFilterEnabled =
    selectedOrder !== 'all' || selectedFamily !== 'all';

  const availableGenera = useMemo(() => {
    if (!isGenusFilterEnabled) return [];
    const map = new Map<string, { name: string; zh: string; count: number }>();
    for (const item of allOfficialSpecies) {
      if (selectedPhylum !== 'all' && item.phylum !== selectedPhylum) continue;
      if (selectedClass !== 'all' && item.className !== selectedClass) continue;
      if (selectedOrder !== 'all' && item.order !== selectedOrder) continue;
      if (selectedFamily !== 'all' && item.family !== selectedFamily) continue;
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
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [
    allOfficialSpecies,
    isGenusFilterEnabled,
    selectedPhylum,
    selectedClass,
    selectedOrder,
    selectedFamily,
  ]);

  const filteredOfficial = useMemo(() => {
    const q = officialQuery.trim().toLowerCase();
    return allOfficialSpecies.filter((item) => {
      if (selectedPhylum !== 'all' && item.phylum !== selectedPhylum)
        return false;
      if (selectedClass !== 'all' && item.className !== selectedClass)
        return false;
      if (selectedOrder !== 'all' && item.order !== selectedOrder) return false;
      if (selectedFamily !== 'all' && item.family !== selectedFamily)
        return false;
      if (selectedGenus !== 'all' && item.genus !== selectedGenus) return false;
      if (onlyWithZh && !item.zhName) return false;
      if (onlyCuratedLinked && !item.curatedSpeciesId) return false;
      if (onlyWithDragonflyGuide) {
        if (item.order !== 'Odonata' || !dragonflyGuide) return false;
        if (!findDragonflyProfile(dragonflyGuide, item.scientificName, item.zhName)) {
          return false;
        }
      }

      if (q) {
        const hay = `${item.scientificName} ${item.zhName} ${item.enName} ${item.order} ${item.orderZh} ${item.suborder || ''} ${item.suborderZh || ''} ${item.superfamily || ''} ${item.superfamilyZh || ''} ${item.family} ${item.familyZh} ${item.subfamily || ''} ${item.subfamilyZh || ''} ${item.genus} ${item.genusZh} ${item.authority || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    allOfficialSpecies,
    selectedPhylum,
    selectedClass,
    selectedOrder,
    selectedFamily,
    selectedGenus,
    onlyWithZh,
    onlyCuratedLinked,
    onlyWithDragonflyGuide,
    dragonflyGuide,
    officialQuery,
  ]);

  // Reset pagination whenever official filters change
  useEffect(() => {
    setPage(1);
  }, [
    selectedPhylum,
    selectedClass,
    selectedOrder,
    selectedFamily,
    selectedGenus,
    onlyWithZh,
    onlyCuratedLinked,
    onlyWithDragonflyGuide,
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
    setSelectedPhylum('all');
    setSelectedClass('all');
    setSelectedOrder('all');
    setSelectedFamily('all');
    setSelectedGenus('all');
    setOfficialQuery('');
    setOnlyWithZh(false);
    setOnlyCuratedLinked(false);
    setOnlyWithDragonflyGuide(false);
    setPage(1);
  }

  return (
    <div className="space-y-5">
      {/* Top Mode Switcher: Official AFCD Master Checklist vs 28 Curated Deep-Dive */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-serif-editorial text-lg font-bold text-[var(--text-primary)]">
              <Layers className="h-5 w-5 text-[var(--accent-primary)]" />
              香港官方物種名錄與圖鑑
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              以漁護署 data.gov.hk《香港生物多樣性物種名錄》（脊索動物門）及《香港昆蟲名錄 第二版》（2025）作分類骨架
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-1">
            <button
              type="button"
              onClick={() => setMode('official')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'official'
                  ? 'bg-[var(--accent-primary)] text-white shadow-xs dark:text-[#0c1210]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              全部官方動物名錄
              <span className="font-mono-sci opacity-90">
                ({taxIndex ? taxIndex.totalAnimaliaSpecies.toLocaleString() : '…'})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMode('curated')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'curated'
                  ? 'bg-[var(--accent-primary)] text-white shadow-xs dark:text-[#0c1210]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              深度導賞圖鑑 ({speciesList.length})
            </button>
          </div>
        </div>
      </section>

      {/* ==================== OFFICIAL TAXONOMIC BACKBONE MODE ==================== */}
      {mode === 'official' && (
        <div className="space-y-4">
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  官方分類骨架（門 → 綱 → 目 → 科 → 屬）
                </span>
                <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono-sci text-xs font-semibold text-[var(--accent-primary)]">
                  符合 {filteredOfficial.length.toLocaleString()} 種
                </span>
              </div>
              {(selectedPhylum !== 'all' ||
                selectedClass !== 'all' ||
                selectedOrder !== 'all' ||
                selectedFamily !== 'all' ||
                selectedGenus !== 'all' ||
                officialQuery ||
                onlyWithZh ||
                onlyCuratedLinked) && (
                <button
                  type="button"
                  onClick={resetOfficialFilters}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> 重設分類篩選
                </button>
              )}
            </div>

            {/* Phylum -> Class Quick Pills */}
            {taxIndex && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPhylum('all');
                    setSelectedClass('all');
                    setSelectedOrder('all');
                    setSelectedFamily('all');
                    setSelectedGenus('all');
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    selectedPhylum === 'all' && selectedClass === 'all'
                      ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                  }`}
                >
                  全部動物界 ({taxIndex.totalAnimaliaSpecies.toLocaleString()})
                </button>
                {taxIndex.taxonomyTree.flatMap((phylum) =>
                  phylum.classes.map((cls) => {
                    const active = selectedClass === cls.name;
                    return (
                      <button
                        key={`${phylum.name}-${cls.name}`}
                        type="button"
                        onClick={() => {
                          setSelectedPhylum(phylum.name);
                          setSelectedClass(cls.name);
                          setSelectedOrder('all');
                          setSelectedFamily('all');
                          setSelectedGenus('all');
                        }}
                        className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                          active
                            ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                        }`}
                      >
                        {cls.zh} {cls.name} ({cls.count.toLocaleString()})
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {/* Cascading Taxonomic Dropdowns + Search */}
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
              <div className="relative sm:col-span-2 lg:col-span-1">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={officialQuery}
                  onChange={(e) => setOfficialQuery(e.target.value)}
                  placeholder="搜尋學名／中文／英文／科名／屬名…"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <select
                aria-label="門 Phylum 篩選"
                value={selectedPhylum}
                onChange={(e) => {
                  setSelectedPhylum(e.target.value);
                  setSelectedClass('all');
                  setSelectedOrder('all');
                  setSelectedFamily('all');
                  setSelectedGenus('all');
                }}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="all">全部門 (Phylum)</option>
                {taxIndex?.taxonomyTree.map((p) => (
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
                  setSelectedFamily('all');
                  setSelectedGenus('all');
                }}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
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
                  setSelectedFamily('all');
                  setSelectedGenus('all');
                }}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="all">全部目 (Order · {availableOrders.length})</option>
                {availableOrders.map((o) => (
                  <option key={o.name} value={o.name}>
                    {o.zh ? `${o.zh} ` : ''}
                    {o.name} ({o.count.toLocaleString()})
                  </option>
                ))}
              </select>

              <select
                aria-label="科 Family 篩選"
                value={selectedFamily}
                onChange={(e) => {
                  setSelectedFamily(e.target.value);
                  setSelectedGenus('all');
                }}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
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
                aria-label="屬 Genus 篩選"
                value={selectedGenus}
                disabled={!isGenusFilterEnabled}
                onChange={(e) => setSelectedGenus(e.target.value)}
                title={
                  isGenusFilterEnabled
                    ? '按屬篩選物種'
                    : '請先選擇「目」或「科」以啟用屬篩選'
                }
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {!isGenusFilterEnabled ? (
                  <option value="all">全部屬 (請先選擇目或科)</option>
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
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={onlyWithZh}
                  onChange={(e) => setOnlyWithZh(e.target.checked)}
                  className="rounded accent-[var(--accent-primary)]"
                />
                僅顯示附漁護署官方中文俗名
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={onlyCuratedLinked}
                  onChange={(e) => setOnlyCuratedLinked(e.target.checked)}
                  className="rounded accent-[var(--accent-primary)]"
                />
                僅顯示含「深度導賞檔案」物種
              </label>
              {dragonflyGuide && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
                  <input
                    type="checkbox"
                    checked={onlyWithDragonflyGuide}
                    onChange={(e) => setOnlyWithDragonflyGuide(e.target.checked)}
                    className="rounded accent-amber-600"
                  />
                  僅顯示含《香港蜻蜓》圖鑑詳情 ({dragonflyGuide.speciesCount})
                </label>
              )}
            </div>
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
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectOfficialSpecies(item)}
                      className="group flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-left transition-all hover:border-[var(--accent-primary)] hover:shadow-sm"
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
                            {item.classZh} · {item.orderZh || item.order}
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
                          {item.genus
                            ? ` · 屬：${item.genusZh ? `${item.genusZh} ` : ''}${item.genus}`
                            : ''}
                          {item.synonyms && item.synonyms.length > 0
                            ? ` · ${item.synonyms.length} 異名`
                            : ''}
                        </p>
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
              {filteredCurated.map((sp) => (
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
                      <div className="flex items-center justify-between gap-1.5">
                        <TaxonBadge taxon={sp.taxonGroup} />
                        <IucnBadge status={sp.iucnStatus} compact />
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
              ))}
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
