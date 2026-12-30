import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Compass,
  Download,
  Edit3,
  FileJson,
  FileSpreadsheet,
  MapPin,
  Navigation,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  loadFieldObservations,
  parseImportedJson,
  saveFieldObservations,
  serializeObservationsToCsv,
  serializeObservationsToJson,
} from '../../services/fieldLogStorage';
import type {
  CreateFieldTripInput,
  UpsertTripSpeciesInput,
} from '../../services/fieldTripStorage';
import type {
  EcoSpot,
  FieldObservation,
  FieldTrip,
  FieldTripSpeciesEntry,
  OfficialChecklistSpecies,
  Species,
} from '../../types/biodiversity';
import { formatCoordinates } from '../../utils/geo';
import { FieldTripsSection } from './FieldTripsSection';

interface FieldLogViewProps {
  speciesList: Species[];
  spots: EcoSpot[];
  activeRegion?: string;
  trips: FieldTrip[];
  activeTripId: string | null;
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
  prefill?: {
    speciesId?: string;
    speciesName?: string;
    scientificName?: string;
    spotId?: string;
  } | null;
  onClearPrefill?: () => void;
  onOpenSpecies: (speciesId: string) => void;
  onOpenOfficialSpecies?: (item: OfficialChecklistSpecies) => void;
}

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

const TIME_LABELS: Record<FieldObservation['timeOfDay'], string> = {
  diurnal: '日間',
  nocturnal: '夜間',
  crepuscular: '晨昏',
};

export function FieldLogView({
  speciesList,
  spots,
  activeRegion = 'HK',
  trips,
  activeTripId,
  onSetActiveTripId,
  onCreateTrip,
  onUpdateTripMeta,
  onDeleteTrip,
  onUpsertTripEntry,
  onUpdateTripEntry,
  onRemoveTripEntry,
  onReplaceTrips,
  prefill,
  onClearPrefill,
  onOpenSpecies,
  onOpenOfficialSpecies,
}: FieldLogViewProps) {
  const [subTab, setSubTab] = useState<'trips' | 'single'>(() =>
    prefill ? 'single' : 'trips'
  );
  const [observations, setObservations] = useState<FieldObservation[]>(() =>
    loadFieldObservations()
  );

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string>(
    prefill?.speciesId ?? speciesList[0]?.id ?? 'custom'
  );
  const [customSpeciesName, setCustomSpeciesName] = useState('');
  const [selectedSpotId, setSelectedSpotId] = useState<string>(
    prefill?.spotId ?? spots[0]?.id ?? 'custom'
  );
  const [customLocationName, setCustomLocationName] = useState('');
  const [observedDate, setObservedDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [timeOfDay, setTimeOfDay] =
    useState<FieldObservation['timeOfDay']>('diurnal');
  const [count, setCount] = useState(1);
  const [coords, setCoords] = useState<[number, number] | undefined>(undefined);
  const [notes, setNotes] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Apply external prefill (e.g., clicked "+ 記錄觀察" from a species, official checklist entry, or spot)
  useEffect(() => {
    if (!prefill) return;
    setSubTab('single');
    setEditingId(null);
    if (prefill.speciesId) {
      setSelectedSpeciesId(prefill.speciesId);
      setCustomSpeciesName('');
      const sp = speciesList.find((s) => s.id === prefill.speciesId);
      if (sp && sp.activityPeriod === 'nocturnal') {
        setTimeOfDay('nocturnal');
      }
      if (!prefill.spotId && sp && sp.hotspotIds.length > 0) {
        setSelectedSpotId(sp.hotspotIds[0]);
      }
    } else if (prefill.speciesName || prefill.scientificName) {
      setSelectedSpeciesId('custom');
      const label =
        prefill.speciesName &&
        prefill.scientificName &&
        prefill.speciesName !== prefill.scientificName
          ? `${prefill.speciesName} (${prefill.scientificName})`
          : prefill.speciesName || prefill.scientificName || '';
      setCustomSpeciesName(label);
    }
    if (prefill.spotId) {
      setSelectedSpotId(prefill.spotId);
    }
    onClearPrefill?.();
  }, [prefill, speciesList, onClearPrefill]);

  useEffect(() => {
    saveFieldObservations(observations);
  }, [observations]);

  const stats = useMemo(() => {
    const uniqueSpeciesKeys = new Set<string>();
    observations.forEach((o) => {
      const k = (o.scientificName || o.speciesName || '').trim().toLowerCase();
      if (k) uniqueSpeciesKeys.add(k);
    });
    let tripEntryTotal = 0;
    let tripIndividuals = 0;
    const uniqueLocations = new Set<string>();
    observations.forEach((o) => {
      if (o.spotId) uniqueLocations.add(o.spotId);
      else if (o.locationName) uniqueLocations.add(o.locationName);
    });
    trips.forEach((t) => {
      if (t.spotId) uniqueLocations.add(t.spotId);
      else if (t.locationName) uniqueLocations.add(t.locationName);
      t.entries.forEach((e) => {
        tripEntryTotal++;
        tripIndividuals += e.count;
        const k = (e.scientificName || e.zhName || '').trim().toLowerCase();
        if (k) uniqueSpeciesKeys.add(k);
      });
    });
    const totalIndividuals =
      observations.reduce((sum, o) => sum + o.count, 0) + tripIndividuals;
    return {
      totalTrips: trips.length,
      totalRecords: observations.length + tripEntryTotal,
      uniqueSpeciesCount: uniqueSpeciesKeys.size,
      visitedSpotsCount: uniqueLocations.size,
      totalIndividuals,
    };
  }, [observations, trips]);

  const filteredObservations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = [...observations].sort((a, b) =>
      b.observedDate.localeCompare(a.observedDate) ||
      b.createdAt.localeCompare(a.createdAt)
    );
    if (!q) return list;
    return list.filter((o) =>
      [o.speciesName, o.scientificName, o.locationName, o.notes]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [observations, searchTerm]);

  function resetForm() {
    setEditingId(null);
    setSelectedSpeciesId(speciesList[0]?.id ?? 'custom');
    setCustomSpeciesName('');
    setSelectedSpotId(spots[0]?.id ?? 'custom');
    setCustomLocationName('');
    setObservedDate(new Date().toISOString().slice(0, 10));
    setTimeOfDay('diurnal');
    setCount(1);
    setCoords(undefined);
    setNotes('');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const matchedSpecies =
      selectedSpeciesId !== 'custom'
        ? speciesList.find((s) => s.id === selectedSpeciesId)
        : undefined;
    const speciesName = matchedSpecies
      ? matchedSpecies.zhName
      : customSpeciesName.trim();

    if (!speciesName) {
      setStatusMessage('請選擇或輸入物種名稱。');
      return;
    }

    const matchedSpot =
      selectedSpotId !== 'custom'
        ? spots.find((s) => s.id === selectedSpotId)
        : undefined;
    const locationName = matchedSpot
      ? matchedSpot.zhName
      : customLocationName.trim() || '香港其他地點';

    const record: FieldObservation = {
      id: editingId ?? `obs_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      speciesId: matchedSpecies ? matchedSpecies.id : null,
      speciesName,
      scientificName: matchedSpecies?.scientificName,
      spotId: matchedSpot ? matchedSpot.id : null,
      locationName,
      observedDate,
      timeOfDay,
      count: Math.max(1, Number(count) || 1),
      coordinates: coords,
      notes: notes.trim(),
      createdAt: editingId
        ? observations.find((o) => o.id === editingId)?.createdAt ??
          new Date().toISOString()
        : new Date().toISOString(),
    };

    setObservations((prev) =>
      editingId
        ? prev.map((o) => (o.id === editingId ? record : o))
        : [record, ...prev]
    );
    setStatusMessage(
      editingId ? `已更新「${speciesName}」觀察記錄。` : `已新增「${speciesName}」觀察記錄。`
    );
    resetForm();
  }

  function handleEdit(item: FieldObservation) {
    setEditingId(item.id);
    if (item.speciesId) {
      setSelectedSpeciesId(item.speciesId);
      setCustomSpeciesName('');
    } else {
      setSelectedSpeciesId('custom');
      setCustomSpeciesName(item.speciesName);
    }
    if (item.spotId) {
      setSelectedSpotId(item.spotId);
      setCustomLocationName('');
    } else {
      setSelectedSpotId('custom');
      setCustomLocationName(item.locationName);
    }
    setObservedDate(item.observedDate);
    setTimeOfDay(item.timeOfDay);
    setCount(item.count);
    setCoords(item.coordinates);
    setNotes(item.notes);
  }

  function handleDelete(id: string) {
    setObservations((prev) => prev.filter((o) => o.id !== id));
    if (editingId === id) resetForm();
    setStatusMessage('已刪除該筆觀察記錄。');
  }

  function handleCaptureGps() {
    if (!navigator.geolocation) {
      setStatusMessage('此瀏覽器唔支援 GPS 定位。');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords([
          Number(pos.coords.latitude.toFixed(5)),
          Number(pos.coords.longitude.toFixed(5)),
        ]);
        setStatusMessage('已擷取目前座標（請謹記切勿對外公開高敏感物種座標）。');
      },
      () => {
        setStatusMessage('無法取得定位，請檢查瀏覽器定位權限。');
      }
    );
  }

  function handleExportCsv() {
    const csv = serializeObservationsToCsv(observations);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      `hk-bioatlas-observations-${stamp}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
    setStatusMessage('已匯出 UTF-8 BOM CSV 檔案（支援 Excel 直接顯示繁體中文）。');
  }

  function handleExportJson() {
    const json = serializeObservationsToJson(observations);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      `hk-bioatlas-observations-${stamp}.json`,
      json,
      'application/json;charset=utf-8'
    );
    setStatusMessage('已匯出 JSON 備份檔案。');
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = parseImportedJson(String(reader.result ?? ''));
        setObservations((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const merged = [
            ...imported.filter((item) => !existingIds.has(item.id)),
            ...prev,
          ];
          return merged;
        });
        setStatusMessage(`成功匯入並合併 ${imported.length} 筆觀察記錄。`);
      } catch (err) {
        setStatusMessage(
          err instanceof Error ? `匯入失敗：${err.message}` : '匯入 JSON 失敗。'
        );
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  }

  return (
    <div className="space-y-4">
      {/* Sub-tab Switcher: Field Trips (Default) | Single Observations */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="觀察日誌檢視模式">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'trips'}
            onClick={() => setSubTab('trips')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              subTab === 'trips'
                ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            野外行程清單 ({trips.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'single'}
            onClick={() => setSubTab('single')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              subTab === 'single'
                ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            單筆觀察日誌 ({observations.length})
          </button>
        </div>
        <span className="px-2 text-[11px] text-[var(--text-muted)]">
          所有資料僅存本機，可單獨或整批匯出備份
        </span>
      </div>

      {/* Lifelist Summary Bar */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-xs text-[var(--text-muted)]">野外行程 / 總紀錄筆數</p>
          <p className="mt-1 font-mono-sci text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
            {stats.totalTrips}{' '}
            <span className="text-sm font-normal text-[var(--text-muted)]">
              / {stats.totalRecords}
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-xs text-[var(--text-muted)]">累計鑑定物種數</p>
          <p className="mt-1 font-mono-sci text-xl font-bold text-[var(--accent-primary)] sm:text-2xl">
            {stats.uniqueSpeciesCount}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-xs text-[var(--text-muted)]">已探索地點數</p>
          <p className="mt-1 font-mono-sci text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
            {stats.visitedSpotsCount}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-xs text-[var(--text-muted)]">累計記錄個體數</p>
          <p className="mt-1 font-mono-sci text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
            {stats.totalIndividuals}
          </p>
        </div>
      </section>

      {subTab === 'trips' ? (
        <FieldTripsSection
          trips={trips}
          activeTripId={activeTripId}
          activeRegion={activeRegion}
          spots={spots}
          speciesList={speciesList}
          onSetActiveTripId={onSetActiveTripId}
          onCreateTrip={onCreateTrip}
          onUpdateTripMeta={onUpdateTripMeta}
          onDeleteTrip={onDeleteTrip}
          onUpsertTripEntry={onUpsertTripEntry}
          onUpdateTripEntry={onUpdateTripEntry}
          onRemoveTripEntry={onRemoveTripEntry}
          onReplaceTrips={onReplaceTrips}
          onOpenCuratedSpecies={onOpenSpecies}
          onOpenOfficialSpecies={onOpenOfficialSpecies}
        />
      ) : (
        <>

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
        {/* Entry Form */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs lg:col-span-5">
          <h2 className="flex items-center gap-2 font-serif-editorial text-lg font-bold text-[var(--text-primary)]">
            <Plus className="h-5 w-5 text-[var(--accent-primary)]" />
            {editingId ? '編輯觀察記錄' : '新增自然觀察記錄'}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            所有記錄僅儲存於你嘅瀏覽器本機（localStorage），可隨時匯出備份。
          </p>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <label
                htmlFor="log-species"
                className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
              >
                觀察物種
              </label>
              <select
                id="log-species"
                value={selectedSpeciesId}
                onChange={(e) => setSelectedSpeciesId(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                {speciesList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.zhName} ({s.scientificName})
                  </option>
                ))}
                <option value="custom">＋ 自訂其他香港物種…</option>
              </select>
              {selectedSpeciesId === 'custom' && (
                <input
                  type="text"
                  value={customSpeciesName}
                  onChange={(e) => setCustomSpeciesName(e.target.value)}
                  placeholder="輸入物種中文名或學名"
                  required
                  className="mt-2 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              )}
            </div>

            <div>
              <label
                htmlFor="log-spot"
                className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
              >
                觀察地點
              </label>
              <select
                id="log-spot"
                value={selectedSpotId}
                onChange={(e) => setSelectedSpotId(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                {spots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.zhName} ({s.districtZh})
                  </option>
                ))}
                <option value="custom">＋ 自訂其他地點…</option>
              </select>
              {selectedSpotId === 'custom' && (
                <input
                  type="text"
                  value={customLocationName}
                  onChange={(e) => setCustomLocationName(e.target.value)}
                  placeholder="輸入地點名稱（例如：西貢北潭涌）"
                  required
                  className="mt-2 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <label
                  htmlFor="log-date"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  觀察日期
                </label>
                <input
                  id="log-date"
                  type="date"
                  value={observedDate}
                  onChange={(e) => setObservedDate(e.target.value)}
                  required
                  className="block h-[38px] w-full min-w-0 max-w-full appearance-none rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="log-count"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  個體數量
                </label>
                <input
                  id="log-count"
                  type="number"
                  min={1}
                  max={9999}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  required
                  className="block h-[38px] w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
              <div className="min-w-0">
                <label
                  htmlFor="log-time"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  觀察時段
                </label>
                <select
                  id="log-time"
                  value={timeOfDay}
                  onChange={(e) =>
                    setTimeOfDay(
                      e.target.value as FieldObservation['timeOfDay']
                    )
                  }
                  className="block h-[38px] w-full min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="diurnal">日間</option>
                  <option value="crepuscular">晨昏</option>
                  <option value="nocturnal">夜間（夜觀）</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleCaptureGps}
                className="inline-flex h-[38px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
              >
                <Navigation className="h-3.5 w-3.5 shrink-0" />
                {coords ? '更新本機 GPS' : '附加本機 GPS'}
              </button>
            </div>

            {coords && (
              <div className="flex items-center justify-between rounded-md bg-[var(--bg-muted)] px-2.5 py-1.5 text-[11px] font-mono-sci text-[var(--text-secondary)]">
                <span>已記座標：{formatCoordinates(coords)}</span>
                <button
                  type="button"
                  onClick={() => setCoords(undefined)}
                  className="text-red-600 hover:underline dark:text-red-400"
                >
                  移除
                </button>
              </div>
            )}

            <div>
              <label
                htmlFor="log-notes"
                className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
              >
                行為、微生境與辨識備註
              </label>
              <textarea
                id="log-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="例如：雨後於紅徑溪澗石潭見兩隻成體，天氣微雨、氣溫約 19°C…"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] dark:text-[#0c1210]"
              >
                {editingId ? '儲存修改' : '加入觀察日誌'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                >
                  取消
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Saved Records List + Export/Import */}
        <section className="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <h2 className="flex items-center gap-2 font-serif-editorial text-lg font-bold text-[var(--text-primary)]">
              <ClipboardList className="h-5 w-5 text-[var(--accent-primary)]" />
              我的觀察清單 ({observations.length})
            </h2>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={observations.length === 0}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] disabled:opacity-45"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> 匯出 CSV
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                disabled={observations.length === 0}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] disabled:opacity-45"
              >
                <FileJson className="h-3.5 w-3.5" /> 匯出 JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
              >
                <Upload className="h-3.5 w-3.5" /> 匯入 JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </div>

          <div className="mt-3">
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="篩選記錄：物種名、地點或備註…"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
            />
          </div>

          <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto max-h-[520px] pr-1">
            {filteredObservations.map((obs) => (
              <article
                key={obs.id}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {obs.speciesId ? (
                        <button
                          type="button"
                          onClick={() => onOpenSpecies(obs.speciesId!)}
                          className="font-serif-editorial text-sm font-bold text-[var(--accent-primary)] hover:underline"
                        >
                          {obs.speciesName}
                        </button>
                      ) : (
                        <span className="font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                          {obs.speciesName}
                        </span>
                      )}
                      {obs.scientificName && (
                        <span className="font-mono-sci text-[11px] italic text-[var(--text-muted)]">
                          {obs.scientificName}
                        </span>
                      )}
                      <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
                        × {obs.count}
                      </span>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <span>{obs.observedDate}</span>
                      <span>· {TIME_LABELS[obs.timeOfDay]}</span>
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="h-3 w-3 text-[var(--accent-primary)]" />
                        {obs.locationName}
                      </span>
                      {obs.coordinates && (
                        <span className="font-mono-sci text-[10px] text-[var(--text-muted)]">
                          ({formatCoordinates(obs.coordinates)})
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEdit(obs)}
                      className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
                      aria-label="編輯記錄"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(obs.id)}
                      className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                      aria-label="刪除記錄"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {obs.notes && (
                  <p className="mt-2 rounded bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {obs.notes}
                  </p>
                )}
              </article>
            ))}

            {filteredObservations.length === 0 && (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border-strong)] py-12 text-center text-xs text-[var(--text-muted)]">
                <Download className="mb-2 h-6 w-6 opacity-40" />
                <p>暫時未有觀察記錄。</p>
                <p className="mt-1">
                  你可於左側表單新增第一筆實地紀錄，或由圖鑑／地圖頁面直接點選「記錄觀察」。
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
        </>
      )}
    </div>
  );
}
