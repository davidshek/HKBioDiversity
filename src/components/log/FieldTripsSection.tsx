import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Compass,
  Edit3,
  FileJson,
  FileSpreadsheet,
  Flag,
  MapPin,
  Minus,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  buildTripExportFilename,
  DETECTION_METHOD_LABELS,
  findTripIdCollisions,
  mergeImportedTrips,
  parseImportedTripCsv,
  parseImportedTripsJson,
  serializeAllTripsToJson,
  serializeSingleTripToJson,
  serializeTripToCsv,
  serializeTripToPlainText,
  type CreateFieldTripInput,
  type UpsertTripSpeciesInput,
} from '../../services/fieldTripStorage';
import { loadAllOfficialBiodiversity } from '../../services/officialChecklist';
import type {
  EcoSpot,
  FieldTrip,
  FieldTripDetectionMethod,
  FieldTripSpeciesEntry,
  OfficialChecklistSpecies,
  Species,
} from '../../types/biodiversity';

interface FieldTripsSectionProps {
  trips: FieldTrip[];
  activeTripId: string | null;
  activeRegion: string;
  spots: EcoSpot[];
  speciesList: Species[];
  onSetActiveTripId: (tripId: string | null) => void;
  onCreateTrip: (input: CreateFieldTripInput) => FieldTrip;
  onUpdateTripMeta: (
    tripId: string,
    patch: Partial<
      Pick<
        FieldTrip,
        'title' | 'date' | 'timeOfDay' | 'locationName' | 'spotId' | 'routeOrWeather' | 'notes'
      >
    >
  ) => void;
  onDeleteTrip: (tripId: string) => void;
  onUpsertTripEntry: (tripId: string, payload: UpsertTripSpeciesInput) => void;
  onUpdateTripEntry: (
    tripId: string,
    entryId: string,
    patch: Partial<Pick<FieldTripSpeciesEntry, 'count' | 'method' | 'notes'>>
  ) => void;
  onRemoveTripEntry: (tripId: string, entryId: string) => void;
  onReplaceTrips: (nextTrips: FieldTrip[]) => void;
  onOpenCuratedSpecies: (speciesId: string) => void;
  onOpenOfficialSpecies?: (item: OfficialChecklistSpecies) => void;
}

const TIME_LABELS: Record<FieldTrip['timeOfDay'], string> = {
  diurnal: '日間',
  nocturnal: '夜間',
  crepuscular: '晨昏',
};

const METHOD_ORDER: FieldTripDetectionMethod[] = [
  'seen',
  'photographed',
  'heard',
  'uncertain',
];

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function FieldTripsSection({
  trips,
  activeTripId,
  activeRegion,
  spots,
  speciesList,
  onSetActiveTripId,
  onCreateTrip,
  onUpdateTripMeta,
  onDeleteTrip,
  onUpsertTripEntry,
  onUpdateTripEntry,
  onRemoveTripEntry,
  onReplaceTrips,
  onOpenCuratedSpecies,
  onOpenOfficialSpecies,
}: FieldTripsSectionProps) {
  const [selectedTripId, setSelectedTripId] = useState<string | null>(
    () => activeTripId ?? trips[0]?.id ?? null
  );
  const [tripSearch, setTripSearch] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(trips.length === 0);
  const [editingMeta, setEditingMeta] = useState(false);

  // Create / Edit trip form fields
  const [formTitle, setFormTitle] = useState('');
  const [formDate, setFormDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [formTime, setFormTime] = useState<FieldTrip['timeOfDay']>('diurnal');
  const [formSpotId, setFormSpotId] = useState<string>('custom');
  const [formCustomLocation, setFormCustomLocation] = useState('');
  const [formRouteWeather, setFormRouteWeather] = useState('');
  const [formNotes, setFormNotes] = useState('');

  // Quick species search inside selected trip
  const [speciesQuery, setSpeciesQuery] = useState('');
  const [officialPool, setOfficialPool] = useState<OfficialChecklistSpecies[] | null>(
    null
  );
  const [loadingOfficialPool, setLoadingOfficialPool] = useState(false);
  const [editingNoteEntryId, setEditingNoteEntryId] = useState<string | null>(null);
  const [editingNoteDraft, setEditingNoteDraft] = useState('');

  // Status / Copy feedback / Import collision state
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    trips: FieldTrip[];
    collisionCount: number;
  } | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Keep selectedTripId synced when trips change
  useEffect(() => {
    if (selectedTripId && trips.some((t) => t.id === selectedTripId)) return;
    setSelectedTripId(activeTripId ?? trips[0]?.id ?? null);
  }, [trips, activeTripId, selectedTripId]);

  const activeTrip = useMemo(
    () => trips.find((t) => t.id === activeTripId) ?? null,
    [trips, activeTripId]
  );

  const selectedTrip = useMemo(
    () => trips.find((t) => t.id === selectedTripId) ?? null,
    [trips, selectedTripId]
  );

  const filteredTrips = useMemo(() => {
    const q = tripSearch.trim().toLowerCase();
    const sorted = [...trips].sort(
      (a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)
    );
    if (!q) return sorted;
    return sorted.filter((t) =>
      [
        t.title,
        t.locationName,
        t.date,
        t.routeOrWeather ?? '',
        t.notes,
        ...t.entries.map((e) => `${e.zhName} ${e.scientificName}`),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [trips, tripSearch]);

  // Lazy-load full official biodiversity list only when user starts typing species search
  useEffect(() => {
    if (speciesQuery.trim().length < 1 || officialPool || loadingOfficialPool) return;
    let cancelled = false;
    setLoadingOfficialPool(true);
    loadAllOfficialBiodiversity()
      .then((all) => {
        if (!cancelled) setOfficialPool(all);
      })
      .catch(() => {
        if (!cancelled) setOfficialPool([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingOfficialPool(false);
      });
    return () => {
      cancelled = true;
    };
  }, [speciesQuery, officialPool, loadingOfficialPool]);

  const quickSpeciesSuggestions = useMemo(() => {
    const q = speciesQuery.trim().toLowerCase();
    if (!q) return [];

    const results: Array<{
      key: string;
      zhName: string;
      enName?: string;
      scientificName: string;
      familyZh?: string;
      family?: string;
      orderZh?: string;
      taxonGroupLabel?: string;
      curatedSpeciesId?: string;
      officialSnapshot?: OfficialChecklistSpecies;
    }> = [];
    const seen = new Set<string>();

    for (const sp of speciesList) {
      const hay = `${sp.zhName} ${sp.enName} ${sp.scientificName} ${sp.familyZh}`.toLowerCase();
      if (!hay.includes(q)) continue;
      const k = sp.scientificName.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      results.push({
        key: k,
        zhName: sp.zhName,
        enName: sp.enName,
        scientificName: sp.scientificName,
        familyZh: sp.familyZh,
        family: sp.familyEn,
        curatedSpeciesId: sp.id,
      });
      if (results.length >= 12) return results;
    }

    if (officialPool) {
      for (const item of officialPool) {
        const hay = `${item.zhName} ${item.enName} ${item.scientificName} ${item.familyZh}`.toLowerCase();
        if (!hay.includes(q)) continue;
        const k = item.scientificName.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        results.push({
          key: k,
          zhName: item.zhName || item.enName || item.scientificName,
          enName: item.enName,
          scientificName: item.scientificName,
          familyZh: item.familyZh,
          family: item.family,
          orderZh: item.orderZh,
          taxonGroupLabel: item.classZh || item.orderZh || item.kingdomZh,
          curatedSpeciesId: item.curatedSpeciesId,
          officialSnapshot: item,
        });
        if (results.length >= 12) break;
      }
    }
    return results;
  }, [speciesQuery, speciesList, officialPool]);

  function openCreateTripForm() {
    setEditingMeta(false);
    setFormTitle('');
    setFormDate(new Date().toISOString().slice(0, 10));
    setFormTime('diurnal');
    setFormSpotId('custom');
    setFormCustomLocation('');
    setFormRouteWeather('');
    setFormNotes('');
    setShowCreateForm(true);
  }

  function openEditTripMeta(trip: FieldTrip) {
    setShowCreateForm(false);
    setEditingMeta(true);
    setFormTitle(trip.title);
    setFormDate(trip.date);
    setFormTime(trip.timeOfDay);
    setFormSpotId(trip.spotId && spots.some((s) => s.id === trip.spotId) ? trip.spotId : 'custom');
    setFormCustomLocation(trip.locationName);
    setFormRouteWeather(trip.routeOrWeather ?? '');
    setFormNotes(trip.notes);
  }

  function handleSaveTripForm(e: React.FormEvent) {
    e.preventDefault();
    const matchedSpot =
      formSpotId !== 'custom' ? spots.find((s) => s.id === formSpotId) : undefined;
    const locationName = matchedSpot
      ? matchedSpot.zhName
      : formCustomLocation.trim() || formTitle.trim() || '香港野外地點';
    const title = formTitle.trim() || locationName;

    if (editingMeta && selectedTrip) {
      onUpdateTripMeta(selectedTrip.id, {
        title,
        date: formDate,
        timeOfDay: formTime,
        locationName,
        spotId: matchedSpot?.id ?? null,
        routeOrWeather: formRouteWeather.trim() || undefined,
        notes: formNotes.trim(),
      });
      setEditingMeta(false);
      setStatusMessage(`已更新行程「${title}」。`);
      return;
    }

    const created = onCreateTrip({
      title,
      date: formDate,
      timeOfDay: formTime,
      locationName,
      spotId: matchedSpot?.id ?? null,
      regionCode: activeRegion,
      routeOrWeather: formRouteWeather.trim() || undefined,
      notes: formNotes.trim(),
    });
    setSelectedTripId(created.id);
    onSetActiveTripId(created.id);
    setShowCreateForm(false);
    setStatusMessage(`已建立並啟用進行中行程「${created.title}」。`);
  }

  function handleExportSingleJson(trip: FieldTrip) {
    triggerDownload(
      buildTripExportFilename(trip, 'json'),
      serializeSingleTripToJson(trip),
      'application/json;charset=utf-8'
    );
    setStatusMessage(`已獨立匯出行程「${trip.title}」JSON 檔案。`);
  }

  function handleExportSingleCsv(trip: FieldTrip) {
    triggerDownload(
      buildTripExportFilename(trip, 'csv'),
      serializeTripToCsv(trip),
      'text/csv;charset=utf-8'
    );
    setStatusMessage(`已獨立匯出行程「${trip.title}」CSV 檔案（Excel 直接支援繁體中文）。`);
  }

  async function handleCopyPlainText(trip: FieldTrip) {
    const text = serializeTripToPlainText(trip);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(trip.id);
      setStatusMessage(`已複製「${trip.title}」純文字清單（共 ${trip.entries.length} 種）。`);
      setTimeout(() => setCopiedId((prev) => (prev === trip.id ? null : prev)), 2200);
    } catch {
      setStatusMessage('瀏覽器未允許剪貼簿存取，可改用匯出 CSV／JSON。');
    }
  }

  function handleExportAllTrips() {
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      `hk-bioatlas-field-trips-${stamp}.json`,
      serializeAllTripsToJson(trips),
      'application/json;charset=utf-8'
    );
    setStatusMessage(`已備份全部 ${trips.length} 個野外行程清單。`);
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const rawText = String(reader.result ?? '');
        const isCsv =
          file.name.toLowerCase().endsWith('.csv') ||
          (!rawText.trim().startsWith('{') && !rawText.trim().startsWith('['));

        const importedTrips = isCsv
          ? [parseImportedTripCsv(rawText, file.name)]
          : parseImportedTripsJson(rawText);

        const collisions = findTripIdCollisions(trips, importedTrips);
        if (collisions.length > 0) {
          setPendingImport({
            trips: importedTrips,
            collisionCount: collisions.length,
          });
          setStatusMessage(
            `偵測到 ${collisions.length} 個相同行程 ID，請於上方選擇「智慧合併新物種」或「另存為新行程副本」。`
          );
        } else {
          const merged = mergeImportedTrips(trips, importedTrips, 'merge');
          onReplaceTrips(merged.trips);
          setSelectedTripId(importedTrips[0]?.id ?? null);
          setStatusMessage(
            `成功匯入 ${merged.addedTripsCount} 個野外行程（共 ${merged.addedEntriesCount} 筆物種紀錄）。`
          );
        }
      } catch (err) {
        setStatusMessage(
          err instanceof Error ? `匯入失敗：${err.message}` : '匯入行程失敗，請檢查檔案格式。'
        );
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  }

  function handleResolvePendingImport(mode: 'merge' | 'clone') {
    if (!pendingImport) return;
    const merged = mergeImportedTrips(trips, pendingImport.trips, mode);
    onReplaceTrips(merged.trips);
    if (merged.trips[0]) setSelectedTripId(merged.trips[0].id);
    setPendingImport(null);
    setStatusMessage(
      mode === 'merge'
        ? `已完成智慧合併：新增 ${merged.addedTripsCount} 個行程、合併 ${merged.mergedTripsCount} 個既有行程，共補入 ${merged.addedEntriesCount} 種物種。`
        : `已另存為新副本：新增 ${merged.addedTripsCount} 個行程（共 ${merged.addedEntriesCount} 筆物種紀錄）。`
    );
  }

  function handleOpenEntrySpecies(entry: FieldTripSpeciesEntry) {
    if (entry.officialSnapshot && onOpenOfficialSpecies) {
      onOpenOfficialSpecies(entry.officialSnapshot);
      return;
    }
    if (entry.curatedSpeciesId) {
      onOpenCuratedSpecies(entry.curatedSpeciesId);
      return;
    }
    if (onOpenOfficialSpecies) {
      onOpenOfficialSpecies({
        id: `trip-entry-${entry.id}`,
        scientificName: entry.scientificName,
        enName: entry.enName || '',
        zhName: entry.zhName,
        phylum: '',
        phylumZh: '',
        className: '',
        classZh: '',
        order: '',
        orderZh: entry.orderZh || '',
        family: entry.family || '',
        familyZh: entry.familyZh || '',
        genus: entry.scientificName.split(/\s+/)[0] || '',
        genusZh: '',
        checklistZh: '野外行程匯入紀錄',
        sourceKind: 'inat_hk',
      });
    }
  }

  function handleAddCustomSpecies() {
    if (!selectedTrip) return;
    const trimmed = speciesQuery.trim();
    if (!trimmed) return;
    onUpsertTripEntry(selectedTrip.id, {
      scientificName: trimmed,
      zhName: trimmed,
      count: 1,
      method: 'seen',
    });
    setSpeciesQuery('');
    setStatusMessage(`已將「${trimmed}」加入「${selectedTrip.title}」。`);
  }

  return (
    <div className="space-y-4">
      {/* Active Trip Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <Flag className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
          {activeTrip ? (
            <span className="truncate text-emerald-900 dark:text-emerald-200">
              進行中行程：
              <strong className="font-semibold">{activeTrip.title}</strong>（
              {activeTrip.date} · {activeTrip.entries.length} 種）
              <span className="hidden text-emerald-800/80 dark:text-emerald-300/80 sm:inline">
                {' '}
                — 於任何物種詳情頁按「+ 加入行程」即可一鍵寫入此清單
              </span>
            </span>
          ) : (
            <span className="text-emerald-900 dark:text-emerald-200">
              尚未設定進行中行程。建立或選取行程並設為「進行中」，即可於物種詳情頁一鍵加入！
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {activeTrip && (
            <>
              <button
                type="button"
                onClick={() => setSelectedTripId(activeTrip.id)}
                className="rounded-lg border border-emerald-600/30 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-white dark:bg-emerald-950/60 dark:text-emerald-200"
              >
                檢視
              </button>
              <button
                type="button"
                onClick={() => onSetActiveTripId(null)}
                className="rounded-lg border border-emerald-600/25 px-2 py-1 text-[11px] text-emerald-800 hover:bg-emerald-500/15 dark:text-emerald-300"
              >
                結束釘選
              </button>
            </>
          )}
          <button
            type="button"
            onClick={openCreateTripForm}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-500 dark:text-[#0c1210]"
          >
            <Plus className="h-3.5 w-3.5" /> 新建行程
          </button>
        </div>
      </div>

      {/* Collision resolution banner for imported JSON trips */}
      {pendingImport && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/45 bg-amber-500/12 px-4 py-3 text-xs text-amber-950 dark:text-amber-200">
          <div>
            <p className="font-semibold">
              匯入檔案中有 {pendingImport.collisionCount} 個行程與本機現有行程 ID 相同
            </p>
            <p className="mt-0.5 text-[11px] opacity-90">
              「智慧合併」只會補入缺少的新物種並保留你現有紀錄；「另存副本」會獨立建出新行程。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleResolvePendingImport('merge')}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              智慧合併新物種
            </button>
            <button
              type="button"
              onClick={() => handleResolvePendingImport('clone')}
              className="rounded-lg border border-amber-600/40 bg-white/80 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-white dark:bg-amber-950/60 dark:text-amber-200"
            >
              另存為新行程副本
            </button>
            <button
              type="button"
              onClick={() => setPendingImport(null)}
              className="rounded-lg px-2 py-1.5 text-xs underline"
            >
              取消
            </button>
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-medium text-[var(--accent-primary)]">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {statusMessage}
          </span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-xs underline"
          >
            關閉
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Column: Trips list + Import/Backup + Create Form */}
        <section className="space-y-4 lg:col-span-5">
          {(showCreateForm || editingMeta) && (
            <form
              onSubmit={handleSaveTripForm}
              className="rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] p-4 shadow-xs space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 font-serif-editorial text-base font-bold text-[var(--text-primary)]">
                  <Compass className="h-4 w-4 text-[var(--accent-primary)]" />
                  {editingMeta ? '編輯行程資料' : '新建野外鑑定行程'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateForm(false);
                    setEditingMeta(false);
                  }}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)]"
                  aria-label="關閉表單"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  行程名稱
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="例如：八仙嶺自然教育徑、米埔冬季水鳥"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    行程日期
                  </label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="block h-[38px] w-full min-w-0 max-w-full appearance-none rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    時段
                  </label>
                  <select
                    value={formTime}
                    onChange={(e) =>
                      setFormTime(e.target.value as FieldTrip['timeOfDay'])
                    }
                    className="block h-[38px] w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
                  >
                    <option value="diurnal">日間</option>
                    <option value="crepuscular">晨昏</option>
                    <option value="nocturnal">夜間（夜觀）</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  考察地點
                </label>
                <select
                  value={formSpotId}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFormSpotId(v);
                    if (v !== 'custom') {
                      const sp = spots.find((s) => s.id === v);
                      if (sp && !formTitle.trim()) setFormTitle(sp.zhName);
                    }
                  }}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="custom">＋ 自訂地點（如：八仙嶺、沙羅洞）…</option>
                  {spots.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.zhName}（{s.districtZh}）
                    </option>
                  ))}
                </select>
                {formSpotId === 'custom' && (
                  <input
                    type="text"
                    value={formCustomLocation}
                    onChange={(e) => setFormCustomLocation(e.target.value)}
                    placeholder="輸入考察地點（留空則沿用行程名稱）"
                    className="mt-2 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  路線／天氣／同行（選填）
                </label>
                <input
                  type="text"
                  value={formRouteWeather}
                  onChange={(e) => setFormRouteWeather(e.target.value)}
                  placeholder="例如：大美督 → 仙姑峰 → 鶴藪，晴 22°C"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  行程總備註（選填）
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="記下整體生境、花況或特別發現…"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] dark:text-[#0c1210]"
              >
                {editingMeta ? '儲存行程修改' : '建立並設為進行中行程'}
              </button>
            </form>
          )}

          {/* Trips Directory */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <h3 className="font-serif-editorial text-base font-bold text-[var(--text-primary)]">
                我的野外行程 ({trips.length})
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)] hover:opacity-90"
                >
                  <Upload className="h-3.5 w-3.5" /> 匯入行程
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept=".json,.csv,application/json,text/csv"
                  onChange={handleImportFile}
                  className="hidden"
                />
                {trips.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportAllTrips}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                    title="將全部行程一次匯出成單一 JSON 備份"
                  >
                    <FileJson className="h-3.5 w-3.5" /> 備份全部
                  </button>
                )}
              </div>
            </div>

            {trips.length > 0 && (
              <div className="relative mt-3">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={tripSearch}
                  onChange={(e) => setTripSearch(e.target.value)}
                  placeholder="搜尋行程名稱、地點或物種…"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)]"
                />
              </div>
            )}

            <div className="mt-3 max-h-[440px] space-y-2 overflow-y-auto pr-0.5">
              {filteredTrips.map((trip) => {
                const isSelected = trip.id === selectedTrip?.id;
                const isActive = trip.id === activeTripId;
                return (
                  <button
                    key={trip.id}
                    type="button"
                    onClick={() => {
                      setSelectedTripId(trip.id);
                      setEditingMeta(false);
                      setConfirmDeleteId(null);
                    }}
                    className={`w-full rounded-xl border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-muted)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                            {trip.title}
                          </span>
                          {isActive && (
                            <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              進行中
                            </span>
                          )}
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                          <span className="inline-flex items-center gap-0.5">
                            <Calendar className="h-3 w-3" /> {trip.date}
                          </span>
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="h-3 w-3" /> {trip.locationName}
                          </span>
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono-sci text-[11px] font-semibold text-[var(--accent-primary)]">
                        {trip.entries.length} 種
                      </span>
                    </div>
                  </button>
                );
              })}

              {filteredTrips.length === 0 && (
                <div className="rounded-lg border border-dashed border-[var(--border-strong)] py-10 text-center text-xs text-[var(--text-muted)]">
                  <p>暫未有野外行程清單。</p>
                  <p className="mt-1">
                    可按上方「新建行程」（如「八仙嶺」），或直接「匯入行程」還原 JSON／CSV 檔案。
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Right Column: Selected Trip Details, Independent Export & Species Checklist */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-xs lg:col-span-7">
          {selectedTrip ? (
            <div className="space-y-4">
              {/* Trip Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-serif-editorial text-xl font-bold text-[var(--text-primary)]">
                      {selectedTrip.title}
                    </h2>
                    <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-mono-sci text-xs font-semibold text-[var(--accent-primary)]">
                      {selectedTrip.entries.length} 種
                    </span>
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-[var(--text-secondary)]">
                    <span>{selectedTrip.date}</span>
                    <span>· {TIME_LABELS[selectedTrip.timeOfDay]}</span>
                    <span className="inline-flex items-center gap-0.5">
                      <MapPin className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      {selectedTrip.locationName}
                    </span>
                  </p>
                  {selectedTrip.routeOrWeather && (
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      路線／天氣：{selectedTrip.routeOrWeather}
                    </p>
                  )}
                  {selectedTrip.notes && (
                    <p className="mt-1.5 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)]">
                      {selectedTrip.notes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onSetActiveTripId(
                        activeTripId === selectedTrip.id ? null : selectedTrip.id
                      )
                    }
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                      activeTripId === selectedTrip.id
                        ? 'bg-emerald-600 text-white'
                        : 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-600 hover:text-white dark:text-emerald-300'
                    }`}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    {activeTripId === selectedTrip.id ? '進行中行程' : '設為進行中'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditTripMeta(selectedTrip)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                    aria-label="編輯行程資訊"
                    title="編輯行程資訊"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  {confirmDeleteId === selectedTrip.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteTrip(selectedTrip.id);
                        setConfirmDeleteId(null);
                        setStatusMessage(`已刪除行程「${selectedTrip.title}」。`);
                      }}
                      className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white"
                    >
                      確認刪除？
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedTrip.id)}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                      aria-label="刪除行程"
                      title="刪除行程"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Independent Single-Trip Export Bar */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                <span className="text-[11px] font-semibold text-[var(--text-muted)] px-1">
                  單獨匯出此行程：
                </span>
                <button
                  type="button"
                  onClick={() => handleExportSingleJson(selectedTrip)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
                >
                  <FileJson className="h-3.5 w-3.5" /> 匯出本行程 JSON
                </button>
                <button
                  type="button"
                  onClick={() => handleExportSingleCsv(selectedTrip)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" /> 匯出本行程 CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyPlainText(selectedTrip)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
                >
                  {copiedId === selectedTrip.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" /> 已複製清單
                    </>
                  ) : (
                    <>
                      <ClipboardCopy className="h-3.5 w-3.5" /> 複製文字清單
                    </>
                  )}
                </button>
              </div>

              {/* Quick Add Species Search Inside Trip */}
              <div className="space-y-2">
                <div className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <input
                      type="search"
                      value={speciesQuery}
                      onChange={(e) => setSpeciesQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && speciesQuery.trim()) {
                          e.preventDefault();
                          if (quickSpeciesSuggestions.length > 0) {
                            const top = quickSpeciesSuggestions[0];
                            onUpsertTripEntry(selectedTrip.id, {
                              scientificName: top.scientificName,
                              zhName: top.zhName,
                              enName: top.enName,
                              curatedSpeciesId: top.curatedSpeciesId,
                              officialSnapshot: top.officialSnapshot,
                              taxonGroupLabel: top.taxonGroupLabel,
                              orderZh: top.orderZh,
                              family: top.family,
                              familyZh: top.familyZh,
                              count: 1,
                              method: 'seen',
                            });
                            setSpeciesQuery('');
                            setStatusMessage(`已加入「${top.zhName}」至「${selectedTrip.title}」。`);
                          } else {
                            handleAddCustomSpecies();
                          }
                        }
                      }}
                      placeholder="快速搜尋全港 15,800+ 物種加入本行程，或直接輸入自訂物種名…"
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 pl-8 pr-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>
                  {speciesQuery.trim() && (
                    <button
                      type="button"
                      onClick={handleAddCustomSpecies}
                      className="shrink-0 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-white dark:text-[#0c1210]"
                    >
                      ＋ 直接加入
                    </button>
                  )}
                </div>

                {speciesQuery.trim() && (
                  <div className="max-h-52 overflow-y-auto rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1.5 shadow-sm">
                    {loadingOfficialPool && quickSpeciesSuggestions.length === 0 ? (
                      <p className="p-2 text-center text-xs text-[var(--text-muted)]">
                        載入全港物種名錄中…
                      </p>
                    ) : quickSpeciesSuggestions.length === 0 ? (
                      <p className="p-2 text-center text-xs text-[var(--text-muted)]">
                        名錄未見完全相符，可按右側「＋ 直接加入」以自訂名稱記錄「{speciesQuery.trim()}」。
                      </p>
                    ) : (
                      quickSpeciesSuggestions.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => {
                            onUpsertTripEntry(selectedTrip.id, {
                              scientificName: item.scientificName,
                              zhName: item.zhName,
                              enName: item.enName,
                              curatedSpeciesId: item.curatedSpeciesId,
                              officialSnapshot: item.officialSnapshot,
                              taxonGroupLabel: item.taxonGroupLabel,
                              orderZh: item.orderZh,
                              family: item.family,
                              familyZh: item.familyZh,
                              count: 1,
                              method: 'seen',
                            });
                            setSpeciesQuery('');
                            setStatusMessage(
                              `已將「${item.zhName}」加入「${selectedTrip.title}」。`
                            );
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-[var(--accent-soft)]"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {item.zhName}
                            </span>
                            {item.familyZh && (
                              <span className="ml-1.5 text-[10px] text-[var(--text-muted)]">
                                {item.familyZh}
                              </span>
                            )}
                            <p className="truncate font-mono-sci text-[10px] italic text-[var(--text-muted)]">
                              {item.scientificName}
                            </p>
                          </div>
                          <span className="shrink-0 rounded bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                            ＋ 加入
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Species Entries List */}
              <div className="space-y-2.5">
                {selectedTrip.entries.map((entry) => (
                  <article
                    key={entry.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEntrySpecies(entry)}
                            className="text-left font-serif-editorial text-sm font-bold text-[var(--accent-primary)] hover:underline"
                          >
                            {entry.zhName}
                          </button>
                          {entry.twName && entry.twName !== entry.zhName && (
                            <span className="rounded bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                              台：{entry.twName}
                            </span>
                          )}
                          {entry.familyZh && (
                            <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                              {entry.familyZh}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 font-mono-sci text-[11px] italic text-[var(--text-muted)]">
                          {entry.scientificName}
                        </p>
                      </div>

                      {/* Quantity stepper + delete */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateTripEntry(selectedTrip.id, entry.id, {
                              count: Math.max(1, entry.count - 1),
                            })
                          }
                          aria-label="減少數量"
                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[28px] text-center font-mono-sci text-xs font-semibold text-[var(--text-primary)]">
                          ×{entry.count}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateTripEntry(selectedTrip.id, entry.id, {
                              count: entry.count + 1,
                            })
                          }
                          aria-label="增加數量"
                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveTripEntry(selectedTrip.id, entry.id)}
                          aria-label={`從行程移除 ${entry.zhName}`}
                          className="ml-1 rounded p-1 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Detection method pills + inline note */}
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1">
                        {METHOD_ORDER.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() =>
                              onUpdateTripEntry(selectedTrip.id, entry.id, { method: m })
                            }
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors ${
                              entry.method === m
                                ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {DETECTION_METHOD_LABELS[m]}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (editingNoteEntryId === entry.id) {
                            setEditingNoteEntryId(null);
                          } else {
                            setEditingNoteEntryId(entry.id);
                            setEditingNoteDraft(entry.notes);
                          }
                        }}
                        className="text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                      >
                        {entry.notes ? '編輯備註' : '＋ 備註'}
                      </button>
                    </div>

                    {editingNoteEntryId === entry.id ? (
                      <div className="mt-2 flex gap-1.5">
                        <input
                          type="text"
                          value={editingNoteDraft}
                          onChange={(e) => setEditingNoteDraft(e.target.value)}
                          placeholder="記下生境、雌雄、行為或辨識特徵…"
                          className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateTripEntry(selectedTrip.id, entry.id, {
                              notes: editingNoteDraft.trim(),
                            });
                            setEditingNoteEntryId(null);
                          }}
                          className="rounded-lg bg-[var(--accent-primary)] px-2.5 py-1 text-xs font-semibold text-white dark:text-[#0c1210]"
                        >
                          儲存
                        </button>
                      </div>
                    ) : entry.notes ? (
                      <p className="mt-1.5 rounded bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]">
                        {entry.notes}
                      </p>
                    ) : null}
                  </article>
                ))}

                {selectedTrip.entries.length === 0 && (
                  <div className="rounded-xl border border-dashed border-[var(--border-strong)] py-10 text-center text-xs text-[var(--text-muted)]">
                    <p>此行程暫未加入任何物種。</p>
                    <p className="mt-1">
                      可於上方搜尋框直接加入，或把本行程設為「進行中」後於任何物種詳情頁一鍵加入！
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-14 text-center text-xs text-[var(--text-muted)]">
              <Compass className="mb-2 h-7 w-7 opacity-40" />
              <p className="font-semibold text-[var(--text-secondary)]">
                請於左側建立第一個野外鑑定行程（例如：八仙嶺），或匯入既有行程檔案
              </p>
              <p className="mt-1">
                每個行程清單均可獨立匯出 JSON／CSV／純文字，並支援隨時重新匯入合併。
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
